import {esc} from './ui.mjs';
import {facultyGroups,employmentTypes,facultyStatuses} from './school-profile-fields.mjs';

const pay=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(value/100);
const localDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date());
const opt=(value,label,selected)=>`<option value="${esc(value)}"${selected===value?' selected':''}>${esc(label)}</option>`;
const btn=(label,style='outline')=>`<button class="button ${style}">${label}</button>`;
const input=(name,label,value='',attrs='')=>`<label>${esc(label)}<input class="control" name="${esc(name)}" value="${esc(value??'')}" ${attrs}></label>`;
const select=(name,label,values,current)=>`<label>${esc(label)}<select class="control" name="${name}">${values.map(value=>opt(value,value,current)).join('')}</select></label>`;
const hidden=(name,value)=>`<input type="hidden" name="${name}" value="${esc(value)}">`;
const card=(heading,contents)=>`<section class="desk-card"><header><h2>${heading}</h2></header>${contents}</section>`;
const disclosure=(label,contents)=>`<details class="feature-details"><summary>${label}</summary>${contents}</details>`;
const dataForm=(op,id,contents)=>`<form data-op="${op}" data-faculty="${esc(id)}">${contents}</form>`;
const list=items=>'<ul class="access-audit">'+items.map(html=>'<li>'+html+'</li>').join('')+'</ul>';
const facts=entries=>'<dl class="student-facts">'+entries.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value||'—')+'</dd></div>').join('')+'</dl>';

export function facultyDirectory(employees,admin){
  return `<div class="student-page"><div class="student-heading"><div><p>Module 14</p><h1>Faculty &amp; staff</h1>
    <span>Profiles, attendance, leave and salary</span></div></div>
    ${card('Staff directory',(admin?'<p><a href="/register.html#14">Add an employee in the payroll register →</a></p>':'')+
      (employees.length?list(employees.map(person=>`<a href="#faculty-hr/${encodeURIComponent(person.id)}">${esc(person.title)}</a> ·
        ${esc(person.designation??'Staff')} · ${esc(person.employeeCode??'Profile setup pending')}`)):'<p>No staff records assigned.</p>'))}</div>`;
}

function profileEditor(id,p,accounts){
  const details=facultyGroups.map(([group,fields])=>disclosure(esc(group),fields.map(({key,label,type,options})=>{
    const name='detail-'+key,value=p.details?.[key]??'';
    if(type==='choice')return select(name,label,['',...options],value);
    if(type==='area')return `<label>${esc(label)}<textarea name="${name}" class="control" maxlength="1000">${esc(value)}</textarea></label>`;
    const attrs={date:'type="date"',email:'type="email" maxlength="160"',phone:'type="tel" pattern="[+]91[0-9]{10}" placeholder="+919876543210"',
      pin:'inputmode="numeric" pattern="[1-9][0-9]{5}"',year:'inputmode="numeric" pattern="[0-9]{4}"',years:'inputmode="numeric" pattern="[0-9]{1,2}"'};
    return input(name,label,value,attrs[type]??'maxlength="150"');
  }).join(''))).join('');
  return dataForm('hr-profile',id,hidden('revision',p.revision??0)+
    input('employeeCode','Employee code',p.employee_code,'required maxlength="24"')+
    input('workEmail','Work email',p.work_email,'required type="email" maxlength="160"')+
    input('mobile','Mobile (+91 and ten digits)',p.mobile,'required type="tel" pattern="[+]91[0-9]{10}" placeholder="+919876543210"')+
    input('department','Department',p.department,'required maxlength="100"')+
    input('joinedOn','Joining date',p.joined_on,'required type="date" max="'+localDay()+'"')+
    select('employmentType','Employment type',employmentTypes,p.employment_type)+
    select('status','Employment status',facultyStatuses,p.status)+
    input('annualLeave','Annual paid leave days',p.annual_leave??24,'required type="number" min="0" max="366"')+
    `<label>Linked staff login<select class="control" name="accountId">${opt('','Link later',String(p.account_id??''))}${
      accounts.map(account=>opt(String(account.id),account.username,String(p.account_id??''))).join('')}</select>
      <small>Assign staff self-service access in Access management before linking.</small></label>`+
    details+btn('Save faculty profile','primary'));
}

