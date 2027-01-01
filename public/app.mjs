import {$,put,node,icon,art,now,fresh,timedFetch,mergeFeeds} from './ui.mjs';
import {points,regions,cities} from './places.mjs';
import {showWeather,initWeather} from './weather.mjs';

let selected=points[0],screen,feed,atlas,forecast,serial=0;
let atlasTask,forecastTask,mapTimer,cityPicked=false;
const groupOf=p=>Math.floor(p.id/8);
const attempts=new Map(),pendingGroups=new Set();
const routes=['today','week','india','predict','models','about'];
const aliases={map:'india',forecast:'predict',controls:'predict',analysis:'week',top:'today'};
const titles=['Today','7 days','India map','Predict AQI','Models','About'];
for(const el of document.querySelectorAll('[data-i]'))icon(el,el.dataset.i);
for(const btn of document.querySelectorAll('.close'))btn.onclick=()=>btn.closest('dialog').close();
function conditions(point){
 const row=feed?.locations[point.name],t=now(),group=groupOf(point);
 const waiting=pendingGroups.has(group)||!attempts.has(group);
 return {air:fresh(row?.air?.at,t)?row.air:null,weather:fresh(row?.weather?.at,t)?row.weather:null,waiting};
}
function paint(){
 if(screen==='today'||screen==='week')showWeather(screen,selected,conditions(selected));
 if(screen==='india')atlas?.update();
}
async function refresh(){
 const group=groupOf(selected);
 if(pendingGroups.has(group))return;
 pendingGroups.add(group);attempts.set(group,now());paint();
 try{
  const r=await timedFetch('/api/air?group='+group,12000);
  if(!r.ok)throw Error();
  const payload=await r.json();
  if(payload.locations&&fresh(payload.issued,now()))feed=mergeFeeds(feed,payload,now());
 }catch{ /* A previously checked reading is still subject to the freshness limit. */ }
 finally{pendingGroups.delete(group);if(group===groupOf(selected))paint();}
}
function tick(){
 if(document.hidden||!['today','week','india'].includes(screen))return;
 if(now()-(attempts.get(groupOf(selected))??0)>=900)refresh();else paint();
}
setInterval(tick,60000);
document.addEventListener('visibilitychange',tick);
initWeather(refresh);
function setCurrent(point){
 if(selected===point)return;
 selected=point;
 put('chosen',point.name);
 forecast?.select(point);
 clearTimeout(mapTimer);
 // Avoid sending requests for every intermediate point when a user moves through the map.
 if(screen==='india')mapTimer=setTimeout(tick,380);
}
// A city chosen in search or prediction should retain its own picture on the map.
function selectMapCity(point){
 cityPicked=true;
 atlas?.select(point);
}
function select(point,target=screen){
 setCurrent(point);
 if(screen!=='india'||target==='india')selectMapCity(point);
 if(screen!==target)location.hash=target;
 else tick();
}
const names={Visakhapatnam:'vizag',Bengaluru:'bangalore',Mumbai:'bombay',Chennai:'madras',Kolkata:'calcutta',Delhi:'new delhi',Rajamahendravaram:'rajahmundry','Sri Vijaya Puram':'port blair',Thiruvananthapuram:'trivandrum',Gurugram:'gurgaon'};
function search(){
 const term=$('search').value.toLowerCase().trim();
 const hits=points.filter(p=>[p.name,regions[p.region].name,names[p.name]].join(' ').toLowerCase().includes(term)).sort((a,b)=>a.name.localeCompare(b.name));
 const root=$('suggestions');root.replaceChildren();
 if(!hits.length)root.append(node('p','No match. Try a state or another city.'));
 for(const p of hits){
  const b=node('button'),title=node('span',p.name);title.append(node('small',regions[p.region].name));
  b.append(title,node('small',cities.includes(p)?'Air + AQI':'Air'));
  b.onclick=()=>{$('picker').close();select(p,['about','models'].includes(screen)?'today':screen);if(screen==='predict')forecast?.present();};
  root.append(b);
 }
}
$('location').onclick=()=>{$('search').value='';search();$('picker').showModal();$('search').focus();};
$('search').oninput=search;
$('search').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('suggestions').querySelector('button')?.click();}};
async function render(){
 if($('answerDialog').open)$('answerDialog').close();
 const req=++serial,route=location.hash.slice(1);
 screen=routes.includes(route)?route:Object.hasOwn(aliases,route)?aliases[route]:'today';
 const pending=screen==='india'&&!atlas||['predict','models'].includes(screen)&&!forecast;
 $('loading').hidden=!pending;
 if(pending)put('loading',screen==='india'?'Opening the map…':'Loading the AQI models…');
 for(const id of routes)$(id).hidden=id!==screen||pending;
 for(const a of document.querySelectorAll('nav a')){
  if(a.hash==='#'+screen)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
 }
 document.title=titles[routes.indexOf(screen)]+' · VayuLens';
 $('credits').hidden=!['today','week','india'].includes(screen);
 $('loadError').hidden=true;
 window.scrollTo(0,0);
 if(req>1)$('main').focus({preventScroll:true});
 tick();
 try{
  if(screen==='india'){
   if(!atlas){
    atlasTask??=import('./atlas.mjs').then(async lib=>{
      const initial=selected;
      const view=await lib.initAtlas(initial,conditions,select,setCurrent);
      if(cityPicked||initial!==selected)view.select(selected);
      return view;
    }).finally(()=>{atlasTask=undefined;});
    atlas=await atlasTask;
    if(req!==serial)return;
    $('loading').hidden=true;$(screen).hidden=false;
   }
   atlas.update();
  }
  if(screen==='predict'||screen==='models'){
   if(!forecast){
    forecastTask??=import('./forecast.mjs').then(async mod=>{
      const initial=selected;
      const view=await mod.initForecast(initial,point=>{selected=point;put('chosen',point.name);selectMapCity(point);});
      if(initial!==selected)view.select(selected);
      return view;
    }).finally(()=>{forecastTask=undefined;});
    forecast=await forecastTask;
    if(req!==serial)return;
    $('loading').hidden=true;$(screen).hidden=false;
   }
   if(req===serial)forecast.visit(screen);
  }
  if(screen==='about'){
   art('aboutArt',selected);const mod=await import('./guide.mjs');mod.guide();
  }
 }catch{if(req===serial){$('loading').hidden=true;$('loadError').hidden=false;}}
}
$('retry').onclick=render;
// A navigation link changes the view, even when the selected tab is clicked again.
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="#"]');
 if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||!routes.includes(a.hash.slice(1)))return;
 e.preventDefault();
 if(location.hash!==a.hash)history.pushState(null,'',a.hash);
 render();
});
history.scrollRestoration='manual';
window.addEventListener('hashchange',render);
render();
