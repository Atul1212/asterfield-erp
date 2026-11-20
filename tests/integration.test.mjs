import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import {createApp} from '../server.mjs';
import {directory} from '../public/data.mjs';

let server,base,folder;
async function start(){
  server=createApp(join(folder,'test.sqlite'));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  base='http://127.0.0.1:'+server.address().port;
}
before(async()=>{folder=mkdtempSync(join(tmpdir(),'asterfield-test-'));await start();});
after(async()=>{await new Promise(resolve=>server.close(resolve));rmSync(folder,{recursive:true,force:true});});
function call(path,method='GET',body,cookie){
  const headers={};
  if(body!==undefined)headers['Content-Type']='application/json';
  if(cookie)headers.Cookie=cookie;
  return fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
}
async function session(role){
  const response=await call('/api/session','POST',{role});
  assert.equal(response.status,200);
  return response.headers.get('set-cookie').split(';')[0];
}

test('public enquiry creates a live event, valid transition and persisted history',async()=>{
  const admin=await session('admin');
  const feed=await call('/api/enquiries/stream','GET',undefined,admin);
  assert.equal(feed.status,200);
  const reader=feed.body.getReader();
  try{
    await reader.read();
    const response=await call('/api/enquiries','POST',{name:'Demo Applicant',email:'demo@example.test',programId:'cs',message:'Campus tour?',consent:true});
    assert.equal(response.status,201);
    const {id,status}=await response.json();
    assert.equal(status,'New');
    const read=await reader.read();
    assert.match(Buffer.from(read.value).toString(),/event: admissions/);
    const queue=await (await call('/api/enquiries','GET',undefined,admin)).json();
    assert.equal(queue.records.find(r=>r.id===id).program_id,'cs');
    assert.equal((await call('/api/enquiries/'+id,'PATCH',{status:'Contacted',expected:'New'},admin)).status,409);
    assert.equal((await call('/api/enquiries/'+id,'PATCH',{status:'Reviewing',expected:'New'},admin)).status,200);
    assert.equal((await call('/api/enquiries/'+id,'PATCH',{status:'Closed',expected:'New'},admin)).status,409);
    await reader.cancel();
    await new Promise(resolve=>server.close(resolve));
    await start();
    const fresh=await session('admin');
    const activity=await (await call('/api/enquiries/'+id,'GET',undefined,fresh)).json();
    assert.deepEqual(activity.history.map(e=>e.to_status),['New','Reviewing']);
  }finally{await reader.cancel().catch(()=>{});}
});
test('demo access denies the wrong roles and invalidates the prior session',async()=>{
  const student=await session('student');
  assert.equal((await call('/api/enquiries','GET',undefined,student)).status,403);
  assert.equal((await call('/api/enquiries/stream','GET',undefined,student)).status,403);
  assert.equal((await call('/api/attendance?date=2026-11-20','GET',undefined,student)).status,403);
  const admin=await session('admin');
  await call('/api/session','DELETE',undefined,admin);
  assert.equal((await call('/api/enquiries','GET',undefined,admin)).status,403);
});
test('invalid enquiry fields and attendance date fail before writing',async()=>{
  const body={name:'Demo Applicant',email:'demo@example.test',programId:'cs',consent:false};
  assert.equal((await call('/api/enquiries','POST',body)).status,400);
  assert.equal((await call('/api/enquiries','POST',{...body,consent:true,programId:'invalid'})).status,400);
  const faculty=await session('faculty');
  assert.equal((await call('/api/attendance?date=2026-02-31','GET',undefined,faculty)).status,400);
});
test('faculty roster write persists and rejects a mismatched roster',async()=>{
  const faculty=await session('faculty');
  const records=directory.map((r,i)=>({studentId:r.id,status:i?'Present':'Late'}));
  assert.equal((await call('/api/attendance','PUT',{date:'2026-11-20',records:records.slice(1)},faculty)).status,400);
  assert.equal((await call('/api/attendance','PUT',{date:'2026-11-20',records},faculty)).status,200);
  const stored=await (await call('/api/attendance?date=2026-11-20','GET',undefined,faculty)).json();
  assert.equal(stored.records.find(r=>r.student_id===records[0].studentId).status,'Late');
});
