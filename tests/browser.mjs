// This suite runs at build time. It checks only HawaCast with public fixtures.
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
page.on('pageerror',e=>errors.push(e.message));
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
 qa.layouts.push([width,height]);
 if(name) await page.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:84,animations:'disabled'});
}
try{
 const response=await page.goto(base,{waitUntil:'networkidle'});
 assert.equal(response.status(),200);
 await $('ready').waitFor({state:'visible'});
 assert.equal(await val('estimate'),'102');assert.equal(await val('interval'),'68–136');
 assert.equal(await page.locator('nav a').count(),4);
 qa.domContentLoaded=await page.evaluate(()=>Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd));
 qa.initialArt=await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/art/')).length);
 assert.ok(qa.initialArt<=2);
 await layout(1440,1000,'desktop');
 await layout(1024,800);
 await layout(768,1024);
 await layout(390,844,'mobile');
 await layout(320,720);
 await layout(844,390);
 await layout(1280,900);
 await page.locator('nav [href="#india"]').click();
 await page.locator('#map path').first().waitFor({state:'attached'});
 assert.equal(await page.locator('#map path').count(),36);
 assert.equal(await page.locator('#map .cityDot').count(),24);
 await $('stateArt').evaluate(img=>img.decode());
 assert.equal(await $('point').inputValue(),'Visakhapatnam');
 qa.air=await val('asof');
 if(!server){
   const live=await page.request.get(base+'/api/air');
   assert.equal(live.status(),200);
   const locations=Object.values((await live.json()).locations);
   qa.coverage={air:locations.filter(s=>s.air?.hourly?.length===24).length,weather:locations.filter(s=>s.weather).length};
   assert.ok(qa.coverage.air>0&&qa.coverage.weather>0);
 }
 await $('india').screenshot({path:out+'/atlas.jpg',type:'jpeg',quality:82,animations:'disabled'});
 if(await $('outlook').isVisible()){
   await $('pm10').click();await $('hour').press('End');assert.match(await val('hourValue'),/PM10/);
   await $('pm25').click();await $('hour').press('Home');assert.match(await val('hourValue'),/PM2.5/);
 }else assert.ok(server&&/unavailable|No recent data/.test(qa.air),'Missing live data '+qa.air);
 await $('refresh').click();
 // Preload only in the test runner, after capturing the actual page and resource budget.
 await page.evaluate(async()=>{await Promise.all(['s','c'].flatMap((p,k)=>Array.from({length:k?48:36},async(_,i)=>{
   const img=new Image();img.src='/art/'+p+i+'.webp';await img.decode();
 })));});
 for(const region of regions){
   await $('region').selectOption(String(region.id));
   assert.equal(await val('stateName'),region.name);
   assert.equal(await $('point').inputValue(),region.city);
   assert.equal(await $('stateArt').getAttribute('src'),'/art/s'+region.id+'.webp');
   assert.equal(await $('openCity').isVisible(),data.cities.includes(region.city));
   await $('flipArt').click();
   const point=points.find(p=>p.name===region.city);
   assert.equal(await $('stateArt').getAttribute('src'),'/art/c'+point.id+'.webp');
   assert.equal(await val('stateName'),region.city);
   await $('flipArt').click();
   assert.equal(await val('stateName'),region.name);
 }
 qa.regions=regions.length;qa.referencePoints=points.length;
 await page.locator('#map [data-region="20"]').dispatchEvent('click');
 assert.equal(await val('stateName'),'Rajasthan');
 await page.locator('#map [data-city="Mumbai"]').click();
 assert.equal(await $('point').inputValue(),'Mumbai');
 await $('point').selectOption('Pune');await $('openCity').click();assert.equal(await val('place'),'Pune');
 await $('region').selectOption('24');await $('syncCity').click();assert.equal(await $('point').inputValue(),'Pune');
 await $('city').selectOption('Visakhapatnam');
 await $('rangeHelp').click();assert.ok(await $('info').isVisible());await $('info').locator('button').click();
 await $('reveal').click();assert.match(await val('outcome'),/89/);await $('reveal').click();
 await $('archive').selectOption('2026-11-20');
 assert.equal(await $('aqi').inputValue(),'38');
 await $('reveal').click();assert.match(await val('outcome'),/93/);
 for (const city of data.cities){
   await $('city').selectOption(city);
   assert.equal(await val('place'),city);
   assert.equal(await $('point').inputValue(),city);
   assert.equal(await $('cityArt').getAttribute('src'),'/art/c'+cities.find(c=>c.name===city).id+'.webp');
   await $('cityArt').evaluate(img=>img.decode());
 }
 await $('city').selectOption('Hyderabad');
 qa.cities=data.cities.length;
 for (const model of ['trend','boost','net','ridge','same']){
   await $('model').selectOption(model);
   const aqi=Number(await $('aqi').inputValue()),date=await $('archive').inputValue();
   assert.equal(+await val('estimate'),predict(data,{city:'Hyderabad',aqi,date,prior:previous(data,archive,'Hyderabad',date),model},Date.UTC(2026,11,1)).estimate);
 }
 await page.locator('a[href="#models"]').first().click();
 await $('local').click();assert.match(await val('scope'),/Hyderabad/);await $('all').click();
 await $('errors').locator('summary').click();assert.equal(await page.locator('.month').count(),11);
 await page.locator('.month').last().click();assert.match(await val('monthNote'),/Nov 2026/);
 await page.getByRole('button',{name:'Use Boosted trees'}).click();
 await page.locator('button[type=submit]').click();
 for(const invalid of ['','-3','501','8.5','1e2','abc']){
   await $('aqi').fill(invalid);await page.locator('button[type=submit]').click();
   assert.match(await val('error'),/whole AQI/);
 }
 await $('date').fill('2025-10-10');await $('aqi').fill('82');await page.locator('button[type=submit]').click();
 assert.match(await val('error'),/date/);
 await $('date').fill('2025-12-31');await $('aqi').fill('82');await page.locator('button[type=submit]').click();
 assert.equal(await val('modeText'),'Your reading');assert.ok(await $('reveal').isHidden());
 await $('model').selectOption('trend');assert.match(await val('warning'),/Boosted trees/);
 await $('prior').fill('501');await page.locator('button[type=submit]').click();
 assert.match(await val('error'),/previous/);
 await $('prior').fill('54');await page.locator('button[type=submit]').click();
 assert.match(await val('why'),/54/);
 const event=page.waitForEvent('download');await $('save').click();assert.match((await event).suggestedFilename(),/Hyderabad-2026-01-01.csv/);
 await $('back').click();assert.equal(await val('modeText'),'Historical replay');
 await page.locator('nav a[href="#about"]').click();
 for (const entry of await page.locator('#about summary').all())await entry.click();
 await page.locator('footer a').click();await page.locator('nav a').first().click();
 const api=await page.request.post(base+'/api/forecast',{data:{city:'Delhi',date:'2025-12-31',aqi:120}});
 assert.equal(api.status(),200);
 assert.equal((await api.json()).estimate,predict(data,{city:'Delhi',date:'2025-12-31',aqi:120}).estimate);
 const invalid=await page.request.post(base+'/api/forecast',{data:{city:'Delhi',date:'2025-12-31',aqi:501}});
 assert.equal(invalid.status(),422);
 assert.equal(await $('estimate').evaluate(e=>getComputedStyle(e).animationName),'none');
 await page.emulateMedia({reducedMotion:'no-preference'});await $('model').selectOption('net');
 await $('estimate').evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished));});
 assert.equal(await $('estimate').evaluate(e=>getComputedStyle(e).opacity),'1');
 // Run axe in the test process via DevTools isolated execution, without changing site headers.
 await page.evaluate(await (await import('node:fs/promises')).readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'),'utf8'));
 await audit('desktop');
 await page.setViewportSize({width:390,height:844});
 await page.locator('.month').first().click();
 await $('rangeHelp').click();await audit('dialog');await page.keyboard.press('Escape');
 await page.locator('button[type=submit]').click();await audit('mobile input');
 await page.route('**/api/air',route=>route.fulfill({status:503,json:{error:'Unavailable'}}));
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.reload({waitUntil:'networkidle'});
 await $('india').scrollIntoViewIfNeeded();
 await page.getByText('No recent data.',{exact:false}).waitFor();
 assert.ok(await $('outlook').isHidden());
 assert.equal(await val('estimate'),'102');
 assert.deepEqual(errors,[]);
 console.log('HawaCast QA',JSON.stringify(qa));
 assert.deepEqual(qa.violations,[]);
 await writeFile(out+'/qa.json',JSON.stringify(qa));
} finally {
 await browser.close();
 server?.close();
}
