import {createHash,randomUUID} from 'node:crypto';
import {classes} from '../public/school-catalog.mjs';
import {modulePermissions,commandRoles,moduleAdmin,changeModulePolicy,schoolRoles,serviceRoles} from './school-modules.mjs';
import {studentAdmissionDetails,facultyDirectory,facultyProfile,saveFaculty} from './school-profiles.mjs';
import {approvePlacement,placements} from './school-placement.mjs';
import {changeService,processReceipt,storeDocument} from './school-operations.mjs';
import {readPeriods,savePeriod,timetableResources} from './school-timetable.mjs';
import {approveExit} from './school-exit.mjs';
import {changePayroll,payrollActionRoles,payrollRegister} from './school-payroll.mjs';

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
const schoolToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date());
const sectionCode=value=>/^[A-Z0-9][A-Z0-9-]{0,11}$/.test(value);
const withinYear=(day,year)=>day>=year.slice(0,4)+'-04-01'&&day<=String(Number(year.slice(0,4))+1)+'-03-31';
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
  const attendanceVersion=async(db,campus,section,day)=>(await one(db,`SELECT COALESCE(
    (SELECT revision FROM erp_school.attendance_revision WHERE campus_id=$1 AND section_id=$2 AND day=$3),
    (SELECT 1 FROM erp_school.attendance WHERE campus_id=$1 AND section_id=$2 AND day=$3 LIMIT 1),0) AS revision`,
    [campus,section,day])).revision;
  async function assignmentOptions(context,role,id){
    const link={faculty:['teacher_section','section_id'],parent:['parent_child','student_id'],student:['student_account','student_id']}[role];
    return rows(pool,`SELECT a.id,COALESCE(p.name,a.subject) AS name,
      EXISTS(SELECT 1 FROM erp_school.${link[0]} x WHERE x.campus_id=$1 AND x.${link[1]}=$3 AND x.account_id=a.id) AS assigned
      FROM erp_identity.membership m JOIN erp_identity.account a ON a.id=m.account_id AND a.active
      LEFT JOIN erp_school.faculty_profile p ON p.campus_id=m.campus_id AND p.account_id=a.id AND m.role='faculty'
      WHERE m.campus_id=$1 AND m.role=$2 AND m.active ORDER BY name,a.id`,[context.campus,role,id]);
  }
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
    checkRole(context,...schoolRoles);
    const modules=await modulePermissions(pool,context);
    const registrar=modules.classes.includes('registrar'),faculty=modules.classes.includes('faculty'),parent=modules['student-records'].includes('parent');
    const office=Object.entries(serviceRoles).some(([service,role])=>modules[service].includes(role)&&modules['student-records'].includes(role));
    const [sections,students]=await Promise.all([
      rows(pool,`SELECT s.* FROM erp_school.section s WHERE s.campus_id=$1 AND ($2 OR ($3 AND EXISTS(
        SELECT 1 FROM erp_school.teacher_section t WHERE t.campus_id=s.campus_id AND t.section_id=s.id AND t.account_id=$4)))
        ORDER BY year DESC,grade,code`,[campus,registrar,faculty,actor]),
      rows(pool,`SELECT s.id,s.name,s.status,e.roll,c.year,c.grade,c.code FROM erp_school.student s
        LEFT JOIN (${placements}) e ON e.campus_id=s.campus_id AND e.student_id=s.id AND e.year=$5
          AND e.starts_on<=$6::date AND (e.ends_before IS NULL OR e.ends_before>$6::date)
          AND s.status NOT IN ('Withdrawn','Graduated')
        LEFT JOIN erp_school.section c ON c.campus_id=e.campus_id AND c.id=e.section_id
        WHERE s.campus_id=$1 AND ($2 OR $8 OR ($3 AND EXISTS(SELECT 1 FROM erp_school.parent_child p
        WHERE p.campus_id=s.campus_id AND p.student_id=s.id AND p.account_id=$4)) OR ($7 AND EXISTS(
        SELECT 1 FROM erp_school.student_account x WHERE x.campus_id=s.campus_id AND x.student_id=s.id AND x.account_id=$4)))
        ORDER BY s.name`,[campus,modules['student-records'].some(r=>r==='registrar'||r==='accounts'),parent,actor,activeSchoolYear(),
        schoolToday(),modules['student-records'].includes('student'),office])
    ]);
    const enquiries=modules.admissions.length?await rows(pool,`SELECT q.*,s.id AS student_id,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('status',r.to_status,'note',r.note,'at',r.reviewed_at) ORDER BY r.reviewed_at DESC)
        FROM erp_school.enquiry_review r WHERE r.campus_id=q.campus_id AND r.enquiry_id=q.id),'[]'::jsonb) AS reviews
      FROM erp_school.enquiry q
      LEFT JOIN erp_school.student s ON s.campus_id=q.campus_id AND s.admission_reference=q.id WHERE q.campus_id=$1 ORDER BY q.created_at DESC`,[campus]):[];
    const gradeOrder=new Map(classes.map(([grade],index)=>[grade,index]));
    sections.sort((a,b)=>b.year.localeCompare(a.year)||gradeOrder.get(a.grade)-gradeOrder.get(b.grade)||a.code.localeCompare(b.code));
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
    const attendanceRevision=day?await attendanceVersion(pool,context.campus,id,day):null;
    const roster=day?await rosterFor(pool,section,day):await rosterFor(pool,section,null);
    const [subjects,periods,assessments]=await Promise.all([
      rows(pool,'SELECT id,code,title FROM erp_school.subject WHERE campus_id=$1 AND section_id=$2 ORDER BY code',args),
      readPeriods(pool,...args),
      canAssess?rows(pool,`SELECT a.id,a.title,a.term,a.maximum,a.held_on::text,a.published_at,s.title AS subject,
        COALESCE((SELECT jsonb_agg(jsonb_build_object('id',m.student_id,'name',p.name,'score',m.score) ORDER BY p.name)
          FROM erp_school.mark m JOIN erp_school.student p ON p.campus_id=m.campus_id AND p.id=m.student_id
          WHERE m.campus_id=a.campus_id AND m.assessment_id=a.id),'[]'::jsonb) AS marks,
        COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) ORDER BY e.roll)
          FROM (${placements}) e JOIN erp_school.student p ON p.campus_id=e.campus_id AND p.id=e.student_id
          LEFT JOIN erp_school.student_exit x ON x.campus_id=p.campus_id AND x.student_id=p.id
          WHERE e.campus_id=s.campus_id AND e.section_id=s.section_id AND
          ((a.held_on IS NULL AND e.ends_before IS NULL AND p.status='Enrolled') OR
            (a.held_on>=e.starts_on AND (e.ends_before IS NULL OR a.held_on<e.ends_before)
              AND (x.effective_on IS NULL OR a.held_on<x.effective_on)))),'[]'::jsonb) AS eligible
        FROM erp_school.assessment a JOIN erp_school.subject s ON s.campus_id=a.campus_id AND s.id=a.subject_id
        WHERE s.campus_id=$1 AND s.section_id=$2 ORDER BY a.term,a.title`,args):[]
    ]);
    const teachers=available('access-links')?await assignmentOptions(context,'faculty',id):null;
    const canEditClass=scoped.includes('registrar');
    const resources=canEditClass?await timetableResources(pool,context.campus,id):null;
    return {section,roster,subjects,periods,assessments,teachers,resources,attendanceRevision,canTakeAttendance,canAssess,canEditClass};
  }
  async function profile(context,id){
    const {campus,actor}=context;
    const modules=await modulePermissions(pool,context);
    const profileRoles=modules['student-records'];
    const officeRoles=Object.entries(serviceRoles).filter(([service,role])=>modules[service].includes(role)).map(([,role])=>role);
    checkRole({...context,roles:profileRoles},'registrar','accounts','parent','student',...officeRoles);
    const full=profileRoles.includes('registrar'),staff=full||profileRoles.includes('accounts')||officeRoles.some(r=>profileRoles.includes(r));
    const student=await one(pool,`SELECT s.id,s.name,s.status,s.admission_date::text,s.revision,
      CASE WHEN $3 THEN s.email END AS email,CASE WHEN $3 THEN s.mobile END AS mobile,
      CASE WHEN $3 THEN s.guardian_name END AS guardian_name,CASE WHEN $3 THEN s.guardian_mobile END AS guardian_mobile,
      CASE WHEN $3 THEN s.admission_reference END AS admission_reference,
      CASE WHEN $3 THEN s.admission_details END AS admission_details, EXISTS(SELECT 1 FROM erp_school.parent_child p
        WHERE p.campus_id=s.campus_id AND p.student_id=s.id AND p.account_id=$4) AS linked_child,
      EXISTS(SELECT 1 FROM erp_school.student_account a WHERE a.campus_id=s.campus_id AND a.student_id=s.id AND a.account_id=$4) AS own_record
      FROM erp_school.student s WHERE s.campus_id=$1 AND s.id=$2`,[campus,id,full,actor]);
    if(!student||!staff&&!(profileRoles.includes('parent')&&student.linked_child)&&!(profileRoles.includes('student')&&student.own_record))
      fail(404,'Student unavailable.');
    const scoped=profileRoles.filter(r=>r==='parent'?student.linked_child:r==='student'?student.own_record:true);
    const has=feature=>modules[feature].some(r=>scoped.includes(r));
    const canViewTimetable=has('classes'),canViewAttendance=has('attendance'),canViewMarks=has('assessments'),canViewFees=has('fees');
    const serviceAccess=Object.entries(serviceRoles).filter(([service,role])=>
      full&&modules[service].includes('registrar')||scoped.includes(role)&&modules[service].includes(role)).map(([service])=>service);
    delete student.linked_child;
    delete student.own_record;
    const args=[campus,id];
    const exit=await one(pool,`SELECT section_id,outcome,effective_on::text,CASE WHEN $3 THEN reason END AS reason
      FROM erp_school.student_exit WHERE campus_id=$1 AND student_id=$2`,[...args,full]);
    const enrolments=await rows(pool,`SELECT c.id,c.year,c.grade,c.code,e.roll,e.starts_on::text,
      CASE WHEN $3::date<=make_date(left(e.year,4)::int+1,4,1) THEN LEAST(e.ends_before,$3::date) ELSE e.ends_before END::text AS ends_before
      FROM (${placements}) e JOIN erp_school.section c ON c.campus_id=e.campus_id AND c.id=e.section_id
      WHERE e.campus_id=$1 AND e.student_id=$2 AND ($3::date IS NULL OR e.starts_on<$3::date)
      ORDER BY e.year DESC,e.starts_on DESC`,[...args,exit?.effective_on??null]);
    const today=schoolToday();
    const currentPlacement=['Withdrawn','Graduated'].includes(student.status)?null:
      enrolments.find(row=>row.year===activeSchoolYear()&&row.starts_on<=today&&(!row.ends_before||row.ends_before>today))??null;
    const attendance=canViewAttendance?await rows(pool,`SELECT a.day::text,a.mark,c.grade,c.code FROM erp_school.attendance a JOIN erp_school.section c
      ON c.campus_id=a.campus_id AND c.id=a.section_id WHERE a.campus_id=$1 AND a.student_id=$2 ORDER BY a.day DESC LIMIT 90`,args):[];
    const marks=canViewMarks?await rows(pool,`SELECT a.title,a.term,a.maximum,m.score,s.title AS subject,c.grade,c.code,c.year FROM erp_school.mark m
      JOIN erp_school.assessment a ON a.campus_id=m.campus_id AND a.id=m.assessment_id JOIN erp_school.subject s
      ON s.campus_id=a.campus_id AND s.id=a.subject_id JOIN erp_school.section c ON c.campus_id=s.campus_id AND c.id=s.section_id
      WHERE m.campus_id=$1 AND m.student_id=$2 AND ($3 OR a.published_at IS NOT NULL) ORDER BY c.year DESC,a.term,a.title`,[...args,full]):[];
    const periods=canViewTimetable&&currentPlacement?await readPeriods(pool,campus,currentPlacement.id):[];
    const invoices=canViewFees?await rows(pool,`SELECT i.id,i.title,i.due_on::text,
      COALESCE((SELECT jsonb_agg(to_jsonb(l)-'campus_id'-'invoice_id'||jsonb_build_object('amount_paise',l.amount_paise::text)) FROM erp_school.invoice_line l WHERE l.campus_id=i.campus_id AND l.invoice_id=i.id),'[]'::jsonb) AS lines,
      COALESCE((SELECT jsonb_agg(to_jsonb(p)-'campus_id'-'invoice_id'||jsonb_build_object('amount_paise',p.amount_paise::text,
        'reconciled',r.payment_id IS NOT NULL,'refunds',COALESCE((SELECT jsonb_agg(jsonb_build_object(
          'amount_paise',f.amount_paise::text,'refunded_on',f.refunded_on,'reference',f.reference))
          FROM erp_school.payment_refund f WHERE f.campus_id=p.campus_id AND f.payment_id=p.id),'[]'::jsonb)))
        FROM erp_school.payment p LEFT JOIN erp_school.payment_reconciliation r ON r.campus_id=p.campus_id AND r.payment_id=p.id
        WHERE p.campus_id=i.campus_id AND p.invoice_id=i.id),'[]'::jsonb) AS payments
      FROM erp_school.invoice i WHERE i.campus_id=$1 AND student_id=$2 ORDER BY due_on`,args):[];
    const services=serviceAccess.length?await rows(pool,`SELECT id,service,reference,label,started_on::text,due_on::text,closed_on::text
      FROM erp_school.student_service WHERE campus_id=$1 AND student_id=$2 AND service=ANY($3::text[]) ORDER BY started_on DESC`,
      [...args,serviceAccess]):[];
    const documents=full&&has('documents')?await documentList(context,'student_id',id):[];
    const access=full&&has('access-links')?{
      parents:await assignmentOptions(context,'parent',id),students:await assignmentOptions(context,'student',id)
    }:null;
    return {student,enrolments,currentPlacement,exit,attendance,marks,periods,invoices,services,serviceAccess,documents,access,canViewTimetable,canViewAttendance,canViewMarks,canViewFees,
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
      ON s.campus_id=e.campus_id AND s.id=e.student_id
      LEFT JOIN erp_school.student_exit x ON x.campus_id=s.campus_id AND x.student_id=s.id
      WHERE e.campus_id=$1 AND e.section_id=$2 AND (s.status='Enrolled' OR ($3::date IS NOT NULL AND x.effective_on>$3::date))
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
        else if(Object.hasOwn(payrollActionRoles,body.action))checkRole(actionContext,payrollActionRoles[body.action]);
        else if(body.action==='review')checkRole(actionContext,'registrar','admissions');
        else if(/^(library|transport)-(open|close)$/.test(body.action))checkRole(actionContext,'registrar',serviceRoles[body.action.split('-')[0]]);
        else if(['invoice','charge','payment','reconcile','refund'].includes(body.action))checkRole(actionContext,'registrar','accounts');
        else checkRole(actionContext,'registrar');
        return replay.result;
      }
      let target;
      switch(body.action){
        case 'payroll-draft':
        case 'payroll-approve':
        case 'payroll-paid':
          checkRole(actionContext,payrollActionRoles[body.action]);
          target=await changePayroll(db,actionContext,body,body.id??key(),{today:schoolToday(),date,integer,required,fail});
          break;
        case 'room':{
          checkRole(actionContext,'registrar');
          const code=required(body.code,12,'room code').toUpperCase();
          if(!sectionCode(code))fail(400,'Use letters, digits and hyphens in the room code.');
          target=key();
          await db.query('INSERT INTO erp_school.room VALUES($1,$2,$3,$4)',[campus,target,code,required(body.name,80,'room name')]);
          break;
        }
        case 'student-exit':
          checkRole(actionContext,'registrar');
          target=await approveExit(db,actionContext,body,{date,today:schoolToday(),required,fail});
          break;
        case 'library-open':
        case 'library-close':
        case 'transport-open':
        case 'transport-close':
          checkRole(actionContext,'registrar',serviceRoles[body.action.split('-')[0]]);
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
        case 'year-setup':{
          checkRole(actionContext,'registrar');
          const codes=typeof body.codes==='string'?body.codes.split(',').map(code=>code.trim().toUpperCase()):[];
          if(!year(body.year)||!codes.length||codes.length>8||new Set(codes).size!==codes.length||!codes.every(sectionCode))
            fail(400,'Enter a consecutive academic year and one to eight distinct section codes.');
          await db.query(`INSERT INTO erp_school.section(campus_id,id,year,grade,code)
            SELECT $1,gen_random_uuid()::text,$2,g.grade,c.code
            FROM unnest($3::text[]) g(grade) CROSS JOIN unnest($4::text[]) c(code)
            ON CONFLICT(campus_id,year,grade,code) DO NOTHING`,[campus,body.year,classes.map(([id])=>id),codes]);
          target=body.year;
          break;
        }
        case 'section':{
          checkRole(actionContext,'registrar');
          if(!grade(body.grade)||!year(body.year))fail(400,'Choose a class and consecutive academic year.');
          const code=required(body.code,12,'section code').toUpperCase();
          if(!sectionCode(code))fail(400,'Use letters, digits and hyphens in the section code.');
          if(!/^[A-Z][A-Z0-9-]*$/.test(code))fail(400,'Invalid section code.');
          target=key();
          await db.query('INSERT INTO erp_school.section VALUES($1,$2,$3,$4,$5)',[campus,target,body.year,body.grade,code]);break;
        }
        case 'teacher':
        case 'parent':
        case 'student-access':{
          checkRole(actionContext,'registrar');
          if(!uuid(body.accountId)||typeof body.grant!=='boolean')fail(400,'Select an account and access action.');
          const teacher=body.action==='teacher',isGrant=body.grant;
          const role=teacher?'faculty':body.action==='parent'?'parent':'student';
          target=required(teacher?body.sectionId:body.studentId,100,'assignment target');
          const found=await one(db,teacher?'SELECT id FROM erp_school.section WHERE campus_id=$1 AND id=$2':'SELECT id FROM erp_school.student WHERE campus_id=$1 AND id=$2',[campus,target]);
          if(!found)fail(404,'Assignment target unavailable.');
          const table=teacher?'teacher_section':role==='parent'?'parent_child':'student_account',column=teacher?'section_id':'student_id';
          if(isGrant){
            const active=await one(db,`SELECT 1 FROM erp_identity.membership m JOIN erp_identity.account a ON a.id=m.account_id
              WHERE m.campus_id=$1 AND m.account_id=$2 AND m.role=$3 AND m.active AND a.active`,[campus,body.accountId,role]);
            if(!active)fail(400,'The account needs an active matching campus membership first.');
            if(role==='student'){
              const prior=await one(db,'SELECT account_id FROM erp_school.student_account WHERE campus_id=$1 AND student_id=$2',[campus,target]);
              if(prior&&prior.account_id!==body.accountId)fail(409,'Revoke the linked account before assigning another.');
              if(prior)break;
            }
            await db.query('INSERT INTO erp_school.'+table+' VALUES($1,$2,$3)'+(role==='student'?'':' ON CONFLICT DO NOTHING'),[campus,target,body.accountId]);
          }else await db.query('DELETE FROM erp_school.'+table+' WHERE campus_id=$1 AND '+column+'=$2 AND account_id=$3',[campus,target,body.accountId]);
          break;
        }
        case 'review':{
          checkRole(actionContext,'registrar','admissions');target=body.id;
          const expected=new Map([['Reviewing','New'],['Contacted','Reviewing'],['Closed','Contacted']]).get(body.status);
          if(!expected)fail(400,'Choose the next enquiry status.');
          const note=body.status==='Closed'||body.note?required(body.note,300,'review note'):null;
          const updated=await db.query('UPDATE erp_school.enquiry SET status=$3 WHERE campus_id=$1 AND id=$2 AND status=$4',[campus,target,body.status,expected]);
          if(updated.rowCount!==1)fail(409,'Enquiry status has changed.');
          await db.query(`INSERT INTO erp_school.enquiry_review(campus_id,enquiry_id,request_id,actor_id,from_status,to_status,note)
            VALUES($1,$2,$3,$4,$5,$6,$7)`,[campus,target,body.requestId,actor,expected,body.status,note]);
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
          if(!body.id&&!withinYear(body.admissionDate,section.year))fail(400,'Admission date must fall within the selected class year.');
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
          if(!date(body.day)||body.day>schoolToday())fail(400,'Choose today or a past attendance date.');
          target=section.id;
          const revision=await attendanceVersion(db,campus,section.id,body.day);
          if(body.attendanceRevision!==revision)fail(409,'Attendance changed. Load the roster again.');
          const roster=await rosterFor(db,section,body.day);
          if(!roster.length||!Array.isArray(body.records)||body.records.length!==roster.length||
            new Set(body.records.map(r=>r?.id)).size!==roster.length||
            !body.records.every(r=>roster.some(s=>s.id===r?.id)&&['Present','Absent','Late','Excused'].includes(r.mark)))
            fail(400,'Mark each student on this class roster.');
          const changes=body.records.flatMap(r=>{
            const prior=roster.find(s=>s.id===r.id);
            return r.mark===prior.mark?[]:[{id:r.id,from:prior.mark,to:r.mark,roll:prior.roll}];
          });
          if(!changes.length)break;
          const reason=revision?required(body.correctionReason,300,'attendance correction reason'):null;
          await db.query(`INSERT INTO erp_school.attendance_revision VALUES($1,$2,$3,$4)
            ON CONFLICT(campus_id,section_id,day) DO UPDATE SET revision=excluded.revision`,[campus,section.id,body.day,revision+1]);
          if(reason)await db.query(`INSERT INTO erp_school.attendance_correction(campus_id,section_id,day,revision,actor_id,reason,changes)
            VALUES($1,$2,$3,$4,$5,$6,$7)`,[campus,section.id,body.day,revision+1,actor,reason,JSON.stringify(changes)]);
          for(const r of changes)await db.query(`INSERT INTO erp_school.attendance VALUES($1,$2,$3,$4,$5,$6)
            ON CONFLICT(campus_id,section_id,day,student_id) DO UPDATE SET mark=excluded.mark`,
          [campus,section.id,body.day,r.id,r.to,r.roll]);
          break;
        }
        case 'publish-assessment':
        case 'reopen-assessment':{
          checkRole(actionContext,'registrar');
          const publish=body.action==='publish-assessment';
          const reason=required(body.reason,300,'result review reason');
          const review=await one(db,`UPDATE erp_school.assessment a SET published_at=CASE WHEN $4 THEN now() ELSE NULL END
            FROM erp_school.subject s WHERE a.campus_id=$1 AND a.id=$2 AND s.campus_id=a.campus_id AND s.id=a.subject_id AND s.section_id=$3
            AND (($4 AND a.published_at IS NULL AND EXISTS(SELECT 1 FROM erp_school.mark m WHERE m.campus_id=$1 AND m.assessment_id=a.id))
              OR (NOT $4 AND a.published_at IS NOT NULL)) RETURNING a.id`,[campus,body.assessmentId,body.sectionId,publish]);
          if(!review)fail(409,'Check the assessment status and recorded marks.');
          target=review.id;
          await db.query(`INSERT INTO erp_school.result_review(campus_id,assessment_id,request_id,actor_id,reason,action)
            VALUES($1,$2,$3,$4,$5,$6)`,[campus,target,body.requestId,actor,reason,body.action]);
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
            const assessment=await one(db,`SELECT a.maximum,a.published_at FROM erp_school.assessment a JOIN erp_school.subject s ON s.campus_id=a.campus_id AND s.id=a.subject_id
              JOIN (${placements}) e ON e.campus_id=s.campus_id AND e.section_id=s.section_id
              JOIN erp_school.student p ON p.campus_id=e.campus_id AND p.id=e.student_id
              LEFT JOIN erp_school.student_exit x ON x.campus_id=p.campus_id AND x.student_id=p.id
              WHERE a.campus_id=$1 AND s.section_id=$2 AND a.id=$3 AND e.student_id=$4
              AND ((a.held_on IS NULL AND e.ends_before IS NULL AND p.status='Enrolled') OR
                (a.held_on>=e.starts_on AND (e.ends_before IS NULL OR a.held_on<e.ends_before)
                  AND (x.effective_on IS NULL OR a.held_on<x.effective_on))) FOR UPDATE OF a`,
            [campus,section.id,body.assessmentId,body.studentId]);
            if(!assessment||!integer(body.score,0,assessment.maximum))fail(400,'Choose an enrolled student and marks within the maximum.');
            if(assessment.published_at)fail(409,'Ask the registrar to reopen published results before editing.');
            target=body.studentId;
            await db.query('INSERT INTO erp_school.mark VALUES($1,$2,$3,$4) ON CONFLICT(campus_id,assessment_id,student_id) DO UPDATE SET score=excluded.score',
              [campus,body.assessmentId,target,body.score]);break;
          }
          const subject=await one(db,'SELECT id FROM erp_school.subject WHERE campus_id=$1 AND section_id=$2 AND id=$3',[campus,section.id,body.subjectId]);
          if(!subject)fail(400,'Choose a subject from the class.');
          if(body.action==='assessment'){
            if(!integer(body.maximum,1,1000))fail(400,'Enter a maximum from 1 to 1000.');
            const held=body.heldOn;
            if(!date(held)||!withinYear(held,section.year))
              fail(400,'Choose an assessment date within the academic year.');
            await db.query('INSERT INTO erp_school.assessment(campus_id,subject_id,id,term,title,maximum,held_on) VALUES($1,$2,$3,$4,$5,$6,$7)',
              [campus,subject.id,target,required(body.term,40,'term'),required(body.title,80,'assessment'),body.maximum,held]);
          }else{
            checkRole(actionContext,'registrar');
            target=await savePeriod(db,campus,section,subject,body,body.id??target,{integer,time,fail});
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
    payroll:async(context,month)=>payrollRegister(pool,context,await modulePermissions(pool,context),month??schoolToday().slice(0,7),fail),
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
