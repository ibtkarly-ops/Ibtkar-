// tiny static server with SPA fallback (used by `npm run serve` and the tests)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const MIME={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.txt':'text/plain','.xml':'application/xml'};
export function serve(root, port=0){
  return new Promise(res=>{
    const s=http.createServer((req,rsp)=>{
      let p=decodeURIComponent(new URL(req.url,'http://x').pathname);
      let f=path.join(root,p);
      if(!f.startsWith(root)){rsp.writeHead(403);return rsp.end()}
      if(fs.existsSync(f)&&fs.statSync(f).isDirectory()) f=path.join(f,'index.html');
      if(!fs.existsSync(f)){ if(/\.[a-z0-9]{2,5}$/i.test(p)){rsp.writeHead(404);return rsp.end('nf')} f=path.join(root,'index.html'); }
      const ext=path.extname(f);
      rsp.writeHead(200,{'content-type':MIME[ext]||'application/octet-stream','cache-control':'no-store'});
      fs.createReadStream(f).pipe(rsp);
    });
    s.listen(port,'127.0.0.1',()=>res({server:s,port:s.address().port,close:()=>s.close()}));
  });
}
