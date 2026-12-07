import {filterView,permissionsFor,visibleRecordIds} from './operations/permissions.mjs';
import {sqliteOperations} from './operations/sqlite.mjs';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {programs as seedPrograms,events as seedEvents} from './public/catalog.mjs';
import {createStudentLedger} from './student-ledger.mjs';
import {schoolPrograms} from './public/school-catalog.mjs';
import {createFacultyHr} from './faculty-hr.mjs';
import {createPersonDocuments} from './person-documents.mjs';

const moduleCatalog=JSON.parse(readFileSync(new URL('./docs/module-catalog.json',import.meta.url),'utf8'));
const seriesDefaults=[['admin','Administration','AD'],['student','Student','STU'],['faculty','Faculty','FACT'],['staff','General staff','EMP']];
const loginLabel=name=>/^[a-z]+\d+$/.test(name)?name.toUpperCase():name;

export const capabilities={
  ...Object.fromEntries(moduleCatalog.flatMap(m=>['read','write'].map(mode=>['office.'+m.id+'.'+mode,(mode==='read'?'View ':'Manage ')+m.title+' demo register']))),
  'admissions.read':'View admissions enquiries and history',
  'admissions.review':'Update enquiry status',
  'attendance.read':'View school class attendance',
  'attendance.write':'Save attendance for school class sections',
  'office.students.all':'Access all student records allowed by assigned modules',
  'ledger.read':'View permitted student fee ledgers',
  'ledger.write':'Issue charges and post receipts for permitted students',
  'content.read':'View website content drafts and review queue',
  'content.edit':'Create and edit website content drafts',
  'content.review':'Review submitted website content',
  'content.publish':'Publish or archive approved website content',
  'student.documents.read':'Read private documents for assigned students',
  'student.documents.write':'Upload documents for assigned students',
  'student.documents.review':'Verify or reject documents for assigned students',
  'hr.manage':'Manage staff profiles, documents and attendance',
  'hr.self':'Access own linked staff profile, attendance, leave and paid payslips',
  'hr.leave.review':'Review staff leave requests',
  'hr.payroll.prepare':'Prepare staff payslips',
  'hr.payroll.approve':'Approve and post staff payslips',
  'hr.payroll.pay':'Record completed staff salary payments'
};
const mint=()=>randomBytes(24).toString('hex');
const hash=(value,salt=randomBytes(16).toString('hex'))=>salt+':'+scryptSync(value,salt,64).toString('hex');
const matches=(value,stored)=>{
  const [salt]=stored.split(':');
  return timingSafeEqual(Buffer.from(hash(value,salt)),Buffer.from(stored));
};
const SECOND=1000;
const username=value=>typeof value==='string'?value.trim().toLowerCase():'';
const validName=value=>/^[a-z0-9][a-z0-9._-]{2,39}$/.test(value);
const validPassword=value=>typeof value==='string'&&value.length>=12&&value.length<=128;
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
export const localCookie=(value,age,cloudPreview=false)=>`asterfield_local=${value}; Path=/; HttpOnly; ${cloudPreview?'Secure; SameSite=None; Partitioned':'SameSite=Strict'}; Max-Age=${age}`;

