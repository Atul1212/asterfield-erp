import {catalog,failure} from './domain.mjs';
export function permissionsFor(principal){
  const allowed=action=>catalog.filter(m=>principal?.super||principal?.permissions.includes('office.'+m.id+'.'+action)).map(m=>m.id);
  return {read:allowed('read'),write:allowed('write').filter(id=>allowed('read').includes(id))};
}
export function filterView(view,permissions){
  const visible=new Set(permissions.read);
  const modules=view.modules.filter(m=>visible.has(m.id));
  if(!modules.length)throw failure('Register read permission required.',403);
  const ids=new Set(modules.flatMap(m=>view.snapshot.modules[m.id].records.map(r=>r.id)));
  const groups={},queues={},documents={};
  for(const m of modules){
    const group=view.snapshot.modules[m.id];
    groups[m.id]={...group,records:group.records.map(r=>({...r,links:r.links.filter(id=>ids.has(id))}))};
    queues[m.id]=view.queues[m.id];
    documents[m.id]=view.documents[m.id].map(d=>d.evidence?{...d,evidence:d.evidence.filter(r=>ids.has(r.id))}:d);
  }
  const journal=['12','13','14','18'].every(id=>visible.has(id))?view.journal:[];
  return {...view,journal,permissions,modules,snapshot:{datasetId:view.snapshot.datasetId,snapshotDate:view.snapshot.snapshotDate,modules:groups},queues,documents};
}
