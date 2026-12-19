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
import {label,labels,modelInfo} from './engine.mjs'

export const ENGINE_VERSION='pass-1'

// Stable codes. Add new codes at the end; never reuse or renumber one, so old records stay readable.
export const REASONS={
 CJ01:{en:'Check unmatched numeric lines against the original PDF.',th:'ตรวจสอบบรรทัดตัวเลขที่อ่านไม่ได้กับ PDF ต้นฉบับ',blocks:true},
 CJ02:{en:'Review unclassified entries.',th:'ตรวจสอบรายการที่ยังไม่ได้จัดประเภท',blocks:true},
 CJ03:{en:'Confirm which deposits are customer payments.',th:'ยืนยันว่ารายการเงินเข้าใดเป็นเงินจากลูกค้า',blocks:true},
 CJ04:{en:'Add statements covering at least three consecutive months.',th:'เพิ่มรายการเดินบัญชีให้ครบอย่างน้อยสามเดือนติดกัน',blocks:true},
 CJ05:{en:'Confirm the dates, payment labels and missing obligations.',th:'ยืนยันวันที่ ประเภทรายการ และภาระหนี้ที่ยังไม่แสดง',blocks:true},
 CJ10:{en:'Kept share of sales is at least 40% with three consecutive months.',th:'เงินคงเหลือไม่น้อยกว่า 40% ของยอดขาย และมีข้อมูลสามเดือนติดกัน',blocks:false},
 CJ11:{en:'Kept share of sales is 25% to under 40%.',th:'เงินคงเหลือ 25% ถึงต่ำกว่า 40% ของยอดขาย',blocks:false},
 CJ12:{en:'Kept share of sales is 10% to under 25%.',th:'เงินคงเหลือ 10% ถึงต่ำกว่า 25% ของยอดขาย',blocks:false},
 CJ13:{en:'Kept share of sales is under 10%. A person reviews the case.',th:'เงินคงเหลือต่ำกว่า 10% ของยอดขาย ต้องให้เจ้าหน้าที่ตรวจสอบ',blocks:false},
 CJ14:{en:'Kept share is 40% or more but three consecutive months are not shown.',th:'เงินคงเหลือ 40% ขึ้นไป แต่ยังไม่ครบสามเดือนติดกัน',blocks:true},
 CJ20:{en:'Some labels were changed by hand.',th:'มีการแก้ไขประเภทรายการด้วยตนเอง',blocks:false}
}

// Same conditions as handoff() in engine.mjs, in the same order, as codes.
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
export async function decisionRecord(rows,s,review,{skipped=0,verified=false,source='upload',created=new Date().toISOString()}={}){
 const codes=reasonCodes(s,skipped,verified)
 const overrides=rows.filter(r=>r.override!=null&&r.override!==r.suggested).length
 if(overrides)codes.push('CJ20')
 const mix={}
 for(const r of rows){const n=labels[label(r)];mix[n]=(mix[n]||0)+1}
 const body={
  engine:ENGINE_VERSION,model:modelInfo.version,created,source,
  evidence:{lines:rows.length,fingerprint:await fingerprint(rows),labels:mix,overrides,skipped,verified},
  result:{grade:s.grade,status:review.status,route:review.route,budget:review.budget,
   months:s.months.length,first:s.months[0]?.key??null,last:s.months.at(-1)?.key??null,
   sales:s.sales,kept:s.kept,ratio:s.ratio==null?null:+s.ratio.toFixed(4)},
  reasons:codes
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

export function explain(codes,lang='en'){return codes.map(c=>({code:c,text:REASONS[c]?.[lang]??c}))}
