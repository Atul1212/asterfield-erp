import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {schoolRecords,schoolYear} from './school-records.mjs';
import {schoolAcademics} from './school-academics.mjs';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/campus-demo.json',import.meta.url),'utf8'));
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  !Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const text=(value,max)=>typeof value==='string'?value.trim().slice(0,max+1):'';
const positive=value=>Number.isSafeInteger(value)&&value>0&&value<=100000000000;
const transaction=(db,work)=>{
  db.exec('BEGIN IMMEDIATE');
  try{const result=work();db.exec('COMMIT');return result;}
  catch(error){db.exec('ROLLBACK');throw error;}
};

export function createStudentLedger(db){
  db.exec(`CREATE TABLE IF NOT EXISTS student_record (
    id TEXT PRIMARY KEY, login_id TEXT, name TEXT NOT NULL, email TEXT NOT NULL,
    mobile TEXT NOT NULL, status TEXT NOT NULL, campus TEXT NOT NULL DEFAULT 'Main campus',
    department TEXT NOT NULL DEFAULT '', programme TEXT NOT NULL DEFAULT '',
    admission_date TEXT, guardian_name TEXT NOT NULL DEFAULT '',guardian_mobile TEXT NOT NULL DEFAULT '',
    links_json TEXT NOT NULL DEFAULT '[]',revision INTEGER NOT NULL DEFAULT 1,
    updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS student_change (
    id INTEGER PRIMARY KEY, student_id TEXT NOT NULL REFERENCES student_record(id),
    actor_id INTEGER NOT NULL, before_json TEXT, after_json TEXT NOT NULL,
    created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS fee_invoice (
    id TEXT PRIMARY KEY,student_id TEXT NOT NULL REFERENCES student_record(id),
    title TEXT NOT NULL,due_on TEXT NOT NULL,issued TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS fee_charge (
    id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL REFERENCES fee_invoice(id),
    category TEXT NOT NULL,label TEXT NOT NULL,amount_paise INTEGER NOT NULL CHECK(amount_paise>0),
    created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS fee_credit (id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL REFERENCES fee_invoice(id),label TEXT NOT NULL,amount_paise INTEGER NOT NULL CHECK(amount_paise>0));
  CREATE TABLE IF NOT EXISTS fee_payment (
    id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL REFERENCES fee_invoice(id),
    amount_paise INTEGER NOT NULL CHECK(amount_paise>0),
    method TEXT NOT NULL,reference TEXT NOT NULL,paid_on TEXT NOT NULL,
    created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(method,reference)
  );`);
  transaction(db,()=>{
    for(const row of fixture.modules['05'].records){
      db.prepare('INSERT OR IGNORE INTO student_record (id,login_id,name,email,mobile,status,department,links_json) VALUES (?,?,?,?,?,?,?,?)')
        .run(row.id,row.links.find(id=>id.startsWith('STU'))||null,row.title,row.email,row.mobile,row.status,'Computing',JSON.stringify(row.links));
    }
    for(const bill of fixture.modules['12'].records){
      const studentId=bill.links[0];
      db.prepare('INSERT OR IGNORE INTO fee_invoice(id,student_id,title,due_on) VALUES (?,?,?,?)')
        .run(bill.id,studentId,bill.title,bill.dueOn);
      const split=Math.floor(bill.amountInPaise*70/100);
      const facilities=Math.floor(bill.amountInPaise*20/100);
      for(const [id,category,label,amount] of [
        [bill.id+'-TU','Tuition','Tuition fee · illustrative demo allocation',split],
        [bill.id+'-FA','Facilities','Campus facilities · illustrative demo allocation',facilities],
        [bill.id+'-SV','Student services','Student services · illustrative demo allocation',bill.amountInPaise-split-facilities]
      ])db.prepare('INSERT OR IGNORE INTO fee_charge(id,invoice_id,category,label,amount_paise) VALUES (?,?,?,?,?)')
        .run(id,bill.id,category,label,amount);
    }
    for(const receipt of fixture.modules['13'].records)
      db.prepare('INSERT OR IGNORE INTO fee_payment(id,invoice_id,amount_paise,method,reference,paid_on) VALUES (?,?,?,?,?,?)')
        .run(receipt.id,receipt.links[0],receipt.amountInPaise,'Not recorded','demo-'+receipt.id,receipt.date);
  });
  const school=schoolRecords(db);
  const academics=schoolAcademics(db,school);
  db.exec('CREATE TABLE IF NOT EXISTS school_seed (key TEXT PRIMARY KEY)');
  transaction(db,()=>{
    if(!db.prepare("INSERT OR IGNORE INTO school_seed VALUES ('example-class-roster-v1')").run().changes)return;
    const year=schoolYear();
    const section=school.sections().find(s=>s.year===year&&s.campus==='Main campus'&&s.grade==='8'&&s.section==='A');
    for(const [index,row] of fixture.modules['05'].records.filter(r=>r.status==='Enrolled').slice(0,4).entries()){
      const saved=db.prepare('SELECT email,campus FROM student_record WHERE id=?').get(row.id);
      if(saved?.email===row.email&&saved.campus==='Main campus')
        school.assign(row.id,{schoolSection:section.id,rollNumber:index+1},saved.campus);
    }
  });
  const student=id=>db.prepare('SELECT * FROM student_record WHERE id=?').get(id);
  const invoice=id=>db.prepare('SELECT * FROM fee_invoice WHERE id=?').get(id);
  const charges=id=>db.prepare('SELECT * FROM fee_charge WHERE invoice_id=? ORDER BY created,id').all(id);
  const payments=id=>db.prepare('SELECT * FROM fee_payment WHERE invoice_id=? ORDER BY paid_on,id').all(id);
  const total=rows=>rows.reduce((sum,row)=>sum+row.amount_paise,0);
  const invoiceDetail=row=>{
    const lines=charges(row.id),received=payments(row.id),credits=db.prepare('SELECT * FROM fee_credit WHERE invoice_id=? ORDER BY id').all(row.id),charged=total(lines)-total(credits),paid=total(received);
    return {...row,charges:lines,credits,payments:received,charged,paid,balance:charged-paid,status:!lines.length?'Unbilled':paid>=charged?'Settled':paid?'Part paid':'Unpaid'};
  };
  const uuid=prefix=>prefix+'-'+randomBytes(6).toString('hex').toUpperCase();
  function detail(id){
    const profile=student(id);
    if(!profile)fail(404,'Student not found.');
    const invoices=db.prepare('SELECT * FROM fee_invoice WHERE student_id=? ORDER BY due_on,id').all(id).map(invoiceDetail);
    return {profile,invoices,sections:school.sections(),enrolments:school.enrolments(id),attendance:school.attendance(id),
      academics:academics.student(id),admissionReference:school.admissionReference(id),
      totals:invoices.reduce((a,r)=>({charged:a.charged+r.charged,paid:a.paid+r.paid,balance:a.balance+r.balance}),{charged:0,paid:0,balance:0}),
      history:db.prepare('SELECT * FROM student_change WHERE student_id=? ORDER BY id DESC').all(id)};
  }
  function snapshot(){
    const data=structuredClone(fixture);
    data.modules['05'].records=db.prepare('SELECT * FROM student_record ORDER BY rowid').all().map(row=>({
      id:row.id,title:row.name,status:row.status,email:row.email,mobile:row.mobile,links:JSON.parse(row.links_json)
    }));
    const invoices=db.prepare('SELECT * FROM fee_invoice ORDER BY id').all().map(invoiceDetail);
    data.modules['12'].records=invoices.map(row=>({id:row.id,title:row.title,status:row.status,
      amountInPaise:row.charged,dueOn:row.due_on,links:[row.student_id]}));
    data.modules['13'].records=invoices.flatMap(row=>row.payments.map(p=>({
      id:p.id,title:row.title+' · payment',status:'Posted',amountInPaise:p.amount_paise,date:p.paid_on,method:p.method,reference:p.reference,links:[row.id]
    })));
    return data;
  }
  function saveStudent(body,actor){
    const name=text(body.name,80),email=text(body.email,160),mobile=text(body.mobile,13),status=body.status;
    const campus=text(body.campus,80),department=text(body.department,80),programme=text(body.programme,120);
    const guardianName=text(body.guardianName,80),guardianMobile=text(body.guardianMobile,13);
    if(name.length<2||name.length>80||!/^\S+@\S+\.\S+$/.test(email)||email.length>160||
      !/^\+91[0-9]{10}$/.test(mobile)||!['Pending','Enrolled','Leave','Withdrawn','Graduated'].includes(status)||
      !campus||campus.length>80||department.length>80||programme.length>120||
      guardianName.length>80||(guardianMobile&&!/^\+91[0-9]{10}$/.test(guardianMobile))||
      (body.admissionDate&&!date(body.admissionDate)))fail(400,'Check student name, email, +91 mobile and profile fields.');
    return transaction(db,()=>{
      const previous=body.id?student(body.id):null;
      if(body.id&&!previous)fail(404,'Student not found.');
      if(previous&&body.revision!==previous.revision)fail(409,'Student profile changed. Refresh and try again.');
      const id=previous?.id||uuid('AST');
      const values=[name,email,mobile,status,campus,department,programme,body.admissionDate||null,guardianName,guardianMobile];
      if(previous)db.prepare('UPDATE student_record SET name=?,email=?,mobile=?,status=?,campus=?,department=?,programme=?,admission_date=?,guardian_name=?,guardian_mobile=?,revision=revision+1,updated=CURRENT_TIMESTAMP WHERE id=?').run(...values,id);
      else db.prepare('INSERT INTO student_record(id,name,email,mobile,status,campus,department,programme,admission_date,guardian_name,guardian_mobile) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id,...values);
      if(!body.schoolSection&&previous&&previous.campus.toLowerCase()!==campus.toLowerCase()&&school.enrolments(id).length)
        fail(409,'Choose a section at the new campus.');
      school.assign(id,body,campus);
      if(!previous&&body.admissionReference)school.linkAdmission(body.admissionReference,id);
      const current=student(id);
      db.prepare('INSERT INTO student_change(student_id,actor_id,before_json,after_json) VALUES (?,?,?,?)')
        .run(id,actor,previous?JSON.stringify(previous):null,JSON.stringify({...current,enrolments:school.enrolments(id)}));
      return {id,revision:current.revision};
    });
  }
  function createInvoice(body){
    const title=text(body.title,120);
    if(!student(body.studentId))fail(404,'Student not found.');
    if(!title||title.length>120||!date(body.dueOn))fail(400,'Enter a title and valid due date.');
    return transaction(db,()=>{
      const id=uuid('BILL');
      db.prepare('INSERT INTO fee_invoice(id,student_id,title,due_on) VALUES (?,?,?,?)')
        .run(id,body.studentId,title,body.dueOn);
      return {id};
    });
  }
  function addCharge(body){
    const bill=invoice(body.invoiceId),category=text(body.category,60),label=text(body.label,120);
    if(!bill)fail(404,'Invoice not found.');
    if(!category||category.length>60||!label||label.length>120||!positive(body.amountPaise))
      fail(400,'Enter a category, description and positive amount.');
    return transaction(db,()=>{
      const id=uuid('CHG');
      db.prepare('INSERT INTO fee_charge(id,invoice_id,category,label,amount_paise) VALUES (?,?,?,?,?)')
        .run(id,bill.id,category,label,body.amountPaise);
      return {id};
    });
  }
  function postPayment(body){
    const bill=invoice(body.invoiceId),method=body.method,reference=text(body.reference,80);
    if(!bill)fail(404,'Invoice not found.');
    if(!['UPI','Bank transfer','Card','Cash','Cheque'].includes(method)||!reference||reference.length>80||
      !date(body.paidOn)||!positive(body.amountPaise))fail(400,'Enter a valid payment mode, reference, date and amount.');
    return transaction(db,()=>{
      const balance=invoiceDetail(bill).balance;
      if(body.amountPaise>balance)fail(409,'Payment exceeds the outstanding balance.');
      const id=uuid('RCPT');
      try{db.prepare('INSERT INTO fee_payment(id,invoice_id,amount_paise,method,reference,paid_on) VALUES (?,?,?,?,?,?)')
        .run(id,bill.id,body.amountPaise,method,reference,body.paidOn);}
      catch(error){if(error.code==='ERR_SQLITE_ERROR')fail(409,'This payment reference was already recorded.');throw error;}
      return {id};
    });
  }
  return {school,academics,list:()=>db.prepare('SELECT id,name,status,campus,department,programme FROM student_record ORDER BY name').all()
    .map(row=>({...row,enrolment:school.enrolments(row.id)[0]??null})),
    detail,snapshot,saveStudent,createInvoice,addCharge,postPayment};
}
