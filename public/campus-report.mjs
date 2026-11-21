import {esc,icon} from './ui.mjs';
import {buildModuleChart} from './module-charts.mjs';

const rupees=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:0});
const cash=paise=>rupees.format(paise/100);
const percent=(value,total)=>total?100*value/total:null;
const rateLabel=rate=>rate===null?'No data':Number(rate.toFixed(1))+'%';
const recordLink=(r,label=r.title)=>`<a href="#sample-${esc(r.id)}">${esc(label)}</a>`;
const source=(id,label)=>`<a class="report-source" href="#module-${id}/records"><span>${esc(label)}</span><span aria-hidden="true">↗</span></a>`;
const toneClasses=['claret','ochre','sage','plum','clay','umber'];

export function reportData(snapshot,totals){
  const data=id=>snapshot.modules[id].records;
  const profiles=data('05'),beds=data('16'),assets=data('18'),tickets=data('20');
  const published=data('21').filter(r=>Number.isFinite(r.recipients)&&r.recipients>0);
  const receipts=data('13').filter(r=>r.status==='Posted');
  const billIndex=new Map(data('12').map(b=>[b.id,b]));
  const paidByBill=Map.groupBy(receipts,r=>r.links.find(id=>billIndex.has(id)));
  const contributions=[...paidByBill].map(([id,records])=>({
    bill:billIndex.get(id),records,amount:records.reduce((n,r)=>n+r.amountInPaise,0)
  })).sort((a,b)=>b.amount-a.amount);
  const covered=new Map(contributions.filter(row=>row.bill).map(row=>[row.bill.id,row.amount]));
  const openBills=data('12').filter(b=>(covered.get(b.id)||0)<b.amountInPaise);
  return {
    profiles,enrolled:profiles.filter(r=>r.status==='Enrolled').length,beds,occupied:beds.filter(r=>r.status==='Occupied').length,
    assets,ready:assets.filter(r=>r.status==='In service').length,tickets,closed:tickets.filter(r=>r.status==='Resolved').length,
    present:totals.roll.find(r=>r.date===snapshot.snapshotDate)?.presentStudentIds.length??0,
    contributions,courses:buildModuleChart('07',snapshot),
    attention:[
      {label:'Partly or unpaid bills',icon:'briefcase',rows:openBills},
      {label:'Unresolved requests',icon:'inbox',rows:totals.requests},
      {label:'Assets in repair',icon:'layers',rows:assets.filter(r=>r.status==='In repair')},
      {label:'Notices awaiting delivery',icon:'bell',rows:published.filter(r=>r.delivered<r.recipients)}
    ]
  };
}

function gauge(value,total,shape,unit){
  const pct=percent(value,total),arc=shape==='arc';
  const path=arc?'M22 90 A49 49 0 1 1 98 90':'M60 10 A49 49 0 1 1 59.999 10';
  const length=Math.max(0,Math.min(100,pct??0));
  return `<div class="summary-meter ${arc?'open-meter':''}"><svg viewBox="0 0 120 114" aria-hidden="true"><path class="meter-track" d="${path}" pathLength="100"/>${length?`<path class="meter-value" d="${path}" pathLength="100" stroke-dasharray="${length} 100"/>`:''}</svg><div><strong>${total?value:'—'}</strong><small>${esc(unit)}</small></div></div>`;
}

