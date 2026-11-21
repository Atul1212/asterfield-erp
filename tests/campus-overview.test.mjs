import {buildModuleChart,moduleChart} from '../public/module-charts.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {campusTotals,validContact,moduleGroups} from '../public/campus-overview.mjs';

const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const snapshot=json('../fixtures/campus-demo.json');
const modules=json('../docs/module-catalog.json');

test('the campus seed covers the catalog and every sample ID resolves to one record',()=>{
  const expected=modules.map(m=>m.id).sort();
  assert.deepEqual(Object.keys(snapshot.modules).sort(),expected);
  assert.deepEqual(moduleGroups.flatMap(g=>g.ids).sort(),expected);
  const all=Object.values(snapshot.modules).flatMap(m=>m.records);
  const ids=new Set(all.map(r=>r.id));
  assert.equal(ids.size,all.length);
  for(const group of Object.values(snapshot.modules)){
    assert.ok(group.purpose&&group.records.length);
    for(const r of group.records){
      assert.ok(r.title&&r.status);
      for(const id of [...r.links,...r.presentStudentIds||[]])assert.ok(ids.has(id),r.id+' → '+id);
    }
  }
  for(const r of snapshot.modules['05'].records)assert.ok(validContact(r),r.id);
});

test('attendance, receipts and billed amounts reconcile to the dashboard and student balances',()=>{
  const {roster,roll,requests,schedule,billed,paid}=campusTotals(snapshot);
  assert.equal(roster.length,12);
  const students=new Set(roster.map(r=>r.links[0]));
  for(const day of roll){
    assert.equal(new Set(day.presentStudentIds).size,day.presentStudentIds.length);
    assert.ok(day.presentStudentIds.every(id=>students.has(id)));
  }
  assert.equal(roll.length,10);
  assert.equal(roll.at(-1).date,snapshot.snapshotDate);
  assert.equal(roll.at(-1).presentStudentIds.length,11);
  assert.equal(schedule.length,4);
  assert.equal(requests.length,2);
  assert.equal(paid,5000000);
  assert.equal(billed-paid,3100000);
  for(const bill of snapshot.modules['12'].records){
    const received=snapshot.modules['13'].records.filter(r=>r.links.includes(bill.id)).reduce((n,r)=>n+r.amountInPaise,0);
    assert.ok(received<=bill.amountInPaise);
    assert.equal(bill.status,received===bill.amountInPaise?'Settled':'Part paid');
  }
});

test('demo contacts require an email and a full +91 mobile made of ten ASCII digits',()=>{
  const email='student@example.invalid', mobile='+919000001234';
  assert.ok(validContact({email,mobile}));
  for(const bad of ['','9000001234','+91900000123','+9190000012345','+91900A001234','+91 9000001234'])
    assert.equal(validContact({email,mobile:bad}),false);
  for(const bad of ['', 'a@@example.in', 'a@domain','a b@college.in'])assert.equal(validContact({email:bad,mobile}),false);
});

test('each of the 23 module figures has meaningful values and drill-downs into its own records',()=>{
  for(const m of modules){
    const figure=buildModuleChart(m.id,snapshot),owned=new Set(snapshot.modules[m.id].records.map(r=>r.id));
    assert.ok(figure.title&&figure.caption&&figure.unit&&figure.points.length>1,m.title);
    for(const [i,p] of figure.points.entries()){
      assert.ok(p.label&&Number.isFinite(p.value)&&p.value>=0,m.title);
      assert.ok(p.ids.length&&p.ids.every(id=>owned.has(id)),m.title);
      if(p.max!==undefined)assert.ok(p.max>0&&p.value<=p.max,m.title);
      const html=moduleChart(m.id,snapshot,i);
      for(const id of p.ids)assert.ok(html.includes('href="#sample-'+id+'"'),m.title+' / '+id);
    }
  }
  assert.equal(buildModuleChart('13',snapshot).points.at(-1).value,campusTotals(snapshot).paid);
  assert.equal(buildModuleChart('09',snapshot).points.at(-1).value,11);
  assert.equal(buildModuleChart('16',snapshot).points.filter(p=>p.value===0).length,2);
});
