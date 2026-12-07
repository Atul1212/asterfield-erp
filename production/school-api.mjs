import {schoolError} from './school-store.mjs';

async function body(req,limit=65536){
  if(req.headers['content-type']?.split(';')[0]!=='application/json')throw schoolError(415,'JSON required.');
  let size=0;
  const chunks=[];
  for await(const chunk of req){
    size+=chunk.length;
    if(size>limit){req.resume();throw schoolError(413,'Request too large.');}
    chunks.push(chunk);
  }
  try{
    const value=JSON.parse(Buffer.concat(chunks).toString());
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error();
    return value;
  }catch{throw schoolError(400,'Valid JSON object required.')}
}

export async function serveSchoolApi({req,res,url,origin,school,memberships,publicCampus}){
  const send=(status,data)=>{
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(JSON.stringify(data));
  };
  try{
    if(url.pathname==='/api/school/admissions'){
      const enabled=Boolean(publicCampus&&await school.workspace(publicCampus));
      if(req.method==='GET')return send(200,{enabled});
      if(!enabled)throw schoolError(404,'Online admissions are unavailable.');
      if(req.method!=='POST')throw schoolError(405,'Method unavailable.');
      if(req.headers.origin!==origin.origin)throw schoolError(403,'Origin mismatch.');
      return send(201,await school.enquiry(publicCampus,await body(req)));
    }
    const campus=url.searchParams.get('campus'),institution=url.searchParams.get('institution');
    const matches=memberships.filter(m=>m.campus_id===campus&&m.institution_id===institution);
    if(!matches.length)throw schoolError(403,'Active campus membership required.');
    const context={campus,actor:matches[0].account_id,roles:matches.map(m=>m.role)};
    if(!await school.workspace(campus))throw schoolError(404,'School workspace is unavailable for this campus.');
    if(req.method==='GET'&&url.pathname==='/api/school/workspace')return send(200,await school.directory(context));
    if(req.method==='GET'&&url.pathname==='/api/school/reports')return send(200,await school.report(context));
    if(req.method==='GET'&&url.pathname==='/api/school/payroll')return send(200,await school.payroll(context,url.searchParams.get('month')));
    const document=/^\/api\/school\/documents\/([a-zA-Z0-9-]{1,100})$/.exec(url.pathname);
    if(req.method==='GET'&&document){
      const bytes=await school.document(context,document[1]);
      res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="school-document.pdf"',
        'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return res.end(bytes);
    }
    if(req.method==='POST'&&url.pathname==='/api/school/documents'){
      if(req.headers.origin!==origin.origin)throw schoolError(403,'Origin mismatch.');
      if(!context.roles.includes('registrar'))throw schoolError(403,'Document access denied.');
      const upload=await body(req,2800000);
      if(!['document-student','document-faculty'].includes(upload.action))throw schoolError(400,'Choose a document owner.');
      return send(201,await school.command(context,upload));
    }
    if(req.method==='GET'&&url.pathname==='/api/school/module-controls')return send(200,await school.moduleAdmin(context));
    if(req.method==='GET'&&url.pathname==='/api/school/faculty')return send(200,await school.facultyDirectory(context));
    const faculty=/^\/api\/school\/faculty\/([a-zA-Z0-9-]{1,100})$/.exec(url.pathname);
    if(req.method==='GET'&&faculty)return send(200,await school.facultyProfile(context,faculty[1]));
    const resource=/^\/api\/school\/(classes|students)\/([a-zA-Z0-9-]{1,100})$/.exec(url.pathname);
    if(req.method==='GET'&&resource){
      const [,kind,id]=resource;
      return send(200,kind==='classes'?await school.classView(context,id,url.searchParams.get('date')):await school.profile(context,id));
    }
    if(req.method==='POST'&&url.pathname==='/api/school/commands'){
      if(req.headers.origin!==origin.origin)throw schoolError(403,'Origin mismatch.');
      return send(200,await school.command(context,await body(req)));
    }
    throw schoolError(404,'School route not found.');
  }catch(error){
    if(!error.status)throw error;
    return send(error.status,{error:error.message});
  }
}
