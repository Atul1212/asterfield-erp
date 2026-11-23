import {serveRegisterApi} from './register-api.mjs';
import {serveSchoolApi} from './school-api.mjs';
import {schoolRoles} from './school-modules.mjs';
import {createServer} from 'node:http';
import {serveWebsite} from './website.mjs';

const session = '__Host-erp-session';
const attempt = '__Host-erp-attempt';
const cookie = (name,value,age) => `${name}=${value}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Lax`;
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const html = content => '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Asterfield · Staff and student access</title><main>'+content+'</main></html>';

export function productionServer({origin, store, oidc, ready, schemaReady, operations, school, publicSchoolCampus, log = console}) {
  return createServer({requestTimeout:15000, headersTimeout:10000}, async (req,res)=>{
    const send = (status,body='',headers={})=>{
      res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
        'Strict-Transport-Security':'max-age=31536000','Referrer-Policy':'no-referrer',
        'X-Content-Type-Options':'nosniff',...headers});
      res.end(body);
    };
    if (req.method==='GET' && req.url==='/livez') return send(200,'ok',{'Content-Type':'text/plain; charset=utf-8'});
    if (req.headers.host!==origin.host || !req.url?.startsWith('/') || req.url.startsWith('//')) return send(400);
    const url = new URL(req.url,origin);
    if (url.origin!==origin.origin) return send(400);
    if (serveWebsite(req,res,url.pathname)) return;
    const cookies = Object.fromEntries((req.headers.cookie??'').split(';').map(v=>v.trim().split('=',2)));
    const userToken = cookies[session];
    try {
      if(school&&url.pathname.startsWith('/api/school/')){
        const memberships=url.pathname==='/api/school/admissions'?[]:await store.memberships(userToken);
        return await serveSchoolApi({req,res,url,origin,school,memberships,publicCampus:publicSchoolCampus});
      }
      if(operations && (url.pathname.startsWith('/api/office/')||url.pathname==='/api/attendance')){
        return await serveRegisterApi({req,res,url,origin,operations,memberships:await store.memberships(userToken)});
      }
      if(req.method==='GET' && url.pathname==='/readyz' && schemaReady){
        const version=await schemaReady();
        return send(200,JSON.stringify({migration:version}),{'Content-Type':'application/json; charset=utf-8'});
      }
      if (req.method==='GET' && url.pathname==='/healthz') {
        await ready();
        return send(200,'ok',{'Content-Type':'text/plain; charset=utf-8'});
      }
      if (req.method==='GET' && url.pathname==='/portal') {
        const memberships = await store.memberships(userToken);
        return send(200,html('<h1>Asterfield Campus Access</h1>' +
          (memberships.length ? '<h2>Your campus memberships</h2><ul>'+memberships.map(m=>`<li>${escape(m.institution)} · ${escape(m.campus)} · ${escape(m.role)}${school&&schoolRoles.includes(m.role) ? ' · <a href="/school.html?campus='+encodeURIComponent(m.campus_id)+'&amp;institution='+encodeURIComponent(m.institution_id)+'">Open School ERP</a>' : operations ? ' · <a href="/register.html?campus='+encodeURIComponent(m.campus_id)+'&amp;institution='+encodeURIComponent(m.institution_id)+'">Open demo registers</a>' : ''}</li>`).join('')+
            '</ul><form action="/auth/logout" method="post"><button>Sign out</button></form>' :
            '<p><a href="/auth/login">Sign in with your institution</a></p>')));
      }
      if (req.method==='GET' && url.pathname==='/auth/login') {
        const {location,...checks} = await oidc.begin();
        const pending = await store.startAttempt(checks);
        return send(303,'',{Location:location,'Set-Cookie':cookie(attempt,pending,600)});
      }
      if (req.method==='GET' && url.pathname==='/auth/callback') {
        res.setHeader('Set-Cookie',cookie(attempt,'',0));
        const checks = await store.takeAttempt(cookies[attempt]);
        if (!checks) return send(400,html('<h1>Sign-in expired. Start again.</h1>'));
        let claims;
        try { claims = await oidc.complete(url,checks); }
        catch { return send(400,html('<h1>Sign-in could not be verified.</h1>')); }
        const token = await store.openSession(claims.iss,claims.sub,userToken);
        if (!token) return send(403,html('<h1>No active campus membership</h1>'));
        return send(303,'',{Location:'/portal', 'Set-Cookie':[cookie(attempt,'',0),cookie(session,token,28800)]});
      }
      if (req.method==='POST' && url.pathname==='/auth/logout') {
        if (req.headers.origin !== origin.origin) return send(403);
        await store.closeSession(userToken);
        return send(303,'',{Location:'/portal', 'Set-Cookie':cookie(session,'',0)});
      }
      return send(404,html('<h1>Page not found</h1>'));
    } catch (error) {
      log.error({event:'production_request_failed',code:error.code||'internal'});
      return send(503,html('<h1>Service temporarily unavailable</h1>'));
    }
  });
}
