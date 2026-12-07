import { createServer } from 'node:http';
import { createReadStream, mkdirSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { createDatabase, statuses } from './db.mjs';
import { directory, programs, roles } from './public/data.mjs';
import {events as websiteEvents} from './public/catalog.mjs';
import {createLocalAccess} from './local-access.mjs';
import {documentRequestLimit} from './person-documents.mjs';

const root=fileURLToPath(new URL('.',import.meta.url));
const publicDir=resolve(root,'public');
const contentTypes={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml'};
const allowedHosts=new Set(['localhost','127.0.0.1','[::1]']);
const inr=new Set(directory.map(record=>record.id));
const validDay=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().startsWith(value+'T');
const clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max+1):'';
const owns=(object,key)=>Object.hasOwn(object,key);

async function input(req,limit=16_384) {
  if (!(req.headers['content-type']||'').startsWith('application/json')) throw Object.assign(Error('JSON required.'),{status:415});
  const chunks=[];
  let length=0;
  for await (const chunk of req) {
    length+=chunk.length;
    if (length>limit) throw Object.assign(Error('Request too large.'),{status:413});
    chunks.push(chunk);
  }
  let value;
  try { value=JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw Object.assign(Error('Invalid JSON.'),{status:400}); }
  if (!value||typeof value!=='object'||Array.isArray(value)) throw Object.assign(Error('JSON object required.'),{status:400});
  return value;
}

export function createApp(filename,{accessFile,bootstrapPassword,schoolPreview,cloudPreview}={}) {
  if (process.env.NODE_ENV==='production'&&!cloudPreview) throw new Error('Use npm start for the production ERP entry point.');
  const access=accessFile?createLocalAccess(accessFile,bootstrapPassword,{
    cloudPreview:!!cloudPreview,initDemo:cloudPreview?.initDemo
  }):null;
  const db=createDatabase(filename);
  const sessions=new Map(), updates=new Set();
  function notifyAdmissions(){
    for(const stream of updates) stream.write('event: admissions\ndata: {}\n\n');
  }
  const server=createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','same-origin');
    const ancestors=cloudPreview?"'self' https://aistudio.google.com":"'none'";
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; frame-ancestors "+ancestors+"; base-uri 'none'; form-action 'self'");
    const send=(status,payload,headers={})=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});
      res.end(JSON.stringify(payload));
    };
    try {
      const host=req.headers.host;
      if(typeof host!=='string'||!/^(?:[A-Za-z0-9.-]+|\[::1\])(?::\d{1,5})?$/.test(host))return send(400,{error:'Invalid request host.'});
      let base=new URL('http://'+host);
      const loopback=allowedHosts.has(base.hostname);
      if(!cloudPreview&&!loopback) return send(403,{error:'Open the demo from localhost.'});
      if(cloudPreview?.origin&&(!loopback&&base.host!==cloudPreview.origin.host))
        return send(403,{error:'Open the configured preview origin.'});
      if(cloudPreview?.origin)base=cloudPreview.origin;
      else if(cloudPreview&&!loopback)base.protocol='https:';
      const pathname=new URL(req.url,base).pathname;
      const method=req.method;
      const token=(req.headers.cookie||'').match(/(?:^|;\s*)asterfield_demo=([a-f0-9]{48})(?:;|$)/)?.[1];
      let session=sessions.get(token);
      if (session && session.expires<Date.now()) { sessions.delete(token); session=undefined; }
      const role=session?.role;
      const allows=(key,demoRole)=>{
        if(!access)return role===demoRole;
        const me=access.principal(req);
        return !!me&&!me.mustChange&&me.permissions.includes(key);
      };
      if (pathname.startsWith('/api/')) {
        if (!['GET','HEAD'].includes(method)&&(cloudPreview||req.headers.origin)&&req.headers.origin!==base.origin)
          return send(403,{error:'Cross-origin request denied.'});
        let requestBody;
        const readInput=()=>requestBody??=input(req,pathname==='/api/access/person-documents'&&method==='POST'?documentRequestLimit:undefined);
        if(schoolPreview&&await schoolPreview({req,res,pathname,url:new URL(req.url,base),origin:base,send,
          input:readInput,local:access?.principal(req),studentMapping:access?.studentMapping}))return;
        if (pathname.startsWith('/api/access/')&&access) return await access.handle(req,pathname,send,readInput,access.principal(req),db.enquiry,file=>{
          res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="record.'+file.extension+'"',
            'Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; sandbox"});
          res.end(file.content);
        });
        if(pathname==='/api/content'&&method==='GET')
          return send(200,access?access.publishedContent():{programs,events:websiteEvents});
        if (pathname==='/api/session'&&access) return send(404,{error:'Use the local identity portal.'});
        if (pathname==='/api/session'&&method==='GET') return send(200,{role:role||null});
        if (pathname==='/api/session'&&method==='POST') {
          const body=await input(req);
          if(typeof body.role!=='string'||!owns(roles,body.role)) return send(400,{error:'Choose a demo role.'});
          for(const [key,value] of sessions) if(value.expires<Date.now()) sessions.delete(key);
          if(token) sessions.delete(token);
          const nextToken=randomBytes(24).toString('hex');
          sessions.set(nextToken,{role:body.role,expires:Date.now()+8*3600_000});
          return send(200,{role:body.role},{'Set-Cookie':`asterfield_demo=${nextToken}; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800`});
        }
        if(pathname==='/api/session'&&method==='DELETE'){
          sessions.delete(token);
          return send(200,{role:null},{'Set-Cookie':'asterfield_demo=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'});
        }
        if(pathname==='/api/enquiries'&&method==='POST'){
          const body=await input(req);
          const name=clean(body.name,80),email=clean(body.email,160),message=clean(body.message,1000);
          const requestId=body.requestId;
          if(name.length<2||name.length>80||email.length>160||!/^\S+@\S+\.\S+$/.test(email)||
              !(access?access.publishedProgram(body.programId):programs.some(p=>p.id===body.programId))||message.length>1000||body.consent!==true||
              (requestId!==undefined&&(typeof requestId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)))){
            return send(400,{error:'Check your name, email, programme and consent.'});
          }
          const result=db.create({name,email,programId:body.programId,message,requestId});
          if(!result.replayed)notifyAdmissions();
          return send(result.replayed?200:201,result);
        }
        if(pathname==='/api/enquiries/stream'&&method==='GET'){
          if(!allows('admissions.read','admin')) return send(403,{error:'Admissions read access required.'});
          res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive'});
          res.write(': ready\n\n');
          updates.add(res);
          const keep=setInterval(()=>{
            if(access?!allows('admissions.read','admin'):(!sessions.has(token)||session.expires<Date.now())) return res.end();
            res.write(': heartbeat\n\n');
          },15000);
          res.on('close',()=>{updates.delete(res);clearInterval(keep);});
          return;
        }
        if(pathname==='/api/enquiries'&&method==='GET'){
          if(!allows('admissions.read','admin')) return send(403,{error:'Admissions read access required.'});
          return send(200,{records:db.list().map(row=>{
            const placement=access?.schoolAdmission(row.id);
            return placement?{...row,status:'Admitted',student_id:placement.student_id}:row;
          })});
        }
        const enquiryId=pathname.match(/^\/api\/enquiries\/(AST-(?:E\d{4}|[A-F0-9]{10}))$/)?.[1];
        if(enquiryId&&['PATCH','GET'].includes(method)){
          const permission=method==='PATCH'?'admissions.review':'admissions.read';
          if(!allows(permission,'admin')) return send(403,{error:'Admissions permission required.'});
          if(method==='GET') return send(200,{history:db.history(enquiryId)});
          if(access?.schoolAdmission(enquiryId))return send(409,{error:'This enquiry already has an admitted student.'});
          const body=await input(req);
          if(!allows(permission,'admin')) return send(403,{error:'Admissions permission required.'});
          if(!statuses.includes(body.status)||!statuses.includes(body.expected)) return send(400,{error:'Invalid status.'});
          const note=clean(body.note,500);
          if(note.length>500||(body.status==='Closed'&&note.length<5))return send(400,{error:'Add a closure reason of at least 5 characters.'});
          const result=db.transition(enquiryId,body.status,body.expected,access?.principal(req)?.username,note);
          if(result===null)return send(404,{error:'Enquiry not found.'});
          if(result===false)return send(409,{error:'Invalid transition or status changed. Refresh and try again.'});
          notifyAdmissions();
          return send(200,result);
        }
        if(pathname==='/api/attendance'&&['GET','PUT'].includes(method)){
          if(access)return send(403,{error:'Use the assigned class attendance register.'});
          const permission=method==='PUT'?'attendance.write':'attendance.read';
          if(!allows(permission,'faculty'))return send(403,{error:'Attendance permission required.'});
          const body=method==='PUT'?await input(req):null;
          if(body&&!allows(permission,'faculty'))return send(403,{error:'Attendance permission required.'});
          const date=body?.date??new URL(req.url,base).searchParams.get('date');
          if(!validDay(date))return send(400,{error:'Choose a valid class date.'});
          if(body){
            const records=body.records;
            if(!Array.isArray(records)||records.length!==inr.size||new Set(records.map(r=>r?.studentId)).size!==inr.size||
              !records.every(r=>inr.has(r?.studentId)&&['Present','Absent','Late'].includes(r?.status)))return send(400,{error:'Select a status for the entire assigned roster.'});
            db.mark(date,records);
          }
          return send(200,{records:db.attendance(date)});
        }
        return send(404,{error:'API route not found.'});
      }
      if(!['HEAD','GET'].includes(method))return send(405,{error:'Method not allowed.'});
      const page=pathname==='/'?'index.html':pathname==='/portal'||pathname==='/portal/'?(access?'access.html':'portal.html'):decodeURIComponent(pathname).slice(1);
      const file=resolve(publicDir,page);
      if(!file.startsWith(publicDir+sep)||!contentTypes[extname(file)])return send(404,{error:'Page not found.'});
      const stat=statSync(file,{throwIfNoEntry:false});
      if(!stat?.isFile())return send(404,{error:'Page not found.'});
      res.writeHead(200,{'Content-Type':contentTypes[extname(file)],'Content-Length':stat.size,'Cache-Control':'no-cache'});
      if(method==='HEAD')res.end();else createReadStream(file).pipe(res);
    }catch(error){
      if(!res.headersSent)send(error.status||500,{error:error.status?error.message:'The demo service could not complete that request.'});
      else res.end();
      if(!error.status)console.error(error);
    }
  });
  server.on('close',()=>{db.close();access?.close();});
  return server;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const dataDir=resolve(root,'data');
  mkdirSync(dataDir,{recursive:true});
  const port=Number(process.env.PORT||4173);
  const useAccess=process.argv.includes('--local-access');
  const options=useAccess?{accessFile:resolve(dataDir,'local-access.sqlite'),bootstrapPassword:process.env.ASTERFIELD_ADMIN_PASSWORD}:{};
  createApp(resolve(dataDir,useAccess?'college-access.sqlite':'college.sqlite'),options)
    .listen(port,'127.0.0.1',()=>console.log(`Asterfield College is ready at http://127.0.0.1:${port}/portal`));
}
