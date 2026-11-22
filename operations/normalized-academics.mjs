import {failure} from './domain.mjs';

export async function academicRecords(db,campus){
  const select=async sql=>(await db.query(sql,[campus])).rows;
  return {
    '06':await select(`SELECT legacy_id AS id,title,status,credits::float AS credits,semester,revision
      FROM erp_academics.course WHERE campus_id=$1 AND legacy_id IS NOT NULL`),
    '07':await select(`SELECT r.legacy_id AS id,s.full_name AS title,r.status,r.revision,t.name AS term,
      ARRAY[s.admission_no,c.legacy_id] AS links FROM erp_students.course_registration r
      JOIN erp_students.student s ON s.id=r.student_id JOIN erp_academics.academic_term t ON t.id=r.term_id
      JOIN erp_academics.course_offering o ON o.id=r.offering_id JOIN erp_academics.course c ON c.id=o.course_id
      WHERE r.campus_id=$1 AND r.legacy_id IS NOT NULL`),
    '08':await select(`SELECT s.legacy_id AS id,c.title,s.status,s.revision,s.class_date::text AS date,
      to_char(s.start_time,'HH24:MI') AS "startTime",to_char(s.end_time,'HH24:MI') AS "endTime"
      FROM erp_academics.scheduled_class s JOIN erp_academics.course_offering o ON o.id=s.offering_id
      JOIN erp_academics.course c ON c.id=o.course_id WHERE s.campus_id=$1 AND s.legacy_id IS NOT NULL`),
    '09':await select(`SELECT a.legacy_id AS id,a.title,a.status,a.revision,a.session_date::text AS date,ARRAY[c.legacy_id] AS links,
      ARRAY(SELECT s.admission_no FROM erp_students.attendance_record r JOIN erp_students.student s ON s.id=r.student_id
        WHERE r.session_id=a.id AND r.mark='Present' ORDER BY s.admission_no) AS "presentStudentIds"
      FROM erp_students.attendance_session a JOIN erp_academics.course_offering o ON o.id=a.offering_id
      JOIN erp_academics.course c ON c.id=o.course_id WHERE a.campus_id=$1 AND a.legacy_id IS NOT NULL`)
  };
}

export async function saveAcademicRecord(db,campus,module,old,next){
  if(next.links.length!==old.links.length||next.links.some(id=>!old.links.includes(id)))
    throw failure('Changing academic links requires an approved mapping.',409);
  let saved;
  if(module==='06'){
    saved=await db.query(`UPDATE erp_academics.course SET title=$3,credits=$4,semester=$5,status=$6,revision=$7
      WHERE campus_id=$1 AND legacy_id=$2 AND revision=$8`,
    [campus,next.id,next.title,next.credits,next.semester,next.status,next.revision,old.revision]);
  }else if(module==='07'){
    if(next.title!==old.title||next.term!==old.term)
      throw failure('Student and term come from the linked registration.',409);
    const {rows:[offer]}=await db.query(`SELECT o.id,o.status,o.enrolled_count,o.seat_limit FROM erp_academics.course_offering o
      JOIN erp_students.course_registration r ON r.offering_id=o.id
      WHERE r.campus_id=$1 AND r.legacy_id=$2 FOR UPDATE OF o`,[campus,next.id]);
    const delta=Number(next.status==='Registered')-Number(old.status==='Registered');
    if(delta>0&&(offer.status!=='Open'||offer.enrolled_count>=offer.seat_limit))
      throw failure('This offering is closed or full.',409);
    saved=await db.query(`UPDATE erp_students.course_registration SET status=$3,revision=$4
      WHERE campus_id=$1 AND legacy_id=$2 AND revision=$5`,[campus,next.id,next.status,next.revision,old.revision]);
    if(delta)await db.query('UPDATE erp_academics.course_offering SET enrolled_count=enrolled_count+$2 WHERE id=$1',[offer.id,delta]);
  }else{
    if(next.title!==old.title)throw failure('Class title comes from the linked course.',409);
    const {rows:[current]}=await db.query(`SELECT id,room_id,faculty_employee_id FROM erp_academics.scheduled_class
      WHERE campus_id=$1 AND legacy_id=$2 FOR UPDATE`,[campus,next.id]);
    if(next.date!==old.date||next.status==='Cancelled'){
      const linked=await db.query('SELECT 1 FROM erp_students.attendance_session WHERE campus_id=$1 AND scheduled_class_id=$2',[campus,current.id]);
      if(linked.rows.length)throw failure('This class already has an attendance session.',409);
    }
    if(next.status==='Scheduled'){
      const conflicts=await db.query(`SELECT 1 FROM erp_academics.scheduled_class WHERE campus_id=$1 AND id<>$2
        AND class_date=$3 AND start_time<$5 AND end_time>$4 AND status<>'Cancelled'
        AND (room_id=$6 OR faculty_employee_id=$7) LIMIT 1`,
      [campus,current.id,next.date,next.startTime,next.endTime,current.room_id,current.faculty_employee_id]);
      if(conflicts.rows.length)throw failure('Room or teacher already booked.',409);
    }
    saved=await db.query(`UPDATE erp_academics.scheduled_class
      SET class_date=$3,start_time=$4,end_time=$5,status=$6,revision=$7
      WHERE campus_id=$1 AND legacy_id=$2 AND revision=$8`,
    [campus,next.id,next.date,next.startTime,next.endTime,next.status,next.revision,old.revision]);
  }
  if((saved.rowCount??saved.affectedRows)!==1)throw failure('Record changed. Reload before saving.',409);
}

