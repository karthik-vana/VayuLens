import {predict,previous} from '../public/engine.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>JSON.parse(readFileSync(p));
const model=read('public/model.json'), days=read('public/replay.json'), expected=read('.cache/expected.json');
const risk=read('.cache/risk.json');let n=0,k=0;
for(const city of model.cities) {
  for(const [i,[date,aqi]] of days[city].entries()) {
    for(const key of Object.keys(expected[city])) {
      const r=predict(model,{city,date,aqi,prior:previous(model,days,city,date),model:key},Date.UTC(2026,11,1));
      assert.deepEqual([r.estimate,r.low,r.high],expected[city][key][i],city+' '+date+' '+key);
      if(key==='season'&&!r.limited){
        assert.ok(Math.abs(r.poorAirRisk-risk[city][i])<1e-8,city+' '+date+' risk');
        k++;
      }
      n++;
    }
  }
}
console.log(k+' supported risk matches and '+n+' Python/JavaScript forecast and interval checks passed.');
