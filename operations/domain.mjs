import {demoJournal} from './journal.mjs';
import {officeDocument} from './documents.mjs';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {registers,paymentMethods,labelOf} from '../public/register-definitions.mjs';
import {addRequest,advanceRequest,seedQueue} from '../public/module-workflows.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
export const fixture = read('../fixtures/campus-demo.json');
export const catalog = read('../docs/module-catalog.json').map(({id,title,requires})=>({id,title,requires}));
export const failure = (message,status=400) => Object.assign(new Error(message),{status});
const reject = (message,status) => {throw failure(message,status)};
export function seedEntries(){
  const result=[];
  for(const {id:module} of catalog){
    for(const row of fixture.modules[module].records){
      const data={...row,revision:1};
      if(module==='15') data.copyNumber='DEMO-'+row.id;
      result.push({module,kind:'record',data});
    }
    for(const data of seedQueue(module,fixture)) result.push({module,kind:'work',data});
  }
  const state=stateFrom(result);
  const samples=read('../fixtures/office-documents.json');
  for(const {id:module} of catalog){
    const source=state.snapshot.modules[module].records[0];
    const [entry]=officeDocument(state,module,{...samples[module],recordId:source.id},'Demo office');
    entry.data.id='DOC-'+module+'-01';
    entry.data.history[0].at=fixture.snapshotDate+'T09:00:00Z';
    result.push(entry);
  }
  return result;
}
export function stateFrom(entries,live,salaryPayments){
  const snapshot={...fixture,modules:{}}, queues={}, documents={};
  for(const {id} of catalog){
    snapshot.modules[id]={purpose:fixture.modules[id].purpose,records:[]};
    queues[id]=[]; documents[id]=[];
  }
  for(const {module,kind,data} of entries){
    (kind==='record'?snapshot.modules[module].records:kind==='work'?queues[module]:documents[module]).push(data);
  }
  if(live) for(const id of ['05','12','13']){
    snapshot.modules[id].records=live.modules[id].records;
  }
  const state={snapshot,queues,documents};
  return {...state,journal:demoJournal(state,salaryPayments)};
}
export function fieldValue(field,value){
  const bad=()=>reject('Check '+labelOf(field.name)+'.');
  if(field.optional&&(value==null||value===''))return '';
  if(field.type==='students'){
    if(!Array.isArray(value)||value.length>500||new Set(value).size!==value.length||value.some(id=>typeof id!=='string'))bad();
    return value;
  }
  if(['positive','count','year','money','nonnegativeMoney'].includes(field.type)){
    const min=['count','nonnegativeMoney'].includes(field.type)?0:field.type==='year'?1900:1;
    const max=field.type==='year'?2100:['money','nonnegativeMoney'].includes(field.type)?100000000000:100000;
    if(!Number.isSafeInteger(value)||value<min||value>max)bad();
    return value;
  }
  if(typeof value!=='string'||!value.trim()||value.trim().length>160)bad();
  value=value.trim();
  const patterns={date:/^\d{4}-\d{2}-\d{2}$/,time:/^(?:[01]\d|2[0-3]):[0-5]\d$/,month:/^\d{4}-(?:0[1-9]|1[0-2])$/,mobile:/^\+91\d{10}$/,email:/^[^\s@]+@[^\s@]+\.[^\s@]+$/};
  if(patterns[field.type]&&!patterns[field.type].test(value))bad();
  if(field.type==='date'&&(isNaN(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))bad();
  if(field.type==='mark'&&!['Present','Absent'].includes(value))bad();
  if(field.type==='channel'&&!['Portal','Email','SMS'].includes(value))bad();
  if(field.type==='method'&&!paymentMethods.includes(value))bad();
  return value;
}
function prepareRecord(module,input,previous,state){
  const def=registers[module], index=new Map();
  for(const [id,g] of Object.entries(state.snapshot.modules))for(const r of g.records)index.set(r.id,{module:id,r});
  const title=fieldValue({type:'text',name:'title'},input.title);
  const status=input.status??def.initial;
  if(previous?status!==previous.status&&!def.transitions[previous.status]?.includes(status):status!==def.initial)
    reject('This status transition is unavailable.',409);
  if(!Array.isArray(input.links)||input.links.length>8||new Set(input.links).size!==input.links.length)
    reject('Select valid linked records.');
  const links=input.links.map(id=>index.get(id));
  if(links.some(e=>!e||e.r.id===previous?.id))reject('A linked record was not found.');
  for(const target of def.links){
    const count=links.filter(e=>target.module==='any'||e.module===target.module).length;
    if(count>1||(!target.optional&&!count))reject('Select one linked record for '+target.module+'.');
  }
  if(links.some(e=>!def.links.some(t=>t.module==='any'||t.module===e.module)))reject('Link belongs to a different module.');
  const row={...previous,id:previous?.id??'M'+module+'-'+randomUUID(),title,status,links:input.links,revision:(previous?.revision??0)+1};
  for(const field of def.fields)row[field.name]=fieldValue(field,input[field.name]);
  const same=state.snapshot.modules[module].records.filter(r=>r.id!==row.id);
  const one=id=>links.find(e=>e.module===id)?.r;
  const collision=(test,msg)=>{if(same.some(test))reject(msg,409)};
  if(module==='05'&&one('04'))collision(r=>r.links.includes(one('04').id),'This application already has a student.');
  if(module==='04'&&status==='Enrolled'&&previous?.status!=='Enrolled'&&(!row.email||!row.mobile||!one('02')))reject('Enter an email, mobile and department before confirming enrolment.');
  if(module==='07'){
    if(status!=='Dropped'&&status!=='Rejected'){
      if(one('05').status!=='Enrolled'||one('06').status!=='Active')reject('Choose an enrolled student and an active course.');
      if(status==='Registered'&&one('06').seatLimit&&same.filter(r=>r.term===row.term&&r.status==='Registered'&&r.links.includes(one('06').id)).length>=one('06').seatLimit)reject('This course is full for the term. Use the waitlist.',409);
      collision(r=>!['Dropped','Rejected'].includes(r.status)&&r.term===row.term&&row.links.every(id=>r.links.includes(id)),'Duplicate course registration for this term.');
    }
  }
  if(module==='08'){
    if(row.startTime>=row.endTime)reject('Class must end after it starts.');
    if(!one('02').capacity)reject('Choose a teaching room.');
    if(status==='Scheduled')collision(r=>r.status==='Scheduled'&&r.date===row.date&&r.startTime<row.endTime&&(r.endTime??defaultEnd(r.startTime))>row.startTime&&[one('14').id,one('02').id].some(id=>r.links.includes(id)),'Room or teacher already booked.');
  }
  if(module==='09'){
    const roster=state.snapshot.modules['07'].records.filter(r=>r.status==='Registered'&&r.links.includes(one('06').id));
    if(row.presentStudentIds.some(id=>!roster.some(r=>r.links.includes(id))))reject('Attendance requires a registered student on this course.');
    collision(r=>r.date===row.date&&r.links.includes(one('06').id),'Roll already exists for this course and day.');
  }
  if(module==='11'&&(row.score>row.maximumScore||!one('07').links.includes(one('06').id)))reject('Check the registration, course and maximum marks.');
  if(module==='12'&&previous)reject('Issued fee components cannot be overwritten.',409);
  if(module==='13'){
    if(previous)reject('Posted receipts are immutable.',409);
    collision(r=>r.method===row.method&&r.reference===row.reference,'Duplicate payment reference.');
    const billed=one('12'),paid=same.filter(r=>r.links.includes(billed.id)&&r.status==='Posted').reduce((n,r)=>n+r.amountInPaise,0);
    if(row.amountInPaise>billed.amountInPaise-paid)reject('Payment exceeds the outstanding balance.',409);
  }
  if(module==='15'&&status==='On loan')collision(r=>r.copyNumber===row.copyNumber&&r.status==='On loan','This copy is already on loan.');
  if(module==='16'){
    if((status==='Occupied')!==Boolean(one('05')))reject('Occupied beds require a student. Available beds must have no occupant.');
    collision(r=>r.links.includes(one('02').id)&&r.room===row.room&&r.bed===row.bed,'Duplicate bed in this room.');
    if(one('05'))collision(r=>r.status==='Occupied'&&r.links.includes(one('05').id),'Student already has a bed.');
  }
  if(module==='17'&&status==='Active')collision(r=>r.status==='Active'&&r.links.includes(one('05').id),'Student already has an active pass.');
  if(module==='18')collision(r=>r.assetTag.toLowerCase()===row.assetTag.toLowerCase(),'Asset tag already assigned.');
  if(module==='21'&&(row.delivered>row.recipients||(status==='Delivered'&&row.delivered!==row.recipients)))reject('Check the recipient and delivery counts.');
  if(module==='22'&&row.checksPassed>row.checksTotal)reject('Passed checks exceed total checks.');
  if(module==='23'){
    if(one('05').status!=='Graduated')reject('Select a graduated student.');
    collision(r=>r.links.includes(one('05').id),'Graduate already has an alumni profile.');
  }
  return row;
}
export function defaultEnd(start){
  const [h,m]=start.split(':').map(Number);
  return h===23?'23:59':String(h+1).padStart(2,'0')+':'+String(m).padStart(2,'0');
}
export function execute(state,module,input,actor){
  if(!Object.hasOwn(registers,module)||!input||typeof input!=='object')reject('Invalid module or command.');
  if(input.action==='document')return officeDocument(state,module,input,actor);
  let data,kind='work';
  if(input.action==='createWork'){
    try{data=addRequest(module,input,state.snapshot,actor)}catch(e){reject(e.message)}
  }else if(input.action==='advanceWork'){
    const item=state.queues[module].find(r=>r.id===input.id);
    try{data=advanceRequest(item,input.revision,actor)}catch(e){reject(e.message,409)}
  }else if(input.action==='save'){
    kind='record';
    const previous=input.id?state.snapshot.modules[module].records.find(r=>r.id===input.id):null;
    if(input.id&&!previous)reject('Record not found.',404);
    if(previous&&(previous.revision??1)!==input.revision)reject('Record changed. Reload before saving.',409);
    if(previous&&['09:Locked','11:Published','18:Retired','22:Archived','23:Archived'].includes(module+':'+previous.status))reject('This record is locked.',409);
    data=prepareRecord(module,input,previous,state);
  }else reject('Unknown command.');
  const changes=[{module,kind,data}];
  if(kind==='record'&&module==='04'&&data.status==='Enrolled'&&!state.snapshot.modules['05'].records.some(r=>r.links.includes(data.id))){
    const department=data.links.find(id=>state.snapshot.modules['02'].records.some(r=>r.id===id));
    changes.push({module:'05',kind,data:{id:'AST-'+randomUUID(),title:data.title,status:'Enrolled',email:data.email,mobile:data.mobile,admissionDate:new Date().toISOString().slice(0,10),links:[data.id,department],revision:1}});
  }
  if(kind==='record'&&module==='13'){
    const bill=state.snapshot.modules['12'].records.find(r=>data.links.includes(r.id));
    const paid=state.snapshot.modules['13'].records.filter(r=>r.links.includes(bill.id)&&r.status==='Posted').reduce((n,r)=>n+r.amountInPaise,data.amountInPaise);
    changes.push({module:'12',kind,data:{...bill,revision:(bill.revision??1)+1,status:paid===bill.amountInPaise?'Settled':'Part paid'}});
  }
  return changes;
}
