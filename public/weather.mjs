import {$,put,art,node,num,svg,info,pressed,stamp,midnight,time,now,hours,day,outlook,icon} from './ui.mjs';
const weekday=stamp({weekday:'short'});
const labels=['PM2.5','PM10'];
const unit=' µg/m³';
let particle=0,values=[],at=0,low=-1,selectedDay=0,city,view,current;
const weather=code=>code==null?'Weather unavailable':code===0?'Clear sky':code<3?'Partly cloudy':code===3?'Overcast':code<=48?'Fog':code<60?'Drizzle':code<70?'Rain':code<80?'Snow':code<90?'Showers':'Thunderstorms';
const daily=t=>day(t)+' · '+weekday(t);
function switchPM(i){
 particle=i;at=0;
 pressed('pm25',i===0);pressed('pm10',i===1);
 today();
}
function chooseHour(){
 const idx=+$('hour').value;
 const [sec,v]=values[idx];
 at=sec;
 const text=time(sec)+' · '+(v==null?'Unavailable':num(v,unit));
 put('hourValue',text);
 $('hour').setAttribute('aria-valuetext',text);
 const cursor=$('graph').lastElementChild;
 cursor.setAttribute('transform','translate('+cursor.dataset.step*idx+' 0)');
 const dot=cursor.lastElementChild;
 dot.style.display=v==null?'none':'block';
 if(v!=null)dot.setAttribute('cy',+cursor.dataset.base-v*+cursor.dataset.scale);
}
function chart(){
 if(!values.length||view!=='today')return;
 const root=$('graph'),w=Math.max(root.clientWidth,212),h=root.clientHeight||140;
 root.replaceChildren();root.setAttribute('viewBox','0 0 '+w+' '+h);
 const base=h-28,height=base-14,dx=(w-16)/Math.max(1,values.length-1);
 const peak=Math.max(1,...values.map(r=>r[1]??0)),scale=height/peak;
 const grad=svg(svg(root,'defs',{}),'linearGradient',{id:'sea',x1:0,y1:0,x2:0,y2:1});
 svg(grad,'stop',{offset:'0%','stop-color':'#1ea997','stop-opacity':'.29'});
 svg(grad,'stop',{offset:'100%','stop-color':'#1ea997','stop-opacity':'.02'});
 const g=svg(root,'g',{transform:'translate(8 0)'});
 for(let i=0;i<=3;i++){
  const y=base-height*i/3;
  svg(g,'line',{x1:0,y1:y,x2:w-16,y2:y,stroke:'#cddfdf','stroke-dasharray':'4 4'});
 }
 let segment=[];
 function flush(){
  if(!segment.length)return;
  const trace='M'+segment.map(([x,y])=>x+' '+y).join(' L');
  svg(g,'path',{d:trace+' L'+segment.at(-1)[0]+' '+base+' H'+segment[0][0]+' Z',fill:'url(#sea)'});
  svg(g,'path',{d:trace,fill:'none',stroke:'#08786e','stroke-width':2.8,'stroke-linejoin':'round'});
  for(const [cx,cy] of segment)svg(g,'circle',{cx,cy,r:2.8,fill:'#fff',stroke:'#08786e','stroke-width':1.6});
  segment=[];
 }
 values.forEach(([,v],i)=>{if(v==null)flush();else segment.push([i*dx,base-scale*v]);});flush();
 const count=w<410?3:5;
 for(let j=0;j<=count;j++){
  const i=Math.round(j*(values.length-1)/count);
  svg(g,'text',{x:i*dx,y:h-5,'text-anchor':!j?'start':j===count?'end':'middle'},hours(values[i][0]));
 }
 const cursor=svg(root,'g',{'data-step':dx,'data-scale':scale,'data-base':base});
 svg(cursor,'line',{x1:8,x2:8,y1:7,y2:base,stroke:'#096e69','stroke-dasharray':'3 3'});
 svg(cursor,'circle',{cx:8,cy:0,r:6.5,fill:'#0b6e61',stroke:'#fff','stroke-width':2.5});
 chooseHour();
}
function today(){
 const {air:a,weather:w,waiting}=current;
 art('cityArt',city);
 put('place',city.name);put('landmark',city.place+' · Illustration');
 put('freshness',a?'Air estimate · '+time(a.at):waiting?'Checking air estimates…':'No recent air estimate');
 $('signal').classList.toggle('offline',!a);
 put('fine',num(a?.fine));put('coarse',num(a?.coarse,unit));
 put('temp',num(w?.temp,'°C'));put('humidity',num(w?.humidity,'%'));put('wind',num(w?.wind,' km/h'));
 $('refresh').disabled=waiting;
 const label=labels[particle];
 $('period').textContent='Next 24 hours';
 values=outlook(a,particle,now());
 if(values.length)put('period','Next '+values.length+' hours');
 const valid=values.filter(([,v])=>v!=null);
 const full=values.length>0&&values.length===valid.length;
 low=full?values.findIndex(row=>row[1]===Math.min(...valid.map(r=>r[1]))):-1;
 const first=values.findIndex(r=>r[0]===at);
 $('hour').max=String(Math.max(0,values.length-1));$('hour').value=String(Math.max(0,first));
 $('noHours').hidden=Boolean(valid.length);
 $('hours').hidden=!valid.length;$('lowest').hidden=!full;
 put('noHours',waiting?'Checking hourly data…':'The hourly feed is unavailable. Refresh to try again.');
 put('lowLabel','Lowest '+label);
 put('lowTime',full?hours(values[low][0])+' IST':waiting?'Checking…':'Unavailable');
 put('lowNote',full?day(values[low][0])+' · '+num(values[low][1],unit)+' expected. Even the lowest hour can have high pollution.':'A complete hourly forecast is needed to compare times.');
 const future=outlook(a,0,now()).slice(0,6).map(v=>v[1]);
 let brief='Fine particles in the air. Higher values mean more pollution.';
 if(a?.fine==null)brief=waiting?'Checking the latest data for this city.':'Fine particle data is missing. Please refresh later.';
 else if(future.length===6&&future.every(Number.isFinite)){
  const mean=future.reduce((s,v)=>s+v,0)/6,delta=mean-a.fine;
  brief='Fine particles may '+(Math.abs(delta)<1?'stay near this level':delta>0?'rise':'fall')+' over 6 hours. Average '+num(+mean.toFixed(1),unit)+'.';
 }
 put('brief',brief);
 put('weatherAt',w?'Weather · '+time(w.at):waiting?'Checking weather…':'Weather unavailable');
 chart();
}
function week(){
 $('weekRefresh').disabled=current.waiting;
 put('weekCity',city.name+' · India');art('weekArt',city);
 const t=midnight(now()),root=$('days');root.replaceChildren();
 const rows=Array.from({length:7},(_,i)=>{
  const date=t+i*86400;
  const air=current.air?.days?.[date]??[],wx=current.weather?.days?.[date];
  const title=i===0?'Today':weekday(date);
  const b=node('button',undefined,'dayRow'),head=node('span');
  const dateText=node('span',title);dateText.append(node('small',day(date)));
  if(wx?.code!=null)icon(head,wx.code<2?'sun':wx.code<50?'cloud':'rain');
  head.append(dateText);
  const temperature=wx?Math.round(wx.low)+'° / '+Math.round(wx.high)+'°':'—';
  b.append(head,node('span',temperature),node('span',num(wx?.rain,'%')),node('b',num(air[0])),node('b',num(air[1])));
  b.setAttribute('aria-label',[daily(date),wx?temperature+' Celsius':'temperature unavailable','rain '+num(wx?.rain,'%'),'PM2.5 '+num(air[0]),'PM10 '+num(air[1])].join(', '));
  b.setAttribute('aria-pressed',String(i===selectedDay));b.onclick=()=>{selectedDay=i;week();root.children[i].focus({preventScroll:true});};
  root.append(b);return {date,air,wx};
 });
 const {date,air,wx}=rows[selectedDay];
 put('dayDate',daily(date));put('dayWeather',current.waiting&&!wx?'Checking…':weather(wx?.code));
 put('dayAir',air[0]!=null?'Average PM2.5 is estimated at '+num(air[0],unit)+'.':'No full day of PM2.5 estimates is available.');
 const available=rows.filter(r=>r.air[0]!=null);
 const best=available.sort((a,b)=>a.air[0]-b.air[0])[0];
 put('analysis',available.length>1?'Of the '+available.length+' days with data, '+daily(best.date)+' has the lowest average PM2.5 at '+num(best.air[0],unit)+'. Conditions can change.':'A dash means the provider has no complete estimate yet.');
}
export function showWeather(screen,point,data){
 if(city!==point){at=0;selectedDay=0;}
 city=point;view=screen;current=data;
 if(screen==='today')today();else week();
}
export function initWeather(refresh){
 $('pm25').onclick=()=>switchPM(0);$('pm10').onclick=()=>switchPM(1);
 $('refresh').onclick=$('weekRefresh').onclick=refresh;
 $('hour').oninput=chooseHour;
 $('lowest').onclick=()=>{$('hour').value=String(low);chooseHour();};
 $('whyGap').onclick=()=>info('Missing days','The weather feed covers seven days. India’s global air model usually reaches about five days. A dash means data is unavailable.','We only show a daily average if all 24 hourly estimates are present. All dates use Indian Standard Time.');
 $('explainPM').onclick=()=>info('What does PM2.5 mean?','Fine particles float in the air. PM2.5 includes particles up to about 2.5 micrometres wide. PM10 includes larger ones too, up to about 10 micrometres.','µg/m³ means micrograms in one cubic metre of air. AQI is a different scale based on several pollutants. Do not enter the PM2.5 number in the AQI form.','The air model uses grid cells about 45 km wide. Nearby towns can share values. Check CPCB for official reports.');
 new ResizeObserver(()=>{if(!$('today').hidden)chart();}).observe($('graph'));
}
