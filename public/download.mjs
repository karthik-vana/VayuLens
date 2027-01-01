import {$,put} from './ui.mjs';
const filename=r=>'VayuLens-'+r.city+'-'+r.target;

export function saveCSV(r,historical,actual){
 const row=[r.city,r.date,r.aqi,r.prior,r.usedModel,r.target,r.estimate,r.category,r.low,r.high,r.poorAirRisk,r.limited,historical?'example':'manual',actual];
 const csv='city,bulletin,aqi,prior,model,day,estimate,band,low,high,risk_above_200,limited,mode,actual\r\n'+row.join(',')+'\r\n';
 const a=document.createElement('a');
 a.download=filename(r)+'.csv';
 a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

// Prepare a real download link before the tap. Keep only the latest forecast and city image.
export function downloads(){
 const link=$('pdf'),retry=$('retryPdf');
 let token=0,url;
 function clear(){
  token++;
  if(url){
   const old=url;
   if(link.dataset.clicked)setTimeout(()=>URL.revokeObjectURL(old),30000);
   else URL.revokeObjectURL(old);
   url=undefined;
  }
  delete link.dataset.clicked;
  link.removeAttribute('href');link.removeAttribute('download');
  link.setAttribute('aria-disabled','true');link.hidden=false;
  retry.hidden=true;retry.onclick=null;
  put('pdf','Preparing PDF…');put('exportNote','');
 }
 link.onclick=()=>{link.dataset.clicked='yes';};
 async function prepare(record,again=false){
  clear();
  const id=token;
  let timer;
  try{
   const build=async()=>{
    const {report}=await import('./report.mjs');
    if(token===id)return report(record,again);
   };
   const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Image timeout')),12000);});
   const pdf=await Promise.race([build(),timeout]);
   if(id!==token)return;
   url=URL.createObjectURL(pdf);
   link.href=url;link.download=filename(record.result)+'.pdf';
   link.removeAttribute('aria-disabled');put('pdf','Save PDF');
  }catch{
   if(id!==token)return;
   link.hidden=true;retry.hidden=false;retry.onclick=()=>prepare(record,true);
   put('exportNote','Could not prepare the illustrated PDF. Retry or save the numbers as CSV.');
  }finally{clearTimeout(timer);}
 }
 return {clear,prepare};
}
