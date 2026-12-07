export const moduleCatalog={
  classes:'Classes and timetable',attendance:'Attendance',assessments:'Assessments and marks',
  admissions:'Admissions', 'student-records':'Student records', fees:'Fees and receipts','access-links':'Teacher, parent and student assignments',
  'faculty-records':'Faculty profiles',library:'Library loans',transport:'Transport assignments',reports:'School reports',documents:'School documents',
  payroll:'Payroll'
};
const modulesByRole={
  registrar:Object.keys(moduleCatalog),
  faculty:['classes','attendance','assessments','faculty-records'],
  accounts:['student-records','fees','payroll'],
  parent:['student-records','classes','attendance','assessments','fees'],
  student:['student-records','classes','attendance','assessments','fees'],
  admissions:['admissions'],
  librarian:['student-records','library'],
  transport:['student-records','transport'],
  payroll:['payroll']
};
export const schoolRoles=Object.keys(modulesByRole);
export const serviceRoles={library:'librarian',transport:'transport'};
const commandModules={
  section:['classes'],teacher:['access-links','classes'],parent:['access-links','student-records'],review:['admissions'],student:['student-records','classes'],
  'year-setup':['classes'],'student-access':['access-links','student-records'],
  attendance:['classes','attendance'],subject:['classes'],period:['classes'],
  room:['classes'],'student-exit':['classes','student-records'],
  'payroll-draft':['payroll'],'payroll-approve':['payroll'],'payroll-paid':['payroll'],
  assessment:['classes','assessments'],marks:['classes','assessments'],
  'publish-assessment':['classes','assessments'],'reopen-assessment':['classes','assessments'],
  transfer:['classes','student-records'],promotion:['classes','student-records'],
  'library-open':['library','student-records'],'library-close':['library','student-records'],
  'transport-open':['transport','student-records'],'transport-close':['transport','student-records'],
  'document-student':['documents','student-records'],'document-faculty':['documents','faculty-records'],
  reconcile:['fees','student-records'],refund:['fees','student-records'],
  invoice:['fees','student-records'],charge:['fees','student-records'],payment:['fees','student-records'],
  'faculty-profile':['faculty-records']
};
const query=async(db,sql,args)=>(await db.query(sql,args)).rows;
const fail=(status,message)=>{throw Object.assign(Error(message),{status})};

export async function modulePermissions(db,{campus,actor,roles}){
  const settings=await query(db,`SELECT d.role,p.module,p.enabled FROM erp_school.department d
    LEFT JOIN erp_school.department_module p ON p.campus_id=d.campus_id AND p.department_id=d.id
    WHERE d.campus_id=$1 AND d.role=ANY($3::text[]) AND (d.id=d.role OR d.id=(
      SELECT x.department_id FROM erp_school.department_member x WHERE x.campus_id=d.campus_id AND x.account_id=$2 AND x.role=d.role))`,
  [campus,actor,roles]);
  return Object.fromEntries(Object.keys(moduleCatalog).map(module=>[module,roles.filter(role=>
    modulesByRole[role]?.includes(module)&&!settings.some(r=>r.role===role&&r.module===module&&r.enabled===false))]));
}
export function commandRoles(permissions,roles,body){
  const base=Object.hasOwn(commandModules,body.action)?commandModules[body.action]:null;
  const requirements=body.action==='student'&&body.enquiryId?[...base,'admissions']:base;
  if(!requirements)return roles;
  const allowed=roles.filter(role=>requirements.every(m=>permissions[m].includes(role)));
  if(!allowed.length)fail(403,'This module is turned off or unavailable for your department.');
  return allowed;
}
export async function moduleAdmin(db,context){
  if(!context.roles.includes('registrar'))fail(403,'School administration access required.');
  const args=[context.campus];
  const departments=await query(db,`SELECT d.*,COALESCE((SELECT jsonb_object_agg(p.module,p.enabled)
    FROM erp_school.department_module p WHERE p.campus_id=d.campus_id AND p.department_id=d.id),'{}'::jsonb) AS settings
    FROM erp_school.department d WHERE d.campus_id=$1 ORDER BY (d.id=d.role) DESC,d.name`,args);
  const assignments=await query(db,`SELECT m.account_id,m.role,a.subject,COALESCE(d.department_id,m.role) AS department_id
    FROM erp_identity.membership m JOIN erp_identity.account a ON a.id=m.account_id AND a.active
    LEFT JOIN erp_school.department_member d ON d.campus_id=m.campus_id AND d.account_id=m.account_id AND d.role=m.role
    WHERE m.campus_id=$1 AND m.active AND m.role=ANY($2::text[]) ORDER BY m.role,a.subject`,[context.campus,schoolRoles]);
  const baseline=new Map(departments.filter(d=>d.id===d.role).map(d=>[d.role,d.settings]));
  return {departments:departments.map(d=>({id:d.id,name:d.name,role:d.role,
    modules:modulesByRole[d.role].map(id=>({id,label:moduleCatalog[id],enabled:d.settings[id]!==false,
      baselineBlocked:d.id!==d.role&&baseline.get(d.role)?.[id]===false}))})),
  assignments,roles:Object.keys(modulesByRole)};
}

export async function changeModulePolicy(db,context,body,id){
  if(!context.roles.includes('registrar'))fail(403,'School administration access required.');
  const {campus}=context;
  if(body.action==='department'){
    const name=typeof body.name==='string'?body.name.trim():'';
    if(!Object.hasOwn(modulesByRole,body.role)||!name||name.length>80)fail(400,'Enter a department name and valid access role.');
    await db.query('INSERT INTO erp_school.department VALUES($1,$2,$3,$4)',[campus,id,body.role,name]);
    return id;
  }
  const [department]=await query(db,'SELECT id,role FROM erp_school.department WHERE campus_id=$1 AND id=$2',[campus,body.departmentId]);
  if(!department)fail(404,'Department unavailable.');
  if(body.action==='module-toggle'){
    if(!modulesByRole[department.role].includes(body.module)||typeof body.enabled!=='boolean')
      fail(400,'Choose a module that this department’s role supports.');
    await db.query(`INSERT INTO erp_school.department_module VALUES($1,$2,$3,$4)
      ON CONFLICT(campus_id,department_id,module) DO UPDATE SET enabled=excluded.enabled`,
    [campus,department.id,body.module,body.enabled]);
    return department.id+':'+body.module;
  }
  if(typeof body.accountId!=='string'||! /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.accountId))
    fail(400,'Choose an active account.');
  const [active]=await query(db,`SELECT m.account_id FROM erp_identity.membership m JOIN erp_identity.account a ON a.id=m.account_id AND a.active
    WHERE m.campus_id=$1 AND m.account_id=$2 AND m.role=$3 AND m.active`,[campus,body.accountId,department.role]);
  if(!active)fail(400,'The account needs the same role as the department.');
  await db.query(`INSERT INTO erp_school.department_member(campus_id,account_id,role,department_id) VALUES($1,$2,$3,$4)
    ON CONFLICT(campus_id,account_id,role) DO UPDATE SET department_id=excluded.department_id`,
  [campus,body.accountId,department.role,department.id]);
  return body.accountId;
}
