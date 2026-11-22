function sum(lines){
  return lines.reduce((total,line)=>{
    if(!Number.isSafeInteger(line.amount_paise)||line.amount_paise<=0||!Number.isSafeInteger(total+line.amount_paise))
      throw Error('Invalid legacy fee amount.');
    return total+line.amount_paise;
  },0);
}

export async function sqliteCutoverSource(db,batchId,counts){
  const {rows}=await db.query('SELECT source_table,source_key,payload FROM erp_cutover.source_row WHERE batch_id=$1 ORDER BY source_table,source_key',[batchId]);
  const table=name=>{
    const selected=rows.filter(row=>row.source_table===name);
    if(selected.length!==counts[name])throw Error('Incomplete SQLite snapshot for '+name);
    return selected;
  };
  const native=(name,module,convert,kind='record')=>table(name).map(({source_key,payload:r})=>({
    source_key,source_table:name,payload:{id:r.id,module,kind,payload:convert(r)}
  }));
  const charges=table('fee_charge').map(row=>row.payload),credits=table('fee_credit').map(row=>row.payload);
  const office=table('office_entry').map(row=>({...row,payload:{...row.payload,payload:JSON.parse(row.payload.payload)}}));
  const enquiryStatus={New:'New',Reviewing:'Under review',Contacted:'Under review',Closed:'Legacy closed'};
  return {
    lines:[...charges.map(row=>({...row,kind:'charge'})),...credits.map(row=>({...row,kind:'credit'}))],
    attendance:table('attendance'),
    office,
    rows:[
      ...office.filter(({payload:r})=>!['05','12','13'].includes(r.module)||r.kind!=='record'&&(r.module!=='12'||r.payload.status!=='Granted')),
      ...native('enquiry','04',r=>({title:r.name,email:r.email,status:enquiryStatus[r.status],links:[]})),
      ...native('student_record','05',r=>({title:r.name,email:r.email,mobile:r.mobile,status:r.status,
        guardianName:r.guardian_name,guardianMobile:r.guardian_mobile,admissionDate:r.admission_date,
        revision:r.revision,links:JSON.parse(r.links_json)})),
      ...native('fee_invoice','12',r=>({title:r.title,dueOn:r.due_on,links:[r.student_id],
        amountInPaise:sum(charges.filter(c=>c.invoice_id===r.id))-sum(credits.filter(c=>c.invoice_id===r.id))})),
      ...native('fee_credit','12',r=>({status:'Granted',recordId:r.invoice_id,amountInPaise:r.amount_paise}),'document'),
      ...native('fee_payment','13',r=>({title:r.reference,method:r.method,reference:r.reference,date:r.paid_on,
        status:'Posted',amountInPaise:r.amount_paise,links:[r.invoice_id]}))
    ]
  };
}
