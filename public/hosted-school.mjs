import {api,esc} from './ui.mjs';
import {classLabel,classes} from './school-catalog.mjs';

const root=document.querySelector('#school-view'),status=document.querySelector('#school-status');
const params=new URLSearchParams(location.search);
const scope='?institution='+encodeURIComponent(params.get('institution')??'')+'&campus='+encodeURIComponent(params.get('campus')??'');
const read=(path,query='')=>api('/api/school/'+path+scope+query);
const dateNow=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const options=(items,selected)=>items.map(([key,name])=>`<option value="${esc(key)}" ${key===selected?'selected':''}>${esc(name)}</option>`).join('');
const select=(name,label,items,extra='')=>`<label>${label}<select name="${name}" ${extra}>${options(items)}</select></label>`;
const field=(name,label,type='text',value='',extra='')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value??'')}" ${extra}></label>`;
const button=label=>`<button type="submit">${label}</button>`;
const form=(action,markup,label)=>`<form data-command="${action}">${markup}${button(label)}</form>`;
const hidden=(name,value)=>`<input type="hidden" name="${name}" value="${esc(value)}">`;
const list=(entries,empty)=>entries.length?'<ul>'+entries.map(row=>'<li>'+row+'</li>').join('')+'</ul>':'<p>'+empty+'</p>';
const placement=r=>r?.grade?`${classLabel(r.grade)} · Section ${r.code} · ${r.year}${r.roll?' · Roll '+r.roll:''}`:'Placement pending';
const rupees=paise=>{
  const negative=paise<0n,n=negative?-paise:paise;
  return (negative?'-':'')+'₹'+(n/100n).toLocaleString('en-IN')+'.'+(n%100n).toString().padStart(2,'0');
};
const timetable=periods=>list(periods.map(p=>esc(weekdays[p.day-1]+' '+p.starts.slice(0,5)+'–'+p.ends.slice(0,5)+' · '+p.subject+' · '+p.teacher+' · '+p.room)),'No periods scheduled.');
let workspace,attendanceDate='',ticket=0;
const registrar=()=>workspace.roles.includes('registrar');
const accounts=()=>registrar()||workspace.roles.includes('accounts');
const classPicker=sections=>select('sectionId','Class and section',sections.map(s=>[s.id,placement(s)]),'required');

