import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {once} from 'node:events';
import pg from 'pg';
import {migrate} from './migrate.mjs';
import {createApp} from '../../server.mjs';
import {schoolLocalBridge} from './school-local-bridge.mjs';
import {classes} from '../../public/school-catalog.mjs';

if(process.env.NODE_ENV==='production'||process.env.RENDER==='true')throw Error('Use the hosted OIDC entry point.');
const database=new URL(process.env.DATABASE_URL??'');
if(database.protocol!=='postgresql:'||database.hostname!=='127.0.0.1'||database.pathname!=='/asterfield_school_demo'||database.search)
  throw Error('This preview requires the dedicated asterfield_school_demo database on IPv4 loopback.');
const port=Number(process.env.PORT??4181);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose an available local port.');
const issuer='https://demo-school-login.invalid';
const origin=new URL('http://127.0.0.1:'+port);
const pool=new pg.Pool({connectionString:database.href,connectionTimeoutMillis:5000});
const date=new Date().toISOString().slice(0,10);
const [yyyy,mm]=date.split('-').map(Number),start=yyyy-(mm<4?1:0),year=start+'-'+String(start+1).slice(-2);
const profiles=[
  ['ADM10001','registrar','School administrator'],
  ['TCH10001','faculty','Teacher · Class 8 A'],
  ['TCH10002','faculty','Teacher · Class 8 B'],
  ['PAR10001','parent','Parent · Isha Rao'],
  ['PAR10002','parent','Parent · Omar Sen'],
  ['ACC10001','accounts','Accounts officer'],
  ['STU10001','student','Student · Isha Rao'],
  ['ENQ10001','admissions','Admissions desk'],
  ['LIB10001','librarian','Library desk'],
  ['TRN10001','transport','Transport desk'],
  ['PAY10001','payroll','Payroll desk']
];
const previewPasswords=JSON.parse(process.env.ASTERFIELD_DEMO_PASSWORDS??'{}');
if(Object.values(previewPasswords).some(value=>typeof value!=='string'||value.length<16||value.length>128))
  throw Error('Preview passwords must be 16 to 128 characters.');
const students=[
  ['AST-24041','Isha Rao','DEMO-8A',1],['AST-24052','Dev Mehta','DEMO-8A',2],
  ['AST-24068','Omar Sen','DEMO-8B',1],['AST-24073','Aanya Shah','DEMO-8B',2]
];

