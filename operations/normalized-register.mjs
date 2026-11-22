import {academicRecords} from './normalized-academics.mjs';

const applications={
  Enquiry:'New',Applied:'New',UnderReview:'Under review',Shortlisted:'Under review',
  OfferSent:'Offer sent',Enrolled:'Enrolled',Declined:'Offer declined',Withdrawn:'Withdrawn',Closed:'Closed'
};
const invoiceStatuses={Issued:'Unpaid',PartPaid:'Part paid'};
function paise(value){
  const n=Number(value);
  if(!Number.isSafeInteger(n)||n<0)throw Error('Normalized register amount is out of range.');
  return n;
}

export async function withNormalizedRecords(db,scope,rows){
  const [institution,campus]=scope;
  const {rows:[active]}=await db.query(`SELECT n.campus_id,n.academics FROM erp_students.normalized_register n
    JOIN erp_identity.campus c ON c.id=n.campus_id WHERE c.institution_id=$1 AND c.id=$2`,[institution,campus]);
  if(!active)return {rows,active:false};
  const select=async sql=>(await db.query(sql,[campus])).rows;
  const records={
    ...(active.academics?await academicRecords(db,campus):{}),
    '04':await select(`SELECT application_no AS id, applicant_name AS title,status,intake_year AS intake,revision
      FROM erp_students.application WHERE campus_id=$1`),
    '05':await select(`SELECT s.admission_no AS id,s.full_name AS title,s.status,s.email,s.mobile,s.revision,s.admission_date::text AS "admissionDate",
        s.guardian_name AS "guardianName",s.guardian_mobile AS "guardianMobile",p.name AS programme,a.application_no AS application
      FROM erp_students.student s JOIN erp_academics.program p ON p.id=s.program_id
      LEFT JOIN erp_students.application a ON a.id=s.application_id WHERE s.campus_id=$1`),
    '12':await select(`SELECT i.invoice_no AS id,COALESCE(i.title,i.invoice_no) AS title,i.status,i.revision,
        i.due_date::text AS "dueOn",i.total_charges_paise AS gross,i.total_credits_paise AS credits,
        COALESCE((SELECT jsonb_agg(jsonb_build_object('id',l.legacy_id,'kind',l.kind,'category',l.category,
          'label',l.label,'amountInPaise',l.amount_paise::text) ORDER BY l.kind,l.legacy_id)
          FROM erp_finance.imported_invoice_line l WHERE l.campus_id=i.campus_id AND l.invoice_id=i.id),'[]'::jsonb) AS "invoiceLines",
        s.admission_no AS student FROM erp_finance.invoice i JOIN erp_students.student s ON s.id=i.student_id
      WHERE i.campus_id=$1`),
    '13':await select(`SELECT r.receipt_no AS id,COALESCE(r.title,r.receipt_no) AS title,r.status,r.method,r.reference_no AS reference,
        r.amount_paise AS amount,r.paid_on::text AS date,i.invoice_no AS invoice
      FROM erp_finance.receipt r JOIN erp_finance.invoice i ON i.id=r.invoice_id WHERE r.campus_id=$1`)
  };
  const legacy=new Map(rows.filter(row=>row.kind==='record').map(row=>[row.module+':'+row.data.id,row.data]));
  const projections={
    '04':r=>({...r,intake:String(r.intake),status:applications[r.status]??r.status}),
    '05':({application,...r})=>({...r}),
    '12':({gross,credits,student,invoiceLines,...r})=>({...r,links:[student],amountInPaise:paise(gross)-paise(credits),
      invoiceLines:invoiceLines.map(line=>({...line,amountInPaise:paise(line.amountInPaise)})),
      grossInPaise:paise(gross),status:paise(gross)===0?'Unbilled':invoiceStatuses[r.status]??r.status}),
    '13':({amount,invoice,...r})=>({...r,links:[invoice],amountInPaise:paise(amount),revision:1})
  };
  const replacements=Object.entries(records).flatMap(([module,list])=>list.map(r=>{
    const prior=legacy.get(module+':'+r.id);
    const links=module==='05'?[...new Set([...(prior?.links??[]).filter(id=>!legacy.has('04:'+id)),...(r.application?[r.application]:[])])]:prior?.links??[];
    return {module,kind:'record',data:{links,...(projections[module]?.(r)??r)}};
  }));
  const byKey=new Map(replacements.map(row=>[row.module+':'+row.data.id,row]));
  const merged=[];
  for(const row of rows){
    if(row.kind!=='record'||!Object.hasOwn(records,row.module)){
      merged.push(row);
      continue;
    }
    const key=row.module+':'+row.data.id;
    if(byKey.has(key)){merged.push(byKey.get(key));byKey.delete(key)}
  }
  return {rows:[...merged,...byKey.values()],active:true,academics:active.academics};
}
