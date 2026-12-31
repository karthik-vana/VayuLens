import {predict,previous} from '../public/engine.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>JSON.parse(readFileSync(p));
const model=read('public/model.json'), days=read('public/replay.json'), expected=read('.cache/expected.json');
let n=0;
for(const city of model.cities) {
  for(const [i,[date,aqi]] of days[city].entries()) {
    for(const key of Object.keys(expected[city])) {
      const r=predict(model,{city,date,aqi,prior:previous(model,days,city,date),model:key},Date.UTC(2026,11,1));
      assert.deepEqual([r.estimate,r.low,r.high],expected[city][key][i],city+' '+date+' '+key);
      n++;
    }
  }
}
console.log(n+' Python/JavaScript forecast and interval checks passed.');
