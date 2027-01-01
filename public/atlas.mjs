import {cities,points,regions,xy} from './places.mjs';
import {$,put,svg,node,art,pressed,data,num,time} from './ui.mjs';
export {fresh,outlook} from './ui.mjs';

// Label centre and optional leader coordinates in the same projection as india.json.
export const anchors=[
 [319,442,242,434],[506,148,498,193],[460,223],[343,239],[312,387,265,339],
 [76,443,121,447],[64,305],[97,171,158,174],[262,98,183,117],[332,281],
 [161,467],[100,543,168,549],[204,297],[156,359],[550,267,491,259],[429,260,442,242],
 [514,320,472,291],[563,228,497,235],[321,340],[77,112,143,131],[107,223],
 [379,170,389,201],[237,577,207,541],[217,394],[415,289,449,280],[251,223],
 [305,132,219,151],[425,348,378,303],[485,585,470,518],[80,142,172,140],
 [40,396,103,351],[287,177,179,183],[52,68,139,79],[179,52],[43,582,103,589.55],[300,514,228.4,517.1]
];
const lineBreaks={0:['Andhra','Pradesh'],1:['Arunachal','Pradesh'],10:['Karnataka'],12:['Madhya','Pradesh'],25:['Uttar','Pradesh'],28:['Andaman &','Nicobar Islands'],30:['Dadra & Nagar Haveli','and Daman & Diu'],32:['Jammu &','Kashmir']};
// Only the labels move. Pin positions always come from the reference coordinates.
// Fixed callouts keep names off adjacent pins, especially around Delhi and the two deltas.
const cityText={
 Visakhapatnam:[367,410],Vijayawada:[302,451],Tirupati:[160,477],
 Rajamahendravaram:[357,381],Amaravati:[181,436],Hyderabad:[196,373],
 Delhi:[256,169],Mumbai:[41,368],Kolkata:[430,309],Chennai:[294,501],
 Bengaluru:[115,505],Pune:[59,403],Guwahati:[461,188],
 Thiruvananthapuram:[267,605],Jaipur:[96,228],Chandigarh:[102,142],
 Patna:[327,192],Ahmedabad:[30,312],Indore:[105,325],Nagpur:[166,343],
 Lucknow:[296,222],Kanpur:[219,252],Noida:[233,196],Gurugram:[109,199],
 Itanagar:[510,155],Dispur:[418,248],Raipur:[286,309],Panaji:[49,446],
 Gandhinagar:[41,270],Karnal:[109,169],Shimla:[217,109],Ranchi:[288,274],
 Bhopal:[221,281],Imphal:[569,260],Shillong:[518,288],Aizawl:[503,351],
 Kohima:[557,225],Bhubaneswar:[407,354],Amritsar:[66,103],Gangtok:[353,161],
 Agartala:[388,276],Dehradun:[272,139],'Sri Vijaya Puram':[502,577],
 Daman:[47,340],Srinagar:[68,61],Leh:[237,52],Kavaratti:[41,549],Puducherry:[305,535]
};
export const cityAnchors=points.map(p=>[...cityText[p.name],...xy(p.lat,p.lon)]);

const labelLines=(item,city)=>city?[item.name]:lineBreaks[item.id]??[item.name];
export function labelBox(item,city){
 const lines=labelLines(item,city);
 const [x,y]=(city?cityAnchors:anchors)[item.id];
 const width=Math.max(54,Math.max(...lines.map(s=>s.length))*7.4+13);
 const height=lines.length*14+12;
 return {x:x-width/2,y:y-height/2,width,height};
}

