import {predict,previous,latest,band,bands,names} from './engine.mjs';
import {months,draw} from './chart.mjs';
import {cities} from './places.mjs';
import {$,put,art,pressed,node,info,data} from './ui.mjs';
const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
const date=d=>fmt.format(new Date(d+'T00:00:00Z'));
const pc=x=>(100*x).toFixed(1)+'%';
const risk=x=>x==null?'—':x<.01?'<1%':x>.99?'>99%':Math.round(x*100)+'%';
const demos=Date.UTC(2026,11,1);
const notes={
 trend:'Uses two readings. With one, it uses Boosted trees.',
 season:'Compares recent changes with this city’s usual month.',
 boost:'Uses one reading and patterns learned from past days.',
 net:'A neural network learns combinations of clues.',
 ridge:'Adds weighted clues such as the city and season.',
 same:'Repeats the last reading for comparison.'
};
function integer(value){return /^\d{1,3}$/.test(value)?Number(value):NaN;}
export async function initForecast(start,choose){
 const [model,scores]=await Promise.all(['model','scores'].map(data));
 if(model.version!==3||!scores.risk)throw Error('Model release mismatch');
 let archive,point=start,local=false,demo=false,active,args,actual,revealed=false,modeId=0;
 const stats={n:0,limited:0,time:0,seen:new Map()};
 const clock=()=>demo?demos:Date.now();
 const supported=()=>cities.includes(point);
 const currentScores=()=>local&&supported()?scores.city[point.name]:scores.overall;
 function hint(){
  const k=$('model').value;
  put('modelHint',notes[k]);
 }
 function clear(){
  $('mobileAnswer').hidden=true;active=args=actual=undefined;revealed=false;
  $('result').hidden=true;$('empty').hidden=false;
  put('error','');put('outcome','');
  for(const id of ['aqi','date','prior'])$(id).removeAttribute('aria-invalid');
  put('modeText',demo?'Recorded example':'Your bulletin');
  hint();
 }
 function select(p){
  point=p;
  $('city').value=supported()?p.name:'';
  $('unsupported').hidden=supported();
  put('unsupported',p.name+' has no tested AQI model. Choose a supported city or try a recorded example.');
  $('submit').disabled=!supported();
  if(!supported())local=false;
  art('predictionArt',p);put('answerCity',p.name);
  $('aqi').value='';$('prior').value='';clear();
  if(demo&&supported()&&archive)replayDays();
  if(!$('models').hidden)compare();
 }
 function monitor(){
  put('monitor',stats.n+' calculations in this tab · '+stats.limited+' with few similar readings.'+(stats.n?' Mean model time '+(stats.time/stats.n).toFixed(3)+' ms.':''));
  put('feedback',stats.seen.size?'Average error on '+stats.seen.size+' examples you revealed is '+([...stats.seen.values()].reduce((a,b)=>a+b,0)/stats.seen.size).toFixed(1)+' points. These examples are self-selected.':'Show actual readings in Past examples to check errors in this tab.');
 }
 function outcome(){
  put('reveal',revealed?'Hide actual':'Show actual');pressed('reveal',revealed);
  put('outcome',revealed?'Actual AQI was '+actual+' ('+bands[band(actual)]+'). The estimate was off by '+Math.abs(actual-active.estimate)+' points.':'');
  if(active&&$('trendChart').clientWidth)draw($('trendChart'),active,demo?archive[point.name]:null,revealed?actual:null);
 }
 function submit(){
  clear();
  if(!supported())return;
  const city=point.name;
  const d=demo?$('archive').value:$('date').value;
  const aqi=integer($('aqi').value.trim()),raw=$('prior').value.trim();
  const prior=raw?integer(raw):undefined;
  const input={city,date:d,aqi,prior,model:$('model').value};
  let r;
  try{
   const before=performance.now();
   r=predict(model,input,clock());
   stats.time+=performance.now()-before;stats.n++;stats.limited+=Number(r.limited);
  }catch(e){
   const field=e.message.includes('date')?'date':e.message.includes('previous')?'prior':'aqi';
   $(field).setAttribute('aria-invalid','true');$(field).focus();put('error',e.message);return;
  }
  active=r;args=input;actual=demo?archive[city].find(t=>t[0]===d)[2]:undefined;
  $('result').hidden=false;$('empty').hidden=true;$('reveal').hidden=!demo;
  put('modeText',demo?'Historical example':r.target<=latest()?'Past date · Your reading':'Your forecast');
  put('target',date(r.target)+' · 4 pm IST · '+names[r.usedModel]);
  put('estimate',r.estimate);put('band',r.category);$('band').dataset.band=band(r.estimate);
  $('pin').style.left=(r.estimate/5)+'%';put('interval',r.low+'–'+r.high);
  put('chance',risk(r.poorAirRisk));
  const diff=r.estimate-r.aqi;
  put('why','From '+aqi+' on '+date(d)+', the estimate '+(diff?'moves '+Math.abs(diff)+' points '+(diff>0?'up':'down'):'stays the same')+'. '+(r.high>200?'Poor air is possible. Check local alerts.':'Check the official report before outdoor plans.'));
  const warnings=[];
  if(r.limited)warnings.push('Few similar readings. Risk is hidden and the estimate is uncertain.');
  if(r.usedModel!==r.model)warnings.push('One reading supplied. Boosted trees is used instead.');
  if(r.target>scores.audit.end)warnings.push('Beyond the test period ending 22 Nov 2026.');
  $('warning').hidden=!warnings.length;put('warning',warnings.join(' '));
  const alt=predict(model,{...input,aqi:aqi>480?aqi-20:aqi+20},clock());
  put('sensitivity','The typical monthly reading here during training was '+r.seasonalMedian+'. If the current reading were '+alt.aqi+' with everything else unchanged, this model would estimate '+alt.estimate+'. The risk estimate uses a separate model and stays the same when you switch AQI models.');
  put('chartTitle',demo?'Recorded AQI and next-day estimate. Gaps mean a missing report.':'Your reading and the next day’s estimate.');
  put('status',city+' · '+date(r.target)+' · '+r.estimate+' AQI · '+r.category+' · '+risk(r.poorAirRisk)+' risk of AQI above 200.');
  $('mobileAnswer').hidden=false;monitor();outcome();
 }
 function replay(){
  if(!archive||!supported())return;
  const date=$('archive').value,city=point.name;
  const row=archive[city].find(r=>r[0]===date);
  if(!row)return;
  $('aqi').value=row[1];$('prior').value=previous(model,archive,city,date)??'';submit();
 }
 function replayDays(){
  const days=archive[point.name],preferred=$('archive').value;
  $('archive').replaceChildren(...days.toReversed().map(([d])=>new Option(date(d),d)));
  if(days.some(r=>r[0]===preferred))$('archive').value=preferred;
  replay();
 }
 async function mode(isDemo){
  const id=++modeId;demo=isDemo;clear();
  pressed('manual',!demo);pressed('demo',demo);
  $('dateLabel').hidden=demo;$('archiveLabel').hidden=!demo;
  $('submit').hidden=demo;$('guide').hidden=demo;
  $('aqi').readOnly=$('prior').readOnly=demo;
  $('aqi').value=$('prior').value='';
  $('date').value=$('date').max=latest();
  if(!demo)return;
  try{archive??=await data('replay');}
  catch{if(modeId===id){await mode(false);put('error','Examples unavailable. Try again later.');}return;}
  if(modeId!==id)return;
  if(!supported()){select(cities[0]);choose(point);}else replayDays();
  pop();
 }
 function compare(){
  const scoresHere=currentScores(),root=$('comparison');
  $('local').disabled=!supported();pressed('local',local);pressed('all',!local);
  put('scope',(local?point.name:'24 cities')+' · '+scoresHere.trend.n.toLocaleString('en-IN')+' tests');
  put('compareHint',args?'Estimates use '+args.city+' on '+date(args.date)+'. Lower average error is better.':'Lower average error is better. Choose a model to try it with a reading.');
  root.replaceChildren();
  const head=node('div',undefined,'modelRow columnHead');
  for(const name of ['Model','Your AQI','Avg. error','Band match','In range',''])head.append(node('span',name));
  root.append(head);
  const key=$('model').value;
  for(const [k,name] of Object.entries(names)){
   const row=node('div',undefined,'modelRow'+(k===key?' selected':''));
   const title=node('b',name);title.append(node('small',k==='trend'?'Recommended with two readings':k==='boost'?'For one reading':k==='same'?'Simple baseline':notes[k]));
   const score=scoresHere[k];
   const prediction=args?predict(model,{...args,model:k},clock()):null;
   row.append(title);
   for(const [label,val] of [['Estimate',prediction?prediction.estimate+' AQI':'—'],['Error',score.mae.toFixed(2)],['Band',pc(score.band)],['Range',pc(score.coverage)]]){
    const cell=node('span',val);cell.prepend(node('small',label));row.append(cell);
   }
   const button=node('button',k===key?'Selected':'Use model','outline');button.setAttribute('aria-label','Use '+name);pressedButton(button,k===key);
   button.onclick=()=>{$('model').value=k;hint();if(active)submit();location.hash='predict';};
   row.append(button);root.append(row);
  }
  const s=scoresHere[key],h=scores.high[key];
  put('findings',names[key]+' had an average error of '+s.mae.toFixed(2)+' AQI points here.'+(s.mae>scoresHere.same.mae?' Repeating the reading had lower error here.':'')+(args&&args.prior===undefined?' Two-day trend uses Boosted trees for this input. Scores describe all test days.':''));
  put('failure','Across all cities, '+names[key]+' missed '+h.misses+' of '+h.poor+' days above 200 and gave '+scores.overall[key].falseAlerts+' false alarms. Average error on high days was '+h.mae.toFixed(1)+' points. Pick a month to see its results.');
  months($('months'),scores.monthly[key]);
 }
 function pressedButton(button,on){button.setAttribute('aria-pressed',String(on));}
 $('city').replaceChildren(new Option('Choose a city',''),...model.cities.map(name=>new Option(name,name)));
 $('city').firstChild.disabled=true;
 $('model').replaceChildren(...Object.entries(names).map(([k,n])=>new Option(n,k)));$('model').value=model.default;
 $('city').onchange=()=>{select(cities.find(p=>p.name===$('city').value));choose(point);};
 $('manual').onclick=()=>mode(false);$('demo').onclick=$('example').onclick=$('sample').onclick=()=>mode(true);
 $('archive').onchange=()=>{replay();pop();};
 $('model').onchange=()=>{hint();if(active){submit();pop();}};
 for(const id of ['date','aqi','prior'])$(id).oninput=clear;
 const panel=document.querySelector('.answer'),dialog=$('answerDialog');
 const pop=()=>{
   if(active&&matchMedia('(max-width:760px)').matches&&!dialog.open&&!$('predict').hidden){
     dialog.append(panel);dialog.showModal();
   }
 };
 dialog.onclose=()=>document.querySelector('.prediction').append(panel);
 $('controls').onsubmit=e=>{e.preventDefault();if(!demo){submit();pop();}};
 $('mobileAnswer').onclick=pop;
 $('reveal').onclick=()=>{
  revealed=!revealed;
  if(revealed)stats.seen.set([point.name,active.date,active.model].join('|'),Math.abs(actual-active.estimate));
  monitor();outcome();
 };
 $('save').onclick=()=>{
  const r=active;
  const row=[r.city,r.date,r.aqi,r.prior,r.usedModel,r.target,r.estimate,r.category,r.low,r.high,r.poorAirRisk,r.limited,demo?'example':'manual',revealed?actual:''];
  const a=node('a');a.download='VayuLens-'+r.city+'-'+r.target+'.csv';
  a.href=URL.createObjectURL(new Blob(['city,bulletin,aqi,prior,model,day,estimate,band,low,high,risk_above_200,limited,mode,actual\r\n'+row.join(',')+'\r\n'],{type:'text/csv'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
 };
 $('rangeHelp').onclick=()=>info('Estimated range','We used the errors in 2025 to set ranges for each city and model. The aim was to cover about 8 in 10 readings.',pc(scores.city[point.name][active.usedModel].coverage)+' of this city’s later test readings were inside this model’s range. A sudden jump can still fall outside it.');
 $('metrics').onclick=()=>info('Reading the scores','Average error is the distance from actual AQI in points, whether high or low. Smaller is better.','Band match counts estimates in the right category. In range counts actual readings inside the estimated range. Higher is better for these two measures, but very wide ranges are less useful.','All models used the same test dates. These scores describe past examples and cannot promise future accuracy.');
 $('all').onclick=()=>{local=false;compare();};$('local').onclick=()=>{local=true;compare();};
 const riskScore=scores.risk;
 put('riskReport','A separate model estimates the chance of AQI above 200. At a 20% threshold it missed '+riskScore['0.2'].misses+' of '+riskScore.events+' high days and raised '+riskScore['0.2'].falseAlerts+' false alarms. The rows below compare predicted and observed rates across all cities before rare cases were hidden.');
 for(const b of riskScore.bins){
  $('bins').append(node('p',b.n+' days · '+pc(b.predicted)+' predicted · '+pc(b.observed)+' observed'));
 }
 new ResizeObserver(()=>{if(active&&$('trendChart').clientWidth)outcome();}).observe($('trendChart'));
 select(start);mode(false);monitor();
 return {select,visit:screen=>{if(screen==='models')compare();else $('date').max=latest();}};
}
