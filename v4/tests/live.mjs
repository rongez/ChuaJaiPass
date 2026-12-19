import {assess,retrieve} from '../expert.mjs'
import {writeFileSync} from 'node:fs'
const rows=[]
for(const [tag,direction,target] of [['debt','OUT','debt_payment'],['refund','IN','refund'],['grocery','OUT','uncategorized'],['proceeds','IN','loan_proceeds'],['power','OUT','business_cost'],['cash','OUT','uncategorized']]){
 const x={consent:true,direction,industry:'cafe',tags:[tag],amount:'large',frequency:'unknown',timing:'unknown',owner:false,personal:false,mirror:false,known:'unknown',prediction:direction==='IN'?'refund_reversal':'other',memory:'none'}
 for(const blind of [false,true]){
  const v=await assess(x,{blind})
  rows.push({tag,target,variant:blind?'No retrieval':'Expert',category:v.advice?.category??'unavailable',ms:v.ms,source:v.advice?.source,mode:v.mode,tokens:v.tokens})
  console.log(rows.at(-1))
  writeFileSync('v4/benchmark.json',JSON.stringify(rows,null,2)+'\n')
 }
}
