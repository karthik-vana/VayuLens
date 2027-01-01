import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {cities,regions,xy} from '../public/places.mjs';
import {outlook,fresh} from '../public/atlas.mjs';
import model from '../public/model.json' with {type:'json'};
import paths from '../public/india.json' with {type:'json'};
import air,{parseBatch,points} from '../api/air.js';
test('each selectable area has a shape and every place has unique WebP artwork',()=>{
 assert.deepEqual(cities.map(c=>c.name).sort(),[...model.cities].sort());
 assert.equal(paths.length,36);assert.equal(new Set(paths).size,36);
 assert.equal(regions.length,36);assert.equal(points.length,48);
 assert.equal(new Set(points.map(v=>v.city??v.name)).size,48);
 const art=new Set();
 for(const [prefix,items] of [['s',regions],['c',points]]){
  for(const [i,item] of items.entries()){
   assert.equal(i,item.id);assert.ok(item.place);
   const [x,y]=xy(item.lat,item.lon);
   assert.ok(x>0&&x<570&&y>0&&y<635);
   if(prefix==='s')assert.match(paths[i],/^M[0-9., MZ-]+Z$/);
   else assert.ok(regions[item.region]);
   const b=readFileSync('public/art/'+prefix+i+'.webp');
   assert.equal(b.subarray(8,12).toString(),'WEBP');
   art.add(createHash('sha256').update(b).digest('hex'));
  }
 }
 assert.equal(art.size,84);
});
const now=1800000000;
const loc={latitude:points[0].lat,longitude:points[0].lon};
const units={pm2_5:'μg/m³',pm10:'μg/m³'};
const feed={...loc,current:{time:now,pm2_5:0,pm10:15},current_units:units,hourly_units:units,
 hourly:{time:Array.from({length:25},(_,i)=>now+i*3600),pm2_5:Array(25).fill(10),pm10:Array(25).fill(42)}};
const wx={...loc,current:{time:now,temperature_2m:28,relative_humidity_2m:130,wind_speed_10m:12},current_units:{temperature_2m:'°C',wind_speed_10m:'km/h',relative_humidity_2m:'%'}};
test('current air and weather validate timestamps, units, coordinates and gaps separately',()=>{
 const p=parseBatch([feed],[wx],now).locations.Visakhapatnam;
 assert.equal(p.air.fine,0);assert.equal(p.weather.temp,28);assert.equal(p.weather.humidity,null);
 assert.equal(p.air.hourly.length,24);
 assert.deepEqual(outlook(p.air,1,now)[0],[now+3600,42]);
 assert.equal(outlook(p.air,0,now+3600).length,23);
 assert.ok(!fresh(p.air.at,now+7201));
 for(const bad of [null,{...feed,latitude:0},{...feed,current_units:{}},{...feed,current:{time:now-7201,pm10:5}},{...feed,current:{time:now,pm10:-1}}]){
   const r=parseBatch([bad],[wx],now).locations.Visakhapatnam;
   assert.equal(r.air,undefined);assert.ok(r.weather);
 }
 const gap=structuredClone(feed);gap.hourly.time.splice(3,1);
 assert.equal(parseBatch([gap],null,now).locations.Visakhapatnam.air.hourly,undefined);
 assert.deepEqual(parseBatch(null,null,now).locations,{});
});
test('conditions API only allows GET without coordinates or parameters',async()=>{
 const res={setHeader(){},status(v){this.code=v;return this;},json(){return this.code;}};
 assert.equal(await air({method:'POST'},res),405);
 assert.equal(await air({method:'GET',url:'/api/air?city=Delhi'},res),400);
});
test('weekly estimates align to midnight IST and exclude incomplete or invalid daily means',()=>{
 const midnight=Math.floor((now+19800)/86400)*86400-19800;
 const daily={time:Array.from({length:7},(_,i)=>midnight+i*86400),
   temperature_2m_max:Array(7).fill(30),temperature_2m_min:Array(7).fill(18),weather_code:Array(7).fill(2),precipitation_probability_max:Array(7).fill(20)};
 const d={...wx,daily,daily_units:{temperature_2m_min:'°C',temperature_2m_max:'°C',weather_code:'wmo code',precipitation_probability_max:'%'}};
 const a=structuredClone(feed);
 a.hourly={time:Array.from({length:168},(_,i)=>midnight+i*3600),pm2_5:Array(168).fill(25),pm10:Array(168).fill(45)};
 a.hourly.pm2_5[120]=null;a.hourly.pm10[160]=-1;
 const r=parseBatch([a],[d],now).locations.Visakhapatnam;
 assert.deepEqual(r.air.days[midnight],[25,45]);
 assert.deepEqual(r.air.days[midnight+5*86400],[null,45]);
 assert.deepEqual(r.air.days[midnight+6*86400],[25,null]);
 assert.equal(Object.keys(r.weather.days).length,7);
 daily.time[1]+=60;
 assert.equal(Object.keys(parseBatch([a],[d],now).locations.Visakhapatnam.weather.days).length,6);
});

