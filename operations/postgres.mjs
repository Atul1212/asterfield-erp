import {catalog,execute,failure,seedEntries,stateFrom} from './domain.mjs';
import {commandKey} from './sqlite.mjs';

async function put(db,scope,{module,kind,data}){
  await db.query(`INSERT INTO erp_operations.entry(institution,campus,id,module,kind,payload)
    VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT(institution,campus,id) DO UPDATE SET payload=excluded.payload`,
    [...scope,data.id,module,kind,JSON.stringify(data)]);
}
// Called only by the operator's seed command, inside an owner transaction.
export async function seedCampus(db,scope){
  const created=await db.query('INSERT INTO erp_operations.workspace VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING campus',scope);
  if(!created.rows.length)return false;
  for(const entry of seedEntries())await put(db,scope,entry);
  return true;
}
export function pgOperations(pool){
  async function run(scope,actor,write,work){
    const client=await pool.connect();
    try{
      await client.query('BEGIN');
      const allowed=await client.query(`SELECT w.campus FROM erp_operations.workspace w JOIN erp_operations.operator o USING(institution,campus)
        WHERE w.institution=$1 AND w.campus=$2 AND o.account_id=$3 `+(write?'FOR UPDATE OF w':'FOR SHARE OF w'),[...scope,actor]);
      if(!allowed.rows.length)throw failure('Demo workspace access required.',403);
      const result=await work(client);
      await client.query('COMMIT');
      return result;
    }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
  }
  async function read(db,scope){
    const {rows}=await db.query('SELECT module,kind,payload AS data FROM erp_operations.entry WHERE institution=$1 AND campus=$2 ORDER BY sequence_id',scope);
    return stateFrom(rows);
  }
  return {
    async view(scope,actor){
      return run(scope,actor,false,async db=>({...await read(db,scope),modules:catalog,local:false}));
    },
    async history(scope,actor,module,id){
      return run(scope,actor,false,async db=>(await db.query(`SELECT actor,at,payload FROM erp_operations.history
        WHERE institution=$1 AND campus=$2 AND module=$3 AND record_id=$4 ORDER BY sequence_id DESC`,[...scope,module,id])).rows);
    },
    async command(scope,actor,module,input){
      const digest=commandKey(input);
      return run(scope,actor,true,async db=>{
        const prior=(await db.query('SELECT * FROM erp_operations.command WHERE institution=$1 AND campus=$2 AND request_id=$3',[...scope,input.requestId])).rows[0];
        if(prior){
          if(prior.actor!==actor||prior.module!==module||prior.digest!==digest)throw failure('Request ID already used.',409);
          return prior.result;
        }
        const state=await read(db,scope);
        if(input.action==='document'&&input.id&&['11','12','14','18'].includes(module)){
          const prior=state.documents[module].find(r=>r.id===input.id);
          if(prior?.stage===0&&prior.creator===actor)throw failure('A second workspace operator must review this document.',403);
        }
        const changes=execute(state,module,input,actor);
        for(const change of changes){
          await put(db,scope,change);
          await db.query('INSERT INTO erp_operations.history(institution,campus,record_id,module,actor,payload) VALUES($1,$2,$3,$4,$5,$6)',[...scope,change.data.id,change.module,actor,JSON.stringify(change.data)]);
        }
        const result={id:changes[0].data.id,revision:changes[0].data.revision};
        await db.query('INSERT INTO erp_operations.command VALUES($1,$2,$3,$4,$5,$6,$7)',[...scope,input.requestId,actor,module,digest,JSON.stringify(result)]);
        return result;
      });
    }
  };
}
