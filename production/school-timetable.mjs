export async function readPeriods(db,campus,section){
  const {rows}=await db.query(`SELECT p.id,p.subject_id,p.revision,p.day,p.starts::text,p.ends::text,p.faculty_id,p.room_id,
    COALESCE(f.name,p.teacher) AS teacher,COALESCE(r.name,p.room) AS room,s.title AS subject
    FROM erp_school.period p JOIN erp_school.subject s ON s.campus_id=p.campus_id AND s.id=p.subject_id
    LEFT JOIN erp_school.faculty_profile f ON f.campus_id=p.campus_id AND f.id=p.faculty_id
    LEFT JOIN erp_school.room r ON r.campus_id=p.campus_id AND r.id=p.room_id
    WHERE p.campus_id=$1 AND s.section_id=$2 ORDER BY p.day,p.starts`,[campus,section]);
  return rows;
}

export async function timetableResources(db,campus,section){
  const teachers=await db.query(`SELECT f.id,f.name,f.employee_code FROM erp_school.faculty_profile f
    JOIN erp_school.teacher_section t ON t.campus_id=f.campus_id AND t.account_id=f.account_id
    JOIN erp_identity.account a ON a.id=f.account_id AND a.active
    JOIN erp_identity.membership m ON m.account_id=f.account_id AND m.campus_id=f.campus_id AND m.role='faculty' AND m.active
    WHERE f.campus_id=$1 AND t.section_id=$2 AND f.status='Active' ORDER BY f.name,f.employee_code`,[campus,section]);
  const rooms=await db.query('SELECT id,code,name FROM erp_school.room WHERE campus_id=$1 ORDER BY code',[campus]);
  return {teachers:teachers.rows,rooms:rooms.rows};
}

export async function savePeriod(db,campus,section,subject,body,id,{integer,time,fail}){
  if(!integer(body.day,1,7)||!time(body.starts)||!time(body.ends)||body.starts>=body.ends)fail(400,'Enter a valid period.');
  const {teachers,rooms}=await timetableResources(db,campus,section.id);
  const teacher=teachers.find(row=>row.id===body.facultyId),room=rooms.find(row=>row.id===body.roomId);
  if(!teacher||!room)fail(400,'Select an active teacher assigned to this section and a campus room.');
  const {rowCount}=await db.query(`SELECT 1 FROM erp_school.period p
    JOIN erp_school.subject s ON s.campus_id=p.campus_id AND s.id=p.subject_id
    JOIN erp_school.section c ON c.campus_id=s.campus_id AND c.id=s.section_id
    WHERE p.campus_id=$1 AND c.year=$2 AND p.day=$3 AND p.starts<$5 AND p.ends>$4
    AND (s.section_id=$6 OR p.faculty_id=$7 OR p.room_id=$8
      OR (p.faculty_id IS NULL AND lower(p.teacher)=lower($9))
      OR (p.room_id IS NULL AND lower(p.room) IN (lower($10),lower($11))))
    AND p.id<>$12 LIMIT 1`,
  [campus,section.year,body.day,body.starts,body.ends,section.id,teacher.id,room.id,teacher.name,room.name,room.code,id]);
  if(rowCount)fail(409,'Class, room or teacher has an overlapping period.');
  const values=[campus,id,subject.id,body.day,body.starts,body.ends,teacher.name,room.name,teacher.id,room.id];
  if(body.id){
    const result=await db.query(`UPDATE erp_school.period SET day=$4,starts=$5,ends=$6,teacher=$7,room=$8,faculty_id=$9,room_id=$10,
      revision=revision+1 WHERE campus_id=$1 AND id=$2 AND subject_id=$3 AND revision=$11`,[...values,body.revision]);
    if(!result.rowCount)fail(409,'Period changed or is outside the selected subject.');
  }else await db.query(`INSERT INTO erp_school.period(campus_id,id,subject_id,day,starts,ends,teacher,room,faculty_id,room_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,values);
  return id;
}
