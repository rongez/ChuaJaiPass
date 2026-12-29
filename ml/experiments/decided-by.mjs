// Which part of the app labels each payment, and how often is that part right?
// The same 24 synthetic vendors and the same holdout model as pipeline.mjs (channel codes hidden). Real app code, nobody checks.
// Needs work/experiments/holdout-model.json from compare.py. SYNTHETIC only.
// Usage: node ml/experiments/decided-by.mjs   → docs/experiments/decided-by.json
import {readFileSync,writeFileSync} from 'node:fs'
import {classify,label,useModel,CATEGORIES} from '../../src/domain/classifier.mjs'
import {load,rowsOf} from './vendors.mjs'
const root=new URL('../../',import.meta.url)
useModel(JSON.parse(readFileSync(new URL('work/experiments/holdout-model.json',root))))
// "unsure" is set by the app itself when no fixed rule applied and the model was not sure: a default label plus a question.
const part=r=>r.unsure?'default label, vendor is asked':/your model/.test(r.reason)?'model, at least 90% sure':'fixed rule'
const parts={},reasons={};let total=0
for(const [,raw] of [...load('base.csv','b'),...load('stress.csv','s')]){
 const rows=rowsOf(raw,.35);classify(rows)
 for(const r of rows){
  const p=parts[part(r)]??={payments:0,right:0};p.payments++;total++
  if(CATEGORIES[label(r)].train===r.truth)p.right++
  const k=part(r)+' · '+r.reason.replace(/ · your model.*/,'').replace(/[\d,.:]+/g,'#');reasons[k]=(reasons[k]||0)+1
 }
}
for(const p of Object.values(parts)){p.share=Number((p.payments/total).toFixed(3));p.rightShare=Number((p.right/p.payments).toFixed(3))}
const out={generated:new Date().toISOString().slice(0,10),synthetic:true,vendors:24,payments:total,parts,
 labels:{app:CATEGORIES.length,model:new Set(CATEGORIES.filter(c=>c.train).map(c=>c.train)).size}}
writeFileSync(new URL('docs/experiments/decided-by.json',root),JSON.stringify(out,null,1)+'\n')
console.log(JSON.stringify(out,null,1));if(process.argv.includes('--reasons'))console.log(reasons)
