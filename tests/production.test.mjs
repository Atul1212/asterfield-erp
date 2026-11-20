import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {identityStore} from '../production/identity.mjs';
import {productionServer} from '../production/http.mjs';
import {readConfig} from '../production/config.mjs';
import {setupServer} from '../production/setup.mjs';

test('setup listener answers probes but keeps production data and login unavailable', async t=>{
  const server=setupServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  for (const [path,status] of [['/livez',200],['/',200],['/site.mjs',200],['/catalog.mjs',200],
    ['/images/campus.webp',200],['/data.mjs',503],['/portal.mjs',503],['/portal',503],['/auth/login',503],['/api/enquiries',503],['/healthz',503]]) {
    const response=await fetch(base+path);
    assert.equal(response.status,status,path);
    await response.text();
  }
  const home=await (await fetch(base)).text();
  assert.match(home,/data-hosted-public/);
  assert.match(home,/Asterfield College/);
  assert.equal((await fetch(base+'/api/enquiries',{method:'POST'})).status,503);
});

test('production refuses HTTP and missing provider configuration',()=>{
  assert.throws(()=>readConfig({APP_ORIGIN:'http://localhost'}),/HTTPS/);
  assert.throws(()=>readConfig({APP_ORIGIN:'https://erp.example.test'}),/OIDC_ISSUER/);
});

test('Render uses its HTTPS service URL and port unless an origin is configured',()=>{
  const env={RENDER:'true',RENDER_EXTERNAL_URL:'https://erp.onrender.com',PORT:'10000',
    OIDC_ISSUER:'https://id.example.test',OIDC_CLIENT_ID:'erp',OIDC_CLIENT_SECRET:'test',
    DATABASE_URL:'postgres://erp@db.example.test/erp'};
  const config=readConfig(env);
  assert.equal(config.origin.origin,'https://erp.onrender.com');
  assert.equal(config.port,10000);
  assert.equal(config.bindHost,'0.0.0.0');
  assert.equal(readConfig({...env,APP_ORIGIN:'https://college.example.test'}).origin.origin,'https://college.example.test');
  assert.throws(()=>readConfig({...env,RENDER_EXTERNAL_URL:'http://erp.onrender.com'}),/HTTPS/);
  assert.throws(()=>readConfig({...env,RENDER:undefined}),/APP_ORIGIN/);
});

test('production identity and URL boundary with real PostgreSQL queries', async t=>{
  const db = new PGlite();
  t.after(()=>db.close());
  await db.exec(await readFile(new URL('../production/schema.sql',import.meta.url),'utf8'));
  await db.exec(`INSERT INTO erp_identity.institution (name) VALUES ('Asterfield'),('Other college');
    INSERT INTO erp_identity.campus (institution_id,name) SELECT id,
      CASE WHEN name='Asterfield' THEN 'Main Campus' ELSE 'Other Campus' END FROM erp_identity.institution;
    INSERT INTO erp_identity.account (issuer,subject) VALUES ('https://login.example.test','known');
    INSERT INTO erp_identity.membership (account_id,institution_id,campus_id,role)
      SELECT a.id,c.institution_id,c.id,'registrar' FROM erp_identity.account a
      CROSS JOIN erp_identity.campus c WHERE c.name='Main Campus';`);
  await db.exec(`CREATE ROLE erp_runtime;
    GRANT USAGE ON SCHEMA erp_identity TO erp_runtime;
    GRANT SELECT ON erp_identity.account, erp_identity.membership, erp_identity.campus, erp_identity.institution TO erp_runtime;
    GRANT SELECT, INSERT, DELETE ON erp_identity.session, erp_identity.login_attempt TO erp_runtime;
    GRANT INSERT ON erp_identity.audit TO erp_runtime;
    SET ROLE erp_runtime;`);
  const store=identityStore(db);
  const origin=new URL('https://erp.example.test');
  const server=productionServer({origin,store,ready:()=>db.query('SELECT 1'),
    oidc:{
      begin:async()=>({location:'https://login.example.test/authorize',state:'state',nonce:'nonce',verifier:'verifier'}),
      complete:async(url,checks)=>{
        assert.equal(url.searchParams.get('state'),checks.state);
        return {iss:'https://login.example.test',sub:url.searchParams.get('code')};
      }
    }});
  const {request}=await import('node:http');
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const call=(path,headers={},method='GET')=>new Promise((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port:server.address().port,path,method,headers:{Host:origin.host,...headers}},res=>{
      let body='';res.setEncoding('utf8');res.on('data',data=>body+=data);
      res.on('end',()=>resolve({status:res.statusCode,body,cookies:res.headers['set-cookie']??[]}));
    });req.on('error',reject);req.end();
  });
  const start=await call('/auth/login');
  assert.equal(start.status,303);
  assert.match(start.cookies[0],/Secure; HttpOnly; SameSite=Lax/);
  const pending=start.cookies[0].split(';')[0];
  const result=await call('/auth/callback?code=known&state=state',{Cookie:pending});
  assert.equal(result.status,303);
  const session=result.cookies[1].split(';')[0];
  assert.equal((await call('/auth/callback?code=known&state=state',{Cookie:pending})).status,400);
  assert.match((await call('/')).body,/data-hosted-public/);
  const page=await call('/portal',{Cookie:session});
  assert.match(page.body,/Main Campus/);
  assert.doesNotMatch(page.body,/Other Campus/);
  assert.equal((await call('/api/session')).status,404);
  assert.equal((await call('/auth/logout',{Cookie:session,Origin:'https://other.example.test'},'POST')).status,403);
  assert.equal((await call('/auth/logout',{Cookie:session,Origin:origin.origin},'POST')).status,303);
  assert.doesNotMatch((await call('/portal',{Cookie:session})).body,/Main Campus/);
  const token=await store.openSession('https://login.example.test','known');
  await assert.rejects(db.query('UPDATE erp_identity.membership SET active=false'), /permission denied/);
  await db.exec('RESET ROLE');
  await db.query('UPDATE erp_identity.membership SET active=false');
  assert.deepEqual(await store.memberships(token),[]);
  assert.equal(await store.openSession('https://login.example.test','known'),null);
  assert.equal(await store.openSession('https://login.example.test','unknown'),null);
  const audit=await db.query('SELECT action FROM erp_identity.audit ORDER BY id');
  assert.deepEqual(audit.rows.map(row=>row.action),['login','logout','login']);
});
