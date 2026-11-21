import {api} from './ui.mjs';
export const loadOfficeSnapshot=()=>api('/api/access/snapshot');
export function officeWorkRepository(){
  const save=(id,body)=>api('/api/access/office/'+id,{method:'POST',body:{...body,requestId:crypto.randomUUID()}});
  return {
    list:id=>api('/api/access/office/'+id+'/work'),
    create:(id,input)=>save(id,{...input,action:'createWork'}),
    advance:(id,itemId,revision)=>save(id,{action:'advanceWork',id:itemId,revision})
  };
}
