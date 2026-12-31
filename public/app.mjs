import {initAtlas,sync} from './atlas.mjs';
import { predict,previous,latest,band,bands,names } from './engine.mjs';
import { draw, months, short } from './chart.mjs';
const $=id=>document.getElementById(id);
const put=(id,text)=>{$(id).textContent=text;};
const percent=v=>(100*v).toFixed(1)+'%';
const format=d=>short(d)+' '+d.slice(0,4);
const keys=Object.keys(names);
const fmt=n=>n.toLocaleString('en-IN');
let data,report,archive,active,actual,local=false,shown=false,custom=false;
const stats={runs:0,rare:0,millis:0,checked:new Map()};
const demoNow=Date.UTC(2026,11,1);
function fail(message) {
  $('ready').hidden=true;$('boot').hidden=false;
  put('boot',message+' Check your connection and reload.');
}
function replayOptions(preferred){
  const days=archive[$('city').value];
  $('archive').replaceChildren(...days.toReversed().map(([d])=>new Option(format(d),d)));
  if(days.some(v=>v[0]===preferred)) $('archive').value=preferred;
}
function priorInput(){
  const raw=$('prior').value.trim();
  return !raw?undefined:/^\d{1,3}$/.test(raw)?Number(raw):NaN;
}
function setMode(isCustom){
  custom=isCustom;
  $('priorBox').hidden=!custom;
  $('prior').value='';
  $('back').hidden=!custom;$('archiveLabel').hidden=custom;$('dateLabel').hidden=!custom;
  $('aqi').readOnly=!custom;
  put('action',custom?'Get forecast':'Enter my AQI');
  $('date').max=latest();
  if(custom){
    $('date').value=latest();$('aqi').value='';
    draft();
    $('aqi').focus();
  }else replay();
}
function draft(){
  put('error','');$('prior').removeAttribute('aria-invalid');$('aqi').removeAttribute('aria-invalid');$('date').removeAttribute('aria-invalid');
  put('hint','Use the city total from a CPCB daily bulletin in India. The last result stays on screen until you submit.');
}
function replay(){
  const city=$('city').value,date=$('archive').value;
  const row=archive[city].find(v=>v[0]===date);
  $('aqi').value=row[1];
  put('hint','Historical replay · Readings come from published city bulletins. Choose a date to replay, or enter your own AQI.');
  put('error','');$('prior').removeAttribute('aria-invalid');$('aqi').removeAttribute('aria-invalid');$('date').removeAttribute('aria-invalid');
  run({city,date,aqi:row[1],prior:previous(data,archive,city,date),model:$('model').value},row[2]);
}
function run(args,truth){
  const start=performance.now();
  const r=predict(data,args,truth==null?Date.now():demoNow);
  stats.millis+=performance.now()-start;stats.runs++;stats.rare+=Number(r.limited);
  active=r; actual=truth; shown=false;
  put('modeText',truth==null?'Your reading':'Historical replay');
  put('target','Forecast for '+format(r.target));
  put('place',r.city);$('place').classList.toggle('long',r.city.length>14);
  put('estimate',r.estimate);put('band',r.category);$('band').dataset.band=band(r.estimate);
  put('interval',r.low+'–'+r.high);
  $('pin').setAttribute('cx',Math.max(5,Math.min(495,r.estimate)));
  put('notice',r.city+' forecast for '+format(r.target)+': '+r.estimate+' AQI, '+r.category+'. Estimated range '+r.low+' to '+r.high+'.');
  const box=$('estimate');box.classList.remove('appear');void box.offsetHeight;box.classList.add('appear');
  const messages=[];
  if(r.model!==r.usedModel)messages.push('No previous day supplied. This forecast uses Boosted trees with one reading.');
  if(r.limited) messages.push('Few similar readings in this city. Treat this estimate and range as uncertain.');
  if(r.target>report.audit.end) messages.push('This date is beyond the test period. Check the official bulletin before relying on this estimate.');
  $('warning').hidden=!messages.length;put('warning',messages.join(' '));
  const delta=r.estimate-r.aqi;
  put('why',(r.usedModel==='trend'?'The day before, AQI was '+r.prior+'. ':'')+'The 4 pm reading was '+r.aqi+'. '+(delta?'The estimate is '+Math.abs(delta)+' points '+(delta>0?'higher':'lower')+'.':'The estimate stays the same.')+' In '+r.city+', the typical '+new Date(r.date).toLocaleString('en-GB',{month:'long',timeZone:'UTC'})+' reading in training was '+r.seasonalMedian+'.');
  const step=r.aqi>480?-20:20;
  const alt=predict(data,{...args,aqi:r.aqi+step},truth==null?Date.now():demoNow);
  put('sensitivity',names[r.usedModel]+' · If the reading were '+alt.aqi+' instead, the same model would estimate '+alt.estimate+' AQI. Only the input changed.');
  const crossing=band(r.low)!==band(r.high);
  put('tip',(r.limited?'Few similar cases. Treat this result with caution. ':'')+(crossing?'The range spans '+bands[band(r.low)]+' to '+bands[band(r.high)]+'. ':'')+
    (r.high>200?'Poor or worse air is possible. Check local alerts before outdoor plans.':'Check the latest official reading before making outdoor plans.'));
  const score=report.city[r.city][r.usedModel];
  put('coverage','In '+r.city+', '+percent(score.coverage)+' of '+score.n+' test readings fell inside this model’s range.');
  $('reveal').hidden=truth==null;
  put('chartTitle',truth==null?'From reading to estimate':'AQI trend');
  chart();compare(); monitor();
}
function chart(){
  $('reveal').setAttribute('aria-pressed',String(shown));
  put('reveal',shown?'Hide actual':'Show actual');
  draw($('graph'),active,actual==null?null:archive[active.city],shown?actual:null);
  put('outcome',shown?'Actual AQI was '+actual+' ('+bands[band(actual)]+'). The estimate was off by '+Math.abs(actual-active.estimate)+' points.':
    actual==null?'Your reading on '+format(active.date)+' and the next day’s estimate.':
    'The dotted line shows the next-day estimate. Gaps mean a missing report.');
}
function monitor(){
  const n=stats.checked.size;
  put('monitor',stats.runs+' forecasts in this tab · '+stats.rare+' with limited support · mean calculation time '+(stats.millis/stats.runs).toFixed(2)+' ms. Chart redraws and model comparisons are excluded.');
  put('feedback',n? n+' unique revealed city, day and model combinations. Their average error is '+([...stats.checked.values()].reduce((s,v)=>s+v,0)/n).toFixed(1)+' points. This self-selected sample cannot measure live accuracy.':'Reveal actual readings in replay to track the errors of examples you inspect. No live outcomes are collected.');
}
function compare(){
  const city=active.city, scores=local?report.city[city]:report.overall;
  $('local').setAttribute('aria-pressed',String(local));$('all').setAttribute('aria-pressed',String(!local));
  put('scope',fmt(scores.boost.n)+' next-day tests · '+(local?city:'24 Indian cities')+' · 1 Jan – 22 Nov 2026. Lower average error is better.');
  const root=$('comparison');root.replaceChildren();
  const head=document.createElement('div');head.className='result head';head.setAttribute('aria-hidden','true');
  for(const v of ['Model','Estimate','Avg. error','In range','']){
    const s=document.createElement('span');s.textContent=v;head.append(s);
  }root.append(head);
  for(const key of keys){
    const selected=key===active.model;
    const row=document.createElement('div');row.className='result'+(selected?' chosen':'');
    const title=document.createElement('b');title.textContent=names[key];row.append(title);
    if(key===data.default||key==='same'){
      const note=document.createElement('small');note.textContent=key==='same'?'Baseline':active.prior===undefined?'Uses Boosted trees':'Recommended';title.append(note);
    }
    const fallback=key==='trend'&&active.prior===undefined;
    const score=scores[fallback?'boost':key];
    const {date,aqi,prior}=active;
    const pred=predict(data,{city,date,aqi,prior,model:key},actual==null?Date.now():demoNow);
    for(const [label,value] of [['Estimate',pred.estimate+' AQI'],['Avg. error',score.mae.toFixed(2)],['In range',percent(score.coverage)]]){
      const stat=document.createElement('span');stat.className='stat';
      const small=document.createElement('small');small.textContent=label;
      stat.append(small,value);stat.setAttribute('aria-label',label+' '+value);row.append(stat);
    }
    const button=document.createElement('button');button.className='link';button.disabled=selected;
    button.setAttribute('aria-label',(selected?'Selected ':'Use ')+names[key]);
    button.textContent=selected?'Selected':'Use model';
    button.onclick=()=>{
      if(custom && (actual!=null||city!==$('city').value||date!==$('date').value||prior!==priorInput()||String(aqi)!==$('aqi').value.trim())){
        $('model').value=key;
        put('hint','Model selected. Submit your reading to update the estimate.');
        $('aqi').focus();return;
      }
      $('model').value=key;
      run({city,date,aqi,prior,model:key},actual);
      $('place').tabIndex=-1;$('place').focus({preventScroll:true});$('top').scrollIntoView();
    };
    row.append(button);root.append(row);
  }
  const s=scores[active.usedModel],h=report.high[active.usedModel];
  const {trend,boost}=report.overall;
  put('tradeoff','Across all cities, adding yesterday’s AQI lowered average error from '+boost.mae.toFixed(2)+' to '+trend.mae.toFixed(2)+' points. Two-day trend missed '+trend.misses+' of '+trend.poor+' days above 200, compared with '+boost.misses+' for Boosted trees.');
  put('findings','“In range” is the share of actual readings inside each model’s estimated range. '+names[active.usedModel]+' matched the AQI band on '+percent(s.band)+' of these tests.'+(s.mae>scores.same.mae?' The simple no-change baseline had lower average error here.':''));
  put('failure','Across all cities, '+names[active.usedModel]+' missed '+h.misses+' of '+h.poor+' days when actual AQI was above 200. Average error on those days was '+h.mae.toFixed(1)+' points. Sudden pollution spikes can be underestimated.');
  months($('months'),report.monthly[active.usedModel]);
}
function save(){
  const {city,date,aqi,prior,model,usedModel,target,estimate,category,low,high,limited}=active;
  const values=[city,date,aqi,prior,model,usedModel,target,estimate,category,low,high,limited,actual==null?'manual':'replay',shown?actual:''];
  const blob=new Blob(['city,reading_date,india_aqi,prior,model,used_model,target_date,estimate,band,low,high,limited,mode,actual\r\n'+values.join(',')+'\r\n'],{type:'text/csv'});
  const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='HawaCast-'+city+'-'+target+'.csv';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1500);
}
async function boot(){
  [data,report,archive]=await Promise.all(['model','scores','replay'].map(async name=>{
    const res=await fetch('/'+name+'.json');if(!res.ok)throw Error('Missing '+name);return res.json();
  }));
  if(data.version!==2||data.default!==report.default||!data.cities.every(c=>archive[c]?.length===report.city[c].boost.n)) throw Error('Incompatible data');
  $('city').replaceChildren(...data.cities.map(c=>new Option(c,c)));$('city').value='Visakhapatnam';
  $('model').replaceChildren(...keys.map(k=>new Option(names[k],k)));$('model').value=data.default;
  replayOptions();$('boot').hidden=true;$('ready').hidden=false;
  setMode(false);
  initAtlas(name=>{
    $('city').value=name;sync(name);
    replayOptions($('archive').value);setMode(false);
    $('place').tabIndex=-1;$('place').focus({preventScroll:true});$('top').scrollIntoView();
  });
  $('city').onchange=()=>{
    sync($('city').value);replayOptions($('archive').value);
    if(custom)$('prior').value='';
    // Show a clearly labelled replay while waiting for a new manual reading.
    replay();
    if(custom){$('aqi').value='';draft();}
  };
  $('archive').onchange=replay;$('model').onchange=()=>{
    if(!custom)replay();
    else if(actual==null && active.city===$('city').value && active.date===$('date').value && active.prior===priorInput() && String(active.aqi)===$('aqi').value)
      run({city:active.city,date:active.date,aqi:active.aqi,prior:active.prior,model:$('model').value});
    else draft();
  };
  $('prior').oninput=draft;$('aqi').oninput=draft;$('date').oninput=draft;
  $('controls').onsubmit=e=>{
    e.preventDefault();
    if(!custom){setMode(true);return;}
    const raw=$('aqi').value.trim(),date=$('date').value;
    const aqi=/^\d{1,3}$/.test(raw)?Number(raw):NaN;
    try{
      run({city:$('city').value,date,aqi,prior:priorInput(),model:$('model').value});
      put('error','');put('hint','Based on your reading for '+active.city+' on '+format(date)+'. Changing the date, AQI or city requires a new forecast.');
      $('top').scrollIntoView();
    } catch(err){
      const id=err.message.includes('previous')?'prior':err.message.includes('date')?'date':'aqi';
      $(id).setAttribute('aria-invalid','true');$(id).focus();put('error',err.message);
    }
  };
  $('back').onclick=()=>setMode(false);
  $('rangeHelp').onclick=()=>$('info').showModal();
  $('reveal').onclick=()=>{
    shown=!shown;
    if(shown)stats.checked.set([active.city,active.date,active.model].join('|'),Math.abs(actual-active.estimate));
    chart();monitor();put('notice',$('outcome').textContent);
  };
  $('all').onclick=()=>{local=false;compare();};$('local').onclick=()=>{local=true;compare();};
  $('save').onclick=save;
  let width;
  new ResizeObserver(([e])=>{if(e.contentRect.width!==width){width=e.contentRect.width;chart();}}).observe($('graph'));
  function nav(){
    for (const a of document.querySelectorAll('nav a')){
      if(a.hash===(['#india','#models','#about'].includes(location.hash)?location.hash:'#top'))a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
  }
  nav();window.addEventListener('hashchange',nav);
  if(['#india','#models','#about','#controls'].includes(location.hash)) $(location.hash.slice(1)).scrollIntoView();
}
boot().catch(()=>fail('Forecast data could not be loaded.'));
