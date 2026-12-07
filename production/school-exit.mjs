import {placements} from './school-placement.mjs';

export async function approveExit(db,{campus,actor},body,{date,today,required,fail}){
  const find=async(sql,args)=>(await db.query(sql,args)).rows[0];
  const id=body.studentId,day=body.effectiveOn;
  if(!['Withdrawn','Graduated'].includes(body.outcome)||!date(day)||day>today)
    fail(400,'Choose an exit outcome and an effective date on or before today.');
  const reason=required(body.reason,300,'exit reason');
  const student=await find(`SELECT revision,status FROM erp_school.student WHERE campus_id=$1 AND id=$2 FOR UPDATE`,[campus,id]);
  if(!student)fail(404,'Student unavailable.');
  if(student.revision!==body.revision||!['Enrolled','Leave'].includes(student.status))
    fail(409,'Student status changed. Reload the student profile.');
  const section=await find(`SELECT s.id,s.grade FROM (${placements}) p JOIN erp_school.section s
    ON s.campus_id=p.campus_id AND s.id=p.section_id
    WHERE p.campus_id=$1 AND p.student_id=$2 AND p.starts_on<=$3::date
    AND (p.ends_before IS NULL OR p.ends_before>$3::date) AND $3::date<=make_date(left(p.year,4)::int+1,4,1)
    ORDER BY p.starts_on DESC LIMIT 1`,[campus,id,day]);
  if(!section||body.outcome==='Graduated'&&section.grade!=='12')
    fail(400,'Select a date with an active placement. Graduation requires Class 12.');
  if(await find('SELECT 1 FROM erp_school.attendance WHERE campus_id=$1 AND student_id=$2 AND day>=$3 LIMIT 1',[campus,id,day]))
    fail(409,'Choose an effective date after the most recent saved attendance.');
  await db.query('INSERT INTO erp_school.student_exit(campus_id,student_id,section_id,outcome,effective_on,reason,approved_by) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [campus,id,section.id,body.outcome,day,reason,actor]);
  await db.query('UPDATE erp_school.student SET status=$3,revision=revision+1 WHERE campus_id=$1 AND id=$2',[campus,id,body.outcome]);
  await db.query(`UPDATE erp_school.student_service SET closed_on=GREATEST(started_on,$3::date)
    WHERE campus_id=$1 AND student_id=$2 AND service='transport' AND closed_on IS NULL`,[campus,id,day]);
  return id;
}
