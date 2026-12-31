// Shared numeric inference for the browser, the optional API and the tests.
export const names = {trend:'Two-day trend',season:'Seasonal trees',boost:'Boosted trees',net:'Neural network',ridge:'Ridge regression',same:'No change'};
export const bands = ['Good','Satisfactory','Moderate','Poor','Very poor','Severe'];
export const band = n => [50,100,200,300,400].filter(c => n>c).length;
export function shift(day, delta=1) {
  return new Date(Date.parse(day+'T00:00:00Z')+delta*86400000).toISOString().slice(0,10);
}
export function latest(now=Date.now()) {
  // At 16:00 Asia/Kolkata the current bulletin day rolls over.
  return new Date(now-10.5*3600000).toISOString().slice(0,10);
}
export function validate(data, args, now=Date.now()) {
  if (!args || typeof args!=='object' || Array.isArray(args) ||
      Object.keys(args).some(k=>!['city','date','aqi','model','prior'].includes(k))) throw Error('Expected city, date, aqi, optional prior and model only.');
  const {city,date,aqi,model=data.default}=args;
  if (!data.cities.includes(city)) throw Error('Choose one of the supported cities.');
  if (typeof model!=='string'||!Object.hasOwn(names,model)) throw Error('Choose a listed model.');
  if (typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||
      shift(date,0)!==date || date<'2025-12-31' || date>latest(now))
    throw Error('Use a real bulletin date from 31 Dec 2025 through the latest 4 pm in India.');
  if (args.prior!==undefined && (!Number.isInteger(args.prior)||args.prior<0||args.prior>500))
    throw Error('For the previous day, enter a whole AQI from 0 to 500 or leave it blank.');
  if (!Number.isInteger(aqi) || aqi<0 || aqi>500) throw Error('Enter a whole AQI number from 0 to 500.');
}
export function previous(data,archive,city,date){
  if(date==='2025-12-31')return data.warmup[city];
  const yesterday=shift(date,-1);
  return archive[city].find(row=>row[0]===yesterday)?.[1];
}
function features(data,i,date,aqi) {
  const target=new Date(shift(date)+'T00:00:00Z');
  const t=2*Math.PI*((+target-Date.UTC(target.getUTCFullYear(),0,1))/86400000)/365.25;
  const week=2*Math.PI*((target.getUTCDay()+6)%7)/7;
  const normal=data.climate[i][Number(date.slice(5,7))-1];
  const one=data.cities.map((_,j)=>Number(i===j));
  const dev=(aqi-normal)/100;
  return [(aqi-100)/100,(normal-100)/100,dev,Math.log1p(aqi)/5,
    Math.sin(t),Math.cos(t),Math.sin(2*t),Math.cos(2*t),Math.sin(week),Math.cos(week),
    ...one,...one.map(f=>f*dev)].map(n=>Math.round(n*1e9)/1e9);
}
function residual(models,key,x) {
  if (key==='same') return 0;
  const m=models[key];
  if (key==='ridge') return m.w.reduce((s,w,j)=>s+w*x[j],m.b);
  if (key==='net') {
    for (const [i,layer] of m.entries()) {
      const next=[...layer.b];
      for(let a=0;a<x.length;a++) for(let b=0;b<next.length;b++) next[b]+=x[a]*layer.w[a][b];
      x=i===m.length-1?next:next.map(n=>Math.max(0,n));
    }
    return x[0];
  }
  let sum=m.b;
  for(const tree of m.trees) {
    let node=tree[0];
    while(node.length>1) node=tree[x[node[0]]<=node[1]?node[2]:node[3]];
    sum+=node[0];
  }
  return sum;
}
export function predict(data,args,now=Date.now()) {
  validate(data,args,now);
  const {city,date,aqi,model=data.default}=args;
  const i=data.cities.indexOf(city);
  const x=features(data,i,date,aqi);
  const prior=args.prior;
  const usedModel=model==='trend'&&prior===undefined?'boost':model;
  const hist=prior??aqi;
  const m=Number(date.slice(5,7))-1,month=data.climate[i],normal=month[m];
  const next=shift(date);
  const extended=x.concat([(hist-100)/100,(aqi-hist)/100,(aqi-hist)/(aqi+hist+10),
    Math.abs(aqi-hist)/100,(aqi+10)/(normal+10),(month[(m+1)%12]-month[(m+11)%12])/100,
    month.reduce((s,n)=>s+n,0)/1200,Number(prior!==undefined),Number(next.slice(5,7)),Number(next.slice(-2))]
    .map(n=>Math.round(n*1e9)/1e9));
  const logit=residual({risk:data.risk.model},'risk',extended);
  const risk=1/(1+Math.exp(-data.risk.scale*logit-data.risk.offset));
  const estimate=Math.max(0,Math.min(500,Math.round(aqi+50*residual(data.models,usedModel,['trend','season'].includes(usedModel)?extended:x))));
  const radius=Math.ceil(data.radii[usedModel][i]*Math.sqrt(aqi+10));
  const [min,max,,counts]=data.support[city];
  const bin=Math.floor(aqi/10);
  const count=counts.slice(Math.max(0,bin-1),bin+2).reduce((s,v)=>s+v,0);
  const limited=aqi<min||aqi>max||count<20||hist<min||hist>max;
  if (!Number.isFinite(estimate+radius+risk)) throw Error('Model is unavailable.');
  return {city,date,aqi,prior,model,usedModel,target:next,poorAirRisk:limited?null:risk,estimate,category:bands[band(estimate)],
    low:Math.max(0,estimate-radius),high:Math.min(500,estimate+radius),limited,
    seasonalMedian:data.climate[i][Number(date.slice(5,7))-1],nearby:count};
}
