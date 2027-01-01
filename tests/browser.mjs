// This suite runs at build time. It checks only VayuLens with public fixtures.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { serve } from './serve.mjs';
import data from '../public/model.json' with {type:'json'};
import {cities,regions,points} from '../public/places.mjs';
import archive from '../public/replay.json' with {type:'json'};
import {createHash} from 'node:crypto';
import {examples} from '../public/examples.mjs';
import {predict,previous} from '../public/engine.mjs';
const server=process.env.QA_BASE ? null : await serve();
const base=process.env.QA_BASE || 'http://127.0.0.1:'+server.address().port;
const out=process.env.QA_OUT || '.cache/screens';
await mkdir(out,{recursive:true});
const config={headless:true,executablePath:process.env.CHROME_PATH || await chromium.executablePath(),
  args: process.env.CHROME_PATH ? [] : chromium.args.filter(s=>s!=='--single-process')};
const browser=await pw.launch(config);
const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce',hasTouch:true});
page.setDefaultTimeout(16000);
const errors=[],qa={browser:browser.version(),layouts:[],violations:[],base:server?'build':'hosted'};
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message,e.stack);});
const $=s=>page.locator('#'+s);
const val=s=>$(s).innerText();
const photos=new Set();
async function pdf(city,options={}){
 const link=page.locator('#pdf[download]');
 await link.waitFor();
 const event=page.waitForEvent('download',{timeout:10000});
 await link.click();
 const download=await event;
 const name=download.suggestedFilename();
 assert.ok(name.startsWith('VayuLens-'+city+'-')&&name.endsWith('.pdf'));
 const bytes=await readFile(await download.path()),raw=bytes.toString('latin1');
 assert.ok(raw.startsWith('%PDF-1.4')&&raw.endsWith('%%EOF\n'));
 assert.ok(raw.includes('('+city+') Tj'));
 assert.ok(raw.includes('('+await val('estimate')+') Tj'));
 assert.ok(raw.includes('('+await val('interval').then(v=>v.replace('–',' - '))+') Tj'));
 const marker=raw.indexOf('/Subtype /Image');
 const start=raw.indexOf('stream\n',marker)+7,end=raw.indexOf('\nendstream',start);
 assert.ok(marker>0&&end-start>3000);
 assert.equal(bytes.readUInt16BE(start),0xffd8);
 assert.equal(bytes.readUInt16BE(end-2),0xffd9);
 photos.add(createHash('sha256').update(bytes.subarray(start,end)).digest('hex'));
 assert.equal(raw.includes('Actual AQI  '),options.actual!=null);
 if(options.actual!=null)assert.ok(raw.includes('Actual AQI  '+options.actual+' '));
 if(options.file)await writeFile(out+'/'+options.file+'.pdf',bytes);
 if(options.text)assert.ok(raw.includes(options.text.replaceAll('(','\\(').replaceAll(')','\\)')),options.text);
 qa.reportDownloads=(qa.reportDownloads||0)+1;
 return raw;
}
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
   const group=await page.request.get(base+'/api/air?group=0');
   assert.equal(group.status(),200);
   const home=(await group.json()).locations.Visakhapatnam;
   qa.firstCity={air:home?.air?.hourly?.length??0,weather:Object.keys(home?.weather?.days??{}).length};
   console.log('Selected group',JSON.stringify(qa.firstCity));
   const res=await page.request.get(base+'/api/air');
   assert.equal(res.status(),200);
   const rows=Object.values((await res.json()).locations);
   qa.coverage={air:rows.filter(r=>r.air?.hourly?.length===24).length,
     weather:rows.filter(r=>Object.keys(r.weather?.days??{}).length===7).length,
     completeDays:rows.map(r=>Object.values(r.air?.days??{}).filter(v=>v.every(Number.isFinite)).length)};
   console.log('Full feed',JSON.stringify(qa.coverage));
   assert.ok(qa.coverage.air&&qa.coverage.weather);
   assert.ok(qa.firstCity.air&&qa.firstCity.weather,'The selected city must have weather and air estimates');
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
 assert.equal(await val('stateName'),'Visakhapatnam');
 assert.equal(await $('cityLayer').getAttribute('aria-pressed'),'true');
 await click('states');
 assert.equal(await page.locator('#map .mapName:visible').count(),36);
 await $('stateArt').evaluate(img=>img.decode());
 await $('india').screenshot({path:out+'/atlas.jpg',type:'jpeg',quality:82});
 await audit('india');
 // Use actual pointer clicks, including a deliberately slow Delhi image. An old label or image must never win.
 const label=(mode,name)=>page.locator('[data-layer="'+mode+'"][data-name="'+name+'"] text');
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 await page.route('**/art/s31.webp',async r=>{await gate;await r.continue();});
 const checkArt=async (kind,place,city,file,landmark)=>{
  assert.equal(await val('stateName'),place);
  assert.equal(await val('chosen'),city);
  assert.equal(await $('point').inputValue(),city);
  assert.equal((await val('placeKind')).toLowerCase(),kind);
  await $('stateArt').evaluate(img=>img.decode());
  await page.locator('#stateArt[data-loaded=yes]').waitFor();
  assert.equal(await $('stateArt').getAttribute('src'),'/art/'+file+'.webp');
  assert.equal(await val('stateLandmark'),landmark+' · Illustration');
 };
 // Exercise the rendered SVG instead of firing a synthetic click on a known element.
 const atMap=async(x,y,touch=false)=>{
  const pos=await $('map').evaluate((svg,[x,y])=>{
   const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());
   return [p.x,p.y];
  },[x,y]);
  if(touch)await page.touchscreen.tap(...pos);
  else await page.mouse.click(...pos);
 };
 const checkDelhi=()=>checkArt('union territory','Delhi','Delhi','s31','Qutub Minar');
 const checkUP=()=>checkArt('state','Uttar Pradesh','Lucknow','s25','Taj Mahal, Agra');
 await label('state','Uttarakhand').click();
 await checkArt('state','Uttarakhand','Dehradun','s26','Kedarnath Temple');
 await label('state','Delhi').click();
 assert.equal(await val('stateName'),'Delhi');
 assert.ok(await $('stateArt').isHidden());
 await label('state','Uttarakhand').click();release();
 await checkArt('state','Uttarakhand','Dehradun','s26','Kedarnath Temple');
 await page.unroute('**/art/s31.webp');
 await label('state','Delhi').click();
 await checkDelhi();
 await label('state','Uttar Pradesh').click();await checkUP();
 await atMap(213,181);await checkDelhi();
 await click('zoomin');await atMap(251,223);await checkUP();
 await atMap(198,182);await checkDelhi();await click('reset');
 await click('flipArt');assert.equal(await $('cityLayer').getAttribute('aria-pressed'),'true');
 await checkArt('city','Delhi','Delhi','c6','India Gate');
 await click('flipArt');await checkDelhi();
 await click('cityLayer');
 await label('city','Dehradun').click();
 await checkArt('city','Dehradun','Dehradun','c41','Forest Research Institute');
 await label('city','Delhi').click();
 await checkArt('city','Delhi','Delhi','c6','India Gate');
 await go('today');assert.equal(await val('place'),'Delhi');
 await click('location');await $('search').fill('Noida');await $('search').press('Enter');
 await go('india');qa.mapSelection=true;
 await checkArt('city','Noida','Noida','c22','Wave One skyline');
 await click('location');await $('search').fill('New Delhi');await $('search').press('Enter');
 await checkArt('city','Delhi','Delhi','c6','India Gate');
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
  assert.equal(await val('stateName'),region.name);assert.equal(await val('chosen'),region.city);
  assert.equal(await $('stateArt').getAttribute('src'),'/art/s'+region.id+'.webp');
  await $('flipArt').evaluate(e=>e.click());
  assert.equal(await val('stateName'),region.city);
  for(const p of points.filter(p=>p.region===region.id)){
    await $('point').selectOption(p.name);
    assert.equal(await val('airTitle'),p.name);assert.equal(await val('chosen'),p.name);
    assert.equal(await $('stateArt').getAttribute('src'),'/art/c'+p.id+'.webp');
  }
 }
 console.log('Map checked');qa.regions=regions.length;qa.referencePoints=points.length;
 await click('syncCity');assert.equal(await $('point').inputValue(),await val('chosen'));
 await click('reset');await click('states');
 await $('region').selectOption('24');await click('openWeek');await $('week').waitFor();
 assert.match(await val('weekCity'),/Agartala/i);
 await go('predict');await $('unsupported').waitFor();
 assert.ok(await $('submit').isDisabled());
 await click('example');await $('result').waitFor();assert.equal(await val('answerCity'),'Visakhapatnam');
 await click('manual');
 await go('india');await $('region').selectOption('0');await $('point').selectOption('Visakhapatnam');
 await click('openCity');await $('today').waitFor();assert.equal(await val('place'),'Visakhapatnam');
 await go('predict');await click('example');await $('result').waitFor();
 assert.equal(await val('estimate'),'158');assert.equal(await val('interval'),'113–203');
 assert.match(await val('warning'),/75 points/);
 await pdf('Visakhapatnam',{text:'HISTORICAL EXAMPLE'});
 await click('rangeHelp');await close();
 await click('reveal');assert.match(await val('outcome'),/254/);
 await pdf('Visakhapatnam',{actual:254,text:'Absolute error  96',file:'Visakhapatnam'});
 await $('predict').screenshot({path:out+'/prediction.jpg',type:'jpeg',quality:87});
 await click('example');assert.equal(await $('archive').inputValue(),'2026-10-23');
 await $('archive').selectOption('2026-11-21');assert.equal(await val('estimate'),'102');assert.equal(await val('interval'),'68–136');
 await click('reveal');assert.match(await val('outcome'),/89/);
 await pdf('Visakhapatnam',{actual:89,file:'November'});

 await $('archive').selectOption('2026-11-20');assert.equal(await $('aqi').inputValue(),'38');
 await click('reveal');assert.match(await val('outcome'),/93/);
 photos.clear();
 for(const city of data.cities){
  await $('city').selectOption(city);
  assert.equal(await val('answerCity'),city);
  await pdf(city,{text:'HISTORICAL EXAMPLE'});
  assert.equal(await $('predictionArt').getAttribute('src'),'/art/c'+cities.find(p=>p.name===city).id+'.webp');
 }
 assert.equal(photos.size,24);qa.distinctPictures=photos.size;
 console.log('Forecast cities and PDF pictures checked');qa.cities=data.cities.length;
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
 await pdf('Hyderabad',{text:'Boosted trees (one reading)'});
 await $('prior').fill('501');await click('submit');assert.match(await val('error'),/previous/);
 await $('prior').fill('54');await click('submit');
 const event=page.waitForEvent('download');await click('save');const download=await event;
 assert.equal(download.suggestedFilename(),'VayuLens-Hyderabad-2026-01-01.csv');
 const csv=await readFile(await download.path(),'utf8');
 assert.ok(csv.includes('Hyderabad,2025-12-31,82,54,trend,2026-01-01,'+await val('estimate')+','));
 await pdf('Hyderabad',{text:'YOUR BULLETIN'});
 await click('example');await click('manual');
 assert.equal(await $('aqi').inputValue(),'82');assert.equal(await $('prior').inputValue(),'54');
 await go('about');await $('topics').locator('summary').first().waitFor();
 for(const entry of await page.locator('#topics summary').all())await entry.click();
 await audit('about');
 for(const [width,height] of [[320,720],[390,844],[768,1024]]){
   await page.setViewportSize({width,height});
   for(const tab of tabs){await go(tab);await checkWidth(tab);}
 }
 await page.setViewportSize({width:390,height:844});
 await go('india');await click('states');await click('reset');
 for(const x of [179,198,213,235,287]){
   await atMap(251,223,true);await checkUP();
   await atMap(x,183-(x-179)/18,true);await checkDelhi();
 }
 const testLabels=async(layer,items,prefix)=>{
   // Tap all label centres on a phone, including long and multi-line names.
   const targets=await page.locator('#map .mapName:visible text').evaluateAll(nodes=>nodes.map(n=>{
     const b=n.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2];
   }));
   assert.equal(targets.length,items.length);
   for(const i of items){
     await page.touchscreen.tap(...targets[i.id]);
     const snapshot=await page.evaluate(()=>['stateName','mapLabel','stateLandmark','chosen'].map(id=>document.getElementById(id).textContent)
       .concat(document.getElementById('stateArt').getAttribute('src')));
     assert.deepEqual(snapshot,[i.name,i.name,i.place+' · Illustration',i.city??i.name,'/art/'+prefix+i.id+'.webp'],layer+' '+i.name);
   }
 };
 await testLabels('state',regions,'s');
 await click('cityLayer');await testLabels('city',points,'c');
 qa.tappedLabels=regions.length+points.length;
 await atMap(180.6,182.7,true);
 await $('mapChooser').waitFor();
 for(const name of ['Delhi','Gurugram','Noida'])assert.ok((await val('mapChoices')).includes(name));
 await audit('nearby cities');
 await page.locator('#mapChoices button').filter({hasText:'Delhi'}).tap();
 await checkArt('city','Delhi','Delhi','c6','India Gate');
 const mobilePhoto=await $('stateArt').evaluate(img=>{
   const rect=img.getBoundingClientRect();
   const button=document.getElementById('flipArt').getBoundingClientRect();
   const text=document.getElementById('placeKind').getBoundingClientRect();
   const [x]=getComputedStyle(img).objectPosition.split(' ');
   const scaledWidth=Math.max(rect.width,img.naturalWidth*rect.height/img.naturalHeight);
   // The India Gate arch spans roughly 57% through 86% of the original panorama.
   const offset=(scaledWidth-rect.width)*parseFloat(x)/100;
   return rect.height>=90&&rect.right<=button.left&&rect.bottom<=text.top&&
     scaledWidth*.57>=offset&&scaledWidth*.86<=offset+rect.width;
 });
 assert.ok(mobilePhoto,'The Delhi landmark should be visible above its caption without the switch overlapping');
 qa.mobileLandmark=mobilePhoto;
 await page.locator('.mapGrid .controls').screenshot({path:out+'/delhi-card.jpg',type:'jpeg',quality:88});
 await page.evaluate(()=>scrollTo(0,0));
 await atMap(184,184.3,true);
 await page.locator('#mapChoices button').filter({hasText:'Noida'}).tap();
 await checkArt('city','Noida','Noida','c22','Wave One skyline');
 await atMap(177.2,185.8,true);
 await page.locator('#mapChoices button').filter({hasText:'Gurugram'}).tap();
 await checkArt('city','Gurugram','Gurugram','c23','Cyber City');
 qa.nearbyCities=true;
 await click('states');
 for(const [name,city,id,landmark] of [['Delhi','Delhi','s31','Qutub Minar'],['Uttarakhand','Dehradun','s26','Kedarnath Temple']]){
  await label('state',name).tap();
  await checkArt(name==='Delhi'?'union territory':'state',name,city,id,landmark);
 }
 await click('cityLayer');
 await label('city','Delhi').tap();await checkArt('city','Delhi','Delhi','c6','India Gate');
 await label('city','Dehradun').tap();await checkArt('city','Dehradun','Dehradun','c41','Forest Research Institute');
 await go('today');assert.equal(await val('place'),'Dehradun');
 await click('location');await $('search').fill('Hyderabad');await $('search').press('Enter');
 await go('predict');await click('demo');await $('answerDialog').waitFor();
 qa.touchMap=true;
 await audit('mobile result');await pdf('Hyderabad');await close();
 await $('city').selectOption('Delhi');await $('answerDialog').waitFor();
 await pdf('Delhi');await close();await click('manual');await audit('mobile input');
 await $('aqi').fill('80');await click('submit');await $('answerDialog').waitFor();await close();
 const request={city:'Delhi',date:'2025-12-31',aqi:120,prior:105,model:'season'};
 const api=await page.request.post(base+'/api/forecast',{data:request});assert.equal(api.status(),200);
 const actual=await api.json(),expected=predict(data,request);
 assert.equal(actual.estimate,expected.estimate);assert.equal(actual.poorAirRisk,expected.poorAirRisk);
 assert.equal((await page.request.post(base+'/api/forecast',{data:{...request,aqi:501}})).status(),422);
 await go('today');assert.equal(await $('cityArt').evaluate(e=>getComputedStyle(e).animationName),'none');
 await page.emulateMedia({reducedMotion:'no-preference'});await go('week');
 await $('week').evaluate(async e=>{await Promise.all(e.getAnimations().map(a=>a.finished));});
 await page.route('**/api/air*',route=>route.fulfill({status:503,json:{error:'Unavailable'}}));
 await go('today');await page.reload({waitUntil:'networkidle'});
 assert.match(await val('freshness'),/No recent/);assert.equal(await val('fine'),'—');
 await go('predict');await page.locator('#model option').first().waitFor({state:'attached'});await click('demo');await $('answerDialog').waitFor();assert.equal(await val('estimate'),'158');
 await close();
 await page.addInitScript(()=>{delete Array.prototype.toReversed;delete AbortSignal.timeout;});
 await page.route('**/replay.json',route=>route.abort());
 await page.reload({waitUntil:'networkidle'});
 await $('example').tap();await $('answerDialog').waitFor();
 assert.equal(await val('estimate'),'158');
 await click('reveal');await pdf('Visakhapatnam',{actual:254});await close();
 await $('retryDays').waitFor();
 assert.equal(await page.locator('#archive option').count(),7);
 await page.unroute('**/replay.json');
 await click('retryDays');
 await page.locator('#archive option[value="2026-11-21"]').waitFor({state:'attached'});
 assert.equal(await $('archive').inputValue(),'2026-10-24');
 await click('mobileAnswer');await $('answerDialog').waitFor();
 assert.match(await val('outcome'),/254/);await close();
 await page.route('**/replay.json',route=>route.fulfill({json:{Visakhapatnam:[['2026-10-24',1,2]]}}));
 await page.reload({waitUntil:'networkidle'});
 await $('example').tap();await $('answerDialog').waitFor();
 assert.equal(await val('estimate'),'158');await close();await $('retryDays').waitFor();
 await page.route('**/art/c7.webp',route=>route.abort());
 await $('city').selectOption('Mumbai');await $('answerDialog').waitFor();
 await $('retryPdf').waitFor();assert.ok(await $('pdf').isHidden());
 await page.unroute('**/art/c7.webp');await click('retryPdf');await pdf('Mumbai');
 await close();qa.archiveFallback=true;qa.imageRetry=true;
 await $('city').selectOption('Delhi');await $('answerDialog').waitFor();
 await $('answerDialog').getByRole('link',{name:'Compare models'}).click();await $('models').waitFor();
 await page.getByRole('button',{name:'Use Seasonal trees'}).click();await $('answerDialog').waitFor();
 assert.match(await val('target'),/Seasonal trees/);await close();

 console.log('VayuLens QA',JSON.stringify(qa),JSON.stringify(errors));
 assert.deepEqual(errors,[]);assert.deepEqual(qa.violations,[]);
 await writeFile(out+'/qa.json',JSON.stringify(qa));
}finally{await browser.close();server?.close();}
