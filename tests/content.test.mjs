import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server.mjs';

test('website drafts require review and publishing before visitors and admissions see them',async t=>{
  const app=createApp(':memory:',{accessFile:':memory:',bootstrapPassword:'Synthetic admin pass 123'});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const base='http://127.0.0.1:'+app.address().port;
  async function request(path,{method='GET',body,cookie}={}){
    const headers={};
    if(cookie)headers.Cookie=cookie;
    if(body)headers['Content-Type']='application/json';
    const response=await fetch(base+path,{method,headers,body:body?JSON.stringify(body):undefined});
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const post=(path,body,cookie)=>request('/api/access/'+path,{method:'POST',body,cookie});
  async function login(name,password){
    const attempt=await post('login',{username:name,password});
    assert.equal(attempt.status,200);
    const verified=await post('verify',{challenge:attempt.data.challenge,code:'112233'});
    assert.equal(verified.status,200);
    return verified.cookie;
  }
  const admin=await login('AD10001','Synthetic admin pass 123');
  async function account(roleName,permissions){
    await post('roles',{name:roleName,permissions},admin);
    const roles=(await request('/api/access/manage',{cookie:admin})).data.roles;
    const role=roles.find(r=>r.name===roleName);
    const created=await post('users',{series:'staff',roleIds:[role.id]},admin);
    const first=await login(created.data.username,created.data.temporaryPassword);
    assert.equal((await post('password',{current:created.data.temporaryPassword,password:'Synthetic staff pass 456'},first)).status,200);
    return login(created.data.username,'Synthetic staff pass 456');
  }
  const reviewer=await account('Website reviewer',['content.review']);
  const publisher=await account('Website publisher',['content.publish']);
  const data={title:'Digital Media',area:'Design',degree:'Undergraduate',duration:'3 years',icon:'shapes',
    description:'A new programme.',details:'Studios and projects.',entry:'Class XII.'};
  const save=await post('content',{action:'save',id:'digital-media',kind:'program',data},admin);
  assert.equal(save.status,200);
  const draft=(await request('/api/access/content',{cookie:admin})).data.items.find(i=>i.id==='digital-media');
  assert.equal(draft.status,'Draft');
  assert.equal((await request('/api/content')).data.programs.some(p=>p.id==='digital-media'),false);
  assert.equal((await request('/api/enquiries',{method:'POST',body:{name:'Sample Applicant',email:'a@b.in',programId:'digital-media',consent:true}})).status,400);
  assert.equal((await post('content',{action:'approve',id:'digital-media',revision:draft.revision},admin)).status,409);
  await post('content',{action:'submit',id:'digital-media',revision:draft.revision},admin);
  const submitted=(await request('/api/access/content',{cookie:admin})).data.items.find(i=>i.id==='digital-media');
  assert.equal((await post('content',{action:'approve',id:'digital-media',revision:submitted.revision},admin)).status,403);
  assert.equal((await post('content',{action:'approve',id:'digital-media',revision:submitted.revision},reviewer)).status,200);
  const approved=(await request('/api/access/content',{cookie:admin})).data.items.find(i=>i.id==='digital-media');
  assert.equal((await post('content',{action:'publish',id:'digital-media',revision:approved.revision},reviewer)).status,403);
  assert.equal((await post('content',{action:'publish',id:'digital-media',revision:approved.revision},publisher)).status,200);
  assert.equal((await request('/api/content')).data.programs.find(p=>p.id==='digital-media').title,'Digital Media');
  assert.equal((await request('/api/enquiries',{method:'POST',body:{name:'Sample Applicant',email:'a@b.in',programId:'digital-media',consent:true}})).status,201);
  const published=(await request('/api/access/content',{cookie:admin})).data.items.find(i=>i.id==='digital-media');
  assert.equal((await post('content',{action:'save',id:'digital-media',revision:published.revision,data:{...data,title:'Digital Media revised'}},admin)).status,200);
  assert.equal((await request('/api/content')).data.programs.find(p=>p.id==='digital-media').title,'Digital Media');
  const history=(await request('/api/access/content',{cookie:admin})).data.history.filter(h=>h.content_id==='digital-media');
  assert.deepEqual(history.map(h=>h.action),['saved','publish','approve','submit','saved']);
  assert.equal((await post('content',{action:'archive',id:'digital-media',revision:published.revision},publisher)).status,409);
  const saved=(await request('/api/access/content',{cookie:admin})).data.items.find(i=>i.id==='digital-media');
  await post('content',{action:'submit',id:'digital-media',revision:saved.revision},admin);
  const nextSubmitted=(await request('/api/access/content',{cookie:admin})).data.items.find(i=>i.id==='digital-media');
  await post('content',{action:'approve',id:'digital-media',revision:nextSubmitted.revision},reviewer);
  const nextApproved=(await request('/api/access/content',{cookie:admin})).data.items.find(i=>i.id==='digital-media');
  await post('content',{action:'publish',id:'digital-media',revision:nextApproved.revision},publisher);
  const newer=(await request('/api/access/content',{cookie:admin})).data.items.find(i=>i.id==='digital-media');
  assert.equal((await request('/api/content')).data.programs.find(p=>p.id==='digital-media').title,'Digital Media revised');
  assert.equal((await post('content',{action:'archive',id:'digital-media',revision:newer.revision},publisher)).status,200);
  assert.equal((await request('/api/content')).data.programs.some(p=>p.id==='digital-media'),false);
  assert.equal((await request('/api/enquiries',{method:'POST',body:{name:'Sample Applicant',email:'a@b.in',programId:'digital-media',consent:true}})).status,400);
});