export async function attendanceRoster(db,campus,id,lock=false){
  const {rows:[session]}=await db.query(`SELECT id,status,revision,offering_id,session_date::text AS date
    FROM erp_students.attendance_session WHERE campus_id=$1 AND legacy_id=$2`+(lock?' FOR UPDATE':''),[campus,id]);
  if(!session)throw failure('Attendance session not found.',404);
  const {rows:roster}=await db.query(`SELECT s.id,s.admission_no AS "studentId",a.mark AS status
    FROM erp_students.course_registration r JOIN erp_students.student s ON s.id=r.student_id
    LEFT JOIN erp_students.attendance_record a ON a.session_id=$3 AND a.student_id=s.id
    WHERE r.campus_id=$1 AND r.offering_id=$2 AND r.status='Registered' ORDER BY s.admission_no`,
  [campus,session.offering_id,session.id]);
  return {session,roster};
}
export async function saveAcademicAttendance(db,campus,actor,input,previous){
  const {session,roster}=await attendanceRoster(db,campus,input.id,true);
  if(session.revision!==input.revision||session.status==='Locked')throw failure('Attendance changed or is locked.',409);
  const explicit=input.action==='markRoster';
  let marks;
  if(explicit){
    if(input.date!==undefined&&input.date!==session.date)throw failure('Date does not match the selected session.',400);
    if(!Array.isArray(input.records)||input.records.length!==roster.length||
      new Set(input.records.map(r=>r?.studentId)).size!==roster.length||
      !input.records.every(r=>roster.some(s=>s.studentId===r?.studentId)&&['Present','Absent','Late'].includes(r?.status)))
      throw failure('Select a status for the entire registered roster.',400);
    marks=new Map(input.records.map(r=>[r.studentId,r.status]));
  }else{
    if(input.date!==previous.date||input.title.trim()!==previous.title||input.links.length!==previous.links.length||
      input.links.some(id=>!previous.links.includes(id)))throw failure('Use the schedule to change a session’s date or course.',409);
    if(!Array.isArray(input.presentStudentIds)||new Set(input.presentStudentIds).size!==input.presentStudentIds.length||
       !input.presentStudentIds.every(id=>roster.some(r=>r.studentId===id)))throw failure('Choose registered students.',400);
    const present=new Set(input.presentStudentIds);
    marks=new Map(roster.filter(r=>present.has(r.studentId)||r.status==='Present').map(r=>[r.studentId,present.has(r.studentId)?'Present':'Absent']));
  }
  for(const r of roster){
    if(!marks.has(r.studentId))continue;
    await db.query(`INSERT INTO erp_students.attendance_record(campus_id,session_id,student_id,mark)
      VALUES($1,$2,$3,$4) ON CONFLICT(session_id,student_id) DO UPDATE SET mark=excluded.mark`,
    [campus,session.id,r.id,marks.get(r.studentId)]);
  }
  const status=explicit?'Marked':input.status??session.status;
  await db.query(`UPDATE erp_students.attendance_session SET status=$3,revision=revision+1,marked_by=$4,
    locked_at=CASE WHEN $3='Locked' THEN now() ELSE locked_at END WHERE campus_id=$1 AND id=$2`,[campus,session.id,status,actor]);
  const records=roster.map(r=>({student_id:r.studentId,status:marks.get(r.studentId)??r.status}));
  const revision=session.revision+1;
  return {...previous,id:input.id,revision,status,records,presentStudentIds:records.filter(r=>r.status==='Present').map(r=>r.student_id)};
}
