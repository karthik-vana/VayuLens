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
