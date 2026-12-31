// Resample shared arcs once to avoid gaps between adjacent states.
import {writeFileSync,readFileSync,existsSync} from 'node:fs';
import {regions,xy} from '../public/places.mjs';
const url='https://raw.githubusercontent.com/udit-001/india-maps-data/6f397eb3b89ed7c66143ea8ba4d16e07efba70bd/topojson/india.json';
const cache='.cache/india.json';
const geo=existsSync(cache)?JSON.parse(readFileSync(cache)):await (await fetch(url)).json();
function simplify(points) {
  if(points.length<3)return points;
  const [x,y]=points[0],dx=points.at(-1)[0]-x,dy=points.at(-1)[1]-y;
  let dist=0.55,cut=0;
  for(let j=1;j<points.length-1;j++) {
    const a=points[j][0]-x,b=points[j][1]-y;
    const t=Math.min(1,Math.max(0,(a*dx+b*dy)/(dx*dx+dy*dy||1)));
    const d=Math.hypot(a-t*dx,b-t*dy);
    if(d>dist){cut=j;dist=d;}
  }
  return cut?[...simplify(points.slice(0,cut+1)).slice(0,-1),...simplify(points.slice(cut))]:[points[0],points.at(-1)];
}
const {scale,translate}=geo.transform;
const arcs=geo.arcs.map(arr=>{
  let a=0,b=0;
  const points=arr.map(([x,y])=>xy(translate[1]+(b+=y)*scale[1],translate[0]+(a+=x)*scale[0]));
  const simple=simplify(points);
  return simple.length<4 && points.length>=4?points:simple;
});
const shapes=regions.map(region=>{
  const part=geo.objects.states.geometries.find(g=>g.properties.st_nm===region.name);
  const rings=part.type==='Polygon'?part.arcs:part.arcs.flat();
  const path=rings.map(ids=>{
    const pts=ids.flatMap((i,k)=>(i<0?arcs[~i].toReversed():arcs[i]).slice(k?1:0));
    return 'M'+pts.map(p=>p.join(',')).join(' ')+'Z';
  }).join('');
  if(!path||path.includes('NaN')) throw Error(region.name);
  return path;
});
writeFileSync('public/india.json',JSON.stringify(shapes)+'\n');
