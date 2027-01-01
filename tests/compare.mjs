// Compare six equivalent independent calls and a shared evaluation on the same inputs.
import {cpuUsage} from 'node:process';
import {cpus} from 'node:os';
import assert from 'node:assert/strict';
import {names,previous,predict,predictAll} from '../public/engine.mjs';
import data from '../public/model.json' with {type:'json'};
import test from '../public/replay.json' with {type:'json'};

const now=Date.UTC(2026,11,1);
const samples=Object.entries(test).flatMap(([city,days])=>days.map(([date,aqi])=>({date,city,aqi,prior:previous(data,test,city,date)})));
const keys=Object.keys(names);
const separate=row=>Object.fromEntries(keys.map(model=>[model,predict(data,{...row,model},now)]));
const shared=row=>predictAll(data,row,now);
const start=cpuUsage();
for(const row of samples)assert.deepEqual(shared(row),separate(row));
const stats={};
const runs=[['individual',separate],['shared',shared]];
for(let rep=0;rep<4;rep++){
 for(const [id,method] of runs){
  const list=stats[id]??=[];
  for(const row of samples){
   const t=performance.now();method(row);list.push((performance.now()-t)*1000);
  }
 }
 runs.reverse();
}
const report={node:process.version,cpu:cpus()[0].model,rows:samples.length,rounds:4,models:keys.length};
for(const [id,list] of Object.entries(stats)){
 list.sort((a,b)=>a-b);
 report[id]={p50_us:+list[Math.floor(.5*list.length)].toFixed(2),p95_us:+list[Math.floor(.95*list.length)].toFixed(2)};
}
report.medianSpeedup=+(report.individual.p50_us/report.shared.p50_us).toFixed(2);
report.userCPUSeconds=+(cpuUsage(start).user/1e6).toFixed(2);
console.log(JSON.stringify(report,null,2));
