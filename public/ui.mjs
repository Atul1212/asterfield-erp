const paths={
 pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
 menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
 spark:'<path d="M12 2c0 6 4 10 10 10-6 0-10 4-10 10 0-6-4-10-10-10 6 0 10-4 10-10Z"/>',
 cap:'<path d="m2 9 10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5m4-2v6"/>',
 book:'<path d="M12 6v15M12 6C9 4 5 4 2 5v14c4-1 7-1 10 2 3-3 6-3 10-2V5c-3-1-7-1-10 1Z"/>',
 users:'<circle cx="9" cy="7" r="3"/><path d="M2 20v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2m2-16a3 3 0 0 1 0 6m4 10v-2a5 5 0 0 0-4-5"/>',
 briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18m-9 0v3"/>',
 shapes:'<circle cx="7" cy="7" r="4"/><rect x="13" y="3" width="8" height="8" rx="1"/><path d="m8 14-5 7h10zm8 0 5 3-1 5h-5l-1-5z"/>',
 code:'<path d="m7 6-6 6 6 6m10-12 6 6-6 6m-3-15-4 18"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
 check:'<path d="m4 12 5 5L20 6"/>', grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 inbox:'<path d="M4 4h16l2 10v6H2v-6l2-10Zm-2 10h6l1.5 3h5l1.5-3h6"/>',
 bell:'<path d="M5 10a7 7 0 0 1 14 0c0 5 2 6 2 6H3s2-1 2-6Zm4 10a3 3 0 0 0 6 0"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>', search:'<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
 logout:'<path d="M10 4H4v16h6m4-12 4 4-4 4m-6-4h13"/>', layers:'<path d="m12 3 10 5-10 5L2 8zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
 shield:'<path d="M12 2l8 4v5c0 5-3 8-8 11-5-3-8-6-8-11V6z"/><path d="m8 12 3 3 5-6"/>',
};
export const icon=name=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths[name]||paths.grid}</svg>`;
export function decorate(root=document){ for(const node of root.querySelectorAll('[data-icon]'))node.innerHTML=icon(node.dataset.icon); }
export const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export async function api(url,{method='GET',body}={}){
  const options={method};
  if(body!==undefined){options.headers={'Content-Type':'application/json'};options.body=JSON.stringify(body);}
  const response=await fetch(url,options);
  const result=await response.json();
  if(!response.ok)throw Object.assign(Error(result.error||'The request could not be completed.'),{status:response.status});
  return result;
}
