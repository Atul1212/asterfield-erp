import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createApp} from '../server.mjs';
import {schoolLocalBridge} from '../src/db/school-local-bridge.mjs';
import {schoolYear} from '../school-records.mjs';

test('original intake, scoped legacy roles, attendance revisions and verified identity mapping',async t=>{
  const password='Synthetic original office password 73';
  const schoolRows=[{id:'AST-24041',name:'Different synthetic person',status:'Enrolled'}];
  const schoolPreview=schoolLocalBridge({pool:{query:async()=>({rows:schoolRows})},issuer:'https://fixture.invalid',
    institution:'test-institution',campus:'test-campus',credentials:[]});
  const app=createApp(':memory:',{accessFile:':memory:',bootstrapPassword:password,schoolPreview});
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const base='http://127.0.0.1:'+app.address().port;
  async function call(route,{cookie,body,status=200}={}){
    const res=await fetch(base+'/api/access/'+route,{method:body?'POST':'GET',headers:{
      ...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json',Origin:base}:{})
    },body:body?JSON.stringify(body):undefined});
    const data=await res.json();
    assert.equal(res.status,status,route+' '+JSON.stringify(data));
    return {data,cookie:res.headers.getSetCookie()[0]?.split(';')[0]};
  }
  const login=async username=>{
    const {data:{challenge}}=await call('login',{body:{username,password}});
    return (await call('verify',{body:{challenge,code:'112233'}})).cookie;
  };
  await call('student-mapping',{status:403});
  const admin=await login('AD10001');
  const get=(route,cookie=admin,status=200)=>call(route,{cookie,status}).then(r=>r.data);
  const post=(route,body,status=200,cookie=admin)=>call(route,{cookie,body,status}).then(r=>r.data);
  const adminRows=await get('students');
  const section=adminRows.sections.find(s=>s.grade==='12'&&s.section==='A');
  const other=adminRows.sections.find(s=>s.grade==='12'&&s.section==='B');
  const snapshot=(await get('snapshot')).snapshot;
  const links=[snapshot.modules['03'].records[0].id,snapshot.modules['02'].records.find(r=>r.id.startsWith('DEP-')).id];
  const data={title:'Original intake fixture',intake:'QA',email:'fixture@example.test',mobile:'+919876543210',links};
  const move=(record,status,placement={},code=200)=>post('office/04',{requestId:randomUUID(),action:'save',...data,...record,status,...placement},code);
  let application=await move({},'New');
  application=await move(application,'Under review');
  application=await move(application,'Offer sent');
  await move(application,'Enrolled',{},400);
  await move(application,'Enrolled',{schoolSection:section.id,rollNumber:0},400);
  assert.equal((await get('students')).students.length,adminRows.students.length);
  await move(application,'Enrolled',{schoolSection:section.id,rollNumber:17});
  const student=(await get('students')).students.find(row=>row.name===data.title);
  assert.equal(student.enrolment.id,section.id);
  assert.equal(student.enrolment.roll,17);
  const repeat=async(record,status,extra={},expected=200)=>post('office/04',{
    ...data,title:'Second original intake fixture',email:'second-fixture@example.test',...record,status,...extra,
    requestId:randomUUID(),action:'save'
  },expected);
  let second=await repeat({},'New');
  second=await repeat(second,'Under review');
  second=await repeat(second,'Offer sent');
  await repeat(second,'Enrolled',{schoolSection:section.id,rollNumber:17},409);
  assert.equal((await get('snapshot')).snapshot.modules['04'].records.find(row=>row.id===second.id).status,'Offer sent');
  assert.equal((await get('students')).students.length,adminRows.students.length+1);

  async function provision(username,permissions){
    await post('roles',{name:username,permissions});
    await call('signup',{body:{username,password},status:202});
    const manage=await get('manage');
    const id=manage.users.find(u=>u.username===username).id;
    await post('assign',{id,roleIds:[manage.roles.find(r=>r.name===username).id]});
    await post('status',{id,status:'active'});
    return {id,cookie:await login(username)};
  }
  const family=await provision('qa-parent',['office.05.read','ledger.read','office.12.read']);
  const teacher=await provision('qa-teacher',['attendance.write']);
  const accounts=await provision('qa-accounts',['ledger.write']);
  await get('student/'+student.id,family.cookie,404);
  await post('record-scope',{id:family.id,studentIds:[student.id],sectionIds:[]});
  await post('record-scope',{id:teacher.id,studentIds:[],sectionIds:[section.id]});
  await post('record-scope',{id:accounts.id,studentIds:[student.id],sectionIds:[]});
  assert.deepEqual((await get('office',family.cookie)).snapshot.modules['05'].records.map(s=>s.id),[student.id]);
  assert.deepEqual((await get('students',family.cookie)).students.map(s=>s.id),[student.id]);
  await get('student/AST-24041',family.cookie,404);
  await get('office/05/history/AST-24041',family.cookie,404);
  assert.deepEqual((await get('school-attendance',teacher.cookie)).sections.map(s=>s.id),[section.id]);
  const date=schoolYear().slice(0,4)+'-06-01',path='school-attendance?section='+section.id+'&date='+date;
  await get('school-attendance?section='+other.id+'&date='+date,teacher.cookie,403);
  await post('school-attendance',{sectionId:other.id,date},403,teacher.cookie);
  const original={sectionId:section.id,date,revision:0,records:[{studentId:student.id,status:'Present'}]};
  await post('school-attendance',original,200,teacher.cookie);
  const correction={...original,revision:1,records:[{studentId:student.id,status:'Late'}]};
  await post('school-attendance',{...correction,revision:0,reason:'Old register'},409,teacher.cookie);
  await post('school-attendance',correction,400,teacher.cookie);
  await post('school-attendance',{...correction,reason:'Checked arrival log'},200,teacher.cookie);
  const loaded=await get(path,teacher.cookie);
  assert.equal(loaded.revision,2);
  assert.deepEqual(loaded.corrections[0].changes,[{studentId:student.id,from:'Present',to:'Late'}]);
  const dueOn=schoolYear().slice(0,4)+'-06-20';
  const bill=await post('invoice',{studentId:student.id,title:'Term fee',dueOn},201,accounts.cookie);
  await post('invoice',{studentId:'AST-24041',title:'Out of scope',dueOn},404,accounts.cookie);
  await post('invoice',{studentId:student.id,title:'Read only account',dueOn},403,family.cookie);
  assert.equal((await get('student/'+student.id,accounts.cookie)).invoices[0].id,bill.id);

  const comparison=await get('student-mapping');
  assert.equal(comparison.conflicts.length,1);
  assert.deepEqual(comparison.mappings,[]);
  await get('student-mapping',family.cookie,403);
  await post('student-mapping',{action:'confirm',studentId:student.id,postgresId:'missing',reason:'Verified source record'},400);
  const mapped=await post('student-mapping',{action:'confirm',studentId:student.id,postgresId:'AST-24041',reason:'Verified synthetic admission materials'});
  assert.equal(mapped.mappings[0].student_id,student.id);
  await post('student-mapping',{action:'confirm',studentId:'AST-24041',postgresId:'AST-24041',reason:'Duplicate match attempt'},409);
  schoolRows[0].name='Edited synthetic person';
  assert.equal((await get('student-mapping')).mappings[0].needsReview,true);
  assert.deepEqual((await post('student-mapping',{action:'unlink',studentId:student.id,reason:'Identity review reopened'})).mappings,[]);

  const register=await get('office');
  const renewal=register.documents['15'][0],copy=register.snapshot.modules['15'].records.find(r=>r.id===renewal.recordId);
  const library=body=>post('office/15',{...body,requestId:randomUUID()});
  await library({...copy,action:'save',title:copy.title+' (verified)'});
  const reopened=await library({action:'document',id:renewal.id,revision:renewal.revision,reopen:true,reason:'Source copy record corrected'});
  const after=(await get('office')).documents['15'];
  assert.equal(after.find(d=>d.id===renewal.id).reopenedAs,reopened.id);
  assert.equal(after.find(d=>d.id===renewal.id).status,'Cancelled');
  const next=after.find(d=>d.id===reopened.id);
  assert.equal(next.reopenedFrom,renewal.id);
  assert.equal(next.sourceRevision,(copy.revision??1)+1);
});
