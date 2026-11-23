import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import pg from 'pg';
import {checkMigrations} from './migrate.mjs';

const transfers=[
  ['school_section','section',['id','year','grade','code'],r=>[String(r.id),r.year,r.grade,r.section]],
  ['enquiry','enquiry',['id','name','email','grade','message','status','created_at'],r=>r.program_id.startsWith('school-')?[r.id,r.name,r.email,r.program_id.slice(7).toUpperCase(),r.message,r.status,r.created_at]:null],
  ['student_record','student',['id','name','email','mobile','status','admission_date','guardian_name','guardian_mobile','admission_reference','revision'],
    (r,links)=>[r.id,r.name,r.email,r.mobile,r.status,r.admission_date,r.guardian_name,r.guardian_mobile,links.get(r.id)??null,r.revision]],
  ['school_enrolment','enrolment',['student_id','year','section_id','roll'],r=>[r.student_id,r.year,String(r.section_id),r.roll]],
  ['school_attendance','attendance',['section_id','day','student_id','mark','roll'],r=>[String(r.section_id),r.day,r.student_id,r.mark,r.roll]],
  ['school_subject','subject',['section_id','id','code','title'],r=>[String(r.section_id),String(r.id),r.code,r.title]],
  ['school_period','period',['subject_id','id','day','starts','ends','teacher','room'],r=>[String(r.subject_id),String(r.id),r.day,r.starts,r.ends,r.teacher,r.room]],
  ['school_assessment','assessment',['subject_id','id','term','title','maximum'],r=>[String(r.subject_id),String(r.id),r.term,r.title,r.maximum]],
  ['school_mark','mark',['assessment_id','student_id','score'],r=>[String(r.assessment_id),r.student_id,r.score]],
  ['fee_invoice','invoice',['id','student_id','title','due_on'],r=>[r.id,r.student_id,r.title,r.due_on]],
  ['fee_charge','invoice_line',['invoice_id','id','kind','category','label','amount_paise'],r=>[r.invoice_id,r.id,'charge',r.category,r.label,r.amount_paise]],
  ['fee_credit','invoice_line',['invoice_id','id','kind','label','amount_paise'],r=>[r.invoice_id,r.id,'credit',r.label,r.amount_paise]],
  ['fee_payment','payment',['invoice_id','id','amount_paise','method','reference','paid_on'],r=>[r.invoice_id,r.id,r.amount_paise,r.method,r.reference,r.paid_on]]
];

export async function importSchool(db,batchId,registrar,{apply=false}={}){
  await checkMigrations(db);
  await db.query('BEGIN');
  try{
    const {rows:[batch]}=await db.query('SELECT campus_id,summary FROM erp_cutover.import_batch WHERE id=$1 FOR UPDATE',[batchId]);
    if(!batch||!Object.hasOwn(batch.summary.counts,'school_section'))throw Error('Stage a school SQLite batch first.');
    const scope=batch.campus_id;
    const allowed=await db.query(`SELECT 1 FROM erp_identity.membership m JOIN erp_identity.account a ON a.id=m.account_id
      WHERE campus_id=$1 AND account_id=$2 AND role='registrar' AND m.active AND a.active`,[scope,registrar]);
    if(!allowed.rows.length)throw Error('An active registrar for the target campus is required.');
    const {rows:[prior]}=await db.query('SELECT batch_id FROM erp_school.workspace WHERE campus_id=$1',[scope]);
    if(prior){
      if(prior.batch_id!==batchId)throw Error('Destination campus already has a school workspace.');
      await db.query('COMMIT');
      return {imported:false,alreadyApplied:true};
    }
    const {rows}=await db.query('SELECT source_table,payload FROM erp_cutover.source_row WHERE batch_id=$1 ORDER BY source_key',[batchId]);
    const table=name=>{
      const result=rows.filter(r=>r.source_table===name).map(r=>r.payload);
      if(result.length!==batch.summary.counts[name])throw Error('Incomplete staged table '+name);
      return result;
    };
    const campusNames=new Set([...table('school_section'),...table('student_record')].map(r=>r.campus.trim().toLowerCase()));
    if(campusNames.size!==1)throw Error('Split this SQLite export into one source campus per batch.');
    const links=new Map(table('school_admission').map(r=>[r.student_id,r.reference]));
    await db.query('INSERT INTO erp_school.workspace VALUES($1,$2)',[scope,batchId]);
    const counts={};
    for(const [source,target,columns,convert] of transfers){
      counts[source]=0;
      for(const row of table(source)){
        const values=convert(row,links);
        if(!values)continue;
        await db.query('INSERT INTO erp_school.'+target+'(campus_id,'+columns.join(',')+') VALUES('+
          [scope,...values].map((_,i)=>'$'+(i+1)).join(',')+')',[scope,...values]);
        counts[source]++;
      }
    }
    await db.query(`UPDATE erp_school.enquiry e SET status='Admitted' WHERE e.campus_id=$1
      AND EXISTS(SELECT 1 FROM erp_school.student s WHERE s.campus_id=e.campus_id AND s.admission_reference=e.id)`,[scope]);
    await db.query(`UPDATE erp_school.assessment a SET published_at=now() WHERE a.campus_id=$1
      AND EXISTS(SELECT 1 FROM erp_school.mark m WHERE m.campus_id=a.campus_id AND m.assessment_id=a.id)`,[scope]);
    const {rows:[totals]}=await db.query(`SELECT
      COALESCE((SELECT SUM(amount_paise) FROM erp_school.invoice_line WHERE campus_id=$1 AND kind='charge'),0) AS charges,
      COALESCE((SELECT SUM(amount_paise) FROM erp_school.invoice_line WHERE campus_id=$1 AND kind='credit'),0) AS credits,
      COALESCE((SELECT SUM(amount_paise) FROM erp_school.payment WHERE campus_id=$1),0) AS paid`,[scope]);
    for(const key of ['charges','credits','paid']){
      if(BigInt(totals[key])!==BigInt(batch.summary.finance[key]))throw Error('School finance reconciliation failed for '+key);
    }
    await db.query(apply?'COMMIT':'ROLLBACK');
    return {imported:apply,counts,finance:{...totals,remaining:(BigInt(totals.charges)-BigInt(totals.credits)-BigInt(totals.paid)).toString()}};
  }catch(error){await db.query('ROLLBACK');throw error}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [batch,actor,flag]=process.argv.slice(2);
  if(flag&&flag!=='--apply')throw Error('Use --apply to commit the school import.');
  if(flag&&process.env.ASTERFIELD_SOURCE_FROZEN!=='true')throw Error('Freeze SQLite writers before applying the conversion.');
  const url=new URL(process.env.DATABASE_URL??'');
  if(!['postgres:','postgresql:'].includes(url.protocol)||[...url.searchParams.keys()].some(k=>k.startsWith('ssl')))throw Error('Set a valid DATABASE_URL.');
  const ca=process.env.DATABASE_CA_FILE?await readFile(process.env.DATABASE_CA_FILE,'utf8'):undefined;
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  const db=new pg.Client({connectionString:url.href,ssl:local&&!ca?false:{rejectUnauthorized:true,ca},connectionTimeoutMillis:5000});
  try{await db.connect();console.log(JSON.stringify(await importSchool(db,batch,actor,{apply:flag==='--apply'})));}
  finally{await db.end()}
}
