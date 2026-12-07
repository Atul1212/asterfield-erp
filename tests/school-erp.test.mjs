import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../server.mjs';
import {schoolYear} from '../school-records.mjs';

test('school enquiry becomes a placed student and section work appears in the profile',async t=>{
  const password='Synthetic school password 67';
  const app=createApp(':memory:',{accessFile:':memory:',bootstrapPassword:password});
  app.listen(0,'127.0.0.1');await once(app,'listening');
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const root='http://127.0.0.1:'+app.address().port;
  let cookie='';
  async function call(path,method='GET',body){
    const res=await fetch(root+path,{method,headers:{Cookie:cookie,'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
    if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
    return {status:res.status,data:await res.json()};
  }
  const a='/api/access/';
  assert.equal((await call(a+'students')).status,403);
  const challenge=(await call(a+'login','POST',{username:'AD10001',password})).data.challenge;
  assert.equal((await call(a+'verify','POST',{challenge,code:'112233'})).status,200);
  const directory=(await call(a+'students')).data;
  assert.equal(new Set(directory.sections.map(s=>s.grade)).size,16);
  const section=directory.sections.find(s=>s.grade==='12'&&s.section==='B');
  const enquiry=await call('/api/enquiries','POST',{name:'Demo Pupil',email:'pupil@example.test',programId:'school-12',message:'Admission',consent:true,requestId:crypto.randomUUID()});
  assert.equal(enquiry.status,201,JSON.stringify(enquiry.data));
  const ref=enquiry.data.id;
  const applicant={name:'Demo Pupil',email:'pupil@example.test',mobile:'+919000000001',status:'Enrolled',
    campus:section.campus,schoolSection:section.id,rollNumber:'7',guardianName:'Demo Guardian',admissionReference:ref};
  assert.equal((await call(a+'student','POST',applicant)).status,400);
  for(const [status,expected] of [['Reviewing','New'],['Contacted','Reviewing']])
    assert.equal((await call('/api/enquiries/'+ref,'PATCH',{status,expected})).status,200);
  const pupil=await call(a+'student','POST',applicant);
  assert.equal(pupil.status,201,JSON.stringify(pupil.data));
  assert.equal((await call(a+'student','POST',{...applicant,rollNumber:'8'})).status,409);
  assert.equal((await call(a+'student','POST',{...applicant,admissionReference:undefined})).status,409);

  const date=schoolYear().slice(0,4)+'-04-15';
  const roster=await call(a+'school-attendance?section='+section.id+'&date='+date);
  assert.deepEqual(roster.data.records.map(r=>r.id),[pupil.data.id]);
  assert.equal((await call(a+'school-attendance','POST',{sectionId:section.id,date,revision:roster.data.revision,records:[{studentId:pupil.data.id,status:'Late'}]})).status,200);

  const academics=body=>call(a+'school-academics','POST',{...body,sectionId:section.id});
  assert.equal((await academics({action:'subject',code:'MAT',title:'Mathematics'})).status,200);
  const getClass=async()=>(await call(a+'school-academics?section='+section.id)).data;
  const subjectId=(await getClass()).subjects[0].id;
  const period={action:'period',subjectId,day:1,starts:'09:00',ends:'09:45',teacher:'Demo Teacher',room:'12B'};
  assert.equal((await academics(period)).status,200);
  assert.equal((await academics(period)).status,409);
  assert.equal((await academics({action:'assessment',subjectId,term:'Term 1',title:'Unit test',maximum:20})).status,200);
  const assessmentId=(await getClass()).assessments[0].id;
  const marks={action:'marks',assessmentId,studentId:pupil.data.id,score:18};
  assert.equal((await academics({...marks,score:21})).status,400);
  assert.equal((await academics(marks)).status,200);
  const profile=(await call(a+'student/'+pupil.data.id)).data;
  assert.equal(profile.enrolments[0].grade,'12');
  assert.equal(profile.enrolments[0].section,'B');
  assert.equal(profile.enrolments[0].roll,7);
  assert.equal(profile.admissionReference,ref);
  assert.equal(profile.attendance[0].mark,'Late');
  assert.equal(profile.academics.marks[0].score,18);
  assert.equal(profile.academics.periods[0].subject,'Mathematics');
});
