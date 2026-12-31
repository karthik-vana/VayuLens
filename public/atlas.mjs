import {cities,regions,points,xy} from './places.mjs';
const $=id=>document.getElementById(id);
const put=(id,text)=>{$(id).textContent=text;};
const stamp=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const time=sec=>stamp.format(sec*1000);
const num=n=>Number.isFinite(n)?String(+n.toFixed(1)):'—';
const now=()=>Math.floor(Date.now()/1000);
export const fresh=(at,t)=>Number.isSafeInteger(at)&&at>=t-7200&&at<=t+600;
export function outlook(air,index,t){
  return (air?.hourly??[]).map((row,i)=>[air.start+i*3600,row[index]]).filter(([sec])=>sec>t);
}
const pollutant=i=>i===0?'PM2.5':'PM10';
let selected,region,payload,index=0,waiting=false,shapes=[],marker;
function art(id,key,place){
  const img=$(id),src='/art/'+key+'.webp';
  if(img.getAttribute('src')!==src){
    img.setAttribute('src',src);
    img.classList.remove('appear');void img.offsetWidth;img.classList.add('appear');
  }
  img.alt='Illustration inspired by '+place;
}
function mark(){
  if(!marker)return;
  shapes.forEach((path,i)=>path.classList.toggle('picked',i===region.id));
  const [x,y]=xy(selected.lat,selected.lon);
  marker.setAttribute('transform','translate('+x+' '+y+')');
  put('mapLabel',selected.name);
}
function postcard(cityView){
  const item=cityView?selected:region;
  art('stateArt',(cityView?'c':'s')+item.id,item.place);
  put('kind',cityView?'City':region.id<28?'State':'Union territory');
  put('stateName',item.name);
  put('stateLandmark',item.place+' · Illustration');
  put('flipArt',cityView?'View region':'View city');
  $('flipArt').setAttribute('aria-label',cityView?'View region · '+region.name:'View city · '+selected.name);
  $('flipArt').onclick=()=>postcard(!cityView);
}
function displayRegion(id,city,cityView=false){
  region=regions[id];
  $('region').value=String(id);
  const choices=[...new Set([region.city,...cities.filter(c=>c.region===id).map(c=>c.name)])];
  $('point').replaceChildren(...choices.map(name=>new Option(name,name)));
  $('point').value=city??region.city;
  selected=points.find(c=>c.name===$('point').value);
  postcard(cityView);
  mark();
  const name=$('point').value;
  put('airTitle',name+' · Current estimates');
  const supported=cities.includes(selected);
  $('openCity').hidden=!supported;
  put('openCity','View '+name+' AQI forecast ↑');
  put('mapNote',supported?'See the separate 4 pm Indian AQI model for this city.':'Hourly estimates only. We have no tested daily AQI model for '+name+'.');
  render(true);
}
export function sync(name){
  const c=cities.find(c=>c.name===name);
  art('cityArt','c'+c.id,c.place);
  put('landmark',c.place+' · Illustration');
  displayRegion(c.region,c.name);
}
function svg(tag,attrs,parent=$('map')){
  const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
  parent.append(e);return e;
}
async function loadMap(){
  try{
    const response=await fetch('/india.json');
    if(!response.ok)throw Error();
    const paths=await response.json();
    if(paths.length!==regions.length)throw Error();
    function pick(node,id,city){
      const label=city??regions[id].name;
      svg('title',{},node).textContent=label;
      node.onpointerenter=()=>put('mapLabel',label);
      node.onpointerleave=()=>put('mapLabel',$('point').value);
      node.onclick=()=>{
        displayRegion(id,city,Boolean(city));
        if(matchMedia('(max-width: 900px)').matches)$('region').scrollIntoView({block:'center'});
      };
    }
    shapes=paths.map((d,id)=>{
      const p=svg('path',{d,'data-region':id,'fill-rule':'evenodd'});
      pick(p,id);return p;
    });
    for(const c of cities){
      const [cx,cy]=xy(c.lat,c.lon);
      const dot=svg('circle',{cx,cy,r:4.7,class:'cityDot','data-city':c.name});
      pick(dot,c.region,c.name);
    }
    marker=svg('g',{class:'selectedPoint'});
    svg('circle',{r:11},marker);svg('circle',{r:5},marker);
    mark();
  }catch{put('mapLabel','Map unavailable. Choose a region from the menu.');}
}
function render(reset=false){
  const t=now(),row=payload?.locations[$('point').value];
  const air=fresh(row?.air?.at,t)?row.air:null;
  const w=fresh(row?.weather?.at,t)?row.weather:null;
  const times=[air?'Particles '+time(air.at):'Particle data unavailable',w?'Weather '+time(w.at):'Weather unavailable'];
  put('asof',!air&&!w?(waiting?'Checking current estimates…':'No recent data. Try Refresh later.') : times.join(' · ')+' · IST');
  $('readings').hidden=!air&&!w;
  for(const [name,v,unit] of [['fine',air?.fine,'µg/m³'],['coarse',air?.coarse,'µg/m³'],['temp',w?.temp,'°C'],['wind',w?.wind,'km/h'],['humidity',w?.humidity,'%']]){
    const d=$(name);d.textContent=num(v);
    if(Number.isFinite(v)){const label=document.createElement('small');label.textContent=unit;d.append(label);}
  }
  const hours=outlook(air,index,t);
  $('outlook').hidden=!hours.length;
  if(!hours.length)return;
  const slider=$('hour');
  slider.max=String(hours.length-1);
  if(reset)slider.value='0';
  for(const [k,id] of ['pm25','pm10'].entries())$(id).setAttribute('aria-pressed',String(index===k));
  const values=hours.map(row=>row[1]).filter(Number.isFinite);
  const peak=Math.max(1,...values),low=Math.min(...values);
  const ticks=[0,Math.floor(hours.length/2),hours.length-1];
  $('hourTicks').replaceChildren(...ticks.map(i=>{
    const tick=document.createElement('span');
    tick.textContent=time(hours[i][0]).slice(-5);
    return tick;
  }));
  const bars=$('skyline');
  bars.replaceChildren(...hours.map(([sec,v],i)=>{
    const bar=document.createElement('i');
    bar.style.height=Number.isFinite(v)?Math.max(3,v/peak*100)+'%':'0';
    bar.title=time(sec)+' · '+num(v)+' µg/m³';
    bar.onclick=()=>{slider.value=String(i);showHour();};
    return bar;
  }));
  function showHour(){
    const i=Number(slider.value),[sec,v]=hours[i];
    for(const [j,bar] of [...bars.children].entries())bar.classList.toggle('on',j===i);
    const text=time(sec)+' IST · '+pollutant(index)+' '+(v==null?'unavailable':num(v)+' µg/m³');
    slider.setAttribute('aria-valuetext',text);
    put('hourValue',text);
  }
  slider.oninput=showHour;showHour();
  put('window',values.length===hours.length?'Lowest '+pollutant(index)+' estimate in the next '+hours.length+' hours is '+num(low)+' µg/m³ at '+time(hours.find(row=>row[1]===low)[0])+' IST. Local conditions may differ.':'Some hours are missing. Gaps are unknown values.');
}
let attempt=0;
async function refresh(){
  if(waiting)return;
  waiting=true;attempt=now();
  $('refresh').disabled=true;put('refresh','Checking…');render();
  try{
    const response=await fetch('/api/air',{signal:AbortSignal.timeout(12000)});
    if(response.ok){
      const value=await response.json();
      if(value.locations&&fresh(value.issued,now()))payload=value;
    }
  }catch{ /* Keep only recently timestamped readings through a brief outage. */ }
  finally{waiting=false;$('refresh').disabled=false;put('refresh','Refresh');render();}
}
export function initAtlas(open){
  $('region').replaceChildren(...regions.map(r=>new Option(r.name,String(r.id))));
  $('region').onchange=()=>displayRegion(+$('region').value);
  $('point').onchange=()=>displayRegion(region.id,$('point').value,true);
  $('syncCity').onclick=()=>sync($('city').value);
  $('openCity').onclick=()=>open($('point').value);
  $('refresh').onclick=refresh;
  $('pm25').onclick=()=>{index=0;render();};
  $('pm10').onclick=()=>{index=1;render();};
  sync($('city').value);
  const observer=new IntersectionObserver(entries=>{
    if(entries.some(e=>e.isIntersecting)){observer.disconnect();loadMap();refresh();}
  },{rootMargin:'600px'});
  observer.observe($('india'));
  function tick(){
    if(document.hidden||!attempt)return;
    if(now()-attempt>=900)refresh();else render();
  }
  window.addEventListener('pageshow',tick);
  document.addEventListener('visibilitychange',tick);
  setInterval(tick,60000);
}