function attendanceCard(data){
  const {employee:{id},summary,attendance,attendanceHistory,policy,period,profile}=data;
  const today=localDay(), options=['Present','Absent','Late','Half day','Remote'];
  const showDay=(day,row)=>{
    const date=row?hidden('day',day):input('day','Date',day,'required type="date" min="'+esc(profile?.joined_on??'')+
      '" max="'+today+'"');
    return dataForm('hr-attendance',id,date+hidden('revision',row?.revision??0)+select('status','Attendance',options,row?.status)+
      (row?input('reason','Reason for correction','','required maxlength="300"'):'')+btn(row?'Save correction':'Mark attendance'));
  };
  return card('Work attendance',`<div class="student-kpis">${Object.entries(summary).map(([label,count])=>
    '<div><span>'+esc(label)+'</span><strong>'+count+'</strong></div>').join('')}</div>`+
    (policy.manage?disclosure('Mark a work day',showDay(period===today.slice(0,7)?today:period+'-01')):'')+
    (attendance.length?list(attendance.map(row=>esc(row.day+' · '+row.status)+
      (policy.manage?disclosure('Correct attendance',showDay(row.day,row)):''))):'<p>No work attendance for this month.</p>')+
    (attendanceHistory.length?disclosure('Attendance changes',list(attendanceHistory.map(row=>
      esc(row.day+' · '+(row.previous??'New mark')+' → '+row.next+' · Account '+row.actor_id+(row.reason?' · '+row.reason:''))))):''));
}

function leaveCard(data){
  const {employee:{id},leaveAvailable,leaves,policy}=data;
  const requests=leaves.filter(row=>row.status==='Pending').length;
  const request=policy.manage||policy.self?disclosure('Request leave',dataForm('hr-leave',id,
    select('kind','Leave type',['Casual','Sick','Earned','Unpaid'])+input('startsOn','Start date','','required type="date"')+
    input('endsOn','End date','','required type="date"')+input('reason','Reason','','required maxlength="300"')+btn('Submit leave request'))):'';
  return card('Leave requests',`<p>${leaveAvailable} paid calendar days available this year · ${requests} pending</p>`+request+
    (leaves.length?list(leaves.map(row=>{
      const decisions=[];
      if(row.status==='Pending'&&policy.leaveReview&&row.requested_by!==policy.actor)decisions.push('Approved','Rejected');
      if(row.status==='Pending'&&(row.requested_by===policy.actor||policy.leaveReview))decisions.push('Cancelled');
      return esc(row.kind+' · '+row.starts_on+' to '+row.ends_on+' · '+row.days+' day(s) · '+row.status)+
        '<p>'+esc(row.reason)+(row.decision_note?' · '+esc(row.decision_note):'')+'</p>'+
        (decisions.length?disclosure('Review or cancel',dataForm('hr-leave-decision',id,
          hidden('leaveId',row.id)+hidden('revision',row.revision)+select('status','Decision',decisions)+
          input('reason','Decision note','','required maxlength="300"')+btn('Save leave decision'))):'');
    })):'<p>No leave requests.</p>'));
}

