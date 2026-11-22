import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import pg from 'pg';
import {checkMigrations} from './migrate.mjs';
import {sqliteCutoverSource} from './sqlite-cutover-source.mjs';
import {normalizeAcademics} from './normalize-academics.mjs';

const date=/^\d{4}-\d{2}-\d{2}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const requireText=(value,label)=>{
  if(typeof value!=='string'||!value.trim())throw Error('Missing '+label);
  return value.trim();
};
function approved(mapping,id){
  if(!mapping||!Object.hasOwn(mapping,id))throw Error('Missing approved mapping for '+id);
  return mapping[id];
}
function amount(value){
  if(!Number.isSafeInteger(value)||value<0)throw Error('Invalid paise amount.');
  return BigInt(value);
}
const calendar=(value,label)=>{
  if(typeof value!=='string'||!date.test(value))throw Error('Missing '+label);
  return value;
};

export async function normalizeHosted(db,batchId,actor,mapping,{apply=false,source='hosted'}={}){
  if(!uuid.test(batchId)||!uuid.test(actor))throw Error('Batch and operator must be UUIDs.');
  if(!['hosted','sqlite'].includes(source))throw Error('Invalid staged source.');
  await checkMigrations(db);
  await db.query('BEGIN');
  try{
    const {rows:[batch]}=await db.query('SELECT campus_id,summary FROM erp_cutover.import_batch WHERE id=$1 FOR UPDATE',[batchId]);
    if(!batch)throw Error('Staged batch not found.');
    const campus=batch.campus_id;
    const {rows:[operator]}=await db.query(`SELECT a.id FROM erp_identity.account a
      JOIN erp_identity.membership m ON m.account_id=a.id
      WHERE a.id=$1 AND m.campus_id=$2 AND a.active AND m.active AND m.role='registrar'`,[actor,campus]);
    if(!operator)throw Error('An active campus registrar must approve the conversion.');
    const {rows:[cutover]}=await db.query('SELECT batch_id FROM erp_students.normalized_register WHERE campus_id=$1',[campus]);
    if(cutover){
      if(cutover.batch_id!==batchId)throw Error('Campus already converted from a different batch.');
      await db.query('COMMIT');
      return {converted:false,alreadyApplied:true};
    }

    const local=source==='sqlite'?await sqliteCutoverSource(db,batchId,batch.summary.counts):null;
    const rows=local?.rows??(await db.query(`SELECT source_key,source_table,payload FROM erp_cutover.source_row
      WHERE batch_id=$1 AND source_table='hosted_entry' ORDER BY source_key`,[batchId])).rows;
    if(!rows.length||(!local&&rows.length!==batch.summary.counts.hosted_entry))throw Error('Incomplete staged snapshot.');
    const pick=(module,kind)=>rows.filter(({payload})=>payload.module===module&&payload.kind===kind)
      .map(({source_key,source_table,payload})=>({key:source_key,table:source_table,id:payload.id,data:payload.payload}));
    const students=new Map(),invoices=new Map();
    const link=async(entry,kind,id)=>db.query(`INSERT INTO erp_cutover.entity_map
      (batch_id,source_table,source_key,kind,target_id,linked_by) VALUES($1,$2,$3,$4,$5,$6)`,
    [batchId,entry.table,entry.key,kind,id,actor]);

    const applications=new Map();
    for(const item of pick('04','record')){
      const m=approved(mapping.applications,item.id);
      const statuses={'New':'Enquiry','Under review':'UnderReview','Offer sent':'OfferSent','Enrolled':'Enrolled','Offer declined':'Declined','Withdrawn':'Withdrawn','Legacy closed':'Closed'};
      const status=statuses[item.data.status];
      if(!status)throw Error('Unsupported application status for '+item.id);
      const {rows:[app]}=await db.query(`INSERT INTO erp_students.application
        (campus_id,application_no,program_id,intake_year,applicant_name,email,mobile,category,status,revision)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [campus,item.id,m.programId,m.intakeYear,item.data.title,requireText(m.email??item.data.email,'applicant email'),
        requireText(m.mobile??item.data.mobile,'applicant mobile'),m.category,status,item.data.revision??1]);
      applications.set(item.id,app.id);
      await link(item,'application',app.id);
    }
    for(const item of pick('05','record')){
      const m=approved(mapping.students,item.id);
      const applicationId=m.applicationId===undefined?null:applications.get(m.applicationId);
      if(m.applicationId!==undefined&&(!applicationId||!item.data.links.includes(m.applicationId)))throw Error('Invalid linked application for '+item.id);
      const {rows:[student]}=await db.query(`INSERT INTO erp_students.student
        (campus_id,admission_no,application_id,full_name,email,mobile,guardian_name,guardian_mobile,
         program_id,batch_id,current_section_id,current_semester,status,admission_date,revision)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
      [campus,item.id,applicationId,item.data.title,requireText(m.email??item.data.email,'student email'),
        requireText(m.mobile??item.data.mobile,'student mobile'),requireText(m.guardianName??item.data.guardianName,'guardian name'),
        requireText(m.guardianMobile??item.data.guardianMobile,'guardian mobile'),m.programId,m.batchId,m.sectionId??null,
        m.semester,item.data.status,calendar(m.admissionDate??item.data.admissionDate,'admission date'),item.data.revision??1]);
      students.set(item.id,student.id);
      await link(item,'student',student.id);
    }
    const receipts=pick('13','record');
    const grants=pick('12','document').filter(item=>item.data.status==='Granted');
    for(const item of pick('12','record')){
      const studentKeys=item.data.links.filter(id=>students.has(id));
      if(studentKeys.length!==1)throw Error('Invoice needs one converted student: '+item.id);
      const student=students.get(studentKeys[0]);
      const net=amount(item.data.amountInPaise);
      const paid=receipts.filter(r=>r.data.status==='Posted'&&r.data.links.includes(item.id)).reduce((sum,r)=>sum+amount(r.data.amountInPaise),0n);
      const credits=grants.filter(r=>r.data.recordId===item.id).reduce((sum,r)=>sum+amount(r.data.amountInPaise),0n);
      const {rows:[invoice]}=await db.query(`INSERT INTO erp_finance.invoice
        (campus_id,invoice_no,student_id,term_id,due_date,total_charges_paise,total_credits_paise,total_paid_paise,status,revision,title)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [campus,item.id,student,approved(mapping.invoices,item.id).termId,calendar(item.data.dueOn,'invoice due date'),
        (net+credits).toString(),credits.toString(),paid.toString(),net+credits===0n?'Issued':paid===net?'Settled':paid>0?'PartPaid':'Issued',item.data.revision??1,item.data.title]);
      invoices.set(item.id,{id:invoice.id,student});
      await link(item,'invoice',invoice.id);
    }
    for(const item of receipts){
      const invoiceKeys=item.data.links.filter(id=>invoices.has(id));
      if(invoiceKeys.length!==1)throw Error('Receipt needs one converted invoice: '+item.id);
      const invoice=invoices.get(invoiceKeys[0]);
      const {rows:[receipt]}=await db.query(`INSERT INTO erp_finance.receipt
        (campus_id,receipt_no,invoice_id,student_id,amount_paise,method,reference_no,paid_on,status,title)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [campus,item.id,invoice.id,invoice.student,amount(item.data.amountInPaise).toString(),item.data.method??'Not recorded',
        item.data.reference??item.id,calendar(item.data.date,'receipt date'),item.data.status,item.data.title]);
      await link(item,'receipt',receipt.id);
    }
    const {rows:[totals]}=await db.query(`SELECT COALESCE(sum(total_charges_paise),0) AS charges,
      COALESCE(sum(total_credits_paise),0) AS credits, COALESCE(sum(total_paid_paise),0) AS paid,
      COALESCE(sum(balance_paise),0) AS remaining FROM erp_finance.invoice WHERE campus_id=$1`,[campus]);
    for(const name of ['charges','credits','paid','remaining']){
      if(amount(batch.summary.finance[name])!==BigInt(totals[name]))throw Error('Normalized '+name+' do not match the staged ledger.');
    }
    let academics={};
    if(local){
      for(const line of local.lines)await db.query(`INSERT INTO erp_finance.imported_invoice_line
        (campus_id,invoice_id,legacy_id,kind,category,label,amount_paise) VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [campus,invoices.get(line.invoice_id)?.id,line.id,line.kind,line.category??null,line.label,line.amount_paise]);
      academics=await normalizeAcademics(db,{campus,actor,mapping:mapping.academics??{},pick,students,link,attendance:local.attendance});
      const {rows:[{institution_id:institution}]}=await db.query('SELECT institution_id FROM erp_identity.campus WHERE id=$1',[campus]);
      await db.query('INSERT INTO erp_operations.workspace(institution,campus) VALUES($1,$2)',[institution,campus]);
      await db.query('INSERT INTO erp_operations.operator VALUES($1,$2,$3)',[institution,campus,actor]);
      for(const {payload:entry} of local.office)await db.query(`INSERT INTO erp_operations.entry(institution,campus,id,module,kind,payload)
        VALUES($1,$2,$3,$4,$5,$6)`,[institution,campus,entry.id,entry.module,entry.kind,JSON.stringify(entry.payload)]);
      for(const {payload:entry} of local.rows.filter(row=>row.payload.module==='05'&&row.payload.kind==='record'))
        await db.query(`INSERT INTO erp_operations.entry(institution,campus,id,module,kind,payload)
          VALUES($1,$2,$3,$4,$5,$6)`,[institution,campus,entry.id,entry.module,entry.kind,JSON.stringify({id:entry.id,links:entry.payload.links})]);
      await db.query(`INSERT INTO erp_operations.entry(institution,campus,id,module,kind,payload)
        SELECT $1,$2,legacy_id,'09','record',jsonb_build_object('id',legacy_id,'links',jsonb_build_array())
        FROM erp_students.attendance_session WHERE campus_id=$2 ON CONFLICT DO NOTHING`,[institution,campus]);
    }
    await db.query('INSERT INTO erp_students.normalized_register(campus_id,batch_id,academics) VALUES($1,$2,$3)',[campus,batchId,Boolean(local)]);
    await db.query(apply?'COMMIT':'ROLLBACK');
    return {converted:apply,counts:{applications:applications.size,students:students.size,invoices:invoices.size,receipts:receipts.length,...academics},totals};
  }catch(error){await db.query('ROLLBACK');throw error}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [batch,actor,file,...flags]=process.argv.slice(2);
  if(flags.some(flag=>!['--apply','--sqlite'].includes(flag)))throw Error('Use --sqlite for a SQLite batch and --apply to commit.');
  if(flags.includes('--apply')&&process.env.ASTERFIELD_SOURCE_FROZEN!=='true')
    throw Error('Freeze source workspace writes before applying conversion.');
  const mapping=JSON.parse(await readFile(file,'utf8'));
  const url=new URL(process.env.DATABASE_URL??'');
  if(!['postgres:','postgresql:'].includes(url.protocol)||[...url.searchParams.keys()].some(k=>k.startsWith('ssl')))
    throw Error('Provide a PostgreSQL DATABASE_URL without SSL query overrides.');
  const local=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  const ca=process.env.DATABASE_CA_FILE?await readFile(process.env.DATABASE_CA_FILE,'utf8'):undefined;
  const db=new pg.Client({connectionString:url.href,ssl:local&&!ca?false:{rejectUnauthorized:true,ca},connectionTimeoutMillis:5000});
  try{
    await db.connect();
    console.log(JSON.stringify(await normalizeHosted(db,batch,actor,mapping,{apply:flags.includes('--apply'),source:flags.includes('--sqlite')?'sqlite':'hosted'}),null,2));
  }finally{await db.end()}
}