import {anchors,cityAnchors,labelBox,mapHit} from '../public/atlas.mjs';
import artwork from './landmarks.json' with {type:'json'};
test('each state leader ends in its own map polygon',()=>{
 function inside([x,y],str){
  let contained=false;
  for(const ring of str.split('M').slice(1)){
   const vertices=ring.slice(0,-1).split(' ').map(t=>t.split(',').map(Number));
   for(let i=0,j=vertices.length-1;i<vertices.length;j=i++){
    const [xi,yi]=vertices[i],[xj,yj]=vertices[j];
    if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)contained=!contained;
   }
  }
  return contained;
 }
 for(const r of regions){
  const [x,y,a,b]=anchors[r.id];
  assert.ok(inside([a??x,b??y],paths[r.id]),r.name);
  assert.equal(points.find(p=>p.name===r.city)?.region,r.id,r.name);
 }
});
test('all reviewed city and state picture files match their landmark, including both Delhi views',()=>{
 assert.equal(Object.keys(artwork).length,84);
 for(const [layer,items,prefix] of [['state',regions,'s'],['city',points,'c']]){
  for(const item of items){
   const key=layer+'/'+item.name;
   assert.equal(artwork[key].landmark,item.place,key);
   const file=readFileSync('public/art/'+prefix+item.id+'.webp');
   assert.equal(createHash('sha256').update(file).digest('hex'),artwork[key].sha256,key);
  }
 }
});

import {mergeFeeds} from '../public/ui.mjs';
test('partial updates do not erase fresh data, mix cities or extend an expired reading',()=>{
 const old={locations:{Delhi:{air:{at:now,fine:75},weather:{at:now-7100,temp:20}},Dehradun:{air:{at:now-5,fine:12}}}};
 const update={issued:now,locations:{Delhi:{air:{at:now-90,fine:65}},Mumbai:{weather:{at:now,temp:29}}}};
 const got=mergeFeeds(old,update,now);
 assert.equal(got.locations.Delhi.air.fine,75);assert.equal(got.locations.Delhi.weather.temp,20);
 assert.equal(got.locations.Mumbai.air,undefined);assert.equal(got.locations.Dehradun.air.fine,12);
 assert.equal(mergeFeeds(got,update,now+110).locations.Delhi.weather,undefined);
});

import {loadConditions} from '../api/air.js';
test('an unavailable weather batch leaves eight gaps without shifting other cities',async()=>{
 const calls=[],at=Math.floor(Date.now()/1000);
 const response=await loadConditions(async(url,count)=>{
  const i=calls.length;
  calls.push(count);
  if(i===3)throw new Error('Simulated outage');
  const params=new URL(url).searchParams;
  const lat=params.get('latitude').split(',').map(Number);
  const lon=params.get('longitude').split(',').map(Number);
  assert.equal(lat.length,count);
  return lat.map((latitude,j)=>{
   const c=i===0?feed:wx;
   return {...c,latitude,longitude:lon[j],current:{...c.current,time:at,temperature_2m:i}};
  });
 });
 assert.deepEqual(calls,[48,8,8,8,8,8,8]);
 for(const [i,p] of points.entries()){
  const row=response.locations[p.name];
  assert.equal(row.air.fine,0);
  assert.equal(row.weather?.temp,i>=16&&i<24?undefined:Math.floor(i/8)+1,p.name);
 }
});

