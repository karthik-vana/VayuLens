// A single A4 page. Text and rules are vectors. The only raster is the city's own illustration.
import {names,shift} from './engine.mjs';
import {cities} from './places.mjs';
const fmt=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const day=d=>fmt.format(new Date(d+'T00:00:00Z'));
const encode=s=>new TextEncoder().encode(s);
const literal=s=>'('+String(s).replace(/[’‘]/g,"'").replace(/[^ -~]/g,' ').replace(/[()\\]/g,'\\$&')+')';
const ink='0.065 0.181 0.25',teal='0.01 0.40 0.36',muted='0.25 0.36 0.41',rule='0.82 0.88 0.89';
const white='1 1 1',gold='0.98 0.62 0.32';
const box=(x,y,w,h,c)=>c+' rg '+x+' '+(842-y-h)+' '+w+' '+h+' re f\n';
const text=(x,y,size,s,bold=false,color=ink)=>
  'BT /'+(bold?'B':'R')+' '+size+' Tf '+color+' rg '+x+' '+(842-y)+' Td '+literal(s)+' Tj ET\n';
const label=(x,y,s)=>text(x,y,9.5,s,true,muted);

function pageContent({result:r,actual,historical,verified,version,end,city}){
 const risk=r.poorAirRisk,perc=risk==null?'Hidden':risk<.01?'<1%':risk>.99?'>99%':Math.round(risk*100)+'%';
 const heading=historical?'HISTORICAL EXAMPLE':'YOUR BULLETIN';
 const detail=historical?(verified?'Two archive copies agree on these three readings.':'Recorded city readings from the CPCB bulletin archive.'):'Input supplied by the user. Check it against the official city bulletin.';
 // Retain the selected method as well as the actual fallback in one-reading forecasts.
 const method=names[r.usedModel]+(r.model!==r.usedModel?' (one reading)':'');
 const result=actual==null?(historical?'Actual value hidden. Choose Show actual in the app to include it.':'The next-day observation is not included in a manual report.')
   :'Actual AQI  '+actual+'     /     Absolute error  '+Math.abs(actual-r.estimate)+' points'+
   (actual<r.low||actual>r.high?'     /     Outside the range':'     /     Inside the range');
 let s=box(0,0,595,842,white)+box(0,0,595,5,teal);
 s+='q 0.6 0 0 -0.6 35 814 cm '+gold+' rg 30 13 m 30 1 12 1 12 13 c 12 25 30 25 30 13 c f '+
   teal+' rg 1 16 m 11 18 20 24 26 31 c 32 20 43 12 55 9 c 42 20 38 37 24 49 c 20 36 10 27 1 16 c f '+
   ink+' rg 24 49 m 21 38 15 31 10 26 c 26 31 l 31 35 24 49 24 49 c f 0.17 0.76 0.67 rg 27 46 m 37 35 39 28 39 28 c 52 28 l 40 32 27 46 27 46 c f Q\n';
 s+=text(74,50,20,'VayuLens',true)+text(422,47,10,'AIR QUALITY REPORT',true,teal);
 s+=box(36,65,523,1,rule)+text(36,91,10,heading,true,teal)+text(36,125,27,city.name,true);
 s+=label(374,91,'NEXT DAY    /    4 PM IST')+text(374,122,20,day(r.target),true);
 s+='q 523 0 0 182 36 513 cm /Photo Do Q\n';
 s+=text(36,344,9.5,city.place+'   /   City illustration. The sky does not show measured conditions.',false,muted);
 s+=box(36,361,523,112,ink);
 s+=text(52,388,10,'PREDICTED AQI',true,white)+text(52,431,37,r.estimate,true,white)+text(52,456,13,r.category,true,white);
 s+=text(225,388,10,'ESTIMATED RANGE',true,white)+text(225,427,23,r.low+' - '+r.high,true,white)+text(225,455,10,'AQI points',false,white);
 s+=text(413,388,10,'POOR AIR RISK',true,white)+text(413,427,23,perc,true,white)+text(413,455,10,'AQI above 200',false,white);
 s+=label(36,502,'BULLETIN AT 4 PM IST')+label(221,502,'DAY BEFORE')+label(375,502,'MODEL USED');
 s+=text(36,523,14,r.aqi+' AQI',true)+text(221,523,14,r.prior==null?'Not supplied':r.prior+' AQI',true)+text(375,523,12,method,true);
 s+=text(36,541,10,day(r.date),false,muted)+text(221,541,10,day(shift(r.date,-1)),false,muted)+text(375,541,10,'Chosen model  /  '+names[r.model],false,muted);
 s+=box(36,559,523,67,'0.91 0.96 0.95')+text(50,583,11.5,result,true,teal)+text(50,606,10.5,detail,false,ink);
 s+=text(36,656,15,'Reading this result',true);
 s+=text(36,678,11,'Higher AQI means more pollution. The estimated range aims to cover about 8 in 10 days.');
 s+=text(36,697,11,r.limited?'Risk is hidden because there were too few similar readings. Treat this estimate with extra care.':
  'A separate model estimates the chance that the next day will have poor or worse air.');
 s+=text(36,716,11,Math.abs(r.aqi-r.prior)>=50?'AQI changed by at least 50 points in one day. The estimate is less reliable during sudden changes.':r.target>end?'This date is beyond the last evaluation on '+day(end)+'. Future results may differ.':
  'This is a historical estimate. The model was trained on earlier years.');
 s+=text(36,744,11,'Check official CPCB reports and local guidance before making plans.',true,teal);
 s+=box(36,761,523,1,rule)+text(36,781,9.5,'India AQI   /   Central Pollution Control Board (CPCB) daily city bulletins   /   Model release '+version,false,muted);
 s+=text(36,800,10,'vayulens-kv.vercel.app',true,teal)+text(386,800,9.5,'VayuLens    /    Karthik Vana    /    1 of 1',false,muted);
 return encode(s);
}

