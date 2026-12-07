import {createHash,randomUUID} from 'node:crypto';
import {documentTypes} from './public/person-document-types.mjs';

const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const maxSize=3*1024*1024;
export const documentRequestLimit=Math.ceil(maxSize*4/3)+4096;
function fileFormat(bytes){
  if(bytes.subarray(0,5).equals(Buffer.from('%PDF-'))&&bytes.subarray(-1024).includes(Buffer.from('%%EOF')))return 'pdf';
  if(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&
    bytes.subarray(-12).equals(Buffer.from('0000000049454e44ae426082','hex')))return 'png';
  if(bytes.subarray(0,3).equals(Buffer.from('ffd8ff','hex'))&&bytes.subarray(-2).equals(Buffer.from('ffd9','hex')))return 'jpg';
  fail(400,'Upload a PDF, JPEG or PNG file with a valid file signature.');
}

export function createPersonDocuments(db,atomic){
  db.exec(`CREATE TABLE IF NOT EXISTS person_document(
    id TEXT PRIMARY KEY, student_id TEXT REFERENCES student_record(id), faculty_id TEXT REFERENCES faculty_hr_profile(id),
    category TEXT NOT NULL, label TEXT NOT NULL, extension TEXT NOT NULL CHECK(extension IN ('pdf','png','jpg')),
    size INTEGER NOT NULL, digest TEXT NOT NULL, content BLOB NOT NULL,
    status TEXT NOT NULL DEFAULT 'Submitted' CHECK(status IN ('Submitted','Verified','Rejected','Superseded')),
    revision INTEGER NOT NULL DEFAULT 1, actor_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK((student_id IS NULL)<>(faculty_id IS NULL)), CHECK(size=length(content) AND size BETWEEN 8 AND 3145728)
  );
  CREATE INDEX IF NOT EXISTS person_document_student ON person_document(student_id,category,status);
  CREATE INDEX IF NOT EXISTS person_document_faculty ON person_document(faculty_id,category,status);
  CREATE TABLE IF NOT EXISTS person_document_event(
    id INTEGER PRIMARY KEY, document_id TEXT NOT NULL REFERENCES person_document(id),
    actor_id INTEGER NOT NULL REFERENCES users(id), action TEXT NOT NULL, note TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`);
  const event=db.prepare('INSERT INTO person_document_event(document_id,actor_id,action,note) VALUES(?,?,?,?)');
  const ownerColumn=kind=>{
    if(!Object.hasOwn(documentTypes,kind))fail(400,'Choose a document owner type.');
    return kind==='student'?'student_id':'faculty_id';
  };
  const metadata='id,category,label,extension,size,status,revision,created_at';
  function list(kind,owner){
    const column=ownerColumn(kind);
    const rows=db.prepare(`SELECT ${metadata} FROM person_document WHERE ${column}=? ORDER BY rowid DESC`).all(owner);
    const history=db.prepare(`SELECT e.document_id,e.action,e.note,e.created_at FROM person_document_event e
      JOIN person_document d ON d.id=e.document_id WHERE d.${column}=? ORDER BY e.id DESC`).all(owner);
    return {rows,history};
  }
  function upload(kind,owner,body,actor){
    const column=ownerColumn(kind),label=typeof body.label==='string'?body.label.trim():'';
    if(!documentTypes[kind].some(([category])=>category===body.category)||!label||label.length>120)
      fail(400,'Choose a document category and enter a label.');
    if(typeof body.content!=='string'||body.content.length>documentRequestLimit)fail(400,'Choose a file up to 3 MB.');
    const bytes=Buffer.from(body.content,'base64');
    if(bytes.length<8||bytes.length>maxSize||bytes.toString('base64')!==body.content)fail(400,'Choose a valid file up to 3 MB.');
    const extension=fileFormat(bytes);
    const digest=createHash('sha256').update(bytes).digest('hex');
    return atomic(()=>{
      const identical=db.prepare(`SELECT id FROM person_document WHERE ${column}=? AND category=? AND digest=? AND status<>'Superseded'`)
        .get(owner,body.category,digest);
      if(body.replaceId){
        const prior=db.prepare(`SELECT id,revision,status FROM person_document WHERE id=? AND ${column}=? AND category=?`)
          .get(body.replaceId,owner,body.category);
        if(!prior)fail(404,'Replacement target unavailable.');
        if(prior.status==='Superseded'&&identical)return {id:identical.id,replayed:true};
        if(prior.revision!==body.revision||prior.status==='Superseded')fail(409,'Document changed. Reload before replacing it.');
        if(identical){
          if(identical.id===prior.id)return {id:prior.id,replayed:true};
          fail(409,'This file is already present in this category.');
        }
        db.prepare("UPDATE person_document SET status='Superseded',revision=revision+1 WHERE id=?").run(prior.id);
        event.run(prior.id,actor,'Superseded','Replacement uploaded');
      }else if(identical){
        return {id:identical.id,replayed:true};
      }
      const id=randomUUID();
      db.prepare(`INSERT INTO person_document(id,${column},category,label,extension,size,digest,content,actor_id)
        VALUES(?,?,?,?,?,?,?,?,?)`).run(id,owner,body.category,label,extension,bytes.length,digest,bytes,actor);
      event.run(id,actor,'Submitted',body.replaceId?'Replaces '+body.replaceId:'');
      return {id};
    });
  }
  const location=id=>db.prepare('SELECT student_id,faculty_id FROM person_document WHERE id=?').get(id);
  const download=id=>db.prepare('SELECT extension,content FROM person_document WHERE id=?').get(id);
  function review(id,body,actor){
    const note=typeof body.note==='string'?body.note.trim():'';
    if(!['Verified','Rejected'].includes(body.status)||note.length>300||body.status==='Rejected'&&!note)
      fail(400,'Choose a verification result and give a reason for rejection.');
    return atomic(()=>{
      const result=db.prepare(`UPDATE person_document SET status=?,revision=revision+1
        WHERE id=? AND revision=? AND status='Submitted'`).run(body.status,id,body.revision);
      if(!result.changes)fail(409,'Document changed or is no longer awaiting review.');
      event.run(id,actor,body.status,note);
      return {id};
    });
  }
  return {list,upload,location,download,review};
}
