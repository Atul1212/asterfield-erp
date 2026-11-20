import {roles,workspace,programs,directory,announcements} from './data.mjs';
import {api,decorate,esc,icon} from './ui.mjs';

decorate();
const $=selector=>document.querySelector(selector);
const view=$('#work-view'),dialog=$('#record-dialog');
const navIcons={'Overview':'grid','Admissions':'inbox','Directory':'users','My classes':'book','My fees':'briefcase','Fee register':'briefcase','Announcements':'bell','Attendance':'calendar','Module roadmap':'layers'};
const transitions={New:['Reviewing','Closed'],Reviewing:['Contacted','Closed'],Contacted:['Closed'],Closed:[]};
const sectionTitles=['Identity & access','Institution masters','Public website','Admissions & CRM','Student records','Academic structure','Course registration','Timetable','Attendance','Learning & LMS','Exams & results','Fees & scholarships','Finance','HR & payroll','Library','Hostel & mess','Transport','Procurement & assets','Placements','Student services','Communication','Reporting & accreditation','Alumni'];
const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
const dateFmt=new Intl.DateTimeFormat('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});
let role,section='Overview',records=[],stream,connectionTimer,toastTimer,filter='',query='',attendanceDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date()),loading=false,viewRequest=0;

function toast(message){
  $('#portal-toast').textContent=message;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{$('#portal-toast').textContent='';},3800);
}
function error(message){$('#work-error').textContent=message;}
function nav(){
  const profile=roles[role];
  $('#workspace-nav').innerHTML=profile.sections.map(item=>`<button type="button" data-section="${esc(item)}"${section===item?' aria-current="page"':''}>${icon(navIcons[item])}${esc(item)}</button>`).join('');
  $('#crumb').textContent=section;
  $('#avatar').textContent=profile.initials;
  $('#profile').textContent=profile.name;
}
function openMenu(open){
  $('#workspace').classList.toggle('menu-open',open);$('#sidebar-toggle').setAttribute('aria-expanded',String(open));
}
function title(heading,description,action=''){
  return `<div class="work-title"><div><p class="eyebrow"><span></span> ${esc(roles[role].title.toUpperCase())} WORKSPACE</p><h1>${esc(heading)}</h1><p>${esc(description)}</p></div>${action}</div>`;
}
function schedule(){
  return `<div class="panel"><div class="panel-title"><h2>Teaching day</h2><span class="pill">Sample schedule</span></div><ol class="schedule">${workspace[role].schedule.map(([time,label,place])=>`<li><time>${time}</time><div><strong>${esc(label)}</strong><small>${esc(place)}</small></div></li>`).join('')}</ol></div>`;
}
function chart(){
  const counts=[31,37,44,38,56,67];
  return `<div class="panel"><div class="panel-title"><h2>Admissions activity</h2><span class="pill">Illustrative</span></div><p class="panel-caption">Monthly enquiry volume · Jun–Nov</p>
  <svg class="chart" viewBox="0 0 520 160" role="img" aria-label="Sample monthly enquiry counts: 31, 37, 44, 38, 56 and 67.">
  ${[30,64,98,132].map(y=>`<path d="M37 ${y}H510" stroke="#e9dce5"/>`).join('')}
  ${[75,50,25,0].map((n,i)=>`<text class="chart-label" x="6" y="${34+i*34}">${n}</text>`).join('')}
  ${counts.map((n,i)=>`<rect x="${60+78*i}" y="${132-n*1.36}" width="32" height="${n*1.36}" rx="4" fill="${i===5?'#753548':'#c89bad'}"/><text class="chart-label" x="${61+i*78}" y="152">${['Jun','Jul','Aug','Sep','Oct','Nov'][i]}</text>`).join('')}
  </svg></div>`;
}
function status(label){return `<span class="status ${esc(label.toLowerCase())}">${esc(label)}</span>`;}
function programme(id){return programs.find(p=>p.id===id)?.title||id;}
function table(headers,body){
  return `<div class="table-scroll" tabindex="0"><table class="table"><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
}
function filtered(){
  const term=query.trim().toLowerCase();
  return records.filter(record=>(!filter||record.status===filter)&&[record.id,record.name,record.email,programme(record.program_id)].some(value=>value.toLowerCase().includes(term)));
}
function enquiryRows(list){
  return list.length?table(['Applicant','Programme','Received','Status',''],list.map(r=>`<tr><td><strong>${esc(r.name)}</strong><small>${esc(r.id)}</small></td><td>${esc(programme(r.program_id))}</td><td>${dateFmt.format(new Date(r.created_at))}</td><td>${status(r.status)}</td><td><button type="button" class="text-button" data-record="${esc(r.id)}" aria-label="Review ${esc(r.name)}">Review</button></td></tr>`).join('')):'<p class="empty">No enquiries match these filters.</p>';
}
function queue(full){
  return `<div class="panel"><div class="panel-title"><h2>${full?'Enquiry register':'Recent enquiries'}</h2><span class="pill">SQLite · live</span></div>${full?`<div class="queue-tool"><label>${icon('search')}<input class="control" type="search" id="queue-search" aria-label="Search enquiries" placeholder="Name, email or reference" value="${esc(query)}"></label><select class="control" aria-label="Filter by status" id="queue-filter"><option value="">All statuses</option>${Object.keys(transitions).map(item=>`<option${filter===item?' selected':''}>${item}</option>`).join('')}</select></div>`:'<p class="panel-caption">Sample records and new enquiries from the college website.</p>'}<div id="queue-rows">${enquiryRows(full?filtered():records.slice(0,5))}</div></div>`;
}
function notices(){
  return `<div class="panel"><div class="panel-title"><h2>Campus announcements</h2></div><div class="notice-grid">${announcements.map(item=>`<article class="notice"><span class="pill">${esc(item.type)}</span><h3>${esc(item.title)}</h3><p>${esc(item.description)}</p></article>`).join('')}</div></div>`;
}
function fees(){
  const rows=directory.filter(r=>role==='student'?r.id==='AST-24041':!r.rosterOnly);
  return `<div class="panel"><div class="panel-title"><h2>Semester fee balances</h2><span class="pill">Sample data</span></div>${table(['Student','Programme','Outstanding','Status'],rows.map(r=>`<tr><td>${esc(r.name)}<small>${r.id}</small></td><td>${esc(r.program)}</td><td>${money.format(r.due)}</td><td>${status(r.due?'Due':'Paid')}</td></tr>`).join(''))}</div>`;
}
function attendance(){
  return `<div class="panel"><div class="panel-title"><h2>Data Structures · CS Year 2A</h2><span class="pill">SQLite</span></div><form id="attendance-form"><div class="attendance-tools"><label>Class date<input class="control" type="date" id="attendance-date" value="${esc(attendanceDate)}" required></label><button class="button primary" type="submit">Save attendance</button></div><div class="roster" id="roster"><p class="empty">Loading assigned roster…</p></div></form></div>`;
}
async function loadRoster(){
  const target=$('#roster'),requested=attendanceDate;
  if(!target)return;
  const saveButton=$('#attendance-form button');
  saveButton.disabled=true;
  try{
    const {records:marked}=await api('/api/attendance?date='+encodeURIComponent(requested));
    if(target!=$('#roster')||requested!==attendanceDate)return;
    target.innerHTML=table(['Student','Programme','Attendance'],directory.map(r=>`<tr><td>${esc(r.name)}<small>${r.id}</small></td><td>${esc(r.program)}</td><td><select class="control" aria-label="Attendance for ${esc(r.name)}" name="${r.id}" required><option value="">Choose status</option>${['Present','Absent','Late'].map(option=>`<option${marked.find(m=>m.student_id===r.id)?.status===option?' selected':''}>${option}</option>`).join('')}</select></td></tr>`).join(''));
    saveButton.disabled=false;
  }catch(ex){if(target===$('#roster')){target.textContent='Attendance could not be loaded.';error(ex.message);}}
}
function render(){
  nav();
  if(section==='Overview'){
    const metrics=[...workspace[role].metrics];
    if(role==='admin')metrics.unshift(['Open enquiries',String(records.filter(r=>r.status!=='Closed').length),'Current admissions queue','inbox']);
    view.innerHTML=title(`Hello, ${roles[role].name.replace('Prof. ','').split(' ')[0]}.`,'Main Campus · 2026–27 academic year',role==='admin'?'<button type="button" class="button primary" data-section="Admissions">Open admissions queue</button>':'')+`<div class="metrics">${metrics.map(([label,num,note,glyph])=>`<article class="metric"><div class="metric-top">${esc(label)}<span class="tile-icon">${icon(glyph)}</span></div><strong>${esc(num)}</strong><small>${esc(note)}</small></article>`).join('')}</div><div class="panels">${role==='admin'?chart()+schedule():schedule()+notices()}</div>${role==='admin'?queue(false):['student','accounts'].includes(role)?fees():''}`;
  }else if(section==='Admissions'){
    view.innerHTML=title('Admissions','Review enquiries and record follow-up progress.')+queue(true);
  }else if(section==='Directory'){
    view.innerHTML=title('Student directory','Explore the sample student register.')+`<div class="panel">${table(['Student','Programme','Cohort'],directory.map(r=>`<tr><td><strong>${esc(r.name)}</strong><small>${r.id}</small></td><td>${esc(r.program)}</td><td>${esc(r.year)}</td></tr>`).join(''))}</div>`;
  }else if(section==='My classes'){
    view.innerHTML=title('My classes','Sample class schedule for your workspace.')+schedule();
  }else if(section==='My fees'||section==='Fee register'){
    view.innerHTML=title(section,'Review the current semester balances.')+fees();
  }else if(section==='Announcements'){
    view.innerHTML=title('Announcements','News from across the college.')+notices();
  }else if(section==='Attendance'){
    view.innerHTML=title('Attendance','Record one session for your assigned section.')+attendance();loadRoster();
  }else if(section==='Module roadmap'){
    view.innerHTML=title('Module roadmap','23 modules planned for the campus platform.')+`<div class="panel roadmap">${sectionTitles.map((label,index)=>`<div><strong>${String(index+1).padStart(2,'0')} · ${esc(label)}</strong><small>${[0,2,3,4,8,11,20].includes(index)?'Demo preview':'Specified for later delivery'}</small></div>`).join('')}</div>`;
  }
}
function refreshQueue(){
  if(section==='Admissions'&&$('#queue-rows'))$('#queue-rows').innerHTML=enquiryRows(filtered());
  else if(section==='Overview')render();
}
async function loadRecords(){
  if(role!=='admin'||loading)return;
  loading=true;
  try{const payload=await api('/api/enquiries');if(role==='admin'){records=payload.records;refreshQueue();}}
  catch(ex){if(role==='admin')error(ex.message);}
  finally{loading=false;}
}
function enter(next){
  role=next;section='Overview';records=[];filter='';query='';error('');
  $('#sign-in').hidden=true;$('#workspace').hidden=false;
  render();
  if(role==='admin'){
    loadRecords();
    stream=new EventSource('/api/enquiries/stream');
    stream.addEventListener('admissions',()=>{clearTimeout(connectionTimer);connectionTimer=setTimeout(loadRecords,100);});
    stream.addEventListener('open',loadRecords);
  }
}
function renderRoles(){
  $('#role-list').innerHTML=Object.entries(roles).map(([key,value])=>`<button type="button" class="role-button" data-role="${key}"><span class="tile-icon">${icon(value.icon)}</span><span><strong>${value.title}</strong><small>${esc(value.description)}</small></span><span class="plus" aria-hidden="true">+</span></button>`).join('');
}
async function showRecord(id){
  const record=records.find(r=>r.id===id);
  if(!record)return;
  const request=++viewRequest;
  try{
    const {history}=await api('/api/enquiries/'+id);
    if(role!=='admin'||request!==viewRequest)return;
    $('#record-content').innerHTML=`<p class="eyebrow"><span></span> ${esc(id)}</p><h2 id="record-title">${esc(record.name)}</h2><p class="detail-key">${esc(record.email)} · ${esc(programme(record.program_id))}</p><p class="record-message">${esc(record.message||'No question supplied.')}</p><p>${status(record.status)}</p><h3>Activity</h3><ol class="history">${history.map(h=>`<li>${esc(h.to_status)} · ${dateFmt.format(new Date(h.at))}</li>`).join('')}</ol>${transitions[record.status].length?`<form id="update-enquiry" data-id="${esc(id)}" data-expected="${esc(record.status)}"><label>Move to<select name="status" required>${transitions[record.status].map(s=>`<option>${s}</option>`).join('')}</select></label><p class="form-error" id="record-error" role="alert"></p><button type="submit" class="button primary">Save status</button></form>`:''}`;
    if(!dialog.open)dialog.showModal();
  }catch(ex){error(ex.message);}
}
renderRoles();
api('/api/session').then(data=>{if(data.role&&roles[data.role]&&!role)enter(data.role);}).catch(ex=>{$('#sign-error').textContent=ex.message;});
document.addEventListener('click',async event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.dataset.role){
    $('#role-list').querySelectorAll('button').forEach(b=>b.disabled=true);
    $('#sign-error').textContent='';
    try{const result=await api('/api/session',{method:'POST',body:{role:button.dataset.role}});enter(result.role);}
    catch(ex){$('#sign-error').textContent=ex.message;}
    finally{$('#role-list').querySelectorAll('button').forEach(b=>b.disabled=false);}
  }
  if(button.dataset.section&&role&&roles[role].sections.includes(button.dataset.section)){
    const sidebarHadFocus=$('#sidebar').contains(button);
    section=button.dataset.section;openMenu(false);error('');render();
    if(sidebarHadFocus&&getComputedStyle($('#sidebar-toggle')).display!=='none')$('#sidebar-toggle').focus();
    else if(sidebarHadFocus)$('#workspace-nav [aria-current=page]').focus();
  }
  if(button.id==='sidebar-toggle'){
    const open=!$('#workspace').classList.contains('menu-open');
    openMenu(open);
    if(open)$('#workspace-nav [aria-current=page]').focus();
  }
  if(button.id==='record-close')dialog.close();
  if(button.dataset.record&&role==='admin')showRecord(button.dataset.record);
  if(button.id==='sign-out'){
    try{
      await api('/api/session',{method:'DELETE'});stream?.close();stream=null;
      clearTimeout(connectionTimer);role=null;viewRequest++;openMenu(false);$('#workspace').hidden=true;$('#sign-in').hidden=false;$('#role-list button').focus();
    }catch(ex){error(ex.message);}
  }
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&$('#workspace').classList.contains('menu-open')){openMenu(false);$('#sidebar-toggle').focus();}
});
view.addEventListener('input',event=>{
  if(event.target.id==='queue-search'){query=event.target.value;refreshQueue();}
});
view.addEventListener('change',event=>{
  if(event.target.id==='queue-filter'){filter=event.target.value;refreshQueue();}
  if(event.target.id==='attendance-date'){attendanceDate=event.target.value;if(attendanceDate)loadRoster();}
});
document.addEventListener('submit',async event=>{
  const form=event.target;
  if(form.id==='update-enquiry'){
    event.preventDefault();
    const errorNode=$('#record-error'),button=form.querySelector('button');
    errorNode.textContent='';button.disabled=true;
    try{
      await api('/api/enquiries/'+form.dataset.id,{method:'PATCH',body:{status:form.elements.status.value,expected:form.dataset.expected}});
      dialog.close();await loadRecords();toast('Enquiry status saved.');
    }catch(ex){errorNode.textContent=ex.message;}
    finally{button.disabled=false;}
  }
  if(form.id==='attendance-form'){
    event.preventDefault();
    const button=form.querySelector('button');
    error('');button.disabled=true;
    try{
      const marks=directory.map(r=>({studentId:r.id,status:form.elements.namedItem(r.id)?.value}));
      await api('/api/attendance',{method:'PUT',body:{date:attendanceDate,records:marks}});
      toast('Attendance saved.');
    }catch(ex){error(ex.message);}
    finally{button.disabled=false;}
  }
});
