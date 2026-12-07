import {classes} from './public/school-catalog.mjs';

export function schoolYear(now=new Date()){
  const year=now.getFullYear()-(now.getMonth()<3?1:0);
  return year+'-'+String(year+1).slice(-2);
}
const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const validYear=value=>typeof value==='string'&&/^20\d{2}-\d{2}$/.test(value)&&String(Number(value.slice(0,4))+1).slice(-2)===value.slice(-2);
function validDate(value){
  return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
}

export function schoolRecords(db){
  db.exec(`CREATE TABLE IF NOT EXISTS school_section (
    id INTEGER PRIMARY KEY, year TEXT NOT NULL, campus TEXT NOT NULL COLLATE NOCASE,
    grade TEXT NOT NULL, section TEXT NOT NULL, UNIQUE(year,campus,grade,section)
  );
  CREATE TABLE IF NOT EXISTS school_enrolment (
    student_id TEXT NOT NULL REFERENCES student_record(id), year TEXT NOT NULL,
    section_id INTEGER NOT NULL REFERENCES school_section(id),
    roll INTEGER NOT NULL CHECK(roll>0), PRIMARY KEY(student_id,year), UNIQUE(section_id,roll)
  );
  CREATE TABLE IF NOT EXISTS school_admission (
    reference TEXT PRIMARY KEY, student_id TEXT UNIQUE NOT NULL REFERENCES student_record(id)
  );
  CREATE TABLE IF NOT EXISTS school_attendance (
    section_id INTEGER NOT NULL REFERENCES school_section(id), day TEXT NOT NULL,
    student_id TEXT NOT NULL REFERENCES student_record(id),
    mark TEXT NOT NULL CHECK(mark IN ('Present','Absent','Late','Excused')),
    roll INTEGER NOT NULL, marked_by INTEGER NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(section_id,day,student_id)
  );
  CREATE TABLE IF NOT EXISTS school_attendance_revision (
    section_id INTEGER NOT NULL REFERENCES school_section(id), day TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK(revision>0), PRIMARY KEY(section_id,day)
  );
  CREATE TABLE IF NOT EXISTS school_attendance_correction (
    section_id INTEGER NOT NULL, day TEXT NOT NULL, revision INTEGER NOT NULL,
    actor_id INTEGER NOT NULL, reason TEXT NOT NULL, changes TEXT NOT NULL,
    changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(section_id,day,revision),
    FOREIGN KEY(section_id,day) REFERENCES school_attendance_revision(section_id,day)
  );
  INSERT OR IGNORE INTO school_attendance_revision SELECT DISTINCT section_id,day,1 FROM school_attendance;`);
  const insert=db.prepare('INSERT OR IGNORE INTO school_section(year,campus,grade,section) VALUES (?,?,?,?)');
  for(const [grade] of classes)for(const section of ['A','B'])insert.run(schoolYear(),'Main campus',grade,section);
  const sections=()=>db.prepare('SELECT * FROM school_section ORDER BY year DESC,id').all();
  function addSection(body){
    const {year,grade}=body;
    const campus=typeof body.campus==='string'?body.campus.trim():'';
    const section=typeof body.section==='string'?body.section.trim().toUpperCase():'';
    if(!validYear(year)||!classes.some(c=>c[0]===grade)||!campus||campus.length>80||!/^[A-Z][A-Z0-9-]{0,11}$/.test(section))
      fail(400,'Enter an academic year such as 2026-27, campus, class and section code.');
    if(!insert.run(year,campus,grade,section).changes)fail(409,'This class section already exists.');
  }
  const sectionById=id=>db.prepare('SELECT * FROM school_section WHERE id=?').get(id);
  function assign(id,body,campus){
    if(body.schoolSection===undefined&&body.rollNumber===undefined)return;
    const value=body.schoolSection,rawRoll=body.rollNumber;
    if((value===''||value===null)&&(rawRoll===''||rawRoll===null))return;
    if(!/^\d+$/.test(String(value))||!/^\d+$/.test(String(rawRoll)))fail(400,'Choose a class section and enter its roll number.');
    const section=sectionById(Number(value)),roll=Number(rawRoll);
    if(!section||section.campus.toLowerCase()!==campus.toLowerCase()||!Number.isSafeInteger(roll)||roll<1||roll>9999)
      fail(400,'Choose a section at the student’s campus and a roll number from 1 to 9999.');
    if(db.prepare('SELECT student_id FROM school_enrolment WHERE section_id=? AND roll=? AND student_id<>?').get(section.id,roll,id))
      fail(409,'That roll number is already assigned in this section.');
    db.prepare(`INSERT INTO school_enrolment VALUES(?,?,?,?) ON CONFLICT(student_id,year) DO UPDATE
      SET section_id=excluded.section_id,roll=excluded.roll`).run(id,section.year,section.id,roll);
  }
  function enrolments(id){
    return db.prepare(`SELECT s.*, e.roll FROM school_enrolment e JOIN school_section s ON s.id=e.section_id
      WHERE e.student_id=? ORDER BY s.year DESC`).all(id);
  }
  function roster(id,day){
    const section=sectionById(id);
    if(!section||!validDate(day))fail(400,'Choose a school section and a valid date.');
    const year=Number(section.year.slice(0,4));
    if(day<year+'-04-01'||day>(year+1)+'-03-31')fail(400,'Attendance date must be in the selected academic year.');
    const saved=db.prepare(`SELECT a.student_id AS id,s.name,a.mark AS status,a.roll FROM school_attendance a
      JOIN student_record s ON s.id=a.student_id WHERE a.section_id=? AND a.day=? ORDER BY a.roll`).all(id,day);
    return saved.length?saved:db.prepare(`SELECT s.id,s.name,NULL AS status,e.roll FROM school_enrolment e
      JOIN student_record s ON s.id=e.student_id WHERE e.section_id=? AND s.status='Enrolled' ORDER BY e.roll`).all(id);
  }
  function saveAttendance(body,actor){
    const id=Number(body.sectionId);
    db.exec('BEGIN IMMEDIATE');
    try{
      const expected=roster(id,body.date);
      const previous=attendanceRevision(id,body.date);
      if(body.revision!==previous)fail(409,'Attendance changed. Load the roster again.');
      if(!expected.length||!Array.isArray(body.records)||body.records.length!==expected.length||
         new Set(body.records.map(r=>r?.studentId)).size!==expected.length||
         !body.records.every(r=>expected.some(s=>s.id===r?.studentId)&&['Present','Absent','Late','Excused'].includes(r?.status)))
        fail(400,'Mark every student from the selected class section.');
      const byId=new Map(expected.map(s=>[s.id,s]));
      const changes=body.records.filter(line=>byId.get(line.studentId).status!==line.status);
      if(changes.length&&previous&&(typeof body.reason!=='string'||!body.reason.trim()||body.reason.trim().length>300))
        fail(400,'Enter a correction reason of up to 300 characters.');
      const save=db.prepare(`INSERT INTO school_attendance(section_id,day,student_id,mark,roll,marked_by)
        VALUES(?,?,?,?,?,?) ON CONFLICT(section_id,day,student_id) DO UPDATE
        SET mark=excluded.mark,marked_by=excluded.marked_by,updated_at=CURRENT_TIMESTAMP`);
      if(changes.length){
        db.prepare(`INSERT INTO school_attendance_revision VALUES (?,?,?)
          ON CONFLICT(section_id,day) DO UPDATE SET revision=excluded.revision`).run(id,body.date,previous+1);
        for(const line of changes)save.run(id,body.date,line.studentId,line.status,byId.get(line.studentId).roll,actor);
        if(previous)db.prepare(`INSERT INTO school_attendance_correction(section_id,day,revision,actor_id,reason,changes)
          VALUES (?,?,?,?,?,?)`).run(id,body.date,previous+1,actor,body.reason.trim(),
          JSON.stringify(changes.map(line=>({studentId:line.studentId,from:byId.get(line.studentId).status,to:line.status}))));
      }
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  const attendanceRevision=(id,day)=>db.prepare('SELECT revision FROM school_attendance_revision WHERE section_id=? AND day=?').get(id,day)?.revision??0;
  const corrections=(id,day)=>db.prepare(`SELECT revision,actor_id,reason,changes,changed_at FROM school_attendance_correction
    WHERE section_id=? AND day=? ORDER BY revision DESC`).all(id,day).map(row=>({...row,changes:JSON.parse(row.changes)}));
  const attendance=id=>db.prepare(`SELECT a.day,a.mark,s.year,s.grade,s.section FROM school_attendance a
    JOIN school_section s ON s.id=a.section_id WHERE a.student_id=? ORDER BY a.day DESC,a.section_id LIMIT 90`).all(id);
  const admission=reference=>db.prepare('SELECT student_id FROM school_admission WHERE reference=?').get(reference);
  const admissionReference=id=>db.prepare('SELECT reference FROM school_admission WHERE student_id=?').get(id)?.reference??null;
  function linkAdmission(reference,id){
    if(admission(reference))fail(409,'This enquiry already has a student record.');
    db.prepare('INSERT INTO school_admission VALUES (?,?)').run(reference,id);
  }
  return {sections,addSection,assign,enrolments,roster,saveAttendance,attendanceRevision,corrections,attendance,sectionById,admission,admissionReference,linkAdmission};
}
