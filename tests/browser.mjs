// This suite runs at build time. It checks only VayuLens with public fixtures.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFile, mkdir } from 'node:fs/promises';
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { serve } from './serve.mjs';
import data from '../public/model.json' with {type:'json'};
import {cities,regions,points} from '../public/places.mjs';
import archive from '../public/replay.json' with {type:'json'};
import {predict,previous} from '../public/engine.mjs';
const server=process.env.QA_BASE ? null : await serve();
const base=process.env.QA_BASE || 'http://127.0.0.1:'+server.address().port;
const out=process.env.QA_OUT || 'public/screens';
await mkdir(out,{recursive:true});
const config={headless:true,executablePath:process.env.CHROME_PATH || await chromium.executablePath(),
  args: process.env.CHROME_PATH ? [] : chromium.args.filter(s=>s!=='--single-process')};
const browser=await pw.launch(config);
const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
page.setDefaultTimeout(16000);
const errors=[],qa={browser:browser.version(),layouts:[],violations:[],base:server?'build':'hosted'};
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message,e.stack);});
const $=s=>page.locator('#'+s);
const val=s=>$(s).innerText();
async function audit(id){
 if(!await page.evaluate(()=>Boolean(window.axe))) await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')});
 const violations=await page.evaluate(async()=>{
  const result=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
  return result.violations.map(v=>[v.id,v.nodes.slice(0,4).map(n=>n.target.join(','))]);
 });
 if(violations.length)qa.violations.push({id,violations});
}
async function layout(width,height,name) {
 await page.setViewportSize({width,height});
 await page.waitForTimeout(80);
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 assert.ok(overflow<=1,'overflow: '+width+' by '+overflow);
 const clear=await page.evaluate(()=>{
   const top=document.querySelector('.weather').getBoundingClientRect().top;
   return ['weatherAt','landmark'].every(id=>document.getElementById(id).getBoundingClientRect().bottom<=top);
 });
 assert.ok(clear,'Weather row overlaps a caption at '+width);
 qa.layouts.push([width,height]);
 if(name) await page.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:84,animations:'disabled'});
}
const tabs=['today','week','india','predict','models','about'];
const click=async id=>$(id).click();
async function go(id){
 await page.locator('nav a[href="#'+id+'"]').click();
 await $(id).waitFor({state:'visible'});
 await page.locator('nav [aria-current][href="#'+id+'"]').waitFor();
 assert.equal(await page.locator('main section:visible').count(),1);
 assert.ok(await page.evaluate(()=>window.scrollY<2),id+' did not start at the top');
}
const close=async()=>page.keyboard.press('Escape');
const checkWidth=async tab=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tab+' overflow');
try{
 const response=await page.goto(base,{waitUntil:'networkidle'});
 assert.equal(response.status(),200);
 await $('today').waitFor();
 assert.equal(await page.locator('nav a').count(),6);
 assert.equal(await val('place'),'Visakhapatnam');
 qa.domContentLoaded=await page.evaluate(()=>Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd));
 qa.initialArt=await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/art/')).length);
 assert.equal(qa.initialArt,1);
 assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>/model.json|replay.json|india.json/.test(r.name)).length),0);
 await page.evaluate(await (await import('node:fs/promises')).readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'),'utf8'));
 await layout(1440,1000,'desktop');await audit('today');
 for(const [w,h] of [[1024,800],[768,1024],[390,844],[320,720],[844,390],[1280,900]])await layout(w,h,w===390?'mobile':null);
 await click('explainPM');await audit('help');await close();
 qa.air=await val('freshness');
 if(!server){
   const res=await page.request.get(base+'/api/air');
   assert.equal(res.status(),200);
   const rows=Object.values((await res.json()).locations);
   qa.coverage={air:rows.filter(r=>r.air?.hourly?.length===24).length,
     weather:rows.filter(r=>Object.keys(r.weather?.days??{}).length===7).length,
     completeDays:rows.map(r=>Object.values(r.air?.days??{}).filter(v=>v.every(Number.isFinite)).length)};
   assert.ok(qa.coverage.air&&qa.coverage.weather);
 }
 if(await $('hours').isVisible()){
   await click('pm10');assert.match(await val('lowLabel'),/PM10/);
   await $('hour').press('End');assert.ok(+await $('hour').inputValue()>=20);
   await click('pm25');await $('hour').press('Home');
   if(await $('lowest').isVisible())await click('lowest');
   assert.match(await val('hourValue'),/IST/);
 }else assert.ok(server,'Hourly feed missing on public deployment');
 console.log('Today checked');await click('refresh');
 await click('location');await $('search').fill('not a city');
 assert.match(await val('suggestions'),/No match/);
 await $('search').fill('bombay');await $('search').press('Enter');
 assert.equal(await val('place'),'Mumbai');assert.ok(await $('picker').isHidden());
 await click('location');await $('search').fill('vizag');await $('search').press('Enter');
 assert.equal(await val('place'),'Visakhapatnam');
 await go('week');
 assert.equal(await page.locator('#days button').count(),7);
 for(let i=0;i<7;i++){
  await page.locator('#days button').nth(i).click();
  assert.equal(await page.locator('#days [aria-pressed=true]').count(),1);
 }
 await click('weekRefresh');await click('whyGap');await close();await audit('week');
 console.log('Week checked');await go('india');
 await page.locator('#map path.territory').first().waitFor({state:'attached'});
 assert.equal(await page.locator('#map path.territory').count(),36);
 assert.equal(await page.locator('#map .mapName:visible').count(),36);
 await $('stateArt').evaluate(img=>img.decode());
 await $('india').screenshot({path:out+'/atlas.jpg',type:'jpeg',quality:82});
 await audit('india');await click('cityLayer');
 assert.equal(await page.locator('#map .mapName:visible').count(),48);
 await page.locator('[data-name="Mumbai"] text').dispatchEvent('click');
 assert.equal(await $('point').inputValue(),'Mumbai');
 await click('zoomin');await click('zoomout');await click('zoomin');await click('reset');
 await click('states');
 await page.locator('#map [data-region="20"]').dispatchEvent('click');
 assert.equal(await val('stateName'),'Rajasthan');
 await page.evaluate(async()=>Promise.all(['s','c'].flatMap((p,k)=>Array.from({length:k?48:36},async(_,i)=>{
  const img=new Image();img.src='/art/'+p+i+'.webp';await img.decode();
 }))));
 for(const region of regions){
  await $('region').selectOption(String(region.id));
  assert.equal(await $('point').inputValue(),region.city);
  assert.equal(await val('stateName'),region.name);
  assert.equal(await $('stateArt').getAttribute('src'),'/art/s'+region.id+'.webp');
  await $('flipArt').evaluate(e=>e.click());
  assert.equal(await val('stateName'),region.city);
  for(const p of points.filter(p=>p.region===region.id)){
    await $('point').selectOption(p.name);
    assert.equal(await val('airTitle'),p.name);
    assert.equal(await $('stateArt').getAttribute('src'),'/art/c'+p.id+'.webp');
  }
 }
 console.log('Map checked');qa.regions=regions.length;qa.referencePoints=points.length;
 await click('syncCity');assert.equal(await $('point').inputValue(),'Visakhapatnam');
 await $('region').selectOption('24');await click('openWeek');await $('week').waitFor();
 assert.match(await val('weekCity'),/Agartala/i);
 await go('predict');await $('unsupported').waitFor();
 assert.ok(await $('submit').isDisabled());
 await go('india');await $('region').selectOption('0');await $('point').selectOption('Visakhapatnam');
 await click('openCity');await $('today').waitFor();assert.equal(await val('place'),'Visakhapatnam');
 await go('predict');await click('example');await $('result').waitFor();
 assert.equal(await val('estimate'),'102');assert.equal(await val('interval'),'68–136');
 await click('rangeHelp');await close();
 await click('reveal');assert.match(await val('outcome'),/89/);
 await $('archive').selectOption('2026-11-20');assert.equal(await $('aqi').inputValue(),'38');
 await click('reveal');assert.match(await val('outcome'),/93/);
 for(const city of data.cities){
  await $('city').selectOption(city);
  assert.equal(await val('answerCity'),city);
  assert.equal(await $('predictionArt').getAttribute('src'),'/art/c'+cities.find(p=>p.name===city).id+'.webp');
 }
 console.log('Forecast cities checked');qa.cities=data.cities.length;
 await $('city').selectOption('Hyderabad');
 for(const model of ['trend','season','boost','net','ridge','same']){
   await $('model').selectOption(model);
   const aqi=Number(await $('aqi').inputValue()),date=await $('archive').inputValue();
   assert.equal(+await val('estimate'),predict(data,{city:'Hyderabad',aqi,date,prior:previous(data,archive,'Hyderabad',date),model},Date.UTC(2026,11,1)).estimate);
 }
 await $('result').locator('summary').click();await audit('example');
 await go('models');await click('local');assert.match(await val('scope'),/Hyderabad/);await click('all');
 await click('metrics');await close();
 for(const entry of await page.locator('#models summary').all())await entry.click();
 await page.locator('.month').last().click();assert.match(await val('monthNote'),/Nov 2026/);await audit('models');
 await page.getByRole('button',{name:'Use Boosted trees'}).click();await $('predict').waitFor();
 await click('manual');await click('sample');await $('result').waitFor();await click('manual');
 for(const invalid of ['','-3','501','8.5','1e2','abc']){
   await $('aqi').fill(invalid);await click('submit');assert.match(await val('error'),/whole AQI/);
 }
 await $('date').fill('2025-10-10');await $('aqi').fill('82');await click('submit');assert.match(await val('error'),/date/);
 await $('date').fill('2025-12-31');await click('submit');assert.ok(await $('reveal').isHidden());
 await $('model').selectOption('trend');assert.match(await val('warning'),/Boosted trees/);
 await $('prior').fill('501');await click('submit');assert.match(await val('error'),/previous/);
 await $('prior').fill('54');await click('submit');
 const event=page.waitForEvent('download');await click('save');assert.match((await event).suggestedFilename(),/VayuLens-Hyderabad-2026-01-01.csv/);
 await go('about');await $('topics').locator('summary').first().waitFor();
 for(const entry of await page.locator('#topics summary').all())await entry.click();
 await audit('about');
 for(const [width,height] of [[320,720],[390,844],[768,1024]]){
   await page.setViewportSize({width,height});
   for(const tab of tabs){await go(tab);await checkWidth(tab);}
 }
 await page.setViewportSize({width:390,height:844});await go('predict');await click('demo');await $('answerDialog').waitFor();
 await audit('mobile result');await close();await click('manual');await audit('mobile input');
 await $('aqi').fill('80');await click('submit');await $('answerDialog').waitFor();await close();
 const request={city:'Delhi',date:'2025-12-31',aqi:120,prior:105,model:'season'};
 const api=await page.request.post(base+'/api/forecast',{data:request});assert.equal(api.status(),200);
 const actual=await api.json(),expected=predict(data,request);
 assert.equal(actual.estimate,expected.estimate);assert.equal(actual.poorAirRisk,expected.poorAirRisk);
 assert.equal((await page.request.post(base+'/api/forecast',{data:{...request,aqi:501}})).status(),422);
 await go('today');assert.equal(await $('cityArt').evaluate(e=>getComputedStyle(e).animationName),'none');
 await page.emulateMedia({reducedMotion:'no-preference'});await go('week');
 await $('week').evaluate(async e=>{await Promise.all(e.getAnimations().map(a=>a.finished));});
 await page.route('**/api/air',route=>route.fulfill({status:503,json:{error:'Unavailable'}}));
 await go('today');await page.reload({waitUntil:'networkidle'});
 assert.match(await val('freshness'),/No recent/);assert.equal(await val('fine'),'—');
 await go('predict');await page.locator('#model option').first().waitFor({state:'attached'});await click('demo');await $('answerDialog').waitFor();assert.equal(await val('estimate'),'102');
 console.log('VayuLens QA',JSON.stringify(qa),JSON.stringify(errors));
 assert.deepEqual(errors,[]);assert.deepEqual(qa.violations,[]);
 await writeFile(out+'/qa.json',JSON.stringify(qa));
}finally{await browser.close();server?.close();}
