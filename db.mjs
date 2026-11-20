import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';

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
  `);
  const insert = db.prepare('INSERT INTO enquiry VALUES (?,?,?,?,?,?,?,?)');
  const history = db.prepare('INSERT INTO enquiry_history (enquiry_id,from_status,to_status,at,actor) VALUES (?,?,?,?,?)');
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
      history.run(row[0],null,row[5],date,'seed');
    });
    db.prepare("INSERT INTO metadata VALUES ('seed-v1')").run();
  });
  return {
    close:()=>db.close(),
    list:()=>db.prepare('SELECT * FROM enquiry ORDER BY created_at DESC').all(),
    history:id=>db.prepare('SELECT from_status,to_status,at,actor FROM enquiry_history WHERE enquiry_id=? ORDER BY seq').all(id),
    create(input) {
      const id='AST-'+randomBytes(5).toString('hex').toUpperCase();
      const at=new Date().toISOString();
      atomic(()=>{
        insert.run(id,input.name,input.email,input.programId,input.message,'New',at,at);
        history.run(id,null,'New',at,'visitor');
      });
      return { id,status:'New',createdAt:at };
    },
    transition(id,status,expected) {
      return atomic(()=>{
        const row=db.prepare('SELECT * FROM enquiry WHERE id=?').get(id);
        if (!row) return null;
        if (row.status!==expected || !transitions[row.status].includes(status)) return false;
        const at=new Date().toISOString();
        db.prepare('UPDATE enquiry SET status=?,updated_at=? WHERE id=?').run(status,at,id);
        history.run(id,row.status,status,at,'demo-admin');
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
