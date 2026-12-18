import assert from 'node:assert/strict'
import {analyse,parseLines,scenario} from './analysis.mjs'
import {guidance} from './agents.mjs'
const {rows,skipped}=parseLines(['2026-01-01 QR SALE +1,500.00','2026-01-02 QR REFUND -100.00','2026-01-03 STOCK PURCHASE -300.00','2026-01-04 PERSONAL -200.00','2026-01-05 LOAN PAYMENT -100.00','2026-01-06 OWN ACCOUNT +900.00','2026-01-07 QR GIFT +800.00','2026-01-08 QR SALE 100.00 200.00','31/02/2026 QR SALE 25.00'])
assert.equal(skipped,2)
assert.deepEqual(rows.map(x=>x.label),[0,2,3,4,5,1,6])
const a=analyse(rows)
assert.equal(a.floor,80000)
assert.equal(a.months[0].profit,110000)
assert(!a.complete)
assert(!analyse([]).complete)
assert.equal(scenario(-20,30,12,6,100).ceiling,0)
assert.equal(scenario(10000,30,0,6,12000).payment,2000)
assert.equal(scenario(10000,30,0,6,12000).ceiling,18000)
assert.equal(Math.round(scenario(10000,30,12,12,100000).payment),8885)
for(let id=0;id<5;id++){
 let request
 const x=await guidance(id,{provider:'ollama',model:'llama3.2:3b'},async(url,opts)=>{
  request=opts.body
  return {ok:true,json:async()=>({message:{content:'{"choice":1}'}})}
 })
 assert(request.includes(x.title)&&!request.includes('market123'))
 assert.match(x.mode,/Ollama/)
}
await assert.rejects(guidance(5))
console.log('Parser, labels, cash flow, terms and five agent contracts passed')
