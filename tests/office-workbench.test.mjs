import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {workflows,seedQueue,addRequest,advanceRequest,checkRequest} from '../public/module-workflows.mjs';
import {workbench,panes,visibleRecords,csvReport} from '../public/office-workbench.mjs';
import {overview,moduleGroups} from '../public/campus-overview.mjs';
import {studentProfile} from '../public/office-visuals.mjs';
const json=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
const snapshot=json('../fixtures/campus-demo.json'),modules=json('../docs/module-catalog.json');
test('each module has four views and its own review workflow with validated linked records',()=>{
  assert.equal(Object.keys(workflows).length,modules.length);
  for(const {id} of modules){
    const items=seedQueue(id,snapshot),group=moduleGroups.find(g=>g.ids.includes(id));
    for(const pane of panes)assert.match(workbench({id,modules,snapshot,pane,items,group}),/data-module-desk=/);
    for(const seed of items)assert.doesNotThrow(()=>checkRequest(id,seed,snapshot));
    const item=addRequest(id,items[0],snapshot,'AD10001');
    const review=advanceRequest(item,0,'AD10001');
    assert.throws(()=>advanceRequest(review,0,'AD10001'),/changed/);
    const completed=advanceRequest(review,1,'AD10001');
    assert.equal(completed.history.length,3);
    assert.throws(()=>advanceRequest(completed,2,'AD10001'),/complete/);
    assert.throws(()=>checkRequest(id,{...item,recordId:'UNKNOWN'},snapshot),/record/);
    assert.throws(()=>checkRequest(id,{...item,due:'2026-02-30'},snapshot),/date/);
    assert.throws(()=>checkRequest(id,{...item,category:'Other'},snapshot),/type/);
  }
});
test('fee adjustment input and filtered register export respect bill constraints and search',()=>{
  const record=seedQueue('12',snapshot)[0];
  for(const detail of ['0','-1','1.234','12500.01','abc'])assert.throws(()=>checkRequest('12',{...record,detail},snapshot),/amount/);
  const rows=visibleRecords('12',snapshot.modules['12'].records,{query:'Isha',status:'Part paid',sort:'name'});
  assert.equal(rows.length,1);const csv=csvReport('12',rows);assert.match(csv,/BILL-01/);assert.doesNotMatch(csv,/BILL-02/);
  assert.match(csvReport('12',[{...rows[0],title:'=2+2'}]),/"'=2\+2"/);
});
test('student overview reconciles Isha’s bills to receipts and empty modules render',()=>{
  assert.match(studentProfile(snapshot,snapshot.modules['05'].records[0]),/12,500/);
  const empty=structuredClone(snapshot);
  for(const module of Object.values(empty.modules))module.records=[];
  assert.doesNotThrow(()=>overview(empty,'current',modules));
  for(const {id} of modules)assert.match(workbench({id,modules,snapshot:empty,pane:'insights',items:[],group:moduleGroups.find(g=>g.ids.includes(id))}),/No records to plot/);
});
