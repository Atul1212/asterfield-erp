import {esc} from './ui.mjs';
import {classes,classLabel} from './school-catalog.mjs';
import {periodLine} from './school-console.mjs';

const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(value/100);
const field=(name,label,value='',type='text',required=true)=>`<label>${label}<input class="control" name="${name}" type="${type}" value="${esc(value??'')}" maxlength="${type==='email'?160:120}" ${required?'required':''}></label>`;
const moneyField=()=>`<label>Amount in ₹<input class="control" name="amount" inputmode="decimal" pattern="[0-9]+(\\.[0-9]{1,2})?" required placeholder="12500.00"></label>`;
const button=text=>`<button class="button primary" type="submit">${text}</button>`;
const statusSelect=current=>`<label>Status<select class="control" name="status">${['Pending','Enrolled','Leave','Withdrawn','Graduated'].map(s=>`<option value="${s}" ${s===current?'selected':''}>${s}</option>`).join('')}</select></label>`;
const classPlacement=e=>e?classLabel(e.grade)+' · Section '+e.section+' · Roll '+e.roll+' · '+e.year:'Class and section pending';
export const sectionOptions=(sections,current)=>sections.map(s=>`<option value="${s.id}" ${s.id===current?'selected':''}>${esc(classLabel(s.grade)+' · '+s.section+' · '+s.year+' · '+s.campus)}</option>`).join('');
function profileForm(sections,row,enrolment,admission){
  const existing=Boolean(row?.id);
  const profile=row??admission;
  return `<form data-op="student-save" data-id="${esc(row?.id||'')}" data-revision="${row?.revision||0}" class="student-form">
    ${field('name','Full name',profile?.name)}${field('email','Email',profile?.email,'email')}
    ${field('mobile','Mobile with +91',row?.mobile)}${statusSelect(row?.status||(admission?'Enrolled':'Pending'))}
    ${admission?`<input type="hidden" name="admissionReference" value="${esc(admission.reference)}"><p>Admission enquiry ${esc(admission.reference)} · ${esc(classLabel(admission.grade))}</p>`:''}
    ${field('campus','Campus',row?.campus||'Main campus')}
    <input name="department" type="hidden" value="${esc(row?.department??'')}"><input name="programme" type="hidden" value="${esc(row?.programme??'')}">
    <label>Class and section<select class="control" name="schoolSection" ${admission?'required':''}><option value="">Choose class and section</option>${sectionOptions(admission?sections.filter(s=>s.grade===admission.grade):sections,enrolment?.id)}</select></label>
    <label>Roll number<input class="control" type="number" min="1" max="9999" name="rollNumber" value="${esc(enrolment?.roll??'')}"></label>
    ${field('admissionDate','Admission date',row?.admission_date,'date',false)}
    ${field('guardianName','Guardian name',row?.guardian_name,'text',false)}
    ${field('guardianMobile','Guardian mobile with +91',row?.guardian_mobile,'text',false)}
    ${button(existing?'Save profile':'Create student')}</form>`;
}
export function studentDirectory(students,sections,admission,canEdit=true){
  return `<section class="student-page"><div class="student-heading"><div><p>STUDENT INFORMATION SYSTEM</p><h1>Student records</h1><span>${students.length} profiles in the local register</span></div></div>
    <div class="student-layout"><section class="desk-card"><header><h2>Find a student</h2></header>
      <label class="student-search">Search name, ID or class<input class="control" type="search" data-student-search placeholder="Try Class 8"></label>
      <div class="student-results">${students.map(row=>`<a href="#student-${esc(row.id)}" data-student-row data-search="${esc((row.name+' '+row.id+' '+classPlacement(row.enrolment)).toLowerCase())}">
        <strong>${esc(row.name)}</strong><span>${esc(row.id)} · ${esc(row.status)} · ${esc(classPlacement(row.enrolment))}</span><b>↗</b></a>`).join('')||'<p>No student profiles yet.</p>'}</div>
      <p class="muted" data-student-count>${students.length} students</p></section>
      ${canEdit?`<section class="desk-card"><header><h2>School admission</h2></header><p class="muted">Capture the student and guardian details. Select the academic year and class section, then enter a roll number within that section.</p>
      ${profileForm(sections,undefined,undefined,admission)}
      <details class="feature-details"><summary>Add a school section</summary><form data-op="school-section" class="student-form">
      ${field('year','Academic year (YYYY-YY)',sections[0]?.year)}${field('campus','Campus','Main campus')}
      <label>Class<select name="grade" class="control">${classes.map(([id,title])=>`<option value="${esc(id)}">${esc(title)}</option>`).join('')}</select></label>
      ${field('section','Section code')}${button('Add section')}</form></details></section>`:''}</div></section>`;
}
export function studentDetail(data,{canEdit=true,canReadFees=true,canWriteFees=true,attachments=''}={}){
  const {profile:p,invoices,totals,history,enrolments,sections,attendance,admissionReference,academics}=data;
  const due=invoices.filter(row=>row.balance>0).length;
  return `<div class="student-page"><a class="back-crumb" href="#students">← Student records</a>
    <div class="student-heading"><div><p>${esc(p.id)} · ${esc(p.status)}</p><h1>${esc(p.name)}</h1>
      <span>${esc(classPlacement(enrolments[0]))} · ${esc(p.campus)}</span>
      ${data.schoolLinks?.length?'<p>'+data.schoolLinks.map(row=>'<a href="#school/student/'+esc(row.postgres_id)+'">View verified School workspace link</a>').join(' · ')+'</p>':''}</div>
      <div><small>Profile revision ${p.revision}</small><small>Updated ${esc(p.updated)}</small></div></div>
    ${canReadFees?`<div class="student-kpis"><div><span>Total assigned</span><strong>${money(totals.charged)}</strong></div>
      <div><span>Paid</span><strong>${money(totals.paid)}</strong></div>
      <div><span>Remaining</span><strong>${money(totals.balance)}</strong><small>${due} open ${due===1?'invoice':'invoices'}</small></div></div>`:''}
    <div class="student-layout">${canReadFees?`<section class="desk-card"><header><h2>Fee structure and payment history</h2></header>
      <p class="muted">Local demo ledger. New payments are entered manually; no bank or gateway verification occurs here. Seeded charge categories are illustrative.</p>
      ${invoices.map(row=>`<article class="student-invoice"><header><div><h3>${esc(row.title)}</h3><span>${esc(row.id)} · Due ${esc(row.due_on)}</span></div><b>${esc(row.status)}</b></header>
      <div class="invoice-totals"><span>Charged <strong>${money(row.charged)}</strong></span><span>Paid <strong>${money(row.paid)}</strong></span><span>Balance <strong>${money(row.balance)}</strong></span></div>
      <h4>Charges</h4><div class="fee-lines">${row.charges.map(line=>`<div><span>${esc(line.category)} · ${esc(line.label)}</span><b>${money(line.amount_paise)}</b></div>`).join('')||'<p>No charges assigned yet.</p>'}</div>
      ${row.credits?.length?'<h4>Scholarships and credits</h4>'+row.credits.map(c=>'<p>'+esc(c.label)+' · −'+money(c.amount_paise)+'</p>').join(''):''}<h4>Payments</h4><div class="fee-lines">${row.payments.map(payment=>`<div><span>${esc(payment.paid_on)} · ${esc(payment.method)} · ${esc(payment.reference)}</span><b>${money(payment.amount_paise)}</b></div>`).join('')||'<p>No payments recorded.</p>'}</div>
      ${canWriteFees?`<details class="feature-details"><summary>Add charge</summary><form data-op="student-charge" data-invoice="${esc(row.id)}">
        ${field('category','Category')}${field('label','Charge description')}${moneyField()}${button('Assign charge')}</form></details>
      <details class="feature-details"><summary>Record payment</summary><form data-op="student-payment" data-invoice="${esc(row.id)}">
        ${moneyField()}<label>Payment mode<select class="control" name="method">${['UPI','Bank transfer','Card','Cash','Cheque'].map(mode=>`<option>${mode}</option>`).join('')}</select></label>
        ${field('reference','Transaction or receipt reference')}${field('paidOn','Payment date','','date')}${button('Record payment')}</form></details>`:''}
      </article>`).join('')||'<p>No invoices assigned yet.</p>'}
      ${canWriteFees?`<details class="feature-details"><summary>Create invoice</summary><form data-op="student-invoice" data-student="${esc(p.id)}">
        ${field('title','Invoice title')}${field('dueOn','Due date','','date')}${button('Create invoice')}</form></details>`:''}</section>`:''}
      <div><section class="desk-card"><header><h2>Student profile</h2></header>
        <dl class="student-facts"><div><dt>Login ID</dt><dd>${esc(p.login_id||'Not linked')}</dd></div>
        <div><dt>Email</dt><dd>${esc(p.email)}</dd></div><div><dt>Mobile</dt><dd>${esc(p.mobile)}</dd></div>
        <div><dt>Admission date</dt><dd>${esc(p.admission_date||'Not recorded')}</dd></div>
        <div><dt>Enquiry reference</dt><dd>${esc(admissionReference||'Direct admission or demo record')}</dd></div>
        <div><dt>Guardian</dt><dd>${esc(p.guardian_name||'Not recorded')}</dd></div>
        <div><dt>Guardian mobile</dt><dd>${esc(p.guardian_mobile||'Not recorded')}</dd></div></dl>
        ${canEdit?`<details class="feature-details"><summary>Edit profile and class placement</summary>${profileForm(sections,p,enrolments[0])}</details>`:''}</section>
        ${attachments}
        <section class="desk-card"><header><h2>Class history</h2></header><ul>${enrolments.map(e=>`<li>${esc(classPlacement(e))}</li>`).join('')||'<li>Placement pending.</li>'}</ul></section>
        <section class="desk-card"><header><h2>Recent class attendance</h2></header><ul>${attendance.map(a=>`<li>${esc(a.day+' · '+classLabel(a.grade)+' '+a.section+' · '+a.mark)}</li>`).join('')||'<li>Attendance will appear after the class register is saved.</li>'}</ul></section>
        <section class="desk-card"><header><h2>Class timetable</h2></header><ul>${academics.periods.map(p=>`<li>${esc(periodLine(p))}</li>`).join('')||'<li>No periods scheduled for this class.</li>'}</ul></section>
        <section class="desk-card"><header><h2>Assessment marks</h2></header><ul>${academics.marks.map(m=>`<li>${esc(m.year+' · '+classLabel(m.grade)+' '+m.section+' · '+m.term+' · '+m.subject+' · '+m.title+' · '+m.score+'/'+m.maximum)}</li>`).join('')||'<li>No marks recorded.</li>'}</ul></section>
        <section class="desk-card"><header><h2>Profile change history</h2></header>
        <ol class="access-audit">${history.map(h=>`<li>${esc(h.created)} UTC · revision ${JSON.parse(h.after_json).revision} · account ${h.actor_id}</li>`).join('')||'<li>No changes yet.</li>'}</ol></section></div></div></div>`;
}
