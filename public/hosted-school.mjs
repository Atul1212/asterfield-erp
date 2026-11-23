import {api,esc} from './ui.mjs';
import {classLabel,classes} from './school-catalog.mjs';
import {studentGroups,facultyGroups,employmentTypes,facultyStatuses} from './school-profile-fields.mjs';

let root,status,scope='',prefix='',routeOverride,controller;
const read=(path,query='')=>api('/api/school/'+path+scope+query);
const dateNow=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const options=(items,selected)=>items.map(([key,name])=>`<option value="${esc(key)}" ${key===selected?'selected':''}>${esc(name)}</option>`).join('');
const select=(name,label,items,extra='')=>`<label>${label}<select name="${name}" ${extra}>${options(items)}</select></label>`;
const field=(name,label,type='text',value='',extra='')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value??'')}" ${extra}></label>`;
function extraFields(groups,values={}){
  return groups.map(([title,fields])=>`<details class="profile-group"><summary>${esc(title)}</summary><div class="profile-fields">
    ${fields.map(({key,label,type,options:choices})=>{
      const name='detail-'+key,value=values[key]??'';
      if(type==='choice')return `<label>${esc(label)}<select name="${name}">${options([['','Choose'],...choices.map(c=>[c,c])],value)}</select></label>`;
      if(type==='area')return `<label>${esc(label)}<textarea name="${name}" maxlength="1000" rows="2">${esc(value)}</textarea></label>`;
      return field(name,label,({phone:'tel',date:'date',email:'email'})[type]??'text',value,
        type==='pin'?'inputmode="numeric" maxlength="6"':type==='year'||type==='years'?'inputmode="numeric" maxlength="4"':'maxlength="160"');
    }).join('')}</div></details>`).join('');
}
function detailOverview(groups,values={}){
  return groups.map(([title,fields])=>{
    const recorded=fields.filter(f=>values[f.key]);
    return `<details class="profile-group"><summary>${esc(title)} • ${recorded.length}/${fields.length} recorded</summary>
      <dl>${fields.map(f=>`<dt>${esc(f.label)}</dt><dd>${esc(values[f.key]||'Not recorded')}</dd>`).join('')}</dl></details>`;
  }).join('');
}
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
const enabled=(module,role)=>role?workspace.modules[module]?.includes(role):Boolean(workspace.modules[module]?.length);
const adminPlacement=()=>enabled('classes','registrar')&&enabled('student-records','registrar');
const classPicker=sections=>select('sectionId','Class and section',sections.map(s=>[s.id,placement(s)]),'required');

