import {catalog,failure} from './domain.mjs';
export function permissionsFor(principal){
  const allowed=action=>catalog.filter(m=>principal?.super||principal?.permissions.includes('office.'+m.id+'.'+action)).map(m=>m.id);
  return {read:allowed('read'),write:allowed('write').filter(id=>allowed('read').includes(id))};
}
export function visibleRecordIds(view,permissions){
  const scoped=permissions.studentScope;
  const groups=view.snapshot.modules;
  const hidden=new Set(scoped?groups['05'].records.filter(r=>!scoped.has(r.id)).map(r=>r.id):[]);
  const all=Object.values(groups).flatMap(g=>g.records);
  let previous;
  do{
    previous=hidden.size;
    for(const r of all)if(r.links.some(id=>hidden.has(id)))hidden.add(r.id);
  }while(hidden.size!==previous);
  return new Set(permissions.read.flatMap(id=>groups[id].records.filter(r=>!hidden.has(r.id)).map(r=>r.id)));
}
export function filterView(view,permissions){
  const visible=new Set(permissions.read);
  const modules=view.modules.filter(m=>visible.has(m.id));
  if(!modules.length)throw failure('Register read permission required.',403);
  const ids=visibleRecordIds(view,permissions);
  const groups={},queues={},documents={};
  for(const m of modules){
    const group=view.snapshot.modules[m.id];
    groups[m.id]={...group,records:group.records.filter(r=>ids.has(r.id)).map(r=>({...r,links:r.links.filter(id=>ids.has(id)),
      ...(r.presentStudentIds?{presentStudentIds:r.presentStudentIds.filter(id=>ids.has(id))}:{})}))};
    queues[m.id]=view.queues[m.id].filter(item=>ids.has(item.recordId));
    documents[m.id]=view.documents[m.id].filter(d=>ids.has(d.recordId)&&(!d.studentId||ids.has(d.studentId)))
      .map(d=>d.evidence?{...d,evidence:d.evidence.filter(r=>ids.has(r.id))}:d);
  }
  const journal=!permissions.studentScope&&['12','13','14','18'].every(id=>visible.has(id))?view.journal:[];
  return {...view,journal,permissions:{read:permissions.read,write:permissions.write},modules,
    snapshot:{datasetId:view.snapshot.datasetId,snapshotDate:view.snapshot.snapshotDate,modules:groups},queues,documents};
}
