import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {createApp} from '../../server.mjs';
import {embeddedDemoPool} from './embedded-demo-pool.mjs';
import {demoSchoolProfiles,provisionSchoolDemo} from './provision-school-demo.mjs';
import {schoolLocalBridge} from './school-local-bridge.mjs';
import {seedAiStudioDemo} from './seed-ai-studio-demo.mjs';

const passwordValid=value=>typeof value==='string'&&value.length>=16&&value.length<=128;

export async function createAiStudioPreview(env=process.env){
  const password=env.ASTERFIELD_PREVIEW_PASSWORD;
  if(!passwordValid(password)){
    return createServer((req,res)=>{
      res.writeHead(req.url?.startsWith('/api/')?503:200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end('<!doctype html><html lang="en"><title>Asterfield preview setup</title><main><h1>Set up the Asterfield preview</h1>'+
        '<p>Add a unique <code>ASTERFIELD_PREVIEW_PASSWORD</code> secret of 16–128 characters in Google AI Studio Settings → Secrets, then restart the preview.</p>'+
        '<p>The preview creates synthetic records in temporary storage.</p></main></html>');
    });
  }
  const issuer='https://ai-studio-demo.invalid';
  const origin=env.ASTERFIELD_PREVIEW_ORIGIN?new URL(env.ASTERFIELD_PREVIEW_ORIGIN):null;
  if(origin&&(origin.protocol!=='https:'||origin.href!==origin.origin+'/'))throw Error('Use the HTTPS app origin without a path.');
  const previewPasswords=Object.fromEntries(demoSchoolProfiles.map(([id])=>[id,password]));
  const pool=embeddedDemoPool();
  try{
    const scope=await provisionSchoolDemo({pool,issuer,previewPasswords});
    const schoolPreview=schoolLocalBridge({pool,issuer,...scope,cloudPreview:true});
    const app=createApp(':memory:',{accessFile:':memory:',bootstrapPassword:password,schoolPreview,
      cloudPreview:{origin,initDemo:seedAiStudioDemo}});
    app.once('close',()=>pool.end().catch(error=>console.error('Preview database close failed.',error.message)));
    return app;
  }catch(error){
    await pool.end();
    throw error;
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT??3000);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Set PORT to a valid TCP port.');
  const app=await createAiStudioPreview();
  app.listen(port,'0.0.0.0',()=>console.log('Asterfield AI Studio preview is listening on port '+port));
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close());
}
