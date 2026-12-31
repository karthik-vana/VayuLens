import air from '../api/air.js';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import handler from '../api/forecast.js';
import conf from '../vercel.json' with {type:'json'};
export async function serve(port=0){
 const server=createServer(async(req,res)=>{
  for(const {key,value} of conf.headers[0].headers)res.setHeader(key,value);
  const path=req.url.split('?')[0];
  if(path==='/api/forecast'||path==='/api/air'){
    let body='';
    req.setEncoding('utf8');
    for await(const chunk of req){body+=chunk;if(body.length>1024)break;}
    req.body=body;res.status=code=>{res.statusCode=code;return res;};
    res.json=obj=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(obj));};
    await (path==='/api/air'?air:handler)(req,res);return;
  }
  const name=path==='/'?'index.html':path.substring(1);
  const type={html:'text/html',mjs:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',webp:'image/webp'}[name.split('.').at(-1)];
  if(type && /^(?:art\/)?[a-zA-Z0-9_-]+\.[a-z]+$/.test(name))try{
    const raw=await readFile(new URL('../public/'+name,import.meta.url));
    res.writeHead(200,{'Content-Type':type});res.end(raw);return;
  }catch{}
  res.writeHead(404);res.end('Not found');
 });
 await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
 return server;
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const s=await serve(Number(process.env.PORT||4173));
 console.log('HawaCast on http://127.0.0.1:'+s.address().port);
}
