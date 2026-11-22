const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const text=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():'';
const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function schoolAcademics(db,school){
  db.exec(`CREATE TABLE IF NOT EXISTS school_subject (
    id INTEGER PRIMARY KEY, section_id INTEGER NOT NULL REFERENCES school_section(id),
    code TEXT NOT NULL COLLATE NOCASE, title TEXT NOT NULL, UNIQUE(section_id,code)
  );
  CREATE TABLE IF NOT EXISTS school_period (
    id INTEGER PRIMARY KEY, subject_id INTEGER NOT NULL REFERENCES school_subject(id),
    day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 7), starts TEXT NOT NULL, ends TEXT NOT NULL,
    teacher TEXT NOT NULL COLLATE NOCASE, room TEXT NOT NULL COLLATE NOCASE, CHECK(starts<ends)
  );
  CREATE TABLE IF NOT EXISTS school_assessment (
    id INTEGER PRIMARY KEY, subject_id INTEGER NOT NULL REFERENCES school_subject(id),
    term TEXT NOT NULL COLLATE NOCASE, title TEXT NOT NULL COLLATE NOCASE,
    maximum INTEGER NOT NULL CHECK(maximum>0), UNIQUE(subject_id,term,title)
  );
  CREATE TABLE IF NOT EXISTS school_mark (
    assessment_id INTEGER NOT NULL REFERENCES school_assessment(id),
    student_id TEXT NOT NULL REFERENCES student_record(id),
    score INTEGER NOT NULL CHECK(score>=0), recorded_by INTEGER NOT NULL,
    PRIMARY KEY(assessment_id,student_id)
  );`);
  const subject=id=>db.prepare('SELECT * FROM school_subject WHERE id=?').get(id);
  function read(id){
    if(!school.sectionById(id))fail(404,'School section not found.');
    return {
      subjects:db.prepare('SELECT * FROM school_subject WHERE section_id=? ORDER BY code').all(id),
      periods:db.prepare(`SELECT p.*,s.title AS subject FROM school_period p JOIN school_subject s ON s.id=p.subject_id
        WHERE s.section_id=? ORDER BY p.day,p.starts`).all(id),
      assessments:db.prepare(`SELECT a.*,s.title AS subject FROM school_assessment a JOIN school_subject s ON s.id=a.subject_id
        WHERE s.section_id=? ORDER BY a.term,a.title,a.id`).all(id),
      roster:db.prepare(`SELECT e.student_id AS id,e.roll,s.name FROM school_enrolment e JOIN student_record s ON s.id=e.student_id
        WHERE e.section_id=? AND s.status='Enrolled' ORDER BY e.roll`).all(id)
    };
  }
  function save(body,actor){
    const sectionId=Number(body.sectionId);
    if(!school.sectionById(sectionId))fail(404,'School section not found.');
    db.exec('BEGIN IMMEDIATE');
    try{
      if(body.action==='subject'){
        const code=text(body.code,24).toUpperCase(),title=text(body.title,80);
        if(!/^[A-Z0-9-]{1,24}$/.test(code)||!title)fail(400,'Enter a subject code and name.');
        if(!db.prepare('INSERT OR IGNORE INTO school_subject(section_id,code,title) VALUES(?,?,?)').run(sectionId,code,title).changes)
          fail(409,'This subject code already exists in the section.');
      }else if(body.action==='marks'){
        const assessment=Number(body.assessmentId),student=body.studentId,score=body.score;
        const match=db.prepare(`SELECT a.id,a.maximum FROM school_assessment a JOIN school_subject s ON s.id=a.subject_id
          JOIN school_enrolment e ON e.section_id=s.section_id JOIN student_record p ON p.id=e.student_id
          WHERE a.id=? AND s.section_id=? AND e.student_id=? AND p.status='Enrolled'`).get(assessment,sectionId,student);
        if(!match||typeof score!=='number'||!Number.isInteger(score)||score<0||score>match.maximum)
          fail(400,'Choose a registered student and a score within the assessment maximum.');
        db.prepare(`INSERT INTO school_mark VALUES(?,?,?,?) ON CONFLICT(assessment_id,student_id)
          DO UPDATE SET score=excluded.score,recorded_by=excluded.recorded_by`).run(assessment,student,score,actor);
      }else{
        const course=subject(Number(body.subjectId));
        if(!course||course.section_id!==sectionId)fail(400,'Choose a subject from this section.');
        if(body.action==='period'){
          const {day,starts,ends}=body,teacher=text(body.teacher,80),room=text(body.room,40);
          if(!Number.isInteger(day)||day<1||day>7||!time.test(starts)||!time.test(ends)||starts>=ends||!teacher||!room)
            fail(400,'Choose a weekday, start and end time, teacher and room.');
          const duplicate=db.prepare(`SELECT p.id FROM school_period p JOIN school_subject s ON s.id=p.subject_id
            JOIN school_section c ON c.id=s.section_id JOIN school_section target ON target.id=?
            WHERE c.year=target.year AND c.campus=target.campus AND p.day=? AND p.starts<? AND p.ends>?
            AND (s.section_id=target.id OR p.teacher=? OR p.room=?)`).get(sectionId,day,ends,starts,teacher,room);
          if(duplicate)fail(409,'Class, teacher or room already has a period at that time.');
          db.prepare('INSERT INTO school_period(subject_id,day,starts,ends,teacher,room) VALUES(?,?,?,?,?,?)')
            .run(course.id,day,starts,ends,teacher,room);
        }else if(body.action==='assessment'){
          const title=text(body.title,80),term=text(body.term,40),maximum=body.maximum;
          if(!title||!term||!Number.isInteger(maximum)||maximum<1||maximum>1000)
            fail(400,'Enter an assessment, term and maximum marks between 1 and 1000.');
          if(!db.prepare('INSERT OR IGNORE INTO school_assessment(subject_id,term,title,maximum) VALUES(?,?,?,?)')
            .run(course.id,term,title,maximum).changes)fail(409,'This assessment already exists.');
        }else fail(400,'Choose a school academic action.');
      }
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  function student(id){
    const current=school.enrolments(id)[0];
    return {
      periods:current?read(current.id).periods:[],
      marks:db.prepare(`SELECT c.year,c.grade,c.section,s.title AS subject,a.title,a.term,a.maximum,m.score
        FROM school_mark m JOIN school_assessment a ON a.id=m.assessment_id JOIN school_subject s ON s.id=a.subject_id
        JOIN school_section c ON c.id=s.section_id WHERE m.student_id=? ORDER BY c.year DESC,a.term,s.title,a.title`).all(id)
    };
  }
  return {read,save,student};
}
