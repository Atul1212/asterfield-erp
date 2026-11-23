import {readFileSync} from 'node:fs';

const assets = new Map([
  ['/','index.html','text/html; charset=utf-8'],
  ['/register.html','register.html','text/html; charset=utf-8'],
  ['/register.mjs','register.mjs','text/javascript; charset=utf-8'],
  ['/register-definitions.mjs','register-definitions.mjs','text/javascript; charset=utf-8'],
  ['/module-workflows.mjs','module-workflows.mjs','text/javascript; charset=utf-8'],
  ['/document-types.mjs','document-types.mjs','text/javascript; charset=utf-8'],
  ['/register.css','register.css','text/css; charset=utf-8'],
  ['/site.css','site.css','text/css; charset=utf-8'],
  ['/site.mjs','site.mjs','text/javascript; charset=utf-8'],
  ['/ui.mjs','ui.mjs','text/javascript; charset=utf-8'],
  ['/school-catalog.mjs','school-catalog.mjs','text/javascript; charset=utf-8'],
  ['/school.html','school.html','text/html; charset=utf-8'],
  ['/hosted-school.mjs','hosted-school.mjs','text/javascript; charset=utf-8'],
  ['/school-profile-fields.mjs','school-profile-fields.mjs','text/javascript; charset=utf-8'],
  ['/school-profiles.css','school-profiles.css','text/css; charset=utf-8'],
  ['/catalog.mjs','catalog.mjs','text/javascript; charset=utf-8'],
  ['/crest.svg','crest.svg','image/svg+xml'],
  ['/images/campus.webp','images/campus.webp','image/webp']
].map(([path,file,type])=>{
  let body=readFileSync(new URL('../public/'+file,import.meta.url));
  if (path==='/') body=Buffer.from(body.toString('utf8').replace('<body>','<body data-hosted-public>'));
  return [path,{body,type}];
}));

export function sendPublic(res,status,type,body,method) {
  res.writeHead(status, {
    'Content-Type':type,
    'Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
    'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer',
    'Strict-Transport-Security':'max-age=31536000'
  });
  res.end(method==='HEAD' ? undefined : body);
}

// Only assets needed by the public website are served. Demo portal files are excluded.
export function serveWebsite(req,res,path) {
  const asset=assets.get(path);
  if (!asset || !['GET','HEAD'].includes(req.method)) return false;
  sendPublic(res,200,asset.type,asset.body,req.method);
  return true;
}
