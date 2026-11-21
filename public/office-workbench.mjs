import {esc,icon} from './ui.mjs';
import {moduleChart} from './module-charts.mjs';
import {workflows,requestRecords} from './module-workflows.mjs';

const fields={
  '01':['role','Assigned role'],'02':['capacity','Room capacity'],'03':['publishedOn','Published on'],'04':['intake','Intake'],
  '05':['email','Email'],'06':['credits','Course credits'],'07':['term','Teaching term'],'08':['startTime','Class time'],
  '09':['presentStudentIds','Students present'],'10':['dueOn','Due on'],'11':['score','Assessment score'],
  '12':['amountInPaise','Bill amount'],'13':['amountInPaise','Receipt amount'],'14':['designation','Designation'],
  '15':['dueOn','Return date'],'16':['room','Room'],'17':['route','Bus route'],'18':['assetTag','Asset tag'],
  '19':['employer','Employer'],'20':['openedOn','Opened on'],'21':['audience','Audience'],'22':['checksPassed','Evidence checks'],'23':['graduationYear','Graduation year']
};
const rupees=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2});
const dateFmt=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const day=iso=>dateFmt.format(new Date(iso.slice(0,10)+'T12:00:00Z'));
export const panes=['insights','records','work','connections'];
export function displayField(id,r){
  const [key]=fields[id],value=r[key];
  if(value==null)return '—';
  if(key==='amountInPaise')return rupees.format(value/100);
  if(key==='score')return value+' / '+r.maximumScore;
  if(key==='checksPassed')return value+' / '+r.checksTotal;
  if(Array.isArray(value))return String(value.length);
  return String(value);
}
const go=(id,pane='insights')=>'#module-'+id+(pane==='insights'?'':'/'+pane);
const recordLink=(r,cls='')=>`<a class="${cls}" href="#sample-${esc(r.id)}">${esc(r.title)}</a>`;
const empty=txt=>`<p class="empty-state">${esc(txt)}</p>`;
const options=values=>values.map(s=>`<option>${esc(s)}</option>`).join('');
export function visibleRecords(id,records,{query='',status='',sort='source'}={}){
  const q=query.trim().toLowerCase();
  const filtered=records.filter(r=>(!status||r.status===status)&&(!q||[r.title,r.id,r.status,displayField(id,r)].some(s=>s.toLowerCase().includes(q))));
  if(sort==='name')filtered.sort((a,b)=>a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
  if(sort==='status')filtered.sort((a,b)=>a.status.localeCompare(b.status)||a.title.localeCompare(b.title));
  return filtered;
}
export function recordRows(id,rows){
  return rows.map(r=>`<tr><td>${recordLink(r)}<small>${esc(r.id)}</small></td><td>${esc(displayField(id,r))}</td><td><span class="register-state">${esc(r.status)}</span></td></tr>`).join('');
}
function register(id,records,full){
  const list=full?records:records.slice(0,4);
  return `<section class="desk-card register"><header><h2>${full?'Record register':'Record preview'}</h2>${full?'<button class="desk-mini" data-csv>Export CSV ↓</button>':`<a href="${go(id,'records')}">All ${records.length} records →</a>`}</header>
    ${full?`<div class="register-filters"><label>Search<input type="search" data-record-query placeholder="Name, ID or ${esc(fields[id][1].toLowerCase())}"></label><label>Status<select data-record-status><option value="">All statuses</option>${options([...new Set(records.map(r=>r.status))])}</select></label><label>Sort by<select data-record-sort><option value="source">Source order</option><option value="name">Name A–Z</option><option value="status">Status</option></select></label></div>`:''}
    <div class="register-scroll"><table><thead><tr><th>${esc(workflows[id].recordLabel)}</th><th>${fields[id][1]}</th><th>Status</th></tr></thead><tbody class="record-list">${recordRows(id,list)}</tbody></table></div><p data-register-count aria-live="polite">${list.length} of ${records.length} records</p></section>`;
}
export function csvReport(id,rows){
  const escapeCell=value=>{
    let txt=String(value);
    if(/^[\s]*[=+@-]/.test(txt)||/^[\t\r\n]/.test(txt))txt="'"+txt;
    return '"'+txt.replaceAll('"','""')+'"';
  };
  return '\uFEFF'+[['ID',workflows[id].recordLabel,fields[id][1],'Status'],...rows.map(r=>[r.id,r.title,displayField(id,r),r.status])].map(row=>row.map(escapeCell).join(',')).join('\r\n');
}
function queueSummary(id,items,snapshot){
  const config=workflows[id],counts=config.stages.map((_,i)=>items.filter(item=>item.stage===i).length);
  const open=items.filter(i=>i.stage<2).sort((a,b)=>a.due.localeCompare(b.due));
  let offset=0;
  const slices=counts.map((n,i)=>{
    const fraction=100*n/(items.length||1),start=offset;offset+=fraction;
    return n?`<circle class="queue-arc arc-${i}" cx="58" cy="58" r="41" pathLength="100" stroke-dasharray="${Math.max(0,fraction-1)} ${101-fraction}" stroke-dashoffset="${-start}" transform="rotate(-90 58 58)"/>`:'';
  }).join('');
  return `<aside class="desk-card queue-summary"><header><h2>Work queue</h2>${icon('inbox')}</header><div class="queue-wheel"><svg viewBox="0 0 116 116" role="img" aria-label="${open.length} open out of ${items.length} work items"><circle class="queue-track" cx="58" cy="58" r="41"/>${slices}<text x="58" y="58" text-anchor="middle">${open.length}</text><text class="wheel-label" x="58" y="73" text-anchor="middle">OPEN</text></svg></div>
    <ul>${config.stages.map((s,i)=>`<li><i class="stage-dot stage-${i}"></i>${esc(s)}<b>${counts[i]}</b></li>`).join('')}</ul>
    ${open.length?`<div class="queue-next"><small>Earliest due</small><strong>${esc(open[0].category)}</strong><span>${day(open[0].due)}${open[0].due<snapshot.snapshotDate?' · overdue on snapshot date':''}</span></div>`:''}<a href="${go(id,'work')}">Open work queue →</a></aside>`;
}
function board(id,records,items){
  const cfg=workflows[id],index=new Map(records.map(r=>[r.id,r]));
  return `<section class="desk-card"><header><h2>${esc(cfg.noun)} queue</h2><span>${items.length} items</span></header><div class="queue-board">${cfg.stages.map((stage,n)=>{
    const cards=items.filter(i=>i.stage===n).sort((a,b)=>a.due.localeCompare(b.due));
    return `<section class="board-lane"><h3><i class="stage-dot stage-${n}"></i>${esc(stage)} <small>${cards.length}</small></h3>${cards.map(i=>`<article><b>${esc(i.category)}</b><div>${index.has(i.recordId)?recordLink(index.get(i.recordId)):esc(i.recordId)}</div><p>${id==='12'?rupees.format(Number(i.detail)):esc(i.detail)}</p><small>Due ${day(i.due)}</small><details><summary>Activity history</summary><ol>${i.history.map(h=>`<li>${esc(cfg.stages[h.stage])} · ${esc(h.by)} · ${day(h.at)}</li>`).join('')}</ol></details>${n<2?`<button data-advance="${esc(i.id)}" data-revision="${i.revision}">Move to ${esc(cfg.stages[n+1])} →</button>`:''}</article>`).join('')||empty('No items at this stage.')}</section>`;
  }).join('')}</div></section>`;
}
function dependencies(id,modules,records,snapshot){
  const all=new Map(Object.entries(snapshot.modules).flatMap(([module,g])=>g.records.map(r=>[r.id,{module,r}])));
  const m=modules.find(m=>m.id===id),from=modules.filter(x=>m.requires.includes(x.id)),to=modules.filter(x=>x.requires.includes(id));
  const node=(name,links)=>`<div><h3>${name}</h3>${links.map(x=>`<a href="${go(x.id,'connections')}">${esc(x.title)} ↗</a>`).join('')||'<p>None</p>'}</div>`;
  const links=records.flatMap(r=>r.links.map(ref=>({source:r,target:all.get(ref)}))).filter(edge=>edge.target);
  const incoming=[...all.values()].flatMap(e=>e.r.links.filter(ref=>all.get(ref)?.module===id&&e.module!==id).map(()=>e.module));
  const outgoing=links.map(edge=>edge.target.module).filter(module=>module!==id);
  const volumes=(title,refs)=>{
    const counts=[...Map.groupBy(refs,v=>v)].map(([key,items])=>[key,items.length]).sort((a,b)=>b[1]-a[1]);
    return `<div><h3>${title}</h3>${counts.map(([key,n])=>`<a href="${go(key,'connections')}"><span>${esc(modules.find(m=>m.id===key).title)}</span><b>${n}</b><progress aria-label="${n} record links" max="${counts[0][1]}" value="${n}"></progress></a>`).join('')||empty('No linked records in this direction.')}</div>`;
  };
  return `<section class="desk-card"><header><h2>Record links by module</h2></header><div class="link-volumes">${volumes('Incoming record links',incoming)}${volumes('Outgoing record links',outgoing)}</div></section><section class="desk-card"><header><h2>Module dependencies</h2></header><div class="dependency-path">${node('Uses data from',from)}<b>→</b><strong>${esc(m.title)}</strong><b>→</b>${node('Supplies data to',to)}</div></section>
    <section class="desk-card"><header><h2>Linked record examples</h2></header><div class="link-examples">${links.slice(0,12).map(e=>`<div>${recordLink(e.source)}<span>→</span>${recordLink(e.target.r)}</div>`).join('')||empty('No outgoing links.')}</div></section>`;
}
export function requestDialog(id,records,snapshot){
  const cfg=workflows[id];
  return `<dialog class="request-dialog" aria-labelledby="request-title"><form data-op="create-work"><header><small>${esc(cfg.owner)}</small><h2 id="request-title">New ${esc(cfg.noun.toLowerCase())}</h2><button type="button" data-close-work aria-label="Close form">×</button></header>
    <label>${esc(cfg.recordLabel)}<select class="control" name="recordId" required><option value="">Select a record</option>${records.map(r=>`<option value="${esc(r.id)}">${esc(r.title)} · ${esc(r.id)}</option>`).join('')}</select></label>
    <label>${esc(cfg.field)}<select class="control" name="category" required><option value="">Choose type</option>${options(cfg.choices)}</select></label>
    <label>${esc(cfg.detail)}${id==='12'?'<input class="control" type="number" step="0.01" min="0.01" name="detail" required>':'<textarea class="control" name="detail" rows="2" maxlength="240" required></textarea>'}</label>
    <label>Due date<input class="control" type="date" name="due" required value="${esc(snapshot.snapshotDate)}"></label>
    <p class="dialog-note">The college database keeps this request and its review history.</p><p class="dialog-error" aria-live="polite"></p><button class="desk-primary" type="submit">Create work item</button>
  </form></dialog>`;
}
export function workbench({id,modules,snapshot,pane,items,group,local}){
  const cfg=workflows[id],m=modules.find(m=>m.id===id),g=snapshot.modules[id];
  const groupClass=['grid','book','briefcase','cap','bell'].indexOf(group.icon);
  const launch=local?`<a href="#${local[0]}">${esc(local[1])} ↗</a>`:id==='03'?'<a href="/">College website ↗</a>':'';
  const toolbar=panes.map((v,i)=>`<a href="${go(id,v)}" ${pane===v?'aria-current="page"':''}>${icon(['grid','layers','inbox','shapes'][i])}${['Insights','Records','Work queue','Connections'][i]}</a>`).join('');
  const panels={insights:()=>`<div class="insight-layout">${moduleChart(id,snapshot)}${queueSummary(id,items,snapshot)}</div>${register(id,g.records,false)}`,
    records:()=>register(id,g.records,true),work:()=>board(id,g.records,items),connections:()=>dependencies(id,modules,g.records,snapshot)};
  return `<div class="module-desk family-${groupClass}" data-module-desk="${id}"><a class="back-crumb" href="#modules">← All modules</a>
    <div class="desk-mast"><div class="desk-context">${icon(group.icon)}${esc(group.name)} <span>/</span> Module ${id}</div><div class="desk-title"><div><h1>${esc(m.title)}</h1><p>${esc(g.purpose)}</p></div><button class="desk-primary" data-new-work ${requestRecords(id,snapshot).length?'':'disabled title="No eligible source records"'}>＋ New ${esc(cfg.noun.toLowerCase())}</button></div>
    <div class="desk-meta"><span>${icon('briefcase')}${esc(cfg.owner)}</span><span>${icon('layers')}${g.records.length} source records</span><a href="/register.html#${id}">Manage database register ↗</a>${launch}</div></div>
    <nav class="desk-tabs" aria-label="Module views">${toolbar}</nav>${(panels[pane]||panels.insights)()}${requestDialog(id,requestRecords(id,snapshot),snapshot)}</div>`;
}
