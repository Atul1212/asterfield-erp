import {createHash,randomUUID} from 'node:crypto';
import {classes} from '../public/school-catalog.mjs';
import {modulePermissions,commandRoles,moduleAdmin,changeModulePolicy} from './school-modules.mjs';
import {studentAdmissionDetails,facultyDirectory,facultyProfile,saveFaculty} from './school-profiles.mjs';
import {approvePlacement,placements} from './school-placement.mjs';
import {changeService,processReceipt,storeDocument} from './school-operations.mjs';

export const schoolError=(status,message)=>Object.assign(Error(message),{status});
const fail=(status,message)=>{throw schoolError(status,message)};
const rows=async(db,sql,args)=>(await db.query(sql,args)).rows;
const one=async(db,sql,args)=>(await rows(db,sql,args))[0];
const key=()=>randomUUID();
const grade=value=>classes.some(([id])=>id===value);
const year=value=>/^20\d{2}-\d{2}$/.test(value)&&String(Number(value.slice(0,4))+1).slice(-2)===value.slice(-2);
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const time=value=>typeof value==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const uuid=value=>typeof value==='string'&&/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
const schoolToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format();
function activeSchoolYear(){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'numeric'}).formatToParts();
  const year=Number(parts.find(p=>p.type==='year').value)-(Number(parts.find(p=>p.type==='month').value)<4?1:0);
  return year+'-'+String(year+1).slice(-2);
}
function required(value,max,field){
  if(typeof value!=='string'||!value.trim()||value.trim().length>max)fail(400,'Check '+field+'.');
  return value.trim();
}
const email=v=>{
  const result=required(v,160,'email');
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result))fail(400,'Enter a valid email.');
  return result;
};
const mobile=v=>{
  if(typeof v!=='string'||!/^\+91[0-9]{10}$/.test(v))fail(400,'Enter a mobile number with +91 and ten digits.');
  return v;
};
function checkRole(context,...roles){
  if(!context.roles.some(r=>roles.includes(r)))fail(403,'School access denied.');
}

