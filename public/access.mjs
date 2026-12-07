import {checkRequest} from './module-workflows.mjs';
import {wireOverview} from './overview-interactions.mjs';
import {openOfficeSearch} from './office-search.mjs';
import {workbench,panes,visibleRecords,recordRows,csvReport} from './office-workbench.mjs';
import {loadOfficeSnapshot,officeWorkRepository} from './office-data.mjs';
import {moduleChart} from './module-charts.mjs';
import {api,esc} from './ui.mjs';
import {overview,moduleFlow,moduleGroups,directoryScreen,recordScreen,contactKey,validContact} from './campus-overview.mjs';
import {contentConsole} from './content-console.mjs';
import {studentDirectory,studentDetail,sectionOptions} from './student-console.mjs';
import {shell,loginShell} from './campus-shell.mjs';
import {mountSchool,unmountSchool} from './hosted-school.mjs';
import {classLabel} from './school-catalog.mjs';
import {classWorkspace} from './school-console.mjs';
import {facultyDirectory,facultyDetail} from './faculty-console.mjs';
import {documentPanel,documentsUrl} from './person-documents.mjs';

const view=document.querySelector('#access-view');
const status=document.querySelector('#access-status');
let user=null,catalog={},mode='login',challenge,management,section='overview',snapshotData,week='current',renderVersion=0,stamp=new Date().toISOString().slice(0,10);
wireOverview(view,()=>snapshotData.snapshot,value=>{week=value;});
let workRepo,workAccount,railCatalog,previousRailRoute,schoolSection='',admissionDraft;
let hrMonth='';
let railState={showTree:true,openGroups:new Set(['grid'])};
const titles={login:'Sign in',signup:'Request an account',forgot:'Forgot password',verify:'Verify your OTP',password:'Change password'};
const nameField='<label>Username<input class="control" name="username" required minlength="3" maxlength="40" pattern="[A-Za-z0-9][A-Za-z0-9._\\-]{2,39}" title="Start with a letter or digit. Use 3 to 40 letters, digits, dots, underscores or hyphens." autocomplete="username"></label>';
const passwordField=(label,name='password',autocomplete='current-password')=>`<label>${label}<input class="control" type="password" name="${name}" required minlength="12" maxlength="128" autocomplete="${autocomplete}"></label>`;
const button=(label,className='primary')=>`<button type="submit" class="button ${className}">${label}</button>`;
const option=(value,text,selected=false)=>`<option value="${esc(value)}"${selected?' selected':''}>${esc(text)}</option>`;
const tiles=(items,checked)=>items.map(([key,label])=>`<label><input type="checkbox" name="selection" value="${esc(key)}"${checked.includes(key)?' checked':''}> ${esc(label)}</label>`).join('');
const post=(path,body)=>api('/api/access/'+path,{method:'POST',body});
const notify=message=>{status.textContent=message;};
const allowed=key=>user?.permissions.includes(key);
function authForm(){
  const fields={
    login:nameField+passwordField('Password'),
    signup:nameField+passwordField('Choose a password','password','new-password'),
    forgot:nameField,
    verify:'<label>Local verification code<input class="control" name="code" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6"></label>',
    password:passwordField('Current password')+passwordField('New password','next','new-password')
  };
  view.innerHTML=loginShell(`<section class="panel access-card"><p class="eyebrow"><span></span> LOCAL WORKSPACE</p><h1>${titles[mode]}</h1>
    <p class="muted">${({login:'Sign in with the username and password for your approved account.',signup:'Your request stays pending until the Super Admin reviews it and assigns permissions.',forgot:'Ask the Super Admin to verify your identity and issue a temporary password.',verify:'Use 112233 for this local test.',password:'Choose a new password. You’ll sign in again after saving.'})[mode]}</p>
    <form data-op="${mode}">${fields[mode]}${button(titles[mode])}</form>
    <div class="access-actions">${user?(user.mustChange?'':'<button class="text-button" data-mode="login">Back to workspace</button>')+'<button class="text-button" data-op="logout">Sign out</button>':mode==='login'?
      '<button class="text-button" data-mode="forgot">Forgot password?</button><button class="text-button" data-mode="signup">Request an account</button>':
      '<button class="text-button" data-mode="login">Back to sign in</button>'}</div></section>`);
}
function localGraph(title,records,module){
  const groups=Map.groupBy(records,r=>r.state);
  return `<section class="dash-panel live-figure"><header><div class="panel-kicker">Local records</div><h2>${esc(title)}</h2>${user.super?'<a class="corner-link" href="#module-'+module+'">Demo chart →</a>':''}</header>
    <div class="local-distribution">${[...groups].map(([state,items])=>`<details><summary><span>${esc(state)}</span><b>${items.length}</b><progress aria-label="${esc(state)}" value="${items.length}" max="${records.length}"></progress></summary><ul>${items.map(r=>'<li>'+esc(r.label)+'</li>').join('')}</ul></details>`).join('')||'<p>No records yet.</p>'}</div></section>`;
}
function accessConsole(){
  const seriesOptions='<option value="">Keep or enter custom ID</option>'+management.series.map(s=>option(s.key,s.label+' ('+s.prefix+s.next_number+')')).join('');
  const seriesForm=(s={})=>`<form data-op="series"><label>Series key<input class="control" name="key" value="${esc(s.key||'')}" ${s.key?'readonly':''} required minlength="2" maxlength="30" pattern="[A-Za-z][A-Za-z0-9\\-]{1,29}" title="Start with a letter. Use 2 to 30 letters, digits or hyphens."></label>
    <label>Label<input class="control" name="label" value="${esc(s.label||'')}" required maxlength="60"></label>
    <label>Prefix<input class="control" name="prefix" pattern="[A-Za-z]{1,10}" title="Use 1 to 10 letters." value="${esc(s.prefix||'')}" required maxlength="10"></label>
    <label>Next serial<input class="control" type="number" name="next" value="${s.next_number||10001}" min="1" max="999999999" required></label>
    ${button(s.key?'Save series':'Add ID series','outline')}</form>`;
  const roleForms=management.roles.map(role=>`<details class="feature-details"><summary>${esc(role.name)}</summary>
    <form data-op="roles" data-id="${role.id}"><label>Role name<input class="control" name="name" value="${esc(role.name)}" maxlength="60" required></label>
    <fieldset><legend>Permissions</legend>${tiles(Object.entries(catalog),role.permissions)}</fieldset>${button('Save role','outline')}</form></details>`).join('');
  const accountForms=management.users.map(account=>`<details class="feature-details"><summary>${esc(account.username)} · ${account.super?'Super Admin':esc(account.status)}${account.reset_requested?' · reset requested':''}</summary>
    <form data-op="login-id" data-id="${account.id}"><label>Login ID<input class="control" name="username" value="${esc(account.username)}" maxlength="40"></label>
    <label>Or allocate from series<select class="control" name="series">${seriesOptions}</select></label>${button('Update login ID','outline')}</form>
    ${account.super?'':`
    <form data-op="assign" data-id="${account.id}"><fieldset><legend>Assigned roles</legend>
    ${tiles(management.roles.map(role=>[role.id,role.name]),account.roleIds)||'<p>Create a role before assigning permissions.</p>'}</fieldset>${button('Save roles','outline')}</form>
    <details class="feature-details"><summary>Student and class access</summary><form data-op="record-scope" data-id="${account.id}">
    <label>Linked students<select class="control" multiple name="studentIds">
    ${management.recordChoices.students.map(s=>option(s.id,s.name+' · '+s.id,account.studentIds.includes(s.id))).join('')}</select></label>
    <label>Assigned classes<select class="control" multiple name="sectionIds">
    ${management.recordChoices.sections.map(s=>option(s.id,classLabel(s.grade)+' · '+s.section+' · '+s.year+' · '+s.campus,
      account.sectionIds.includes(s.id))).join('')}</select></label>${button('Save record access','outline')}</form></details>
    <div class="access-actions"><button class="button outline" data-op="status" data-id="${account.id}" data-value="${account.status==='active'?'suspended':'active'}">${account.status==='active'?'Suspend':account.status==='pending'?'Approve account':'Reactivate'}</button>
    ${account.status==='active'?'<button class="button outline" data-op="reset" data-id="'+account.id+'">Issue temporary password</button>':''}</div>`}</details>`).join('');
  return localGraph('Account status',management.users.map(u=>({state:u.status,label:u.username})),'01')+`<div class="access-grid"><section class="panel"><h2>Roles & permissions</h2><p class="muted">Create a role for any job or team. Select the actions it should allow.</p>
    <form data-op="roles"><label>Role name<input class="control" name="name" required maxlength="60" placeholder="e.g. Intake Coordinator"></label>
    <fieldset><legend>Permissions</legend>${tiles(Object.entries(catalog),[])}</fieldset>${button('Create role')}</form>${roleForms}</section>
    <section class="panel"><h2>Accounts & requests</h2><p class="muted">Staff accounts get a temporary password. Approve requests and give each account the roles it needs.</p>
    <form data-op="users"><label>ID series<select class="control" name="series" required><option value="">Select a series</option>${management.series.map(s=>option(s.key,s.label+' ('+s.prefix+s.next_number+')')).join('')}</select></label>
    <fieldset><legend>Initial roles</legend>${tiles(management.roles.map(role=>[role.id,role.name]),[])||'<p>Create a role before adding an account.</p>'}</fieldset>${button('Create account')}</form>${accountForms}</section></div>
    <section class="panel"><h2>Login ID series</h2><p class="muted">Change prefixes or starting numbers for future accounts. To change an existing account, use its Update login ID form.</p>
    ${management.series.map(s=>`<details class="feature-details"><summary>${esc(s.label)} · next candidate ${esc(s.prefix+s.next_number)}</summary>${seriesForm(s)}</details>`).join('')}
    <details class="feature-details"><summary>Create a new series</summary>${seriesForm()}</details></section>
    <section class="panel"><h2>Recent access activity</h2><ul class="access-audit">${management.audit.map(a=>`<li>${esc(a.created)} UTC · ${esc(a.username||'System')} · ${esc(a.action)} · ${esc(a.target)}</li>`).join('')}</ul></section>`;
}
const masterKinds={campus:'Campuses',department:'Departments',year:'Academic years'};
function mastersConsole(records,history=[]){
  const form=(kind,item={})=>`<form data-op="masters" data-kind="${kind}" ${item.id?'data-id="'+item.id+'"':''}>
    <label>Code<input class="control" name="code" required minlength="2" maxlength="24" pattern="[A-Za-z0-9\\-]{2,24}" title="Use 2 to 24 letters, digits or hyphens." value="${esc(item.code||'')}"></label>
    <label>Name<input class="control" name="name" required maxlength="80" value="${esc(item.name||'')}"></label>
    ${kind==='department'?'<label>Campus<select class="control" name="parent" required><option value="">Select campus</option>'+
      records.filter(r=>r.kind==='campus'&&(r.active||r.id===item.parent_id)).map(r=>option(r.id,r.name,r.id===item.parent_id)).join('')+'</select></label>':''}
    ${kind==='year'?'<label>Campus scope<select class="control" name="parent"><option value="">Entire institution</option>'+
      records.filter(r=>r.kind==='campus'&&(r.active||r.id===item.parent_id)).map(r=>option(r.id,r.name,r.id===item.parent_id)).join('')+'</select></label>':''}
    ${kind==='year'?`<label>Starts<input class="control" type="date" name="start" required value="${esc(item.start_date||'')}"></label>
    <label>Ends<input class="control" type="date" name="end" required value="${esc(item.end_date||'')}"></label>`:''}
    <label><input type="checkbox" name="active" ${item.active===0?'':'checked'}> Active</label>${button(item.id?'Save changes':'Create record','outline')}</form>`;
  return localGraph('Institution records',records.map(r=>({state:masterKinds[r.kind],label:r.code+' · '+r.name})),'02')+'<div class="access-grid">'+Object.entries(masterKinds).map(([kind,label])=>
    `<section class="panel"><h2>${label}</h2><details class="feature-details"><summary>Add record</summary>${form(kind)}</details>
    ${records.filter(r=>r.kind===kind).map(r=>`<details class="feature-details"><summary>${esc(r.code)} · ${esc(r.name)}${r.active?'':' · archived'}</summary>${form(kind,r)}</details>`).join('')}</section>`).join('')+'</div>'+
    `<section class="panel"><h2>Master change history</h2><p class="muted">Changes are retained with their original and updated values.</p><ul class="access-audit">${history.map(h=>`<li><time>${esc(h.created)} UTC</time> · ${esc(h.actor_name)} · ${esc(h.action)} · ${esc(JSON.parse(h.after_json).kind)} ${esc(JSON.parse(h.after_json).code)}</li>`).join('')||'<li>No changes yet.</li>'}</ul></section>`;
}
function recordTable(rows,head){
  return `<div class="table-scroll"><table class="table"><thead><tr>${head.map(h=>'<th scope="col">'+h+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
}
async function workspace(){
  const selected=section;
  if(selected==='student-mapping'){
    const data=await api('/api/access/student-mapping');
    const choose=(name,label,rows)=>`<label>${label}<select name="${name}" class="control" required><option value="">Choose a student</option>
      ${rows.map(row=>option(row.id,row.name+' · '+row.id+(row.campus?' · '+row.campus:''))).join('')}</select></label>`;
    return `<section class="panel"><h2>Student identity mapping</h2><p>Verify the same person against the campus admission record before linking. The original student register supplies the 4181 dashboard and modules.</p>
      <h3>Shared IDs with different names</h3>${recordTable(data.conflicts.map(row=>`<tr><td>${esc(row.id)}</td><td>${esc(row.localName)}</td><td>${esc(row.schoolName)}</td></tr>`).join(''),['ID','Original register','School workspace'])}
      <form data-op="student-mapping" data-action="confirm">${choose('studentId','Original register',data.students)}
      ${choose('postgresId','School workspace',data.schools)}<label>Verification reason<input class="control" name="reason" required minlength="5" maxlength="300"></label>${button('Confirm mapping')}</form>
      <h3>Verified links</h3>${data.mappings.map(row=>`<details><summary>${esc(row.student_id+' → '+row.postgres_id+(row.needsReview?' · Recheck names':' · Confirmed'))}</summary>
        <p>${esc(row.reason)}</p><form data-op="student-mapping" data-action="unlink"><input type="hidden" name="studentId" value="${esc(row.student_id)}">
        <label>Removal reason<input class="control" name="reason" required minlength="5" maxlength="300"></label>${button('Remove mapping','outline')}</form></details>`).join('')||'<p>No verified links.</p>'}</section>`;
  }
  if(user.super&&(selected==='overview'||selected==='modules'||/^(module|sample)-/.test(selected))){
    const {snapshot,modules}=snapshotData??=await loadOfficeSnapshot();
    if(!workRepo||workAccount!==user.id){workRepo=officeWorkRepository();workAccount=user.id;}
    if(selected==='overview'){
      const {students,sections}=await api('/api/access/students');
      const assigned=students.filter(student=>student.enrolment&&student.status==='Enrolled').length;
      const pending=students.filter(student=>!student.enrolment&&['Enrolled','Pending'].includes(student.status)).length;
      return `<section class="panel"><h1>School office</h1>
      <div class="student-kpis"><div><span>Student profiles</span><strong>${students.length}</strong></div>
      <div><span>Enrolled and placed</span><strong>${assigned}</strong></div>
      <div><span>Placement pending</span><strong>${pending}</strong></div>
      <div><span>Class sections</span><strong>${sections.length}</strong></div></div>
      <div class="access-actions"><a href="#school-classes">Classes and sections</a><a href="#students">Student profiles and fees</a>
      <a href="#attendance">Class attendance</a><a href="#admissions">Admission enquiries</a>${user.schoolScope?'<a href="#student-mapping">Review student identity mappings</a>':''}</div></section>
      <details class="feature-details"><summary>Legacy demo charts</summary>${overview(snapshot,week,modules)}</details>`;
    }
    if(selected==='modules')return directoryScreen(modules,snapshot);
    if(selected.startsWith('module-')){
      const [id,pane='insights']=selected.slice(7).split('/');
      if(Object.hasOwn(snapshot.modules,id)&&panes.includes(pane)){
        const group=moduleGroups.find(group=>group.ids.includes(id));
        const local={'01':['access','Manage access'],'02':['masters','Manage institution'],'03':['content','Edit website content'],'04':['admissions','Open enquiry queue'],'05':['students','Open student register'],'06':['school-classes','Open classes and sections'],'09':['attendance','Mark attendance'],'14':['faculty-hr','Open faculty management']}[id];
        return workbench({id,pane,modules,snapshot,items:await workRepo.list(id),group,local});
      }
      return directoryScreen(modules,snapshot);
    }
    return recordScreen(selected.slice(7),modules,snapshot,readContacts());
  }
  if(user.super&&selected==='masters'){const {masters,masterHistory}=await api('/api/access/modules');return mastersConsole(masters,masterHistory);}
  if(selected==='students'){const data=await api('/api/access/students');return studentDirectory(data.students,data.sections,admissionDraft,user.super);}
  if(user.super&&selected==='school-classes'){
    const {students,sections}=await api('/api/access/students');
    const count=new Map();
    for(const student of students)if(student.enrolment&&student.status==='Enrolled'){
      const id=student.enrolment.id;
      count.set(id,(count.get(id)??0)+1);
    }
    return '<section class="panel"><h2>Class sections</h2><p>Sections are grouped by academic year and campus. Assign a section and a roll number in Student records.</p><a href="#students">Manage placements or add a section →</a>'+
      recordTable(sections.map(s=>`<tr><td>${esc(s.year)}</td><td>${esc(s.campus)}</td><td>${esc(classLabel(s.grade))}</td><td><a href="#school-class-${s.id}">${esc(s.section)} · Open class</a></td><td>${count.get(s.id)??0}</td></tr>`),['Academic year','Campus','Class','Section','Enrolled'])+'</section>';
  }
  if(user.super&&selected.startsWith('school-class-')){
    const id=Number(selected.slice(13)),{sections}=await api('/api/access/students');
    const section=sections.find(s=>s.id===id);
    if(!section)return '<p>Section unavailable. <a href="#school-classes">Choose another section</a>.</p>';
    return classWorkspace(section,await api('/api/access/school-academics?section='+id));
  }
  if(selected.startsWith('student-')){
    const id=selected.slice(8);
    const [profile,documents]=await Promise.all([api('/api/access/student/'+encodeURIComponent(id)),
      allowed('student.documents.read')?api(documentsUrl('student',id)):null]);
    return studentDetail(profile,{canEdit:user.super,canReadFees:allowed('ledger.read'),canWriteFees:allowed('ledger.write'),
      attachments:documents?documentPanel('student',id,documents):''});
  }
  if(selected==='faculty-hr'){
    const {employees}=await api('/api/access/faculty-hr');
    return facultyDirectory(employees,user.super);
  }
  if(selected.startsWith('faculty-hr/')){
    const id=selected.slice('faculty-hr/'.length);
    const params=new URLSearchParams({id});
    if(hrMonth)params.set('month',hrMonth);
    const data=await api('/api/access/faculty-hr?'+params);
    const attachments=data.configured&&(data.policy.manage||data.policy.self)?
      documentPanel('faculty',id,await api(documentsUrl('faculty',id))):'';
    return facultyDetail(data,attachments);
  }
  if(selected==='content'&&(user.super||allowed('content.read'))){const {items,history}=await api('/api/access/content');return contentConsole(items,history,user.permissions);}
  if(selected==='admissions'&&allowed('admissions.read')){
    const {records}=await api('/api/enquiries');
    const {programs}=await api('/api/content');
    const next={New:['Reviewing','Closed'],Reviewing:['Contacted','Closed'],Contacted:['Closed'],Closed:[]};
    return localGraph('Enquiries by status',records.map(r=>({state:r.status,label:r.name})),'04')+
      '<section class="panel"><h2>Admissions enquiries</h2><div class="register-filters"><label>Find applicant<input data-enquiry-search type="search" placeholder="Name, email or reference"></label><label>Status<select data-enquiry-filter><option value="">All statuses</option>'+
      ['New','Reviewing','Contacted','Admitted','Closed'].map(s=>option(s,s)).join('')+'</select></label></div><p data-enquiry-count class="muted">'+records.length+' enquiries</p>'+
      recordTable(records.map(record=>{
      const statuses=next[record.status]||[];
      return `<tr data-enquiry-row data-search="${esc((record.name+' '+record.email+' '+record.id).toLowerCase())}" data-status="${esc(record.status)}"><td>${esc(record.name)}<small>${esc(record.id)} · ${esc(record.email)}</small></td>
      <td>${esc(programs.find(p=>p.id===record.program_id)?.title||record.program_id)}</td><td>${esc(record.status)}</td>
      <td>${allowed('admissions.review')&&statuses.length?`<form data-op="review" data-id="${esc(record.id)}" data-value="${esc(record.status)}"><select class="control" name="status" aria-label="New status for ${esc(record.name)}">${statuses.map(value=>option(value,value)).join('')}</select><label>Review note or closure reason<input class="control" name="note" maxlength="500" placeholder="Required when closing"></label>${button('Save status','outline')}</form>`:''}
      ${user.super&&record.status==='Contacted'&&record.program_id.startsWith('school-')?`<button type="button" class="text-button" data-admit="${esc(record.id)}" data-name="${esc(record.name)}" data-email="${esc(record.email)}" data-grade="${esc(record.program_id.slice(7).toUpperCase())}">Admit to a class →</button>`:''}
      ${user.super&&record.student_id?`<a href="#student-${esc(record.student_id)}">Open student record</a>`:''}
      <button type="button" class="text-button" data-enquiry-history="${esc(record.id)}">View history</button></td></tr>
      <tr data-enquiry-history-row="${esc(record.id)}" hidden><td colspan="4"><div role="status"></div></td></tr>`;
    }).join(''),['Applicant','Requested class','Status','Action'])+'</section>';
  }
  if(selected==='attendance'&&allowed('attendance.read')){
    const {sections,records,revision,corrections}=await api('/api/access/school-attendance'+(schoolSection?'?section='+encodeURIComponent(schoolSection)+'&date='+encodeURIComponent(stamp):''));
    const names=new Map(records.map(student=>[student.id,student.name]));
    const rows=records.map(student=>`<tr><td>${esc(student.roll)} · ${esc(student.name)}</td><td>${allowed('attendance.write')
      ?`<select class="control" required name="${esc(student.id)}" aria-label="Attendance for ${esc(student.name)}">${option('','Choose a status',!student.status)}${['Present','Absent','Late','Excused'].map(value=>option(value,value,student.status===value)).join('')}</select>`
      :esc(student.status||'Unmarked')}</td></tr>`);
    return `<section class="panel"><h2>Class attendance</h2><form data-op="attendance-date">
      <label>Class and section<select class="control" name="section" required><option value="">Choose a class section</option>${sectionOptions(sections,Number(schoolSection))}</select></label>
      <label>Date<input class="control" required type="date" name="date" value="${esc(stamp)}"></label>${button('Load roster','outline')}</form>
      ${rows.length?`<form data-op="attendance-save" data-revision="${revision}" data-section="${esc(schoolSection)}" data-day="${esc(stamp)}">${recordTable(rows,['Roll and student','Status'])}
      ${allowed('attendance.write')?(revision?'<label>Reason for correcting saved attendance<input class="control" name="correctionReason" maxlength="300"></label>':'')+button('Save attendance'):''}</form>`:'<p>Choose a section to load its enrolled students.</p>'}
      ${corrections.length?'<details><summary>Correction history</summary><ul>'+corrections.map(c=>
        '<li>'+esc(c.changed_at+' · revision '+c.revision+' · account '+c.actor_id+' · '+c.reason)+
        '<ul>'+c.changes.map(mark=>'<li>'+esc((names.get(mark.studentId)??mark.studentId)+' · '+mark.from+' → '+mark.to)+'</li>').join('')+'</ul></li>').join('')+'</ul></details>':''}</section>`;
  }
  if(user.super){management=await api('/api/access/manage');return accessConsole();}
  return '<section class="panel"><h2>My access</h2><p>Assigned roles: '+esc(user.roles.join(', ')||'None')+'</p>'+
    '<ul>'+user.permissions.map(key=>'<li>'+esc(catalog[key])+'</li>').join('')+'</ul>'+
    (!user.permissions.length?'<p class="muted">Ask your Super Admin to assign a role before using a module.</p>':'')+'</section>';
}
function readContacts(){
  try{return JSON.parse(localStorage.getItem(contactKey(snapshotData.snapshot,user.id))||'{}')||{};}
  catch{return {};}
}
function currentSection(){
  const key=location.hash.slice(1);
  const legacy=key.match(/^legacy\/(module-\d{2}(?:\/(?:insights|records|work|connections))?)$/);
  if(user?.super&&legacy)return legacy[1];
  if(key==='student-mapping')return user?.super&&user.schoolScope?key:'access';
  if(user?.schoolScope&&(/^school(?:\/[A-Za-z0-9/-]+)?$/.test(key)||user.schoolOnly))
    return /^school(?:\/[A-Za-z0-9/-]+)?$/.test(key)?key:'school';
  if(/^faculty-hr(?:\/[A-Za-z0-9-]+)?$/.test(key)&&(user?.facultyId||user?.permissions.some(p=>p.startsWith('hr.')&&p!=='hr.self')))return key;
  if((key==='students'||/^student-[A-Za-z0-9-]+$/.test(key))&&(allowed('ledger.read')||allowed('office.05.read')))return key;
  if(user?.super&&/^school-class-\d+$/.test(key))return key;
  if(user?.super&&(['overview','modules','masters','students','school-classes'].includes(key)||/^(?:module-\d{2}(?:\/(?:insights|records|work|connections))?|sample-[A-Za-z0-9-]+|student-[A-Za-z0-9-]+)$/.test(key)))return key;
  if(key==='access'||(key==='content'&&allowed('content.read'))||(key==='admissions'&&allowed('admissions.read'))||(key==='attendance'&&allowed('attendance.read')))return key;
  return user?.super?'overview':'access';
}
async function render(){
  const version=++renderVersion;
  unmountSchool();
  view.setAttribute('aria-busy','true');
  try{
    if(!user||user.mustChange||mode==='password'){
      if(!user){snapshotData=undefined;workRepo=undefined;workAccount=undefined;railCatalog=undefined;previousRailRoute=undefined;admissionDraft=undefined;schoolSection='';railState={showTree:true,openGroups:new Set(['grid'])};}
      if(user?.mustChange)mode='password';
      authForm();return;
    }
    section=currentSection();
    const schoolPage=section==='school'||section.startsWith('school/');
    const content=schoolPage?'<div class="register-main school-in-shell" data-school-workspace></div>':await workspace();
    if(version!==renderVersion)return;
    const headings={access:user.super?'Access management':'My access',masters:'Institution masters',content:'Website content',admissions:'Admissions',attendance:'Attendance','school-classes':'Classes and sections'};
    const title=headings[section]?'<div class="screen-title"><h1>'+headings[section]+'</h1></div>':'';
    const modules=user.super?(snapshotData?.modules??railCatalog??(railCatalog=(await api('/api/access/modules')).modules)):[];
    if(version!==renderVersion)return;
    const oldTree=view.querySelector('#erp-subtree');
    if(oldTree)railState={showTree:!oldTree.hidden,openGroups:new Set([...oldTree.querySelectorAll('details[open]')].map(el=>el.dataset.railGroup))};
    const oldScroll=view.querySelector('.office-rail nav')?.scrollTop||0;
    let activeId=section.match(/^module-(\d{2})/)?.[1];
    if(section.startsWith('sample-')&&snapshotData)activeId=Object.keys(snapshotData.snapshot.modules).find(id=>snapshotData.snapshot.modules[id].records.some(r=>r.id===section.slice(7)));
    if(section!==previousRailRoute&&(activeId||section==='modules')){
      railState.showTree=true;
      const group=moduleGroups.find(g=>g.ids.includes(activeId));if(group)railState.openGroups.add(group.icon);
    }
    previousRailRoute=section;
    view.innerHTML=shell(user,section,title+content,modules,activeId,railState);
    const nav=view.querySelector('.office-rail nav');nav.scrollTop=oldScroll;
    const current=nav.querySelector('[aria-current=page]');
    if(current&&nav.clientHeight){const row=current.getBoundingClientRect(),box=nav.getBoundingClientRect();if(row.bottom>box.bottom)nav.scrollTop+=row.bottom-box.bottom;else if(row.top<box.top)nav.scrollTop+=row.top-box.top;}
    if(schoolPage)await mountSchool({element:view.querySelector('[data-school-workspace]'),statusElement:status,
      schoolScope:user.schoolScope,hashPrefix:'school/',route:section==='school'?'home':section.slice(7)});
  }finally{if(version===renderVersion)view.setAttribute('aria-busy','false');}
}
window.addEventListener('hashchange',()=>{
  notify('');refresh().then(()=>{window.scrollTo(0,0);const h=view.querySelector('h1');if(h){h.tabIndex=-1;h.focus({preventScroll:true});}}).catch(e=>notify(e.message));
});
async function refresh(){
  const data=await api('/api/access/me');user=data.user;catalog=data.capabilities;await render();
}
let busy=false;
async function perform(control,work){
  if(busy)return;
  busy=true;control.disabled=true;notify('');
  try{await work();}catch(error){notify(error.message);}
  finally{busy=false;control.disabled=false;}
}
document.addEventListener('keydown',event=>{
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&user?.super&&!document.querySelector('dialog[open]')){
    const search=view.querySelector('[data-office-search]');if(search){event.preventDefault();search.click();}
  }
});
function filteredRegister(){
  const desk=view.querySelector('[data-module-desk]');
  const id=desk.dataset.moduleDesk,records=snapshotData.snapshot.modules[id].records;
  const query=desk.querySelector('[data-record-query]').value,status=desk.querySelector('[data-record-status]').value,sort=desk.querySelector('[data-record-sort]').value;
  return {desk,id,records,rows:visibleRecords(id,records,{query,status,sort})};
}
function updateRegister(){
  const {desk,id,records,rows}=filteredRegister();
  desk.querySelector('tbody.record-list').innerHTML=recordRows(id,rows);
  desk.querySelector('[data-register-count]').textContent=rows.length?rows.length+' of '+records.length+' records':'No matching records. Change the search or status filter.';
}
function download(name,contents,type){
  const url=URL.createObjectURL(new Blob([contents],{type}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
view.addEventListener('click',event=>{
  const desk=event.target.closest('[data-module-desk]');
  if(desk&&user?.super){
    const button=event.target.closest('button');
    if(button?.hasAttribute('data-new-work')){desk.querySelector('dialog').showModal();return;}
    if(button?.hasAttribute('data-close-work')){desk.querySelector('dialog').close();return;}
    if(button?.hasAttribute('data-csv')){const {id,rows}=filteredRegister();download('module-'+id+'-register.csv',csvReport(id,rows),'text/csv;charset=utf-8');return;}
    if(button?.dataset.advance){
      perform(button,async()=>{await workRepo.advance(desk.dataset.moduleDesk,button.dataset.advance,Number(button.dataset.revision));await refresh();notify('Work item updated.');});return;
    }
  }
  const pick=event.target.closest('[data-graph-pick]');
  if(pick&&user?.super&&snapshotData){
    event.preventDefault();
    const chart=pick.closest('[data-chart-module]'),id=chart.dataset.chartModule,index=Number(pick.dataset.graphPick);
    chart.outerHTML=moduleChart(id,snapshotData.snapshot,index);
    view.querySelector('button[data-graph-pick="'+index+'"]')?.focus({preventScroll:true});
    return;
  }
  const target=event.target.closest('button');
  if(target?.dataset.admit&&user?.super){
    const {admit:reference,name,email,grade}=target.dataset;
    admissionDraft={reference,name,email,grade};
    location.hash='students';
    return;
  }
  if(!target||target.closest('form'))return;
  if(target.hasAttribute('data-enquiry-history')){
    perform(target,async()=>{
      const id=target.dataset.enquiryHistory,row=view.querySelector('[data-enquiry-history-row="'+id+'"]');
      if(!row.hidden){row.hidden=true;target.textContent='View history';return;}
      const {history}=await api('/api/enquiries/'+id);
      row.querySelector('div').innerHTML='<ol class="access-audit">'+history.map(entry=>
        '<li>'+esc(entry.at)+' · '+esc(entry.actor)+' · '+esc(entry.from_status||'Created')+' → '+esc(entry.to_status)+
        (entry.note?' · '+esc(entry.note):'')+'</li>').join('')+'</ol>';
      row.hidden=false;target.textContent='Hide history';
    });return;
  }
  if(target.hasAttribute('data-office-search')&&user?.super){perform(target,async()=>{const data=snapshotData??=await loadOfficeSnapshot();if(user?.super&&target.isConnected)openOfficeSearch(view,data);});return;}
  if(target.dataset.mode){mode=target.dataset.mode;challenge=undefined;notify('');render().catch(error=>notify(error.message));return;}
  if(target.hasAttribute('data-rail-toggle')){const tree=view.querySelector('#erp-subtree');tree.hidden=!tree.hidden;target.setAttribute('aria-expanded',String(!tree.hidden));return;}
  if(target.hasAttribute('data-nav-toggle')){
    const open=target.closest('.office').classList.toggle('nav-open');
    target.setAttribute('aria-expanded',String(open));target.setAttribute('aria-label',open?'Close navigation':'Open navigation');return;
  }
  if(target.hasAttribute('data-reload')&&user?.super){perform(target,async()=>{snapshotData=await loadOfficeSnapshot();workRepo=undefined;await refresh();notify('Snapshot refreshed.');});return;}
  if(target.hasAttribute('data-export')&&user?.super&&snapshotData){
    perform(target,async()=>{
    const data=structuredClone(snapshotData.snapshot),contacts=readContacts();
    data.workQueues=Object.fromEntries(await Promise.all(Object.keys(data.modules).map(async id=>[id,await workRepo.list(id)])));
    for(const r of data.modules['05'].records)if(validContact(contacts[r.id]||{}))Object.assign(r,{email:contacts[r.id].email,mobile:contacts[r.id].mobile});
    download(data.datasetId+'.json',JSON.stringify(data,null,2),'application/json');
    });return;
  }
  const op=target.dataset.op;
  if(!op)return;
  perform(target,async()=>{
    if(op==='reset'&&!window.confirm('Replace the current credentials and sign out this account?'))return;
    const result=await post(op,{id:Number(target.dataset.id),status:target.dataset.value});
    if(op==='logout'){mode='login';history.replaceState(null,'',location.pathname);week='current';hrMonth='';}
    await refresh();
    notify(result.temporaryPassword?'Temporary password (shown once, valid for 24 hours): '+result.temporaryPassword:'Saved.');
  });
});
view.addEventListener('submit',event=>{
  event.preventDefault();
  const form=event.target,op=form.dataset.op;
  if(!op)return;
  validateForm(form);
  if(!form.reportValidity())return;
  perform(event.submitter??form.querySelector('button'),async()=>{
    const fields=new FormData(form),data=Object.fromEntries(fields),id=Number(form.dataset.id)||undefined;
    let message='Saved.';
    if(op==='person-upload'){
      const file=fields.get('file');
      if(!file?.size||file.size>3*1024*1024)throw Error('Choose a PDF, JPEG or PNG file up to 3 MB.');
      const bytes=new Uint8Array(await file.arrayBuffer());
      let binary='';
      for(let offset=0;offset<bytes.length;offset+=16_384)binary+=String.fromCharCode(...bytes.subarray(offset,offset+16_384));
      await api(documentsUrl(form.dataset.kind,form.dataset.owner),{method:'POST',body:{category:data.category,label:data.label,content:btoa(binary),
        ...(form.dataset.replace?{replaceId:form.dataset.replace,revision:Number(form.dataset.revision)}:{})}});
    }else if(op==='person-review'){
      await post('person-document/'+encodeURIComponent(form.dataset.document),{...data,revision:Number(form.dataset.revision)});
    }else if(op==='hr-month'){
      hrMonth=data.month;
    }else if(op.startsWith('hr-')){
      const body={...data,facultyId:form.dataset.faculty};
      if(data.revision!==undefined)body.revision=Number(data.revision);
      if(op==='hr-profile'){
        body.accountId=data.accountId?Number(data.accountId):null;
        body.annualLeave=Number(data.annualLeave);
        body.details={};
        for(const key of Object.keys(data).filter(key=>key.startsWith('detail-'))){
          body.details[key.slice(7)]=data[key];
          delete body[key];
        }
      }
      if(op==='hr-salary'){
        body.requestId=crypto.randomUUID();
        body.cancel=data.cancel==='true';
        for(const key of ['basicInPaise','allowanceInPaise','deductionInPaise']){
          if(data[key]===undefined)continue;
          const [rupees,paise='']=data[key].split('.');
          body[key]=Number(rupees)*100+Number(paise.padEnd(2,'0'));
        }
      }
      await post(op,body);
    }else if(op==='create-work'){
      const id=form.closest('[data-module-desk]').dataset.moduleDesk;
      try{checkRequest(id,data,snapshotData.snapshot);await workRepo.create(id,data);}catch(error){form.querySelector('.dialog-error').textContent=error.message;return;}
      form.closest('dialog').close();
      if(location.hash==='#module-'+id+'/work')await refresh();else location.hash='module-'+id+'/work';
      return;
    }
    if(op==='demo-contact'){
      const contact={email:data.email.trim(),mobile:'+91'+data.mobile};
      if(!validContact(contact))throw Error('Enter a valid email and a ten-digit mobile number.');
      const {profile}=await api('/api/access/student/'+encodeURIComponent(form.dataset.record));
      await post('student',{id:profile.id,revision:profile.revision,name:profile.name,email:contact.email,mobile:contact.mobile,
        status:profile.status,campus:profile.campus,department:profile.department,programme:profile.programme,
        admissionDate:profile.admission_date,guardianName:profile.guardian_name,guardianMobile:profile.guardian_mobile});
      const contacts=readContacts();contacts[form.dataset.record]=contact;
      localStorage.setItem(contactKey(snapshotData.snapshot,user.id),JSON.stringify(contacts));
      snapshotData=undefined;workRepo=undefined;
      await render();notify('Student contact saved.');return;
    }
    if(op==='login'){challenge=(await post(op,data)).challenge;mode='verify';}
    else if(op==='verify'){
      const result=await post(op,{challenge,code:data.code});challenge=undefined;mode='login';
      if(result.school)history.replaceState(null,'',location.pathname+'#school');
    }
    else if(op==='signup'||op==='forgot'){message=(await post(op,data)).message;mode='login';}
    else if(op==='password'){await post(op,{current:data.password,password:data.next});mode='login';message='Password changed. Sign in with your new password.';}
    else if(op==='users'){const result=await post(op,{series:data.series,roleIds:fields.getAll('selection').map(Number)});message='Login ID: '+result.username+' · Temporary password (shown once, valid for 24 hours): '+result.temporaryPassword;}
    else if(op==='series')await post(op,{...data,next:Number(data.next)});
    else if(op==='login-id'){
      const result=await post(op,{...data,id});
      if(result.signInAgain){mode='login';section='access';}
      message='Login ID saved: '+result.username+(result.signInAgain?'. Sign in again.':'');
    }
    else if(op==='masters')await post(op,{id,kind:form.dataset.kind,code:data.code,name:data.name,
      parentId:data.parent?Number(data.parent):undefined,start:data.start,end:data.end,active:fields.has('active')});
    else if(op==='content-save'){
      const kind=form.dataset.kind,contentId=form.dataset.id||data.id;
      delete data.id;
      await post('content',{action:'save',id:contentId,kind,data,revision:Number(form.dataset.revision)});
    }
    else if(op==='content-action')await post('content',{action:form.dataset.action,id:form.dataset.id,revision:Number(form.dataset.revision)});
    else if(op==='student-save'){
      const result=await post('student',{...data,id:form.dataset.id||undefined,revision:Number(form.dataset.revision),
        guardianName:data.guardianName||'',guardianMobile:data.guardianMobile||''});
      if(form.dataset.id){
        snapshotData??=await loadOfficeSnapshot();
        const contacts=readContacts();delete contacts[form.dataset.id];
        localStorage.setItem(contactKey(snapshotData.snapshot,user.id),JSON.stringify(contacts));
      }
      snapshotData=undefined;workRepo=undefined;
      if(!form.dataset.id){admissionDraft=undefined;history.replaceState(null,'',location.pathname+'#student-'+result.id);}
    }
    else if(op==='student-invoice'||op==='student-charge'||op==='student-payment'){
      const amount=data.amount?.trim();
      const amountPaise=amount&&/^[0-9]+(\.[0-9]{1,2})?$/.test(amount)?
        Number(amount.split('.')[0])*100+Number((amount.split('.')[1]||'').padEnd(2,'0')):null;
      await post(op==='student-invoice'?'invoice':op==='student-charge'?'charge':'payment',
        op==='student-invoice'?{studentId:form.dataset.student,title:data.title,dueOn:data.dueOn}:
        op==='student-charge'?{invoiceId:form.dataset.invoice,category:data.category,label:data.label,amountPaise}:
        {invoiceId:form.dataset.invoice,amountPaise,method:data.method,reference:data.reference,paidOn:data.paidOn});
      snapshotData=undefined;workRepo=undefined;
    }
    else if(op==='roles')await post(op,{id,name:data.name,permissions:fields.getAll('selection')});
    else if(op==='assign')await post(op,{id,roleIds:fields.getAll('selection').map(Number)});
    else if(op==='record-scope')await post(op,{id,studentIds:fields.getAll('studentIds'),sectionIds:fields.getAll('sectionIds').map(Number)});
    else if(op==='student-mapping')await post(op,{...data,action:form.dataset.action});
    else if(op==='review')await api('/api/enquiries/'+form.dataset.id,{method:'PATCH',body:{status:data.status,expected:form.dataset.value,note:data.note}});
    else if(op==='school-section')await post(op,data);
    else if(op==='school-academics')await post(op,{...data,sectionId:Number(form.dataset.section),action:form.dataset.action,
      day:Number(data.day),maximum:Number(data.maximum),score:data.score===''?null:Number(data.score)});
    else if(op==='attendance-date'){await api('/api/access/school-attendance?section='+encodeURIComponent(data.section)+'&date='+encodeURIComponent(data.date));schoolSection=data.section;stamp=data.date;message='Roster loaded.';}
    else if(op==='attendance-save'){
      const {correctionReason,...marks}=data;
      await post('school-attendance',{sectionId:form.dataset.section,date:form.dataset.day,revision:Number(form.dataset.revision),
        reason:correctionReason,records:Object.entries(marks).map(([studentId,status])=>({studentId,status}))});
    }
    await refresh();
    if(op!=='login'&&op!=='verify')notify(message);
  });
});
function validateForm(form){
  const op=form.dataset.op,f=form.elements;
  for(const field of form.querySelectorAll('input, select'))field.setCustomValidity('');
  for(const field of form.querySelectorAll('input[required]:not([type=password])'))if(field.value&&!field.value.trim())field.setCustomValidity('Enter a value.');
  if(op==='roles'&&['superadmin','super admin'].includes(f.namedItem('name').value.trim().toLowerCase()))f.namedItem('name').setCustomValidity('Choose a different role name.');
  if(op==='masters'&&f.end?.value&&f.start.value>=f.end.value)f.end.setCustomValidity('The end date must be after the start date.');
  if(op==='password'&&f.next.value&&f.next.value===f.password.value)f.next.setCustomValidity('Choose a different password.');
  if(op==='login-id'&&!f.series.value&&!/^(?=.{3,}$)[a-z]{1,10}\d{1,9}$/i.test(f.username.value.trim()))f.username.setCustomValidity('Use letters followed by digits, for example AD10001.');
}
function filterEnquiries(){
  const query=view.querySelector('[data-enquiry-search]')?.value.trim().toLowerCase()||'';
  const status=view.querySelector('[data-enquiry-filter]')?.value||'';
  let visible=0;
  for(const row of view.querySelectorAll('[data-enquiry-row]')){
    row.hidden=Boolean((query&&!row.dataset.search.includes(query))||(status&&row.dataset.status!==status));
    const history=view.querySelector('[data-enquiry-history-row="'+row.querySelector('[data-enquiry-history]').dataset.enquiryHistory+'"]');
    if(row.hidden)history.hidden=true;
    else visible++;
  }
  const count=view.querySelector('[data-enquiry-count]');
  if(count)count.textContent=visible+' matching '+(visible===1?'enquiry':'enquiries');
}
view.addEventListener('input',event=>{
  const input=event.target;
  if(input.matches('[data-student-search]')){
    const query=input.value.trim().toLowerCase();
    let visible=0;
    for(const row of view.querySelectorAll('[data-student-row]')){row.hidden=!row.dataset.search.includes(query);if(!row.hidden)visible++;}
    view.querySelector('[data-student-count]').textContent=visible+' matching students';
    return;
  }
  if(input.matches('[data-enquiry-search]')){filterEnquiries();return;}
  if(input.matches('[data-record-query]')){updateRegister();return;}
  if(input.matches('[aria-label="Find a module"]')){
    const query=input.value.toLowerCase().trim(),groups=[...view.querySelectorAll('.catalog-group')];
    for(const group of groups){
      for(const tile of group.querySelectorAll('[data-search]'))tile.hidden=!tile.dataset.search.includes(query);
      group.hidden=!group.querySelector('[data-search]:not([hidden])');
    }
    view.querySelector('.no-matches').hidden=groups.some(g=>!g.hidden);
  }else if(input.form)validateForm(input.form);
});
view.addEventListener('change',event=>{
  if(event.target.matches('[data-enquiry-filter]')){filterEnquiries();return;}
  if(event.target.matches('[data-record-status],[data-record-sort]')){updateRegister();return;}
  if(event.target.id==='flow-module'){view.querySelector('.module-flow').innerHTML=moduleFlow(snapshotData.modules,event.target.value);}
  else if(event.target.form)validateForm(event.target.form);
});
refresh().catch(error=>{view.removeAttribute('aria-busy');view.textContent='Start the local access server with npm run dev:access.';notify(error.message);});
