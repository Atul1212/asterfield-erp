import {createHash} from 'node:crypto';
import {catalog,execute,failure,seedEntries,stateFrom} from './domain.mjs';

export function commandKey(input){
  if(typeof input?.requestId!=='string'||! /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(input.requestId))throw failure('A request ID is required.');
  return createHash('sha256').update(JSON.stringify(input)).digest('hex');
}
export function sqliteOperations(db,liveSnapshot){
  db.exec(`CREATE TABLE IF NOT EXISTS office_entry(
    id TEXT PRIMARY KEY, module TEXT NOT NULL, kind TEXT NOT NULL, payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS office_command(
    request_id TEXT PRIMARY KEY,actor TEXT NOT NULL,module TEXT NOT NULL,digest TEXT NOT NULL,result TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS office_history(
    id INTEGER PRIMARY KEY, record_id TEXT NOT NULL,module TEXT NOT NULL, actor TEXT NOT NULL,
    at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, payload TEXT NOT NULL);`);
  const insert=db.prepare('INSERT INTO office_entry(id,module,kind,payload) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload');
  function transaction(work){
    db.exec('BEGIN IMMEDIATE');
    try{const result=work();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}
  }
  transaction(()=>{
    if(!db.prepare('SELECT 1 FROM office_entry LIMIT 1').get()){
      for(const {module,kind,data} of seedEntries()){
        if(kind==='record'&&['05','12','13'].includes(module))continue;
        insert.run(data.id,module,kind,JSON.stringify(data));
      }
    }
  });
  const state=()=>stateFrom(db.prepare('SELECT module,kind,payload FROM office_entry ORDER BY rowid').all().map(r=>({...r,data:JSON.parse(r.payload)})),liveSnapshot());
  return {
    snapshot:()=>state().snapshot,
    view:()=>({...state(),modules:catalog,local:true}),
    queue:module=>state().queues[module],
    history:(module,id)=>db.prepare('SELECT actor,at,payload FROM office_history WHERE module=? AND record_id=? ORDER BY id DESC').all(module,id).map(r=>({...r,payload:JSON.parse(r.payload)})),
    command(module,input,actor,permissions){
      if(input?.action==='save'&&['05','12','13'].includes(module))throw failure('Use the student and fee ledger to change this register.');
      const digest=commandKey(input);
      return transaction(()=>{
        const prior=db.prepare('SELECT * FROM office_command WHERE request_id=?').get(input.requestId);
        if(prior){
          if(prior.actor!==actor||prior.module!==module||prior.digest!==digest)throw failure('Request ID already used.',409);
          return JSON.parse(prior.result);
        }
        const current=state();
        const changes=execute(current,module,input,actor);
        if(permissions){
          if(changes.some(c=>!permissions.write.includes(c.module)))throw failure('Permission required for the linked module.',403);
          if(input.action==='save'){
            const visible=new Set(permissions.read.flatMap(id=>current.snapshot.modules[id].records.map(r=>r.id)));
            const prior=current.snapshot.modules[module].records.find(r=>r.id===input.id);
            if([...(prior?.links??[]),...input.links].some(id=>!visible.has(id)))throw failure('Read access required for linked records.',403);
          }
          if(module==='22'&&changes.some(c=>c.data.evidence?.length)&&permissions.read.length!==23)throw failure('All source registers must be accessible to compile this evidence.',403);
        }
        for(const {module,kind,data} of changes){
          if(module==='12'&&kind==='record'){
            const award=changes[0].data;
            db.prepare('INSERT INTO fee_credit(id,invoice_id,label,amount_paise) VALUES (?,?,?,?)').run(award.id,data.id,award.award,award.amountInPaise);
          }else if(module==='05'&&kind==='record'){
            db.prepare('INSERT INTO student_record(id,name,email,mobile,status,department,admission_date,links_json) VALUES (?,?,?,?,?,?,?,?)')
              .run(data.id,data.title,data.email,data.mobile,data.status,data.links[1],data.admissionDate,JSON.stringify(data.links));
          }else insert.run(data.id,module,kind,JSON.stringify(data));
          db.prepare('INSERT INTO office_history(record_id,module,actor,payload) VALUES (?,?,?,?)').run(data.id,module,actor,JSON.stringify(data));
        }
        const result={id:changes[0].data.id,revision:changes[0].data.revision};
        db.prepare('INSERT INTO office_command VALUES (?,?,?,?,?)').run(input.requestId,actor,module,digest,JSON.stringify(result));
        return result;
      });
    }
  };
}
