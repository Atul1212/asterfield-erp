function approved(map,id){
  if(!map||!Object.hasOwn(map,id))throw Error('Missing approved academic mapping for '+id);
  return map[id];
}
const one=(items,label)=>{
  if(items.length!==1)throw Error('Expected one '+label);
  return items[0];
};

export async function normalizeAcademics(db,{campus,actor,mapping,pick,students,link,attendance}){
  const courses=new Map(),offerings=new Set(),sessions=new Map();
  for(const item of pick('06','record')){
    const target=approved(mapping.courses,item.id);
    const {rows}=await db.query(`UPDATE erp_academics.course SET legacy_id=$3,semester=$4,revision=$6
      WHERE campus_id=$1 AND id=$2 AND legacy_id IS NULL AND credits=$5 RETURNING id`,
    [campus,target,item.id,item.data.semester,item.data.credits,item.data.revision??1]);
    const course=one(rows,'approved course with matching credits for '+item.id);
    courses.set(item.id,course.id);
    await link(item,'course',course.id);
  }
  async function offering(target,source){
    const courseKey=one(source.data.links.filter(id=>courses.has(id)),'legacy course link for '+source.id);
    const {rows}=await db.query('SELECT id,term_id FROM erp_academics.course_offering WHERE campus_id=$1 AND id=$2 AND course_id=$3 FOR UPDATE',
      [campus,target,courses.get(courseKey)]);
    return one(rows,'approved offering for '+source.id);
  }
  for(const item of pick('07','record')){
    const m=approved(mapping.registrations,item.id);
    const target=await offering(m.offeringId,item);
    const studentKey=one(item.data.links.filter(id=>students.has(id)),'legacy student link for '+item.id);
    const {rows:[saved]}=await db.query(`INSERT INTO erp_students.course_registration
      (campus_id,legacy_id,student_id,offering_id,term_id,status,revision) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [campus,item.id,students.get(studentKey),target.id,target.term_id,item.data.status,item.data.revision??1]);
    offerings.add(target.id);
    await link(item,'registration',saved.id);
  }
  for(const target of offerings)await db.query(`UPDATE erp_academics.course_offering SET enrolled_count=(
    SELECT count(*) FROM erp_students.course_registration WHERE campus_id=$1 AND offering_id=$2 AND status='Registered')
    WHERE campus_id=$1 AND id=$2`,[campus,target]);

  async function scheduled(id,day){
    const {rows}=await db.query(`SELECT s.id,s.offering_id,o.course_id FROM erp_academics.scheduled_class s
      JOIN erp_academics.course_offering o ON o.id=s.offering_id
      WHERE s.campus_id=$1 AND s.id=$2 AND s.class_date=$3 AND s.status<>'Cancelled'`,[campus,id,day]);
    return one(rows,'approved scheduled class on '+day);
  }
  for(const item of pick('08','record')){
    const target=await scheduled(approved(mapping.classes,item.id),item.data.date);
    if(!item.data.links.some(id=>courses.get(id)===target.course_id))throw Error('Scheduled class course mismatch for '+item.id);
    const {rowCount}=await db.query('UPDATE erp_academics.scheduled_class SET legacy_id=$3,revision=$4 WHERE campus_id=$1 AND id=$2 AND legacy_id IS NULL',
      [campus,target.id,item.id,item.data.revision??1]);
    if(rowCount!==1)throw Error('Scheduled class already mapped.');
    await link(item,'class',target.id);
  }
  async function session(target,date,legacyId,title,status,revision){
    if(sessions.has(target.id))return sessions.get(target.id);
    const {rows:[result]}=await db.query(`INSERT INTO erp_students.attendance_session
      (campus_id,legacy_id,title,scheduled_class_id,offering_id,session_date,marked_by,status,revision)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [campus,legacyId,title,target.id,target.offering_id,date,actor,status,revision]);
    sessions.set(target.id,result.id);
    return result.id;
  }
  async function mark(target,sessionId,student,mark){
    const {rowCount}=await db.query(`INSERT INTO erp_students.attendance_record(campus_id,session_id,student_id,mark)
      SELECT $1,$2,r.student_id,$5 FROM erp_students.course_registration r
      WHERE r.campus_id=$1 AND r.offering_id=$3 AND r.student_id=$4 AND r.status='Registered'
      ON CONFLICT(session_id,student_id) DO UPDATE SET mark=excluded.mark
      WHERE erp_students.attendance_record.mark=excluded.mark`,[campus,sessionId,target.offering_id,student,mark]);
    if(rowCount!==1)throw Error('Attendance is outside the approved roster or conflicts with another source.');
  }
  for(const item of pick('09','record')){
    const target=await scheduled(approved(mapping.rollCalls,item.id),item.data.date);
    if(sessions.has(target.id)||!item.data.links.some(id=>courses.get(id)===target.course_id))throw Error('Duplicate or mismatched roll call '+item.id);
    const id=await session(target,item.data.date,item.id,item.data.title,item.data.status,item.data.revision??1);
    for(const studentKey of item.data.presentStudentIds??[]){
      if(!students.has(studentKey))throw Error('Unknown roll call student '+studentKey);
      await mark(target,id,students.get(studentKey),'Present');
    }
    await link(item,'attendance',id);
  }
  for(const {source_key,payload:row} of attendance){
    const m=approved(mapping.legacyAttendance,row.session_date);
    const target=await scheduled(m.classId,row.session_date);
    const studentKey=approved(mapping.legacyAttendanceStudents,row.student_id);
    if(!students.has(studentKey))throw Error('Legacy attendance student is missing: '+studentKey);
    const id=await session(target,row.session_date,'ATT-'+target.id,'Imported attendance','Marked',1);
    await mark(target,id,students.get(studentKey),row.status);
    await link({key:source_key,table:'attendance'},'attendance',id);
  }
  return {courses:courses.size,registrations:pick('07','record').length,classes:pick('08','record').length,
    attendanceSessions:sessions.size,legacyAttendanceMarks:attendance.length};
}
