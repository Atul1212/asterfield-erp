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
  const adapter={query:(sql,params)=>url||params||/^SELECT (?!pg_advisory)/.test(sql)?db.query(sql,params):db.exec(sql)};
  await migrate(adapter);
  const one=async(sql,args)=>(await db.query(sql,args)).rows[0];
  const {id:institution}=await one("INSERT INTO erp_identity.institution(name) VALUES('School test') RETURNING id");
  const {id:campus}=await one("INSERT INTO erp_identity.campus(institution_id,name) VALUES($1,'Main') RETURNING id",[institution]);
  const {id:otherCampus}=await one("INSERT INTO erp_identity.campus(institution_id,name) VALUES($1,'Other') RETURNING id",[institution]);
  const issuer='https://fixture.invalid';
  const principals={};
  for(const role of ['registrar','faculty','parent','accounts']){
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
      res.on('end',()=>resolve({status:res.statusCode,data:JSON.parse(text)}));
    }).on('error',reject).end(body?JSON.stringify(body):undefined);
  });
  const post=(role,data)=>call('commands',role,{requestId:crypto.randomUUID(),...data});
  assert.equal((await call('workspace')).status,403);
  assert.equal((await call('workspace','parent',undefined,otherCampus)).status,403);
  const all=(await call('workspace','registrar')).data;
  const a=all.sections.find(r=>r.grade==='8'&&r.code==='A'),b=all.sections.find(r=>r.grade==='8'&&r.code==='B');
  assert.equal((await call('workspace','faculty')).data.sections.length,0);
  assert.equal((await call('workspace','parent')).data.students.length,0);
  assert.equal((await post('faculty',{action:'teacher',sectionId:a.id,accountId:principals.faculty.id,grant:true})).status,403);
  assert.equal((await post('registrar',{action:'teacher',sectionId:a.id,accountId:principals.faculty.id,grant:true})).status,200);
  assert.equal((await post('registrar',{action:'parent',studentId:'AST-24041',accountId:principals.parent.id,grant:true})).status,200);
  assert.deepEqual((await call('workspace','faculty')).data.sections.map(r=>r.id),[a.id]);
  assert.deepEqual((await call('workspace','parent')).data.students.map(r=>r.id),['AST-24041']);
  assert.equal((await call('classes/'+b.id,'faculty')).status,404);
  assert.equal((await call('classes/'+a.id,'parent')).status,403);
  assert.equal((await call('students/AST-24052','parent')).status,404);
  assert.equal((await call('students/AST-24041','faculty')).status,403);
  const date=a.year.slice(0,4)+'-06-10';
  const cls=(await call('classes/'+a.id+'?date='+date,'faculty')).data;
  const attendance={action:'attendance',sectionId:a.id,day:date,records:cls.roster.map(r=>({id:r.id,mark:'Present'}))};
  assert.equal((await post('faculty',{...attendance,sectionId:b.id})).status,404);
  assert.equal((await post('faculty',{...attendance,records:[{id:'another-student',mark:'Present'},...attendance.records.slice(1)]})).status,400);
  assert.equal((await post('faculty',attendance)).status,200);
  const subject=(await post('registrar',{action:'subject',sectionId:a.id,code:'MATH',title:'Mathematics'})).data.id;
  const assessment=(await post('faculty',{action:'assessment',sectionId:a.id,subjectId:subject,term:'Term 1',title:'Quiz',maximum:20})).data.id;
  assert.equal((await post('faculty',{action:'marks',sectionId:a.id,assessmentId:assessment,studentId:'AST-24041',score:18})).status,200);
  const child=await call('students/AST-24041','parent');
  assert.equal(child.status,200);
  assert.equal(child.data.attendance[0].mark,'Present');
  assert.equal(child.data.marks[0].score,18);
  assert.equal(child.data.student.guardian_mobile,null);
  assert.ok(child.data.invoices.length);
  assert.equal((await post('parent',{action:'attendance',...attendance})).status,403);
  assert.equal((await call('commands','registrar',{action:'section'},campus,'https://other.test')).status,403);

  const application={name:'School Applicant',email:'example@fixture.test',grade:'PG',consent:true,requestId:crypto.randomUUID()};
  const enquire=await call('admissions',undefined,application);
  assert.equal(enquire.status,201);
  assert.deepEqual((await call('admissions',undefined,application)).data,enquire.data);
  const next=(await post('registrar',{action:'review',id:enquire.data.id,status:'Reviewing'}));
  assert.equal(next.status,200);
  assert.equal((await post('registrar',{action:'review',id:enquire.data.id,status:'Contacted'})).status,200);
  const pgSection=all.sections.find(r=>r.grade==='PG'&&r.code==='A');
  const enrol=await post('registrar',{action:'student',enquiryId:enquire.data.id,sectionId:pgSection.id,roll:1,
    name:'School Applicant',email:'example@fixture.test',mobile:'+919000001234',guardianName:'Demo Guardian',guardianMobile:'+919000001234',admissionDate:date});
  assert.equal(enrol.status,200,JSON.stringify(enrol.data));
  const bill=await post('accounts',{action:'invoice',studentId:enrol.data.id,title:'Term 1 fees',dueOn:date});
  assert.equal(bill.status,200);
  assert.equal((await post('accounts',{action:'charge',invoiceId:bill.data.id,category:'Tuition',label:'Term tuition',amountPaise:100000})).status,200);
  const payment={action:'payment',invoiceId:bill.data.id,method:'Cash',reference:crypto.randomUUID(),paidOn:date,amountPaise:50000,requestId:crypto.randomUUID()};
  const paid=await post('accounts',payment);
  assert.equal(paid.status,200);
  assert.deepEqual((await post('accounts',payment)).data,paid.data);
  if(process.env.ASTERFIELD_BROWSER_MODULES){
    const {chromium}=createRequire(import.meta.url)(process.env.ASTERFIELD_BROWSER_MODULES+'/playwright');
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{
      const base='http://'+origin.host;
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
          await page.getByText('Term 1 · Mathematics · Quiz · 18/20',{exact:true}).waitFor();
        }else{
          await page.getByRole('link',{name:/Class 8 · Section A/}).click();
          await page.getByRole('heading',{name:'Attendance and roster'}).waitFor();
        }
        await session.close();
      }
    }finally{await browser.close()}
  }
  assert.equal((await post('registrar',{action:'parent',studentId:'AST-24041',accountId:principals.parent.id,grant:false})).status,200);
  assert.equal((await call('students/AST-24041','parent')).status,404);
  assert.equal((await post('registrar',{action:'teacher',sectionId:a.id,accountId:principals.faculty.id,grant:false})).status,200);
  assert.equal((await call('classes/'+a.id,'faculty')).status,404);
});
