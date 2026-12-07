import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {createAiStudioPreview} from '../src/db/ai-studio-preview.mjs';

async function start(t,env){
  const server=await createAiStudioPreview(env);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  return 'http://127.0.0.1:'+server.address().port;
}

test('unconfigured AI Studio preview serves setup instructions and keeps demo API closed',async t=>{
  const base=await start(t,{});
  assert.match(await (await fetch(base)).text(),/ASTERFIELD_PREVIEW_PASSWORD/);
  assert.equal((await fetch(base+'/api/access/me')).status,503);
});

test('AI Studio preview serves the original portal, 200 synthetic profiles and scoped school workflows',async t=>{
  const password='Synthetic isolated preview password 73';
  const origin='https://sample-preview.example.invalid';
  const base=await start(t,{ASTERFIELD_PREVIEW_PASSWORD:password,ASTERFIELD_PREVIEW_ORIGIN:origin});
  async function get(path,cookie){
    const response=await fetch(base+path,{headers:cookie?{Cookie:cookie}:{}});
    assert.equal(response.status,200,path);
    return response.json();
  }
  const post=(path,body,cookie,source=origin)=>fetch(base+path,{method:'POST',
    headers:{'Content-Type':'application/json',...(source?{Origin:source}:{}),...(cookie?{Cookie:cookie}:{})},
    body:JSON.stringify(body)});
  async function login(username){
    const first=await post('/api/access/login',{username,password});
    assert.equal(first.status,200);
    const {challenge}=await first.json();
    const response=await post('/api/access/verify',{challenge,code:'112233'});
    assert.equal(response.status,200);
    const cookie=response.headers.getSetCookie()[0];
    assert.ok(cookie.includes('; Secure;')&&cookie.includes('; SameSite=None; Partitioned;'),'Preview cookie attributes are missing');
    return cookie.split(';')[0];
  }
  const home=await fetch(base);
  assert.equal(home.status,200);
  assert.match(await home.text(),/Asterfield/);
  const portal=await fetch(base+'/portal');
  assert.match(await portal.text(),/access-view/);
  assert.match(portal.headers.get('content-security-policy'),/frame-ancestors 'self' https:\/\/aistudio.google.com/);
  assert.equal((await post('/api/access/login',{username:'AD10001',password},null,'https://wrong.invalid')).status,403);
  assert.equal((await fetch(base+'/api/access/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
  assert.equal((await fetch(base+'/api/access/snapshot')).status,403);

  const admin=await login('AD10001');
  assert.equal((await get('/api/access/snapshot',admin)).modules.length,23);
  const original=(await get('/api/access/students',admin)).students.filter(row=>row.name.startsWith('AI Studio Demo Student'));
  assert.equal(original.length,200);
  assert.ok(original.every(row=>row.enrolment?.section==='AI-DEMO'));
  const profile=await get('/api/access/student/'+original[0].id,admin);
  assert.equal(profile.totals.charged,1400000);
  assert.equal(profile.attendance.length,1);
  const files=await get('/api/access/person-documents?kind=student&owner='+original[0].id,admin);
  assert.equal(files.rows[0].status,'Verified');

  const teacher=await login('TCH10001'),parent=await login('PAR10001');
  const {schoolScope:scope}=(await get('/api/access/me',teacher)).user;
  const params='?'+new URLSearchParams(scope);
  const teacherView=await get('/api/school/workspace'+params,teacher);
  assert.deepEqual(teacherView.sections.map(row=>row.id),['DEMO-8A']);
  const parentView=await get('/api/school/workspace'+params,parent);
  assert.deepEqual(parentView.students.map(row=>row.id),['AST-24041']);
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date());
  const classView=await get('/api/school/classes/DEMO-8A'+params+'&date='+day,teacher);
  assert.equal(classView.roster.length,2);
  const command={action:'attendance',sectionId:'DEMO-8A',day,attendanceRevision:classView.attendanceRevision,
    records:classView.roster.map(row=>({id:row.id,mark:'Present'})),requestId:randomUUID()};
  const update=await post('/api/school/commands'+params,command,teacher);
  assert.equal(update.status,200,await update.text());
  assert.equal((await post('/api/school/commands'+params,{...command,requestId:randomUUID()},parent)).status,403);
});
