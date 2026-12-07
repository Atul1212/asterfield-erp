// Each amount is in paise. An entry is identified by the transaction that produced it.
export function demoJournal(state,salaryPayments=[]){
  const fees=state.snapshot.modules['12'].records,receipts=state.snapshot.modules['13'].records;
  const rows=[];
  const add=(source,description,lines)=>rows.push({source,description,lines});
  const line=(account,debit,credit)=>({account,debit,credit});
  const imported=new Set(fees.filter(fee=>fee.invoiceLines?.length).map(fee=>fee.id));
  const grants=state.documents['12'].filter(d=>d.status==='Granted'&&!imported.has(d.recordId));
  for(const fee of fees){
    const gross=fee.grossInPaise??fee.amountInPaise+grants.filter(d=>d.recordId===fee.id).reduce((n,d)=>n+d.amountInPaise,0);
    add(fee.id,fee.title,[line('Student receivable',gross,0),line('Fee income',0,gross)]);
    for(const credit of fee.invoiceLines?.filter(l=>l.kind==='credit')??[])
      add(credit.id,credit.label,[line('Scholarship expense',credit.amountInPaise,0),line('Student receivable',0,credit.amountInPaise)]);
  }
  for(const r of receipts.filter(r=>r.status==='Posted')){
    add(r.id,r.title,[line('Collections clearing',r.amountInPaise,0),line('Student receivable',0,r.amountInPaise)]);
  }
  for(const d of grants)add(d.id,d.award,[line('Scholarship expense',d.amountInPaise,0),line('Student receivable',0,d.amountInPaise)]);
  const payments=new Map(salaryPayments.map(payment=>[payment.document_id,payment]));
  for(const d of state.documents['14'].filter(d=>d.status==='Posted')){
    add(d.id,'Payroll · '+d.period,d.journal.map(l=>line(l.account,l.debit??0,l.credit??0)));
    const payment=payments.get(d.id);
    if(payment)add('PAY-'+d.id,'Salary paid · '+payment.paid_on,[line('Salary payable',d.netInPaise,0),line('Bank',0,d.netInPaise)]);
  }
  for(const d of state.documents['18'].filter(d=>d.status==='Received'))add(d.id,d.supplier,[line('Equipment received',d.totalInPaise,0),line('Supplier payable',0,d.totalInPaise)]);
  return rows;
}
