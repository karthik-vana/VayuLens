// These seven days per city ship with the prediction screen. No archive fetch is required to try one.
import {examples,archiveHash} from './examples.mjs';
import {timedFetch} from './ui.mjs';
export {examples};

export function checked(city,date){
 return examples[city]?.some(row=>row[0]===date)??false;
}

export async function fullArchive(){
 const response=await timedFetch('/replay.json',10000);
 if(!response.ok)throw Error('Archive unavailable');
 const bytes=await response.arrayBuffer();
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 const hex=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 if(hex!==archiveHash)throw Error('Archive differs from the checked release');
 return JSON.parse(new TextDecoder().decode(bytes));
}
