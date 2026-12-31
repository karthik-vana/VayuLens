import { points } from '../public/places.mjs';

// Fixed public points only. User-supplied coordinates, locations and URLs are never forwarded.
export {points};
const coords = new URLSearchParams({latitude:points.map(p=>p.lat).join(','),longitude:points.map(p=>p.lon).join(','),timeformat:'unixtime',timezone:'GMT'});
const airURL='https://air-quality-api.open-meteo.com/v1/air-quality?'+coords+'&current=pm2_5,pm10&hourly=pm2_5,pm10&forecast_days=3';
const wxURL='https://api.open-meteo.com/v1/forecast?'+coords+'&current=temperature_2m,wind_speed_10m,relative_humidity_2m&forecast_days=1';
const valid=(v,max,min=0)=>Number.isFinite(v)&&v>=min&&v<=max?v:null;
export const recent=(v,now)=>Number.isSafeInteger(v)&&v<=now+600&&v>=now-7200;
function near(data,p){
  return data && valid(data.latitude,90,-90)!=null && valid(data.longitude,180,-180)!=null &&
    Math.abs(data.latitude-p.lat)<0.85 && Math.abs(data.longitude-p.lon)<0.85;
}
export function parseBatch(air,wx,now){
  const locations={};
  for(const [i,point] of points.entries()){
    const a=air?.[i],w=wx?.[i],c=a?.current,t=w?.current;
    const row={};
    if(near(a,point)&&recent(c?.time,now)&&a.current_units?.pm2_5==='μg/m³'&&a.current_units?.pm10==='μg/m³'){
      const fine=valid(c.pm2_5,5000),coarse=valid(c.pm10,5000);
      if(fine!==null||coarse!==null){
        row.air={at:c.time,fine,coarse};
        const h=a.hourly;
        if(Array.isArray(h?.time)&&a.hourly_units?.pm2_5==='μg/m³'&&a.hourly_units?.pm10==='μg/m³'){
          const start=h.time.findIndex(v=>v>now);
          const hours=h.time.slice(start,start+24);
          if(start>=0&&hours.length===24&&hours[0]<=now+3600&&hours.every((v,k)=>Number.isSafeInteger(v)&&v===hours[0]+3600*k)){
            row.air.start=hours[0];
            row.air.hourly=hours.map((_,k)=>[valid(h.pm2_5?.[start+k],5000),valid(h.pm10?.[start+k],5000)]);
          }
        }
      }
    }
    if(near(w,point)&&recent(t?.time,now)&&w.current_units?.temperature_2m==='°C'&&w.current_units?.wind_speed_10m==='km/h'&&w.current_units?.relative_humidity_2m==='%'){
      row.weather={at:t.time,temp:valid(t.temperature_2m,65,-60),wind:valid(t.wind_speed_10m,500),humidity:valid(t.relative_humidity_2m,100)};
    }
    if(row.air||row.weather)locations[point.name]=row;
  }
  return {issued:now,locations};
}
async function read(url) {
  const res=await fetch(url,{signal:AbortSignal.timeout(8000),redirect:'error'});
  if(!res.ok)throw Error('Provider error '+res.status);
  const body=await res.json();
  if(!Array.isArray(body)||body.length!==points.length)throw Error('Unexpected location count');
  return body;
}
export async function loadConditions(){
  const [a,w]=await Promise.allSettled([read(airURL),read(wxURL)]);
  const data=parseBatch(a.value,w.value,Math.floor(Date.now()/1000));
  console.info(JSON.stringify({event:'conditions',air:a.status,weather:w.status,points:Object.keys(data.locations).length}));
  return data;
}
let memo,pending;
export default async function handler(req,res){
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Use GET.'});}
  if(req.url?.includes('?'))return res.status(400).json({error:'Use /api/air without parameters.'});
  const now=Math.floor(Date.now()/1000);
  if(!memo||now-memo.issued>=900){
    pending??=loadConditions().finally(()=>{pending=null;});
    const fresh=await pending;
    if(Object.keys(fresh.locations).length)memo=fresh;
  }
  if(!memo||now-memo.issued>1800){
    res.setHeader('Cache-Control','public, max-age=30, s-maxage=90');
    return res.status(503).json({error:'Current estimates unavailable.'});
  }
  res.setHeader('Cache-Control','public, max-age=120, s-maxage=900, stale-while-revalidate=300');
  return res.status(200).json(memo);
}
