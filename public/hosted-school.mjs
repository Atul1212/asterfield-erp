import {api,esc} from './ui.mjs';
import {classLabel,classes} from './school-catalog.mjs';
import {studentGroups,facultyGroups,employmentTypes,facultyStatuses} from './school-profile-fields.mjs';

let root,status,scope='',prefix='',routeOverride,controller,payrollMonth='';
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
const classPicker=sections=>select('sectionId','Class and section',[['','Choose a class and section'],...sections.map(s=>[s.id,placement(s)])],'required');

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
  const student=workspace.roles.includes('student')&&!accounts()&&!parent;
  if(view==='library'||view==='transport'){
    if(!workspace.modules[view].some(role=>enabled('student-records',role)))return '<h1>Access unavailable</h1>';
    return `<h1>${view==='library'?'Library loans':'Transport assignments'}</h1><section class="desk-card"><h2>Choose a student</h2>
      ${list(workspace.students.filter(s=>s.status!=='Pending').map(s=>`<a href="#student/${esc(s.id)}/${view}">${esc(s.name)}</a> · ${esc(
        ['Withdrawn','Graduated'].includes(s.status)?s.status:placement(s))}`),
      'No enrolled students.')}</section>`;
  }
  const enrolled=list(workspace.students.map(s=>`<a href="#student/${esc(s.id)}">${esc(s.name)}</a> · ${esc(placement(s))}`),
    parent?'Ask the school office to link your child.':student?'Ask the school office to link your student record.':'No student profiles available.');
  const sectionList=list(workspace.sections.map(s=>`<a href="#class/${esc(s.id)}">${esc(placement(s))}</a>`),'No class sections available.');
  const next={New:'Reviewing',Reviewing:'Contacted',Contacted:'Closed'};
  const admissions=(enabled('classes','registrar')||enabled('admissions'))?'<section class="desk-card"><h2>'+
    (registrar()?'School admissions and setup':'Admissions queue')+'</h2>'+
    (enabled('classes','registrar')?'<details><summary>Set up academic year</summary>'+
      form('year-setup',field('year','Academic year (YYYY-YY)','text','','required maxlength="7" placeholder="2027-28"')+
      field('codes','Section codes separated by commas','text','A','required maxlength="110"'),'Create PG–12 sections')+
      form('section',field('year','Academic year (YYYY-YY)','text','','required')+
      select('grade','Class',classes.map(([id,label])=>[id,label]),'required')+field('code','Section code','text','','required'),'Add one class section')+'</details>':'')+
    (adminPlacement()?'<details><summary>Direct admission</summary>'+admissionForm()+'</details>':'')+workspace.enquiries.map(q=>`<details><summary>${esc(q.name+' · '+classLabel(q.grade)+' · '+q.status)}</summary>
      <p>${esc(q.email+' · '+q.message)}</p>${registrar()&&q.student_id?`<a href="#student/${esc(q.student_id)}">Open admitted student</a>`:''}
      ${list((q.reviews??[]).map(r=>esc(r.status+(r.note?' · '+r.note:''))),'No review history.')}
      ${next[q.status]?form('review',hidden('id',q.id)+hidden('status',next[q.status])+
        field('note',q.status==='Contacted'?'Closure reason':'Review note','text','','maxlength="300"'+(q.status==='Contacted'?' required':'')),
        'Move to '+next[q.status]):''}${q.status==='Contacted'&&adminPlacement()&&enabled('admissions','registrar')?admissionForm(q):''}</details>`).join('')+'</section>':'';
  return `<h1>School workspace</h1>${registrar()?'<p><a href="#module-controls">Department module controls →</a></p>':''}
    ${enabled('payroll')?'<p><a href="#payroll">Payroll register →</a></p>':
      enabled('faculty-records','faculty')?'<p><a href="#payroll">My paid salary records →</a></p>':''}
    ${['library','transport'].filter(name=>workspace.modules[name].some(role=>enabled('student-records',role))).map(name=>
      '<p><a href="#'+name+'">'+(name==='library'?'Library loans':'Transport assignments')+' →</a></p>').join('')}
    ${enabled('faculty-records')?'<p><a href="#faculty">'+(registrar()?'Faculty directory and joining records':'My faculty profile')+' →</a></p>':''}<div class="student-layout">
    ${['home','classes'].includes(view)&&(enabled('classes','registrar')||enabled('classes','faculty'))?'<section class="desk-card"><h2>Class sections</h2>'+sectionList+'</section>':''}
    ${['home','students'].includes(view)&&enabled('student-records')&&(parent||student||accounts())?'<section class="desk-card"><h2>'+
      (parent?'My children':student?'My student record':'Students')+'</h2>'+enrolled+'</section>':''}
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
const roleName={registrar:'Administration',faculty:'Teacher',accounts:'Accounts',parent:'Parent',student:'Student',
  admissions:'Admissions Desk',librarian:'Library Desk',transport:'Transport Desk',payroll:'Payroll Desk'};
function moduleControls({departments,assignments,roles}){
  const expanded=new Set([...root.querySelectorAll('details[data-department][open]')].map(el=>el.dataset.department));
  const cards=departments.map(dept=>{
    const target=hidden('departmentId',dept.id);
    const eligible=assignments.filter(a=>a.role===dept.role);
    return `<details data-department="${esc(dept.id)}" ${expanded.has(dept.id)?'open':''}><summary>${esc(dept.name)} · ${esc(roleName[dept.role])}</summary>
    <ul>${dept.modules.map(m=>`<li><strong>${esc(m.label)}</strong> · ${m.enabled?'On':'Off'}${m.baselineBlocked?' · Disabled for this role':''}
      ${form('module-toggle',target+hidden('module',m.id)+hidden('enabled',!m.enabled),m.enabled?'Turn off':'Turn on')}</li>`).join('')}</ul>
    <h3>Assigned accounts</h3>${list(eligible.filter(a=>a.department_id===dept.id).map(a=>esc(a.subject)),'No active accounts in this department.')}
    ${eligible.length?form('department-member',target+select('accountId','Move account to this department',eligible.map(a=>[a.account_id,a.subject]),'required'),'Assign account'):''}</details>`;
  }).join('');
  return `<h1>Department module controls</h1><p>Switch access on or off for a department. Class and child assignments still apply.</p>
  <div class="student-layout"><section class="desk-card"><h2>Departments</h2>${cards}</section>
  <section class="desk-card"><h2>Add a department</h2>${form('department',field('name','Department name','text','','required')+
    select('role','Access role',roles.map(r=>[r,roleName[r]]),'required'),'Create department')}</section></div>`;
}
function accessPanel(action,id,key,person,entries){
  const assigned=entries.filter(a=>a.assigned);
  const candidates=action==='student-access'&&assigned.length?[]:entries.filter(a=>!a.assigned);
  const choices=(accounts,grant)=>form(action,hidden(key,id)+hidden('grant',grant)+
    select('accountId',person+' account',[['','Choose an account'],...accounts.map(a=>[a.id,a.name])],'required'),
    grant?'Grant '+person.toLowerCase()+' access':'Revoke '+person.toLowerCase()+' access');
  return list(assigned.map(a=>esc(a.name)),'No active '+person.toLowerCase()+' linked.')+
    (candidates.length?choices(candidates,true):'')+(assigned.length?choices(assigned,false):'')+
    (!entries.length?'<p>Ask identity administration to activate the matching campus role.</p>':'');
}
function timetableEdit(section,subjects,periods,resources){
  const scoped=hidden('sectionId',section.id);
  const choose=(name,label,choices,selected)=>`<label>${label}<select name="${name}" required>${options([['','Choose'],...choices],selected)}</select></label>`;
  const periodForm=p=>form('period',scoped+(p?hidden('id',p.id)+hidden('revision',p.revision)+hidden('subjectId',p.subject_id):
    choose('subjectId','Subject',subjects.map(s=>[s.id,s.code+' · '+s.title])))+
    choose('day','Weekday',weekdays.map((d,i)=>[String(i+1),d]),p?String(p.day):'')+
    field('starts','Starts','time',p?.starts.slice(0,5),'required')+field('ends','Ends','time',p?.ends.slice(0,5),'required')+
    choose('facultyId','Assigned teacher',resources.teachers.map(t=>[t.id,t.name+' · '+t.employee_code]),p?.faculty_id)+
    choose('roomId','Campus room',resources.rooms.map(r=>[r.id,r.code+' · '+r.name]),p?.room_id),
    p?'Save linked period':'Add period');
  const room=form('room',field('code','Room code','text','','required maxlength="12"')+
    field('name','Room name','text','','required maxlength="80"'),'Create room');
  return `<details><summary>Manage rooms</summary>${list(resources.rooms.map(r=>esc(r.code+' · '+r.name)),'No campus rooms.')}${room}</details>
    ${subjects.length&&resources.teachers.length&&resources.rooms.length?
      '<details><summary>Add timetable period</summary>'+periodForm()+'</details>'+periods.map(p=>
        '<details><summary>'+esc((p.faculty_id?'Edit period':'Link legacy period')+' · '+weekdays[p.day-1]+' '+p.starts.slice(0,5)+' · '+p.subject)+'</summary>'+periodForm(p)+'</details>').join(''):
      '<p>Add a subject and room, and link an active faculty profile to a teacher account assigned to this section.</p>'}`;
}
function classPage({section,roster,subjects,periods,assessments,teachers,resources,attendanceRevision,canTakeAttendance,canAssess,canEditClass}){
  const id=section.id;
  const scoped=hidden('sectionId',id);
  const subject=select('subjectId','Subject',subjects.map(s=>[s.id,s.code+' · '+s.title]),'required');
  const markOptions=['','Present','Absent','Late','Excused'].map(value=>[value,value||'Choose mark']);
  const attendance=attendanceDate&&roster.length?form('attendance',scoped+hidden('day',attendanceDate)+
    hidden('attendanceRevision',attendanceRevision)+
    roster.map(r=>`<label>${esc(r.roll+' · '+r.name)}<select name="mark-${esc(r.id)}" required>${options(markOptions,r.mark??'')}</select></label>`).join('')+
    (attendanceRevision?field('correctionReason','Reason when changing saved marks','text','','maxlength="300"'):''),'Save attendance'):'';
  const results=assessments.map(a=>{
    const target=scoped+hidden('assessmentId',a.id);
    return `<details><summary>${esc([a.term,a.subject,a.title,a.held_on,a.published_at?'Published':'Draft'].filter(Boolean).join(' · '))}</summary>
      ${list(a.marks.map(m=>esc(m.name+' · '+m.score+'/'+a.maximum)),'No marks recorded.')}
      ${!a.published_at&&a.eligible.length?form('marks',target+select('studentId','Student',a.eligible.map(r=>[r.id,r.name]),'required')+
        field('score','Score','number','','required min="0" max="'+a.maximum+'"'),'Save mark'):''}
      ${canEditClass&&enabled('assessments','registrar')&&a.marks.length?form(a.published_at?'reopen-assessment':'publish-assessment',target+
        field('reason','Review reason','text','','required maxlength="300"'),a.published_at?'Reopen results':'Publish results'):''}</details>`;
  }).join('');
  return `<h1>${esc(placement(section))}</h1><div class="student-layout">
    <section class="desk-card"><h2>${canTakeAttendance?'Attendance and roster':'Class roster'}</h2>${canTakeAttendance?`<form data-date>${field('day','Date','date',attendanceDate||dateNow(),'required')}${button('Load roster')}</form>`:''}
    ${attendance||list(roster.map(r=>esc(r.roll+' · '+r.name)),'No enrolled students.')}</section>
    <section class="desk-card"><h2>Subjects and timetable</h2>${list(subjects.map(s=>esc(s.code+' · '+s.title)),'No subjects added.')}${timetable(periods)}
      ${canEditClass?'<details><summary>Add subject</summary>'+form('subject',scoped+field('code','Subject code','text','','required')+
      field('title','Subject name','text','','required'),'Add subject')+'</details>'+(resources?timetableEdit(section,subjects,periods,resources):''):''}</section>
    ${canAssess?`<section class="desk-card"><h2>Assessments and marks</h2>${results||'<p>No assessments yet.</p>'}
      <details><summary>Create assessment</summary>
      ${form('assessment',scoped+subject+field('term','Term','text','','required')+field('title','Assessment title','text','','required')+
      field('heldOn','Assessment date','date',dateNow(),'required')+
      field('maximum','Maximum marks','number','','required min="1" max="1000"'),'Create assessment')}
      </details></section>`:''}
    ${teachers?'<section class="desk-card"><h2>Assigned teachers</h2>'+accessPanel('teacher',id,'sectionId','Teacher',teachers)+'</section>':''}</div>`;
}
function studentServices(student,services,serviceAccess=[]){
  return serviceAccess.map(name=>{
    const loan=name==='library',title=loan?'Library loans':'Transport assignments',owner=hidden('studentId',student.id);
    return `<section class="desk-card" id="${name}"><h2>${title}</h2>${list(services.filter(s=>s.service===name).map(s=>
      `<strong>${esc(s.label)}</strong> · ${esc([s.reference,s.started_on,s.due_on?'Due '+s.due_on:'',s.closed_on?'Closed '+s.closed_on:'Open'].filter(Boolean).join(' · '))}
      ${s.closed_on?'':form(name+'-close',owner+hidden('id',s.id)+field('closedOn',loan?'Return date':'End date','date',dateNow(),'required'),loan?'Return copy':'End assignment')}`),'No records.')}
      ${student.status==='Enrolled'?'<details><summary>'+(loan?'Issue a copy':'Assign a route')+'</summary>'+form(name+'-open',owner+
      field('reference',loan?'Copy barcode':'Route or stop code','text','','required maxlength="80"')+
      field('label',loan?'Book title':'Route and stop','text','','required maxlength="120"')+
      field('startedOn','Start date','date',dateNow(),'required')+(loan?field('dueOn','Due date','date','','required'):''),'Save assignment')+'</details>':''}</section>`;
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
function studentPage({student:s,enrolments,currentPlacement,exit,attendance,marks,periods,invoices,services,serviceAccess,documents,access,canViewTimetable,canViewAttendance,canViewMarks,canViewFees}){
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
  return `<h1>${esc(s.name)}</h1><p>${esc(exit?exit.outcome+' · '+exit.effective_on:placement(currentPlacement)+' · '+s.status)}</p><div class="student-layout">
  ${canViewTimetable?`<section class="desk-card"><h2>Class history and timetable</h2>${list(enrolments.map(p=>esc(placement(p)+' · From '+p.starts_on+(p.ends_before?' · Until '+p.ends_before+' (exclusive)':''))),'Placement pending.')}${timetable(periods)}
    ${adminPlacement()&&s.status==='Enrolled'?placementApproval(s,enrolments):''}</section>`:''}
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
    ${adminPlacement()&&enrolments.length?`<section class="desk-card"><h2>Withdrawal and graduation</h2>
      ${exit?'<p>'+esc([exit.outcome,exit.effective_on,exit.reason].filter(Boolean).join(' · '))+'</p>':
      ['Enrolled','Leave'].includes(s.status)?'<details><summary>Approve student exit</summary>'+
      form('student-exit',hidden('studentId',s.id)+hidden('revision',s.revision)+
      select('outcome','Outcome',[['','Choose an outcome'],['Withdrawn','Withdrawal'],['Graduated','Graduation (Class 12)']],'required')+
      field('effectiveOn','First day off the roster','date',dateNow(),'required')+
      field('reason','Approval reason','text','','required maxlength="300"'),'Approve exit')+'</details>':'<p>Student record is closed.</p>'}</section>`:''}
    ${enabled('documents','registrar')&&s.admission_details?documentPanel('document-student','studentId',s.id,documents):''}
    ${studentServices(s,services,serviceAccess)}
    ${access?'<section class="desk-card"><h2>Parent access</h2>'+accessPanel('parent',s.id,'studentId','Parent',access.parents)+'</section>'+
    '<section class="desk-card"><h2>Student login</h2>'+accessPanel('student-access',s.id,'studentId','Student',access.students)+'</section>':''}</div>`;
}

function schoolReport({asOf,year,sections,services}){
  return `<h1>School reports</h1><p>${esc(year+' · '+asOf)}</p><div class="student-layout">
    <section class="desk-card"><h2>Current enrolment by section</h2>${list(sections.map(s=>esc(classLabel(s.grade)+' '+s.code+' · '+s.enrolled)),'No active sections.')}</section>
    <section class="desk-card"><h2>Open service assignments</h2>${list(services.map(s=>esc((s.service==='library'?'Library loans':'Transport assignments')+' · '+s.active)),'No open assignments.')}</section></div>`;
}

function payrollPage({month,records,employees,canDraft,canApprove,canPay}){
  const asRupees=value=>value===undefined?'':(Number(value)/100).toFixed(2);
  const amount=(name,label,value,min)=>field(name,label,'number',asRupees(value),'required min="'+min+'" step="0.01"');
  const draft=entry=>form('payroll-draft',hidden('month',month)+(entry?
    hidden('id',entry.id)+hidden('revision',entry.revision)+hidden('facultyId',entry.faculty_id):
    select('facultyId','Employee',[['','Choose employee'],...employees.map(e=>[e.id,e.name+' · '+e.employee_code])],'required'))+
    amount('basicRupees','Basic salary (₹)',entry?.basic_paise,0.01)+
    amount('allowanceRupees','Allowances (₹)',entry?.allowance_paise??0,0)+
    amount('deductionRupees','Deductions (₹)',entry?.deduction_paise??0,0)+
    field('memo','Calculation note','text',entry?.memo,'required maxlength="300"'),entry?'Update draft':'Save draft');
  const items=records.map(row=>{
    const target=hidden('id',row.id)+hidden('revision',row.revision);
    return `<details><summary>${esc(row.employee_name+' · '+row.employee_code+' · '+(row.paid_on?'Paid':row.approved_at?'Approved':'Draft')+
      ' · '+rupees(BigInt(row.net_paise)))}</summary>
      <p>${esc('Basic '+rupees(BigInt(row.basic_paise))+' · Allowances '+rupees(BigInt(row.allowance_paise))+
        ' · Deductions '+rupees(BigInt(row.deduction_paise)))}</p>
      ${row.memo?'<p>'+esc(row.memo)+'</p>':''}
      ${row.paid_on?'<p>'+esc('Paid '+row.paid_on+(row.payment_ref?' · '+row.payment_ref:''))+'</p>':''}
      ${canDraft&&!row.approved_at?draft(row):''}
      ${canApprove&&!row.approved_at&&!row.own_draft?form('payroll-approve',target,'Approve payroll entry'):''}
      ${canPay&&row.approved_at&&!row.paid_on&&!row.own_draft&&!row.own_approval?form('payroll-paid',target+
        field('paidOn','Bank payment date','date',dateNow(),'required')+
        field('paymentRef','Bank payment reference','text','','required maxlength="100"'),'Record completed payment'):''}</details>`;
  }).join('');
  return `<h1>${canDraft||canApprove||canPay?'Payroll register':'My paid salary records'}</h1>
    <form data-payroll-month>${field('month','Payroll month','month',month,'required')}${button('Load month')}</form>
    <div class="student-layout"><section class="desk-card"><h2>Salary entries</h2>${items||'<p>No entries for this month.</p>'}</section>
    ${canDraft?'<section class="desk-card"><h2>Prepare salary</h2><p>Enter the approved salary components and deductions from the payroll worksheet.</p>'+
      (employees.length?draft():'<p>No eligible employees for this month.</p>')+'</section>':''}</div>`;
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
      kind==='reports'?schoolReport(await read('reports')):
      kind==='payroll'?payrollPage(await read('payroll',payrollMonth?'&month='+encodeURIComponent(payrollMonth):'')):home(kind||'home');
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
  if(form.hasAttribute('data-payroll-month')){payrollMonth=input.month;status.textContent='';await render();return}
  const action=form.dataset.command;
  const button=form.querySelector('button[type=submit]');
  button.disabled=true;
  try{
    for(const field of ['roll','revision','maximum','score','attendanceRevision'])if(input[field]!==undefined)input[field]=Number(input[field]);
    if(action==='period')input.day=Number(input.day);
    if(input.grant!==undefined)input.grant=input.grant==='true';
    if(input.enabled!==undefined)input.enabled=input.enabled==='true';
    if(input.rupees)input.amountPaise=parsePaise(input.rupees);
    if(action==='payroll-draft')for(const part of ['basic','allowance','deduction']){
      input[part+'Paise']=parsePaise(input[part+'Rupees']);
      delete input[part+'Rupees'];
    }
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
  payrollMonth='';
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
