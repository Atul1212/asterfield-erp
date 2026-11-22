import pg from 'pg';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {once} from 'node:events';
import {checkMigrations} from './migrate.mjs';
import {productionServer} from '../../production/http.mjs';

const url=new URL(process.env.DATABASE_URL??'');
if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('Use an isolated local PostgreSQL verification database.');
const pool=new pg.Pool({connectionString:url.href,connectionTimeoutMillis:5000});
const origin=new URL('https://erp.test');
const app=productionServer({origin,schemaReady:()=>checkMigrations(pool)});
try{
  const {rows:[version]}=await pool.query("SELECT current_setting('server_version_num')::int AS number");
  assert.equal(Math.floor(version.number/10000),16);
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  const body=await new Promise((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port:app.address().port,path:'/readyz',headers:{Host:origin.host}},res=>{
      let body='';
      res.setEncoding('utf8');
      res.on('data',chunk=>{body+=chunk});
      res.on('end',()=>res.statusCode===200?resolve(JSON.parse(body)):reject(Error('Readiness returned '+res.statusCode)));
    });
    req.on('error',reject);
    req.end();
  });
  assert.equal(body.migration,await checkMigrations(pool));
  console.log('PostgreSQL 16 readiness passed at '+body.migration);
}finally{
  if(app.listening)await new Promise(resolve=>app.close(resolve));
  await pool.end();
}
