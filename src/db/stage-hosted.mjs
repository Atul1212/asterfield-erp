import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import pg from 'pg';
import {stageLegacy} from './stage-legacy.mjs';

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const sources=[
  ['workspace',['institution','campus']],
  ['entry',['sequence_id']],
  ['command',['request_id']],
  ['history',['sequence_id']],
  ['operator',['account_id']]
];

function financeSummary(entries){
  const invoices=new Map();
  const total={charges:0,credits:0,paid:0,remaining:0};
  const add=(into,key,amount,min=0)=>{
    if(!Number.isSafeInteger(amount)||amount<min||!Number.isSafeInteger(into[key]+amount))
      throw Error('Invalid hosted fee amount.');
    into[key]+=amount;
  };
  for(const {row} of entries){
    if(row.module!=='12'||row.kind!=='record')continue;
    if(invoices.has(row.id))throw Error('Duplicate hosted invoice ID.');
    const invoice={net:0,credits:0,paid:0,gross:row.payload.grossInPaise};
    add(invoice,'net',row.payload.amountInPaise);
    invoices.set(row.id,invoice);
  }
  for(const {row} of entries){
    const item=row.payload;
    if(row.module==='12'&&row.kind==='document'&&item.status==='Granted'){
      const invoice=invoices.get(item.recordId);
      if(!invoice)throw Error('Hosted scholarship invoice is missing.');
      add(invoice,'credits',item.amountInPaise,1);
    }
    if(row.module==='13'&&row.kind==='record'&&item.status==='Posted'){
      const linked=[...new Set(item.links)].filter(id=>invoices.has(id));
      if(linked.length!==1)throw Error('Hosted receipt must reference one invoice.');
      add(invoices.get(linked[0]),'paid',item.amountInPaise,1);
    }
  }
  for(const invoice of invoices.values()){
    if(invoice.paid>invoice.net||invoice.gross!==undefined&&invoice.gross!==invoice.net+invoice.credits)
      throw Error('Hosted invoice totals do not reconcile.');
    add(total,'charges',invoice.net+invoice.credits);
    add(total,'credits',invoice.credits);
    add(total,'paid',invoice.paid);
    add(total,'remaining',invoice.net-invoice.paid);
  }
  return total;
}

export async function hostedInventory(db,institution,campus){
  if(!uuid.test(institution)||!uuid.test(campus))throw Error('Institution and campus must be UUIDs.');
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try{
    const tables={};
    for(const [table,keys] of sources){
      const {rows}=await db.query('SELECT * FROM erp_operations.'+table+
        ' WHERE institution=$1 AND campus=$2 ORDER BY '+keys.join(','),[institution,campus]);
      if(table==='workspace'&&rows.length!==1)throw Error('Hosted workspace does not exist for this institution and campus.');
      tables['hosted_'+table]=rows.map(row=>({key:JSON.stringify(keys.map(k=>row[k])),row}));
    }
    const inventory={
      tables,
      digest:createHash('sha256').update(JSON.stringify(tables)).digest('hex'),
      summary:{counts:Object.fromEntries(Object.entries(tables).map(([table,rows])=>[table,rows.length])),
        finance:financeSummary(tables.hosted_entry)}
    };
    await db.query('COMMIT');
    return inventory;
  }catch(error){await db.query('ROLLBACK');throw error}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [institution,campus,mode]=process.argv.slice(2);
  if(mode!==undefined&&mode!=='--stage')throw Error('Use --stage to write an owner-only staging batch.');
  if(mode==='--stage'&&process.env.ASTERFIELD_SOURCE_FROZEN!=='true')
    throw Error('Freeze hosted workspace writers before staging for cutover.');
  const url=new URL(process.env.DATABASE_URL??'');
  if(!['postgres:','postgresql:'].includes(url.protocol)||[...url.searchParams.keys()].some(k=>k.startsWith('ssl')))
    throw Error('Provide a PostgreSQL DATABASE_URL without SSL query overrides.');
  const local=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  const ca=process.env.DATABASE_CA_FILE?await readFile(process.env.DATABASE_CA_FILE,'utf8'):undefined;
  const db=new pg.Client({connectionString:url.href,ssl:local&&!ca?false:{rejectUnauthorized:true,ca},connectionTimeoutMillis:5000});
  try{
    await db.connect();
    const inventory=await hostedInventory(db,institution,campus);
    console.log(JSON.stringify(mode==='--stage'?await stageLegacy(db,campus,inventory):inventory.summary,null,2));
  }finally{await db.end()}
}
