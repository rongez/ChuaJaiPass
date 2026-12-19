// Monthly income evidence, the indicative grade, the seller checklist and the training export.
// Runs in the browser and in Node. No I/O.
import {label,labels,CATEGORIES} from './classifier.mjs'

export function evidence(rows,skipped=0){
 const groups=new Map()
 let pending=0
 for(const r of rows){
  const l=label(r)
  if(l===9)continue
  const key=r.date.slice(0,7)
  if(!groups.has(key))groups.set(key,{key,confirmed:0,likely:0,out:0,cost:0,personal:0,debt:0,refund:0,income:0,tax:0,cash:0})
  const m=groups.get(key)
  if(l===8)pending++
  if(l===0)m.confirmed+=r.cents
  if(l===1)m.likely+=r.cents
  const kind=CATEGORIES[l]?.kind
  if(r.cents>0&&kind==='income')m.income+=r.cents // salary, rent received, loans, support: not sales
  if(r.cents<0&&l!==2){
   m.out-=r.cents
   // Business costs = buying stock plus running costs (rent, wages, utilities, fees, transport, packaging, equipment).
   const bucket={refund:'refund',stock:'cost',cost:'cost',personal:'personal',debt:'debt',tax:'tax',cash:'cash'}[kind]
   if(bucket)m[bucket]-=r.cents
  }
 }
 const months=[...groups.values()].sort((a,b)=>a.key.localeCompare(b.key))
 for(const m of months){
  m.sales=m.confirmed+m.likely;m.kept=m.sales-m.out
  m.surplus=m.sales-m.refund-m.cost
 }
 const sum=k=>months.reduce((s,m)=>s+m[k],0)
 const serial=months.map(m=>Number(m.key.slice(0,4))*12+Number(m.key.slice(5)))
 const history=months.length>=3&&serial.at(-1)-serial[0]+1===months.length
 const sales=sum('sales'),kept=sum('kept'),ratio=sales?kept/sales:null
 const grade=skipped||pending||!sales?'Pending':ratio>=.4?(history?'A':'History needed'):ratio>=.25?'B':ratio>=.1?'C':'D'
 return {months,history,grade,pending,ratio,sales,kept,confirmed:sum('confirmed'),likely:sum('likely'),out:sum('out')}
}

export function handoff(s,skipped,verified){
 const routes={A:'Higher-limit review',B:'Standard loan review',C:'Small first-loan review',D:'Manual review'}
 const grade=routes[s.grade]?s.grade:null
 const reasons=[]
 if(skipped)reasons.push('Check '+skipped+' unmatched numeric lines against the original PDF.')
 if(s.pending)reasons.push('Review '+s.pending+' unclassified entries.')
 if(!s.sales)reasons.push('Confirm which deposits are customer payments.')
 if(!s.history)reasons.push('Add statements covering at least three consecutive months.')
 if(!verified)reasons.push('Confirm the dates, payment labels and missing obligations below.')
 const ready=grade&&reasons.length===0
 const budget=ready&&grade!=='D'?Math.floor(Math.max(0,s.kept)/(2*s.months.length)):null
 return {status:!ready?'Check your statements':grade==='D'?'Manual review needed':'Ready for lender review',
  route:ready?routes[grade]:'Waiting for review',budget,reasons}
}

// Labelled lines for retraining (ml/own/train.py reads real/work/labels/*.csv).
// A line gets a label when you corrected it, or when you ticked the review box (all lines checked). Review/Duplicate stay blank.
export const trainingClass=CATEGORIES.map(c=>c.train||'')
// One line in the shape the seller server saves (src/server/training.mjs). Returns null when the label can't train.
export function labelLine(r,source='corrected'){
 const l=label(r),cls=trainingClass[l]
 if(!cls)return null
 return {date:r.date,time:r.time||'',description:String(r.masked||''),amount:r.cents/100,sender_count:r.sender?r.frequency||0:0,
  app_label:labels[l],model_version:r.modelVersion,model_pred:r.pred,model_conf:r.conf,label:cls,source,typical:r.typical||0}
}
export function trainingCSV(rows,checked=false){
 const q=v=>{const s=String(v??'');return /[",\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s}
 const head='date,time,description,amount,sender_count,app_label,model_version,model_pred,model_conf,label,source'
 let labelled=0
 const lines=rows.map(r=>{
  const l=label(r),cls=trainingClass[l]
  const use=cls&&(r.override!=null||checked)
  if(use)labelled++
  return [r.date,r.time||'',r.masked,(r.cents/100).toFixed(2),r.sender?r.frequency:0,labels[l],r.modelVersion,r.pred,r.conf?.toFixed(3),use?cls:'',use?(r.override!=null?'corrected':'checked'):''].map(q).join(',')
 })
 return {csv:head+'\n'+lines.join('\n')+'\n',labelled}
}
