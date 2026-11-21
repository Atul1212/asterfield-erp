import pg from 'pg';
import {readFile} from 'node:fs/promises';
import {seedCampus} from '../operations/postgres.mjs';

const [institution,campus,operator]=process.argv.slice(2);
if(![institution,campus,operator].every(v=>typeof v==='string'&&/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(v)))throw Error('Usage: node production/seed-workspace.mjs INSTITUTION_UUID CAMPUS_UUID OPERATOR_ACCOUNT_UUID');
if(!process.env.DATABASE_URL)throw Error('Set DATABASE_URL for the schema owner in the environment.');
const url=new URL(process.env.DATABASE_URL);
if([...url.searchParams.keys()].some(key=>key.startsWith('ssl')))throw Error('Configure TLS trust via DATABASE_CA_FILE.');
const db=new pg.Client({connectionString:url.href,ssl:{rejectUnauthorized:true,...(process.env.DATABASE_CA_FILE?{ca:await readFile(process.env.DATABASE_CA_FILE)}:{})}});
await db.connect();
try{
  await db.query('BEGIN');
  await db.query(await readFile(new URL('./operations.sql',import.meta.url),'utf8'));
  const member=await db.query('SELECT 1 FROM erp_identity.membership m JOIN erp_identity.account a ON a.id=m.account_id WHERE institution_id=$1 AND campus_id=$2 AND account_id=$3 AND m.active AND a.active',[institution,campus,operator]);
  if(!member.rows.length)throw Error('Select an active account with membership in this campus.');
  const created=await seedCampus(db,[institution,campus]);
  await db.query('INSERT INTO erp_operations.operator VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[institution,campus,operator]);
  await db.query('COMMIT');
  console.log(created?'Demo workspace seeded.':'Existing workspace retained.');
}catch(error){await db.query('ROLLBACK');throw error}finally{await db.end()}
