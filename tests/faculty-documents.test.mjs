import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createApp} from '../server.mjs';

test('local student files and existing Module 14 staff share scoped records and review workflows',async t=>{
  const password='Synthetic HR QA test password';
  const app=createApp(':memory:',{accessFile:':memory:',bootstrapPassword:password});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const url='http://127.0.0.1:'+app.address().port+'/api/access/';
  async function request(route,cookie,body,expected=200){
    const response=await fetch(url+route,{headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{method:'POST',body:JSON.stringify(body)}:{})});
    if(response.headers.get('Content-Disposition')){
      assert.equal(response.status,expected);
      return response;
    }
    const data=await response.json();
    assert.equal(response.status,expected,route+' '+JSON.stringify(data));
    return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  async function login(username){
    const {data:{challenge}}=await request('login',null,{username,password});
    return (await request('verify',null,{challenge,code:'112233'})).cookie;
  }
  const admin=await login('AD10001');
  async function makeUser(username,permissions){
    await request('roles',admin,{name:username,permissions});
    await request('signup',null,{username,password},202);
    const {data:{users,roles}}=await request('manage',admin);
    const {id}=users.find(user=>user.username===username);
    await request('assign',admin,{id,roleIds:[roles.find(role=>role.name===username).id]});
    await request('status',admin,{id,status:'active'});
    return {id,cookie:await login(username)};
  }
  const teacher=await makeUser('hr-qa-teacher',['attendance.read','hr.self']);
  const approver=await makeUser('hr-qa-reviewer',['hr.leave.review','hr.payroll.approve']);
  const accounts=await makeUser('hr-qa-accounts',['hr.payroll.pay']);
  const registrar=await makeUser('hr-qa-registrar',['student.documents.write']);
  const {data:{modules,snapshot}}=await request('snapshot',admin);
  assert.equal(modules.length,23);
  const [faculty,otherFaculty]=snapshot.modules['14'].records;
  const [student,otherStudent]=snapshot.modules['05'].records;
  assert.ok(otherFaculty&&otherStudent);
  await request('record-scope',admin,{id:registrar.id,studentIds:[student.id],sectionIds:[]});
  const bytes=Buffer.from('%PDF-1.7\nSynthetic QA document\n%%EOF');
  const studentFiles='person-documents?kind=student&owner='+student.id;
  const facultyFiles='person-documents?kind=faculty&owner='+faculty.id;
  const file={category:'birth',label:'Synthetic birth certificate',content:bytes.toString('base64')};
  await request(studentFiles,teacher.cookie,undefined,403);
  await request(studentFiles,registrar.cookie,{...file,content:Buffer.from('invalid content').toString('base64')},400);
  const {data:{id:fileId}}=await request(studentFiles,registrar.cookie,file,201);
  assert.equal((await request(studentFiles,registrar.cookie,file,201)).data.id,fileId);
  await request('person-documents?kind=student&owner='+otherStudent.id,registrar.cookie,undefined,403);
  await request('person-document/'+fileId,teacher.cookie,undefined,404);
  const fileResponse=await request('person-document/'+fileId,admin);
  assert.equal(fileResponse.headers.get('cache-control'),'private, no-store');
  assert.match(fileResponse.headers.get('content-disposition'),/^attachment/);
  assert.deepEqual(Buffer.from(await fileResponse.arrayBuffer()),bytes);
  await request('person-document/'+fileId,admin,{status:'Rejected',revision:1},400);
  await request('person-document/'+fileId,admin,{status:'Rejected',revision:1,note:'QA replacement required'});
  await request(studentFiles,registrar.cookie,{...file,replaceId:fileId,revision:2,content:Buffer.from('%PDF-1.7\nReplacement\n%%EOF').toString('base64')},201);
  const {data:documents}=await request(studentFiles,admin);
  assert.deepEqual(documents.rows.map(row=>row.status),['Submitted','Superseded']);
  assert.ok(documents.history.some(event=>event.action==='Rejected'));
  assert.ok(documents.rows.every(row=>!Object.hasOwn(row,'content')));
  await request('person-document/'+documents.rows[0].id,admin,{status:'Verified',revision:1});

  const staff={facultyId:faculty.id,revision:0,workEmail:'staff@example.test',mobile:'+919876543210',
    employeeCode:'FAC-QA-001',department:'Science',joinedOn:'2025-06-01',employmentType:'Permanent',status:'Active',
    accountId:teacher.id,annualLeave:24,details:{highestQualification:'M.Sc.',joiningNotes:'Private HR note'}};
  await request('hr-profile',teacher.cookie,staff,403);
  await request('hr-profile',admin,{...staff,accountId:registrar.id},400);
  await request('hr-profile',admin,{...staff,mobile:'1234'},400);
  await request('hr-profile',admin,staff);
  await request('hr-profile',admin,staff,409);
  await request('faculty-hr?id='+otherFaculty.id,teacher.cookie,undefined,403);
  const {data:own}=await request('faculty-hr?id='+faculty.id,teacher.cookie);
  assert.equal(own.profile.employee_code,'FAC-QA-001');
  assert.equal(own.profile.details.joiningNotes,undefined);
  await request(facultyFiles,teacher.cookie,{...file,category:'appointment'},403);
  await request(facultyFiles,admin,{...file,category:'appointment',label:'Synthetic appointment letter'},201);
  assert.equal((await request(facultyFiles,teacher.cookie)).data.rows.length,1);
  await request(facultyFiles,accounts.cookie,undefined,403);
  const punch={facultyId:faculty.id,day:'2025-06-13',status:'Late',revision:0};
  await request('hr-attendance',admin,punch);
  await request('hr-attendance',admin,{...punch,status:'Present'},409);
  await request('hr-attendance',admin,{...punch,status:'Present',revision:1},400);
  await request('hr-attendance',admin,{...punch,status:'Present',revision:1,reason:'Reviewed sign-in sheet'});
  const leave={facultyId:faculty.id,kind:'Casual',startsOn:'2025-06-16',endsOn:'2025-06-17',reason:'Synthetic leave'};
  const {data:{id:leaveId}}=await request('hr-leave',teacher.cookie,leave,201);
  await request('hr-leave',teacher.cookie,leave,409);
  const decision={facultyId:faculty.id,leaveId,revision:1,status:'Approved',reason:'Approved for demo'};
  await request('hr-leave-decision',teacher.cookie,decision,403);
  await request('hr-leave-decision',approver.cookie,decision);
  await request('hr-attendance',admin,{...punch,day:'2025-06-16'},409);
  const payroll={facultyId:faculty.id,period:'2025-06',basicInPaise:4800000,allowanceInPaise:500000,deductionInPaise:230000};
  await request('hr-salary',teacher.cookie,{...payroll,requestId:randomUUID()},403);
  const {data:slip}=await request('hr-salary',admin,{...payroll,requestId:randomUUID()});
  const move={facultyId:faculty.id,id:slip.id,revision:1};
  await request('hr-salary',admin,{...move,requestId:randomUUID()},403);
  await request('hr-salary',approver.cookie,{...move,requestId:randomUUID()});
  await request('hr-salary',approver.cookie,{...move,revision:2,requestId:randomUUID()});
  const detail='faculty-hr?id='+faculty.id+'&month=2025-06';
  assert.equal((await request(detail,teacher.cookie)).data.salary.length,0);
  const payment={facultyId:faculty.id,documentId:slip.id,reference:'SYNTHETIC-HR-QA',paidOn:'2025-06-30'};
  await request('hr-salary-payment',admin,payment,403);
  await request('hr-salary-payment',accounts.cookie,payment);
  await request('hr-salary-payment',accounts.cookie,payment);
  const {data:final}=await request(detail,teacher.cookie);
  assert.equal(final.summary.Present,1);
  assert.equal(final.summary['Approved leave'],2);
  assert.equal(final.salary[0].netInPaise,5070000);
  assert.equal(final.salary[0].payment.payment_ref,payment.reference);
  const {data:office}=await request('office',admin);
  assert.equal(office.documents['14'].find(doc=>doc.id===slip.id).status,'Posted');
  assert.deepEqual(office.journal.find(row=>row.source==='PAY-'+slip.id).lines,[
    {account:'Salary payable',debit:5070000,credit:0},{account:'Bank',debit:0,credit:5070000}
  ]);
});
