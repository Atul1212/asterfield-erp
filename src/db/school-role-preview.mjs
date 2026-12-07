import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {once} from 'node:events';
import pg from 'pg';
import {provisionSchoolDemo} from './provision-school-demo.mjs';
import {createApp} from '../../server.mjs';
import {schoolLocalBridge} from './school-local-bridge.mjs';

if(process.env.NODE_ENV==='production'||process.env.RENDER==='true')throw Error('Use the hosted OIDC entry point.');
const database=new URL(process.env.DATABASE_URL??'');
if(database.protocol!=='postgresql:'||database.hostname!=='127.0.0.1'||database.pathname!=='/asterfield_school_demo'||database.search)
  throw Error('This preview requires the dedicated asterfield_school_demo database on IPv4 loopback.');
const port=Number(process.env.PORT??4181);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose an available local port.');
const issuer='https://demo-school-login.invalid';
const origin=new URL('http://127.0.0.1:'+port);
const pool=new pg.Pool({connectionString:database.href,connectionTimeoutMillis:5000});
const previewPasswords=JSON.parse(process.env.ASTERFIELD_DEMO_PASSWORDS??'{}');
if(Object.values(previewPasswords).some(value=>typeof value!=='string'||value.length<16||value.length>128))
  throw Error('Preview passwords must be 16 to 128 characters.');
const {institution,campus,credentials}=await provisionSchoolDemo({pool,issuer,previewPasswords});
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
