import {api} from './ui.mjs';
import {seedQueue,addRequest,advanceRequest} from './module-workflows.mjs';

// Views depend on these four async operations. A hosted implementation can supply them using HTTP.
export const loadOfficeSnapshot=()=>api('/api/access/snapshot');
let connection;
function openDatabase(){
  if(!connection)connection=new Promise((resolve,reject)=>{
    const request=indexedDB.open('asterfield-office-preview',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('moduleQueues');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  }).catch(error=>{connection=undefined;throw error;});
  return connection;
}
export function demoWorkRepository(snapshot,account){
  const prefix=JSON.stringify([snapshot.datasetId,snapshot.schemaVersion,account.id]);
  async function use(moduleId,change){
    const db=await openDatabase();
    return new Promise((resolve,reject)=>{
      const txn=db.transaction('moduleQueues',change?'readwrite':'readonly');
      const store=txn.objectStore('moduleQueues'),key=prefix+'/'+moduleId;
      const request=store.get(key);
      let result,failure;
      request.onsuccess=()=>{
        try{
          result=request.result??seedQueue(moduleId,snapshot);
          if(change){result=change(result);store.put(result,key);}
        }catch(error){failure=error;txn.abort();}
      };
      txn.oncomplete=()=>resolve(result);
      txn.onabort=()=>reject(failure||txn.error||Error('Could not save this work queue.'));
    });
  }
  return {
    list:id=>use(id),
    create:(id,input)=>use(id,items=>[addRequest(id,input,snapshot,account.username),...items]),
    advance:(id,itemId,revision)=>use(id,items=>{
      const index=items.findIndex(i=>i.id===itemId);
      const updated=advanceRequest(items[index],revision,account.username);
      return items.with(index,updated);
    })
  };
}
