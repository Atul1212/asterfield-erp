import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {attendancePeriod,attendancePanel,receiptSeries,collectionsPanel} from '../public/overview-charts.mjs';
import {shell} from '../public/campus-shell.mjs';
const load=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const modules=load('../docs/module-catalog.json'),snapshot=load('../fixtures/campus-demo.json');
test('admin sidebar links to every catalog module once and ordinary roles retain their allowed workspaces',()=>{
  const admin={super:true,roles:[],permissions:[],username:'AD10001'};
  const html=shell(admin,'module-12/work','',modules,'12',{showTree:true,openGroups:new Set(['briefcase'])});
  const links=[...html.matchAll(/href="#module-(\d{2})"/g)].map(m=>m[1]);
  assert.deepEqual(links,modules.map(m=>m.id));
  assert.match(html,/href="#module-12" aria-current="page"/);
  assert.match(html,/data-rail-group="briefcase" open/);
  const limited=shell({...admin,super:false,permissions:['attendance.read']},'attendance','',modules);
  assert.doesNotMatch(limited,/id="erp-subtree"|href="#module-/);assert.match(limited,/href="#attendance"/);
});
test('weekly comparison matches the same weekday across missing days and a year boundary',()=>{
  const list=['2025-12-29','2026-01-02','2026-01-03','2026-01-05','2026-01-06','2026-01-09','2026-01-10'].map(date=>({date,id:'r'+date,presentStudentIds:['a']}));
  const current=attendancePeriod(list,'2026-01-09','current');
  assert.deepEqual(current.map(x=>x.previous?.date),['2025-12-29',undefined,'2026-01-02']);
  assert.equal(attendancePeriod(list,'2026-01-09','previous').length,3);
  assert.match(attendancePanel(list,[{}],'2026-01-09','current',true),/class="prior-line"/);
  assert.match(attendancePanel([],[],'2026-01-09'),/No marked register/);
});
test('fee drill-down reconciles all posted receipts on one day in both chart modes',()=>{
  const rec=(id,date,amountInPaise,status='Posted')=>({id,date,amountInPaise,status});
  const input=[rec('R2','2026-11-10',2500),rec('R3','2026-11-10',500),rec('R1','2026-11-08',1000),rec('R4','2026-11-10',3000,'Draft')];
  const series=receiptSeries(input);
  assert.deepEqual(series.map(p=>[p.daily,p.running,p.records.length]),[[1000,1000,1],[3000,4000,2]]);
  for(const mode of ['running','daily']){
    const panel=collectionsPanel({modules:{'13':{records:input}}},8000,4000,mode,1);
    assert.match(panel,/href="#sample-R2"/);assert.match(panel,/href="#sample-R3"/);assert.doesNotMatch(panel,/sample-R4/);
  }
  assert.equal(receiptSeries(snapshot.modules['13'].records).at(-1).running,5000000);
});
