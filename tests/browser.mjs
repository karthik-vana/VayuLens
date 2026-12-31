// This suite runs at build time. It checks only HawaCast with public fixtures.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFile, mkdir } from 'node:fs/promises';
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { serve } from './serve.mjs';
import data from '../public/model.json' with {type:'json'};
import {predict} from '../public/engine.mjs';
const server=process.env.QA_BASE ? null : await serve();
const base=process.env.QA_BASE || 'http://127.0.0.1:'+server.address().port;
const out=process.env.QA_OUT || 'public/screens';
await mkdir(out,{recursive:true});
const config={headless:true,executablePath:process.env.CHROME_PATH || await chromium.executablePath(),
  args: process.env.CHROME_PATH ? [] : chromium.args.filter(s=>s!=='--single-process')};
const browser=await pw.launch(config);
const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
page.setDefaultTimeout(7000);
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
 assert.equal(await val('estimate'),'98');assert.equal(await val('interval'),'64–132');
 assert.equal(await page.locator('nav a').count(),3);
 qa.domContentLoaded=await page.evaluate(()=>Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd));
 await layout(1440,1000,'desktop');
 await layout(1024,800);
 await layout(768,1024);
 await layout(390,844,'mobile');
 await layout(320,720);
 await layout(844,390);
 await layout(1280,900);
 await $('rangeHelp').click();assert.ok(await $('info').isVisible());await $('info').locator('button').click();
 await $('reveal').click();assert.match(await val('outcome'),/89/);await $('reveal').click();
 await $('archive').selectOption('2026-11-20');
 assert.equal(await $('aqi').inputValue(),'38');
 await $('reveal').click();assert.match(await val('outcome'),/93/);
 for (const city of data.cities){
   await $('city').selectOption(city);
   assert.equal(await val('place'),city);
 }
 await $('city').selectOption('Hyderabad');
 for (const model of ['boost','net','ridge','same']){
   await $('model').selectOption(model);
   const aqi=Number(await $('aqi').inputValue()),date=await $('archive').inputValue();
   assert.equal(+await val('estimate'),predict(data,{city:'Hyderabad',aqi,date,model},Date.UTC(2026,11,1)).estimate);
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
 const event=page.waitForEvent('download');await $('save').click();assert.match((await event).suggestedFilename(),/Hyderabad-2026-01-01.csv/);
 await $('back').click();assert.equal(await val('modeText'),'Historical replay');
 await page.locator('a[href="#about"]').click();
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
 assert.deepEqual(errors,[]);
 console.log('HawaCast QA',JSON.stringify(qa));
 assert.deepEqual(qa.violations,[]);
 await writeFile(out+'/qa.json',JSON.stringify(qa));
} finally {
 await browser.close();
 server?.close();
}
