import {predict,previous} from '../public/engine.mjs';
import data from '../public/model.json' with {type:'json'};
import test from '../public/replay.json' with {type:'json'};
import {cpus} from 'node:os';
const samples=Object.entries(test).flatMap(([city,days])=>days.map(([date,aqi])=>({date,city,aqi,prior:previous(data,test,city,date)})));
const output={node:process.version,cpu:cpus()[0].model,samples:samples.length,models:{}};
for(const model of ['trend','season','boost','net','ridge','same']){
 const inputs=samples.map(s=>({...s,model}));
 const now=Date.UTC(2026,11,1);
 for(const input of inputs.slice(0,1000))predict(data,input,now);
 const times=inputs.map(s=>{
  const t=performance.now();predict(data,s,now);return (performance.now()-t)*1000;
 }).sort((a,b)=>a-b);
 output.models[model]={p50_us:+times[Math.floor(.5*times.length)].toFixed(2),p95_us:+times[Math.floor(.95*times.length)].toFixed(2)};
}
console.log(JSON.stringify(output,null,2));
