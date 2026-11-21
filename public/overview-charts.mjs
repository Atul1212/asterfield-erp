import {esc} from './ui.mjs';

const money=paise=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(paise/100).replace(/\.00$/,'');
const shortDate=date=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
const weekday=date=>new Intl.DateTimeFormat('en-IN',{weekday:'short',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
function shiftDate(date,days){
  const value=new Date(date+'T12:00:00Z');value.setUTCDate(value.getUTCDate()+days);
  return value.toISOString().slice(0,10);
}
export function attendancePeriod(roll,snapshotDate,week){
  const offset=(new Date(snapshotDate+'T12:00:00Z').getUTCDay()+6)%7;
  const start=shiftDate(snapshotDate,-offset-(week==='previous'?7:0));
  const end=week==='previous'?shiftDate(start,6):snapshotDate;
  const byDate=new Map(roll.map(r=>[r.date,r]));
  return roll.filter(r=>r.date>=start&&r.date<=end).map(r=>({record:r,previous:byDate.get(shiftDate(r.date,-7))}));
}
export function receiptSeries(records){
  const posted=records.filter(r=>r.status==='Posted').toSorted((a,b)=>a.date.localeCompare(b.date));
  let running=0;
  return [...Map.groupBy(posted,r=>r.date)].map(([date,records])=>{
    const daily=records.reduce((n,r)=>n+r.amountInPaise,0);running+=daily;
    return {date,records,daily,running};
  });
}
function choice(value,text,selected){return `<option value="${value}"${selected?' selected':''}>${text}</option>`;}
function point(index,active,label,shape,date){
  return `<g data-plot-point="${index}" data-date="${esc(date)}" role="button" tabindex="${active?0:-1}" aria-pressed="${active}" aria-label="${esc(label)}"><title>${esc(label)}</title>${shape}</g>`;
}
function readout(index,active,body){
  return `<div data-plot-detail="${index}" ${active?'':'hidden'}>${body}</div>`;
}
const pointLine=(p,i)=>(i?'L':'M')+p.x.toFixed(1)+' '+p.y.toFixed(1);
const source=(r,text)=>`<a href="#sample-${esc(r.id)}">${esc(text)} ↗</a>`;
const summary=(label,value)=>`<span>${label}<b>${esc(value)}</b></span>`;

export function attendancePanel(roll,roster,snapshotDate,week='current',compare=false,selectedDate){
  const days=attendancePeriod(roll,snapshotDate,week),total=roster.length;
  const hasCompare=days.some(d=>d.previous)&&total>0;
  const selected=Math.max(0,days.findIndex(d=>d.record.date===selectedDate));
  const active=days.some(d=>d.record.date===selectedDate)?selected:days.length-1;
  const top=`<header><div class="panel-kicker">Student attendance</div><h2>Attendance trend</h2><select class="week-control" data-attendance-period aria-label="Attendance week">${choice('current','Snapshot week',week==='current')}${choice('previous','Previous week',week==='previous')}</select></header>`;
  const chartId='attendance';
  if(!days.length||!total)return `<section class="dash-panel trend-panel" data-plot="${chartId}">${top}<p class="empty-state">No marked register for this period.</p></section>`;
  const first=Date.parse(days[0].record.date),span=Math.max(1,Date.parse(days.at(-1).record.date)-first);
  const x=i=>48+448*(Date.parse(days[i].record.date)-first)/span, y=pct=>130-108*pct/100;
  const points=days.map(({record,previous},i)=>{
    const n=record.presentStudentIds.length,pct=Math.round(n*100/total);
    return {x:x(i),y:y(pct),n,pct,record,previous};
  });
  const line=points.map(pointLine).join(' ');
  let previousLine='',segment=false;
  for(const p of points){
    if(!p.previous){segment=false;continue;}
    previousLine+=(segment?' L':' M')+p.x+' '+y(Math.round(100*p.previous.presentStudentIds.length/total));segment=true;
  }
  return `<section class="dash-panel trend-panel" data-plot="attendance">${top}
    <div class="plot-controls"><span>${shortDate(days[0].record.date)} – ${shortDate(days.at(-1).record.date)}</span>
    <label><input type="checkbox" data-compare-week ${compare&&hasCompare?'checked':''} ${hasCompare?'':'disabled'}> Compare prior week</label></div>
    <div class="plot-legend"><span><i></i> Selected week</span>${compare&&hasCompare?'<span><i class="prior-key"></i> Prior week</span>':''}</div>
    <svg class="roll-chart interactive-plot" viewBox="0 0 544 157" role="group" aria-label="Daily attendance. Choose a point for its register."><defs><linearGradient id="att-wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#8c84cf" stop-opacity=".34"/><stop offset="1" stop-color="#8c84cf" stop-opacity=".02"/></linearGradient></defs>
    ${[0,50,100].map(n=>`<line class="guide" x1="40" x2="510" y1="${y(n)}" y2="${y(n)}"/><text x="31" y="${y(n)+4}" text-anchor="end">${n}%</text>`).join('')}
    <path d="${line} L${points.at(-1).x} 130 L48 130Z" fill="url(#att-wash)"/>
    ${compare&&hasCompare?`<path class="prior-line" d="${previousLine}"/>${points.filter(p=>p.previous).map(p=>`<rect class="prior-mark" x="${p.x-2}" y="${y(Math.round(100*p.previous.presentStudentIds.length/total))-2}" width="4" height="4"/>`).join('')}`:''}<path class="trend" d="${line}"/>
    ${points.map((p,i)=>point(i,i===active,shortDate(p.record.date)+', '+p.n+' of '+total+' present',`<rect class="point-hit" x="${p.x-26}" y="1" width="52" height="151"/><line class="point-guide" x1="${p.x}" x2="${p.x}" y1="${p.y}" y2="130"/><circle class="data-marker" cx="${p.x}" cy="${p.y}" r="5"/><text x="${p.x}" y="150" text-anchor="middle">${weekday(p.record.date)}</text>`,p.record.date)).join('')}</svg>
    <div class="plot-readouts" aria-live="polite">${points.map((p,i)=>readout(i,i===active,`<div class="readout-title"><strong>${shortDate(p.record.date)}</strong>${source(p.record,'Open roll call')}</div><div class="readout-values">${summary('Present',p.n+' / '+total)}${summary('Absent',total-p.n)}${summary('Attendance',p.pct+'%')}${compare&&p.previous?summary('Prior week',Math.round(p.previous.presentStudentIds.length*100/total)+'%'):''}</div>`)).join('')}</div>
    <details class="chart-data"><summary>View attendance figures</summary><ul>${points.map(p=>`<li>${source(p.record,shortDate(p.record.date))}<strong>${p.n} of ${total} present</strong></li>`).join('')}</ul></details></section>`;
}

export function collectionsPanel(snapshot,billed,paid,mode='running',selectedIndex=-1){
  const series=receiptSeries(snapshot.modules['13'].records),daily=mode==='daily';
  const active=selectedIndex>=0&&selectedIndex<series.length?selectedIndex:series.length-1;
  const ceiling=Math.max(1,...series.map(s=>s[mode]));
  const start=series.length?Date.parse(series[0].date):0,end=series.length?Date.parse(series.at(-1).date):0;
  const x=i=>32+280*(Date.parse(series[i].date)-start)/Math.max(1,end-start);
  const points=series.map((s,i)=>({...s,x:x(i),y:92-74*s[mode]/ceiling}));
  const line=points.map(pointLine).join(' '),pct=billed?Math.round(paid*100/billed):0;
  return `<section class="collection-panel" data-plot="fees"><header><div><small>Finance</small><h2>Fee collections</h2></div><a href="#module-13" aria-label="Open finance and accounting">↗</a></header>
    <div class="collection-value"><strong>${money(paid)}</strong><span>of ${money(billed)} billed</span></div>
    <div class="fee-modes" role="group" aria-label="Collection chart mode">${[['running','Running total'],['daily','By day']].map(([key,text])=>`<button type="button" data-fee-mode="${key}" aria-pressed="${mode===key}">${text}</button>`).join('')}</div>
    ${points.length?`<svg class="finance-chart interactive-plot" viewBox="0 0 344 116" role="group" aria-label="${daily?'Daily':'Cumulative'} receipts. Choose a date for details."><defs><linearGradient id="fee-wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#a4f3e7" stop-opacity=".35"/><stop offset="1" stop-color="#a4f3e7" stop-opacity=".02"/></linearGradient></defs><path class="finance-grid" d="M10 18h321M10 55h321M10 92h321"/>
    ${daily?'':`<path d="${line} L${points.at(-1).x} 92 L32 92Z" fill="url(#fee-wash)"/><path class="finance-line" d="${line}"/>`}
    ${points.map((p,i)=>point(i,i===active,shortDate(p.date)+', '+money(p[mode]),`<rect class="point-hit" x="${p.x-19}" y="0" width="38" height="112"/>${daily?`<rect class="receipt-bar" x="${p.x-10}" y="${p.y}" width="20" height="${92-p.y}" rx="3"/>`:`<line class="point-guide" x1="${p.x}" x2="${p.x}" y1="${p.y}" y2="92"/><circle class="data-marker" cx="${p.x}" cy="${p.y}" r="4.5"/>`}<text x="${p.x}" y="111" text-anchor="middle">${shortDate(p.date)}</text>`,p.date)).join('')}</svg>
    <div class="plot-readouts" aria-live="polite">${points.map((p,i)=>readout(i,i===active,`<div class="readout-title"><strong>${shortDate(p.date)}</strong><small>${p.records.length} ${p.records.length===1?'receipt':'receipts'}</small></div><div class="readout-values">${summary('Received that day',money(p.daily))}${summary('Running total',money(p.running))}</div><div class="receipt-links">${p.records.map(r=>source(r,r.id)).join('')}</div>`)).join('')}</div>`:'<p>No posted receipts.</p>'}
    <footer><span>${pct}% received</span><a href="#module-12">${money(billed-paid)} due →</a></footer></section>`;
}
