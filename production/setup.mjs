import {createServer} from 'node:http';

export function setupServer() {
  return createServer({requestTimeout:15000,headersTimeout:10000}, (req,res)=>{
    const live = ['GET','HEAD'].includes(req.method) && req.url === '/livez';
    res.writeHead(live ? 200 : 503, {
      'Content-Type':'text/plain; charset=utf-8',
      'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff'
    });
    res.end(req.method === 'HEAD' ? undefined :
      live ? 'ok\n' : 'Asterfield ERP is awaiting production configuration. Contact your administrator.\n');
  });
}
