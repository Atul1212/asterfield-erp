import {documents} from './document-types.mjs';
import {api,esc} from './ui.mjs';
import {registers,labelOf,paymentMethods} from './register-definitions.mjs';
import {workflows,requestRecords} from './module-workflows.mjs';

const query=new URLSearchParams(location.search);
const hosted=query.has('campus');
const endpoint=hosted?'/api/office/register':'/api/access/office';
const call=(suffix='',options={})=>api(endpoint+suffix+(hosted?'?'+query:''),options);
const modules=document.querySelector('#modules'),desk=document.querySelector('#desk'),message=document.querySelector('#status');
let state, index, selected, focus,placementSections=[];
const writable=()=>!state.permissions||state.permissions.write.includes(selected);
const recordWritable=()=>writable()&&!(state.normalizedRegister&&['04','05','12','13'].includes(selected))
  &&!(state.normalizedAcademics&&['06','07','08','09'].includes(selected));
const opt=(value,label,current)=>'<option value="'+esc(value)+'" '+(current===value?'selected':'')+'>'+esc(label)+'</option>';
const choices=(list,current)=>list.map(v=>opt(v,v,current)).join('');
const recordLink=r=>'<a href="#'+index.get(r.id).module+'/'+encodeURIComponent(r.id)+'">'+esc(r.title)+'</a>';
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(n/100);
const format=(key,v)=>key.endsWith('InPaise')?money(v):Array.isArray(v)?v.map(id=>index.has(id)?index.get(id).r.title:id).join(', '):String(v??'');
function fieldInput(field,row){
  const {name,type,optional}=field, value=row[name]??'', required=optional?'':'required';
  let control;
  if(type==='student'){
    control='<select required name="'+name+'">'+(state.snapshot.modules['05']?.records??[]).map(r=>opt(r.id,r.title,value)).join('')+'</select>';
  }else if(type==='mark'||type==='channel'){
    control='<select name="'+name+'">'+choices(type==='mark'?['Present','Absent']:['Portal','Email','SMS'],value)+'</select>';
  }else if(type==='students'){
    control='<select multiple name="'+name+'">'+(state.snapshot.modules['05']?.records??[]).map(r=>'<option value="'+esc(r.id)+'" '+(value.includes(r.id)?'selected':'')+'>'+esc(r.title)+'</option>').join('')+'</select>';
  }else if(type==='method'){
    control='<select name="method">'+choices(paymentMethods,value)+'</select>';
  }else{
    const inputType=({positive:'number',count:'number',money:'number',nonnegativeMoney:'number',year:'number',mobile:'tel',month:'month',date:'date',time:'time',email:'email'})[type]??'text';
    const attr=type==='nonnegativeMoney'?'min="0" step="0.01"':type==='money'?'min="0.01" step="0.01"':type==='mobile'?'pattern="\\+91[0-9]{10}" placeholder="+919876543210"':type==='positive'?'min="1"':type==='count'?'min="0"':'';
    control='<input name="'+name+'" type="'+inputType+'" '+required+' '+attr+' value="'+esc(['money','nonnegativeMoney'].includes(type)&&value!==''?value/100:value)+'">';
  }
  return '<label>'+esc(labelOf(name))+control+'</label>';
}
function recordForm(row={}){
  const def=registers[selected], statuses=(row.id?[row.status,...def.transitions[row.status]??[]]:[def.initial])
    .filter(status=>!state.local||selected!=='04'||status!=='Enrolled'||row.status==='Enrolled'||placementSections.length);
  const refs=def.links.map(spec=>{
    const source=spec.module==='any'?[...index.values()].map(e=>e.r):state.snapshot.modules[spec.module]?.records??[];
    const current=source.find(r=>row.links?.includes(r.id))?.id;
    const title=state.modules.find(m=>m.id===spec.module)?.title??'Evidence source';
    return '<label>'+esc(title)+(spec.optional?' (optional)':'')+'<select name="link" '+(spec.optional?'':'required')+'><option value="">Choose record</option>'+source.filter(r=>r.id!==row.id).map(r=>opt(r.id,r.title+' · '+r.id,current)).join('')+'</select></label>';
  });
  const placement=state.local&&selected==='04'&&statuses.includes('Enrolled')&&row.status!=='Enrolled'?
    '<fieldset data-placement hidden disabled><legend>Final class placement</legend><label>Class and section<select name="schoolSection" required><option value="">Select a section</option>'+
    placementSections.map(s=>opt(String(s.id),s.grade+' · '+s.section+' · '+s.year+' · '+s.campus)).join('')+
    '</select></label><label>Roll number<input name="rollNumber" type="number" min="1" max="9999" required></label></fieldset>':'';
  return '<form data-record data-id="'+esc(row.id??'')+'" data-revision="'+(row.revision??1)+'"><label>Title or name<input required name="title" maxlength="160" value="'+esc(row.title??'')+'"></label><label>Status<select name="status">'+choices(statuses,row.status)+'</select></label>'+def.fields.map(f=>fieldInput(f,row)).join('')+refs.join('')+placement+'<button>Save record</button></form>';
}
function profile(row){
  const localLedger=state.local&&['05','12','13'].includes(selected);
  const links=[...new Set([...row.links,...[...index.values()].filter(e=>e.r.links.includes(row.id)).map(e=>e.r.id)])];
  let html='<dl>'+registers[selected].fields.map(f=>'<dt>'+esc(labelOf(f.name))+'</dt><dd>'+esc(row[f.name]!=null?format(f.name,row[f.name]):'Not recorded')+'</dd>').join('')+'</dl>';
  if((selected==='05'||selected==='12')&&state.snapshot.modules['12']&&state.snapshot.modules['13']){
    const bills=selected==='05'?(state.snapshot.modules['12']?.records??[]).filter(b=>b.links.includes(row.id)):[row];
    const receipts=(state.snapshot.modules['13']?.records??[]).filter(r=>r.status==='Posted'&&bills.some(b=>r.links.includes(b.id)));
    const charged=bills.reduce((n,b)=>n+b.amountInPaise,0),paid=receipts.reduce((n,r)=>n+r.amountInPaise,0);
    html+='<h3>Fee statement</h3><p>Assigned '+money(charged)+' · Paid '+money(paid)+' · Remaining '+money(charged-paid)+'</p>'+bills.map(b=>'<article>'+recordLink(b)+' · '+esc(b.chargeHead??'Term fee')+' · '+money(b.amountInPaise)+' · due '+esc(b.dueOn)+receipts.filter(r=>r.links.includes(b.id)).map(r=>'<p>'+recordLink(r)+' · '+money(r.amountInPaise)+' · '+esc(r.date)+' · '+esc(r.method??'Mode not recorded')+' · '+esc(r.reference??r.id)+'</p>').join('')+'</article>').join('');
  }
  html+='<p>Linked records · '+(links.filter(id=>index.has(id)).map(id=>recordLink(index.get(id).r)).join(' · ')||'None')+'</p>';
  if(state.local&&selected==='14')html+='<p><a href="/portal#faculty-hr/'+encodeURIComponent(row.id)+'">Open faculty management</a></p>';
  if(localLedger){
    const student=selected==='05'?row.id:selected==='12'?row.links[0]:index.get(row.links[0])?.r.links[0];
    html+='<a href="/portal#student-'+esc(student)+'">Open student and fee editor</a>';
  }else if((recordWritable()||writable()&&(state.normalizedRegister&&selected==='05'||state.normalizedAcademics&&['06','07','08','09'].includes(selected)))&&!['12','13'].includes(selected))html+='<details><summary>Edit record</summary>'+recordForm(row)+'</details>';
  return html+'<p><button data-history="'+esc(row.id)+'">View change history</button></p><output></output>';
}
function queue(){
  const cfg=workflows[selected],items=state.queues[selected];
  return '<details><summary>'+cfg.noun+' queue · '+items.length+'</summary><form data-work><label>Source record<select name="recordId" required>'+(selected==='12'&&!state.snapshot.modules['13']?[]:requestRecords(selected,state.snapshot)).map(r=>opt(r.id,r.title+' · '+r.id)).join('')+'</select></label><label>'+esc(cfg.field)+'<select name="category">'+choices(cfg.choices)+'</select></label><label>'+esc(cfg.detail)+'<input name="detail" required maxlength="240"></label><label>Due date<input type="date" name="due" required></label><button>Create request</button></form>'+items.map(item=>'<article><b>'+esc(item.category)+'</b> · '+esc(cfg.stages[item.stage])+' · '+esc(item.detail)+' · '+esc(item.due)+'<p>'+esc(item.history.map(h=>h.by+' · '+cfg.stages[h.stage]).join(' → '))+'</p>'+(writable()&&item.stage<2?'<button data-advance="'+esc(item.id)+'" data-revision="'+item.revision+'">Move to '+esc(cfg.stages[item.stage+1])+'</button>':'')+'</article>').join('')+'</details>';
}
function paperwork(){
  const def=documents[selected],rows=state.documents[selected];
  const form='<form data-document><label>Source record<select required name="recordId">'+state.snapshot.modules[selected].records.map(r=>opt(r.id,r.title+' · '+r.id)).join('')+'</select></label>'+def.fields.map(f=>fieldInput(f,{})).join('')+'<button>Create '+esc(def.label.toLowerCase())+'</button></form>';
  const recover=d=>{
    const source=index.get(d.recordId)?.r;
    if(!source||(source.revision??1)===d.sourceRevision)return '';
    return '<details><summary>Reopen from changed source</summary><p>Review '+recordLink(source)+' before reopening.</p>'+
      '<form data-reopen="'+esc(d.id)+'" data-revision="'+d.revision+'">'+def.fields.map(f=>fieldInput(f,d)).join('')+
      '<label>Reason<input required name="reason" maxlength="160"></label><button>Cancel and reopen</button></form></details>';
  };
  return '<details><summary>'+esc(def.label)+' · '+rows.length+'</summary>'+(writable()?form:'')+rows.map(d=>'<article><b>'+esc(index.get(d.recordId)?.r.title??d.recordId)+'</b> · '+esc(d.status)+'<dl>'+def.fields.map(f=>'<dt>'+esc(labelOf(f.name))+'</dt><dd>'+esc(format(f.name,d[f.name]))+'</dd>').join('')+'</dl>'+(d.netInPaise!==undefined?'<p>Net pay '+money(d.netInPaise)+'</p>':'')+(d.totalInPaise!==undefined?'<p>Order total '+money(d.totalInPaise)+'</p>':'')+(d.journal?'<p>'+esc(d.journal.map(l=>l.account+' · '+money(l.debit??l.credit)).join(' | '))+'</p>':'')+(d.evidence?'<p>'+esc(d.evidence.map(r=>r.id+' · '+r.title+' · '+r.status).join(' | '))+'</p>':'')+'<p>'+esc(d.history.map(h=>h.status+' · '+h.by+(h.reason?' · '+h.reason:'')).join(' → '))+'</p>'+
  (d.reopenedFrom?'<p>Reopened from '+esc(d.reopenedFrom)+'</p>':'')+(d.reopenedAs?'<p>Reopened as '+esc(d.reopenedAs)+'</p>':'')+
  (writable()&&!d.cancelled&&def.stages[d.stage+1]?'<button data-doc="'+esc(d.id)+'" data-revision="'+d.revision+'">'+esc(def.stages[d.stage+1])+'</button> <form data-cancel="'+esc(d.id)+'" data-revision="'+d.revision+'"><label>Cancellation reason<input required name="reason" maxlength="160"></label><button>Cancel document</button></form>'+recover(d):'')+'</article>').join('')+'</details>';
}
function financeBook(){
  if(selected!=='13'||!state.journal?.length)return '';
  const total=state.journal.reduce((sum,row)=>sum+row.lines.reduce((n,l)=>n+l.debit,0),0);
  return '<details><summary>Accounting journal · '+state.journal.length+' entries</summary><p>Total debits and credits · '+money(total)+' each</p>'+state.journal.map(r=>'<article><b>'+esc(r.description)+'</b> · '+esc(r.source)+'<dl>'+r.lines.map(l=>'<dt>'+esc(l.account)+'</dt><dd>'+esc(l.debit?'Debit '+money(l.debit):'Credit '+money(l.credit))+'</dd>').join('')+'</dl></article>').join('')+'</details>';
}
function render(){
  [selected,focus]=location.hash.slice(1).split('/');
  if(!state.modules.some(m=>m.id===selected))selected=state.modules[0].id;
  modules.value=selected;
  const rows=state.snapshot.modules[selected].records;
  const localLedger=state.local&&['05','12','13'].includes(selected);
  const add=!recordWritable()?'':localLedger?'<a href="/portal#students">Open student and fee editor</a>':'<details><summary>Add '+esc(registers[selected].label.toLowerCase())+'</summary>'+recordForm()+'</details>';
  desk.innerHTML='<h2>'+esc(state.modules.find(m=>m.id===selected).title)+'</h2>'+add+financeBook()+paperwork()+queue()+'<h3>Register · '+rows.length+'</h3>'+rows.map(r=>'<details data-row="'+esc(r.id)+'" '+(focus===r.id?'open':'')+'><summary>'+esc(r.title)+' · '+esc(r.status)+'</summary>'+(focus===r.id?profile(r):'')+'</details>').join('');
  if(!writable())desk.querySelectorAll('form').forEach(form=>form.remove());
}
async function load(){
  state=await call();
  placementSections=[];
  if(state.local&&state.permissions?.write.includes('04')&&state.permissions.write.includes('05')){
    try{placementSections=(await api('/api/access/placement-options')).sections}catch(error){
      if(error.status!==403)throw error;
    }
  }
  index=new Map(Object.entries(state.snapshot.modules).flatMap(([module,g])=>g.records.map(r=>[r.id,{module,r}])));
  modules.innerHTML=state.modules.map(m=>opt(m.id,m.id+' · '+m.title)).join('');
  render();
}
modules.onchange=()=>location.hash=modules.value;
window.addEventListener('hashchange',()=>{if(state)render()});
desk.addEventListener('toggle',event=>{
  const el=event.target;
  if(el.open&&el.dataset.row&&el.children.length===1)el.insertAdjacentHTML('beforeend',profile(index.get(el.dataset.row).r));
},true);
let busy=false;
async function save(body,node){
  if(busy)return;
  busy=true;
  const signature=JSON.stringify(body);
  if(node.dataset.signature!==signature){node.dataset.key=crypto.randomUUID();node.dataset.signature=signature}
  try{
    await call('/'+selected,{method:'POST',body:{...body,requestId:node.dataset.key}});
    await load();message.textContent='Saved to the college database.';
  }catch(e){message.textContent=e.message}finally{busy=false}
}
desk.addEventListener('submit',event=>{
  event.preventDefault();
  const form=event.target,fd=new FormData(form);
  if(form.dataset.cancel)return save({action:'document',cancel:true,reason:fd.get('reason'),id:form.dataset.cancel,revision:Number(form.dataset.revision)},form);
  if(form.hasAttribute('data-work'))return save({...Object.fromEntries(fd),action:'createWork'},form);
  if(form.hasAttribute('data-document')||form.dataset.reopen){
    const body=form.dataset.reopen?{action:'document',id:form.dataset.reopen,revision:Number(form.dataset.revision),reopen:true,reason:fd.get('reason')}:
      {action:'document',recordId:fd.get('recordId')};
    for(const {name,type} of documents[selected].fields){
      const v=fd.get(name);
      body[name]=['money','nonnegativeMoney'].includes(type)?Math.round(Number(v)*100):['count','positive'].includes(type)?Number(v):v;
    }
    return save(body,form);
  }
  const body={action:'save',title:fd.get('title'),status:fd.get('status'),links:fd.getAll('link').filter(Boolean)};
  if(fd.has('schoolSection'))Object.assign(body,{schoolSection:Number(fd.get('schoolSection')),rollNumber:Number(fd.get('rollNumber'))});
  if(form.dataset.id)Object.assign(body,{id:form.dataset.id,revision:Number(form.dataset.revision)});
  for(const {name,type} of registers[selected].fields){
    const v=fd.get(name);
    body[name]=type==='students'?fd.getAll(name):type==='money'?Math.round(Number(v)*100):['year','positive','count'].includes(type)&&v!==''?Number(v):v;
  }
  return save(body,form);
});
desk.addEventListener('change',event=>{
  if(event.target.name!=='status')return;
  const fields=event.target.form?.querySelector('[data-placement]');
  if(fields)fields.hidden=fields.disabled=event.target.value!=='Enrolled';
});
desk.addEventListener('click',async e=>{
  const b=e.target.closest('button');
  if(b?.dataset.doc)return save({action:'document',id:b.dataset.doc,revision:Number(b.dataset.revision)},b);
  if(b?.dataset.advance)return save({action:'advanceWork',id:b.dataset.advance,revision:Number(b.dataset.revision)},b);
  if(b?.dataset.history)try{
    const rows=await call('/'+selected+'/history/'+encodeURIComponent(b.dataset.history));
    b.parentElement.nextElementSibling.textContent=rows.map(r=>r.at+' · '+r.actor+' · '+r.payload.status+' · revision '+r.payload.revision).join(' | ')||'No changes recorded since setup.';
  }catch(err){message.textContent=err.message}
});
try{await load();message.textContent=''}catch(e){message.textContent='Unable to open this workspace. '+e.message+' Return to Campus portal to sign in.'}
