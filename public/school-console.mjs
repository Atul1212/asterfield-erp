import {esc} from './ui.mjs';
import {classLabel} from './school-catalog.mjs';

export const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const input=(name,label,type='text',extra='')=>`<label>${label}<input class="control" name="${name}" type="${type}" required ${extra}></label>`;
const select=(name,label,items)=>`<label>${label}<select class="control" name="${name}" required><option value="">Choose</option>${items.map(([id,title])=>`<option value="${esc(id)}">${esc(title)}</option>`).join('')}</select></label>`;
const list=(items,empty)=>items.length?'<ul>'+items.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':'<p class="muted">'+empty+'</p>';
export const periodLine=p=>`${weekdays[p.day-1]} ${p.starts}–${p.ends} · ${p.subject} · ${p.teacher} · ${p.room}`;
export function classWorkspace(section,data){
  const {subjects,periods,assessments,roster}=data;
  const form=(action,fields,label)=>`<form class="student-form" data-op="school-academics" data-action="${action}" data-section="${section.id}">${fields}<button class="button primary">${label}</button></form>`;
  const subject=select('subjectId','Subject',subjects.map(s=>[s.id,s.code+' · '+s.title]));
  return `<div class="student-page"><a href="#school-classes">← Classes and sections</a>
  <div class="student-heading"><div><p>${esc(section.campus)} · ${esc(section.year)}</p><h1>${esc(classLabel(section.grade)+' · Section '+section.section)}</h1><span>${roster.length} enrolled students</span></div></div>
  <div class="student-layout">
    <section class="desk-card"><header><h2>Subjects</h2></header>${list(subjects.map(s=>s.code+' · '+s.title),'Add the first subject.')}
    ${form('subject',input('code','Subject code')+input('title','Subject name'),'Add subject')}</section>
    <section class="desk-card"><header><h2>Class roster</h2></header>
    ${roster.length?'<ul>'+roster.map(r=>`<li><a href="#student-${esc(r.id)}">${esc(r.roll+' · '+r.name)}</a></li>`).join('')+'</ul>':'<p class="muted">Assign enrolled students from Student records.</p>'}
    <a href="#attendance">Open class attendance →</a></section>
    <section class="desk-card"><header><h2>Weekly timetable</h2></header>${list(periods.map(periodLine),'No periods scheduled.')}
    <details class="feature-details"><summary>Add a period</summary>${form('period',subject+select('day','Day',weekdays.map((d,i)=>[i+1,d]))+
      input('starts','Start','time')+input('ends','End','time')+input('teacher','Teacher')+input('room','Room'),'Add period')}</details></section>
    <section class="desk-card"><header><h2>Assessments and marks</h2></header>
    ${list(assessments.map(a=>a.term+' · '+a.subject+' · '+a.title+' · out of '+a.maximum),'No assessments recorded.')}
    <details class="feature-details"><summary>Create assessment</summary>${form('assessment',subject+input('term','Term')+input('title','Assessment title')+input('maximum','Maximum marks','number','min="1" max="1000"'),'Create assessment')}</details>
    <details class="feature-details"><summary>Record a mark</summary>${form('marks',select('assessmentId','Assessment',assessments.map(a=>[a.id,a.term+' · '+a.subject+' · '+a.title+' / '+a.maximum]))+
      select('studentId','Student',roster.map(r=>[r.id,r.roll+' · '+r.name]))+input('score','Marks obtained','number','min="0" max="1000"'),'Save mark')}</details></section>
  </div></div>`;
}
