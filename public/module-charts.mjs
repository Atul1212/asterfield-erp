import {esc} from './ui.mjs';

const cash=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n/100);
const shortDay=iso=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(iso+'T12:00:00Z'));
const total=(rows,key)=>rows.reduce((sum,r)=>sum+r[key],0);
const countLabel=(n,noun)=>n+' '+noun;
const point=(row,value,label=row.title,extra={})=>({label,value,ids:[row.id],...extra});

function grouped(rows,by){
  const points=new Map();
  for(const row of rows){
    const label=by(row);
    if(!points.has(label))points.set(label,{label,value:0,ids:[]});
    const p=points.get(label);p.ids.push(row.id);p.value++;
  }
  return [...points.values()];
}
function checks(rows,numerator,denominator){
  return rows.map(r=>point(r,r[numerator],r.title,{max:r[denominator],display:r[numerator]+' / '+r[denominator]}));
}
function stages(rows,order){
  return grouped(rows,r=>r.status).sort((a,b)=>order.indexOf(a.label)-order.indexOf(b.label));
}
function model(kind,title,caption,headline,unit,points){
  return {kind,title,caption,headline,unit,points};
}

export function buildModuleChart(id,snapshot){
  const data=n=>snapshot.modules[n].records;
  const rows=data(id);
  if(!rows.length)return model('empty','Module activity','Figures appear when source records are available.',0,'source records',[]);
  switch(id){
    case '01':return model('ring','Who has campus access?','Sample accounts grouped by their assigned role.',rows.length,'sample accounts',grouped(rows,r=>r.role));
    case '02':{
      const index=new Map(rows.map(r=>[r.id,r]));
      const branches=grouped(rows.filter(r=>r.links.some(key=>index.has(key))),r=>index.get(r.links.find(key=>index.has(key))).title);
      return model('branches','How is the campus organised?','Choose a campus or department to see its directly attached places.',rows.length,'campus records',branches);
    }
    case '03':return model('steps','What is ready to publish?','Each page appears at its current editorial stage.',rows.filter(r=>r.status==='Published').length,'published pages',stages(rows,['Draft','In review','Published']));
    case '04':return model('steps','Where are applications now?','Count of applicants at each current stage, across the sample intakes.',rows.length,'applications',stages(rows,['New','Under review','Offer sent','Enrolled','Offer declined','Withdrawn']));
    case '05':return model('ring','Who is studying here?','Student profiles grouped by current enrolment status.',rows.filter(r=>r.status==='Enrolled').length,'enrolled students',grouped(rows,r=>r.status));
    case '06':return model('bars','How much is each course worth?','Academic credits assigned to each course.',total(rows,'credits'),'course credits',rows.map(r=>point(r,r.credits)));
    case '07':{
      const courses=new Map(data('06').map(r=>[r.id,r.title]));
      return model('bars','Which courses are students taking?','A student can register for more than one course.',rows.length,'registrations',grouped(rows,r=>courses.get(r.links.find(id=>courses.has(id)))).sort((a,b)=>b.value-a.value));
    }
    case '08':{
      const sessions=rows.filter(r=>r.date===snapshot.snapshotDate).toSorted((a,b)=>a.startTime.localeCompare(b.startTime));
      const rooms=new Map(data('02').map(r=>[r.id,r.title]));
      return model('schedule','When do classes meet?','The teaching day in campus time, from the first class to the last.',sessions.length,'classes scheduled',sessions.map(r=>point(r,1,r.title,{display:r.startTime,detail:rooms.get(r.links.find(id=>rooms.has(id)))})));
    }
    case '09':{
      const days=rows.toSorted((a,b)=>a.date.localeCompare(b.date));
      return model('skyline','How many attended each day?','Morning roll calls across two teaching weeks. Select a day for its register.',days.at(-1).presentStudentIds.length,'present on '+shortDay(days.at(-1).date),days.map(r=>point(r,r.presentStudentIds.length,shortDay(r.date))));
    }
    case '10':return model('steps','Where is student work in the review process?','Assignments grouped by their latest hand-in or review stage.',rows.length,'assignment records',stages(rows,['Assigned','Submitted','Returned']));
    case '11':return model('ratios','How did students score?','The filled part shows marks earned out of the maximum for that assessment.',rows.length,'graded assessments',checks(rows,'score','maximumScore'));
    case '12':{
      const receipts=data('13').filter(r=>r.status==='Posted');
      const bills=rows.map(r=>{
        const paid=total(receipts.filter(x=>x.links.includes(r.id)),'amountInPaise');
        return point(r,paid,r.title.split(' · ')[0],{max:r.amountInPaise,display:cash(paid)+' / '+cash(r.amountInPaise)});
      });
      return model('ratios','How much of each fee bill is paid?','Teal shows money received. The remaining track shows the balance.',cash(bills.reduce((n,r)=>n+r.max-r.value,0)),'still to collect',bills);
    }
    case '13':{
      const dates=grouped(rows.filter(r=>r.status==='Posted'),r=>r.date).sort((a,b)=>a.label.localeCompare(b.label));
      let balance=0;
      for(const p of dates){
        balance+=total(rows.filter(r=>p.ids.includes(r.id)),'amountInPaise');
        p.label=shortDay(p.label);p.value=balance;p.display=cash(balance);
      }
      return model('skyline','How did collections build up?','Running total of posted receipts. Select a date to inspect that day’s receipts.',cash(balance),'collected this term',dates);
    }
    case '14':{
      const units=new Map(data('02').map(r=>[r.id,r.title]));
      return model('bars','Where does each staff member work?','Headcount by the campus or department on the payroll record.',rows.length,'staff on payroll',grouped(rows,r=>units.get(r.links.find(id=>units.has(id)))));
    }
    case '15':{
      const dates=grouped(rows.filter(r=>r.status==='On loan'),r=>r.dueOn).sort((a,b)=>a.label.localeCompare(b.label));
      return model('dates','When are library books due?','Select a date to see the books due back that day.',dates.reduce((n,r)=>n+r.value,0),'books on loan',dates.map(p=>({...p,label:shortDay(p.label),detail:countLabel(p.value,p.value===1?'book':'books')})));
    }
    case '16':return model('beds','Which hostel beds are free?','Each tile is one bed. A filled marker means the bed is occupied.',rows.filter(r=>r.status==='Available').length,'available beds',rows.map(r=>point(r,Number(r.status==='Occupied'),r.room+' · '+r.bed,{detail:r.status})));
    case '17':return model('bars','Which bus routes carry students?','Active passenger passes grouped by their bus route.',rows.filter(r=>r.status==='Active').length,'active passes',grouped(rows.filter(r=>r.status==='Active'),r=>'Route '+r.route).sort((a,b)=>b.value-a.value));
    case '18':return model('ring','Is campus equipment ready to use?','Inventory records grouped by their current condition.',rows.filter(r=>r.status==='In service').length,'assets in service',grouped(rows,r=>r.status));
    case '19':return model('steps','How far have internship applications moved?','Each application appears once at its latest hiring stage.',rows.length,'internship applications',stages(rows,['Applied','Shortlisted','Interview','Offered']));
    case '20':return model('steps','Which requests still need help?','Open and in-progress requests are waiting for an office response.',rows.filter(r=>r.status!=='Resolved').length,'unresolved requests',stages(rows,['Open','In progress','Resolved']));
    case '21':return model('ratios','Who has received each notice?','Delivered copies compared with the intended recipients for each notice.',total(rows,'delivered'),'copies delivered',checks(rows,'delivered','recipients'));
    case '22':return model('ratios','Which reports have passed their checks?','Completed evidence checks out of the total required for each report.',rows.filter(r=>r.checksPassed===r.checksTotal).length,'fully checked report'+(rows.filter(r=>r.checksPassed===r.checksTotal).length===1?'':'s'),checks(rows,'checksPassed','checksTotal'));
    case '23':return model('skyline','Which graduating classes are connected?','Alumni profiles grouped by graduation year.',rows.length,'alumni profiles',grouped(rows,r=>String(r.graduationYear)).sort((a,b)=>a.label.localeCompare(b.label)));
    default:throw Error('No module chart for '+id);
  }
}
const palette=i=>'tone-'+i%6;
function pick(p,i,active,body,classes=''){
  return `<button type="button" class="chart-pick ${palette(i)} ${classes}" data-graph-pick="${i}" aria-pressed="${i===active}" aria-label="${esc(p.label+' · '+(p.display??p.detail??p.value))}">${body}</button>`;
}
function graphBody(chart,active){
  const {kind,points}=chart;
  const ceiling=Math.max(1,...points.map(p=>p.value));
  if(kind==='ring'){
    let previous=0;
    const sum=points.reduce((n,p)=>n+p.value,0);
    const slices=points.map((p,i)=>{
      const length=100*p.value/sum,offset=previous;previous+=length;
      return `<a href="#graph" data-graph-pick="${i}" aria-label="${esc(p.label+' · '+p.value)}" class="${palette(i)}"><circle cx="60" cy="60" r="45" pathLength="100" fill="none" stroke="var(--tone)" stroke-width="${i===active?15:11}" stroke-dasharray="${Math.max(length-.8,0)} ${100-Math.max(length-.8,0)}" stroke-dashoffset="${-offset}" transform="rotate(-90 60 60)"/></a>`;
    }).join('');
    return `<div class="ring-layout"><svg viewBox="0 0 120 120" role="group" aria-label="Distribution chart">${slices}<text x="60" y="60" text-anchor="middle">${sum}</text><text class="ring-total" x="60" y="74" text-anchor="middle">TOTAL</text></svg><div class="ring-legend">${points.map((p,i)=>pick(p,i,active,`<i></i><span>${esc(p.label)}</span><b>${p.value}</b>`)).join('')}</div></div>`;
  }
  if(kind==='skyline'){
    return `<div class="skyline">${points.map((p,i)=>pick(p,i,active,`<b>${esc(p.display??p.value)}</b><svg viewBox="0 0 24 80" preserveAspectRatio="none" aria-hidden="true"><rect class="column-track" x="2" y="0" width="20" height="80" rx="3"/><rect fill="var(--tone)" x="2" y="${80-80*p.value/ceiling}" width="20" height="${80*p.value/ceiling}" rx="3"/></svg><small>${esc(p.label)}</small>`)).join('')}</div>`;
  }
  if(kind==='ratios'||kind==='bars'){
    return `<div class="measure-list">${points.map((p,i)=>pick(p,i,active,`<span>${esc(p.label)}</span><b>${esc(p.display??p.value)}</b><progress aria-label="${esc(p.label)}" max="${p.max??ceiling}" value="${p.value}"></progress>`)).join('')}</div>`;
  }
  if(kind==='schedule'||kind==='branches'){
    return `<div class="time-strip">${points.map((p,i)=>pick(p,i,active,`<i></i><b>${esc(p.display??p.value)}</b><span>${esc(p.label)}${p.detail?'<small>'+esc(p.detail)+'</small>':''}</span>`)).join('')}</div>`;
  }
  if(kind==='beds'){
    return `<div class="tile-plot beds">${points.map((p,i)=>pick(p,i,active,`<i>${p.value?'●':'○'}</i><b>${esc(p.label)}</b><small>${esc(p.detail)}</small>`,p.value?'occupied':'vacant')).join('')}</div>`;
  }
  if(kind==='dates'){
    return `<div class="tile-plot dates">${points.map((p,i)=>pick(p,i,active,`<small>${esc(p.label.split(' ')[1])}</small><b>${esc(p.label.split(' ')[0])}</b><span>${esc(p.detail)}</span>`)).join('')}</div>`;
  }
  if(kind==='steps'){
    return `<div class="stage-plot">${points.map((p,i)=>pick(p,i,active,`<span>${esc(p.label)}</span><svg viewBox="0 0 160 14" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="1" width="160" height="12" rx="4" fill="#eceef4"/><rect x="0" y="1" width="${160*p.value/ceiling}" height="12" rx="4" fill="var(--tone)"/></svg><b>${p.value}</b>`)).join('')}</div>`;
  }
  throw Error("Unsupported chart kind: "+kind);
}
export function moduleChart(id,snapshot,selected=0){
  const chart=buildModuleChart(id,snapshot);
  const p=chart.points[selected];
  if(!p)return '<section class="module-chart"><div class="graph-heading"><h2>'+esc(chart.title)+'</h2></div><p class="empty-state">No records to plot.</p></section>';
  const rows=new Map(snapshot.modules[id].records.map(r=>[r.id,r]));
  return `<section class="module-chart" data-chart-module="${id}"><div class="graph-heading"><div><p><i></i> Demo snapshot</p><h2>${esc(chart.title)}</h2></div><div class="graph-total"><strong>${esc(chart.headline)}</strong><span>${esc(chart.unit)}</span></div></div>
    <p class="graph-caption">${esc(chart.caption)}</p>${graphBody(chart,selected)}
    <div class="graph-records" aria-live="polite"><strong>${esc(p.label)}</strong> <span>· ${p.ids.length} ${p.ids.length===1?'record':'records'}</span><div>${p.ids.map(id=>`<a class="relation" href="#sample-${esc(id)}">${esc(rows.get(id).title)} <small>${esc(id)}</small></a>`).join('')}</div></div></section>`;
}
