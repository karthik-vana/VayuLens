import { shift } from './engine.mjs';
const formatter=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
export const short = day => formatter.format(new Date(day));
const svgNS='http://www.w3.org/2000/svg';
function add(parent,tag,attrs,text) {
  const el=document.createElementNS(svgNS,tag);
  for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
  if(text!==undefined) el.textContent=text;
  parent.append(el);
  return el;
}
export function draw(graph,r,archive,actual) {
  graph.replaceChildren();
  const known=new Map();
  if (archive) for (const [day,a,y] of archive) {
    if(day<=r.date) known.set(day,a);
    if(day<r.date) known.set(shift(day),y);
  }
  known.set(r.date,r.aqi);
  const points=Array.from({length:archive?7:1},(_,i)=>{
    const day=shift(r.date,archive?i-6:0);return [day,known.get(day)];
  });
  const w=Math.max(235,graph.clientWidth),h=w>420?215:190;
  const label=points.map(([day,a])=>short(day)+' '+(a??'unavailable')).join(', ')+
    '. Forecast for '+short(r.target)+' '+r.estimate+', range '+r.low+' to '+r.high+(actual!=null?', actual '+actual:'');
  const svg=add(graph,'svg',{class:'chart',viewBox:'0 0 '+w+' '+h,role:'img','aria-label':label});
  const ceiling=Math.min(500,Math.max(40,Math.ceil(Math.max(r.high,actual||0,...points.map(p=>p[1]||0))/40)*40));
  const x=i=>archive?32+(w-68)*i/7:w*(i?0.76:0.26);
  const y=v=>15+(h-48)*(1-v/ceiling);
  const text=(a,b,word,fill='#49616c',anchor='middle')=>add(svg,'text',{x:a,y:b,fill,'text-anchor':anchor},word);
  const line=(a,b,c,d,stroke,extra={})=>add(svg,'line',{x1:a,y1:b,x2:c,y2:d,stroke,...extra});
  for(let j=0;j<=4;j++) {
    const v=j*ceiling/4;
    line(30,y(v),w-6,y(v),'#dfe8e7',{'stroke-dasharray':'4 4'});
    text(24,y(v)+4,v,'#49616c','end');
  }
  const n=points.length,last=x(n);
  add(svg,'rect',{x:last-12,y:y(r.high),width:24,height:y(r.low)-y(r.high),fill:'#ffe2c5',rx:9});
  line(x(n-1),y(r.aqi),last,y(r.estimate),'#b25409',{'stroke-dasharray':'5 4','stroke-width':2});
  points.forEach(([day,v],i)=>{
    if(!archive||w>435||i%2===0 && i<6) text(x(i),h-8,short(day));
    if (v==null) {text(x(i),h-39,'–');return;}
    if(i&&points[i-1][1]!=null) line(x(i-1),y(points[i-1][1]),x(i),y(v),'#087977',{'stroke-width':2.6});
  });
  function dot(a,v,color,day){
    const el=add(svg,'circle',{cx:a,cy:y(v),r:5.4,fill:color,stroke:'white','stroke-width':2});
    add(el,'title',{},day+': '+v);
  }
  points.forEach(([day,v],i)=>{if(v!=null)dot(x(i),v,'#087977',day);});
  dot(last,r.estimate,'#b25409',r.target+' forecast');
  text(last,y(r.estimate)-11,r.estimate,'#92440a').setAttribute('font-weight','bold');
  text(last,h-8,short(r.target),'#914000');
  if(actual!=null) dot(last+9,actual,'#087977',r.target+' actual');
}
export function months(parent,rows) {
  const note=document.getElementById('monthNote');
  const selected=Number(parent.dataset.month||0);
  parent.replaceChildren();
  for (const [i,v] of rows.entries()) {
    const day=new Date(Date.UTC(2026,i,1)).toLocaleString('en-GB',{timeZone:'UTC',month:'short'});
    const col=document.createElement('button');col.className='month';
    col.setAttribute('aria-label',day+' average error '+v.mae.toFixed(1)+' points');
    col.setAttribute('aria-pressed','false');
    col.append(v.mae.toFixed(1));
    const h=v.mae*3;
    const block=document.createElement('span');
    block.className='block';
    block.style.height=h+'px';
    block.setAttribute('aria-hidden','true');
    for(const face of ['front','side','lid']){
      const panel=document.createElement('i');panel.className=face;block.append(panel);
    }
    col.append(block,day);parent.append(col);
    col.onclick=()=>{
      for(const button of parent.children)button.setAttribute('aria-pressed',String(button===col));
      parent.dataset.month=String(i);
      note.textContent=day+' 2026 · '+v.n+' city-days. '+(100*v.coverage).toFixed(1)+'% fell inside the range. '+(v.poor?'The model missed '+v.misses+' of '+v.poor+' readings above 200.':'No readings exceeded 200.');
    };
  }
  parent.children[selected].onclick();
}
