import {schoolPrograms as samplePrograms,schoolEvents as sampleEvents} from './school-catalog.mjs';
import {events as legacyEvents} from './catalog.mjs';
import {api,decorate,icon,esc} from './ui.mjs';

decorate();
let programs=samplePrograms,events=sampleEvents;
try{
  const content=await api('/api/content');
  if(Array.isArray(content.programs)&&Array.isArray(content.events)){
    const school=content.programs.filter(row=>row.id.startsWith('school-'));
    if(school.length)programs=school;
    const schoolEvents=content.events.filter(row=>!legacyEvents.some(old=>old.title===row.title));
    if(schoolEvents.length)events=schoolEvents;
  }
}catch{ /* The hosted brochure uses its bundled public catalogue. */ }
const grid=document.querySelector('#program-grid');
const detail=document.querySelector('#detail-dialog');
const enquiry=document.querySelector('#enquiry-dialog');
const hostedPublic=document.body.hasAttribute('data-hosted-public');
let hostedAdmissions=false;
if(hostedPublic)try{hostedAdmissions=(await api('/api/school/admissions')).enabled===true}catch{}
if(hostedPublic){
  const share=document.querySelector('#footer-share');
  const homepage=encodeURIComponent(new URL('/',location.origin).href);
  share.querySelector('[data-share="whatsapp"]').href='https://wa.me/?text='+homepage;
  share.querySelector('[data-share="linkedin"]').href='https://www.linkedin.com/sharing/share-offsite/?url='+homepage;
  share.hidden=false;
}
const form=document.querySelector('#enquiry-form');
let enquiryRequestId;
const detailContent=document.querySelector('#detail-content');
const selector=document.querySelector('#programme-select');
selector.innerHTML='<option value="">Choose a class</option>'+programs.map(p=>`<option value="${p.id}">${esc(p.title)}</option>`).join('');

function renderPrograms(filter){
  const found=programs.filter(p=>filter==='All'||p.degree===filter);
  grid.innerHTML=found.map(p=>`<article class="programme">
    <div class="programme-top"><span class="tile-icon ${esc(p.area.toLowerCase())}">${icon(p.icon)}</span><span class="pill">${esc(p.degree)} · ${esc(p.duration)}</span></div>
    <h3>${esc(p.title)}</h3><p>${esc(p.description)}</p>
    <button class="text-button" type="button" data-program="${p.id}">View class <span aria-hidden="true">+</span></button>
  </article>`).join('');
  document.querySelector('#filter-status').textContent=`${found.length} classes shown.`;
}
renderPrograms('All');
document.querySelector('#event-list').innerHTML=events.map((e,index)=>`<article class="event">
  <div class="event-date"><strong>${esc(e.day)}</strong><span>${esc(e.month)}</span></div>
  <div><p class="event-type">${esc(e.category)}</p><h3>${esc(e.title)}</h3><p>${esc(e.location)}</p></div>
  <button class="button outline" type="button" data-event="${index}">Event details</button>
</article>`).join('');

function showEnquiry(programId='',message=''){
  if(hostedPublic&&!hostedAdmissions){
    detailContent.innerHTML='<h2 id="detail-title">Online enquiries are not open yet.</h2><p>You can still browse classes, entry requirements and campus events on this site.</p>';
    if(!detail.open)detail.showModal();
    return;
  }
  if(detail.open)detail.close();
  form.reset();
  enquiryRequestId=crypto.randomUUID();
  document.querySelector('#enquiry-panel').hidden=false;
  document.querySelector('#enquiry-success').hidden=true;
  document.querySelector('#enquiry-error').textContent='';
  enquiry.setAttribute('aria-labelledby','enquiry-title');
  selector.value=programId;
  form.elements.message.value=message;
  enquiry.showModal();
}
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.dataset.close){document.getElementById(button.dataset.close).close();return;}
  if(button.hasAttribute('data-filter')){
    document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    renderPrograms(button.dataset.filter);
  }
  if(button.hasAttribute('data-enquiry'))showEnquiry(button.dataset.enquiry||'',button.dataset.message||'');
  if(button.dataset.program){
    const p=programs.find(record=>record.id===button.dataset.program);
    detailContent.innerHTML=`<p class="eyebrow"><span></span> ${esc(p.area.toUpperCase())}</p><h2 id="detail-title">${esc(p.title)}</h2><p class="muted">${esc(p.degree)} · ${esc(p.duration)}</p><p>${esc(p.details)}</p><h3>Entry requirements</h3><p>${esc(p.entry)}</p><button class="button primary" type="button" data-enquiry="${esc(p.id)}">Enquire about this class</button>`;
    detail.showModal();
  }
  if(button.hasAttribute('data-event')||button.hasAttribute('data-visit')){
    const e=events[Number(button.dataset.event||0)];
    detailContent.innerHTML=`<p class="eyebrow"><span></span> ${esc(e.day)} ${esc(e.month)} · ${esc(e.category.toUpperCase())}</p><h2 id="detail-title">${esc(e.title)}</h2><p class="muted">${esc(e.location)}</p><p>${esc(e.description)}</p><button class="button primary" type="button" data-enquiry data-message="Please share details about ${esc(e.title)}.">Ask about this event</button>`;
    detail.showModal();
  }
});
form.addEventListener('submit',async event=>{
  event.preventDefault();
  const button=form.querySelector('[type=submit]');
  const values=new FormData(form);
  const errorNode=document.querySelector('#enquiry-error');
  errorNode.textContent='';button.disabled=true;button.textContent='Saving…';
  try{
    const payload={...Object.fromEntries(values),consent:values.has('consent'),requestId:enquiryRequestId};
    if(hostedAdmissions)payload.grade=String(payload.programId??'').slice(7).toUpperCase();
    const result=await api(hostedAdmissions?'/api/school/admissions':'/api/enquiries',{method:'POST',body:payload});
    document.querySelector('#enquiry-reference').textContent='Reference '+result.id;
    const success=document.querySelector('#enquiry-success');
    success.querySelector('h2').id='enquiry-success-title';
    document.querySelector('#enquiry-panel').hidden=true;
    success.hidden=false;
    enquiry.setAttribute('aria-labelledby','enquiry-success-title');
    success.querySelector('button').focus();
  }catch(error){errorNode.textContent=error.message;}
  finally{button.disabled=false;button.textContent='Submit enquiry';}
});

const toggle=document.querySelector('.menu-toggle');
const navigation=document.querySelector('#main-nav');
const campusNav=document.querySelector('#campus-nav');
toggle.addEventListener('click',()=>{
  const open=toggle.getAttribute('aria-expanded')==='true';
  if(open)campusNav.open=false;
  toggle.setAttribute('aria-expanded',String(!open));
  navigation.classList.toggle('open',!open);
});
navigation.addEventListener('click',event=>{
  if(event.target.closest('a')){
    campusNav.open=false;
    toggle.setAttribute('aria-expanded','false');
    navigation.classList.remove('open');
  }
});
document.addEventListener('click',event=>{
  if(!campusNav.contains(event.target))campusNav.open=false;
});
campusNav.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&campusNav.open){
    campusNav.open=false;
    campusNav.querySelector('summary').focus();
  }
});
