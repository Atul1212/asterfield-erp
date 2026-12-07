import {randomUUID} from 'node:crypto';
import {validateProfileDetails} from './production/school-profiles.mjs';
import {facultyGroups,employmentTypes,facultyStatuses} from './public/school-profile-fields.mjs';

const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const day=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date());
const monthOf=value=>String(value).slice(0,7);
const duration=(start,end)=>(Date.parse(end)-Date.parse(start))/86400000+1;
function text(value,label,max=100,optional=false){
  const trimmed=typeof value==='string'?value.trim():'';
  if((!optional&&!trimmed)||trimmed.length>max)fail(400,'Check '+label+'.');
  return trimmed;
}

export function createFacultyHr(db,atomic,office){
  db.exec(`CREATE TABLE IF NOT EXISTS faculty_hr_profile(
    id TEXT PRIMARY KEY, account_id INTEGER UNIQUE REFERENCES users(id), employee_code TEXT NOT NULL UNIQUE COLLATE NOCASE,
    work_email TEXT NOT NULL, mobile TEXT NOT NULL, department TEXT NOT NULL, joined_on TEXT NOT NULL,
    employment_type TEXT NOT NULL, status TEXT NOT NULL, annual_leave INTEGER NOT NULL CHECK(annual_leave BETWEEN 0 AND 366),
    details TEXT NOT NULL, revision INTEGER NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS faculty_hr_attendance(
    faculty_id TEXT NOT NULL REFERENCES faculty_hr_profile(id), day TEXT NOT NULL, status TEXT NOT NULL,
    revision INTEGER NOT NULL, actor_id INTEGER NOT NULL REFERENCES users(id), PRIMARY KEY(faculty_id,day)
  );
  CREATE TABLE IF NOT EXISTS faculty_hr_attendance_event(
    id INTEGER PRIMARY KEY, faculty_id TEXT NOT NULL, day TEXT NOT NULL, previous TEXT, next TEXT NOT NULL, reason TEXT NOT NULL,
    actor_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(faculty_id,day) REFERENCES faculty_hr_attendance(faculty_id,day)
  );
  CREATE TABLE IF NOT EXISTS faculty_hr_leave(
    id TEXT PRIMARY KEY, faculty_id TEXT NOT NULL REFERENCES faculty_hr_profile(id), kind TEXT NOT NULL,
    starts_on TEXT NOT NULL, ends_on TEXT NOT NULL, days INTEGER NOT NULL CHECK(days>0), reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending', requested_by INTEGER NOT NULL REFERENCES users(id), decided_by INTEGER REFERENCES users(id),
    decision_note TEXT, decided_at TEXT, revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS faculty_hr_pay_receipt(
    document_id TEXT PRIMARY KEY REFERENCES office_entry(id), payment_ref TEXT NOT NULL UNIQUE,
    paid_on TEXT NOT NULL, actor_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`);
  const profile=id=>{
    const record=db.prepare('SELECT * FROM faculty_hr_profile WHERE id=?').get(id);
    return record?{...record,details:JSON.parse(record.details)}:null;
  };
  const own=id=>db.prepare('SELECT id FROM faculty_hr_profile WHERE account_id=?').get(id)?.id;
  const employeeRows=()=>office.snapshot().modules['14'].records;
  function employee(id){
    const item=employeeRows().find(row=>row.id===id);
    if(!item)fail(404,'Employee unavailable.');
    return item;
  }
  const activeProfile=id=>{
    const employeeRecord=employee(id);
    const row=profile(id);
    if(!row)fail(409,'Save the employee HR profile first.');
    if(row.status==='Separated'||employeeRecord.status==='Separated')fail(409,'This employee is separated.');
    return row;
  };
  const leaveFor=id=>db.prepare('SELECT * FROM faculty_hr_leave WHERE faculty_id=? ORDER BY starts_on DESC,id').all(id);
  const paidLeave=(id,year)=>Number(db.prepare(`SELECT COALESCE(SUM(days),0) AS days FROM faculty_hr_leave
    WHERE faculty_id=? AND status='Approved' AND kind<>'Unpaid' AND substr(starts_on,1,4)=?`).get(id,year).days);

  function saveProfile(id,body,actor){
    employee(id);
    const code=text(body.employeeCode,'employee code',24).toUpperCase();
    const mail=text(body.workEmail,'work email',160),mobile=text(body.mobile,'mobile',13);
    const department=text(body.department,'department');
    if(!/^[A-Z0-9][A-Z0-9-]*$/.test(code)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)||!/^\+91[0-9]{10}$/.test(mobile)||
      !day(body.joinedOn)||body.joinedOn>today()||!employmentTypes.includes(body.employmentType)||!facultyStatuses.includes(body.status)||
      !Number.isSafeInteger(body.annualLeave)||body.annualLeave<0||body.annualLeave>366)
      fail(400,'Check employee code, contact, joining date, employment and annual leave allowance.');
    const account=body.accountId??null;
    if(account!==null&&(!Number.isSafeInteger(account)||!db.prepare("SELECT id FROM users WHERE id=? AND status='active' AND super=0").get(account)))
      fail(400,'Choose an active staff account.');
    return atomic(()=>{
      const previous=profile(id);
      if((previous?.revision??0)!==body.revision)fail(409,'Employee profile changed. Reload it.');
      const details=validateProfileDetails({...previous?.details,...validateProfileDetails(body.details,facultyGroups,body.joinedOn)},
        facultyGroups,body.joinedOn);
      if(db.prepare('SELECT id FROM faculty_hr_profile WHERE (employee_code=? OR account_id=?) AND id<>?').get(code,account,id))
        fail(409,'Employee code or login is already linked.');
      if(paidLeave(id,today().slice(0,4))>body.annualLeave)fail(409,'The allowance cannot be less than paid leave already approved this year.');
      const dates=db.prepare(`SELECT MIN(day) AS first FROM (
        SELECT day FROM faculty_hr_attendance WHERE faculty_id=? UNION ALL SELECT starts_on FROM faculty_hr_leave WHERE faculty_id=?)`).get(id,id);
      if(dates.first&&body.joinedOn>dates.first)fail(409,'Joining date cannot follow existing attendance or leave history.');
      db.prepare(`INSERT INTO faculty_hr_profile(id,account_id,employee_code,work_email,mobile,department,joined_on,employment_type,status,annual_leave,details,revision)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET account_id=excluded.account_id,employee_code=excluded.employee_code,
        work_email=excluded.work_email,mobile=excluded.mobile,department=excluded.department,joined_on=excluded.joined_on,
        employment_type=excluded.employment_type,status=excluded.status,annual_leave=excluded.annual_leave,details=excluded.details,
        revision=faculty_hr_profile.revision+1,updated_at=CURRENT_TIMESTAMP`)
        .run(id,account,code,mail,mobile,department,body.joinedOn,body.employmentType,body.status,body.annualLeave,
          JSON.stringify(details));
      db.prepare("INSERT INTO audit(actor,action,target) VALUES (?,'faculty.profile.saved',?)").run(actor,id);
      return {id};
    });
  }
  const attendanceStatuses=['Present','Absent','Late','Half day','Remote'];
  function attendance(id,body,actor){
    const row=activeProfile(id);
    if(!day(body.day)||body.day<row.joined_on||body.day>today()||!attendanceStatuses.includes(body.status))
      fail(400,'Choose a valid work day and attendance status.');
    return atomic(()=>{
      if(db.prepare("SELECT 1 FROM faculty_hr_leave WHERE faculty_id=? AND status='Approved' AND starts_on<=? AND ends_on>=?")
        .get(id,body.day,body.day))fail(409,'Approved leave already covers this date.');
      const old=db.prepare('SELECT status,revision FROM faculty_hr_attendance WHERE faculty_id=? AND day=?').get(id,body.day);
      if((old?.revision??0)!==body.revision)fail(409,'Attendance changed. Reload it.');
      if(old?.status===body.status)return {saved:true};
      const reason=old?text(body.reason,'correction reason',300):'';
      db.prepare(`INSERT INTO faculty_hr_attendance VALUES(?,?,?,1,?) ON CONFLICT(faculty_id,day)
        DO UPDATE SET status=excluded.status,revision=faculty_hr_attendance.revision+1,actor_id=excluded.actor_id`)
        .run(id,body.day,body.status,actor);
      db.prepare(`INSERT INTO faculty_hr_attendance_event(faculty_id,day,previous,next,reason,actor_id)
        VALUES(?,?,?,?,?,?)`).run(id,body.day,old?.status??null,body.status,reason,actor);
      return {saved:true};
    });
  }
  function leave(id,body,actor){
    const row=activeProfile(id);
    const {kind,startsOn,endsOn}=body;
    if(!['Casual','Sick','Earned','Unpaid'].includes(kind)||!day(startsOn)||!day(endsOn)||startsOn<row.joined_on||
      startsOn>endsOn||startsOn.slice(0,4)!==endsOn.slice(0,4)||duration(startsOn,endsOn)>60)
      fail(400,'Choose a leave period of up to 60 days within one calendar year.');
    const reason=text(body.reason,'leave reason',300);
    return atomic(()=>{
      if(db.prepare(`SELECT 1 FROM faculty_hr_leave WHERE faculty_id=? AND status IN ('Pending','Approved') AND starts_on<=? AND ends_on>=?`)
        .get(id,endsOn,startsOn))fail(409,'A pending or approved request overlaps these dates.');
      const entry=randomUUID();
      db.prepare('INSERT INTO faculty_hr_leave(id,faculty_id,kind,starts_on,ends_on,days,reason,requested_by) VALUES(?,?,?,?,?,?,?,?)')
        .run(entry,id,kind,startsOn,endsOn,duration(startsOn,endsOn),reason,actor);
      return {id:entry};
    });
  }
  function decide(id,body,actor,canReview){
    const reason=text(body.reason,'decision reason',300);
    if(!['Approved','Rejected','Cancelled'].includes(body.status))fail(400,'Choose a leave decision.');
    return atomic(()=>{
      const entry=db.prepare('SELECT * FROM faculty_hr_leave WHERE faculty_id=? AND id=?').get(id,body.leaveId);
      if(!entry||entry.revision!==body.revision||entry.status!=='Pending')fail(409,'Leave request changed or is no longer pending.');
      const cancel=body.status==='Cancelled';
      if(cancel?entry.requested_by!==actor&&!canReview:!canReview||entry.requested_by===actor)
        fail(403,'Leave approval requires an authorised reviewer other than the requester.');
      if(body.status==='Approved'){
        const row=activeProfile(id);
        if(entry.kind!=='Unpaid'&&paidLeave(id,entry.starts_on.slice(0,4))+entry.days>row.annual_leave)
          fail(409,'Paid leave exceeds the annual allowance.');
        if(db.prepare("SELECT 1 FROM faculty_hr_attendance WHERE faculty_id=? AND day BETWEEN ? AND ? AND status<>'Absent'")
          .get(id,entry.starts_on,entry.ends_on))fail(409,'The period overlaps recorded work attendance.');
      }
      db.prepare(`UPDATE faculty_hr_leave SET status=?,decision_note=?,decided_by=?,decided_at=CURRENT_TIMESTAMP,revision=revision+1
        WHERE id=?`).run(body.status,reason,actor,entry.id);
      return {id:entry.id};
    });
  }
  function recordSalaryPayment(id,body,actor){
    employee(id);
    const reference=text(body.reference,'bank payment reference');
    if(!day(body.paidOn)||body.paidOn>today())fail(400,'Enter an actual payment date on or before today.');
    return atomic(()=>{
      const doc=office.view().documents['14'].find(row=>row.id===body.documentId&&row.recordId===id);
      if(!doc||doc.status!=='Posted')fail(409,'Post the approved payslip before recording payment.');
      if(body.paidOn<doc.period+'-01')fail(400,'Payment date cannot precede the salary period.');
      if(doc.history.some(h=>h.by==='Account '+actor))
        fail(403,'A different operator must record the salary payment.');
      const existing=db.prepare('SELECT payment_ref,paid_on,actor_id FROM faculty_hr_pay_receipt WHERE document_id=?').get(doc.id);
      if(existing?.payment_ref===reference&&existing.paid_on===body.paidOn&&existing.actor_id===actor)return {id:doc.id};
      if(existing||db.prepare('SELECT 1 FROM faculty_hr_pay_receipt WHERE payment_ref=?').get(reference))
        fail(409,'This payslip or payment reference is already recorded.');
      db.prepare('INSERT INTO faculty_hr_pay_receipt(document_id,payment_ref,paid_on,actor_id) VALUES(?,?,?,?)')
        .run(doc.id,reference,body.paidOn,actor);
      return {id:doc.id};
    });
  }
  function detail(id,month,policy){
    const item=employee(id);
    const record=profile(id);
    if(record&&policy.self&&!policy.manage)for(const field of ['joiningNotes','backgroundCheck','employeeIdProof'])delete record.details[field];
    const period=month??monthOf(today());
    if(!/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(period))fail(400,'Choose a valid month.');
    const rows=record&&(policy.manage||policy.self||policy.leaveReview||policy.payroll)?db.prepare(`SELECT a.day,a.status,a.revision
      FROM faculty_hr_attendance a WHERE a.faculty_id=? AND substr(a.day,1,7)=? AND NOT EXISTS (
        SELECT 1 FROM faculty_hr_leave l WHERE l.faculty_id=a.faculty_id AND l.status='Approved' AND a.day BETWEEN l.starts_on AND l.ends_on
      ) ORDER BY a.day DESC`).all(id,period):[];
    const leaves=record&&(policy.manage||policy.self||policy.leaveReview)?leaveFor(id):[];
    const salary=policy.payroll||policy.self?office.view().documents['14'].filter(d=>d.recordId===id&&d.period===period)
      .map(d=>({...d,payment:db.prepare('SELECT paid_on,payment_ref FROM faculty_hr_pay_receipt WHERE document_id=?').get(d.id)??null}))
      .filter(d=>policy.payroll||d.payment):[];
    const summary=Object.fromEntries(attendanceStatuses.map(status=>[status,rows.filter(r=>r.status===status).length]));
    if(record){
      const end=new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(-2)),0)).toISOString().slice(0,10);
      const ranges=db.prepare(`SELECT starts_on,ends_on FROM faculty_hr_leave WHERE faculty_id=?
        AND status='Approved' AND starts_on<=? AND ends_on>=?`).all(id,end,period+'-01');
      summary['Approved leave']=ranges.reduce((n,r)=>n+duration(r.starts_on<period+'-01'?period+'-01':r.starts_on,r.ends_on>end?end:r.ends_on),0);
    }
    return {employee:item,profile:policy.manage||policy.self?record:null,configured:!!record,period,attendance:rows,summary,leaves,salary,
      attendanceHistory:record&&policy.manage?db.prepare(`SELECT day,previous,next,reason,actor_id,created_at FROM faculty_hr_attendance_event
        WHERE faculty_id=? AND substr(day,1,7)=? ORDER BY id DESC`).all(id,period):[],
      leaveAvailable:record&&(policy.manage||policy.self||policy.leaveReview)?Math.max(0,record.annual_leave-paidLeave(id,today().slice(0,4))):0};
  }
  return {employee,employeeRows,profile,own,saveProfile,attendance,leave,decide,recordSalaryPayment,detail,attendanceStatuses};
}