// Resolve in projected coordinates. A leader often crosses a different state.
// Never use SVG paint order to choose between cities sharing a few screen pixels.
export function mapHit(layout,x,y,scale,touch=false){
 const radius=Math.min(touch?18:11,Math.max(6,(touch?9:5)/scale));
 const hits=[];
 let leader,closest=Math.min(10,(touch?5:3)/scale);
 for(const [id,[lx,ly,px,py]] of layout.entries()){
  if(px==null)continue;
  const d=Math.hypot(x-px,y-py);
  if(d<=radius)hits.push({id,d});
  const dx=lx-px,dy=ly-py;
  const t=Math.max(0,Math.min(1,((x-px)*dx+(y-py)*dy)/(dx*dx+dy*dy)));
  const distance=Math.hypot(x-px-t*dx,y-py-t*dy);
  if(distance<closest){closest=distance;leader=id;}
 }
 if(hits.length){
  hits.sort((a,b)=>a.d-b.d);
  // An unrelated pin's touch margin must not intercept a visible line.
  if(leader!=null&&hits[0].d>6&&closest<hits[0].d/2&&!hits.some(h=>h.id===leader))return [leader];
  return hits.filter(h=>h.d-hits[0].d<=(touch?7:4)/scale).map(h=>h.id);
 }
 return leader==null?[]:[leader];
}
export async function initAtlas(start,conditions,open,onPick){
 const map=$('map'),paths=await data('india');
 if(paths.length!==36)throw Error('Bad map');
 let point=start,urban=false,zoom=1,cx=303,cy=318,drag;
 const shapes=[],labels=[],pins=[],layer=svg(map,'g',{}),cityLayer=svg(map,'g',{});
 const chooser=$('mapChooser');
 function groupLabel(parent,entry,[x,y,ax,ay]){
  const lines=labelLines(entry,parent===cityLayer);
  const g=svg(parent,'g',{class:'mapName','data-id':entry.id,'data-name':entry.name,'data-layer':parent===cityLayer?'city':'state'});
  if(ax!=null){
   svg(g,'path',{d:'M'+ax+','+ay+'L'+x+','+y,class:'leader'});
   svg(g,'circle',{cx:ax,cy:ay,r:parent===cityLayer?3.6:4.3});
  }
  svg(g,'rect',{...labelBox(entry,parent===cityLayer),fill:'transparent',class:'labelHit'});
  const txt=svg(g,'text',{x,y});
  lines.forEach((s,i)=>svg(txt,'tspan',{x,y:y+4+14*(i-(lines.length-1)/2)},s));
  return g;
 }
 function choose(p,cityView,notify=true){
  urban=cityView;
  layer.style.display=urban?'none':'block';
  cityLayer.style.display=urban?'block':'none';
  pressed('states',!urban);pressed('cityLayer',urban);
  point=p;const r=regions[p.region];
  if(notify)onPick(p);
  $('region').value=String(r.id);
  $('point').replaceChildren(...points.filter(c=>c.region===r.id).map(c=>new Option(c.name,c.name)));
  $('point').value=p.name;
  const item=urban?p:r;
  // The original city panoramas place their landmark on the right.
  $('stateArt').toggleAttribute('data-panorama',urban&&cities.includes(p));
  art('stateArt',item,!urban);
  put('stateName',item.name);
  put('placeKind',urban?'City':r.id<28?'State':'Union territory');
  put('stateLandmark',item.place+' · Illustration');
  put('flipArt',urban?'View region':'View city');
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
 function regionClick(r){choose(points.find(p=>p.region===r.id&&p.name===r.city),false);}
 function chooseCities(options){
  if(options.length===1){choose(options[0],true);return;}
  const container=$('mapChoices');
  container.replaceChildren();
  for(const p of options){
   const btn=node('button',p.name);
   btn.append(node('small',regions[p.region].name));
   btn.onclick=()=>{chooser.close();choose(p,true);};
   container.append(btn);
  }
  chooser.showModal();
 }
 $('flipArt').onclick=()=>choose(point,!urban,false);
 const base=svg(map,'g',{});map.prepend(base);
 regions.forEach(r=>{
  const shape=svg(base,'path',{d:paths[r.id],'data-region':r.id,'fill-rule':'evenodd',class:'territory'});
  svg(shape,'title',{},r.name);shapes.push(shape);
  labels.push(groupLabel(layer,r,anchors[r.id]));
 });
 points.forEach(p=>pins.push(groupLabel(cityLayer,p,cityAnchors[p.id])));
 function show(mode,p=point){choose(p,mode,false);}
 map.onclick=e=>{
  if(panned&&e.detail)return;
  const group=e.target.closest('.mapName');
  const region=e.target.closest('.territory');
  const direct=group&&e.target.closest('text,.labelHit');
  let ids=[];
  // A named label always wins. For pins and lines use the actual tap, at any zoom.
  if(direct||(!e.detail&&group))ids=[Number(group.dataset.id)];
  else if(e.detail){
   const matrix=map.getScreenCTM();
   const {x,y}=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
   ids=mapHit(urban?cityAnchors:anchors,x,y,matrix.a,e.pointerType==='touch');
  }
  if(!ids.length&&group)ids=[Number(group.dataset.id)];
  if(ids.length){
   if(urban)chooseCities(ids.map(id=>points[id]));
   else regionClick(regions[ids[0]]);
  }else if(region){
   const r=regions[Number(region.dataset.region)];
   if(urban)chooseCities(points.filter(p=>p.region===r.id));
   else regionClick(r);
  }
 };
 function frame(){
  const w=694/zoom,h=645/zoom;
  cx=Math.min(650-w/2,Math.max(-44+w/2,cx));cy=Math.min(640-h/2,Math.max(-5+h/2,cy));
  map.setAttribute('viewBox',[cx-w/2,cy-h/2,w,h].join(' '));
  map.classList.toggle('zoomed',zoom>1);
  $('zoomout').disabled=zoom===1;$('zoomin').disabled=zoom>=3;
 }
 let panned=false;
 map.onpointerdown=e=>{
  panned=false;
  drag=zoom>1?{x:e.clientX,y:e.clientY,cx,cy,active:false}:null;
 };
 map.onpointermove=e=>{
  if(!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>5){
   if(!drag.active)map.setPointerCapture(e.pointerId);
   drag.active=true;panned=true;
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
 return {update,select:p=>show(true,p)};
}