const bar=(value,total)=>`<svg class="share-bar" viewBox="0 0 100 5" preserveAspectRatio="none" aria-hidden="true"><rect class="bar-track" width="100" height="5" rx="2.5"/><rect class="bar-value" width="${Math.max(0,Math.min(100,percent(value,total)??0))}" height="5" rx="2.5"/></svg>`;
const facts=items=>`<dl class="summary-facts">${items.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
function card(title,tone,graphic,note,items,id,link){
  return `<article class="summary-card tone-${tone}"><h3>${esc(title)}</h3><div class="summary-figure">${graphic}</div><p class="summary-note">${esc(note)}</p>${facts(items)}${source(id,link)}</article>`;
}

export function campusSummary(report,totals){
  const {profiles,enrolled,beds,occupied,assets,ready,tickets,closed,present}=report;
  const {roster,billed,paid,requests}=totals;
  const ratio=(value,total,suffix)=>total?rateLabel(percent(value,total))+' '+suffix:'No records';
  const feePct=percent(paid,billed);
  const fees=`<div class="fee-meter"><div><strong>${feePct===null?'—':rateLabel(feePct)}</strong><small>collected</small></div>${bar(paid,billed)}</div>`;
  const cases=`<div class="ticket-meter"><strong>${tickets.length}</strong><small>service requests</small><div>Open <b>${requests.length}</b></div>${bar(requests.length,tickets.length)}<div>Resolved <b>${closed}</b></div>${bar(closed,tickets.length)}</div>`;
  const equipment=`<div class="asset-meter"><strong>${ready}<small> ready</small></strong><div class="asset-blocks">${assets.slice(0,12).map(r=>`<a href="#sample-${esc(r.id)}" class="${r.status==='In service'?'available':''}" title="${esc(r.title+' · '+r.status)}" aria-label="${esc(r.title+' · '+r.status)}">${icon('layers')}</a>`).join('')}${assets.length>12?`<a href="#module-18/records">+${assets.length-12}</a>`:''}</div></div>`;
  return `<section class="report-section" data-report-section="summary"><div class="report-heading"><h2>Campus summary</h2><span>Main campus · demo snapshot</span></div><div class="summary-grid">
    ${card('Morning attendance','claret',gauge(present,roster.length,'arc','present'),ratio(present,roster.length,'present'),[['On roll',roster.length],['Absent',roster.length-present]],'09','Attendance')}
    ${card('Student profiles','ochre',gauge(enrolled,profiles.length,'ring','enrolled'),ratio(enrolled,profiles.length,'enrolled'),[['Total profiles',profiles.length],['Graduated',profiles.filter(p=>p.status==='Graduated').length]],'05','Student register')}
    ${card('Hostel beds','sage',gauge(occupied,beds.length,'arc','occupied'),ratio(occupied,beds.length,'occupied'),[['Total beds',beds.length],['Available',beds.filter(b=>b.status==='Available').length]],'16','Hostel register')}
    ${card('Fee collection','plum',fees,'Share of billed fees',[['Received',cash(paid)],['Billed',cash(billed)]],'13','Fee receipts')}
    ${card('Student services','clay',cases,ratio(closed,tickets.length,'resolved'),[['New',tickets.filter(t=>t.status==='Open').length],['In progress',tickets.filter(t=>t.status==='In progress').length]],'20','Service desk')}
    ${card('Campus equipment','umber',equipment,'One block per asset',[['Registered',assets.length],['In repair',assets.filter(r=>r.status==='In repair').length]],'18','Asset register')}
    </div></section>`;
}

export function attentionPanel(queues){
  return `<section class="report-section"><div class="report-heading"><h2>Needs attention</h2><span>Open a queue to see its records</span></div><div class="attention-grid">${queues.map(({label,icon:glyph,rows})=>`<details><summary>${icon(glyph)}<span>${esc(label)}</span><b>${rows.length}</b></summary><ul>${rows.map(r=>`<li>${recordLink(r)}</li>`).join('')||'<li>Queue clear</li>'}</ul></details>`).join('')}</div></section>`;
}

export function registrationsPanel(snapshot,courses){
  const {points,headline}=courses;
  const lookup=new Map(snapshot.modules['07'].records.map(r=>[r.id,r]));
  let offset=0;
  const arcs=points.map((p,i)=>{
    const share=percent(p.value,headline),start=offset;offset+=share;
    return `<circle class="mix-sector tone-${toneClasses[i%toneClasses.length]}" data-course-sector="${i}" cx="72" cy="72" r="56" pathLength="100" stroke-dasharray="${share} ${100-share}" stroke-dashoffset="${-start}" transform="rotate(-90 72 72)"/>`;
  }).join('');
  return `<section class="dash-panel course-mix"><header><div class="panel-kicker">Academics</div><h2>Registrations by course</h2></header>${points.length?`<div class="mix-layout"><div class="mix-wheel"><svg viewBox="0 0 144 144" aria-hidden="true">${arcs}</svg><div><strong>${headline}</strong><small>registrations</small></div></div><div class="mix-legend" role="group" aria-label="Explore course registrations">${points.map((p,i)=>`<button class="tone-${toneClasses[i%toneClasses.length]}" data-course-pick="${i}" aria-pressed="${i===0}"><i></i><span>${esc(p.label??'Unassigned course')}</span><b>${rateLabel(percent(p.value,headline))}</b></button>`).join('')}</div></div><div class="mix-details" aria-live="polite">${points.map((p,i)=>`<div data-course-detail="${i}" ${i?'hidden':''}><strong>${esc(p.label??'Unassigned course')} · ${p.value} registrations</strong><details><summary>View registrations</summary><ul>${p.ids.map(id=>`<li>${recordLink(lookup.get(id))}</li>`).join('')}</ul></details></div>`).join('')}</div>`:'<p>No course registrations in this snapshot.</p>'}</section>`;
}

export function feeContributions(rows,paid){
  return `<section class="dash-panel ranked-fees"><header><div class="panel-kicker">Finance</div><h2>Where receipts came from</h2></header><p class="panel-note">Share of ${cash(paid)} in posted receipts, grouped by bill.</p><ol>${rows.map(({bill,amount,records},i)=>`<li class="tone-${toneClasses[i%toneClasses.length]}"><div>${bill?recordLink(bill):'Unallocated receipts'}<b>${cash(amount)}</b></div>${bar(amount,paid)}<small>${rateLabel(percent(amount,paid))} of receipts · ${records.length} ${records.length===1?'payment':'payments'}</small></li>`).join('')||'<li>No posted receipts in this snapshot.</li>'}</ol></section>`;
}

export function targetText(actual,target){
  const gap=Math.round((actual-target)*10)/10;
  return gap===0?'Attendance meets this target.':`${Math.abs(gap)} percentage ${Math.abs(gap)===1?'point':'points'} ${gap>0?'above':'below'} target`;
}
export function attendanceTarget(present,total){
  const actual=percent(present,total),target=90;
  return `<section class="dash-panel planning-target tone-claret"><header><div class="panel-kicker">Planning</div><h2>Attendance vs target</h2></header>${actual===null?'<p>No marked students in this snapshot.</p>':`<div class="actual-rate"><strong>${rateLabel(actual)}</strong><span>${present} of ${total} on the morning roll</span></div><svg class="target-meter" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect class="bar-track" x="0" y="3" width="100" height="4" rx="1"/><rect class="bar-value" x="0" y="3" width="${Math.min(actual,100)}" height="4" rx="1"/><line data-target-mark x1="${target}" x2="${target}" y1="0" y2="10"/></svg><div class="target-scale"><span>0%</span><span>100%</span></div><label for="planning-target">Demo planning target <output for="planning-target">${target}%</output></label><input id="planning-target" type="range" min="0" max="100" value="${target}" data-planning-target data-actual="${actual}" aria-valuetext="${target} percent"><p data-target-gap aria-live="polite">${targetText(actual,target)}</p>`}${source('09','Open attendance register')}</section>`;
}
