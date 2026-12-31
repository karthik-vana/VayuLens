import { readFileSync } from 'node:fs';
import { predict, validate } from '../public/engine.mjs';
const model=JSON.parse(readFileSync(new URL('../public/model.json',import.meta.url),'utf8'));

export default function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  const reject=(code,error)=>res.status(code).json({error});
  if(req.method!=='POST') {
    res.setHeader('Allow','POST');
    return reject(405,'Send a JSON POST request.');
  }
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')) return reject(415,'Use application/json.');
  if(Number(req.headers['content-length'])>1024) return reject(413,'Maximum 1 KiB.');
  let args;
  try {
    args=req.body;
    const raw=typeof args==='string'?args:JSON.stringify(args);
    if(Buffer.byteLength(raw)>1024) return reject(413,'Maximum 1 KiB.');
    if(typeof args==='string') args=JSON.parse(args);
  } catch { return reject(400,'Invalid JSON.'); }
  try { validate(model,args); } catch(err) { return reject(422,err.message); }
  try {
    const r=predict(model,args);
    console.info(JSON.stringify({event:'forecast',model:r.model,limited:r.limited}));
    return res.status(200).json({...r,version:model.version,scale:'India AQI',advisory:'Estimate only. Check CPCB for official conditions.'});
  } catch {
    console.error('forecast_failed');
    return reject(503,'Forecast unavailable.');
  }
}
