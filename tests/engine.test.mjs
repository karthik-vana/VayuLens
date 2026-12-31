import test from 'node:test';
import assert from 'node:assert/strict';
import {latest,shift,band,validate,predict,names,previous} from '../public/engine.mjs';
import data from '../public/model.json' with {type:'json'};
import days from '../public/replay.json' with {type:'json'};
import scores from '../public/scores.json' with {type:'json'};
import handler from '../api/forecast.js';
const demo={city:'Visakhapatnam',date:'2026-11-21',aqi:93};
const now=Date.UTC(2026,11,31);
test('IST cutoff, UTC dates, leap years',()=>{
  assert.equal(latest(Date.UTC(2026,11,30,10,29)),'2026-12-29');
  assert.equal(latest(Date.UTC(2026,11,30,10,30)),'2026-12-30');
  assert.equal(shift('2028-02-28'),'2028-02-29');
  assert.equal(shift('2026-12-31'),'2027-01-01');
});
test('CPCB boundaries',()=>assert.deepEqual([0,50,51,100,101,200,201,300,301,400,401,500].map(band),[0,0,1,1,2,2,3,3,4,4,5,5]));
test('inputs and model identifiers fail closed',()=>{
 for(const aqi of [NaN,-1,501,10.2,'45',null,[],Infinity])assert.throws(()=>validate(data,{...demo,aqi},now));
 for(const date of ['2026-02-29','2026-02-30','2027-01-01','01/03/2026','2025-12-30'])assert.throws(()=>validate(data,{...demo,date},now));
 for(const bad of [{model:'__proto__'},{model:'constructor'},{city:'Delhi<script>'},{actual:34},{city:null}])assert.throws(()=>validate(data,{...demo,...bad},now));
});
test('supported cities and extremes, ranges bounded',()=>{
 for(const city of data.cities)for(const model in names)for(const aqi of [0,1,50,200,400,500]){
  const r=predict(data,{...demo,city,model,aqi},now);
  assert.ok(r.low>=0 && r.high<=500 && r.low<=r.estimate && r.high>=r.estimate);
  if(!aqi)assert.ok(r.limited);
 }
});
test('reproduces held-out MAE, band match, coverage and misses across every city and model',()=>{
 for (const model in names){
  let n=0,err=0,covered=0,match=0,missed=0;
  for(const city of data.cities){
   let cityError=0;
   for(const [date,aqi,y] of days[city]){
    const r=predict(data,{date,city,aqi,prior:previous(data,days,city,date),model},now);
    n++;err+=Math.abs(r.estimate-y);cityError+=Math.abs(r.estimate-y);
    covered+=Number(r.low<=y && y<=r.high);match+=Number(band(r.estimate)===band(y));missed+=Number(y>200 && r.estimate<=200);
   }
   assert.equal(Number((cityError/days[city].length).toFixed(3)),scores.city[city][model].mae);
  }
  const s=scores.overall[model];
  assert.equal(n,7595);assert.equal(n,s.n);assert.equal(Number((err/n).toFixed(3)),s.mae);
  assert.equal(Number((covered/n).toFixed(4)),s.coverage);assert.equal(Number((match/n).toFixed(4)),s.band);assert.equal(missed,s.misses);
 }
});
function request(body,method='POST',mime='application/json'){
 const out={setHeader(){},status(v){this.code=v;return this;},json(v){this.data=v;return this;}};
 return handler({method,headers:{'content-type':mime},body},out);
}
test('API validation, content types, size and inference',()=>{
 assert.equal(request(demo,'GET').code,405);assert.equal(request(demo,'POST','text/plain').code,415);
 assert.equal(request('!!').code,400);assert.equal(request('x'.repeat(1025)).code,413);
 for(const bad of [null,[],{}, {...demo,malicious:true},{...demo,model:'prototype'}])assert.equal(request(bad).code,422);
 // Production wall clocks may be earlier than the archive snapshot in some CI environments.
 const result=request({...demo,date:'2025-12-31'});
 assert.equal(result.code,200);assert.equal(result.data.estimate,predict(data,{...demo,date:'2025-12-31'},now).estimate);
});
test('previous-day trend requires adjacent history and never invents a reading',()=>{
 const prior=previous(data,days,demo.city,demo.date);
 assert.equal(prior,38);
 const r=predict(data,{...demo,prior},now);
 assert.deepEqual([r.estimate,r.low,r.high,r.usedModel],[102,68,136,'trend']);
 const fallback=predict(data,demo,now);
 assert.deepEqual([fallback.estimate,fallback.low,fallback.high,fallback.usedModel],[98,64,132,'boost']);
 assert.equal(previous(data,{[demo.city]:[['2026-11-19',42,38]]},demo.city,demo.date),undefined);
 for(const prior of [null,-1,501,NaN,'38',8.8])assert.throws(()=>predict(data,{...demo,prior},now));
 assert.equal(predict(data,{...demo,prior:0},now).usedModel,'trend');
});
test('risk is a separate probability and is suppressed for unsupported cases',()=>{
 const r=predict(data,{...demo,prior:38},now);
 assert.ok(r.poorAirRisk>0&&r.poorAirRisk<1);
 for(const model of Object.keys(names))assert.equal(predict(data,{...demo,prior:38,model},now).poorAirRisk,r.poorAirRisk);
 assert.equal(predict(data,{...demo,aqi:500},now).poorAirRisk,null);
 assert.equal(scores.risk.bins.reduce((n,v)=>n+v.events,0),504);
 assert.equal(scores.risk.bins.reduce((n,v)=>n+v.n,0),7595);
});
