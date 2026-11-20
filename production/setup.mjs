import {createServer} from 'node:http';
import {sendPublic,serveWebsite} from './website.mjs';

export function setupServer() {
  return createServer({requestTimeout:15000,headersTimeout:10000}, (req,res)=>{
    const path=req.url?.split('?',1)[0];
    if (serveWebsite(req,res,path)) return;
    if (['GET','HEAD'].includes(req.method) && path==='/livez') {
      return sendPublic(res,200,'text/plain; charset=utf-8','ok\n',req.method);
    }
    if (['GET','HEAD'].includes(req.method) && path==='/portal') {
      return sendPublic(res,503,'text/html; charset=utf-8',`<!doctype html><html lang="en">
        <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Campus Portal | Asterfield College</title><link rel="stylesheet" href="/site.css">
        <main class="section"><div class="wrap"><p class="eyebrow">ASTERFIELD COLLEGE</p>
        <h2>Campus Portal is not available yet.</h2><p>Institutional sign-in is still being set up.</p>
        <p><a class="button primary" href="/">Return to the college website</a></p></div></main></html>`,req.method);
    }
    sendPublic(res,503,'text/plain; charset=utf-8','Service unavailable.\n',req.method);
  });
}