function admissionForm(enquiry){
  const sections=enquiry?workspace.sections.filter(s=>s.grade===enquiry.grade):workspace.sections;
  return form('student',(enquiry?hidden('enquiryId',enquiry.id):'')+classPicker(sections)+field('name','Student name','text',enquiry?.name,'required')+
    field('email','Contact email','email',enquiry?.email,'required')+field('mobile','Contact mobile with +91','tel','','required')+
    field('guardianName','Guardian name','text','','required')+field('guardianMobile','Guardian mobile with +91','tel','','required')+
    field('admissionDate','Admission date','date',dateNow(),'required')+field('roll','Roll number','number','','required min="1" max="9999"')+
    extraFields(studentGroups),'Admit student');
}
function home(view='home'){
  const parent=workspace.roles.includes('parent')&&!accounts();
  if(view==='library'||view==='transport'){
    if(!enabled(view,'registrar')||!enabled('student-records','registrar'))return '<h1>Access unavailable</h1>';
    return `<h1>${view==='library'?'Library loans':'Transport assignments'}</h1><section class="desk-card"><h2>Choose a student</h2>
      ${list(workspace.students.filter(s=>s.status==='Enrolled').map(s=>`<a href="#student/${esc(s.id)}/${view}">${esc(s.name)}</a> · ${esc(placement(s))}`),
      'No enrolled students.')}</section>`;
  }
  const enrolled=list(workspace.students.map(s=>`<a href="#student/${esc(s.id)}">${esc(s.name)}</a> · ${esc(placement(s))}`),parent?'Ask the school office to link your child.':'No student profiles available.');
  const sectionList=list(workspace.sections.map(s=>`<a href="#class/${esc(s.id)}">${esc(placement(s))}</a>`),'No class sections available.');
  const next={New:'Reviewing',Reviewing:'Contacted',Contacted:'Closed'};
  const admissions=registrar()&&(enabled('classes','registrar')||enabled('admissions','registrar'))?'<section class="desk-card"><h2>School admissions and setup</h2>'+
    (enabled('classes','registrar')?form('section',field('year','Academic year (YYYY-YY)','text','','required')+
    select('grade','Class',classes.map(([id,label])=>[id,label]),'required')+field('code','Section code','text','','required'),'Add class section'):'')+
    (adminPlacement()?'<details><summary>Direct admission</summary>'+admissionForm()+'</details>':'')+workspace.enquiries.map(q=>`<details><summary>${esc(q.name+' · '+classLabel(q.grade)+' · '+q.status)}</summary>
      <p>${esc(q.email+' · '+q.message)}</p>${q.student_id?`<a href="#student/${esc(q.student_id)}">Open admitted student</a>`:
      (next[q.status]?form('review',hidden('id',q.id)+hidden('status',next[q.status]),'Move to '+next[q.status]):'')+(q.status==='Contacted'&&adminPlacement()?admissionForm(q):'')}</details>`).join('')+'</section>':'';
  return `<h1>School workspace</h1>${registrar()?'<p><a href="#module-controls">Department module controls →</a></p>':''}
    ${enabled('faculty-records')?'<p><a href="#faculty">'+(registrar()?'Faculty directory and joining records':'My faculty profile')+' →</a></p>':''}<div class="student-layout">
    ${['home','classes'].includes(view)&&(enabled('classes','registrar')||enabled('classes','faculty'))?'<section class="desk-card"><h2>Class sections</h2>'+sectionList+'</section>':''}
    ${['home','students'].includes(view)&&enabled('student-records')&&(parent||accounts())?'<section class="desk-card"><h2>'+(parent?'My children':'Students')+'</h2>'+enrolled+'</section>':''}
    ${['home','admissions','classes'].includes(view)?admissions:''}</div>`;
}
function facultyForm(p={}){
  const pick=(name,label,choices,value)=>`<label>${label}<select name="${name}" required>${options(choices.map(c=>[c,c]),value)}</select></label>`;
  return form('faculty-profile',(p.id?hidden('id',p.id)+hidden('revision',p.revision):'')+
    field('employeeCode','Employee code','text',p.employee_code,'required maxlength="24"')+field('name','Full name','text',p.name,'required')+
    field('workEmail','Work email','email',p.work_email,'required')+field('mobile','Work contact mobile with +91','tel',p.mobile,'required')+
    field('designation','Designation','text',p.designation,'required')+field('department','Department','text',p.department,'required')+
    field('joinedOn','Joining date','date',p.joined_on??dateNow(),'required')+pick('employmentType','Employment type',employmentTypes,p.employment_type)+
    pick('status','Employment status',facultyStatuses,p.status)+field('accountId','Linked faculty account UUID','text',p.account_id)+
    extraFields(facultyGroups,p.details??{}),p.id?'Save faculty profile':'Create faculty profile');
}
function facultyIndex(records){
  return `<h1>${registrar()?'Faculty directory':'My faculty profile'}</h1><section class="desk-card">${list(records.map(p=>
    `<a href="#faculty/${esc(p.id)}">${esc(p.name)}</a> · ${esc(p.employee_code+' · '+p.designation+' · '+p.status)}`),'No faculty profiles are linked yet.')}
    ${enabled('faculty-records','registrar')?'<details><summary>New faculty joining record</summary>'+facultyForm()+'</details>':''}</section>`;
}
function documentPanel(action,ownerField,id,documents){
  return `<section class="desk-card"><h2>Documents</h2>${list(documents.map(d=>
    `<a href="/api/school/documents/${encodeURIComponent(d.id)+esc(scope)}" download>${esc(d.label)}</a>`),'No documents uploaded.')}
    ${form(action,hidden(ownerField,id)+field('label','Document label','text','','required maxlength="100"')+
      '<label>PDF file (up to 2 MB)<input name="file" type="file" accept="application/pdf,.pdf" required></label>','Upload PDF')}</section>`;
}
function facultyPage({profile:p,classes,canEdit,documents}){
  return `<p><a href="#faculty">← Faculty directory</a></p><h1>${esc(p.name)}</h1>
    <p>${esc(p.employee_code+' · '+p.designation+' · '+p.department+' · '+p.status)}</p><div class="student-layout">
    <section class="desk-card"><h2>Employment and contact</h2><dl><dt>Joining date</dt><dd>${esc(p.joined_on)}</dd>
    <dt>Employment type</dt><dd>${esc(p.employment_type)}</dd><dt>Work email</dt><dd>${esc(p.work_email)}</dd>
    <dt>Mobile</dt><dd>${esc(p.mobile)}</dd></dl></section><section class="desk-card"><h2>Assigned classes</h2>
    ${list(classes.map(s=>esc(placement(s))),'No classes assigned to the linked account.')}</section>
    <section class="desk-card"><h2>Joining profile</h2>${detailOverview(facultyGroups,p.details)}</section>
    ${canEdit?'<section class="desk-card"><h2>Manage faculty record</h2><details><summary>Edit profile</summary>'+facultyForm(p)+'</details></section>':''}
    ${documents?documentPanel('document-faculty','facultyId',p.id,documents):''}</div>`;
}
const roleName={registrar:'Administration',faculty:'Teacher',accounts:'Accounts',parent:'Parent'};
function moduleControls({departments,assignments,roles}){
  const expanded=new Set([...root.querySelectorAll('details[data-department][open]')].map(el=>el.dataset.department));
  const cards=departments.map(dept=>{
    const target=hidden('departmentId',dept.id);
    const eligible=assignments.filter(a=>a.role===dept.role);
    return `<details data-department="${esc(dept.id)}" ${expanded.has(dept.id)?'open':''}><summary>${esc(dept.name)} · ${esc(roleName[dept.role])}</summary>
    <ul>${dept.modules.map(m=>`<li><strong>${esc(m.label)}</strong> · ${m.enabled?'On':'Off'}
      ${form('module-toggle',target+hidden('module',m.id)+hidden('enabled',!m.enabled),m.enabled?'Turn off':'Turn on')}</li>`).join('')}</ul>
    <h3>Assigned accounts</h3>${list(eligible.filter(a=>a.department_id===dept.id).map(a=>esc(a.subject)),'No active accounts in this department.')}
    ${eligible.length?form('department-member',target+select('accountId','Move account to this department',eligible.map(a=>[a.account_id,a.subject]),'required'),'Assign account'):''}</details>`;
  }).join('');
  return `<h1>Department module controls</h1><p>Switch access on or off for a department. Class and child assignments still apply.</p>
  <div class="student-layout"><section class="desk-card"><h2>Departments</h2>${cards}</section>
  <section class="desk-card"><h2>Add a department</h2>${form('department',field('name','Department name','text','','required')+
    select('role','Access role',roles.map(r=>[r,roleName[r]]),'required'),'Create department')}</section></div>`;
}
function accessForm(action,id,key,person){
  return form(action,hidden(key,id)+field('accountId',person+' account UUID','text','','required')+
    select('grant','Access',[['true','Grant access'],['false','Revoke access']]),'Save access');
}
function classPage({section,roster,subjects,periods,assessments,canTakeAttendance,canAssess,canEditClass}){
  const id=section.id;
  const scoped=hidden('sectionId',id);
  const subject=select('subjectId','Subject',subjects.map(s=>[s.id,s.code+' · '+s.title]),'required');
  const markOptions=['','Present','Absent','Late','Excused'].map(value=>[value,value||'Choose mark']);
  const attendance=attendanceDate&&roster.length?form('attendance',scoped+hidden('day',attendanceDate)+
    roster.map(r=>`<label>${esc(r.roll+' · '+r.name)}<select name="mark-${esc(r.id)}" required>${options(markOptions,r.mark??'')}</select></label>`).join(''),'Save attendance'):'';
  return `<h1>${esc(placement(section))}</h1><div class="student-layout">
    <section class="desk-card"><h2>${canTakeAttendance?'Attendance and roster':'Class roster'}</h2>${canTakeAttendance?`<form data-date>${field('day','Date','date',attendanceDate||dateNow(),'required')}${button('Load roster')}</form>`:''}
    ${attendance||list(roster.map(r=>esc(r.roll+' · '+r.name)),'No enrolled students.')}</section>
    <section class="desk-card"><h2>Subjects and timetable</h2>${list(subjects.map(s=>esc(s.code+' · '+s.title)),'No subjects added.')}${timetable(periods)}
      ${canEditClass?'<details><summary>Add subject or period</summary>'+form('subject',scoped+field('code','Subject code','text','','required')+field('title','Subject name','text','','required'),'Add subject')+
      form('period',scoped+subject+select('day','Weekday',weekdays.map((d,i)=>[i+1,d]))+field('starts','Starts','time','','required')+field('ends','Ends','time','','required')+
      field('teacher','Teacher','text','','required')+field('room','Room','text','','required'),'Add period')+'</details>':''}</section>
    ${canAssess?`<section class="desk-card"><h2>Assessments and marks</h2>${list(assessments.map(a=>esc(a.term+' · '+a.subject+' · '+a.title+' / '+a.maximum)),'No assessments yet.')}
      <details><summary>Create assessment or record marks</summary>
      ${form('assessment',scoped+subject+field('term','Term','text','','required')+field('title','Assessment title','text','','required')+
      field('maximum','Maximum marks','number','','required min="1" max="1000"'),'Create assessment')}
      ${form('marks',scoped+select('assessmentId','Assessment',assessments.map(a=>[a.id,a.term+' · '+a.subject+' · '+a.title]),'required')+
      select('studentId','Student',roster.map(r=>[r.id,r.name]),'required')+field('score','Score','number','','required min="0"'),'Save mark')}</details></section>`:''}
    ${canEditClass&&enabled('access-links','registrar')?'<section class="desk-card"><h2>Assigned teacher</h2>'+accessForm('teacher',id,'sectionId','Teacher')+'</section>':''}</div>`;
}
function studentServices(student,services){
  return ['library','transport'].filter(name=>enabled(name,'registrar')).map(name=>{
    const loan=name==='library',title=loan?'Library loans':'Transport assignments',owner=hidden('studentId',student);
    return `<section class="desk-card" id="${name}"><h2>${title}</h2>${list(services.filter(s=>s.service===name).map(s=>
      `<strong>${esc(s.label)}</strong> · ${esc([s.reference,s.started_on,s.due_on?'Due '+s.due_on:'',s.closed_on?'Closed '+s.closed_on:'Open'].filter(Boolean).join(' · '))}
      ${s.closed_on?'':form(name+'-close',owner+hidden('id',s.id)+field('closedOn',loan?'Return date':'End date','date',dateNow(),'required'),loan?'Return copy':'End assignment')}`),'No records.')}
      <details><summary>${loan?'Issue a copy':'Assign a route'}</summary>${form(name+'-open',owner+
      field('reference',loan?'Copy barcode':'Route or stop code','text','','required maxlength="80"')+
      field('label',loan?'Book title':'Route and stop','text','','required maxlength="120"')+
      field('startedOn','Start date','date',dateNow(),'required')+(loan?field('dueOn','Due date','date','','required'):''),'Save assignment')}</details></section>`;
  }).join('');
}
function placementApproval(student,enrolments){
  if(!enrolments.length)return '';
  const common=hidden('studentId',student.id)+hidden('revision',student.revision)+classPicker(workspace.sections)+
    field('roll','New roll number','number','','required min="1" max="9999"')+field('effectiveOn','Effective date','date','','required')+
    field('reason','Approval reason','text','','required maxlength="300"');
  return '<details><summary>Transfer to another section</summary>'+form('transfer',common,'Approve transfer')+'</details>'+
    '<details><summary>Promote to next class</summary>'+form('promotion',common,'Approve promotion')+'</details>';
}
function studentPage({student:s,enrolments,currentPlacement,attendance,marks,periods,invoices,services,documents,canViewTimetable,canViewAttendance,canViewMarks,canViewFees}){
  const fees=invoices.map(invoice=>{
    const billed=invoice.lines.reduce((n,l)=>n+BigInt(l.amount_paise)*(l.kind==='credit'?-1n:1n),0n);
    const paid=invoice.payments.reduce((n,p)=>n+BigInt(p.amount_paise)-p.refunds.reduce((a,f)=>a+BigInt(f.amount_paise),0n),0n);
    const ref=hidden('invoiceId',invoice.id),amount=field('rupees','Amount in rupees','number','','required min="0.01" step="0.01"');
    const receipt=p=>{
      const target=ref+hidden('paymentId',p.id)+amount+field('processedOn','Processing date','date',dateNow(),'required');
      return esc(p.paid_on+' · '+p.method+' · '+p.reference+' · '+rupees(BigInt(p.amount_paise))+(p.reconciled?' · Reconciled':''))+
        p.refunds.map(f=>'<p>'+esc('Refund '+f.refunded_on+' · '+f.reference+' · '+rupees(BigInt(f.amount_paise)))+'</p>').join('')+
        (accounts()&&p.method!=='Cash'&&!p.reconciled?'<details><summary>Match bank statement</summary>'+
          form('reconcile',target+field('paymentReference','Matching receipt reference','text','','required')+
            field('reference','Statement entry reference','text','','required'),'Reconcile receipt')+'</details>':'')+
        (accounts()&&(p.method==='Cash'||p.reconciled)?'<details><summary>Record completed refund</summary>'+
          form('refund',target+field('reference','Refund transaction reference','text','','required')+
            field('reason','Reason','text','','required maxlength="300"'),'Record refund')+'</details>':'');
    };
    return `<details><summary>${esc(invoice.title+' · '+rupees(billed-paid)+' outstanding')}</summary>
      <p>${esc('Due '+invoice.due_on+' · '+rupees(billed)+' billed · '+rupees(paid)+' paid')}</p>
      ${list(invoice.lines.map(l=>esc(l.label+' · '+(l.kind==='credit'?'Credit ':'')+rupees(BigInt(l.amount_paise)))),'No charges recorded.')}
      ${list(invoice.payments.map(receipt),'No payments recorded.')}
      ${accounts()?form('charge',ref+field('category','Category','text','','required')+field('label','Charge description','text','','required')+amount,'Add charge')+
      form('payment',ref+amount+select('method','Payment mode',['Cash','UPI','Bank transfer','Card','Cheque'].map(v=>[v,v]))+
      field('reference','Payment reference','text','','required')+field('paidOn','Payment date','date',dateNow(),'required'),'Record payment'):''}</details>`;
  }).join('');
  return `<h1>${esc(s.name)}</h1><p>${esc(placement(currentPlacement)+' · '+s.status)}</p><div class="student-layout">
  ${canViewTimetable?`<section class="desk-card"><h2>Class history and timetable</h2>${list(enrolments.map(p=>esc(placement(p)+' · From '+p.starts_on+(p.ends_before?' · Until '+p.ends_before+' (exclusive)':''))),'Placement pending.')}${timetable(periods)}
    ${adminPlacement()?placementApproval(s,enrolments):''}</section>`:''}
  ${canViewAttendance?`<section class="desk-card"><h2>Attendance</h2>${list(attendance.map(a=>esc(a.day+' · '+classLabel(a.grade)+' '+a.code+' · '+a.mark)),'No attendance recorded.')}</section>`:''}
  ${canViewMarks?`<section class="desk-card"><h2>Assessment marks</h2>${list(marks.map(m=>esc(m.year+' · '+classLabel(m.grade)+' '+m.code+' · '+m.term+' · '+m.subject+' · '+m.title+' · '+m.score+'/'+m.maximum)),'No marks recorded.')}</section>`:''}
  ${canViewFees?`<section class="desk-card"><h2>Fees and receipts</h2>${fees||'<p>No invoices.</p>'}
  ${accounts()?form('invoice',hidden('studentId',s.id)+field('title','Invoice title','text','','required')+field('dueOn','Due date','date','','required'),'Create invoice'):''}</section>`:''}
  ${adminPlacement()?'<section class="desk-card"><h2>Student and guardian</h2><p>'+esc([s.email,s.mobile,s.guardian_name,s.guardian_mobile].filter(Boolean).join(' · '))+'</p><p>Enquiry '+esc(s.admission_reference||'Direct admission')+'</p>'+
  '<details><summary>Edit student profile</summary>'+form('student',hidden('id',s.id)+hidden('revision',s.revision)+
    ((currentPlacement??enrolments[0])?hidden('sectionId',(currentPlacement??enrolments[0]).id):classPicker(workspace.sections))+
    field('name','Name','text',s.name,'required')+field('email','Email','email',s.email,'required')+field('mobile','Mobile','tel',s.mobile,'required')+
    field('guardianName','Guardian name','text',s.guardian_name,'required')+field('guardianMobile','Guardian mobile','tel',s.guardian_mobile,'required')+
    field('admissionDate','Admission date','date',s.admission_date,'required')+((currentPlacement??enrolments[0])?
      hidden('roll',(currentPlacement??enrolments[0]).roll):field('roll','Roll number','number','','required min="1" max="9999"'))+
    extraFields(studentGroups,s.admission_details??{}),'Save profile')+
    '</details></section>':''}
    ${s.admission_details?'<section class="desk-card"><h2>Admission file</h2>'+detailOverview(studentGroups,s.admission_details)+'</section>':''}
    ${enabled('documents','registrar')&&s.admission_details?documentPanel('document-student','studentId',s.id,documents):''}
    ${enabled('student-records','registrar')?studentServices(s.id,services):''}
    ${enabled('access-links','registrar')&&enabled('student-records','registrar')?'<section class="desk-card"><h2>Parent access</h2>'+accessForm('parent',s.id,'studentId','Parent')+'</section>':''}</div>`;
}

