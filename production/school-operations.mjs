export async function changeService(db,campus,body,id,{date,required,fail}){
  const [service,action]=body.action.split('-');
  if(action==='close'){
    if(!date(body.closedOn))fail(400,'Enter a valid closing date.');
    const result=await db.query(`UPDATE erp_school.student_service SET closed_on=$5
      WHERE campus_id=$1 AND id=$2 AND student_id=$3 AND service=$4 AND closed_on IS NULL AND started_on<=$5 RETURNING id`,
    [campus,body.id,body.studentId,service,body.closedOn]);
    if(!result.rowCount)fail(409,'Open assignment unavailable or closing date is invalid.');
    return body.id;
  }
  if(!date(body.startedOn)||service==='library'&&(!date(body.dueOn)||body.dueOn<body.startedOn))
    fail(400,'Check assignment and due dates.');
  const result=await db.query(`INSERT INTO erp_school.student_service(campus_id,id,student_id,service,reference,label,started_on,due_on)
    SELECT campus_id,$3,id,$4,$5,$6,$7,$8 FROM erp_school.student WHERE campus_id=$1 AND id=$2 AND status='Enrolled' RETURNING id`,
  [campus,body.studentId,id,service,required(body.reference,80,'copy or route reference'),required(body.label,120,'book or route name'),
    body.startedOn,service==='library'?body.dueOn:null]);
  if(!result.rowCount)fail(404,'Enrolled student unavailable.');
  return id;
}

export async function storeDocument(db,campus,body,id,{required,fail}){
  const student=body.action==='document-student';
  const owner=required(student?body.studentId:body.facultyId,100,'document owner');
  const label=required(body.label,100,'document label');
  const bytes=typeof body.content==='string'?Buffer.from(body.content,'base64'):Buffer.alloc(0);
  if(bytes.length<8||bytes.length>2097152||!bytes.subarray(0,5).equals(Buffer.from('%PDF-'))||
    !bytes.subarray(-1024).includes(Buffer.from('%%EOF'))||bytes.toString('base64')!==body.content)
    fail(400,'Choose a PDF file up to 2 MB.');
  const table=student?'student':'faculty_profile';
  if(!(await db.query('SELECT 1 FROM erp_school.'+table+' WHERE campus_id=$1 AND id=$2',[campus,owner])).rowCount)
    fail(404,'Document owner unavailable.');
  await db.query('INSERT INTO erp_school.document(campus_id,id,student_id,faculty_id,label,bytes) VALUES($1,$2,$3,$4,$5,$6)',
    [campus,id,student?owner:null,student?null:owner,label,bytes]);
  return id;
}

export async function processReceipt(db,campus,body,id,{date,integer,required,fail}){
  const find=async(sql,args)=>(await db.query(sql,args)).rows[0];
  if(!await find('SELECT 1 FROM erp_school.invoice WHERE campus_id=$1 AND id=$2 FOR UPDATE',[campus,body.invoiceId]))
    fail(404,'Invoice unavailable.');
  const payment=await find(`SELECT p.*,p.paid_on::text AS paid_date,r.statement_ref,r.settled_on::text,
    COALESCE((SELECT SUM(amount_paise) FROM erp_school.payment_refund f WHERE f.campus_id=p.campus_id AND f.payment_id=p.id),0) AS refunded
    FROM erp_school.payment p LEFT JOIN erp_school.payment_reconciliation r ON r.campus_id=p.campus_id AND r.payment_id=p.id
    WHERE p.campus_id=$1 AND p.id=$2 AND p.invoice_id=$3`,[campus,body.paymentId,body.invoiceId]);
  if(!payment)fail(404,'Receipt unavailable.');
  if(!integer(body.amountPaise,1,100000000000)||!date(body.processedOn)||body.processedOn<payment.paid_date)
    fail(400,'Enter a valid amount and processing date on or after payment.');
  const amount=BigInt(body.amountPaise);
  if(body.action==='reconcile'){
    if(!['UPI','Bank transfer','Card','Cheque'].includes(payment.method)||amount!==BigInt(payment.amount_paise)||
      required(body.paymentReference,100,'receipt reference')!==payment.reference)
      fail(409,'Statement data must match the non-cash receipt amount and reference.');
    if(payment.statement_ref)fail(409,'Receipt is already reconciled.');
    await db.query('INSERT INTO erp_school.payment_reconciliation VALUES($1,$2,$3,$4)',
      [campus,payment.id,required(body.reference,100,'statement reference'),body.processedOn]);
    return payment.id;
  }
  if(payment.method!=='Cash'&&(!payment.settled_on||body.processedOn<payment.settled_on))
    fail(409,'Reconcile this receipt before recording a returned payment.');
  if(amount+BigInt(payment.refunded)>BigInt(payment.amount_paise))fail(409,'Refund exceeds the remaining refundable amount.');
  await db.query('INSERT INTO erp_school.payment_refund VALUES($1,$2,$3,$4,$5,$6,$7)',
    [campus,id,payment.id,body.amountPaise,required(body.reference,100,'refund reference'),body.processedOn,required(body.reason,300,'refund reason')]);
  return id;
}
