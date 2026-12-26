// The app's own answer for each line of new-wording.json, one line at a time among ordinary 100-baht QR sales.
// Prints [{label, unsure}] for llm.py part D.
import {readFileSync} from 'node:fs'
import {classify,label,CATEGORIES} from '../../src/domain/classifier.mjs'
const {rows}=JSON.parse(readFileSync(new URL('new-wording.json',import.meta.url),'utf8'))
const usual=()=>Array.from({length:9},(_,i)=>({date:'2026-11-0'+(i+1),time:'08:0'+i,cents:10000,masked:'QR PAYMENT',account:'A',channel:'UNKNOWN'}))
console.log(JSON.stringify(rows.map(r=>{
 const row={date:'2026-11-20',time:r.time,cents:r.cents,masked:r.text,account:'A',channel:'UNKNOWN'}
 classify([...usual(),row]);return {label:CATEGORIES[label(row)].train,unsure:!!row.unsure}
})))