export function createLocalAccess(filename, bootstrapPassword,{cloudPreview=false,initDemo}={}){
  const db=new DatabaseSync(filename);
  function allocate(series){
    if(typeof series!=='string')fail(400,'Select an available ID series.');
    const row=db.prepare('SELECT prefix,next_number FROM id_series WHERE key=?').get(series);
    if(!row)fail(400,'Select an available ID series.');
    let next=row.next_number;
    while(next<=999999999){
      const id=(row.prefix+next++).toLowerCase();
      if(!validName(id))continue;
      if(db.prepare('SELECT id FROM users WHERE username=?').get(id))continue;
      if(!db.prepare('INSERT OR IGNORE INTO issued_login_id VALUES (?)').run(id).changes)continue;
      db.prepare('UPDATE id_series SET next_number=? WHERE key=?').run(next,series);
      return id;
    }
    fail(409,'This ID series is exhausted.');
  }
  try {
    db.exec(`PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
        super INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending'
          CHECK(status IN ('pending','active','suspended')),
        must_change INTEGER NOT NULL DEFAULT 0, temp_until INTEGER,
        reset_requested INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS roles(id INTEGER PRIMARY KEY,name TEXT NOT NULL COLLATE NOCASE UNIQUE,permissions TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS assignments(user_id INTEGER REFERENCES users,role_id INTEGER REFERENCES roles,PRIMARY KEY(user_id,role_id));
      CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,actor INTEGER,action TEXT NOT NULL,target TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE IF NOT EXISTS id_series(key TEXT PRIMARY KEY,label TEXT NOT NULL,prefix TEXT NOT NULL UNIQUE,next_number INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS issued_login_id(username TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS college_master (
        id INTEGER PRIMARY KEY,kind TEXT NOT NULL CHECK(kind IN ('campus','department','year')),
        code TEXT NOT NULL COLLATE NOCASE,name TEXT NOT NULL,parent_id INTEGER REFERENCES college_master,
        start_date TEXT,end_date TEXT,active INTEGER NOT NULL DEFAULT 1,
        UNIQUE(kind,code)
      );
      CREATE TABLE IF NOT EXISTS college_master_history (
        id INTEGER PRIMARY KEY, master_id INTEGER NOT NULL, actor_id INTEGER NOT NULL,
        action TEXT NOT NULL, before_json TEXT, after_json TEXT NOT NULL,
        created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS website_content (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('program','event')),
        status TEXT NOT NULL CHECK(status IN ('Draft','In review','Approved','Published','Archived')),
        draft_json TEXT NOT NULL, published_json TEXT,
        revision INTEGER NOT NULL DEFAULT 1, editor_id INTEGER,
        reviewer_id INTEGER, updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS website_history (
        id INTEGER PRIMARY KEY, content_id TEXT NOT NULL, actor_id INTEGER NOT NULL,
        action TEXT NOT NULL, revision INTEGER NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE UNIQUE INDEX IF NOT EXISTS one_superadmin ON users(super) WHERE super=1;`);
    db.exec('BEGIN IMMEDIATE');
    for (const row of seriesDefaults) db.prepare('INSERT OR IGNORE INTO id_series VALUES (?,?,?,10001)').run(...row);
    const admin=db.prepare('SELECT id,username FROM users WHERE super=1').get();
    if(!admin){
      if(!validPassword(bootstrapPassword))throw Error('Set ASTERFIELD_ADMIN_PASSWORD to a password of 12–128 characters for first startup.');
      db.prepare("INSERT INTO users(username,password,super,status) VALUES(?,?,1,'active')").run(allocate('admin'),hash(bootstrapPassword));
    }else if(admin.username==='superadmin'){
      db.prepare('UPDATE users SET username=? WHERE id=?').run(allocate('admin'),admin.id);
    }
    for(const p of [...seedPrograms,...schoolPrograms])db.prepare("INSERT OR IGNORE INTO website_content(id,kind,status,draft_json,published_json) VALUES(?,'program','Published',?,?)")
      .run(p.id,JSON.stringify(p),JSON.stringify(p));
    for(const [i,e] of seedEvents.entries())db.prepare("INSERT OR IGNORE INTO website_content(id,kind,status,draft_json,published_json) VALUES(?,'event','Published',?,?)")
      .run('event-'+(i+1),JSON.stringify(e),JSON.stringify(e));
    db.exec('COMMIT');
  }catch(error){db.close();throw error;}
  const studentLedger=createStudentLedger(db);
  const office=sqliteOperations(db,studentLedger.snapshot,{placement:studentLedger.school,beforeCommand:authorizeOffice,
    salaryPayments:()=>db.prepare('SELECT document_id,paid_on FROM faculty_hr_pay_receipt').all()});
  db.exec(`CREATE TABLE IF NOT EXISTS local_student_scope (
    user_id INTEGER NOT NULL REFERENCES users(id), student_id TEXT NOT NULL REFERENCES student_record(id),
    PRIMARY KEY(user_id,student_id)
  );
  CREATE TABLE IF NOT EXISTS local_section_scope (
    user_id INTEGER NOT NULL REFERENCES users(id), section_id INTEGER NOT NULL REFERENCES school_section(id),
    PRIMARY KEY(user_id,section_id)
  );
  CREATE TABLE IF NOT EXISTS school_student_crosswalk (
    student_id TEXT NOT NULL REFERENCES student_record(id), campus TEXT NOT NULL, postgres_id TEXT NOT NULL,
    local_name TEXT NOT NULL, postgres_name TEXT NOT NULL, reason TEXT NOT NULL,
    confirmed_by INTEGER NOT NULL REFERENCES users(id), confirmed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(student_id,campus), UNIQUE(campus,postgres_id)
  );`);
  const dummy=hash(mint());
  const sessions=new Map(), challenges=new Map(), limits=new Map();
  const atomic=work=>{
    db.exec('BEGIN IMMEDIATE');
    try{const result=work();db.exec('COMMIT');return result;}catch(error){db.exec('ROLLBACK');throw error;}
  };
  const userByName=name=>db.prepare('SELECT * FROM users WHERE username=?').get(name);
  const userById=id=>db.prepare('SELECT * FROM users WHERE id=?').get(id);
  const rolesFor=id=>db.prepare('SELECT r.* FROM roles r JOIN assignments a ON a.role_id=r.id WHERE a.user_id=? ORDER BY r.name').all(id);
  const can=(me,key)=>!!me&&!me.mustChange&&(me.super||me.permissions.includes(key));
  const hasStaffAccess=id=>rolesFor(id).some(row=>JSON.parse(row.permissions).includes('hr.self'));
  const faculty=createFacultyHr(db,atomic,office);
  const docs=createPersonDocuments(db,atomic);
  if(initDemo)initDemo({studentLedger,faculty,docs,office,actor:db.prepare('SELECT id FROM users WHERE super=1').get().id});
  const cookie=(value,age)=>localCookie(value,age,cloudPreview);
  function authorizeOffice(current,module,body,actor){
    if(module!=='14'||body.action!=='document')return;
    const previous=current.documents['14'].find(row=>row.id===body.id);
    const correction=body.cancel||body.reopen;
    const prepare=!body.id||correction;
    if(!can(actor,prepare?'hr.payroll.prepare':'hr.payroll.approve'))
      fail(403,'Payroll permission required for this step.');
    if(!prepare&&previous?.creator==='Account '+actor.id)fail(403,'A different operator must approve and post this payslip.');
    if(correction&&previous&&previous.creator!=='Account '+actor.id&&!can(actor,'hr.payroll.approve'))
      fail(403,'Only the preparer or a payroll approver may replace this payslip.');
    if(prepare&&!body.cancel){
      const period=body.period??previous?.period;
      if(typeof period!=='string'||!/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(period))
        fail(400,'Choose a valid payroll month.');
    }
  }
  const scopes=id=>({
    studentIds:db.prepare('SELECT student_id FROM local_student_scope WHERE user_id=? ORDER BY student_id').all(id).map(r=>r.student_id),
    sectionIds:db.prepare('SELECT section_id FROM local_section_scope WHERE user_id=? ORDER BY section_id').all(id).map(r=>r.section_id)
  });
  const officePermissions=me=>({...permissionsFor(me),studentScope:can(me,'office.students.all')?null:new Set(scopes(me.id).studentIds)});
  const sectionAllowed=(me,id)=>me.super||scopes(me.id).sectionIds.includes(id);
  const studentAllowed=(me,id)=>can(me,'office.students.all')||scopes(me.id).studentIds.includes(id);
  const documentAccess=(me,kind,id)=>kind==='student'?
    {read:can(me,'student.documents.read')&&studentAllowed(me,id),write:can(me,'student.documents.write')&&studentAllowed(me,id),
      review:can(me,'student.documents.review')&&studentAllowed(me,id)}:
    {read:can(me,'hr.manage')||!!me&&!me.mustChange&&me.facultyId===id,write:can(me,'hr.manage'),review:can(me,'hr.manage')};
  const hrPolicy=(me,id)=>({
    actor:me?.id,manage:can(me,'hr.manage'),self:!!id&&!!me&&!me.mustChange&&me.facultyId===id,
    leaveReview:can(me,'hr.leave.review'),prepare:can(me,'hr.payroll.prepare'),
    approve:can(me,'hr.payroll.approve'),pay:can(me,'hr.payroll.pay'),
    payroll:['prepare','approve','pay'].some(action=>can(me,'hr.payroll.'+action))
  });
  const ledgerStudent=invoiceId=>db.prepare('SELECT student_id FROM fee_invoice WHERE id=?').get(invoiceId)?.student_id;
  const publishedContent=()=>({
    programs:db.prepare("SELECT published_json FROM website_content WHERE kind='program' AND published_json IS NOT NULL AND status!='Archived' ORDER BY id").all().map(r=>JSON.parse(r.published_json)),
    events:db.prepare("SELECT published_json FROM website_content WHERE kind='event' AND published_json IS NOT NULL AND status!='Archived' ORDER BY id").all().map(r=>JSON.parse(r.published_json))
  });
  const publishedProgram=id=>db.prepare("SELECT id FROM website_content WHERE id=? AND kind='program' AND published_json IS NOT NULL AND status!='Archived'").get(id);
  const record=(actor,action,target)=>db.prepare('INSERT INTO audit(actor,action,target) VALUES(?,?,?)').run(actor,action,String(target));
  function revoke(id){
    for(const store of [sessions,challenges])for(const [key,value] of store)if(value.id===id)store.delete(key);
  }
  function rate(key,max,window){
    const now=Date.now();
    for(const [id,value] of limits)if(value.until<=now)limits.delete(id);
    const limit=limits.get(key)||{count:0,until:now+window};
    if(limit.count>=max)fail(429,'Too many attempts. Try again later.');
    limit.count++;limits.set(key,limit);
  }
  function principal(req){
    const token=(req.headers.cookie||'').match(/(?:^|;\s*)asterfield_local=([a-f0-9]{48})(?:;|$)/)?.[1];
    const session=sessions.get(token);
    if(!session)return null;
    if(session.until<=Date.now()){sessions.delete(token);return null;}
    const user=userById(session.id);
    if(!user||user.status!=='active'||(user.must_change&&user.temp_until<=Date.now())){sessions.delete(token);return null;}
    const roles=rolesFor(user.id);
    const permissions=user.super?Object.keys(capabilities):[...new Set(roles.flatMap(r=>JSON.parse(r.permissions)))];
    return {id:user.id,username:loginLabel(user.username),super:!!user.super,mustChange:!!user.must_change,token,
      facultyId:permissions.includes('hr.self')?faculty.own(user.id):undefined,roles:roles.map(r=>r.name),permissions};
  }
  function needAdmin(me){if(!me?.super||me.mustChange)fail(403,'Super Admin access required.');}
  function sessionPayload(me){if(!me)return null;const {token,...user}=me;return user;}
  function targetUser(id){
    if(!Number.isSafeInteger(id)||id<1)fail(400,'Invalid account ID.');
    const user=userById(id);
    if(!user||user.super)fail(404,'Managed account not found.');
    return user;
  }
  function addUser(name,password,status,temporary){
    if(!validName(name)||name==='superadmin'||!validPassword(password))fail(400,'Use a valid username and a password of 12–128 characters.');
    if(userByName(name))fail(409,'That username is unavailable.');
    return Number(db.prepare('INSERT INTO users(username,password,status,must_change,temp_until) VALUES(?,?,?,?,?)')
      .run(name,hash(password),status,temporary?1:0,temporary?Date.now()+86400*SECOND:null).lastInsertRowid);
  }
  async function handle(req,pathname,send,input,me,enquiryById,sendAttachment){
    const method=req.method;
    const route=pathname.slice('/api/access/'.length);
    if(method==='GET'&&route==='me')return send(200,{user:sessionPayload(me),capabilities});
    if(route==='person-documents'&&['GET','POST'].includes(method)){
      const params=new URL(req.url,'http://localhost').searchParams;
      const kind=params.get('kind'),id=params.get('owner');
      if(!['student','faculty'].includes(kind)||!id||id.length>100)fail(400,'Choose a valid document owner.');
      const rights=documentAccess(me,kind,id);
      if(!(method==='GET'?rights.read:rights.write))fail(403,'Document access required for this profile.');
      if(kind==='student'?!db.prepare('SELECT 1 FROM student_record WHERE id=?').get(id):!faculty.profile(id))
        fail(404,'Document owner unavailable.');
      if(method==='GET')return send(200,{...docs.list(kind,id),rights});
      const body=await input(req),actor=principal(req);
      if(!documentAccess(actor,kind,id).write)fail(403,'Document upload permission required.');
      return send(201,docs.upload(kind,id,body,actor.id));
    }
    const file=/^person-document\/([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i.exec(route);
    if(file&&['GET','POST'].includes(method)){
      if(!me||me.mustChange)fail(403,'Sign in to access documents.');
      const target=docs.location(file[1]);
      const kind=target?.student_id?'student':'faculty',id=target?.student_id??target?.faculty_id;
      const rights=id&&documentAccess(me,kind,id);
      if(!rights||!(method==='GET'?rights.read:rights.review))fail(404,'Document unavailable.');
      if(method==='GET')return sendAttachment(docs.download(file[1]));
      const body=await input(req),actor=principal(req);
      if(!documentAccess(actor,kind,id).review)fail(403,'Document review permission required.');
      return send(200,docs.review(file[1],body,actor.id));
    }
    if(route==='faculty-hr'&&method==='GET'){
      const params=new URL(req.url,'http://localhost').searchParams,id=params.get('id');
      const policy=hrPolicy(me,id);
      const elevated=policy.manage||policy.leaveReview||policy.payroll;
      if(!elevated&&!policy.self&&(!me?.facultyId||id||me.mustChange))fail(403,'Faculty management access required.');
      if(!id)return send(200,{employees:faculty.employeeRows().filter(row=>elevated||row.id===me.facultyId)
        .map(({id,title,designation})=>({id,title,designation,employeeCode:faculty.profile(id)?.employee_code}))});
      const detail=faculty.detail(id,params.get('month'),policy);
      const accounts=policy.manage?db.prepare("SELECT id,upper(username) AS username FROM users WHERE status='active' AND super=0 ORDER BY username")
        .all().filter(account=>hasStaffAccess(account.id)||account.id===detail.profile?.account_id):[];
      return send(200,{...detail,policy,accounts});
    }
    if(method==='POST'&&['hr-profile','hr-attendance','hr-leave','hr-leave-decision','hr-salary','hr-salary-payment'].includes(route)){
      if(!me||me.mustChange)fail(403,'Sign in to update staff records.');
      const body=await input(req),actor=principal(req),id=body.facultyId;
      const policy=hrPolicy(actor,id);
      if((route==='hr-profile'||route==='hr-attendance')&&policy.manage){
        if(route==='hr-profile'&&body.accountId!=null&&(!Number.isSafeInteger(body.accountId)||!hasStaffAccess(body.accountId)))
          fail(400,'Assign staff self-service access before linking the account.');
        const update=route==='hr-profile'?faculty.saveProfile:faculty.attendance;
        return send(200,update(id,body,actor.id));
      }
      if(route==='hr-leave'&&(policy.manage||policy.self))return send(201,faculty.leave(id,body,actor.id));
      if(route==='hr-leave-decision'&&(policy.leaveReview||policy.manage||policy.self))
        return send(200,faculty.decide(id,body,actor.id,policy.leaveReview));
      if(route==='hr-salary-payment'&&policy.pay)return send(200,faculty.recordSalaryPayment(id,body,actor.id));
      if(route==='hr-salary'&&(policy.prepare||policy.approve)){
        faculty.employee(id);
        if(body.id&&!office.view().documents['14'].some(doc=>doc.id===body.id&&doc.recordId===id))fail(404,'Payslip unavailable.');
        const {facultyId,...command}=body;
        return send(200,office.command('14',{...command,recordId:id,action:'document'},'Account '+actor.id,null,actor));
      }
      fail(403,'Permission required for this staff operation.');
    }
    if(method==='GET'&&route==='manage'){
      needAdmin(me);
      return send(200,{
        users:db.prepare('SELECT id,username,status,super,must_change,reset_requested FROM users ORDER BY super DESC,id DESC').all()
          .map(u=>({...u,username:loginLabel(u.username),roleIds:rolesFor(u.id).map(r=>r.id),...scopes(u.id)})),
        recordChoices:{students:studentLedger.list().map(({id,name})=>({id,name})),sections:studentLedger.school.sections()},
        series:db.prepare('SELECT * FROM id_series ORDER BY label').all(),
        roles:db.prepare('SELECT * FROM roles ORDER BY name').all().map(r=>({...r,permissions:JSON.parse(r.permissions)})),
        audit:db.prepare('SELECT a.action,a.target,a.created,u.username FROM audit a LEFT JOIN users u ON u.id=a.actor ORDER BY a.id DESC LIMIT 20').all()
      });
    }
    if(method==='GET'&&route==='modules'){
      needAdmin(me);
      return send(200,{modules:moduleCatalog.map(({id,title})=>({id,title})),
        masters:db.prepare('SELECT * FROM college_master ORDER BY kind,code').all(),
        masterHistory:db.prepare('SELECT h.*,u.username AS actor_name FROM college_master_history h JOIN users u ON u.id=h.actor_id ORDER BY h.id DESC LIMIT 100').all()});
    }
    if(method==='GET'&&route==='snapshot'){
      needAdmin(me);
      return send(200,{snapshot:office.snapshot(),modules:moduleCatalog.map(({id,title,requires})=>({id,title,requires}))});
    }
    if(route==='office' && method==='GET'){
      if(!me||me.mustChange)fail(403,'Sign in to view registers.');
      return send(200,filterView(office.view(),officePermissions(me)));
    }
    const officeRoute=/^office\/(0[1-9]|1[0-9]|2[0-3])(?:\/(work|history)(?:\/([a-zA-Z0-9-]+))?)?$/.exec(route);
    if(officeRoute){
      const [,module,action,id]=officeRoute;
      if(!can(me,'office.'+module+'.read'))fail(403,'Register read permission required.');
      if(method==='GET'&&action==='work'){
        const view=office.view(),ids=visibleRecordIds(view,officePermissions(me));
        return send(200,view.queues[module].filter(item=>ids.has(item.recordId)));
      }
      if(method==='GET'&&action==='history'&&id){
        const history=office.history(module,id);
        if(!me.super){
          const view=office.view(),ids=visibleRecordIds(view,officePermissions(me));
          const doc=view.documents[module].find(r=>r.id===id),item=view.queues[module].find(r=>r.id===id);
          if(!ids.has(doc?.recordId??item?.recordId??id)||doc?.studentId&&!ids.has(doc.studentId))fail(404,'Record unavailable.');
          const allowedHistory=history.filter(({payload})=>(!payload.studentId||ids.has(payload.studentId))&&
            (!payload.links||payload.links.every(key=>ids.has(key))));
          for(const {payload} of allowedHistory){
            if(payload.presentStudentIds)payload.presentStudentIds=payload.presentStudentIds.filter(key=>ids.has(key));
            if(payload.evidence)payload.evidence=payload.evidence.filter(r=>ids.has(r.id));
          }
          return send(200,allowedHistory);
        }
        return send(200,history);
      }
      if(method==='POST'&&!action){
        const body=await input(req);
        const actor=principal(req);
        if(!can(actor,'office.'+module+'.read')||!can(actor,'office.'+module+'.write'))fail(403,'Register write permission required.');
        return send(200,office.command(module,body,'Account '+actor.id,actor.super?null:officePermissions(actor),actor));
      }
      return send(405,{error:'Method unavailable.'});
    }
    if(method==='GET'&&route==='students'){
      if(!can(me,'ledger.read')&&!can(me,'office.05.read'))fail(403,'Student record permission required.');
      return send(200,{students:studentLedger.list().filter(s=>studentAllowed(me,s.id)),
        sections:me.super?studentLedger.school.sections():[]});
    }
    if(method==='GET'&&route==='placement-options'){
      if(!can(me,'office.04.write')||!can(me,'office.05.write')||!can(me,'office.students.all'))
        fail(403,'School placement permission required.');
      return send(200,{sections:studentLedger.school.sections()});
    }
    if(method==='GET'&&route==='school-attendance'){
      if(!can(me,'attendance.read'))fail(403,'Attendance read permission required.');
      const params=new URL(req.url,'http://localhost').searchParams;
      const id=params.get('section');
      if(id&&!sectionAllowed(me,Number(id)))fail(403,'This class section is not assigned to your account.');
      const day=params.get('date');
      return send(200,{sections:studentLedger.school.sections().filter(s=>sectionAllowed(me,s.id)),
        records:id?studentLedger.school.roster(Number(id),day):[],
        revision:id?studentLedger.school.attendanceRevision(Number(id),day):0,
        corrections:id?studentLedger.school.corrections(Number(id),day):[]});
    }
    if(method==='GET'&&route==='school-academics'){
      needAdmin(me);
      const id=Number(new URL(req.url,'http://localhost').searchParams.get('section'));
      return send(200,studentLedger.academics.read(id));
    }
    if(method==='GET'&&/^student\/[A-Za-z0-9-]+$/.test(route)){
      if(!can(me,'ledger.read')&&!can(me,'office.05.read'))fail(403,'Student record permission required.');
      const id=route.slice(8);
      if(!studentAllowed(me,id))fail(404,'Student unavailable.');
      const detail=studentLedger.detail(id);
      if(me.super)detail.schoolLinks=db.prepare('SELECT campus,postgres_id FROM school_student_crosswalk WHERE student_id=?').all(id);
      if(!me.super){
        detail.sections=[];detail.history=[];detail.admissionReference=null;
        if(!can(me,'ledger.read')){detail.invoices=[];detail.totals={charged:0,paid:0,balance:0};}
        if(can(me,'office.students.all')){
          for(const field of ['guardian_name','guardian_mobile','email','mobile'])delete detail.profile[field];
          detail.attendance=[];detail.academics={periods:[],marks:[]};
        }
      }
      return send(200,detail);
    }
    if(method==='GET'&&route==='content'){
      if(!can(me,'content.read'))fail(403,'Content read permission required.');
      return send(200,{items:db.prepare('SELECT * FROM website_content ORDER BY kind,id').all().map(r=>({
        id:r.id,kind:r.kind,status:r.status,draft:JSON.parse(r.draft_json),published:r.published_json?JSON.parse(r.published_json):null,
        revision:r.revision,editorId:r.editor_id,reviewerId:r.reviewer_id,updated:r.updated
      })),history:db.prepare('SELECT h.*,u.username AS actor_name FROM website_history h JOIN users u ON u.id=h.actor_id ORDER BY h.id DESC LIMIT 100').all()});
    }
    if(method!=='POST')return send(404,{error:'Access route not found.'});
    const body=await input(req);
    me=principal(req);
    if(route==='school-section'){
      needAdmin(me);
      studentLedger.school.addSection(body);
      return send(201,{saved:true});
    }
    if(route==='school-academics'){
      needAdmin(me);
      studentLedger.academics.save(body,me.id);
      return send(200,{saved:true});
    }
    if(route==='school-attendance'){
      if(!can(me,'attendance.write'))fail(403,'Attendance write permission required.');
      if(!sectionAllowed(me,Number(body.sectionId)))fail(403,'This class section is not assigned to your account.');
      studentLedger.school.saveAttendance(body,me.id);
      return send(200,{saved:true});
    }
    if(['student','invoice','charge','payment'].includes(route)){
      if(route==='student'){
        needAdmin(me);
        if(!body.id&&body.status==='Enrolled'&&(!studentLedger.school.sectionById(Number(body.schoolSection))||!/^\d+$/.test(String(body.rollNumber))))
          fail(400,'Choose a class section and roll number before confirming enrolment.');
      }
      else{
        if(!can(me,'ledger.write'))fail(403,'Fee ledger write permission required.');
        const studentId=route==='invoice'?body.studentId:ledgerStudent(body.invoiceId);
        if(!studentId||!studentAllowed(me,studentId))fail(404,'Student or invoice unavailable.');
      }
      if(route==='student'&&body.admissionReference){
        const enquiry=typeof body.admissionReference==='string'?enquiryById?.(body.admissionReference):null;
        const section=studentLedger.school.sectionById(Number(body.schoolSection));
        if(body.id||body.status!=='Enrolled'||!enquiry||enquiry.status!=='Contacted'||!section||
          enquiry.program_id!=='school-'+section.grade.toLowerCase())
          fail(400,'Use a contacted school enquiry for the same class and select Enrolled.');
        if(enquiry.email.toLowerCase()!==String(body.email).trim().toLowerCase())
          fail(400,'Use the email from the admissions enquiry.');
      }
      const result=route==='student'?studentLedger.saveStudent(body,me.id):
        route==='invoice'?studentLedger.createInvoice(body):
        route==='charge'?studentLedger.addCharge(body):studentLedger.postPayment(body);
      record(me.id,route+'.saved',result.id);
      return send(route==='student'&&body.id?200:201,result);
    }
    if(route==='record-scope'){
      needAdmin(me);
      const user=targetUser(body.id);
      const {studentIds,sectionIds}=body;
      if(!Array.isArray(studentIds)||!Array.isArray(sectionIds)||studentIds.length>1000||sectionIds.length>1000||
        !studentIds.every(id=>typeof id==='string'&&db.prepare('SELECT 1 FROM student_record WHERE id=?').get(id))||
        !sectionIds.every(id=>Number.isSafeInteger(id)&&studentLedger.school.sectionById(id)))fail(400,'Choose valid students and class sections.');
      atomic(()=>{
        db.prepare('DELETE FROM local_student_scope WHERE user_id=?').run(user.id);
        db.prepare('DELETE FROM local_section_scope WHERE user_id=?').run(user.id);
        for(const id of new Set(studentIds))db.prepare('INSERT INTO local_student_scope VALUES (?,?)').run(user.id,id);
        for(const id of new Set(sectionIds))db.prepare('INSERT INTO local_section_scope VALUES (?,?)').run(user.id,id);
        record(me.id,'record-scope.updated',user.id);
      });
      return send(200,{ok:true});
    }
    if(route==='content'){
      const {action}=body,id=typeof body.id==='string'?body.id.trim().toLowerCase():'';
      if(!/^[a-z][a-z0-9-]{1,39}$/.test(id)||!['save','submit','approve','publish','archive'].includes(action))
        fail(400,'Select a valid content item and action.');
      const current=db.prepare('SELECT * FROM website_content WHERE id=?').get(id);
      if(action==='save'?!can(me,'content.edit'):action==='submit'?!can(me,'content.edit'):
        action==='approve'?!can(me,'content.review'):!can(me,'content.publish'))
        fail(403,'Content permission required.');
      if(current&&body.revision!==current.revision)fail(409,'This content changed. Refresh and try again.');
      if(!current&&action!=='save')fail(404,'Content item not found.');
      if(action==='save'){
        const kind=current?.kind??body.kind;
        if(!['program','event'].includes(kind)||!body.data||typeof body.data!=='object'||Array.isArray(body.data))
          fail(400,'Choose a programme or event and enter its content.');
        const fields=kind==='program'?['title','area','degree','duration','icon','description','details','entry']:
          ['day','month','title','category','location','description'];
        const data={};
        for(const field of fields){
          const value=body.data[field];
          if(typeof value!=='string'||!value.trim()||value.trim().length>1000)fail(400,'Complete every content field.');
          data[field]=value.trim();
        }
        if(kind==='program'){
          if(!['Undergraduate','Postgraduate'].includes(data.degree)||!['Technology','Business','Design','Humanities'].includes(data.area)||
             !['code','briefcase','shapes','book'].includes(data.icon))fail(400,'Choose valid programme categories.');
          data.id=id;
        }else if(!/^\d{2}$/.test(data.day)||Number(data.day)<1||Number(data.day)>31||
          !['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'].includes(data.month))
          fail(400,'Enter a valid event day and three-letter month.');
        atomic(()=>{
          if(current)db.prepare("UPDATE website_content SET draft_json=?,status='Draft',revision=revision+1,editor_id=?,reviewer_id=NULL,updated=CURRENT_TIMESTAMP WHERE id=?")
            .run(JSON.stringify(data),me.id,id);
          else db.prepare("INSERT INTO website_content(id,kind,status,draft_json,editor_id) VALUES(?,?,'Draft',?,?)")
            .run(id,kind,JSON.stringify(data),me.id);
          const revision=db.prepare('SELECT revision FROM website_content WHERE id=?').get(id).revision;
          db.prepare('INSERT INTO website_history(content_id,actor_id,action,revision) VALUES(?,?,?,?)').run(id,me.id,'saved',revision);
        });
        return send(200,{ok:true});
      }
      const next={submit:['Draft','In review'],approve:['In review','Approved'],publish:['Approved','Published'],archive:['Published','Archived']}[action];
      if(current.status!==next[0])fail(409,'Content is not ready for this action.');
      if(action==='approve'&&current.editor_id===me.id)fail(403,'A different person must review this draft.');
      if(action==='publish'&&current.reviewer_id===me.id)fail(403,'A different person must publish this approval.');
      atomic(()=>{
        db.prepare('UPDATE website_content SET status=?,published_json=?,reviewer_id=?,revision=revision+1,updated=CURRENT_TIMESTAMP WHERE id=?')
          .run(next[1],action==='publish'?current.draft_json:action==='archive'?null:current.published_json,action==='approve'?me.id:current.reviewer_id,id);
        db.prepare('INSERT INTO website_history(content_id,actor_id,action,revision) VALUES(?,?,?,?)').run(id,me.id,action,current.revision+1);
      });
      return send(200,{ok:true});
    }
    if(route==='login'){
      rate('login',24,60*SECOND);
      const name=username(body.username);
      if(!validName(name)||!validPassword(body.password))fail(401,'Username or password is incorrect, or account is unavailable.');
      rate('login/'+name,6,60*SECOND);
      const user=name==='superadmin'?db.prepare('SELECT * FROM users WHERE super=1').get():userByName(name);
      const correct=matches(body.password,user?.password??dummy);
      if(!correct||!user||user.status!=='active'||(user.must_change&&user.temp_until<=Date.now()))
        fail(401,'Username or password is incorrect, or account is unavailable.');
      for(const [key,value] of challenges)if(value.until<=Date.now()||value.id===user.id)challenges.delete(key);
      const challenge=mint();
      challenges.set(challenge,{id:user.id,until:Date.now()+300*SECOND,tries:0});
      return send(200,{challenge});
    }
    if(route==='verify'){
      rate('verify',60,60*SECOND);
      const attempt=challenges.get(body.challenge);
      if(!attempt||attempt.until<=Date.now()){challenges.delete(body.challenge);fail(401,'Verification expired. Sign in again.');}
      if(body.code!=='112233'){
        if(++attempt.tries>=5)challenges.delete(body.challenge);
        fail(401,'Invalid local OTP.');
      }
      challenges.delete(body.challenge);
      const user=userById(attempt.id);
      if(!user||user.status!=='active'||(user.must_change&&user.temp_until<=Date.now()))fail(403,'Account unavailable.');
      if(me)sessions.delete(me.token);
      for(const [key,value] of sessions)if(value.until<=Date.now())sessions.delete(key);
      const token=mint();
      sessions.set(token,{id:user.id,until:Date.now()+8*3600*SECOND});
      record(user.id,'login',user.username);
      return send(200,{ok:true},{'Set-Cookie':cookie(token,28800)});
    }
    if(route==='logout'){
      if(me)sessions.delete(me.token);
      return send(200,{ok:true},{'Set-Cookie':cookie('',0)});
    }
    if(route==='signup'){
      rate('signup',8,60*SECOND);
      const name=username(body.username);
      if(!validName(name)||!validPassword(body.password))fail(400,'Use a valid username and a password of 12–128 characters.');
      if(name!=='superadmin'&&!userByName(name)&&!db.prepare('SELECT username FROM issued_login_id WHERE username=?').get(name))atomic(()=>{
        const id=addUser(username(body.username),body.password,'pending',false);
        record(id,'signup.requested',id);
      });
      return send(202,{message:'Request received if the username was available. Ask the administrator to confirm approval.'});
    }
    if(route==='forgot'){
      rate('forgot',12,60*SECOND);
      const user=userByName(username(body.username));
      if(user&&!user.super&&user.status==='active')atomic(()=>{
        db.prepare('UPDATE users SET reset_requested=1 WHERE id=?').run(user.id);
        record(null,'password.requested',user.id);
      });
      return send(202,{message:'If the account is eligible, the administrator can issue a reset after confirming identity.'});
    }
    if(route==='password'){
      if(!me)fail(401,'Sign in first.');
      rate('password/'+me.id,6,60*SECOND);
      const user=userById(me.id);
      if(!validPassword(body.current)||!validPassword(body.password)||body.current===body.password||!matches(body.current,user.password))
        fail(400,'Check your current password and choose a different password of 12–128 characters.');
      atomic(()=>{
        db.prepare('UPDATE users SET password=?,must_change=0,temp_until=NULL,reset_requested=0 WHERE id=?').run(hash(body.password),me.id);
        record(me.id,'password.changed',me.id);
      });
      revoke(me.id);
      return send(200,{ok:true},{'Set-Cookie':cookie('',0)});
    }
    needAdmin(me);
    if(route==='users'){
      if(!Array.isArray(body.roleIds)||!body.roleIds.length||body.roleIds.length>100||
        !body.roleIds.every(id=>Number.isSafeInteger(id)&&db.prepare('SELECT id FROM roles WHERE id=?').get(id)))
        fail(400,'Select at least one valid role before creating an account.');
      const temporaryPassword=mint();
      const account=atomic(()=>{
        const name=body.series?allocate(body.series):username(body.username);
        if(!body.series&&db.prepare('SELECT username FROM issued_login_id WHERE username=?').get(name))fail(409,'That login ID has already been used.');
        const id=addUser(name,temporaryPassword,'active',true);
        for(const roleId of new Set(body.roleIds))db.prepare('INSERT INTO assignments VALUES(?,?)').run(id,roleId);
        record(me.id,'account.created',id);
        return {id,username:loginLabel(name)};
      });
      return send(201,{...account,temporaryPassword});
    }
    if(route==='series'){
      const key=typeof body.key==='string'?body.key.trim().toLowerCase():'';
      const label=typeof body.label==='string'?body.label.trim():'';
      const prefix=typeof body.prefix==='string'?body.prefix.trim().toUpperCase():'';
      if(!/^[a-z][a-z0-9-]{1,29}$/.test(key)||!label||label.length>60||!(/^[A-Z]{1,10}$/.test(prefix))||
        !Number.isSafeInteger(body.next)||body.next<1||body.next>999999999)fail(400,'Enter a series key, label, letters-only prefix and next serial.');
      const prior=db.prepare('SELECT key FROM id_series WHERE prefix=?').get(prefix);
      if(prior&&prior.key!==key)fail(409,'That prefix is already used by another series.');
      atomic(()=>{
        db.prepare('INSERT INTO id_series VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET label=excluded.label,prefix=excluded.prefix,next_number=excluded.next_number')
          .run(key,label,prefix,body.next);
        record(me.id,'id-series.saved',key);
      });
      return send(200,{ok:true});
    }
    if(route==='login-id'){
      const user=Number.isSafeInteger(body.id)?userById(body.id):null;
      if(!user)fail(404,'Account not found.');
      const name=atomic(()=>{
        const next=body.series?allocate(body.series):username(body.username);
        if(!validName(next)||!/^[a-z]{1,10}\d{1,9}$/.test(next))fail(400,'Use letters followed by digits, for example AD10001.');
        if(next===user.username)return next;
        if(userByName(next)||(!body.series&&db.prepare('SELECT username FROM issued_login_id WHERE username=?').get(next)))fail(409,'That login ID has already been used.');
        db.prepare('INSERT OR IGNORE INTO issued_login_id VALUES (?)').run(user.username);
        db.prepare('INSERT OR IGNORE INTO issued_login_id VALUES (?)').run(next);
        db.prepare('UPDATE users SET username=? WHERE id=?').run(next,user.id);
        record(me.id,'login-id.changed',user.id);
        return next;
      });
      if(name!==user.username)revoke(user.id);
      return send(200,{username:loginLabel(name),signInAgain:user.id===me.id&&name!==user.username});
    }
    if(route==='masters'){
      const {kind}=body;
      let {id}=body;
      const code=typeof body.code==='string'?body.code.trim().toUpperCase():'';
      const name=typeof body.name==='string'?body.name.trim():'';
      if(!['campus','department','year'].includes(kind)||!(/^[A-Z0-9-]{2,24}$/.test(code))||!name||name.length>80)
        fail(400,'Enter a valid name and code.');
      const parent=(kind==='department'||kind==='year')&&Number.isSafeInteger(body.parentId)?
        db.prepare("SELECT id,active FROM college_master WHERE id=? AND kind='campus'").get(body.parentId):null;
      if(kind==='department'&&!parent?.active)fail(400,'Select an active campus.');
      if(kind==='year'&&body.parentId!==undefined&&!parent)fail(400,'Select a valid campus.');
      if(kind==='year'&&body.active!==false&&parent&&!parent.active)fail(409,'Activate the campus first.');
      const date=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&
        !Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
      if(kind==='year'&&(!date(body.start)||!date(body.end)||body.start>=body.end))fail(400,'Enter valid academic-year dates in order.');
      const prior=db.prepare('SELECT id FROM college_master WHERE kind=? AND code=?').get(kind,code);
      if(prior&&prior.id!==id)fail(409,'That code is already in use.');
      if(kind==='campus'&&body.active===false&&db.prepare('SELECT id FROM college_master WHERE parent_id=? AND active=1').get(id??null))
        fail(409,'Archive or move the active departments first.');
      if(kind==='year'&&body.active!==false){
        const overlapping=db.prepare("SELECT id FROM college_master WHERE kind='year' AND active=1 AND (parent_id=? OR parent_id IS NULL OR ? IS NULL) AND id IS NOT ? AND start_date<=? AND end_date>=?")
          .get(parent?.id??null,parent?.id??null,id??null,body.end,body.start);
        if(overlapping)fail(409,'This academic year overlaps another active year for the same campus.');
      }
      const values=[code,name,parent?.id??null,kind==='year'?body.start:null,kind==='year'?body.end:null,body.active===false?0:1];
      atomic(()=>{
        const before=id===undefined?null:db.prepare('SELECT * FROM college_master WHERE id=? AND kind=?').get(id,kind);
        if(id!==undefined){
          if(!Number.isSafeInteger(id)||!db.prepare('UPDATE college_master SET code=?,name=?,parent_id=?,start_date=?,end_date=?,active=? WHERE id=? AND kind=?').run(...values,id,kind).changes)
            fail(404,'Record not found.');
        }else id=Number(db.prepare('INSERT INTO college_master (kind,code,name,parent_id,start_date,end_date,active) VALUES (?,?,?,?,?,?,?)').run(kind,...values).lastInsertRowid);
        const after=db.prepare('SELECT * FROM college_master WHERE id=?').get(id);
        db.prepare('INSERT INTO college_master_history (master_id,actor_id,action,before_json,after_json) VALUES (?,?,?,?,?)')
          .run(id,me.id,before?'updated':'created',before?JSON.stringify(before):null,JSON.stringify(after));
        record(me.id,'college-master.saved',kind+':'+code);
      });
      return send(200,{ok:true,id});
    }
    if(route==='roles'){
      const name=typeof body.name==='string'?body.name.trim():'';
      if(!name||name.length>60||name.toLowerCase()==='super admin'||name.toLowerCase()==='superadmin'||
          !Array.isArray(body.permissions)||!body.permissions.every(key=>Object.hasOwn(capabilities,key)))fail(400,'Enter a role name and select supported permissions.');
      const permissions=new Set(body.permissions);
      if(permissions.has('admissions.review'))permissions.add('admissions.read');
      if(permissions.has('attendance.write'))permissions.add('attendance.read');
      if(permissions.has('ledger.write'))permissions.add('ledger.read');
      if(permissions.has('student.documents.write')||permissions.has('student.documents.review'))permissions.add('student.documents.read');
      if(permissions.has('student.documents.read'))permissions.add('office.05.read');
      if(['content.edit','content.review','content.publish'].some(key=>permissions.has(key)))permissions.add('content.read');
      const prior=db.prepare('SELECT id FROM roles WHERE name=?').get(name);
      if(prior&&prior.id!==body.id)fail(409,'A role already has that name.');
      atomic(()=>{
        if(body.id!==undefined){
          if(!Number.isSafeInteger(body.id)||!db.prepare('UPDATE roles SET name=?,permissions=? WHERE id=?').run(name,JSON.stringify([...permissions]),body.id).changes)
            fail(404,'Role not found.');
        }else db.prepare('INSERT INTO roles(name,permissions) VALUES(?,?)').run(name,JSON.stringify([...permissions]));
        record(me.id,body.id===undefined?'role.created':'role.updated',name);
      });
      return send(200,{ok:true});
    }
    if(route==='assign'){
      const user=targetUser(body.id);
      if(!Array.isArray(body.roleIds)||body.roleIds.length>100||!body.roleIds.every(id=>Number.isSafeInteger(id)&&db.prepare('SELECT id FROM roles WHERE id=?').get(id)))
        fail(400,'Select valid roles.');
      atomic(()=>{
        db.prepare('DELETE FROM assignments WHERE user_id=?').run(user.id);
        for(const id of new Set(body.roleIds))db.prepare('INSERT INTO assignments VALUES(?,?)').run(user.id,id);
        record(me.id,'roles.assigned',user.id);
      });
      return send(200,{ok:true});
    }
    if(route==='status'){
      const user=targetUser(body.id);
      if(!['active','suspended'].includes(body.status))fail(400,'Invalid status.');
      if(body.status==='active'&&!rolesFor(user.id).length)fail(409,'Assign at least one role before activating this account.');
      atomic(()=>{
        db.prepare('UPDATE users SET status=? WHERE id=?').run(body.status,user.id);
        record(me.id,'account.'+body.status,user.id);
      });
      revoke(user.id);
      return send(200,{ok:true});
    }
    if(route==='reset'){
      const user=targetUser(body.id);
      if(user.status!=='active')fail(409,'Activate the account before issuing a reset.');
      const temporaryPassword=mint();
      atomic(()=>{
        db.prepare('UPDATE users SET password=?,must_change=1,temp_until=?,reset_requested=0 WHERE id=?')
          .run(hash(temporaryPassword),Date.now()+86400*SECOND,user.id);
        record(me.id,'password.reset',user.id);
      });
      revoke(user.id);
      return send(200,{temporaryPassword});
    }
    return send(404,{error:'Access route not found.'});
  }
  function studentMapping(me,campus,schoolStudents,body){
    needAdmin(me);
    const students=studentLedger.list().map(({id,name,status,campus})=>({id,name,status,campus}));
    const schools=schoolStudents.map(({id,name,status})=>({id,name,status}));
    const local=new Map(students.map(row=>[row.id,row]));
    const postgres=new Map(schools.map(row=>[row.id,row]));
    if(body){
      const person=local.get(body.studentId),peer=postgres.get(body.postgresId);
      const reason=typeof body.reason==='string'?body.reason.trim():'';
      if(!person||!['confirm','unlink'].includes(body.action)||reason.length<5||reason.length>300)
        fail(400,'Choose a student and enter a verification or removal reason.');
      if(body.action==='confirm'&&!peer)fail(400,'Choose a School workspace student from this campus.');
      atomic(()=>{
        const current=db.prepare('SELECT postgres_id FROM school_student_crosswalk WHERE student_id=? AND campus=?').get(person.id,campus);
        if(body.action==='unlink'){
          if(!current)fail(404,'Mapping unavailable.');
          db.prepare('DELETE FROM school_student_crosswalk WHERE student_id=? AND campus=?').run(person.id,campus);
        }else{
          if((current&&current.postgres_id!==peer.id)||db.prepare('SELECT 1 FROM school_student_crosswalk WHERE campus=? AND postgres_id=? AND student_id<>?').get(campus,peer.id,person.id))
            fail(409,'Remove the existing verified mapping before assigning a different student.');
          db.prepare(`INSERT INTO school_student_crosswalk(student_id,campus,postgres_id,local_name,postgres_name,reason,confirmed_by)
            VALUES (?,?,?,?,?,?,?) ON CONFLICT(student_id,campus) DO UPDATE SET local_name=excluded.local_name,
            postgres_name=excluded.postgres_name,reason=excluded.reason,confirmed_by=excluded.confirmed_by,confirmed_at=CURRENT_TIMESTAMP`)
            .run(person.id,campus,peer.id,person.name,peer.name,reason,me.id);
        }
        record(me.id,'student-mapping.'+body.action,JSON.stringify({campus,studentId:person.id,postgresId:peer?.id??current?.postgres_id,reason}));
      });
    }
    const mappings=db.prepare('SELECT * FROM school_student_crosswalk WHERE campus=? ORDER BY student_id').all(campus)
      .map(row=>({...row,needsReview:local.get(row.student_id)?.name!==row.local_name||postgres.get(row.postgres_id)?.name!==row.postgres_name}));
    const conflicts=schools.filter(row=>local.has(row.id)&&local.get(row.id).name!==row.name)
      .map(row=>({id:row.id,localName:local.get(row.id).name,schoolName:row.name}));
    return {students,schools,mappings,conflicts};
  }
  return {principal,handle,publishedContent,publishedProgram,studentMapping,schoolAdmission:studentLedger.school.admission,close:()=>db.close()};
}