function admissionForm(enquiry){
  const sections=enquiry?workspace.sections.filter(s=>s.grade===enquiry.grade):workspace.sections;
  return form('student',(enquiry?hidden('enquiryId',enquiry.id):'')+classPicker(sections)+field('name','Student name','text',enquiry?.name,'required')+
    field('email','Contact email','email',enquiry?.email,'required')+field('mobile','Contact mobile with +91','tel','','required')+
    field('guardianName','Guardian name','text','','required')+field('guardianMobile','Guardian mobile with +91','tel','','required')+
    field('admissionDate','Admission date','date',dateNow(),'required')+field('roll','Roll number','number','','required min="1" max="9999"'),'Admit student');
}
function home(){
  const parent=workspace.roles.includes('parent')&&!accounts();
  const enrolled=list(workspace.students.map(s=>`<a href="#student/${esc(s.id)}">${esc(s.name)}</a> · ${esc(placement(s))}`),parent?'Ask the school office to link your child.':'No student profiles available.');
  const sectionList=list(workspace.sections.map(s=>`<a href="#class/${esc(s.id)}">${esc(placement(s))}</a>`),'No class sections available.');
  const next={New:'Reviewing',Reviewing:'Contacted',Contacted:'Closed'};
  const admissions=registrar()?'<section class="desk-card"><h2>School admissions</h2>'+form('section',field('year','Academic year (YYYY-YY)','text','','required')+
    select('grade','Class',classes.map(([id,label])=>[id,label]),'required')+field('code','Section code','text','','required'),'Add class section')+
    '<details><summary>Direct admission</summary>'+admissionForm()+'</details>'+workspace.enquiries.map(q=>`<details><summary>${esc(q.name+' · '+classLabel(q.grade)+' · '+q.status)}</summary>
      <p>${esc(q.email+' · '+q.message)}</p>${q.student_id?`<a href="#student/${esc(q.student_id)}">Open admitted student</a>`:
      (next[q.status]?form('review',hidden('id',q.id)+hidden('status',next[q.status]),'Move to '+next[q.status]):'')+(q.status==='Contacted'?admissionForm(q):'')}</details>`).join('')+'</section>':'';
  return `<h1>School workspace</h1><div class="student-layout">
    ${registrar()||workspace.roles.includes('faculty')?'<section class="desk-card"><h2>Class sections</h2>'+sectionList+'</section>':''}
    ${parent||accounts()?'<section class="desk-card"><h2>'+(parent?'My children':'Students')+'</h2>'+enrolled+'</section>':''}${admissions}</div>`;
}
function accessForm(action,id,key,person){
  return form(action,hidden(key,id)+field('accountId',person+' account UUID','text','','required')+
    select('grant','Access',[['true','Grant access'],['false','Revoke access']]),'Save access');
}
function classPage({section,roster,subjects,periods,assessments}){
  const id=section.id;
  const scoped=hidden('sectionId',id);
  const subject=select('subjectId','Subject',subjects.map(s=>[s.id,s.code+' · '+s.title]),'required');
  const markOptions=['','Present','Absent','Late','Excused'].map(value=>[value,value||'Choose mark']);
  const attendance=attendanceDate&&roster.length?form('attendance',scoped+hidden('day',attendanceDate)+
    roster.map(r=>`<label>${esc(r.roll+' · '+r.name)}<select name="mark-${esc(r.id)}" required>${options(markOptions,r.mark??'')}</select></label>`).join(''),'Save attendance'):'';
  return `<h1>${esc(placement(section))}</h1><div class="student-layout">
    <section class="desk-card"><h2>Attendance and roster</h2><form data-date>${field('day','Date','date',attendanceDate||dateNow(),'required')}${button('Load roster')}</form>
    ${attendance||list(roster.map(r=>esc(r.roll+' · '+r.name)),'No enrolled students.')}</section>
    <section class="desk-card"><h2>Subjects and timetable</h2>${list(subjects.map(s=>esc(s.code+' · '+s.title)),'No subjects added.')}${timetable(periods)}
      ${registrar()?'<details><summary>Add subject or period</summary>'+form('subject',scoped+field('code','Subject code','text','','required')+field('title','Subject name','text','','required'),'Add subject')+
      form('period',scoped+subject+select('day','Weekday',weekdays.map((d,i)=>[i+1,d]))+field('starts','Starts','time','','required')+field('ends','Ends','time','','required')+
      field('teacher','Teacher','text','','required')+field('room','Room','text','','required'),'Add period')+'</details>':''}</section>
    <section class="desk-card"><h2>Assessments and marks</h2>${list(assessments.map(a=>esc(a.term+' · '+a.subject+' · '+a.title+' / '+a.maximum)),'No assessments yet.')}
      <details><summary>Create assessment or record marks</summary>
      ${form('assessment',scoped+subject+field('term','Term','text','','required')+field('title','Assessment title','text','','required')+
      field('maximum','Maximum marks','number','','required min="1" max="1000"'),'Create assessment')}
      ${form('marks',scoped+select('assessmentId','Assessment',assessments.map(a=>[a.id,a.term+' · '+a.subject+' · '+a.title]),'required')+
      select('studentId','Student',roster.map(r=>[r.id,r.name]),'required')+field('score','Score','number','','required min="0"'),'Save mark')}</details></section>
    ${registrar()?'<section class="desk-card"><h2>Assigned teacher</h2>'+accessForm('teacher',id,'sectionId','Teacher')+'</section>':''}</div>`;
}
function studentPage({student:s,enrolments,attendance,marks,periods,invoices}){
  const fees=invoices.map(invoice=>{
    const billed=invoice.lines.reduce((n,l)=>n+BigInt(l.amount_paise)*(l.kind==='credit'?-1n:1n),0n);
    const paid=invoice.payments.reduce((n,p)=>n+BigInt(p.amount_paise),0n);
    const ref=hidden('invoiceId',invoice.id),amount=field('rupees','Amount in rupees','number','','required min="0.01" step="0.01"');
    return `<details><summary>${esc(invoice.title+' · '+rupees(billed-paid)+' outstanding')}</summary>
      <p>${esc('Due '+invoice.due_on+' · '+rupees(billed)+' billed · '+rupees(paid)+' paid')}</p>
      ${list(invoice.lines.map(l=>esc(l.label+' · '+(l.kind==='credit'?'Credit ':'')+rupees(BigInt(l.amount_paise)))),'No charges recorded.')}
      ${list(invoice.payments.map(p=>esc(p.paid_on+' · '+p.method+' · '+p.reference+' · '+rupees(BigInt(p.amount_paise)))),'No payments recorded.')}
      ${accounts()?form('charge',ref+field('category','Category','text','','required')+field('label','Charge description','text','','required')+amount,'Add charge')+
      form('payment',ref+amount+select('method','Payment mode',['Cash','UPI','Bank transfer','Card','Cheque'].map(v=>[v,v]))+
      field('reference','Payment reference','text','','required')+field('paidOn','Payment date','date',dateNow(),'required'),'Record payment'):''}</details>`;
  }).join('');
  return `<h1>${esc(s.name)}</h1><p>${esc(placement(enrolments[0])+' · '+s.status)}</p><div class="student-layout">
  <section class="desk-card"><h2>Class history and timetable</h2>${list(enrolments.map(p=>esc(placement(p))),'Placement pending.')}${timetable(periods)}</section>
  <section class="desk-card"><h2>Attendance</h2>${list(attendance.map(a=>esc(a.day+' · '+classLabel(a.grade)+' '+a.code+' · '+a.mark)),'No attendance recorded.')}</section>
  <section class="desk-card"><h2>Assessment marks</h2>${list(marks.map(m=>esc(m.term+' · '+m.subject+' · '+m.title+' · '+m.score+'/'+m.maximum)),'No marks recorded.')}</section>
  <section class="desk-card"><h2>Fees and receipts</h2>${fees||'<p>No invoices.</p>'}
  ${accounts()?form('invoice',hidden('studentId',s.id)+field('title','Invoice title','text','','required')+field('dueOn','Due date','date','','required'),'Create invoice'):''}</section>
  ${registrar()?'<section class="desk-card"><h2>Student and guardian</h2><p>'+esc([s.email,s.mobile,s.guardian_name,s.guardian_mobile].filter(Boolean).join(' · '))+'</p><p>Enquiry '+esc(s.admission_reference||'Direct admission')+'</p>'+
  '<details><summary>Edit profile and placement</summary>'+form('student',hidden('id',s.id)+hidden('revision',s.revision)+
    `<label>Class and section<select name="sectionId" required>${options(workspace.sections.map(c=>[c.id,placement(c)]),enrolments[0]?.id)}</select></label>`+
    field('name','Name','text',s.name,'required')+field('email','Email','email',s.email,'required')+field('mobile','Mobile','tel',s.mobile,'required')+
    field('guardianName','Guardian name','text',s.guardian_name,'required')+field('guardianMobile','Guardian mobile','tel',s.guardian_mobile,'required')+
    field('admissionDate','Admission date','date',s.admission_date,'required')+field('roll','Roll number','number',enrolments[0]?.roll,'required min="1" max="9999"'),'Save profile')+
    '</details></section><section class="desk-card"><h2>Parent access</h2>'+accessForm('parent',s.id,'studentId','Parent')+'</section>':''}</div>`;
}

