// Reason codes and a tamper-evident record for each income pass.
//
// Idea adapted from AI-Credit-Intelligence-System by Hiral Sarkar (MIT License,
// https://github.com/hiralsarkar/AI-Credit-Intelligence-System): every decision carries stable reason codes,
// and is logged with its inputs, model version and engine version so it can be traced later
// (04_decision_engine/explainability.py and audit_logger.py). No code is copied; this is a JavaScript version
// written for ChuaJai's grade and checklist. See THIRD_PARTY_NOTICES.md.
//
// The record proves which statement lines, labels and model produced a grade, and shows if any of them change.
// It does not prove the PDF is genuine, and it is not a credit decision.
import {label,labels,modelInfo} from '../domain/classifier.mjs'
import {ENGINE_VERSION} from '../config/policy.mjs'
import {REASONS,explain} from '../engine/reasons.mjs'
export {REASONS,explain,ENGINE_VERSION}

// Same conditions as handoff() in src/domain/evidence.mjs, in the same order, as codes.
export function reasonCodes(s,skipped,verified){
 const codes=[]
 if(skipped)codes.push('CJ01')
 if(s.pending)codes.push('CJ02')
 if(!s.sales)codes.push('CJ03')
 if(!s.history)codes.push('CJ04')
 if(!verified)codes.push('CJ05')
 const grade={A:'CJ10',B:'CJ11',C:'CJ12',D:'CJ13','History needed':'CJ14'}[s.grade]
 if(grade&&!codes.includes(grade))codes.push(grade)
 return codes
}

const hex=buf=>[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('')
async function sha256(text){return hex(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))}
// Stable JSON: keys sorted, so the same content always hashes the same.
function canonical(v){
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']'
 if(v&&typeof v==='object')return '{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}'
 return JSON.stringify(v)
}

// Fingerprint of the evidence: masked description, date, time, amount and final label of every line.
export async function fingerprint(rows){
 return sha256(rows.map(r=>[r.date,r.time||'',r.masked??'',r.cents,label(r)].join('\t')).join('\n'))
}

// s = evidence(rows,skipped), review = handoff(s,skipped,verified).
// outcome (optional) = assess(...).decision from src/engine, so the record also carries the engine's routing.
// consent (optional) = {given:true, at:ISO time}: when and how the seller agreed to the analysis.
export async function decisionRecord(rows,s,review,{skipped=0,verified=false,source='upload',created=new Date().toISOString(),outcome=null,consent=undefined}={}){
 const codes=reasonCodes(s,skipped,verified)
 const overrides=rows.filter(r=>r.override!=null&&r.override!==r.suggested).length
 if(overrides)codes.push('CJ20')
 const mix={}
 for(const r of rows){const n=labels[label(r)];mix[n]=(mix[n]||0)+1}
 const body={
  engine:ENGINE_VERSION,model:modelInfo.version,created,source,
  consent:consent?{given:consent.given===true,at:consent.at,scope:consent.scope||'analysis on this device'}:undefined,
  evidence:{lines:rows.length,fingerprint:await fingerprint(rows),labels:mix,overrides,skipped,verified},
  result:{grade:s.grade,status:review.status,route:review.route,budget:review.budget,
   months:s.months.length,first:s.months[0]?.key??null,last:s.months.at(-1)?.key??null,
   sales:s.sales,kept:s.kept,ratio:s.ratio==null?null:+s.ratio.toFixed(4)},
  reasons:codes,
  engineOutcome:outcome?{decision:outcome.decision,score:outcome.score,band:outcome.band,scoreStatus:outcome.scoreStatus,reasons:outcome.reasons}:undefined
 }
 const hash=await sha256(canonical(body))
 return {id:'CJP-'+hash.slice(0,12).toUpperCase(),hash,...body}
}

// True when the record has not been edited since it was made.
export async function verifyRecord(record){
 const {id,hash,...body}=record
 const again=await sha256(canonical(body))
 return again===hash&&id==='CJP-'+hash.slice(0,12).toUpperCase()
}

