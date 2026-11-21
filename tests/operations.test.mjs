import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {sqliteOperations} from '../operations/sqlite.mjs';
import {createStudentLedger} from '../student-ledger.mjs';
import {productionServer} from '../production/http.mjs';
import {pgOperations,seedCampus} from '../operations/postgres.mjs';
import {seedEntries,stateFrom,execute} from '../operations/domain.mjs';
import {documents} from '../public/document-types.mjs';
import {filterView} from '../operations/permissions.mjs';

test('all 23 offices advance their actual document; balances, renewals, payslip and evidence update and survive reopen',t=>{
  const dir=mkdtempSync(join(tmpdir(),'asterfield-'));
  let db=new DatabaseSync(join(dir,'office.sqlite'));
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})});
  const open=()=>sqliteOperations(db,createStudentLedger(db).snapshot);
  let office=open();
  for(const [module,def] of Object.entries(documents)){
    const doc=office.view().documents[module][0];
    assert.ok(doc,module);
    for(let revision=1;revision<def.stages.length;revision++){
      const cmd={requestId:randomUUID(),action:'document',id:doc.id,revision};
      const result=office.command(module,cmd,'Reviewer B');
      assert.deepEqual(office.command(module,cmd,'Reviewer B'),result);
      assert.throws(()=>office.command(module,{...cmd,requestId:randomUUID()},'Reviewer B'),/changed|completed/i);
    }
  }
  db.close();db=new DatabaseSync(join(dir,'office.sqlite'));office=open();
  const state=office.view(),records=id=>state.snapshot.modules[id].records;
  assert.equal(createStudentLedger(db).detail('AST-24041').totals.balance,1200000);
  assert.equal(records('15')[0].dueOn,'2026-12-11');
  assert.equal(state.documents['14'][0].netInPaise,4890000);
  assert.ok(state.journal.some(e=>e.description==='Payroll · 2026-11'));
  for(const entry of state.journal)assert.equal(entry.lines.reduce((n,l)=>n+l.debit-l.credit,0),0);
  assert.equal(state.documents['22'][0].evidence[0].id,'ROLL-2026-11-20');
  assert.equal(office.history('12','BILL-01').length,1);
  const limited=filterView(state,{read:['15'],write:[]});
  assert.deepEqual(Object.keys(limited.snapshot.modules),['15']);
  assert.deepEqual(limited.snapshot.modules['15'].records[0].links,[]);
});

test('registration, room bookings, receipts and admissions enforce connected records',()=>{
  const state=stateFrom(seedEntries());
  const cmd=(m,data)=>execute(state,m,{action:'save',...data},'Registrar');
  assert.throws(()=>cmd('07',{title:'Isha',term:'2026 autumn',links:['AST-24041','COURSE-CS201']}),/Duplicate/);
  const cls=state.snapshot.modules['08'].records[0];
  assert.throws(()=>cmd('08',{...cls,id:'CLASS-02',endTime:'10:00',revision:1}),/already booked/);
  const receipt={title:'UPI counter payment',date:'2026-11-21',method:'UPI',reference:'TERM-041',amountInPaise:1250000,links:['BILL-01']};
  assert.equal(cmd('13',receipt)[1].data.status,'Settled');
  assert.throws(()=>cmd('13',{...receipt,amountInPaise:1250001}),/exceeds/);
  const offer=state.snapshot.modules['04'].records.find(r=>r.status==='Offer sent');
  const changes=cmd('04',{...offer,revision:1,status:'Enrolled',email:'new@example.invalid',mobile:'+919000000123',links:[offer.links[0],'DEP-CS']});
  assert.equal(changes.length,2);assert.ok(changes[1].data.links.includes(offer.id));
});

test('PostgreSQL workspace is campus scoped, opt-in, persistent and replay safe',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  for(const path of ['schema.sql','operations.sql'])await db.exec(readFileSync(new URL('../production/'+path,import.meta.url),'utf8'));
  const [inst,campus,other,actor,outsider]=Array.from({length:5},()=>randomUUID());
  await db.query('INSERT INTO erp_identity.institution VALUES ($1,\'Demo\')',[inst]);
  await db.query("INSERT INTO erp_identity.campus VALUES ($1,$2,'Main'),($1,$3,'West')",[inst,campus,other]);
  await db.query("INSERT INTO erp_identity.account(id,issuer,subject) VALUES($1,'demo','operator')",[actor]);
  await db.transaction(async tx=>{assert.equal(await seedCampus(tx,[inst,campus]),true);assert.equal(await seedCampus(tx,[inst,campus]),false)});
  await db.query('INSERT INTO erp_operations.operator VALUES($1,$2,$3)',[inst,campus,actor]);
  const grants=readFileSync(new URL('../production/operations-grants.sql',import.meta.url),'utf8').replaceAll(':"runtime_role"','office_runtime');
  await db.exec('CREATE ROLE office_runtime;'+grants+'SET ROLE office_runtime;');
  const service=pgOperations({connect:async()=>({query:(...args)=>db.query(...args),release(){}})});
  const scope=[inst,campus];
  const state=await service.view(scope,actor);assert.equal(Object.keys(state.documents).length,23);
  await assert.rejects(service.view([inst,other],actor),/access required/);
  await assert.rejects(service.view(scope,outsider),/access required/);
  const input={action:'save',requestId:randomUUID(),title:'Exam fee',links:['AST-24041'],dueOn:'2026-12-01',amountInPaise:100000,chargeHead:'Exam'};
  const bill=await service.command(scope,actor,'12',input);
  const pay={action:'save',requestId:randomUUID(),title:'Receipt',links:[bill.id],date:'2026-11-22',method:'Cash',reference:'CASH-123',amountInPaise:100000};
  const first=await service.command(scope,actor,'13',pay);
  assert.deepEqual(await service.command(scope,actor,'13',pay),first);
  await assert.rejects(service.command(scope,actor,'13',{...pay,requestId:randomUUID()}),/Duplicate|exceeds/);
  assert.equal((await service.view(scope,actor)).snapshot.modules['12'].records.find(r=>r.id===bill.id).status,'Settled');
  assert.equal((await service.history(scope,actor,'13',first.id)).length,1);
  const origin=new URL('https://college.example.test');
  const server=productionServer({origin,operations:service,store:{memberships:async token=>token==='known'?[{institution_id:inst,campus_id:campus,account_id:actor}]:[]}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const endpoint='http://127.0.0.1:'+server.address().port+'/api/office/register';
  const qs='?institution='+inst+'&campus='+campus;
  const headers={Host:origin.host,Cookie:'__Host-erp-session=known',Origin:origin.origin,'Content-Type':'application/json'};
  const {request}=await import('node:http');
  const call=(route,method,h,data)=>new Promise((resolve,reject)=>{
    const req=request(endpoint+route,{method,headers:h},res=>{let body='';res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode,body}));});
    req.on('error',reject);req.end(data);
  });
  assert.equal((await call(qs,'GET',{Host:origin.host})).status,403);
  assert.equal((await call(qs,'GET',headers)).status,200);
  assert.equal((await call('/13'+qs,'POST',{...headers,Origin:'https://elsewhere.example'},JSON.stringify(pay))).status,403);
  assert.equal((await call('/13'+qs,'POST',headers,JSON.stringify(pay))).status,200);
  assert.equal((await call('?institution='+inst+'&campus='+other,'GET',headers)).status,403);
});