async function render(){
  const version=++ticket;
  try{
    workspace=await read('workspace');
    const [kind,id]=location.hash.slice(1).split('/');
    const markup=kind==='class'&&id?classPage(await read('classes/'+encodeURIComponent(id),attendanceDate?'&date='+encodeURIComponent(attendanceDate):'')):
      kind==='student'&&id?studentPage(await read('students/'+encodeURIComponent(id))):home();
    if(version===ticket)root.innerHTML=markup;
  }catch(error){if(version===ticket){root.replaceChildren();status.textContent=error.message}}
}
function parsePaise(raw){
  if(!/^\d{1,10}(\.\d{1,2})?$/.test(raw))throw Error('Enter a positive amount with up to two decimal places.');
  const [whole,cents='']=raw.split('.');
  return Number(whole)*100+Number(cents.padEnd(2,'0'));
}
root.addEventListener('submit',async e=>{
  e.preventDefault();
  const form=e.target;
  const input=Object.fromEntries(new FormData(form));
  if(form.hasAttribute('data-date')){attendanceDate=input.day;status.textContent='';await render();return}
  const action=form.dataset.command;
  const button=form.querySelector('button[type=submit]');
  button.disabled=true;
  try{
    for(const field of ['roll','revision','maximum','score'])if(input[field]!==undefined)input[field]=Number(input[field]);
    if(action==='period')input.day=Number(input.day);
    if(input.grant!==undefined)input.grant=input.grant==='true';
    if(input.rupees)input.amountPaise=parsePaise(input.rupees);
    if(action==='attendance')input.records=Object.entries(input).filter(([key])=>key.startsWith('mark-')).map(([key,mark])=>({id:key.slice(5),mark}));
    const signature=JSON.stringify(input);
    if(form.dataset.signature!==signature){form.dataset.requestId=crypto.randomUUID();form.dataset.signature=signature}
    const result=await api('/api/school/commands'+scope,{method:'POST',body:{...input,action,requestId:form.dataset.requestId}});
    status.textContent='Saved.';
    if(action==='student'&&location.hash!=='#student/'+result.id)location.hash='student/'+result.id;
    else await render();
  }catch(error){status.textContent=error.message}
  finally{button.disabled=false}
});
window.addEventListener('hashchange',()=>{attendanceDate='';render()});
await render();
