import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
import pg from 'pg';
import {createLocalAccess} from '../local-access.mjs';
import {createDatabase} from '../db.mjs';
import {migrate} from '../src/db/migrate.mjs';
import {legacyInventory,stageLegacy} from '../src/db/stage-legacy.mjs';
import {importSchool} from '../src/db/import-school.mjs';
import {identityStore} from '../production/identity.mjs';
import {schoolStore} from '../production/school-store.mjs';
import {productionServer} from '../production/http.mjs';
import {verifySchoolRuntime} from '../production/school-readiness.mjs';

test('PostgreSQL school migration and hosted API enforce teacher and parent scope',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'school-pg-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const access=join(directory,'access.sqlite'),college=join(directory,'school.sqlite');
  createLocalAccess(access,'Synthetic school password 98').close();
  createDatabase(college).close();
  const url=process.env.ASTERFIELD_CUTOVER_TEST_URL;
  if(url&&!['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname))throw Error('Use an isolated local PostgreSQL test database.');
  const db=url?new pg.Client({connectionString:url}):new PGlite();
  if(url)await db.connect();
  t.after(()=>url?db.end():db.close());
  const adapter={query:(sql,params)=>url||params||/^SELECT\s+(?!pg_advisory)/.test(sql)?db.query(sql,params):db.exec(sql)};
  await migrate(adapter);
  const one=async(sql,args)=>(await db.query(sql,args)).rows[0];
  const {id:institution}=await one("INSERT INTO erp_identity.institution(name) VALUES('School test') RETURNING id");
  const {id:campus}=await one("INSERT INTO erp_identity.campus(institution_id,name) VALUES($1,'Main') RETURNING id",[institution]);
  const {id:otherCampus}=await one("INSERT INTO erp_identity.campus(institution_id,name) VALUES($1,'Other') RETURNING id",[institution]);
  const issuer='https://fixture.invalid';
  const principals={};
  for(const role of ['registrar','faculty','parent','accounts','student','admissions','librarian','transport','payroll']){
    const subject=crypto.randomUUID();
    const {id}=await one('INSERT INTO erp_identity.account(issuer,subject) VALUES($1,$2) RETURNING id',[issuer,subject]);
    await db.query('INSERT INTO erp_identity.membership(account_id,institution_id,campus_id,role) VALUES($1,$2,$3,$4)',[id,institution,campus,role]);
    principals[role]={id,subject};
  }
  const staged=await stageLegacy(adapter,campus,legacyInventory(access,college));
  assert.equal((await importSchool(adapter,staged.batchId,principals.registrar.id)).imported,false);
  assert.equal((await one('SELECT count(*)::int AS count FROM erp_school.workspace WHERE campus_id=$1',[campus])).count,0);
  await assert.rejects(importSchool(adapter,staged.batchId,principals.faculty.id,{apply:true}),/active registrar/);
  const imported=await importSchool(adapter,staged.batchId,principals.registrar.id,{apply:true});
  assert.equal(imported.counts.student_record,17);
  assert.equal(imported.finance.remaining,'3100000');
  assert.equal((await importSchool(adapter,staged.batchId,principals.registrar.id,{apply:true})).alreadyApplied,true);
  const runtime='school_runtime_'+crypto.randomUUID().replaceAll('-','').slice(0,12);
  await adapter.query('CREATE ROLE '+runtime);
  const grants=await readFile(new URL('../production/school-grants.sql',import.meta.url),'utf8');
  await adapter.query(grants.replaceAll(':"runtime_role"',runtime));
  await adapter.query('GRANT USAGE ON SCHEMA erp_identity TO '+runtime+'; GRANT SELECT ON ALL TABLES IN SCHEMA erp_identity TO '+runtime+
    '; GRANT INSERT,DELETE ON erp_identity.session TO '+runtime+'; GRANT INSERT ON erp_identity.audit TO '+runtime);
  await adapter.query('SET ROLE '+runtime);
  await verifySchoolRuntime(adapter);
  await adapter.query('RESET ROLE');
  await adapter.query('REVOKE INSERT ON erp_school.attendance_correction FROM '+runtime);
  await adapter.query('SET ROLE '+runtime);
  await assert.rejects(verifySchoolRuntime(adapter),/attendance_review/);
  await adapter.query('RESET ROLE');
  await adapter.query('GRANT INSERT ON erp_school.attendance_correction TO '+runtime);
  await adapter.query('SET ROLE '+runtime);
  const store=identityStore(adapter);
  for(const p of Object.values(principals))p.session=await store.openSession(issuer,p.subject);
  const origin=new URL('https://127.0.0.1');
  const school=schoolStore({...adapter,connect:async()=>({...adapter,release(){}})});
  const app=productionServer({origin,school,store,publicSchoolCampus:campus});
  app.listen(0,'127.0.0.1');await once(app,'listening');
  origin.port=String(app.address().port);
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const call=(path,role,body,target=campus,sendOrigin=origin.origin)=>new Promise((resolve,reject)=>{
    const options={hostname:'127.0.0.1',port:app.address().port,method:body?'POST':'GET',
      path:'/api/school/'+path+(path.includes('?')?'&':'?')+'institution='+institution+'&campus='+target,
      headers:{Host:origin.host,Origin:sendOrigin,'Content-Type':'application/json',
        Cookie:role?'__Host-erp-session='+principals[role].session:''}};
    request(options,res=>{
      let text='';res.setEncoding('utf8');res.on('data',part=>{text+=part});
      res.on('end',()=>resolve({status:res.statusCode,
        data:res.headers['content-type']==='application/pdf'?text:JSON.parse(text),headers:res.headers}));
    }).on('error',reject).end(body?JSON.stringify(body):undefined);
  });
  const post=(role,data)=>call('commands',role,{requestId:crypto.randomUUID(),...data});
  assert.equal((await call('workspace')).status,403);
  assert.equal((await call('workspace','parent',undefined,otherCampus)).status,403);
  const all=(await call('workspace','registrar')).data;
  const a=all.sections.find(r=>r.grade==='8'&&r.code==='A'),b=all.sections.find(r=>r.grade==='8'&&r.code==='B');
  assert.equal((await call('workspace','faculty')).data.sections.length,0);
  assert.equal((await call('workspace','parent')).data.students.length,0);
  assert.equal((await call('workspace','student')).data.students.length,0);
  assert.equal((await post('faculty',{action:'teacher',sectionId:a.id,accountId:principals.faculty.id,grant:true})).status,403);
  assert.equal((await post('registrar',{action:'teacher',sectionId:a.id,accountId:principals.faculty.id,grant:true})).status,200);
  assert.equal((await post('registrar',{action:'parent',studentId:'AST-24041',accountId:principals.parent.id,grant:true})).status,200);
  const studentGrant={action:'student-access',studentId:'AST-24041',accountId:principals.student.id,grant:true};
  assert.equal((await post('registrar',studentGrant)).status,200);
  assert.equal((await post('registrar',{...studentGrant,studentId:'AST-24052'})).status,409);
  assert.equal((await post('accounts',studentGrant)).status,403);
  assert.deepEqual((await call('workspace','student')).data.students.map(r=>r.id),['AST-24041']);
  assert.equal((await call('students/AST-24052','student')).status,404);
  const options=(await call('students/AST-24041','registrar')).data.access;
  assert.equal(options.students.find(a=>a.id===principals.student.id).assigned,true);
  assert.deepEqual((await call('workspace','faculty')).data.sections.map(r=>r.id),[a.id]);
  assert.deepEqual((await call('workspace','parent')).data.students.map(r=>r.id),['AST-24041']);
  assert.equal((await call('classes/'+b.id,'faculty')).status,404);
  assert.equal((await call('classes/'+a.id,'parent')).status,403);
  assert.equal((await call('students/AST-24052','parent')).status,404);
  assert.equal((await call('students/AST-24041','faculty')).status,403);
  const date=a.year.slice(0,4)+'-06-10';
  const cls=(await call('classes/'+a.id+'?date='+date,'faculty')).data;
  const attendance={action:'attendance',sectionId:a.id,day:date,attendanceRevision:cls.attendanceRevision,
    records:cls.roster.map(r=>({id:r.id,mark:'Present'}))};
  assert.equal((await post('faculty',{...attendance,sectionId:b.id})).status,404);
  assert.equal((await post('faculty',{...attendance,records:[{id:'another-student',mark:'Present'},...attendance.records.slice(1)]})).status,400);
  assert.equal((await post('faculty',attendance)).status,200);
  const savedAttendance=(await call('classes/'+a.id+'?date='+date,'faculty')).data;
  const correction={...attendance,attendanceRevision:savedAttendance.attendanceRevision,
    records:attendance.records.map(r=>({...r,mark:r.id==='AST-24041'?'Late':'Present'}))};
  assert.equal((await post('faculty',attendance)).status,409);
  assert.equal((await post('faculty',correction)).status,400);
  assert.equal((await post('faculty',{...correction,correctionReason:'Arrival recorded in office log'})).status,200);
  assert.equal((await call('module-controls','faculty')).status,403);
  const controls=await call('module-controls','registrar');
  assert.equal(controls.status,200);
  assert.ok(controls.data.departments.some(d=>d.id==='faculty'));
  assert.equal((await post('registrar',{action:'module-toggle',departmentId:'faculty',module:'fees',enabled:true})).status,400);
  const toggle=(departmentId,module,enabled)=>post('registrar',{action:'module-toggle',departmentId,module,enabled});
  assert.equal((await toggle('faculty','attendance',false)).status,200);
  assert.equal((await call('classes/'+a.id+'?date='+date,'faculty')).status,403);
  assert.equal((await post('faculty',attendance)).status,403);
  assert.equal((await call('classes/'+a.id,'faculty')).data.canTakeAttendance,false);
  assert.equal((await toggle('faculty','attendance',true)).status,200);
  assert.equal((await post('faculty',attendance)).status,409);
  const custom=await post('registrar',{action:'department',name:'Middle School',role:'faculty'});
  assert.equal(custom.status,200);
  assert.equal((await toggle(custom.data.id,'assessments',false)).status,200);
  assert.equal((await post('registrar',{action:'department-member',departmentId:custom.data.id,accountId:principals.parent.id})).status,400);
  assert.equal((await post('registrar',{action:'department-member',departmentId:custom.data.id,accountId:principals.faculty.id})).status,200);
  assert.equal((await call('classes/'+a.id,'faculty')).data.canAssess,false);
  assert.equal((await call('classes/'+b.id,'faculty')).status,404);
  assert.equal((await toggle(custom.data.id,'assessments',true)).status,200);
  assert.equal((await toggle('faculty','assessments',false)).status,200);
  assert.equal((await call('classes/'+a.id,'faculty')).data.canAssess,false);
  assert.equal((await toggle('faculty','assessments',true)).status,200);
  const subject=(await post('registrar',{action:'subject',sectionId:a.id,code:'MATH',title:'Mathematics'})).data.id;
  const joining={action:'faculty-profile',employeeCode:'EMP-001',name:'Test Teacher',workEmail:'teacher@example.test',
    mobile:'+919000001234',designation:'Class teacher',department:'Teaching',joinedOn:date,
    employmentType:'Permanent',status:'Active',accountId:principals.faculty.id,
    details:{highestQualification:'B.Ed.',emergencyMobile:'+919000001235',backgroundCheck:'Verified',joiningNotes:'Internal only'}};
  assert.equal((await post('faculty',joining)).status,403);
  assert.equal((await post('registrar',{...joining,details:{pinCode:'X'}})).status,400);
  const employee=await post('registrar',joining);
  assert.equal(employee.status,200,JSON.stringify(employee.data));
  const room=await post('registrar',{action:'room',code:'ROOM-8A',name:'Room 8A'});
  assert.equal(room.status,200);
  const period={action:'period',sectionId:a.id,subjectId:subject,day:1,starts:'09:00',ends:'09:45',
    facultyId:employee.data.id,roomId:room.data.id};
  assert.equal((await post('registrar',{...period,roomId:'invalid-room'})).status,400);
  const scheduled=await post('registrar',period);
  assert.equal(scheduled.status,200,JSON.stringify(scheduled.data));
  assert.equal((await post('registrar',period)).status,409);
  const editedPeriod={...period,id:scheduled.data.id,revision:1,ends:'09:50'};
  assert.equal((await post('registrar',editedPeriod)).status,200);
  assert.equal((await post('registrar',editedPeriod)).status,409);
  const linked=(await call('classes/'+a.id,'registrar')).data.periods.find(p=>p.id===scheduled.data.id);
  assert.equal(linked.faculty_id,employee.data.id);
  assert.equal(linked.room_id,room.data.id);
  const assessment=(await post('faculty',{action:'assessment',sectionId:a.id,subjectId:subject,term:'Term 1',title:'Quiz',heldOn:date,maximum:20})).data.id;
  const score={action:'marks',sectionId:a.id,assessmentId:assessment,studentId:'AST-24041',score:18};
  assert.equal((await post('faculty',score)).status,200);
  assert.ok(!(await call('students/AST-24041','parent')).data.marks.some(m=>m.title==='Quiz'));
  const publish={action:'publish-assessment',sectionId:a.id,assessmentId:assessment,reason:'Checked scores against mark sheet'};
  assert.equal((await post('faculty',publish)).status,403);
  assert.equal((await post('registrar',publish)).status,200);
  assert.equal((await post('faculty',{...score,score:17})).status,409);
  assert.equal((await post('registrar',{...publish,action:'reopen-assessment'})).status,200);
  assert.ok(!(await call('students/AST-24041','student')).data.marks.some(m=>m.title==='Quiz'));
  assert.equal((await post('registrar',publish)).status,200);
  const child=await call('students/AST-24041','parent');
  assert.equal(child.status,200);
  assert.equal(child.data.attendance[0].mark,'Late');
  assert.equal(child.data.marks[0].score,18);
  assert.equal(child.data.marks[0].year,a.year);
  assert.equal(child.data.periods[0].subject,'Mathematics');
  assert.equal(child.data.student.guardian_mobile,null);
  assert.ok(child.data.invoices.length);
  assert.equal((await toggle('parent','fees',false)).status,200);
  assert.deepEqual((await call('students/AST-24041','parent')).data.invoices,[]);
  assert.equal((await toggle('parent','fees',true)).status,200);
  assert.ok((await call('students/AST-24041','parent')).data.invoices.length);
  const accountsProfile=(await call('students/AST-24041','accounts')).data;
  assert.equal(accountsProfile.canViewAcademics,false);
  assert.deepEqual(accountsProfile.marks,[]);
  assert.deepEqual(accountsProfile.attendance,[]);
  assert.ok(accountsProfile.invoices.length);
  assert.equal((await post('parent',{action:'attendance',...attendance})).status,403);
  assert.equal((await call('commands','registrar',{action:'section'},campus,'https://other.test')).status,403);

  const application={name:'School Applicant',email:'example@fixture.test',grade:'PG',consent:true,requestId:crypto.randomUUID()};
  const enquire=await call('admissions',undefined,application);
  assert.equal(enquire.status,201);
  assert.deepEqual((await call('admissions',undefined,application)).data,enquire.data);
  const next=(await post('admissions',{action:'review',id:enquire.data.id,status:'Reviewing',note:'Initial enquiry checked'}));
  assert.equal(next.status,200);
  assert.equal((await call('workspace','admissions')).data.enquiries.find(e=>e.id===enquire.data.id).reviews[0].note,'Initial enquiry checked');
  assert.equal((await call('students/AST-24041','admissions')).status,403);
  assert.equal((await call('module-controls','admissions')).status,403);
  assert.equal((await post('registrar',{action:'review',id:enquire.data.id,status:'Contacted'})).status,200);
  assert.equal((await post('admissions',{action:'review',id:enquire.data.id,status:'Closed'})).status,400);
  const pgSection=all.sections.find(r=>r.grade==='PG'&&r.code==='A');
  const enrol=await post('registrar',{action:'student',enquiryId:enquire.data.id,sectionId:pgSection.id,roll:1,
    name:'School Applicant',email:'example@fixture.test',mobile:'+919000001234',guardianName:'Demo Guardian',guardianMobile:'+919000001234',admissionDate:date,
    details:{dateOfBirth:'2021-01-20',guardianRelationship:'Parent',homeAddress:'Synthetic address',pinCode:'411001',birthProof:'Verified'}});
  assert.equal(enrol.status,200,JSON.stringify(enrol.data));
  const admission=(await call('students/'+enrol.data.id,'registrar')).data.student;
  assert.equal(admission.admission_details.birthProof,'Verified');
  assert.equal(admission.admission_details.pinCode,'411001');
  const applicant=(await call('workspace','registrar')).data.enquiries.find(q=>q.id===enquire.data.id);
  assert.equal(applicant.status,'Admitted');
  assert.equal(applicant.student_id,enrol.data.id);
  assert.equal((await post('registrar',{action:'review',id:enquire.data.id,status:'Closed',note:'Duplicate inquiry'})).status,409);
  const earlier=a.year.slice(0,4)+'-04-15';
  assert.ok(!(await call('classes/'+pgSection.id+'?date='+earlier,'registrar')).data.roster.some(r=>r.id===enrol.data.id));
  const futureStart=Number(a.year.slice(0,4))+1;
  const futureYear=futureStart+'-'+String(futureStart+1).slice(-2);
  const future=await post('registrar',{action:'section',year:futureYear,grade:'9',code:'A'});
  assert.equal(future.status,200);
  const schoolRecord=(await call('students/AST-24041','registrar')).data.student;
  assert.equal((await post('registrar',{action:'promotion',studentId:schoolRecord.id,revision:schoolRecord.revision,
    sectionId:future.data.id,roll:1,effectiveOn:futureStart+'-04-01',reason:'Approved annual promotion'})).status,200);
  const promoted=(await call('students/AST-24041','parent')).data;
  const syntheticPdf='%PDF-1.4\n%%EOF\n';
  const uploaded=await call('documents','registrar',{action:'document-student',studentId:enrol.data.id,label:'Synthetic admission evidence',
    content:Buffer.from(syntheticPdf).toString('base64'),requestId:crypto.randomUUID()});
  assert.equal(uploaded.status,201,JSON.stringify(uploaded.data));
  const download=await call('documents/'+uploaded.data.id,'registrar');
  assert.equal(download.data,syntheticPdf);
  assert.match(download.headers['content-disposition'],/^attachment/);
  assert.equal((await call('documents/'+uploaded.data.id,'parent')).status,403);
  assert.equal((await call('documents/'+uploaded.data.id,'registrar',undefined,otherCampus)).status,403);

  const copy=await post('librarian',{action:'library-open',studentId:enrol.data.id,reference:'COPY-09',label:'Reading primer',
    startedOn:date,dueOn:a.year.slice(0,4)+'-06-30'});
  assert.equal(copy.status,200,JSON.stringify(copy.data));
  assert.equal((await post('registrar',{action:'library-open',studentId:enrol.data.id,reference:'copy-09',label:'Duplicate',
    startedOn:date,dueOn:date})).status,409);
  const transport={action:'transport-open',studentId:enrol.data.id,reference:'RT-2',label:'North stop',startedOn:date};
  assert.equal((await post('librarian',transport)).status,403);
  const route=await post('transport',transport);
  assert.equal(route.status,200);
  assert.equal((await call('students/'+enrol.data.id,'registrar')).data.services.length,2);
  const libraryView=(await call('students/'+enrol.data.id,'librarian')).data;
  assert.deepEqual(libraryView.services.map(s=>s.service),['library']);
  assert.equal(libraryView.student.guardian_mobile,null);
  assert.deepEqual(libraryView.invoices,[]);
  assert.deepEqual(libraryView.documents,[]);
  assert.deepEqual((await call('students/'+enrol.data.id,'transport')).data.services.map(s=>s.service),['transport']);
  assert.equal((await toggle('librarian','library',false)).status,200);
  assert.equal((await call('students/'+enrol.data.id,'librarian')).status,403);
  assert.equal((await toggle('librarian','library',true)).status,200);
  assert.equal((await call('reports','registrar')).data.services.find(s=>s.service==='library').active,1);
  assert.equal((await call('reports','parent')).status,403);
  assert.equal((await post('registrar',{action:'library-close',studentId:enrol.data.id,id:copy.data.id,closedOn:date})).status,200);

  const pgB=all.sections.find(s=>s.grade==='PG'&&s.code==='B'&&s.year===pgSection.year)??
    (await post('registrar',{action:'section',grade:'PG',code:'B',year:pgSection.year})).data;
  const admittedProfile=(await call('students/'+enrol.data.id,'registrar')).data.student;
  const transferDay=a.year.slice(0,4)+'-06-20';
  const transfer={action:'transfer',studentId:enrol.data.id,sectionId:pgB.id,roll:1,effectiveOn:transferDay,
    revision:admittedProfile.revision,reason:'Approved section change'};
  assert.equal((await post('faculty',transfer)).status,403);
  assert.equal((await post('registrar',transfer)).status,200);
  assert.ok((await call('classes/'+pgSection.id+'?date='+date,'registrar')).data.roster.some(r=>r.id===enrol.data.id));
  assert.ok(!(await call('classes/'+pgSection.id+'?date='+transferDay,'registrar')).data.roster.some(r=>r.id===enrol.data.id));
  assert.ok((await call('classes/'+pgB.id+'?date='+transferDay,'registrar')).data.roster.some(r=>r.id===enrol.data.id));
  assert.equal((await call('students/'+enrol.data.id,'registrar')).data.enrolments[1].ends_before,transferDay);

  const invoice=await post('accounts',{action:'invoice',studentId:enrol.data.id,title:'Fixture term fee',dueOn:date});
  const invoiceId=invoice.data.id;
  assert.equal((await post('accounts',{action:'charge',invoiceId,category:'Tuition',label:'Term fee',amountPaise:20000})).status,200);
  const upi=await post('accounts',{action:'payment',invoiceId,method:'UPI',reference:'UPI-TEST-200',amountPaise:20000,paidOn:date});
  assert.equal(upi.status,200);
  const reconcile={action:'reconcile',invoiceId,paymentId:upi.data.id,reference:'BANK-TEST-200',paymentReference:'UPI-TEST-200',processedOn:date};
  assert.equal((await post('accounts',{...reconcile,amountPaise:19999})).status,409);
  assert.equal((await post('accounts',{...reconcile,amountPaise:20000})).status,200);
  const refund={action:'refund',invoiceId,paymentId:upi.data.id,reference:'REFUND-TEST-25',amountPaise:2500,processedOn:date,reason:'Returned to payer'};
  assert.equal((await post('accounts',refund)).status,200);
  assert.equal((await post('accounts',{...refund,reference:'REFUND-INVALID',amountPaise:19000})).status,409);
  assert.equal((await post('accounts',{action:'payment',invoiceId,method:'Cash',reference:'CASH-TEST-25',amountPaise:2500,paidOn:date})).status,200);
  const refundLedger=(await call('students/'+enrol.data.id,'accounts')).data.invoices.find(i=>i.id===invoiceId);
  assert.equal(refundLedger.payments.find(p=>p.id===upi.data.id).refunds[0].amount_paise,'2500');
  assert.equal(promoted.enrolments[0].grade,'9');
  assert.equal(promoted.currentPlacement.grade,'8');
  assert.equal(promoted.periods[0].subject,'Mathematics');
  assert.equal((await call('students/'+enrol.data.id,'accounts')).data.student.admission_details,null);
  assert.equal((await call('students/AST-24041','parent')).data.student.admission_details,null);
  const other=await post('registrar',{...joining,name:'Other Staff',employeeCode:'EMP-002',accountId:''});
  assert.equal(other.status,200);
  const mine=await call('faculty/'+employee.data.id,'faculty');
  assert.equal(mine.data.profile.details.highestQualification,'B.Ed.');
  assert.equal(mine.data.profile.details.joiningNotes,undefined);
  assert.equal(mine.data.classes[0].id,a.id);
  assert.equal((await call('faculty/'+other.data.id,'faculty')).status,404);
  assert.equal((await call('faculty','parent')).status,403);
  const revised={...joining,id:employee.data.id,revision:mine.data.profile.revision,details:{experienceYears:'8'}};
  assert.equal((await post('registrar',revised)).status,200);
  assert.equal((await post('registrar',revised)).status,409);
  const staffDetails=(await call('faculty/'+employee.data.id,'registrar')).data.profile.details;
  assert.equal(staffDetails.highestQualification,'B.Ed.');
  assert.equal(staffDetails.experienceYears,'8');
  const bill=await post('accounts',{action:'invoice',studentId:enrol.data.id,title:'Term 1 fees',dueOn:date});
  assert.equal(bill.status,200);
  assert.equal((await post('accounts',{action:'charge',invoiceId:bill.data.id,category:'Tuition',label:'Term tuition',amountPaise:100000})).status,200);
  const payment={action:'payment',invoiceId:bill.data.id,method:'Cash',reference:crypto.randomUUID(),paidOn:date,amountPaise:50000,requestId:crypto.randomUUID()};
  const paid=await post('accounts',payment);
  assert.equal(paid.status,200);
  assert.deepEqual((await post('accounts',payment)).data,paid.data);
  assert.equal((await post('accounts',{...payment,requestId:crypto.randomUUID(),reference:crypto.randomUUID(),amountPaise:50001})).status,409);

  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date());
  const month=today.slice(0,7),payroll='payroll?month='+month;
  const draft={action:'payroll-draft',facultyId:employee.data.id,month,basicPaise:4000000,allowancePaise:500000,
    deductionPaise:125000,memo:'Approved components from the synthetic salary worksheet'};
  assert.equal((await post('accounts',draft)).status,403);
  assert.equal((await post('payroll',{...draft,deductionPaise:10000000})).status,400);
  const payslip=await post('payroll',draft);
  assert.equal(payslip.status,200,JSON.stringify(payslip.data));
  assert.equal((await post('payroll',draft)).status,409);
  assert.equal((await call(payroll,'accounts')).data.records.length,0);
  assert.equal((await call(payroll,'faculty')).data.records.length,0);
  assert.equal((await call(payroll,'parent')).status,403);
  const payrollApproval={action:'payroll-approve',id:payslip.data.id,revision:1};
  assert.equal((await post('payroll',payrollApproval)).status,403);
  assert.equal((await post('registrar',payrollApproval)).status,200);
  assert.equal((await post('payroll',{...draft,id:payslip.data.id,revision:1})).status,409);
  const payrollPayment={action:'payroll-paid',id:payslip.data.id,revision:2,paidOn:today,paymentRef:'PAYROLL-TEST-101'};
  assert.equal((await post('registrar',payrollPayment)).status,403);
  assert.equal((await post('accounts',payrollPayment)).status,200);
  assert.equal((await post('accounts',payrollPayment)).status,409);
  const selfPay=(await call(payroll,'faculty')).data.records[0];
  assert.equal(selfPay.net_paise,'4375000');
  assert.equal(selfPay.payment_ref,null);

  const exitDate=a.year.slice(0,4)+'-06-25';
  const beforeExit=(await call('students/'+enrol.data.id,'registrar')).data.student;
  const exit={action:'student-exit',studentId:enrol.data.id,revision:beforeExit.revision,effectiveOn:exitDate,reason:'Guardian request'};
  assert.equal((await post('registrar',{...exit,outcome:'Graduated'})).status,400);
  assert.equal((await post('admissions',{...exit,outcome:'Withdrawn'})).status,403);
  const withdrew=await post('registrar',{...exit,outcome:'Withdrawn'});
  assert.equal(withdrew.status,200,JSON.stringify(withdrew.data));
  const exited=(await call('students/'+enrol.data.id,'registrar')).data;
  assert.equal(exited.student.status,'Withdrawn');
  assert.equal(exited.currentPlacement,null);
  assert.equal(exited.services.find(s=>s.service==='transport').closed_on,exitDate);
  assert.ok(exited.invoices.length);
  assert.ok((await call('classes/'+pgB.id+'?date='+transferDay,'registrar')).data.roster.some(r=>r.id===enrol.data.id));
  assert.ok(!(await call('classes/'+pgB.id+'?date='+exitDate,'registrar')).data.roster.some(r=>r.id===enrol.data.id));
  const finalSection=all.sections.find(s=>s.year===a.year&&s.grade==='12'&&s.code==='A')??
    (await post('registrar',{action:'section',year:a.year,grade:'12',code:'A'})).data;
  const senior=await post('registrar',{action:'student',sectionId:finalSection.id,roll:921,name:'Synthetic Senior',
    email:'senior@fixture.test',mobile:'+919000001245',guardianName:'Demo Guardian',guardianMobile:'+919000001246',admissionDate:date});
  assert.equal(senior.status,200);
  assert.equal((await post('registrar',{...exit,studentId:senior.data.id,revision:1,outcome:'Graduated',reason:'Class 12 completion approved'})).status,200);
  assert.equal((await call('students/'+senior.data.id,'registrar')).data.exit.outcome,'Graduated');
  if(process.env.ASTERFIELD_BROWSER_MODULES){
    const {chromium}=createRequire(import.meta.url)(process.env.ASTERFIELD_BROWSER_MODULES+'/playwright');
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{
      const base='http://'+origin.host;
      const admin=await browser.newContext({viewport:{width:390,height:844}});
      await admin.addCookies([{name:'__Host-erp-session',value:principals.registrar.session,url:origin.href,secure:true,httpOnly:true,sameSite:'Lax'}]);
      const adminPage=await admin.newPage();
      origin.protocol='http:';
      try{
        await adminPage.goto(base+'/portal');
        await adminPage.getByRole('link',{name:'Open School ERP'}).click();
        await adminPage.getByRole('link',{name:'Department module controls',exact:false}).click();
        await adminPage.getByRole('heading',{name:'Department module controls'}).waitFor();
        const teaching=adminPage.locator('details').filter({hasText:'Middle School · Teacher'});
        await teaching.locator('summary').click();
        const assessmentSwitch=teaching.locator('li').filter({hasText:'Assessments and marks'});
        await assessmentSwitch.getByRole('button',{name:'Turn off'}).click();
        await assessmentSwitch.getByRole('button',{name:'Turn on'}).click();
        await assessmentSwitch.getByRole('button',{name:'Turn off'}).waitFor();
      }finally{origin.protocol='https:';await admin.close()}
      for(const [role,heading] of [['faculty','Class sections'],['parent','My children']]){
        const session=await browser.newContext({viewport:{width:390,height:844}});
        await session.addCookies([{name:'__Host-erp-session',value:principals[role].session,url:origin.href,secure:true,httpOnly:true,sameSite:'Lax'}]);
        const page=await session.newPage();
        await page.goto(base+'/portal');
        await page.getByRole('link',{name:'Open School ERP'}).click();
        await page.getByRole('heading',{name:heading,exact:true}).waitFor();
        if(role==='parent'){
          await page.getByRole('link',{name:'Isha Rao',exact:true}).click();
          await page.getByRole('heading',{name:'Isha Rao',exact:true}).waitFor();
          await page.getByText(/Term 1 · Mathematics · Quiz · 18\/20/).waitFor();
        }else{
          await page.getByRole('link',{name:/Class 8 · Section A/}).click();
          await page.getByRole('heading',{name:'Attendance and roster'}).waitFor();
          await page.goto(base+'/school.html?institution='+institution+'&campus='+campus+'#faculty');
          await page.getByRole('link',{name:'Test Teacher',exact:true}).click();
          await page.getByRole('heading',{name:'Joining profile'}).waitFor();
        }
        await session.close();
      }
    }finally{await browser.close()}
  }
  assert.equal((await post('registrar',{action:'parent',studentId:'AST-24041',accountId:principals.parent.id,grant:false})).status,200);
  assert.equal((await call('students/AST-24041','parent')).status,404);
  assert.equal((await post('registrar',{...studentGrant,grant:false})).status,200);
  assert.equal((await call('students/AST-24041','student')).status,404);
  const yearSetup={action:'year-setup',year:futureYear,codes:'A, B'};
  assert.equal((await post('faculty',yearSetup)).status,403);
  assert.equal((await post('registrar',{...yearSetup,codes:'A, a'})).status,400);
  assert.equal((await post('registrar',yearSetup)).status,200);
  assert.equal((await post('registrar',yearSetup)).status,200);
  const configured=(await call('workspace','registrar')).data.sections.filter(s=>s.year===futureYear);
  assert.equal(configured.length,32);
  assert.deepEqual(configured.filter(s=>s.grade==='9'&&s.code==='A').map(s=>s.id),[future.data.id]);
  assert.equal((await post('registrar',{action:'teacher',sectionId:a.id,accountId:principals.faculty.id,grant:false})).status,200);
  assert.equal((await call('classes/'+a.id,'faculty')).status,404);
});
