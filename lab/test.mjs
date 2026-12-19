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
await assert.rejects(guidance(12))
console.log('Parser, labels, cash flow, terms and five agent contracts passed')
import {krungsri} from './analysis.mjs'
const cell=(x,str)=>({transform:[0,0,0,0,x],str})
const pages=[[
 [cell(275,'100.00'),cell(325,'B/F')],
 [cell(25,'01/11/2026'),cell(210,'20.00'),cell(275,'120.00'),cell(350,'Payment - QR PromptPay')],
 [cell(25,'02/11/2026'),cell(110,'10.00'),cell(275,'110.00'),cell(350,'Transfer Withdrawal')]
],[[cell(25,'Total')],[cell(110,'10.00')],[cell(200,'20.00')]]]
assert.deepEqual(krungsri(pages).rows.map(r=>[r.cents,r.candidate,r.label]),[[2000,true,6],[-1000,false,6]])
pages[1][2][0].str='30.00'
assert.throws(()=>krungsri(pages))
pages[1][2][0].str='20.00'
pages[0][2][2].str='120.00'
assert.throws(()=>krungsri(pages))
console.log('Bank column mapping, balance and total checks passed')