function salaryCard(data){
  const {employee:{id},period,policy,salary}=data;
  const amount=(name,label,value='')=>input(name,label,value,'required inputmode="decimal" pattern="[0-9]+([.][0-9]{1,2})?"');
  const create=policy.prepare&&!salary.some(slip=>!slip.cancelled)?disclosure('Prepare monthly payslip',dataForm('hr-salary',id,
    hidden('period',period)+amount('basicInPaise','Basic salary (₹)')+amount('allowanceInPaise','Allowances (₹)','0')+
    amount('deductionInPaise','Deductions (₹)','0')+btn('Create draft'))):'';
  const actor='Account '+policy.actor;
  return card('Salary &amp; payslips',create+(salary.length?salary.map(slip=>{
    const paid=slip.payment,stage=paid?'Paid':slip.status;
    const advance=!slip.cancelled&&policy.approve&&slip.creator!==actor&&['Draft','Approved'].includes(stage);
    const cancel=!slip.cancelled&&policy.prepare&&(slip.creator===actor||policy.approve)&&['Draft','Approved'].includes(stage);
    const recordPayment=stage==='Posted'&&policy.pay&&!slip.history.some(h=>h.by===actor);
    const data=hidden('id',slip.id)+hidden('revision',slip.revision);
    return `<article class="student-invoice"><header><div><h3>${esc(slip.period)} payslip</h3><span>${esc(slip.id)}</span></div><b>${esc(stage)}</b></header>
      ${facts([['Basic salary',pay(slip.basicInPaise)],['Allowances',pay(slip.allowanceInPaise)],['Deductions',pay(slip.deductionInPaise)],['Net salary',pay(slip.netInPaise)]])}
      ${paid?'<p>Paid on '+esc(paid.paid_on)+' · Reference '+esc(paid.payment_ref)+'</p>':''}
      ${policy.payroll?disclosure('Payslip history',list(slip.history.map(row=>esc(row.status+' · '+row.by+' · '+row.at.slice(0,10)+(row.reason?' · '+row.reason:''))))):''}
      ${advance?dataForm('hr-salary',id,data+btn(stage==='Draft'?'Approve payslip':'Post to payroll')):''}
      ${cancel?disclosure('Cancel payslip',dataForm('hr-salary',id,data+hidden('cancel','true')+
        input('reason','Cancellation reason','','required maxlength="160"')+btn('Cancel payslip'))):''}
      ${recordPayment?disclosure('Record completed bank payment',dataForm('hr-salary-payment',id,hidden('documentId',slip.id)+
        input('paidOn','Payment date',localDay(),'required type="date" max="'+localDay()+'"')+
        input('reference','Bank payment reference','','required maxlength="100"')+btn('Save payment evidence'))):''}</article>`;
  }).join(''):'<p>No payslips available for this month.</p>'));
}

export function facultyDetail(data,attachments=''){
  const {employee:{id,title,designation},profile,policy,period,configured,accounts}=data;
  return `<div class="student-page"><a href="#faculty-hr" class="back-crumb">← Staff directory</a>
    <div class="student-heading"><div><p>${esc(profile?.employee_code??id)}</p><h1>${esc(title)}</h1>
      <span>${esc(designation??'Staff')}${profile?' · '+esc(profile.department+' · '+profile.status):''}</span></div></div>
    ${dataForm('hr-month',id,input('month','Reporting month',period,'required type="month"')+btn('Load month'))}
    <div class="student-layout"><div>
    ${configured?attendanceCard(data):''}
    ${configured&&(policy.manage||policy.self||policy.leaveReview)?leaveCard(data):''}
    ${policy.payroll||policy.self?salaryCard(data):''}</div><div>
    ${card('Employment profile',(profile?facts([['Work email',profile.work_email],['Mobile',profile.mobile],
      ['Joined',profile.joined_on],['Employment type',profile.employment_type],['Status',profile.status]]):configured?'':'<p>Save the employment profile to enable document storage, leave and attendance.</p>')+
      (profile?facultyGroups.map(([group,fields])=>{
        const values=fields.filter(field=>profile.details?.[field.key]).map(field=>[field.label,profile.details[field.key]]);
        return values.length?disclosure(esc(group),facts(values)):'';
      }).join(''):'')+
      (policy.manage?disclosure(profile?'Edit profile and login':'Set up employee profile',profileEditor(id,profile??{},accounts)):'')).trim()}
    ${attachments}</div></div></div>`;
}
