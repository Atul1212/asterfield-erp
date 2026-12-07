import {moduleGroups} from './campus-overview.mjs';
import {esc,icon} from './ui.mjs';

const sections={
  overview:['Campus overview','grid'],modules:['ERP modules','layers'],access:['Access management','shield'],
  masters:['Institution masters','shapes'],content:['Website content','book'],admissions:['Admissions','inbox'],students:['Student records','users'],attendance:['Attendance','calendar'],
  'school-classes':['Classes and sections','shapes'],'faculty-hr':['Faculty management','briefcase'],school:['School workspace','cap'],
  'school/admissions':['School admissions','inbox'],'school/classes':['School classes and attendance','calendar'],
  'school/students':['School student profiles and fees','users'],'school/faculty':['Faculty profiles','briefcase'],
  'school/module-controls':['Department module controls','shield'],
  'school/library':['Library loans','book'],'school/transport':['Transport assignments','inbox'],
  'school/reports':['School reports','grid'],'school/payroll':['Payroll register','briefcase']
};
function sidebarTree(modules,activeId,state){
  const titles=new Map(modules.map(m=>[m.id,m.title]));
  return `<div class="erp-subtree" id="erp-subtree" ${state.showTree?'':'hidden'}>${moduleGroups.map(group=>{
    const ids=group.ids.filter(id=>titles.has(id));
    if(!ids.length)return '';
    return `<details data-rail-group="${group.icon}" ${state.openGroups.has(group.icon)?'open':''}><summary>${esc(group.name)}<span>${ids.length}</span></summary><ul>${ids.map(id=>`<li><a href="#module-${id}" ${id===activeId?'aria-current="page"':''}><small>${id}</small><span>${esc(titles.get(id))}</span></a></li>`).join('')}</ul></details>`;
  }).join('')}</div>`;
}
export function shell(user,section,content,modules=[],activeId='',rail={showTree:true,openGroups:new Set(['grid'])}){
  const isSample=section.startsWith('module-')||section.startsWith('sample-');
  const active=isSample?'modules':section.startsWith('student-')?'students':section.startsWith('school/student/')?'school/students':
    section.startsWith('school/class/')?'school/classes':section.startsWith('school/faculty/')?'school/faculty':section.startsWith('faculty-hr/')?'faculty-hr':section;
  const link=key=>{
    const [label,glyph]=sections[key];
    return `<a href="#${key}" ${active===key?'aria-current="page"':''}>${icon(glyph)}<span>${key==='access'&&!user.super?'My access':label}</span></a>`;
  };
  const heading=modules.find(m=>m.id===activeId)?.title||sections[active]?.[0]||'Workspace', name=user.super?'Super Admin':user.roles.join(', ')||'Member';
  const sample=active==='overview'||active==='modules';
  return `<div class="office${section==='overview'?' overview-office':''}"><aside class="office-rail" id="office-nav"><a href="/" class="office-brand"><img src="/crest.svg" alt="" width="38" height="44"><span>Asterfield<small>SCHOOL ERP</small></span></a>
    <div class="rail-campus">${icon('cap')}<span>Main campus<small>School workspace</small></span></div>
    <nav aria-label="Workspace navigation"><small>Workspace</small>${user.super?link('overview')+`<div class="rail-module-row">${link('modules')}<button type="button" data-rail-toggle aria-label="Show or hide module groups" aria-controls="erp-subtree" aria-expanded="${rail.showTree}">⌄</button></div>${sidebarTree(modules,activeId,rail)}`:''}${!user.schoolOnly?link('access'):''}
    ${user.schoolScope?'<small>School workspace</small>'+link('school')+(user.super||user.roles.includes('School Admin')?
      ['school/admissions','school/classes','school/students','school/faculty','school/library','school/transport','school/reports','school/payroll','school/module-controls'].map(link).join(''):''):''}
    ${user.super||user.permissions.length?'<small>School operations</small>':''}${user.super?link('school-classes')+link('masters'):''}${user.super||user.permissions.includes('content.read')?link('content'):''}${user.permissions.includes('admissions.read')?link('admissions'):''}${user.super||user.permissions.includes('office.05.read')||user.permissions.includes('ledger.read')?link('students'):''}${user.permissions.includes('attendance.read')?link('attendance'):''}${!user.schoolOnly&&(user.facultyId||user.permissions.some(p=>p.startsWith('hr.')&&p!=='hr.self'))?link('faculty-hr'):''}${!user.super&&user.permissions.some(p=>p.startsWith('office.')&&p.endsWith('.read'))?'<a href="/register.html">School registers</a>':''}</nav>
    <div class="rail-foot"><a href="/">${icon('cap')} School website ↗</a>${user.schoolOnly?'':'<button data-mode="password">'+icon('lock')+' Change password</button>'}<button data-op="logout">${icon('logout')} Sign out</button></div></aside>
    <div class="office-body"><header class="office-bar"><button type="button" data-nav-toggle aria-label="Open navigation" aria-expanded="false" aria-controls="office-nav">${icon('menu')}</button><div class="crumb"><span class="crumb-parent">Workspace /</span> <b>${esc(!user.super&&active==='access'?'My access':heading)}</b></div><div class="bar-tools">${user.super?`<button class="workspace-search" data-office-search aria-label="Search workspace">${icon('search')}<span>Search workspace</span><kbd>Ctrl K</kbd></button>`:''}<div class="office-person"><span class="person-icon">${icon('shield')}</span><span>${esc(name)}<small>${esc(user.username)}</small></span></div></div></header>
    <div class="office-content">${sample?`<div class="sample-bar"><span><i></i> Demo snapshot</span><div class="snapshot-tools"><button data-reload>Refresh data</button><button data-export>${icon('layers')} Export demo data</button></div></div>`:''}${content}</div></div></div>`;
}
export function loginShell(content){
  return `<div class="login-layout"><aside class="login-campus"><a class="office-brand" href="/"><img src="/crest.svg" alt="" width="38" height="44"><span>Asterfield<small>SCHOOL ERP</small></span></a><div><p>ASTERFIELD SCHOOL</p><h2>Campus office</h2></div></aside><div class="login-content"><a href="/" class="back-crumb">← School website</a>${content}</div></div>`;
}
