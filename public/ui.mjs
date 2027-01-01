export const $=id=>document.getElementById(id);
export const put=(id,value)=>{$(id).textContent=value;};
export const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
// A new label must never sit over the previous city's pixels while the next image decodes.
export function art(id,item,state=false){
 const img=$(id),key=(state?'s':'c')+item.id,url='/art/'+key+'.webp';
 if(img.getAttribute('src')===url&&img.dataset.loaded!=='error')return;
 img.alt='Illustration inspired by '+item.place;
 img.dataset.loaded='pending';
 const current=()=>img.getAttribute('src')===url;
 img.onload=()=>{if(current()&&img.complete&&img.naturalWidth)img.dataset.loaded='yes';};
 img.onerror=()=>{if(current()&&img.complete&&!img.naturalWidth)img.dataset.loaded='error';};
 img.src=url;
 if(img.complete&&img.naturalWidth)img.dataset.loaded='yes';
}
export const pressed=(id,test)=>$(id).setAttribute('aria-pressed',String(test));
export const now=()=>Math.floor(Date.now()/1000);
export const num=(n,unit='')=>Number.isFinite(n)?String(+n.toFixed(1))+unit:'—';
export function info(title,...lines){
  put('infoTitle',title);
  $('infoBody').replaceChildren(...lines.map(t=>node('p',t)));
  $('info').showModal();
}
export const stamp=(options)=>{const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',...options});return t=>fmt.format(t*1000);};
export const hours=stamp({hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const day=stamp({day:'numeric',month:'short'});
export const time=t=>day(t)+' · '+hours(t)+' IST';
export const midnight=t=>Math.floor((t+19800)/86400)*86400-19800;
export const fresh=(at,t)=>Number.isSafeInteger(at)&&at>=t-7200&&at<=t+600;
// One provider may be temporarily missing. Retain only a fresh value for that same location.
// Preserve each original time so a partial refresh can never extend its usable age.
export function mergeFeeds(prior,next,t){
 const locations={};
 for(const name of new Set([...Object.keys(prior?.locations??{}),...Object.keys(next.locations)])){
  const row={};
  for(const key of ['air','weather']){
   const a=prior?.locations[name]?.[key],b=next.locations[name]?.[key];
   const old=fresh(a?.at,t)?a:null;
   const chosen=fresh(b?.at,t)&&(!old||b.at>=old.at)?b:old;
   if(chosen)row[key]=chosen;
  }
  if(row.air||row.weather)locations[name]=row;
 }
 return {issued:next.issued,locations};
}
export function outlook(air,index,t){
  return (air?.hourly??[]).map((row,i)=>[air.start+i*3600,row[index]]).filter(([sec])=>sec>t);
}
export function svg(parent,tag,attrs,text){
 const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
 if(text!==undefined)e.textContent=text;
 parent.append(e);return e;
}
export async function timedFetch(url,ms){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),ms);
 try{return await fetch(url,{signal:controller.signal});}
 finally{clearTimeout(timer);}
}
export async function data(name){
 const r=await timedFetch('/'+name+'.json',15000);
 if(!r.ok)throw Error(name);
 return r.json();
}
const icons={
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
 calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM8 3v4m8-4v4M3 10h18M8 14h2m4 0h2m-8 3h2',
 map:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15',
 spark:'M10 3q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6m-2 11v5m-2.5-2.5h5',
 bars:'M4 21V11h4v10zm6 0V3h4v18zm6 0V7h4v14z',
 info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.5',
 pin:'M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 down:'m6 9 6 6 6-6', refresh:'M20 9a8.5 8.5 0 1 0 0 6M20 4v5h-5',
 air:'M3 12h11q6 0 6-4a4 4 0 0 0-8 0M5 7h3M5 16h11q5 0 3 4m-13 0h5',
 wind:'M3 8h7a3 3 0 1 0-3-3M2 12h16a3 3 0 1 0-3-3M4 16h8a3 3 0 1 1-3 3',
 thermo:'M10 14V5a2.5 2.5 0 0 1 5 0v9a4.5 4.5 0 1 1-5 0ZM12.5 17v-6M18 6h3m-3 4h2',
 drop:'M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13Zm-3 13q0 2 2 3',
 go:'M4 12h16m-6-6 6 6-6 6',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
 expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',play:'M6 3v18l14-9Z',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
 cloud:'M7 19a5 5 0 1 1 .3-10A7 7 0 0 1 21 12a4 4 0 0 1-3 7Z',
 rain:'M5 15a4 4 0 0 1 1-8 7 7 0 0 1 14 2 3 3 0 0 1 0 6M9 14l-2 5m7-5-3 8m8-8-2 5'
};
export function icon(el,name){
 const s=svg(el,'svg',{viewBox:'0 0 24 24','aria-hidden':true,class:'icon'});
 svg(s,'path',{d:icons[name]});
}