async function provision(){
  const db=await pool.connect();
  try{
    await migrate(db);
    await db.query('BEGIN');
    const single=async(sql,values)=>(await db.query(sql,values)).rows[0];
    await db.query('SELECT pg_advisory_xact_lock(61180317)');
    let institution=(await single("SELECT id FROM erp_identity.institution WHERE name='Asterfield School Role Preview'"))?.id;
    if(!institution)institution=(await single("INSERT INTO erp_identity.institution(name) VALUES('Asterfield School Role Preview') RETURNING id")).id;
    let campus=(await single("SELECT id FROM erp_identity.campus WHERE institution_id=$1 AND name='Demo Campus'",[institution]))?.id;
    if(!campus)campus=(await single("INSERT INTO erp_identity.campus(institution_id,name) VALUES($1,'Demo Campus') RETURNING id",[institution])).id;
    await db.query('INSERT INTO erp_school.workspace(campus_id) VALUES($1) ON CONFLICT DO NOTHING',[campus]);
    for(const code of ['A','B'])await db.query("INSERT INTO erp_school.section VALUES($1,$2,$3,'8',$4) ON CONFLICT DO NOTHING",[campus,'DEMO-8'+code,year,code]);
    await db.query(`INSERT INTO erp_school.section(campus_id,id,year,grade,code)
      SELECT $1,'DEMO-'||$2||'-'||grade||'-A',$2,grade,'A' FROM unnest($3::text[]) grades(grade)
      ON CONFLICT DO NOTHING`,[campus,year,classes.map(([grade])=>grade)]);
    for(const [id,name,section,roll] of students){
      await db.query(`INSERT INTO erp_school.student(campus_id,id,name,email,mobile,status,guardian_name,guardian_mobile,admission_date)
        VALUES($1,$2,$3,$4,'+919000000000','Enrolled','Demo Guardian','+919000000000',$5) ON CONFLICT DO NOTHING`,
      [campus,id,name,id.toLowerCase()+'@demo.invalid',date]);
      await db.query(`UPDATE erp_school.student SET admission_details=$3 WHERE campus_id=$1 AND id=$2 AND admission_details='{}'::jsonb`,
        [campus,id,JSON.stringify({dateOfBirth:(start-13)+'-08-10',motherTongue:'Hindi',nationality:'Indian',
          homeAddress:'Demo address, North Campus Road',city:'Pune',state:'Maharashtra',pinCode:'411001',
          guardianRelationship:'Parent',guardianEmail:id.toLowerCase()+'.parent@demo.invalid',secondGuardianName:'Demo second guardian',
          emergencyName:'Demo emergency contact',emergencyMobile:'+919000000001',previousSchool:'Sample Primary School',
          previousClass:'Class 7',previousBoard:'Sample school curriculum',languages:'English, Hindi',
          transportPreference:'School bus',birthProof:'Verified',addressProof:'Submitted',previousReport:'Verified',
          transferProof:'Pending',photograph:'Submitted'})]);
      const placement=await single('SELECT year FROM erp_school.section WHERE campus_id=$1 AND id=$2',[campus,section]);
      await db.query('INSERT INTO erp_school.enrolment VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[campus,id,placement.year,section,roll]);
    }
    for(const code of ['A','B']){
      const s='DEMO-8'+code;
      await db.query('INSERT INTO erp_school.subject VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[campus,s,'MATH-'+code,'MATH','Mathematics']);
      await db.query('INSERT INTO erp_school.period VALUES($1,$2,$3,1,$4,$5,$6,$7) ON CONFLICT DO NOTHING',
        [campus,'MATH-'+code,'PER-'+code,'09:00','09:45','Demo Teacher '+code,'Room 8'+code]);
      await db.query('INSERT INTO erp_school.assessment VALUES($1,$2,$3,$4,$5,20,NULL,now()) ON CONFLICT DO NOTHING',
        [campus,'MATH-'+code,'QUIZ-'+code,'Term 1','Unit test']);
    }
    for(const [student,,section,roll] of students){
      const code=section.slice(-1);
      await db.query('INSERT INTO erp_school.mark VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[campus,'QUIZ-'+code,student,roll===1?18:16]);
      const yr=(await single('SELECT year FROM erp_school.section WHERE campus_id=$1 AND id=$2',[campus,section])).year.slice(0,4);
      await db.query('INSERT INTO erp_school.attendance VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',
        [campus,section,yr+'-04-15',student,roll===1?'Present':'Late',roll]);
      await db.query('INSERT INTO erp_school.invoice VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
        [campus,'BILL-'+student,student,'Term 1 school fees',yr+'-05-01']);
      await db.query("INSERT INTO erp_school.invoice_line VALUES($1,$2,'TUITION','charge','Tuition','Term tuition',1200000) ON CONFLICT DO NOTHING",[campus,'BILL-'+student]);
    }
    const credentials=[];
    for(const [username,role,label] of profiles){
      const created=await single(`INSERT INTO erp_identity.account(issuer,subject) VALUES($1,$2)
        ON CONFLICT(issuer,subject) DO NOTHING RETURNING id`,[issuer,username]);
      const {id}=created??await single('SELECT id FROM erp_identity.account WHERE issuer=$1 AND subject=$2',[issuer,username]);
      if(created)await db.query('INSERT INTO erp_identity.membership(account_id,institution_id,campus_id,role) VALUES($1,$2,$3,$4)',[id,institution,campus,role]);
      if(!previewPasswords[username])await db.query('DELETE FROM erp_identity.session WHERE account_id=$1',[id]);
      if(role==='faculty'){
        const first=username.endsWith('1');
        if(created)await db.query('INSERT INTO erp_school.teacher_section VALUES($1,$2,$3)',[campus,first?'DEMO-8A':'DEMO-8B',id]);
        await db.query(`INSERT INTO erp_school.faculty_profile(campus_id,id,account_id,employee_code,name,work_email,mobile,designation,
          department,joined_on,employment_type,status,details) VALUES($1,$2,$3,$4,$5,$6,'+919000000002',
          'Mathematics teacher','Teaching',$7,'Permanent','Active',$8) ON CONFLICT DO NOTHING`,
        [campus,'STAFF-'+username,id,'EMP-'+username.slice(-5),first?'Meera Sharma':'Arjun Patil',username.toLowerCase()+'@demo.invalid',
          (start-2)+'-06-10',JSON.stringify({dateOfBirth:(start-31)+'-03-14',city:'Pune',state:'Maharashtra',pinCode:'411001',
            emergencyName:'Demo contact',emergencyRelationship:'Family',emergencyMobile:'+919000000001',highestQualification:'M.Sc. Mathematics',
            training:'B.Ed. and foundational assessment workshop',qualificationYear:String(start-8),experienceYears:'7',
            specialisation:'Mathematics',previousEmployer:'Sample School',previousDesignation:'Class teacher',
            grades:'Classes 6–8',subjects:'Mathematics',reportingTo:'Academic coordinator',appointmentRef:'DEMO-APPT-'+username,
            employeeIdProof:'Verified',qualificationProof:'Verified',experienceProof:'Submitted',backgroundCheck:'Pending'})]);
      }
      if(created&&role==='parent')await db.query('INSERT INTO erp_school.parent_child VALUES($1,$2,$3)',[campus,username.endsWith('1')?'AST-24041':'AST-24068',id]);
      if(created&&role==='student')await db.query('INSERT INTO erp_school.student_account VALUES($1,$2,$3)',[campus,'AST-24041',id]);
      credentials.push({username,accountId:id,role,label,password:previewPasswords[username]??randomBytes(16).toString('base64url')});
    }
    for(const [code,staff] of [['A','TCH10001'],['B','TCH10002']]){
      const room='DEMO-ROOM-8'+code;
      await db.query('INSERT INTO erp_school.room VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[campus,room,'DEMO-8'+code,'Room 8'+code]);
      await db.query(`UPDATE erp_school.period p SET faculty_id=f.id,room_id=r.id,revision=p.revision+1
        FROM erp_school.faculty_profile f,erp_school.room r
        WHERE p.campus_id=$1 AND p.id=$2 AND p.teacher=$3 AND p.room=$4 AND p.faculty_id IS NULL
        AND f.campus_id=p.campus_id AND f.id=$5 AND r.campus_id=p.campus_id AND r.id=$6`,
      [campus,'PER-'+code,'Demo Teacher '+code,'Room 8'+code,'STAFF-'+staff,room]);
    }
    await db.query('COMMIT');
    return {institution,campus,credentials};
  }catch(error){await db.query('ROLLBACK');throw error}
  finally{db.release()}
}

const {institution,campus,credentials}=await provision();
const dataDir=fileURLToPath(new URL('../../data/',import.meta.url));
const app=createApp(resolve(dataDir,'college-access.sqlite'),{
  accessFile:resolve(dataDir,'local-access.sqlite'),bootstrapPassword:process.env.ASTERFIELD_ADMIN_PASSWORD,
  schoolPreview:schoolLocalBridge({pool,issuer,institution,campus,credentials})
});
app.listen(port,'127.0.0.1');
await once(app,'listening');

async function verify(account){
  async function post(path,body,headers={}){
    return fetch(origin.origin+'/api/access/'+path,{method:'POST',headers:{Origin:origin.origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  }
  const login=await post('login',{username:account.username,password:account.password});
  if(!login.ok)throw Error('School password sign-in failed for '+account.username);
  const {challenge}=await login.json();
  const code=await post('verify',{challenge,code:'112233'});
  if(code.status===403)return; // A demo operator may have deliberately disabled this membership.
  if(!code.ok)throw Error('School OTP verification failed.');
  const headers={Cookie:code.headers.getSetCookie()[0].split(';')[0]};
  const me=await fetch(origin.origin+'/api/access/me',{headers}).then(r=>r.json());
  if(me.user?.username!==account.username||!me.user?.schoolOnly)throw Error('School identity routing failed.');
  const get=path=>fetch(origin.origin+'/api/school/'+path+'?institution='+institution+'&campus='+campus,{headers});
  const home=await get('workspace');
  if(!home.ok)throw Error('Workspace verification failed.');
  const {sections,students,modules}=await home.json();
  if(account.role==='faculty'){
    const {rows:assigned}=await pool.query('SELECT section_id AS id FROM erp_school.teacher_section WHERE campus_id=$1 AND account_id=$2',
      [campus,account.accountId]);
    if(modules.classes.includes('faculty')?sections.length!==assigned.length||sections.some(s=>!assigned.some(a=>a.id===s.id)):sections.length!==0)
      throw Error('Faculty scoping verification failed.');
  }
  if(account.role==='parent'){
    const {rows:linked}=await pool.query('SELECT student_id AS id FROM erp_school.parent_child WHERE campus_id=$1 AND account_id=$2',
      [campus,account.accountId]);
    if(modules['student-records'].includes('parent')?students.length!==linked.length||students.some(s=>!linked.some(a=>a.id===s.id)):students.length!==0)
      throw Error('Parent scoping verification failed.');
  }
  if(account.role==='student'){
    const {rows:linked}=await pool.query('SELECT student_id AS id FROM erp_school.student_account WHERE campus_id=$1 AND account_id=$2',
      [campus,account.accountId]);
    const expected=modules['student-records'].includes('student')?linked:[];
    if(students.length!==expected.length||students.some(s=>!expected.some(a=>a.id===s.id)))
      throw Error('Student scoping verification failed.');
  }
  await post('logout',{},headers);
}
try{
  if(process.env.ASTERFIELD_VERIFY_PREVIEW==='true')for(const account of credentials)await verify(account);
  console.log('Unified School ERP is ready at '+origin.origin+'/portal');
  if(process.env.ASTERFIELD_DEMO_PASSWORDS===undefined)
    for(const {username,password,label} of credentials)console.log(username+'  '+password+'  '+label);
}catch(error){
  app.close();await pool.end();throw error;
}
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close(()=>pool.end()));