export function schoolStore(pool){
  const workspace=campus=>one(pool,'SELECT campus_id FROM erp_school.workspace WHERE campus_id=$1',[campus]);
  async function transact(work){
    const db=await pool.connect();
    try{await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE');const result=await work(db);await db.query('COMMIT');return result}
    catch(error){
      await db.query('ROLLBACK');
      if(error.code==='40001'||error.code==='23505')fail(409,'The record conflicts with an existing change. Refresh and try again.');
      throw error;
    }finally{db.release()}
  }
  async function sectionScope(db,context,id){
    const {campus,actor}=context;
    checkRole(context,'registrar','faculty');
    const section=await one(db,`SELECT s.*,EXISTS(SELECT 1 FROM erp_school.teacher_section t
      WHERE t.campus_id=s.campus_id AND t.section_id=s.id AND t.account_id=$3) AS assigned_teacher
      FROM erp_school.section s WHERE s.campus_id=$1 AND s.id=$2`,[campus,id,actor]);
    if(!section||!context.roles.includes('registrar')&&!section.assigned_teacher)fail(404,'Class section unavailable.');
    return section;
  }
  async function directory(context){
    const {campus,actor,roles}=context;
    checkRole(context,'registrar','faculty','parent','accounts');
    const modules=await modulePermissions(pool,context);
    const registrar=modules.classes.includes('registrar'),faculty=modules.classes.includes('faculty'),parent=modules['student-records'].includes('parent');
    const [sections,students]=await Promise.all([
      rows(pool,`SELECT s.* FROM erp_school.section s WHERE s.campus_id=$1 AND ($2 OR ($3 AND EXISTS(
        SELECT 1 FROM erp_school.teacher_section t WHERE t.campus_id=s.campus_id AND t.section_id=s.id AND t.account_id=$4)))
        ORDER BY year DESC,grade,code`,[campus,registrar,faculty,actor]),
      rows(pool,`SELECT s.id,s.name,s.status,e.roll,c.year,c.grade,c.code FROM erp_school.student s
        LEFT JOIN (${placements}) e ON e.campus_id=s.campus_id AND e.student_id=s.id AND e.year=$5
          AND e.starts_on<=$6::date AND (e.ends_before IS NULL OR e.ends_before>$6::date)
        LEFT JOIN erp_school.section c ON c.campus_id=e.campus_id AND c.id=e.section_id
        WHERE s.campus_id=$1 AND ($2 OR ($3 AND EXISTS(SELECT 1 FROM erp_school.parent_child p
        WHERE p.campus_id=s.campus_id AND p.student_id=s.id AND p.account_id=$4))) ORDER BY s.name`,[campus,modules['student-records'].some(r=>r==='registrar'||r==='accounts'),parent,actor,activeSchoolYear(),schoolToday()])
    ]);
    const enquiries=modules.admissions.includes('registrar')?await rows(pool,`SELECT q.*,s.id AS student_id FROM erp_school.enquiry q
      LEFT JOIN erp_school.student s ON s.campus_id=q.campus_id AND s.admission_reference=q.id WHERE q.campus_id=$1 ORDER BY q.created_at DESC`,[campus]):[];
    return {roles,modules,sections,students,enquiries};
  }
  async function classView(context,id,day){
    const modules=await modulePermissions(pool,context);
    const classRoles=modules.classes.filter(r=>r==='registrar'||r==='faculty');
    const section=await sectionScope(pool,{...context,roles:classRoles},id);
    const scoped=classRoles.filter(r=>r==='registrar'||section.assigned_teacher);
    const available=feature=>modules[feature].some(r=>scoped.includes(r));
    const canTakeAttendance=available('attendance'),canAssess=available('assessments');
    delete section.assigned_teacher;
    if(day&&!canTakeAttendance)fail(403,'Attendance is turned off for your department.');
    if(day&&!date(day))fail(400,'Choose a valid attendance date.');
    const args=[context.campus,id];
    const roster=day?await rosterFor(pool,section,day):await rosterFor(pool,section,null);
    const [subjects,periods,assessments]=await Promise.all([
      rows(pool,'SELECT id,code,title FROM erp_school.subject WHERE campus_id=$1 AND section_id=$2 ORDER BY code',args),
      rows(pool,`SELECT p.day,p.starts::text,p.ends::text,p.teacher,p.room,s.title AS subject FROM erp_school.period p
        JOIN erp_school.subject s ON s.campus_id=p.campus_id AND s.id=p.subject_id WHERE s.campus_id=$1 AND s.section_id=$2 ORDER BY p.day,p.starts`,args),
      canAssess?rows(pool,`SELECT a.id,a.title,a.term,a.maximum,s.title AS subject FROM erp_school.assessment a JOIN erp_school.subject s ON s.campus_id=a.campus_id AND s.id=a.subject_id
        WHERE s.campus_id=$1 AND s.section_id=$2 ORDER BY a.term,a.title`,args):[]
    ]);
    return {section,roster,subjects,periods,assessments,canTakeAttendance,canAssess,canEditClass:scoped.includes('registrar')};
  }
  async function profile(context,id){
    const {campus,actor}=context;
    const modules=await modulePermissions(pool,context);
    const profileRoles=modules['student-records'];
    checkRole({...context,roles:profileRoles},'registrar','accounts','parent');
    const full=profileRoles.includes('registrar'),staff=full||profileRoles.includes('accounts');
    const student=await one(pool,`SELECT s.id,s.name,s.status,s.admission_date::text,s.revision,
      CASE WHEN $3 THEN s.email END AS email,CASE WHEN $3 THEN s.mobile END AS mobile,
      CASE WHEN $3 THEN s.guardian_name END AS guardian_name,CASE WHEN $3 THEN s.guardian_mobile END AS guardian_mobile,
      CASE WHEN $3 THEN s.admission_reference END AS admission_reference,
      CASE WHEN $3 THEN s.admission_details END AS admission_details, EXISTS(SELECT 1 FROM erp_school.parent_child p
        WHERE p.campus_id=s.campus_id AND p.student_id=s.id AND p.account_id=$4) AS linked_child
      FROM erp_school.student s WHERE s.campus_id=$1 AND s.id=$2`,[campus,id,full,actor]);
    if(!student||!staff&&(!profileRoles.includes('parent')||!student.linked_child))fail(404,'Student unavailable.');
    const scoped=profileRoles.filter(r=>r!=='parent'||student.linked_child);
    const has=feature=>modules[feature].some(r=>scoped.includes(r));
    const canViewTimetable=has('classes'),canViewAttendance=has('attendance'),canViewMarks=has('assessments'),canViewFees=has('fees');
    delete student.linked_child;
    const args=[campus,id];
    const enrolments=await rows(pool,`SELECT c.id,c.year,c.grade,c.code,e.roll,e.starts_on::text,e.ends_before::text
      FROM (${placements}) e JOIN erp_school.section c ON c.campus_id=e.campus_id AND c.id=e.section_id
      WHERE e.campus_id=$1 AND e.student_id=$2 ORDER BY e.year DESC,e.starts_on DESC`,args);
    const today=schoolToday();
    const currentPlacement=enrolments.find(row=>row.year===activeSchoolYear()&&row.starts_on<=today&&(!row.ends_before||row.ends_before>today))??null;
    const attendance=canViewAttendance?await rows(pool,`SELECT a.day::text,a.mark,c.grade,c.code FROM erp_school.attendance a JOIN erp_school.section c
      ON c.campus_id=a.campus_id AND c.id=a.section_id WHERE a.campus_id=$1 AND a.student_id=$2 ORDER BY a.day DESC LIMIT 90`,args):[];
    const marks=canViewMarks?await rows(pool,`SELECT a.title,a.term,a.maximum,m.score,s.title AS subject,c.grade,c.code,c.year FROM erp_school.mark m
      JOIN erp_school.assessment a ON a.campus_id=m.campus_id AND a.id=m.assessment_id JOIN erp_school.subject s
      ON s.campus_id=a.campus_id AND s.id=a.subject_id JOIN erp_school.section c ON c.campus_id=s.campus_id AND c.id=s.section_id
      WHERE m.campus_id=$1 AND m.student_id=$2 ORDER BY c.year DESC,a.term,a.title`,args):[];
    const periods=canViewTimetable&&currentPlacement?await rows(pool,`SELECT p.day,p.starts::text,p.ends::text,p.teacher,p.room,s.title AS subject
      FROM erp_school.period p JOIN erp_school.subject s ON s.campus_id=p.campus_id AND s.id=p.subject_id
      WHERE p.campus_id=$1 AND s.section_id=$2 ORDER BY p.day,p.starts`,[campus,currentPlacement.id]):[];
    const invoices=canViewFees?await rows(pool,`SELECT i.id,i.title,i.due_on::text,
      COALESCE((SELECT jsonb_agg(to_jsonb(l)-'campus_id'-'invoice_id'||jsonb_build_object('amount_paise',l.amount_paise::text)) FROM erp_school.invoice_line l WHERE l.campus_id=i.campus_id AND l.invoice_id=i.id),'[]'::jsonb) AS lines,
      COALESCE((SELECT jsonb_agg(to_jsonb(p)-'campus_id'-'invoice_id'||jsonb_build_object('amount_paise',p.amount_paise::text,
        'reconciled',r.payment_id IS NOT NULL,'refunds',COALESCE((SELECT jsonb_agg(jsonb_build_object(
          'amount_paise',f.amount_paise::text,'refunded_on',f.refunded_on,'reference',f.reference))
          FROM erp_school.payment_refund f WHERE f.campus_id=p.campus_id AND f.payment_id=p.id),'[]'::jsonb)))
        FROM erp_school.payment p LEFT JOIN erp_school.payment_reconciliation r ON r.campus_id=p.campus_id AND r.payment_id=p.id
        WHERE p.campus_id=i.campus_id AND p.invoice_id=i.id),'[]'::jsonb) AS payments
      FROM erp_school.invoice i WHERE i.campus_id=$1 AND student_id=$2 ORDER BY due_on`,args):[];
    const services=full?await rows(pool,`SELECT id,service,reference,label,started_on::text,due_on::text,closed_on::text
      FROM erp_school.student_service WHERE campus_id=$1 AND student_id=$2 AND service=ANY($3::text[]) ORDER BY started_on DESC`,
      [...args,['library','transport'].filter(name=>has(name))]):[];
    const documents=full&&has('documents')?await documentList(context,'student_id',id):[];
    return {student,enrolments,currentPlacement,attendance,marks,periods,invoices,services,documents,canViewTimetable,canViewAttendance,canViewMarks,canViewFees,
      canViewAcademics:canViewTimetable||canViewAttendance||canViewMarks};
  }
  async function rosterFor(db,section,day){
    const args=[section.campus_id,section.id];
    if(day){
      const start=Number(section.year.slice(0,4));
      if(day<start+'-04-01'||day>(start+1)+'-03-31')fail(400,'Date is outside the class academic year.');
      const saved=await rows(db,`SELECT a.student_id AS id,a.roll,s.name,a.mark FROM erp_school.attendance a
        JOIN erp_school.student s ON s.campus_id=a.campus_id AND s.id=a.student_id
        WHERE a.campus_id=$1 AND a.section_id=$2 AND a.day=$3 ORDER BY a.roll`,[...args,day]);
      if(saved.length)return saved;
    }
    return rows(db,`SELECT s.id,s.name,e.roll,NULL AS mark FROM (${placements}) e JOIN erp_school.student s
      ON s.campus_id=e.campus_id AND s.id=e.student_id WHERE e.campus_id=$1 AND e.section_id=$2 AND s.status='Enrolled'
      AND ($3::date IS NULL AND e.ends_before IS NULL OR $3::date IS NOT NULL AND
        e.starts_on<=$3::date AND (e.ends_before IS NULL OR e.ends_before>$3::date))
      ORDER BY e.roll`,[...args,day]);
  }
  async function command(context,body){
    const {campus,actor}=context;
    if(!uuid(body.requestId))fail(400,'A request UUID is required.');
    const digest=createHash('sha256').update(JSON.stringify(body)).digest('hex');
    return transact(async db=>{
      const modules=await modulePermissions(db,context);
      const actionContext={...context,roles:commandRoles(modules,context.roles,body)};
      const replay=await one(db,'SELECT actor_id,payload_hash,result FROM erp_school.command WHERE campus_id=$1 AND request_id=$2',[campus,body.requestId]);
      if(replay){
        if(replay.actor_id!==actor||replay.payload_hash!==digest)fail(409,'Request ID is already in use.');
        if(['attendance','assessment','marks'].includes(body.action))await sectionScope(db,actionContext,body.sectionId);
        else if(['invoice','charge','payment','reconcile','refund'].includes(body.action))checkRole(actionContext,'registrar','accounts');
        else checkRole(actionContext,'registrar');
        return replay.result;
      }
      let target;
      switch(body.action){
        case 'library-open':
        case 'library-close':
        case 'transport-open':
        case 'transport-close':
          checkRole(actionContext,'registrar');
          target=await changeService(db,campus,body,key(),{date,required,fail});
          break;
        case 'document-student':
        case 'document-faculty':
          checkRole(actionContext,'registrar');
          target=await storeDocument(db,campus,body,key(),{required,fail});
          break;
        case 'reconcile':
        case 'refund':
          checkRole(actionContext,'registrar','accounts');
          target=await processReceipt(db,campus,body,key(),{date,integer,required,fail});
          break;
        case 'faculty-profile':
          checkRole(actionContext,'registrar');
          target=await saveFaculty(db,campus,body,key());
          break;
        case 'department':
        case 'module-toggle':
        case 'department-member':
          target=await changeModulePolicy(db,context,body,key());
          break;
        case 'section':{
          checkRole(actionContext,'registrar');
          if(!grade(body.grade)||!year(body.year))fail(400,'Choose a class and consecutive academic year.');
          const code=required(body.code,12,'section code').toUpperCase();
          if(!/^[A-Z][A-Z0-9-]*$/.test(code))fail(400,'Invalid section code.');
          target=key();
          await db.query('INSERT INTO erp_school.section VALUES($1,$2,$3,$4,$5)',[campus,target,body.year,body.grade,code]);break;
        }
        case 'teacher':
        case 'parent':{
          checkRole(actionContext,'registrar');
          if(!uuid(body.accountId))fail(400,'Enter the account UUID provided by identity administration.');
          const teacher=body.action==='teacher',isGrant=body.grant===true;
          target=required(teacher?body.sectionId:body.studentId,100,'assignment target');
          const found=await one(db,teacher?'SELECT id FROM erp_school.section WHERE campus_id=$1 AND id=$2':'SELECT id FROM erp_school.student WHERE campus_id=$1 AND id=$2',[campus,target]);
          if(!found)fail(404,'Assignment target unavailable.');
          const table=teacher?'teacher_section':'parent_child',column=teacher?'section_id':'student_id';
          if(isGrant){
            const active=await one(db,`SELECT 1 FROM erp_identity.membership m JOIN erp_identity.account a ON a.id=m.account_id
              WHERE m.campus_id=$1 AND m.account_id=$2 AND m.role=$3 AND m.active AND a.active`,[campus,body.accountId,teacher?'faculty':'parent']);
            if(!active)fail(400,'The account needs an active matching campus membership first.');
            await db.query('INSERT INTO erp_school.'+table+' VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[campus,target,body.accountId]);
          }else await db.query('DELETE FROM erp_school.'+table+' WHERE campus_id=$1 AND '+column+'=$2 AND account_id=$3',[campus,target,body.accountId]);
          break;
        }
        case 'review':{
          checkRole(actionContext,'registrar');target=body.id;
          const expected=new Map([['Reviewing','New'],['Contacted','Reviewing'],['Closed','Contacted']]).get(body.status);
          if(!expected)fail(400,'Choose the next enquiry status.');
          const updated=await db.query('UPDATE erp_school.enquiry SET status=$3 WHERE campus_id=$1 AND id=$2 AND status=$4',[campus,target,body.status,expected]);
          if(updated.rowCount!==1)fail(409,'Enquiry status has changed.');
          break;
        }
        case 'transfer':
        case 'promotion':{
          checkRole(actionContext,'registrar');
          if(!integer(body.roll,1,9999)||!date(body.effectiveOn))fail(400,'Enter a valid roll number and effective date.');
          const section=await sectionScope(db,actionContext,body.sectionId);
          target=await approvePlacement(db,actionContext,body,section,schoolToday(),required(body.reason,300,'approval reason'),fail);
          break;
        }
        case 'student':{
          checkRole(actionContext,'registrar');
          const section=await sectionScope(db,actionContext,body.sectionId);
          if(!integer(body.roll,1,9999)||!date(body.admissionDate))fail(400,'Enter a valid roll number and admission date.');
          const name=required(body.name,80,'student name'),mail=email(body.email),phone=mobile(body.mobile);
          const guardian=required(body.guardianName,80,'guardian name'),guardianPhone=mobile(body.guardianMobile);
          const admissionDetails=studentAdmissionDetails(body.details,body.admissionDate);
          const details=admissionDetails===null?null:JSON.stringify(admissionDetails);
          target=body.id||key();
          const source=body.enquiryId||null;
          if(body.id){
            const placed=await rows(db,'SELECT section_id,roll FROM erp_school.enrolment WHERE campus_id=$1 AND student_id=$2',[campus,target]);
            if(placed.length&&!placed.some(p=>p.section_id===section.id&&p.roll===body.roll))
              fail(409,'Use the placement approval form for transfers and promotions.');
            const updated=await db.query(`UPDATE erp_school.student SET name=$3,email=$4,mobile=$5,admission_date=$6,
              guardian_name=$7,guardian_mobile=$8,admission_details=COALESCE(admission_details||$10::jsonb,admission_details),revision=revision+1
              WHERE campus_id=$1 AND id=$2 AND revision=$9`,[campus,target,name,mail,phone,body.admissionDate,guardian,guardianPhone,body.revision,details]);
            if(updated.rowCount!==1)fail(409,'Student record changed.');
          }else{
            if(source&&!await one(db,`UPDATE erp_school.enquiry SET status='Admitted'
              WHERE campus_id=$1 AND id=$2 AND status='Contacted' AND grade=$3 AND lower(email)=lower($4) RETURNING id`,
              [campus,source,section.grade,mail]))fail(409,'Enquiry must be contacted, available and match this class and email.');
            await db.query(`INSERT INTO erp_school.student(campus_id,id,name,email,mobile,status,admission_date,guardian_name,guardian_mobile,admission_reference,admission_details)
              VALUES($1,$2,$3,$4,$5,'Enrolled',$6,$7,$8,$9,COALESCE($10::jsonb,'{}'::jsonb))`,
            [campus,target,name,mail,phone,body.admissionDate,guardian,guardianPhone,source,details]);
          }
          await db.query(`INSERT INTO erp_school.enrolment VALUES($1,$2,$3,$4,$5) ON CONFLICT(campus_id,student_id,year)
            DO NOTHING`,[campus,target,section.year,section.id,body.roll]);break;
        }
        case 'attendance':{
          const section=await sectionScope(db,actionContext,body.sectionId);
          if(!date(body.day))fail(400,'Choose a valid attendance date.');
          target=section.id;
          const roster=await rosterFor(db,section,body.day);
          if(!roster.length||!Array.isArray(body.records)||body.records.length!==roster.length||
            new Set(body.records.map(r=>r?.id)).size!==roster.length||
            !body.records.every(r=>roster.some(s=>s.id===r?.id)&&['Present','Absent','Late','Excused'].includes(r.mark)))
            fail(400,'Mark each student on this class roster.');
          for(const r of body.records)await db.query(`INSERT INTO erp_school.attendance VALUES($1,$2,$3,$4,$5,$6)
            ON CONFLICT(campus_id,section_id,day,student_id) DO UPDATE SET mark=excluded.mark`,
          [campus,section.id,body.day,r.id,r.mark,roster.find(s=>s.id===r.id).roll]);
          break;
        }
        case 'subject':
        case 'period':
        case 'assessment':
        case 'marks':{
          const section=await sectionScope(db,actionContext,body.sectionId);
          target=key();
          if(body.action==='subject'){
            checkRole(actionContext,'registrar');
            await db.query('INSERT INTO erp_school.subject VALUES($1,$2,$3,$4,$5)',[campus,section.id,target,
              required(body.code,24,'subject code').toUpperCase(),required(body.title,80,'subject name')]);
            break;
          }
          if(body.action==='marks'){
            const assessment=await one(db,`SELECT a.maximum FROM erp_school.assessment a JOIN erp_school.subject s ON s.campus_id=a.campus_id AND s.id=a.subject_id
              JOIN erp_school.enrolment e ON e.campus_id=s.campus_id AND e.section_id=s.section_id
              JOIN erp_school.student p ON p.campus_id=e.campus_id AND p.id=e.student_id
              WHERE a.campus_id=$1 AND s.section_id=$2 AND a.id=$3 AND e.student_id=$4 AND p.status='Enrolled'`,
            [campus,section.id,body.assessmentId,body.studentId]);
            if(!assessment||!integer(body.score,0,assessment.maximum))fail(400,'Choose an enrolled student and marks within the maximum.');
            target=body.studentId;
            await db.query('INSERT INTO erp_school.mark VALUES($1,$2,$3,$4) ON CONFLICT(campus_id,assessment_id,student_id) DO UPDATE SET score=excluded.score',
              [campus,body.assessmentId,target,body.score]);break;
          }
          const subject=await one(db,'SELECT id FROM erp_school.subject WHERE campus_id=$1 AND section_id=$2 AND id=$3',[campus,section.id,body.subjectId]);
          if(!subject)fail(400,'Choose a subject from the class.');
          if(body.action==='assessment'){
            if(!integer(body.maximum,1,1000))fail(400,'Enter a maximum from 1 to 1000.');
            await db.query('INSERT INTO erp_school.assessment VALUES($1,$2,$3,$4,$5,$6)',
              [campus,subject.id,target,required(body.term,40,'term'),required(body.title,80,'assessment'),body.maximum]);
          }else{
            checkRole(actionContext,'registrar');
            const teacher=required(body.teacher,80,'teacher'),room=required(body.room,40,'room');
            if(!integer(body.day,1,7)||!time(body.starts)||!time(body.ends)||body.starts>=body.ends)fail(400,'Enter a valid period.');
            const clash=await one(db,`SELECT 1 FROM erp_school.period p JOIN erp_school.subject s ON s.campus_id=p.campus_id AND s.id=p.subject_id
              JOIN erp_school.section c ON c.campus_id=s.campus_id AND c.id=s.section_id WHERE p.campus_id=$1 AND c.year=$2
              AND p.day=$3 AND p.starts<$5 AND p.ends>$4 AND(s.section_id=$6 OR lower(p.teacher)=lower($7) OR lower(p.room)=lower($8)) LIMIT 1`,
            [campus,section.year,body.day,body.starts,body.ends,section.id,teacher,room]);
            if(clash)fail(409,'Class, room or teacher has an overlapping period.');
            await db.query('INSERT INTO erp_school.period VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
              [campus,subject.id,target,body.day,body.starts,body.ends,teacher,room]);
          }
          break;
        }
        case 'invoice':
        case 'charge':
        case 'payment':{
          checkRole(actionContext,'accounts','registrar');target=key();
          if(body.action==='invoice'){
            if(!date(body.dueOn))fail(400,'Enter a due date.');
            if(!await one(db,'SELECT 1 FROM erp_school.student WHERE campus_id=$1 AND id=$2',[campus,body.studentId]))fail(404,'Student unavailable.');
            await db.query('INSERT INTO erp_school.invoice VALUES($1,$2,$3,$4,$5)',[campus,target,body.studentId,required(body.title,100,'invoice title'),body.dueOn]);
          }else{
            if(!integer(body.amountPaise,1,100000000000))fail(400,'Enter a valid amount.');
            if(!await one(db,'SELECT 1 FROM erp_school.invoice WHERE campus_id=$1 AND id=$2 FOR UPDATE',[campus,body.invoiceId]))fail(404,'Invoice unavailable.');
            if(body.action==='charge'){
              await db.query('INSERT INTO erp_school.invoice_line VALUES($1,$2,$3,\'charge\',$4,$5,$6)',[campus,body.invoiceId,target,
                required(body.category,40,'category'),required(body.label,100,'charge label'),body.amountPaise]);
            }else{
              if(!date(body.paidOn)||!['Cash','UPI','Bank transfer','Card','Cheque'].includes(body.method))fail(400,'Choose a payment date and mode.');
              const {balance}=await one(db,`SELECT COALESCE((SELECT SUM(CASE WHEN kind='charge' THEN amount_paise ELSE -amount_paise END) FROM erp_school.invoice_line WHERE campus_id=$1 AND invoice_id=$2),0)
                -COALESCE((SELECT SUM(amount_paise) FROM erp_school.payment WHERE campus_id=$1 AND invoice_id=$2),0)
                +COALESCE((SELECT SUM(f.amount_paise) FROM erp_school.payment_refund f JOIN erp_school.payment p
                  ON p.campus_id=f.campus_id AND p.id=f.payment_id WHERE p.campus_id=$1 AND p.invoice_id=$2),0) AS balance`,[campus,body.invoiceId]);
              if(BigInt(body.amountPaise)>BigInt(balance))fail(409,'Payment exceeds outstanding balance.');
              await db.query('INSERT INTO erp_school.payment VALUES($1,$2,$3,$4,$5,$6,$7)',[campus,body.invoiceId,target,body.amountPaise,body.method,required(body.reference,100,'payment reference'),body.paidOn]);
            }
          }
          break;
        }
        default:fail(400,'Choose a supported school action.');
      }
      await db.query('INSERT INTO erp_school.audit(campus_id,actor_id,action,target) VALUES($1,$2,$3,$4)',[campus,actor,body.action,target]);
      const result={id:target,saved:true};
      await db.query('INSERT INTO erp_school.command VALUES($1,$2,$3,$4,$5)',[campus,body.requestId,actor,digest,JSON.stringify(result)]);
      return result;
    });
  }
  async function enquiry(campus,body){
    if(!grade(body.grade)||body.consent!==true)fail(400,'Select a class and confirm enquiry consent.');
    if(!uuid(body.requestId))fail(400,'A request UUID is required.');
    const id=body.requestId;
    const name=required(body.name,80,'applicant name'),mail=email(body.email);
    const message=typeof body.message==='string'&&body.message.trim()?required(body.message,500,'message'):'';
    const saved=await pool.query(`INSERT INTO erp_school.enquiry(campus_id,id,name,email,grade,message,status)
      VALUES($1,$2,$3,$4,$5,$6,'New') ON CONFLICT(campus_id,id) DO NOTHING`,[campus,id,name,mail,body.grade,message]);
    if(saved.rowCount!==1){
      const prior=await one(pool,'SELECT name,email,grade,message FROM erp_school.enquiry WHERE campus_id=$1 AND id=$2',[campus,id]);
      if(!prior||prior.name!==name||prior.email!==mail||prior.grade!==body.grade||prior.message!==message)
        fail(409,'Request ID is already in use.');
    }
    return {id};
  }
  const facultyGrants=async context=>(await modulePermissions(pool,context))['faculty-records'];
  const documentList=(context,column,id)=>rows(pool,`SELECT id,label,created_at::date::text FROM erp_school.document
    WHERE campus_id=$1 AND ${column}=$2 ORDER BY created_at DESC`,[context.campus,id]);
  async function document(context,id){
    const modules=await modulePermissions(pool,context);
    if(!modules.documents.includes('registrar'))fail(403,'Document access denied.');
    const result=await one(pool,`SELECT bytes FROM erp_school.document WHERE campus_id=$1 AND id=$2
      AND ((student_id IS NOT NULL AND $3) OR (faculty_id IS NOT NULL AND $4))`,
    [context.campus,id,modules['student-records'].includes('registrar'),modules['faculty-records'].includes('registrar')]);
    if(!result)fail(404,'Document unavailable.');
    return result.bytes;
  }
  async function report(context){
    const modules=await modulePermissions(pool,context);
    if(!modules.reports.includes('registrar'))fail(403,'Reports access denied.');
    const args=[context.campus,schoolToday(),activeSchoolYear()];
    const sections=await rows(pool,`SELECT c.grade,c.code,COUNT(p.student_id)::int AS enrolled FROM erp_school.section c
      LEFT JOIN (${placements}) p ON p.campus_id=c.campus_id AND p.section_id=c.id AND p.starts_on<=$2::date
        AND (p.ends_before IS NULL OR p.ends_before>$2::date)
        AND EXISTS(SELECT 1 FROM erp_school.student s WHERE s.campus_id=p.campus_id AND s.id=p.student_id AND s.status='Enrolled')
      WHERE c.campus_id=$1 AND c.year=$3 GROUP BY c.grade,c.code ORDER BY c.grade,c.code`,args);
    const services=await rows(pool,`SELECT service,COUNT(*)::int AS active FROM erp_school.student_service
      WHERE campus_id=$1 AND service=ANY($2::text[]) AND closed_on IS NULL GROUP BY service`,
    [context.campus,['library','transport'].filter(name=>modules[name].includes('registrar'))]);
    return {asOf:args[1],year:args[2],sections,services};
  }
  return {workspace,directory,classView,profile,command,enquiry,moduleAdmin:context=>moduleAdmin(pool,context),
    document,report,
    facultyDirectory:async context=>facultyDirectory(pool,context.campus,context.actor,await facultyGrants(context)),
    facultyProfile:async(context,id)=>{
      const modules=await modulePermissions(pool,context);
      const result=await facultyProfile(pool,context.campus,context.actor,id,modules['faculty-records']);
      if(modules.documents.includes('registrar')&&modules['faculty-records'].includes('registrar'))
        result.documents=await documentList(context,'faculty_id',id);
      return result;
    }};
}
