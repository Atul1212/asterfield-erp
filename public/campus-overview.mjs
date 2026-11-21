import {reportData,campusSummary,attentionPanel,registrationsPanel,feeContributions,attendanceTarget} from './campus-report.mjs';
import {attendancePanel,collectionsPanel} from './overview-charts.mjs';
import {attendanceGrid,miniPlot,directoryCounts,studentProfile} from './office-visuals.mjs';
import { esc, icon } from './ui.mjs';

export const moduleGroups = [
  {name:'College office', ids:['01','02','03','04','05'], icon:'grid'},
  {name:'Teaching & learning', ids:['06','07','08','09','10','11'], icon:'book'},
  {name:'Money & people', ids:['12','13','14'], icon:'briefcase'},
  {name:'Campus life', ids:['15','16','17','18','19','20'], icon:'cap'},
  {name:'Communication & outcomes', ids:['21','22','23'], icon:'bell'}
];
const labels={presentStudentIds:'Present students',amountInPaise:'Amount',mobile:'Mobile',email:'Email',maximumScore:'Maximum marks',payPeriod:'Payroll month',assetTag:'Asset tag'};
const numberMoney=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
const money=paise=>numberMoney.format(paise/100);
export const formatDate=(value,options={day:'numeric',month:'short',year:'numeric'})=>new Intl.DateTimeFormat('en-IN',{...options,timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
export const sampleLink=(id,label,cls='')=>`<a class="${cls}" href="#sample-${esc(id)}">${esc(label)}</a>`;
const moduleLink=(id,label,cls='')=>`<a class="${cls}" href="#module-${esc(id)}">${esc(label)}</a>`;
const rows=(snapshot,id)=>snapshot.modules[id].records;
const recordsById=snapshot=>new Map(Object.entries(snapshot.modules).flatMap(([module,group])=>group.records.map(record=>[record.id,{module,record}])));
export function campusTotals(snapshot){
  const course=rows(snapshot,'09').find(r=>r.date===snapshot.snapshotDate)?.links[0];
  const roll=rows(snapshot,'09').filter(r=>r.links.includes(course)).toSorted((a,b)=>a.date.localeCompare(b.date));
  const roster=rows(snapshot,'07').filter(r=>r.links.includes(course)&&r.status==='Registered');
  const schedule=rows(snapshot,'08').filter(r=>r.date===snapshot.snapshotDate).toSorted((a,b)=>a.startTime.localeCompare(b.startTime));
  const requests=rows(snapshot,'20').filter(r=>r.status!=='Resolved');
  const billed=rows(snapshot,'12').reduce((sum,r)=>sum+r.amountInPaise,0);
  const paid=rows(snapshot,'13').filter(r=>r.status==='Posted').reduce((sum,r)=>sum+r.amountInPaise,0);
  return {roster,roll,schedule,requests,billed,paid};
}
function stat(id,glyph,tint,label,value,caption,plot,items){
  const breakdown=items.map(([reference,name,amount])=>`<li>${sampleLink(reference,name)}<b>${esc(amount)}</b></li>`).join('');
  return `<article class="metric-tile"><a class="camp-stat ${tint}" href="#module-${id}"><div><span class="stat-icon">${icon(glyph)}</span><span>${label}</span></div><div class="value-line"><strong>${value}</strong>${plot}</div></a>
    <details class="metric-breakdown" name="metric-breakdowns"><summary>${esc(caption)}</summary><ul>${breakdown||'<li>No matching records.</li>'}</ul></details></article>`;
}
function journeyPanel(snapshot,roster,roll){
  const applications=rows(snapshot,'04').filter(r=>r.intake===snapshot.intake);
  const applicationIds=new Set(applications.map(r=>r.id));
  const students=rows(snapshot,'05').filter(r=>r.status==='Enrolled'&&r.links.some(id=>applicationIds.has(id)));
  const regByStudent=new Map(roster.flatMap(r=>r.links.map(id=>[id,r])));
  const registered=students.filter(r=>regByStudent.has(r.id)),present=new Set(roll?.presentStudentIds||[]);
  const stages=[['Applications','04',applications],['Enrolled','05',students],['Registered','07',registered.map(r=>regByStudent.get(r.id))],['In class','09',registered.filter(r=>present.has(r.id))]];
  return `<section class="dash-panel journey-panel" data-journey><header><div class="panel-kicker">Admissions to attendance</div><h2>The student journey</h2></header><p class="panel-note">Intake ${esc(snapshot.intake)} · select a stage to see its records.</p><div class="journey-stages" role="group" aria-label="Journey stage">${stages.map(([label,,records],i)=>`<button data-journey-stage="${i}" aria-pressed="${i===0}"><span>${label}</span><progress aria-label="${label}" value="${records.length}" max="${applications.length||1}"></progress><b>${records.length}</b></button>`).join('')}</div>
    <div class="journey-details" aria-live="polite">${stages.map(([label,id,records],i)=>`<div data-journey-detail="${i}" ${i?'hidden':''}><div class="readout-title"><strong>${label} · ${records.length}</strong>${moduleLink(id,'Open module ↗')}</div><div class="journey-examples">${records.slice(0,3).map(r=>sampleLink(r.id,r.title,'relation')).join('')||'No matching records.'}</div>${records.length>3?`<details><summary>View remaining ${records.length-3}</summary><div class="journey-examples">${records.slice(3).map(r=>sampleLink(r.id,r.title,'relation')).join('')}</div></details>`:''}</div>`).join('')}</div></section>`;
}
export function overview(snapshot,week,modules){
  const {roll,roster,schedule,requests,billed,paid}=campusTotals(snapshot);
  const present=roll.at(-1)?.presentStudentIds.length??0, index=recordsById(snapshot);
  const receipts=rows(snapshot,'13').filter(r=>r.status==='Posted').toSorted((a,b)=>a.date.localeCompare(b.date));
  let sum=0;const collectionTrend=receipts.map(r=>(sum+=r.amountInPaise));
  const morning= schedule.filter(r=>r.startTime<'12:00').length;
  const requestMix=['Open','In progress','Resolved'].map(state=>rows(snapshot,'20').filter(r=>r.status===state).length);
  const totals={roll,roster,schedule,requests,billed,paid},report=reportData(snapshot,totals);
  const dateLabel=formatDate(snapshot.snapshotDate,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  return `<div class="executive-overview"><header class="report-mast"><div><p>${icon('pin')} Main campus <i></i> ${dateLabel}</p><h1>Campus overview</h1></div><a href="#modules">Explore modules <span aria-hidden="true">↗</span></a></header>
    <nav class="report-nav" aria-label="On this overview">${[['summary','Campus summary'],['performance','Performance'],['academics','Academics'],['finance','Finance'],['operations','Daily operations']].map(([id,name])=>`<button type="button" data-report-jump="${id}">${name}</button>`).join('')}</nav>
    ${campusSummary(report,totals)}
    <section class="report-section" data-report-section="performance"><div class="report-heading"><h2>Campus performance</h2><span>Explore the underlying records</span></div><div class="camp-metrics">
    ${stat('09','users','sea','Students present',present+'<em> / '+roster.length+'</em>','Daily counts',miniPlot(roll.slice(-10).map(r=>r.presentStudentIds.length)),roll.slice(-10).map(r=>[r.id,formatDate(r.date),r.presentStudentIds.length+' present']))}
    ${stat('08','calendar','iris','Classes today',schedule.length,'Teaching times',miniPlot([morning,schedule.length-morning],'bars'),schedule.map(r=>[r.id,r.title,r.startTime]))}
    ${stat('13','briefcase','gold','Fees received',money(paid),'Posted receipts',miniPlot(collectionTrend),receipts.map(r=>[r.id,r.title,money(r.amountInPaise)]))}
    ${stat('20','inbox','rose','Open requests',requests.length,'Request status',miniPlot(requestMix,'bars'),rows(snapshot,'20').map(r=>[r.id,r.title,r.status]))}</div>
    </section><div class="teaching-strip"><span>${icon('calendar')} <strong>Today on campus</strong></span><span>${schedule.length} classes · ${morning} before noon</span><button type="button" data-report-jump="operations">View timetable →</button></div>
    ${attentionPanel(report.attention)}
    <section class="report-section" data-report-section="academics"><div class="report-heading"><h2>Academic activity</h2></div><div class="camp-panels primary-analytics">${attendancePanel(roll,roster,snapshot.snapshotDate,week,true)}${registrationsPanel(snapshot,report.courses)}</div></section>
    <section class="report-section" data-report-section="finance"><div class="report-heading"><h2>Campus finance</h2></div><div class="camp-panels finance-pair">${collectionsPanel(snapshot,billed,paid)}${feeContributions(report.contributions,paid)}</div></section>
    <section class="report-section" data-report-section="operations"><div class="report-heading"><h2>Daily operations</h2>${roster.length?sampleLink(roster[0].links[0],"Follow a student’s day →"):''}</div><div class="camp-panels daily-operations">${attendanceTarget(report.present,roster.length)}<section class="dash-panel agenda"><header><div class="panel-kicker">Teaching</div><h2>Class timetable</h2>${moduleLink('08','View all →','corner-link')}</header><ol>${schedule.map(r=>`<li><time>${r.startTime}</time><div>${sampleLink(r.id,r.title)}<small>${esc(index.get(r.links[1])?.record.title??'Room pending')}</small></div></li>`).join('')}</ol></section>
    </div><div class="camp-panels daily-operations">
    ${journeyPanel(snapshot,roster,roll.at(-1))}
    <section class="dash-panel requests"><header><div class="panel-kicker">Student services</div><h2>Requests needing attention</h2>${moduleLink('20','All requests →','corner-link')}</header>${requests.map(r=>`<div class="req-row">${sampleLink(r.id,r.title)}<span>${esc(index.get(r.links[0])?.record.title??'Student pending')}</span><small>${r.status}</small></div>`).join('')}</section>
    </div></section>
    ${attendanceGrid(snapshot,roll,roster)}<section class="dash-panel"><header><div class="panel-kicker">Across the college</div><h2>College activity map</h2><a class="corner-link" href="#modules">All 23 modules →</a></header><div class="flow-selector"><label for="flow-module">See the connections for</label><select id="flow-module" class="week-control">${modules.map(m=>`<option value="${esc(m.id)}"${m.id==='09'?' selected':''}>${esc(m.title)}</option>`).join('')}</select></div><div class="module-flow" aria-live="polite">${moduleFlow(modules,'09')}</div><div class="activity-map">${moduleGroups.map(group=>`<div><span>${icon(group.icon)}${esc(group.name)}</span>${group.ids.map(id=>moduleLink(id,modules.find(m=>m.id===id).title,'map-link')).join('')}</div>`).join('')}</div></section></div>`;
}
export function moduleFlow(modules,id){
  const selected=modules.find(m=>m.id===id);
  const from=modules.filter(m=>selected.requires.includes(m.id)),to=modules.filter(m=>m.requires.includes(id));
  const group=(label,list,empty)=>`<div><small>${label}</small>${list.length?list.map(m=>`<button type="button" class="relation" data-flow-pick="${m.id}" aria-label="Show connections for ${esc(m.title)}">${esc(m.title)}</button>`).join(''):'<span>'+empty+'</span>'}</div>`;
  return group('Uses data from',from,'Starts here')+'<b aria-hidden="true">→</b><div class="flow-focus"><small>Selected module</small>'+moduleLink(id,selected.title,'relation')+'</div><b aria-hidden="true">→</b>'+group('Supplies data to',to,'End of this path');
}
export function directoryScreen(modules,snapshot){
  const names=new Map(modules.map(m=>[m.id,m.title]));
  return `<div class="directory-mast"><div><p>College workspace</p><h1>ERP modules</h1><span>Open a register, review an office request or trace a record across departments.</span></div><div class="directory-fact"><b>${directoryCounts(modules,snapshot)}</b><small>linked demo records</small></div></div>
  <label class="module-search">${icon('search')}<input type="search" placeholder="Find a module" aria-label="Find a module"></label><p class="no-matches" hidden>No matching modules.</p>
  ${moduleGroups.map(group=>`<section class="catalog-group"><h2>${group.name}</h2><div class="catalog-grid">${group.ids.map(id=>`<a href="#module-${id}" class="module-tile" data-search="${esc((id+' '+group.name+' '+names.get(id)+' '+snapshot.modules[id].purpose).toLowerCase())}"><div class="module-tile-top"><i>${icon(group.icon)}</i><small>Module ${id}</small></div><strong>${esc(names.get(id))}</strong><span>${esc(snapshot.modules[id].purpose)}</span><footer>${snapshot.modules[id].records.length} records <b>↗</b></footer></a>`).join('')}</div></section>`).join('')}`;
}
const fieldName=key=>labels[key]||key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
export const contactKey=(snapshot,accountId)=>'asterfield.demo.contacts.'+snapshot.datasetId+'.v'+snapshot.schemaVersion+'.'+accountId;
export function validContact({email,mobile}){
  return typeof email==='string'&&email.length<=160&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)&&typeof mobile==='string'&&/^\+91[0-9]{10}$/.test(mobile);
}
export function recordScreen(id,modules,snapshot,contacts){
  const index=recordsById(snapshot),entry=index.get(id);
  if(!entry)return '<div class="screen-title"><h1>Record unavailable</h1><a href="#modules">Browse modules</a></div>';
  const {module,record}=entry;
  const contact=module==='05'&&validContact(contacts[id]||{})?contacts[id]:{};
  const data={...record,...contact};
  const fields=Object.entries(data).filter(([k])=>!['id','title','status','links'].includes(k));
  const name=modules.find(m=>m.id===module).title;
  const linkTo=ref=>sampleLink(ref,index.get(ref).record.title+' · '+ref,'relation');
  return `${moduleLink(module,'← '+name,'back-crumb')}<div class="screen-title"><small>${esc(id)} · DEMO RECORD</small><h1>${esc(record.title)}</h1><p>${esc(name)}</p></div>
  ${module==='05'?studentProfile(snapshot,record)+`<p class="student-record-link"><a class="button primary" href="#student-${esc(record.id)}">Open full student and fee profile →</a></p>`:''}<section class="dash-panel"><header><h2>Record details</h2><span class="corner-count">${esc(record.status)}</span></header><dl class="field-list">${fields.map(([key,value])=>`<div><dt>${esc(fieldName(key))}</dt><dd>${key==='presentStudentIds'?value.map(linkTo).join(''):key==='amountInPaise'?money(value):esc(value)}</dd></div>`).join('')||'<div><dt>Record ID</dt><dd>'+esc(id)+'</dd></div>'}</dl></section>
  <section class="dash-panel"><header><h2>Linked records</h2></header><div class="relations">${[...new Set([...record.links,...[...index.values()].filter(({record:r})=>r.links.includes(id)||r.presentStudentIds?.includes(id)).map(({record:r})=>r.id)])].map(linkTo).join('')||'<p>No linked records.</p>'}</div></section>
  ${module==='05'?`<section class="dash-panel"><header><h2>Edit demo contact</h2></header><p class="panel-note">Changes are saved in this browser. Use Export demo data to keep a copy.</p><form class="contact-form" data-op="demo-contact" data-record="${esc(id)}"><label>Email<input class="control" required type="email" name="email" maxlength="160" pattern="[^\\s@]+@[^\\s@]+\\.[^\\s@]+" value="${esc(data.email)}"></label><label>Mobile number<span class="phone-field"><b>+91</b><input class="control" required type="tel" name="mobile" inputmode="numeric" pattern="[0-9]{10}" title="Enter exactly 10 digits after +91" value="${esc(data.mobile.slice(3))}"></span></label><button class="button primary" type="submit">Save demo contact</button></form></section>`:''}`;
}
