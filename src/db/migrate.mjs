import {createHash} from 'node:crypto';
import {readdir,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import pg from 'pg';

const folder=new URL('./migrations/',import.meta.url);
export async function migrationFiles(){
  const names=(await readdir(folder)).filter(name=>/^\d{4}_[a-z_]+\.sql$/.test(name)).sort();
  if(!names.length||new Set(names.map(name=>name.slice(0,4))).size!==names.length)throw Error('Invalid migration versions.');
  return Promise.all(names.map(async name=>{
    const sql=(await readFile(new URL(name,folder),'utf8')).replaceAll('\r\n','\n');
    return {name,sql,hash:createHash('sha256').update(sql).digest('hex')};
  }));
}
const ledger='SELECT name,hash FROM erp_core.schema_migration ORDER BY name';
function validate(rows,files){
  if(rows.some((row,index)=>row.name!==files[index]?.name||row.hash!==files[index]?.hash))
    throw Error('Database migration history differs from the checked-in migration sequence.');
}
export async function migrate(db){
  const files=await migrationFiles();
  await db.query('BEGIN');
  try{
    await db.query('SELECT pg_advisory_xact_lock(61180316)');
    await db.query(`CREATE SCHEMA IF NOT EXISTS erp_core;
      CREATE TABLE IF NOT EXISTS erp_core.schema_migration (
        name text PRIMARY KEY, hash text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    const {rows}=await db.query(ledger);
    validate(rows,files);
    for(const file of files.slice(rows.length)){
      await db.query(file.sql);
      await db.query('INSERT INTO erp_core.schema_migration(name,hash) VALUES($1,$2)',[file.name,file.hash]);
    }
    await db.query('COMMIT');
    return files.at(-1).name;
  }catch(error){
    await db.query('ROLLBACK');
    throw error;
  }
}
export async function checkMigrations(db){
  const files=await migrationFiles();
  const {rows}=await db.query(ledger);
  validate(rows,files);
  if(rows.length!==files.length)throw Error('Database migrations are pending.');
  return files.at(-1).name;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const url=new URL(process.env.DATABASE_URL??'');
  if(!['postgres:','postgresql:'].includes(url.protocol)||[...url.searchParams.keys()].some(key=>key.startsWith('ssl')))
    throw Error('Set a PostgreSQL DATABASE_URL without SSL URL overrides.');
  const local=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  const ca=process.env.DATABASE_CA_FILE?await readFile(process.env.DATABASE_CA_FILE,'utf8'):undefined;
  const db=new pg.Client({connectionString:url.href,ssl:local&&!ca?false:{rejectUnauthorized:true,ca},connectionTimeoutMillis:5000});
  try{
    await db.connect();
    console.log('Migration version '+await migrate(db));
  }finally{await db.end()}
}
