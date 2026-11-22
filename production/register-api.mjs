import {failure} from '../operations/domain.mjs';

async function jsonBody(req){
  if(req.headers['content-type']?.split(';')[0]!=='application/json')throw failure('JSON required.',415);
  const chunks=[];
  let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    if(size>64*1024)throw failure('Request is too large.',413);
    chunks.push(chunk);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString())}catch{throw failure('Invalid JSON.')}
}
export async function serveRegisterApi({req,res,url,origin,operations,memberships}){
  const send=(code,body)=>{
    res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(JSON.stringify(body));
  };
  try{
    const scope=[url.searchParams.get('institution'),url.searchParams.get('campus')];
    const member=memberships.find(m=>m.institution_id===scope[0]&&m.campus_id===scope[1]);
    if(!member)throw failure('Sign in with an active membership for this campus.',403);
    const args=[scope,member.account_id];
    if(url.pathname==='/api/attendance'){
      const id=url.searchParams.get('session')??'';
      if(!/^[A-Za-z0-9-]{1,100}$/.test(id))throw failure('Choose a valid attendance session.',400);
      if(req.method==='GET')return send(200,await operations.attendance(...args,id));
      if(req.method!=='PUT')throw failure('Method unavailable.',405);
      if(req.headers.origin!==origin.origin)throw failure('Origin mismatch.',403);
      const input=await jsonBody(req);
      if(!input||typeof input!=='object')throw failure('Attendance details required.',400);
      return send(200,await operations.command(...args,'09',{...input,id,action:'markRoster'}));
    }
    if(req.method==='GET'&&url.pathname==='/api/office/register')return send(200,await operations.view(...args));
    const match=/^\/api\/office\/register\/(0[1-9]|1[0-9]|2[0-3])(?:\/history\/([a-zA-Z0-9-]+))?$/.exec(url.pathname);
    if(!match)throw failure('Route not found.',404);
    if(match[2]&&req.method==='GET')return send(200,await operations.history(...args,match[1],match[2]));
    if(req.method!=='POST'||match[2])throw failure('Method unavailable.',405);
    if(req.headers.origin!==origin.origin)throw failure('Origin mismatch.',403);
    return send(200,await operations.command(...args,match[1],await jsonBody(req)));
  }catch(error){
    if(!error.status)throw error;
    return send(error.status,{error:error.message});
  }
}
