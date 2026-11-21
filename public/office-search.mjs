import {esc,icon} from './ui.mjs';

export function openOfficeSearch(root,{modules,snapshot}){
  if(root.querySelector('.office-search-dialog'))return;
  const dialog=document.createElement('dialog');
  dialog.className='office-search-dialog';
  dialog.setAttribute('aria-label','Search college workspace');
  dialog.innerHTML=`<div class="search-box">${icon('search')}<input type="search" aria-label="Search modules and records" placeholder="Search modules, record names or IDs…" autofocus><button type="button" aria-label="Close search">Esc</button></div><div class="search-matches" aria-live="polite"></div>`;
  const entries=modules.flatMap(m=>[{name:m.title,id:m.id,type:'Module',href:'#module-'+m.id},...snapshot.modules[m.id].records.map(r=>({name:r.title,id:r.id,type:m.title,href:'#sample-'+r.id}))]);
  const input=dialog.querySelector('input'),results=dialog.querySelector('.search-matches');
  function draw(){
    const q=input.value.trim().toLowerCase();
    const matches=q?entries.filter(e=>[e.name,e.id,e.type].some(v=>v.toLowerCase().includes(q))):entries.filter(e=>e.type==='Module');
    matches.sort((a,b)=>Number(b.id.toLowerCase()===q)-Number(a.id.toLowerCase()===q)||Number(b.type==='Module')-Number(a.type==='Module'));
    results.innerHTML=matches.slice(0,30).map(e=>`<a href="${esc(e.href)}"><span>${icon(e.type==='Module'?'layers':'book')}<b>${esc(e.name)}</b></span><small>${esc(e.type)} · ${esc(e.id)}</small></a>`).join('')||'<p>No matches. Try a student ID or module name.</p>';
    if(matches.length>30)results.innerHTML+='<p>Showing 30 of '+matches.length+' matches. Refine your search.</p>';
  }
  input.addEventListener('input',draw);
  dialog.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&event.target===input){event.preventDefault();results.querySelector('a')?.click();}
    if(['ArrowDown','ArrowUp'].includes(event.key)){
      const links=[...results.querySelectorAll('a')];if(!links.length)return;
      event.preventDefault();const step=event.key==='ArrowDown'?1:-1,pos=links.indexOf(document.activeElement);
      links[(pos<0?(step>0?0:links.length-1):(pos+step+links.length)%links.length)].focus();
    }
  });
  dialog.addEventListener('click',e=>{if(e.target.closest('a,button'))dialog.close();});
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});root.append(dialog);draw();dialog.showModal();
}