function schoolReport({asOf,year,sections,services}){
  return `<h1>School reports</h1><p>${esc(year+' · '+asOf)}</p><div class="student-layout">
    <section class="desk-card"><h2>Current enrolment by section</h2>${list(sections.map(s=>esc(classLabel(s.grade)+' '+s.code+' · '+s.enrolled)),'No active sections.')}</section>
    <section class="desk-card"><h2>Open service assignments</h2>${list(services.map(s=>esc((s.service==='library'?'Library loans':'Transport assignments')+' · '+s.active)),'No open assignments.')}</section></div>`;
}

async function render(){
  const version=++ticket;
  try{
    const data=await read('workspace');
    if(version!==ticket)return;
    workspace=data;
    const [kind,id,focus]=(routeOverride??location.hash.slice(1).replace(new RegExp('^'+prefix),'')).split('/');
    const markup=kind==='class'&&id?classPage(await read('classes/'+encodeURIComponent(id),attendanceDate?'&date='+encodeURIComponent(attendanceDate):'')):
      kind==='student'&&id?studentPage(await read('students/'+encodeURIComponent(id))):
      kind==='faculty'?id?facultyPage(await read('faculty/'+encodeURIComponent(id))):facultyIndex(await read('faculty')):
      kind==='module-controls'?moduleControls(await read('module-controls')):
      kind==='reports'?schoolReport(await read('reports')):home(kind||'home');
    if(version===ticket){
      root.innerHTML=markup;
      if(prefix)for(const link of root.querySelectorAll('a[href^="#"]'))link.setAttribute('href','#'+prefix+link.getAttribute('href').slice(1));
      if(focus==='library'||focus==='transport')root.querySelector('#'+focus)?.scrollIntoView();
    }
  }catch(error){if(version===ticket){root.replaceChildren();status.textContent=error.message}}
}
function parsePaise(raw){
  if(!/^\d{1,10}(\.\d{1,2})?$/.test(raw))throw Error('Enter a positive amount with up to two decimal places.');
  const [whole,cents='']=raw.split('.');
  return Number(whole)*100+Number(cents.padEnd(2,'0'));
}
async function submitSchool(e){
  e.preventDefault();
  const mounted=controller;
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
    if(input.enabled!==undefined)input.enabled=input.enabled==='true';
    if(input.rupees)input.amountPaise=parsePaise(input.rupees);
    const documentUpload=action==='document-student'||action==='document-faculty';
    if(documentUpload){
      if(!input.file?.size||input.file.size>2097152)throw Error('Choose a PDF file up to 2 MB.');
      const bytes=new Uint8Array(await input.file.arrayBuffer());
      let binary='';
      for(let offset=0;offset<bytes.length;offset+=16384)binary+=String.fromCharCode(...bytes.subarray(offset,offset+16384));
      input.content=btoa(binary);
      delete input.file;
    }
    const details=Object.fromEntries(Object.entries(input).filter(([key])=>key.startsWith('detail-')).map(([key,value])=>[key.slice(7),value]));
    for(const key of Object.keys(details))delete input['detail-'+key];
    if(Object.keys(details).length)input.details=details;
    if(action==='attendance')input.records=Object.entries(input).filter(([key])=>key.startsWith('mark-')).map(([key,mark])=>({id:key.slice(5),mark}));
    const signature=JSON.stringify(input);
    if(form.dataset.signature!==signature){form.dataset.requestId=crypto.randomUUID();form.dataset.signature=signature}
    const result=await api('/api/school/'+(documentUpload?'documents':'commands')+scope,{method:'POST',body:{...input,action,requestId:form.dataset.requestId}});
    if(mounted?.signal.aborted)return;
    status.textContent='Saved.';
    if(action==='student'&&location.hash!=='#'+prefix+'student/'+result.id)location.hash=prefix+'student/'+result.id;
    else if(action==='faculty-profile'&&location.hash!=='#'+prefix+'faculty/'+result.id)location.hash=prefix+'faculty/'+result.id;
    else await render();
  }catch(error){if(!mounted?.signal.aborted)status.textContent=error.message}
  finally{button.disabled=false}
}
export function unmountSchool(){
  controller?.abort();
  controller=undefined;
  ticket++;
}
export async function mountSchool({element,statusElement,schoolScope,hashPrefix='',route,standalone=false}){
  unmountSchool();
  root=element;
  status=statusElement;
  prefix=hashPrefix;
  routeOverride=route;
  attendanceDate='';
  scope='?institution='+encodeURIComponent(schoolScope.institution??'')+'&campus='+encodeURIComponent(schoolScope.campus??'');
  controller=new AbortController();
  root.addEventListener('submit',submitSchool,{signal:controller.signal});
  if(standalone)window.addEventListener('hashchange',()=>{attendanceDate='';render()},{signal:controller.signal});
  await render();
}
const standalone=document.querySelector('#school-view');
if(standalone){
  const params=new URLSearchParams(location.search);
  await mountSchool({element:standalone,statusElement:document.querySelector('#school-status'),
    schoolScope:{institution:params.get('institution'),campus:params.get('campus')},standalone:true});
}
