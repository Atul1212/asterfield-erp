import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {checkMigrations} from '../src/db/migrate.mjs';
import * as client from 'openid-client';
import {missingProductionSettings, readConfig, readListenerConfig} from './config.mjs';
import {pgOperations} from '../operations/postgres.mjs';
import {setupServer} from './setup.mjs';
import {identityStore} from './identity.mjs';
import {productionServer} from './http.mjs';
import {schoolStore} from './school-store.mjs';
import {verifySchoolRuntime} from './school-readiness.mjs';

const missing = missingProductionSettings(process.env);
if (process.env.RENDER === 'true' && missing.length) {
  const listener = readListenerConfig(process.env);
  console.warn('Production configuration required. Set in Render Environment: ' + missing.join(', '));
  setupServer().listen(listener.port, listener.bindHost);
} else {
  await startProduction();
}

async function startProduction() {
  const config = readConfig(process.env);
  const pool = new pg.Pool({connectionString:config.database,ssl:{rejectUnauthorized:true,
    ...(config.caFile?{ca:await readFile(config.caFile,'utf8')}:{})},max:10,
    connectionTimeoutMillis:5000,statement_timeout:5000});
  pool.on('error',error=>console.error({event:'database_pool_error',code:error.code||'internal'}));
  const ready = async()=>pool.query('SELECT 1 FROM erp_identity.account LIMIT 1');
  await ready();
  const oidcConfig = await client.discovery(config.issuer,config.clientId,config.clientSecret);
  const oidc = {
    async begin(){
      const verifier=client.randomPKCECodeVerifier(), nonce=client.randomNonce(), state=client.randomState();
      const location=client.buildAuthorizationUrl(oidcConfig,{redirect_uri:new URL('/auth/callback',config.origin).href,
        scope:'openid',code_challenge:await client.calculatePKCECodeChallenge(verifier),
        code_challenge_method:'S256',nonce,state});
      return {location:location.href,verifier,nonce,state};
    },
    async complete(url,checks){
      const tokens=await client.authorizationCodeGrant(oidcConfig,url,{pkceCodeVerifier:checks.verifier,
        expectedNonce:checks.nonce,expectedState:checks.state});
      return tokens.claims();
    }
  };
  const normalized=process.env.ERP_NORMALIZED_REGISTER==='true';
  const school=process.env.ERP_SCHOOL_WORKSPACES==='true'?schoolStore(pool):null;
  const schemaReady=async()=>{
    const version=await checkMigrations(pool);
    if(school)await verifySchoolRuntime(pool);
    return version;
  };
  if(normalized||school)await schemaReady();
  const publicSchoolCampus=school?process.env.ERP_PUBLIC_SCHOOL_CAMPUS?.trim():undefined;
  if(publicSchoolCampus&&(!/^[a-f0-9-]{36}$/i.test(publicSchoolCampus)||!await school.workspace(publicSchoolCampus)))
    throw Error('ERP_PUBLIC_SCHOOL_CAMPUS must identify an existing school campus.');
  const operations=process.env.ERP_DEMO_WORKSPACES==='true'?pgOperations(pool,{normalized}):null;
  const app=productionServer({origin:config.origin,store:identityStore(pool),operations,school,publicSchoolCampus,oidc,ready,schemaReady});
  app.listen(config.port,config.bindHost,()=>console.log(`Production identity listening on ${config.bindHost}:${config.port}`));
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close(async()=>{await pool.end();}));
}
