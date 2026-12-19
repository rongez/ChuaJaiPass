import {readFileSync,copyFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const checks=[]
for(const name of ['base','stress']){
 const result=JSON.parse(readFileSync('work/candidate/'+name+'.json'))
 const old=JSON.parse(readFileSync('ml/'+name+'.json'))
 for(const key of ['logreg','logreg_abstain_0.7']){
  const m=result[key]
  const pass=m.macro_f1>=.9&&m.false_sale_amount_share<=.02&&m.monthly_abs_err_median<=.05
  checks.push(pass)
  console.log(name,key,pass?'PASS':'HOLD',m.macro_f1,m.false_sale_amount_share,m.monthly_abs_err_median,'prior F1',old[key].macro_f1)
 }
}
if(process.argv.includes('--promote-reviewed')){
 assert(checks.every(Boolean),'Candidate held. Check errors and investigate before promotion.')
 // ml/model.mjs now holds your own classifier (ml/own). This legacy benchmark only updates its metric files.
 for(const name of ['base.json','stress.json'])copyFileSync('work/candidate/'+name,'ml/'+name)
}else console.log('No model files changed.')
