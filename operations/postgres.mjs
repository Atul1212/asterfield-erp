import {catalog,execute,failure,seedEntries,stateFrom} from './domain.mjs';
import {commandKey} from './sqlite.mjs';
import {withNormalizedRecords} from './normalized-register.mjs';
import {attendanceRoster,saveAcademicAttendance,saveAcademicRecord} from './normalized-academics.mjs';
const normalizedModules=new Set(['04','05','12','13']);
const academicModules=new Set(['06','07','08','09']);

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
export function pgOperations(pool,{normalized=false}={}){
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
    const source=normalized?await withNormalizedRecords(db,scope,rows):{rows,active:false};
    return {...stateFrom(source.rows),normalizedRegister:source.active,normalizedAcademics:Boolean(source.academics)};
  }
  return {
    async attendance(scope,actor,id){
      return run(scope,actor,false,async db=>{
        if(!normalized||!(await db.query('SELECT 1 FROM erp_students.normalized_register WHERE campus_id=$1 AND academics',[scope[1]])).rows.length)
          throw failure('Normalized attendance is unavailable.',404);
        const {session,roster}=await attendanceRoster(db,scope[1],id);
        return {id,date:session.date,status:session.status,revision:session.revision,
          records:roster.map(r=>({student_id:r.studentId,status:r.status}))};
      });
    },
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
        const attendanceEdit=state.normalizedAcademics&&module==='09'&&
          (input.action==='markRoster'||input.action==='save'&&Boolean(input.id));
        const academicEdit=state.normalizedAcademics&&['06','07','08'].includes(module)&&input.action==='save'&&Boolean(input.id);
        if(input.action==='markRoster'&&!attendanceEdit)throw failure('Normalized attendance is unavailable.',404);
        const previousAttendance=attendanceEdit?state.snapshot.modules['09'].records.find(r=>r.id===input.id):null;
        if(attendanceEdit&&!previousAttendance)throw failure('Attendance session not found.',404);
        if(attendanceEdit&&input.action==='save'){
          if(typeof input.title!=='string'||!Array.isArray(input.links)||
            !['Open','Marked','Locked'].includes(input.status??previousAttendance.status))
            throw failure('Invalid attendance update.',400);
          if(previousAttendance.status==='Marked'&&input.status==='Open')throw failure('Marked attendance cannot reopen.',409);
        }
        const changes=attendanceEdit?[{module,kind:'record',data:await saveAcademicAttendance(db,scope[1],actor,input,previousAttendance)}]:
          execute(state,module,input,actor);
        const studentEdit=state.normalizedRegister&&module==='05'&&input.action==='save'&&Boolean(input.id);
        if(state.normalizedRegister&&!studentEdit&&changes.some(change=>change.kind==='record'&&normalizedModules.has(change.module)))
          throw failure('This register is read-only during cutover.',409);
        if(state.normalizedAcademics&&!attendanceEdit&&!academicEdit&&changes.some(change=>change.kind==='record'&&academicModules.has(change.module)))
          throw failure('Use the normalized academic workflow for this record.',409);
        for(const change of changes){
          if(studentEdit){
            const old=state.snapshot.modules['05'].records.find(r=>r.id===input.id);
            const next=change.data;
            if(next.programme!==old.programme||next.links.length!==old.links.length||next.links.some(id=>!old.links.includes(id)))
              throw failure('Use the academic workflow to change a student’s programme or links.',409);
            if(!next.guardianName||!next.guardianMobile||!next.admissionDate)
              throw failure('Guardian details and admission date are required.',400);
            const saved=await db.query(`UPDATE erp_students.student SET full_name=$3,email=$4,mobile=$5,status=$6,
              guardian_name=$7,guardian_mobile=$8,admission_date=$9,revision=$10
              WHERE campus_id=$1 AND admission_no=$2 AND revision=$11`,
            [scope[1],next.id,next.title,next.email,next.mobile,next.status,next.guardianName,next.guardianMobile,next.admissionDate,next.revision,input.revision]);
            if(saved.rowCount!==1)throw failure('Record changed. Reload before saving.',409);
          }else if(academicEdit){
            const old=state.snapshot.modules[module].records.find(r=>r.id===input.id);
            await saveAcademicRecord(db,scope[1],module,old,change.data);
          }else if(!attendanceEdit)await put(db,scope,change);
          await db.query('INSERT INTO erp_operations.history(institution,campus,record_id,module,actor,payload) VALUES($1,$2,$3,$4,$5,$6)',[...scope,change.data.id,change.module,actor,JSON.stringify(change.data)]);
        }
        const result={id:changes[0].data.id,revision:changes[0].data.revision,
          ...(input.action==='markRoster'?{records:changes[0].data.records}: {})};
        await db.query('INSERT INTO erp_operations.command VALUES($1,$2,$3,$4,$5,$6,$7)',[...scope,input.requestId,actor,module,digest,JSON.stringify(result)]);
        return result;
      });
    }
  };
}
