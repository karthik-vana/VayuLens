import {cities,points,regions,xy} from './places.mjs';
import {$,put,svg,art,pressed,data,num,time} from './ui.mjs';
export {fresh,outlook} from './ui.mjs';

// Label centre and optional leader coordinates in the same projection as india.json.
export const anchors=[
 [319,442,242,434],[506,148,498,193],[460,223],[343,239],[312,387,265,339],
 [76,443,121,447],[64,305],[97,171,158,174],[262,98,183,117],[332,281],
 [163,454],[100,543,168,549],[204,297],[156,359],[550,267,491,259],[429,260,442,242],
 [514,320,472,291],[563,228,497,235],[321,340],[77,112,143,131],[107,223],
 [379,170,389,201],[237,577,207,541],[217,394],[402,281,449,280],[251,223],
 [305,132,219,151],[425,348,378,303],[485,585,470,518],[80,142,172,140],
 [40,387,103,351],[287,177,179,183],[52,68,139,79],[179,52],[43,582,103,589.55],[300,514,228.4,517.1]
];
const lineBreaks={0:['Andhra','Pradesh'],1:['Arunachal','Pradesh'],10:['Karnataka'],12:['Madhya','Pradesh'],25:['Uttar','Pradesh'],28:['Andaman &','Nicobar Islands'],30:['Dadra & Nagar Haveli','and Daman & Diu'],32:['Jammu &','Kashmir']};
function cityLabels(){
 const occupied=[];
 return points.map(p=>{
  const [x,y]=xy(p.lat,p.lon),width=p.name.length*7.3+12;
  let best,cost=Infinity;
  for(let step=0;step<=18;step++)for(const sign of [1,-1])for(const off of [1,-1,0]){
    const a=Math.max(-36+width/2,Math.min(637-width/2,x+off*(width/2+5))),b=y+step*sign*17;
    if(b<13||b>602||(!off&&step===0))continue;
    const overlap=occupied.some(([cx,cy,w])=>Math.abs(cx-a)<(w+width)/2&&Math.abs(b-cy)<17);
    const score=step*17+Math.abs(x-a)*.3+(overlap?5000:0);
    if(score<cost){cost=score;best=[a,b,x,y];}
  }
  occupied.push([...best.slice(0,2),width]);return best;
 });
}
export async function initAtlas(start,conditions,open,onPick){
 const map=$('map'),paths=await data('india');
 if(paths.length!==36)throw Error('Bad map');
 let point=start,urban=false,zoom=1,cx=303,cy=318,drag;
 const shapes=[],labels=[],pins=[],layer=svg(map,'g',{}),cityLayer=svg(map,'g',{});
 const coords=cityLabels();
 function groupLabel(parent,entry,[x,y,ax,ay],lines,onSelect){
  const g=svg(parent,'g',{class:'mapName','data-name':entry.name,'data-layer':parent===cityLayer?'city':'state'});
  if(ax!=null){
   svg(g,'path',{d:'M'+ax+','+ay+'L'+x+','+y,class:'leader'});
   svg(g,'circle',{cx:ax,cy:ay,r:parent===cityLayer?3.8:2.4});
  }
  const width=Math.max(...lines.map(s=>s.length))*7.3+8;
  svg(g,'rect',{x:x-width/2,y:y-lines.length*7-2,width,height:lines.length*14+4,fill:'transparent',class:'labelHit'});
  const txt=svg(g,'text',{x,y});
  lines.forEach((s,i)=>svg(txt,'tspan',{x,y:y+4+14*(i-(lines.length-1)/2)},s));
  g.onclick=onSelect;
  return g;
 }
 function choose(p,cityView=false,notify=true){
  point=p;const r=regions[p.region];
  if(notify)onPick(p);
  $('region').value=String(r.id);
  $('point').replaceChildren(...points.filter(c=>c.region===r.id).map(c=>new Option(c.name,c.name)));
  $('point').value=p.name;
  const postcard=showCity=>{
    const item=showCity?p:r;
    art('stateArt',item,!showCity);
    put('stateName',item.name);
    put('placeKind',showCity?'City':r.id<28?'State':'Union territory');
    put('stateLandmark',item.place+' · Illustration');
    put('flipArt',showCity?'View region':'View city');
    $('flipArt').onclick=()=>postcard(!showCity);
  };
  postcard(cityView);
  for(const [i,s] of shapes.entries()){
   s.classList.toggle('picked',i===r.id);
   labels[i].classList.toggle('picked',i===r.id);
  }
  pins.forEach((g,i)=>g.classList.toggle('picked',i===p.id));
  put('mapLabel',urban?p.name:r.name);
  if(zoom>1){[cx,cy]=xy(p.lat,p.lon);frame();}
  update();
 }
 function update(){
  const {air,weather,waiting}=conditions(point);
  put('airTitle',point.name);
  put('pointData',air||weather?'PM2.5  '+num(air?.fine,' µg/m³')+'   ·   '+num(weather?.temp,'°C'):waiting?'Loading estimates…':'Current data unavailable');
  put('pointHint',(air?'Air · '+time(air.at)+'. ':'')+(cities.includes(point)?'Daily AQI model available.':'Weather and particle estimates only.'));
 }
 function regionClick(r){choose(points.find(p=>p.region===r.id&&p.name===r.city),urban);}
 const base=svg(map,'g',{});map.prepend(base);
 regions.forEach(r=>{
  const shape=svg(base,'path',{d:paths[r.id],'data-region':r.id,'fill-rule':'evenodd',class:'territory'});
  svg(shape,'title',{},r.name);shape.onclick=()=>regionClick(r);shapes.push(shape);
  labels.push(groupLabel(layer,r,anchors[r.id],lineBreaks[r.id]??[r.name],()=>regionClick(r)));
 });
 points.forEach(p=>pins.push(groupLabel(cityLayer,p,coords[p.id],[p.name],()=>choose(p,true))));
 function show(mode,p=point){
  urban=mode;layer.style.display=urban?'none':'block';cityLayer.style.display=urban?'block':'none';
  pressed('states',!mode);pressed('cityLayer',mode);choose(p,urban,false);
 }
 function frame(){
  const w=694/zoom,h=645/zoom;
  cx=Math.min(650-w/2,Math.max(-44+w/2,cx));cy=Math.min(640-h/2,Math.max(-5+h/2,cy));
  map.setAttribute('viewBox',[cx-w/2,cy-h/2,w,h].join(' '));
  map.classList.toggle('zoomed',zoom>1);
  $('zoomout').disabled=zoom===1;$('zoomin').disabled=zoom>=3;
 }
 map.onpointerdown=e=>{
  if(zoom>1)drag={x:e.clientX,y:e.clientY,cx,cy,active:false};
 };
 map.onpointermove=e=>{
  if(!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>5){
   if(!drag.active)map.setPointerCapture(e.pointerId);
   drag.active=true;
   const k=1/(map.getScreenCTM()?.a||1);
   cx=drag.cx-dx*k;cy=drag.cy-dy*k;frame();
  }
 };
 map.onpointerup=map.onpointercancel=()=>{drag=null;};
 $('zoomin').onclick=()=>{zoom=Math.min(3,zoom+1);frame();};
 $('zoomout').onclick=()=>{zoom=Math.max(1,zoom-1);frame();};
 $('reset').onclick=()=>{zoom=1;frame();};
 $('region').replaceChildren(...regions.map(r=>new Option(r.name,String(r.id))));
 $('region').onchange=()=>regionClick(regions[+$('region').value]);
 $('point').onchange=()=>choose(points.find(p=>p.name===$('point').value),true);
 $('openCity').onclick=()=>open(point,'today');$('openWeek').onclick=()=>open(point,'week');
 $('states').onclick=()=>show(false);$('cityLayer').onclick=()=>show(true);
 $('syncCity').onclick=()=>{zoom=2;show(true);};
 frame();show(false);
 return {update,select:(p,cityView=false)=>show(cityView||urban,p)};
}
