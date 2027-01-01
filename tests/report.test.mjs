import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import model from '../public/model.json' with {type:'json'};
import days from '../public/replay.json' with {type:'json'};
import {archiveHash,examples} from '../public/examples.mjs';
import {predict,previous,predictAll,names} from '../public/engine.mjs';
import {makePDF} from '../public/report.mjs';
const now=Date.UTC(2026,11,31);
test('168 instant examples agree with original days, prior readings and recorded outcomes',()=>{
 assert.equal(createHash('sha256').update(readFileSync('public/replay.json')).digest('hex'),archiveHash);
 assert.deepEqual(Object.keys(examples).sort(),[...model.cities].sort());
 for(const [city,rows] of Object.entries(examples)){
  assert.equal(rows.length,7);
  assert.equal(new Set(rows.map(r=>r[0])).size,7);
  for(const [date,aqi,y,prior] of rows){
   assert.deepEqual(days[city].find(r=>r[0]===date),[date,aqi,y]);
   assert.equal(previous(model,days,city,date),prior);
   const args={city,date,aqi,prior};
   const all=predictAll(model,args,now);
   for(const key of Object.keys(names))assert.deepEqual(all[key],predict(model,{...args,model:key},now));
  }
 }
});
test('PDF refuses absent or wrong-city artwork',()=>{
 const result=predict(model,{city:'Delhi',aqi:90,date:'2026-01-05'},now);
 assert.throws(()=>makePDF({result},{city:'Delhi',width:0,height:0,bytes:new Uint8Array()}),/Missing JPEG/);
 assert.throws(()=>makePDF({result},{city:'Mumbai',width:1,height:1,bytes:Uint8Array.of(255,216,255,217)}),/Check the report city/);
});
test('large daily movements are a higher-error subset of historical trend forecasts',()=>{
 let n=0,err=0,inside=0;
 for(const [city,rows] of Object.entries(days))for(const [date,aqi,y] of rows){
  const prior=previous(model,days,city,date);
  if(prior===undefined||Math.abs(aqi-prior)<50)continue;
  const r=predict(model,{city,date,aqi,prior,model:'trend'},now);
  n++;err+=Math.abs(r.estimate-y);inside+=Number(r.low<=y&&y<=r.high);
 }
 assert.equal(n,544);assert.equal((err/n).toFixed(2),'33.26');assert.equal(inside,364);
});