test('group requests stay within the eight assigned cities and reject other query forms',async()=>{
 for(let group=0;group<6;group++){
  const at=Math.floor(Date.now()/1000);
  const names=points.slice(group*8,group*8+8).map(q=>q.name);
  const data=await loadConditions(async(url,count)=>{
   const params=new URL(url).searchParams;
   const lat=params.get('latitude').split(',').map(Number),lon=params.get('longitude').split(',').map(Number);
   assert.equal(count,8);
   return lat.map((latitude,i)=>{
    const item=url.includes('air-quality')?feed:wx;
    return {...item,latitude,longitude:lon[i],current:{...item.current,time:at}};
   });
  },group);
  assert.deepEqual(Object.keys(data.locations),names);
  assert.ok(Object.values(data.locations).every(row=>row.weather&&row.air));
 }
 const res={setHeader(){},status(v){this.code=v;return this;},json(){return this.code;}};
 for(const query of ['group=6','group=-1','group=2&group=1','group=1.5','city=Delhi','group=00']){
  assert.equal(await air({url:'/api/air?'+query,method:'GET'},res),400);
 }
});

test('every name has a separate tap area, away from neighbouring pins',()=>{
 for(const [list,layout,city] of [[regions,anchors,false],[points,cityAnchors,true]]){
  for(const item of list){
   const box=labelBox(item,city);
   assert.ok(box.x>=-44&&box.y>=-5&&box.x+box.width<=650&&box.y+box.height<=640,item.name);
   if(city)assert.deepEqual(layout[item.id].slice(2),xy(item.lat,item.lon));
   for(const other of list){
    if(item===other)continue;
    const b=labelBox(other,city);
    assert.ok(box.x+box.width<=b.x||b.x+b.width<=box.x||box.y+box.height<=b.y||b.y+b.height<=box.y,
     item.name+' / '+other.name);
    const [,,x,y]=layout[other.id];
    if(x==null)continue;
    assert.ok(x<box.x-4||x>box.x+box.width+4||y<box.y-4||y>box.y+box.height+4,
     item.name+' covers '+other.name);
   }
  }
 }
});
test('leader taps select the named region even over other polygons at different scales',()=>{
 for(const scale of [.42,.52,1,2,3]){
  for(const [i,[lx,ly,x,y]] of anchors.entries()){
   if(x==null)continue;
   for(const f of [0,.2,.45,.6,.85]){
    const [id]=mapHit(anchors,x+(lx-x)*f,y+(ly-y)*f,scale,true);
    assert.equal(id,i,regions[i].name+' at '+scale+'x');
   }
  }
  for(const [x,y] of [[179,183],[198,182],[213,181],[235,180]]){
   assert.equal(regions[mapHit(anchors,x,y,scale,true)[0]].name,'Delhi');
  }
  assert.deepEqual(mapHit(anchors,251,223,scale,true),[]);
 }
 assert.equal(regions[25].place,'Taj Mahal, Agra');
});
test('city pin hit testing keeps densely packed neighbours selectable',()=>{
 for(const scale of [.42,.52,1,2,3]){
  for(const p of points){
   const [x,y]=xy(p.lat,p.lon);
   const ids=mapHit(cityAnchors,x,y,scale,true);
   assert.equal(ids[0],p.id,p.name);
  }
 }
 const match=(p,scale)=>mapHit(cityAnchors,...xy(p.lat,p.lon),scale,true).map(id=>points[id].name);
 for(const scale of [.42,.52,1]){
  for(const name of ['Delhi','Noida','Gurugram']){
   assert.deepEqual(new Set(match(points.find(p=>p.name===name),scale)),new Set(['Delhi','Noida','Gurugram']));
  }
 }
 assert.deepEqual(match(points[6],3),['Delhi']);
});
