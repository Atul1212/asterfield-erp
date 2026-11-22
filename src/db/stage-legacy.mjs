import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import pg from 'pg';
import {checkMigrations} from './migrate.mjs';

const accessTables={
  users:['id'],roles:['id'],assignments:['user_id','role_id'],audit:['id'],id_series:['key'],issued_login_id:['username'],
  college_master:['id'],college_master_history:['id'],website_content:['id'],website_history:['id'],
  student_record:['id'],student_change:['id'],fee_invoice:['id'],fee_charge:['id'],fee_credit:['id'],fee_payment:['id'],
  office_entry:['id'],office_command:['request_id'],office_history:['id'],
  school_section:['id'],school_enrolment:['student_id','year'],school_admission:['reference'],
  school_attendance:['section_id','day','student_id'],school_subject:['id'],school_period:['id'],
  school_assessment:['id'],school_mark:['assessment_id','student_id']
};
const collegeTables={enquiry:['id'],enquiry_history:['seq'],attendance:['session_date','student_id'],metadata:['key'],enquiry_submission:['request_id']};

function readStore(file,tables){
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    db.exec('BEGIN');
    const result={};
    for(const [name,key] of Object.entries(tables)){
      if(name.startsWith('school_')&&!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name))continue;
      const select=name==='users'?'id,username,super,status,must_change':'*';
      result[name]=db.prepare('SELECT '+select+' FROM '+name+' ORDER BY '+key.join(',')).all()
        .map(row=>({key:JSON.stringify(key.map(k=>row[k])),row}));
    }
    return result;
  }finally{db.close()}
}

export function legacyInventory(accessFile,collegeFile){
  if(![accessFile,collegeFile].every(f=>typeof f==='string'&&isAbsolute(f))||accessFile===collegeFile)
    throw Error('Provide two distinct absolute paths to the frozen SQLite stores.');
  const tables={...readStore(accessFile,accessTables),...readStore(collegeFile,collegeTables)};
  const finance={charges:0,credits:0,paid:0,remaining:0};
  const byInvoice=new Map(tables.fee_invoice.map(({row})=>[row.id,0]));
  for(const [table,label,sign] of [['fee_charge','charges',1],['fee_credit','credits',-1],['fee_payment','paid',-1]]){
    for(const {row} of tables[table]){
      if(!byInvoice.has(row.invoice_id)||!Number.isSafeInteger(row.amount_paise)||row.amount_paise<=0)
        throw Error('Invalid legacy financial relationship or amount in '+table);
      const balance=byInvoice.get(row.invoice_id)+row.amount_paise*sign;
      finance[label]+=row.amount_paise;
      if(!Number.isSafeInteger(balance)||!Number.isSafeInteger(finance[label]))throw Error('Legacy financial totals exceed safe integer range.');
      byInvoice.set(row.invoice_id,balance);
    }
  }
  if([...byInvoice.values()].some(v=>v<0))throw Error('Legacy balance is negative.');
  finance.remaining=finance.charges-finance.credits-finance.paid;
  return {
    tables,
    digest:createHash('sha256').update(JSON.stringify(tables)).digest('hex'),
    summary:{counts:Object.fromEntries(Object.entries(tables).map(([name,rows])=>[name,rows.length])),finance}
  };
}

export async function stageLegacy(db,campus,inventory){
  await checkMigrations(db);
  await db.query('BEGIN');
  try{
    const {rows:[batch]}=await db.query(`INSERT INTO erp_cutover.import_batch(campus_id,source_digest,summary)
      VALUES($1,$2,$3) ON CONFLICT (campus_id,source_digest) DO NOTHING RETURNING id`,
    [campus,inventory.digest,JSON.stringify(inventory.summary)]);
    if(batch){
      for(const [table,rows] of Object.entries(inventory.tables)){
        for(const {key,row} of rows)await db.query('INSERT INTO erp_cutover.source_row VALUES($1,$2,$3,$4)',[batch.id,table,key,JSON.stringify(row)]);
      }
    }
    const batchId=batch?.id??(await db.query('SELECT id FROM erp_cutover.import_batch WHERE campus_id=$1 AND source_digest=$2',
      [campus,inventory.digest])).rows[0].id;
    await db.query('COMMIT');
    return {staged:Boolean(batch),batchId,summary:inventory.summary};
  }catch(error){await db.query('ROLLBACK');throw error}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [accessFile,collegeFile,campus]=process.argv.slice(2);
  const inventory=legacyInventory(accessFile,collegeFile);
  if(!campus){
    console.log(JSON.stringify(inventory.summary,null,2));
  }else{
    if(process.env.ASTERFIELD_SOURCE_FROZEN!=='true')throw Error('Stop legacy writers or supply frozen SQLite backup files before staging.');
    if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(campus))throw Error('Campus must be a UUID.');
    const url=new URL(process.env.DATABASE_URL??'');
    if(!['postgres:','postgresql:'].includes(url.protocol)||[...url.searchParams.keys()].some(key=>key.startsWith('ssl')))
      throw Error('Provide a PostgreSQL DATABASE_URL without SSL query overrides.');
    const local=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
    const ca=process.env.DATABASE_CA_FILE?await readFile(process.env.DATABASE_CA_FILE,'utf8'):undefined;
    const db=new pg.Client({connectionString:url.href,ssl:local&&!ca?false:{rejectUnauthorized:true,ca},connectionTimeoutMillis:5000});
    try{
      await db.connect();
      console.log(JSON.stringify(await stageLegacy(db,campus,inventory),null,2));
    }finally{await db.end()}
  }
}
