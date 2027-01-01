import { points } from '../public/places.mjs';

// Fixed public points only. User-supplied coordinates, locations and URLs are never forwarded.
export {points};
const coords = group=>new URLSearchParams({latitude:group.map(p=>p.lat).join(','),longitude:group.map(p=>p.lon).join(','),timeformat:'unixtime',timezone:'Asia/Kolkata'});
const airURL=group=>'https://air-quality-api.open-meteo.com/v1/air-quality?'+coords(group)+'&current=pm2_5,pm10&hourly=pm2_5,pm10&forecast_days=7';
const wxURL=group=>'https://api.open-meteo.com/v1/forecast?'+coords(group)+'&current=temperature_2m,wind_speed_10m,relative_humidity_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&forecast_days=7';
const valid=(v,max,min=0)=>Number.isFinite(v)&&v>=min&&v<=max?v:null;
export const recent=(v,now)=>Number.isSafeInteger(v)&&v<=now+600&&v>=now-7200;
function near(data,p){
  return data && valid(data.latitude,90,-90)!=null && valid(data.longitude,180,-180)!=null &&
    Math.abs(data.latitude-p.lat)<0.85 && Math.abs(data.longitude-p.lon)<0.85;
}
// Return a daily mean only for complete calendar days in Indian Standard Time.
const midnight=t=>Math.floor((t+19800)/86400)*86400-19800;
function mean(series,offset){
  const vals=series?.slice(offset,offset+24);
  if(!Array.isArray(vals)||vals.length!==24||vals.some(v=>valid(v,5000)===null))return null;
  return Math.round(vals.reduce((s,v)=>s+v,0)*10/24)/10;
}
function particleDays(h,now){
  const days={};
  for(let i=0;i<7;i++){
    const at=midnight(now)+i*86400;
    const idx=h.time.indexOf(at);
    if(idx<0||!Array.from({length:24},(_,j)=>h.time[idx+j]===at+j*3600).every(Boolean))continue;
    days[at]=[mean(h.pm2_5,idx),mean(h.pm10,idx)];
  }
  return days;
}
function weatherDays(w,now){
  const d=w.daily,u=w.daily_units,days={};
  if(!Array.isArray(d?.time)||u?.temperature_2m_min!=='°C'||u.temperature_2m_max!=='°C')return days;
  for(let i=0;i<7;i++){
    const at=midnight(now)+i*86400;
    if(d.time[i]!==at)continue;
    const low=valid(d.temperature_2m_min?.[i],65,-60),high=valid(d.temperature_2m_max?.[i],65,-60);
    if(low===null||high===null||low>high)continue;
    days[at]={low,high,rain:u.precipitation_probability_max==='%'?valid(d.precipitation_probability_max?.[i],100):null,
      code:u.weather_code==='wmo code'?valid(d.weather_code?.[i],99):null};
  }
  return days;
}
export function parseBatch(air,wx,now,selected=points){
  const locations={};
  for(const [i,point] of selected.entries()){
    const a=air?.[i],w=wx?.[i],c=a?.current,t=w?.current;
    const row={};
    if(near(a,point)&&recent(c?.time,now)&&a.current_units?.pm2_5==='μg/m³'&&a.current_units?.pm10==='μg/m³'){
      const fine=valid(c.pm2_5,5000),coarse=valid(c.pm10,5000);
      if(fine!==null||coarse!==null){
        row.air={at:c.time,fine,coarse};
        const h=a.hourly;
        if(Array.isArray(h?.time)&&a.hourly_units?.pm2_5==='μg/m³'&&a.hourly_units?.pm10==='μg/m³'){
          row.air.days=particleDays(h,now);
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
      row.weather={days:weatherDays(w,now),at:t.time,temp:valid(t.temperature_2m,65,-60),wind:valid(t.wind_speed_10m,500),humidity:valid(t.relative_humidity_2m,100)};
    }
    if(row.air||row.weather)locations[point.name]=row;
  }
  return {issued:now,locations};
}
async function read(url,count) {
  const res=await fetch(url,{signal:AbortSignal.timeout(8000),redirect:'error'});
  if(!res.ok)throw Object.assign(Error('Provider error'),{status:res.status});
  const body=await res.json();
  if(!Array.isArray(body)||body.length!==count)throw Error('Unexpected location count');
  return body;
}
// The app requests just one fixed group. The original all-city URL stays available.
const groups=Array.from({length:Math.ceil(points.length/8)},(_,i)=>points.slice(i*8,i*8+8));
export async function loadConditions(request=read,batch=null){
  const selected=batch===null?points:groups[batch];
  const weatherGroups=batch===null?groups:[selected];
  const [air,...weather]=await Promise.allSettled([
    request(airURL(selected),selected.length),
    ...weatherGroups.map(group=>request(wxURL(group),group.length))
  ]);
  // A missing group must not change the correspondence between rows and cities.
  const rows=weather.flatMap((result,i)=>result.value??Array(weatherGroups[i].length).fill(null));
  const data=parseBatch(air.value,rows,Math.floor(Date.now()/1000),selected);
  const status=x=>x.status==='fulfilled'?'ok':x.reason?.status??x.reason?.name??'unavailable';
  const locations=Object.values(data.locations);
  console.info(JSON.stringify({event:'conditions',air:status(air),weather:weather.map(status),
    airPoints:locations.filter(r=>r.air).length,weatherPoints:locations.filter(r=>r.weather).length}));
  return data;
}
const caches=new Map();
export default async function handler(req,res){
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Use GET.'});}
  const query=req.url?.includes('?')?req.url.slice(req.url.indexOf('?')):'';
  if(query&&!/^\?group=[0-5]$/.test(query))return res.status(400).json({error:'Choose a group from 0 through 5 or omit the query.'});
  const group=query?Number(query.slice(-1)):null;
  if(!caches.has(group))caches.set(group,{lastAttempt:-Infinity});
  const slot=caches.get(group);
  const now=Math.floor(Date.now()/1000);
  if(!slot.pending&&(!slot.memo||now-slot.memo.issued>=900)&&now-slot.lastAttempt>=180){
    slot.lastAttempt=now;
    slot.pending=loadConditions(read,group).then(fresh=>{
      if(Object.keys(fresh.locations).length)slot.memo=fresh;
    }).finally(()=>{slot.pending=null;});
  }
  if(slot.pending)await slot.pending;
  if(!slot.memo||now-slot.memo.issued>1800){
    res.setHeader('Cache-Control','public, max-age=30, s-maxage=90');
    return res.status(503).json({error:'Current estimates unavailable.'});
  }
  res.setHeader('Cache-Control','public, max-age=120, s-maxage=900, stale-while-revalidate=300');
  return res.status(200).json(slot.memo);
}
