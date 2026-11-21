import {esc} from './ui.mjs';
const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(value/100);
const day=date=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
export function attendanceGrid(snapshot,roll,roster){
  const names=new Map(snapshot.modules['05'].records.map(r=>[r.id,r.title]));
  const columns=roll.slice(-10),students=[...new Set(roster.map(r=>r.links.find(id=>names.has(id))).filter(Boolean))];
  return `<section class="desk-card attendance-matrix"><header><div><small>Class register</small><h2>Attendance by student</h2></div><a href="#module-09/records">Open register →</a></header>
    <div class="matrix-tools"><label>Student<input type="search" data-matrix-search placeholder="Name or ID"></label><label>Teaching day<select data-matrix-date><option value="">All days</option>${columns.map(c=>`<option value="${esc(c.date)}">${day(c.date)}</option>`).join('')}</select></label><label>Show marks<select data-matrix-mark><option value="">All marks</option><option value="absent">Absences</option><option value="present">Present</option></select></label></div>
<div class="matrix-legend"><span><i></i> Present</span><span><i></i> Absent</span></div><div class="matrix-scroll"><table><thead><tr><th>Student</th>${columns.map(c=>`<th scope="col" data-day="${esc(c.date)}">${day(c.date)}</th>`).join('')}</tr></thead><tbody>${students.map(id=>`<tr data-student="${esc((names.get(id)+' '+id).toLowerCase())}"><th scope="row"><a href="#sample-${esc(id)}">${esc(names.get(id))}</a></th>${columns.map(c=>{
      const present=c.presentStudentIds.includes(id),label=names.get(id)+' · '+day(c.date)+' · '+(present?'Present':'Absent');
      return `<td data-day="${esc(c.date)}"><a class="matrix-cell ${present?'present':'absent'}" aria-label="${esc(label)}" title="${esc(label)}" href="#sample-${esc(c.id)}">${present?'✓':'–'}</a></td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div><p data-matrix-count aria-live="polite">${students.length} students · ${students.length*columns.length} marks</p></section>`;
}
export function directoryCounts(modules,snapshot){
  return modules.map(m=>snapshot.modules[m.id].records.length).reduce((a,b)=>a+b,0);
}
export function studentProfile(snapshot,student){
  const rows=id=>snapshot.modules[id].records;
  const own=id=>rows(id).filter(r=>r.links.includes(student.id));
  const courses=new Set(rows('06').map(r=>r.id));
  const registrations=own('07').filter(r=>r.status==='Registered');
  const enrolledCourses=new Set(registrations.flatMap(r=>r.links.filter(id=>courses.has(id))));
  const rolls=rows('09').filter(r=>r.status==='Marked'&&r.links.some(id=>enrolledCourses.has(id)));
  const present=rolls.filter(r=>r.presentStudentIds.includes(student.id)).length;
  const bills=own('12'),billIds=new Set(bills.map(r=>r.id));
  const receipts=rows('13').filter(r=>r.status==='Posted'&&r.links.some(id=>billIds.has(id)));
  const amount=rs=>rs.reduce((n,r)=>n+r.amountInPaise,0);
  const requests=own('20').filter(r=>r.status!=='Resolved');
  const metric=(value,label,records,module)=>`<a href="${records.length?'#sample-'+esc(records[0].id):'#module-'+module+'/records'}"><strong>${esc(value)}</strong><span>${esc(label)} ↗</span></a>`;
  return `<section class="student-summary"><header><h2>Student overview</h2><small>${day(snapshot.snapshotDate)}</small></header><div>
    ${metric(registrations.length,'Course registrations',registrations,'07')}${metric(rolls.length?present+' / '+rolls.length:'—','Classes attended',rolls,'09')}
    ${metric(money(amount(bills)-amount(receipts)),'Fees outstanding',bills,'12')}${metric(requests.length,'Open service requests',requests,'20')}</div></section>`;
}
export function miniPlot(values,kind='line'){
  if(!values.length)return '';
  const max=Math.max(1,...values),x=i=>4+i*70/Math.max(values.length-1,1),y=v=>24-20*v/max;
  if(kind==='bars')return `<svg class="stat-mini" viewBox="0 0 80 28" aria-hidden="true">${values.map((n,i)=>`<rect x="${i*80/values.length+1}" y="${y(n)}" width="${Math.max(2,80/values.length-4)}" height="${25-y(n)}" rx="2"/>`).join('')}</svg>`;
  const d=values.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v)).join(' ');
  return `<svg class="stat-mini" viewBox="0 0 80 28" aria-hidden="true"><path class="mini-fill" d="${d} L${x(values.length-1)} 27 L4 27Z"/><path class="mini-line" d="${d}"/></svg>`;
}