// Write byte offsets rather than string positions so binary JPEG data cannot corrupt the xref.
export function makePDF(record,photo){
 const {bytes,width,height}=photo;
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<=0||height<=0||
    bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)throw Error('Missing JPEG');
 const city=cities.find(p=>p.name===record.result.city);
 if(!city||photo.city!==city.name)throw Error('Check the report city');
 const data=pageContent({...record,city});
 let size=0;
 const parts=[],offsets=[0];
 const push=value=>{const b=typeof value==='string'?encode(value):value;parts.push(b);size+=b.length;};
 function obj(n,body,stream){
   offsets[n]=size;push(n+' 0 obj\n<< '+body);
   if(stream){push(' /Length '+stream.length+' >>\nstream\n');push(stream);push('\nendstream');}
   else push(' >>');
   push('\nendobj\n');
 }
 push('%PDF-1.4\n%');push(new Uint8Array([226,227,207,211,10]));
 obj(1,'/Type /Catalog /Pages 2 0 R /Lang (en-IN)');
 obj(2,'/Type /Pages /Kids [3 0 R] /Count 1');
 obj(3,'/Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 4 0 R /B 5 0 R >> /XObject << /Photo 6 0 R >> >> /Contents 7 0 R');
 obj(4,'/Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding');
 obj(5,'/Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding');
 obj(6,'/Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',bytes);
 obj(7,'',data);
 obj(8,'/Title '+literal('VayuLens - '+city.name+' - '+record.result.target)+' /Author (VayuLens)');
 const start=size;
 push('xref\n0 9\n0000000000 65535 f \n');
 for(const offset of offsets.slice(1))push(String(offset).padStart(10,'0')+' 00000 n \n');
 push('trailer\n<< /Size 9 /Root 1 0 R /Info 8 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'});
}

async function illustration(city,retry){
 const image=new Image();
 image.src='/art/c'+city.id+'.webp'+(retry?'?retry=1':'');
 await image.decode();
 const canvas=document.createElement('canvas');
 const w=canvas.width=Math.min(1308,image.naturalWidth),h=canvas.height=Math.round(w*182/523);
 const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
 const sw=w/scale,sh=h/scale;
 canvas.getContext('2d',{alpha:false}).drawImage(image,(image.naturalWidth-sw)/2,(image.naturalHeight-sh)*.40,sw,sh,0,0,w,h);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.91));
 if(!blob)throw Error('Image conversion failed');
 return {city:city.name,width:w,height:h,bytes:new Uint8Array(await blob.arrayBuffer())};
}
let last;
export async function report(record,retry=false){
 const city=cities.find(c=>c.name===record.result.city);
 if(!city)throw Error('Unsupported city');
 if(last?.city!==city||retry)last={city,photo:illustration(city,retry)};
 return makePDF(record,await last.photo);
}
