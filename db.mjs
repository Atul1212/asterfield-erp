import { DatabaseSync } from 'node:sqlite';
import { randomBytes,createHash } from 'node:crypto';

export const statuses = ['New','Reviewing','Contacted','Closed'];
export const transitions = {
  New:['Reviewing','Closed'], Reviewing:['Contacted','Closed'], Contacted:['Closed'], Closed:[]
};

export function createDatabase(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS enquiry (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
      program_id TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL
        CHECK (status IN ('New','Reviewing','Contacted','Closed')),
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS enquiry_history (
      seq INTEGER PRIMARY KEY, enquiry_id TEXT NOT NULL REFERENCES enquiry(id),
      from_status TEXT, to_status TEXT NOT NULL, at TEXT NOT NULL, actor TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS attendance (
      session_date TEXT NOT NULL, student_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Present','Absent','Late')),
      PRIMARY KEY (session_date,student_id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY) STRICT;
    CREATE TABLE IF NOT EXISTS enquiry_submission (
      request_id TEXT PRIMARY KEY, payload_hash TEXT NOT NULL, enquiry_id TEXT NOT NULL REFERENCES enquiry(id)
    ) STRICT;
  `);
  if(!db.prepare("PRAGMA table_info(enquiry_history)").all().some(column=>column.name==='note'))
    db.exec("ALTER TABLE enquiry_history ADD COLUMN note TEXT NOT NULL DEFAULT ''");
  const insert = db.prepare('INSERT INTO enquiry VALUES (?,?,?,?,?,?,?,?)');
  const history = db.prepare('INSERT INTO enquiry_history (enquiry_id,from_status,to_status,at,actor,note) VALUES (?,?,?,?,?,?)');
  const atomic = work => {
    db.exec('BEGIN IMMEDIATE');
    try { const data=work(); db.exec('COMMIT'); return data; }
    catch(error) { db.exec('ROLLBACK'); throw error; }
  };
  atomic(() => {
    if (db.prepare("SELECT key FROM metadata WHERE key='seed-v1'").get()) return;
    const rows = [
      ['AST-E1048','Ananya Sharma','ananya@example.test','cs','I would like to know about scholarships.','New'],
      ['AST-E1047','Rohan Patel','rohan@example.test','bba','Can I attend the next campus tour?','Reviewing'],
      ['AST-E1046','Meera Nair','meera@example.test','design','When is the portfolio review?','Contacted'],
      ['AST-E1045','Aditya Singh','aditya@example.test','mba','I have a question about the interview.','New'],
    ];
    rows.forEach((row,index) => {
      const date=new Date(Date.UTC(2026,10,19-index,10)).toISOString();
      insert.run(...row,date,date);
      history.run(row[0],null,row[5],date,'seed','');
    });
    db.prepare("INSERT INTO metadata VALUES ('seed-v1')").run();
  });
  return {
    close:()=>db.close(),
    list:()=>db.prepare('SELECT * FROM enquiry ORDER BY created_at DESC').all(),
    enquiry:id=>db.prepare('SELECT * FROM enquiry WHERE id=?').get(id),
    history:id=>db.prepare('SELECT from_status,to_status,at,actor,note FROM enquiry_history WHERE enquiry_id=? ORDER BY seq').all(id),
    create(input) {
      const payloadHash=createHash('sha256').update(JSON.stringify([input.name,input.email,input.programId,input.message])).digest('hex');
      return atomic(()=>{
        const prior=input.requestId?db.prepare('SELECT payload_hash,enquiry_id FROM enquiry_submission WHERE request_id=?').get(input.requestId):null;
        if(prior){
          if(prior.payload_hash!==payloadHash)throw Object.assign(Error('This submission ID was used for different details.'),{status:409});
          const row=db.prepare('SELECT created_at,status FROM enquiry WHERE id=?').get(prior.enquiry_id);
          return {id:prior.enquiry_id,status:row.status,createdAt:row.created_at,replayed:true};
        }
        const id='AST-'+randomBytes(5).toString('hex').toUpperCase();
        const at=new Date().toISOString();
        insert.run(id,input.name,input.email,input.programId,input.message,'New',at,at);
        history.run(id,null,'New',at,'visitor','');
        if(input.requestId)db.prepare('INSERT INTO enquiry_submission VALUES (?,?,?)').run(input.requestId,payloadHash,id);
        return {id,status:'New',createdAt:at,replayed:false};
      });
    },
    transition(id,status,expected,actor='demo-admin',note='') {
      return atomic(()=>{
        const row=db.prepare('SELECT * FROM enquiry WHERE id=?').get(id);
        if (!row) return null;
        if (row.status!==expected || !transitions[row.status].includes(status)) return false;
        const at=new Date().toISOString();
        db.prepare('UPDATE enquiry SET status=?,updated_at=? WHERE id=?').run(status,at,id);
        history.run(id,row.status,status,at,actor,note);
        return {...row,status,updated_at:at};
      });
    },
    attendance:date=>db.prepare('SELECT student_id,status FROM attendance WHERE session_date=?').all(date),
    mark(date,records) {
      const upsert=db.prepare('INSERT INTO attendance VALUES (?,?,?) ON CONFLICT(session_date,student_id) DO UPDATE SET status=excluded.status');
      atomic(()=>records.forEach(r=>upsert.run(date,r.studentId,r.status)));
    }
  };
}
