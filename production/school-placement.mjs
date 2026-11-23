import {classes} from '../public/school-catalog.mjs';

export const placements=`
  SELECT e.campus_id,e.student_id,e.year,e.section_id,e.roll,
    COALESCE(e.effective_on,GREATEST(make_date(left(e.year,4)::int,4,1),s.admission_date)) AS starts_on,
    NULL::date AS ends_before
  FROM erp_school.enrolment e JOIN erp_school.student s ON s.campus_id=e.campus_id AND s.id=e.student_id
  UNION ALL
  SELECT campus_id,student_id,year,section_id,roll,starts_on,ends_before FROM erp_school.placement_history
`;

export async function approvePlacement(db,{campus,actor},body,section,today,reason,fail){
  const find=async(sql,args)=>(await db.query(sql,args)).rows[0];
  const student=await find("SELECT id,revision FROM erp_school.student WHERE campus_id=$1 AND id=$2 AND status='Enrolled' FOR UPDATE",
    [campus,body.studentId]);
  if(!student)fail(404,'Enrolled student unavailable.');
  if(student.revision!==body.revision)fail(409,'Student record changed. Refresh before approving.');
  const transfer=body.action==='transfer';
  const prior=await find(`SELECT p.*,p.starts_on::text AS starts,c.grade FROM (${placements}) p
    JOIN erp_school.section c ON c.campus_id=p.campus_id AND c.id=p.section_id
    WHERE p.campus_id=$1 AND p.student_id=$2 AND p.ends_before IS NULL AND (NOT $3 OR p.year=$4)
    ORDER BY p.year DESC LIMIT 1`,[campus,student.id,transfer,section.year]);
  if(!prior)fail(409,'No prior placement for this change.');
  const day=body.effectiveOn;
  if(day<section.year.slice(0,4)+'-04-01'||day>String(Number(section.year.slice(0,4))+1)+'-03-31'||day<=prior.starts)
    fail(400,'Choose a date within the destination school year and after the prior placement.');
  if(transfer){
    if(prior.grade!==section.grade||prior.section_id===section.id||day>today)
      fail(400,'Transfer must be to another section in the same class and year, effective today or earlier.');
    if(await find('SELECT 1 FROM erp_school.attendance WHERE campus_id=$1 AND student_id=$2 AND section_id=$3 AND day>=$4 LIMIT 1',
      [campus,student.id,prior.section_id,day]))fail(409,'Choose a date after the last recorded attendance in the previous section.');
    if(await find(`SELECT 1 FROM (${placements}) p WHERE campus_id=$1 AND section_id=$2 AND roll=$3
      AND student_id<>$4 AND (ends_before IS NULL OR ends_before>$5::date) LIMIT 1`,[campus,section.id,body.roll,student.id,day]))
      fail(409,'Roll number overlaps another placement in the destination section.');
    await db.query('INSERT INTO erp_school.placement_history VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [campus,student.id,prior.year,prior.section_id,prior.roll,prior.starts,day,reason,actor]);
    await db.query('UPDATE erp_school.enrolment SET section_id=$4,roll=$5,effective_on=$6 WHERE campus_id=$1 AND student_id=$2 AND year=$3',
      [campus,student.id,prior.year,section.id,body.roll,day]);
  }else{
    const grade=classes.findIndex(([id])=>id===prior.grade);
    if(Number(section.year.slice(0,4))!==Number(prior.year.slice(0,4))+1||classes[grade+1]?.[0]!==section.grade)
      fail(400,'Promotion must be to the next class in the next academic year.');
    await db.query('INSERT INTO erp_school.enrolment VALUES($1,$2,$3,$4,$5,$6)',[campus,student.id,section.year,section.id,body.roll,day]);
  }
  await db.query('INSERT INTO erp_school.placement_approval(campus_id,request_id,student_id,section_id,action,effective_on,reason,approved_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
    [campus,body.requestId,student.id,section.id,body.action,day,reason,actor]);
  await db.query('UPDATE erp_school.student SET revision=revision+1 WHERE campus_id=$1 AND id=$2',[campus,student.id]);
  return student.id;
}
