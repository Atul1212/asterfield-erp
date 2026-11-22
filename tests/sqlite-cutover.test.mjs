import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {once} from 'node:events';
import {PGlite} from '@electric-sql/pglite';
import pg from 'pg';
import {createLocalAccess} from '../local-access.mjs';
import {createDatabase} from '../db.mjs';
import {legacyInventory,stageLegacy} from '../src/db/stage-legacy.mjs';
import {normalizeHosted} from '../src/db/normalize-hosted.mjs';
import {migrate} from '../src/db/migrate.mjs';
import {pgOperations} from '../operations/postgres.mjs';
import {productionServer} from '../production/http.mjs';

test('SQLite cutover, academic register and attendance API preserve roster, revisions and paise',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'erp-sqlite-cutover-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const access=join(dir,'access.sqlite'),college=join(dir,'college.sqlite');
  createLocalAccess(access,'Synthetic-only password 45').close();
  const local=createDatabase(college);
  local.mark('2026-11-21',[{studentId:'AST-24041',status:'Late'}]);
  local.close();
  const source=legacyInventory(access,college);
  const url=process.env.ASTERFIELD_CUTOVER_TEST_URL;
  if(url&&!['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname))throw Error('Use an isolated loopback test database.');
  const db=url?new pg.Client({connectionString:url}):new PGlite();
  if(url)await db.connect();
  t.after(()=>url?db.end():db.close());
  const adapter={query:(sql,args)=>url||args||/^SELECT (?!pg_advisory)/.test(sql)?db.query(sql,args):db.exec(sql)};
  await migrate(adapter);
  await adapter.query(await readFile(new URL('../production/operations.sql',import.meta.url),'utf8'));
  const id=async(sql,params)=>(await db.query(sql,params)).rows[0].id;
  const institution=await id("INSERT INTO erp_identity.institution(name) VALUES ('SQLite cutover') RETURNING id");
  const campus=await id("INSERT INTO erp_identity.campus(institution_id,name) VALUES($1,'Main') RETURNING id",[institution]);
  const actor=await id("INSERT INTO erp_identity.account(issuer,subject) VALUES ('https://fixture.invalid',gen_random_uuid()::text) RETURNING id");
  await db.query("INSERT INTO erp_identity.membership(account_id,institution_id,campus_id,role) VALUES($1,$2,$3,'registrar')",[actor,institution,campus]);
  const dep=await id("INSERT INTO erp_academics.department(campus_id,code,name) VALUES($1,'CS','Computing') RETURNING id",[campus]);
  const programId=await id("INSERT INTO erp_academics.program(campus_id,department_id,code,name,degree_level,duration_semesters,total_credits_required) VALUES($1,$2,'CSE','Computing','UG',6,120) RETURNING id",[campus,dep]);
  const batchId=await id("INSERT INTO erp_academics.batch(campus_id,program_id,code,admission_year,status) VALUES($1,$2,'2025',2025,'Active') RETURNING id",[campus,programId]);
  const termId=await id("INSERT INTO erp_academics.academic_term(campus_id,code,name,start_date,end_date,status) VALUES($1,'T1','Autumn','2026-08-01','2026-12-31','Active') RETURNING id",[campus]);
  const room=await id("INSERT INTO erp_academics.room(campus_id,code,room_type,capacity) VALUES($1,'T1','Classroom',50) RETURNING id",[campus]);
  const schedule=(offering,day,start='09:00',end='10:00')=>id(`INSERT INTO erp_academics.scheduled_class
    (campus_id,offering_id,room_id,faculty_employee_id,class_date,start_time,end_time,status) VALUES($1,$2,$3,$4,$5,$6,$7,'Scheduled') RETURNING id`,[campus,offering,room,actor,day,start,end]);
  const academy={courses:{},registrations:{},classes:{},rollCalls:{},legacyAttendance:{},legacyAttendanceStudents:{}};
  const mapping={applications:{},students:{},invoices:{},academics:academy};
  const rows=module=>source.tables.office_entry.map(x=>x.row).filter(x=>x.module===module&&x.kind==='record').map(x=>JSON.parse(x.payload));
  for(const {id} of [...rows('04'),...source.tables.enquiry.map(x=>x.row)])mapping.applications[id]={
    programId,intakeYear:2025,email:'fixture@example.test',mobile:'+919000000000',category:'GEN'};
  for(const {row} of source.tables.student_record)mapping.students[row.id]={
    programId,batchId,semester:1,admissionDate:'2025-08-01',guardianName:'Fixture guardian',guardianMobile:'+919000000000'};
  for(const {row} of source.tables.fee_invoice)mapping.invoices[row.id]={termId};
  const offerings=new Map();
  for(const course of rows('06')){
    const courseId=await id(`INSERT INTO erp_academics.course(campus_id,department_id,code,title,course_type,credits,status)
      VALUES($1,$2,$3,$4,'Theory',$5,$6) RETURNING id`,[campus,dep,course.id,course.title,course.credits,course.status]);
    academy.courses[course.id]=courseId;
    offerings.set(course.id,await id(`INSERT INTO erp_academics.course_offering(campus_id,term_id,course_id,faculty_employee_id,seat_limit,status)
      VALUES($1,$2,$3,$4,40,'Open') RETURNING id`,[campus,termId,courseId,actor]));
  }
  const offeringFor=record=>offerings.get(record.links.find(key=>offerings.has(key)));
  for(const r of rows('07'))academy.registrations[r.id]={offeringId:offeringFor(r)};
  for(const r of rows('08')){
    const end=r.endTime??String(Number(r.startTime.slice(0,2))+1).padStart(2,'0')+r.startTime.slice(2);
    academy.classes[r.id]=await schedule(offeringFor(r),r.date,r.startTime,end);
  }
  for(const r of rows('09')){
    const classRecord=rows('08').find(c=>c.date===r.date&&offeringFor(c)===offeringFor(r));
    academy.rollCalls[r.id]=classRecord?academy.classes[classRecord.id]:await schedule(offeringFor(r),r.date);
  }
  const explicitClass=await schedule(offerings.get('COURSE-CS201'),'2026-11-21');
  for(const {row} of source.tables.attendance){
    academy.legacyAttendance[row.session_date]={classId:explicitClass};
    academy.legacyAttendanceStudents[row.student_id]=row.student_id;
  }
  const batch=await stageLegacy(adapter,campus,source);
  await assert.rejects(normalizeHosted(adapter,batch.batchId,actor,{...mapping,academics:{}},{source:'sqlite'}),/academic mapping/);
  const converted=await normalizeHosted(adapter,batch.batchId,actor,mapping,{source:'sqlite',apply:true});
  assert.equal(converted.counts.registrations,rows('07').length);
  assert.equal(converted.counts.legacyAttendanceMarks,1);
  assert.equal(Number(converted.totals.remaining),source.summary.finance.remaining);
  const {rows:[lines]}=await db.query('SELECT count(*)::int AS n FROM erp_finance.imported_invoice_line WHERE campus_id=$1',[campus]);
  assert.equal(lines.n,source.tables.fee_charge.length);

  const operations=pgOperations({connect:async()=>({...adapter,release(){}})},{normalized:true});
  const origin=new URL('https://erp.test');
  const app=productionServer({origin,operations,store:{memberships:async()=>[{institution_id:institution,campus_id:campus,account_id:actor}]}});
  app.listen(0,'127.0.0.1');await once(app,'listening');
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const call=(route,method='GET',input)=>new Promise((resolve,reject)=>{
    const options={hostname:'127.0.0.1',port:app.address().port,method,headers:{Host:origin.host,Origin:origin.origin,'Content-Type':'application/json'},
      path:route+(route.includes('?')?'&':'?')+'institution='+institution+'&campus='+campus};
    request(options,res=>{
      let body='';res.setEncoding('utf8');res.on('data',chunk=>{body+=chunk});
      res.on('end',()=>resolve({status:res.statusCode,body}));
    }).on('error',reject).end(input?JSON.stringify(input):undefined);
  });
  const office=await call('/api/office/register');
  assert.equal(office.status,200,office.body);
  const view=JSON.parse(office.body);
  assert.equal(view.normalizedAcademics,true);
  for(const module of ['06','07','08'])assert.equal(view.snapshot.modules[module].records.length,rows(module).length);
  const course=view.snapshot.modules['06'].records[0];
  const edited=await call('/api/office/register/06','POST',{...course,action:'save',title:'Updated course title',requestId:crypto.randomUUID()});
  assert.equal(edited.status,200,edited.body);
  assert.equal((await db.query('SELECT title FROM erp_academics.course WHERE campus_id=$1 AND legacy_id=$2',[campus,course.id])).rows[0].title,'Updated course title');
  const registration=view.snapshot.modules['07'].records.find(r=>r.links.includes('COURSE-UX'));
  const dropped=await call('/api/office/register/07','POST',{...registration,action:'save',status:'Dropped',requestId:crypto.randomUUID()});
  assert.equal(dropped.status,200,dropped.body);
  assert.equal((await db.query('SELECT enrolled_count FROM erp_academics.course_offering WHERE id=$1',[offerings.get('COURSE-UX')])).rows[0].enrolled_count,rows('07').filter(r=>r.links.includes('COURSE-UX')).length-1);
  const classRow=JSON.parse((await call('/api/office/register')).body).snapshot.modules['08'].records[0];
  const completed=await call('/api/office/register/08','POST',{...classRow,action:'save',status:'Completed',requestId:crypto.randomUUID()});
  assert.equal(completed.status,200,completed.body);
  assert.equal((await db.query('SELECT status FROM erp_academics.scheduled_class WHERE campus_id=$1 AND legacy_id=$2',[campus,classRow.id])).rows[0].status,'Completed');
  const legacySession='/api/attendance?session=ATT-'+explicitClass;
  const before=await call(legacySession);
  assert.equal(before.status,200,before.body);
  const attendance=JSON.parse(before.body);
  assert.equal(attendance.records.find(r=>r.student_id==='AST-24041').status,'Late');
  const body={requestId:crypto.randomUUID(),revision:attendance.revision,
    records:attendance.records.map(r=>({studentId:r.student_id,status:r.student_id==='AST-24041'?'Present':'Absent'}))};
  const saved=await call(legacySession,'PUT',body);
  assert.equal(saved.status,200,saved.body);
  assert.deepEqual(JSON.parse((await call(legacySession,'PUT',body)).body),JSON.parse(saved.body));
  assert.equal((await call(legacySession,'PUT',{...body,requestId:crypto.randomUUID()})).status,409);
  const after=JSON.parse((await call(legacySession)).body);
  assert.equal(after.records.find(r=>r.student_id==='AST-24041').status,'Present');
  const row=JSON.parse((await call('/api/office/register')).body).snapshot.modules['09'].records.find(r=>r.id===attendance.id);
  assert.deepEqual(row.presentStudentIds,['AST-24041']);
  const locked=await call('/api/office/register/09','POST',{...row,action:'save',status:'Locked',requestId:crypto.randomUUID()});
  assert.equal(locked.status,200,locked.body);
  assert.equal((await call(legacySession,'PUT',{...body,revision:row.revision+1,requestId:crypto.randomUUID()})).status,409);
});
