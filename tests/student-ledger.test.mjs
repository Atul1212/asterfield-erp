import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createStudentLedger} from '../student-ledger.mjs';

test('student profile and fee ledger reconcile charges, payments and remaining balance',()=>{
  const db=new DatabaseSync(':memory:');
  const ledger=createStudentLedger(db);
  const seeded=ledger.detail('AST-24041');
  assert.equal(seeded.totals.charged,2000000);
  assert.equal(seeded.totals.paid,750000);
  assert.equal(seeded.totals.balance,1250000);
  assert.equal(seeded.invoices[0].charges.length,3);
  assert.equal(seeded.invoices[0].payments[0].method,'Not recorded');
  assert.equal(ledger.snapshot().modules['05'].records[0].id,'AST-24041');
  assert.throws(()=>ledger.saveStudent({id:'AST-24041',revision:99},1),/Check student/);
  const profile=seeded.profile;
  ledger.saveStudent({id:profile.id,revision:profile.revision,name:profile.name,email:profile.email,mobile:profile.mobile,
    status:profile.status,campus:profile.campus,department:'Computer Science',programme:'B.Tech Computer Science',
    guardianName:'Sample Guardian',guardianMobile:'+919123456789'},1);
  assert.equal(ledger.detail(profile.id).profile.department,'Computer Science');
  assert.throws(()=>ledger.saveStudent({id:profile.id,revision:profile.revision,name:profile.name,email:profile.email,mobile:profile.mobile,
    status:profile.status,campus:profile.campus},1),/changed/);
  const invoice=ledger.createInvoice({studentId:profile.id,title:'Laboratory fee',dueOn:'2027-06-30'});
  ledger.addCharge({invoiceId:invoice.id,category:'Laboratory',label:'Equipment access',amountPaise:125000});
  ledger.addCharge({invoiceId:invoice.id,category:'Materials',label:'Lab materials',amountPaise:25000});
  assert.equal(ledger.detail(profile.id).totals.charged,2150000);
  assert.throws(()=>ledger.postPayment({invoiceId:invoice.id,amountPaise:150001,method:'UPI',reference:'TX-1',paidOn:'2026-11-20'}),/exceeds/);
  ledger.postPayment({invoiceId:invoice.id,amountPaise:100000,method:'UPI',reference:'TX-1',paidOn:'2026-11-20'});
  assert.throws(()=>ledger.postPayment({invoiceId:invoice.id,amountPaise:10000,method:'UPI',reference:'TX-1',paidOn:'2026-11-20'}),/already recorded/);
  ledger.postPayment({invoiceId:invoice.id,amountPaise:50000,method:'Bank transfer',reference:'NEFT-2',paidOn:'2026-11-21'});
  const final=ledger.detail(profile.id);
  assert.equal(final.totals.charged,2150000);
  assert.equal(final.totals.paid,900000);
  assert.equal(final.totals.balance,1250000);
  assert.equal(final.invoices.at(-1).status,'Settled');
  assert.equal(ledger.snapshot().modules['13'].records.length,6);
  db.close();
});
