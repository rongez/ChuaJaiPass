import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse} from './parser.mjs'
import {monthly,score,labels,classify,baseline} from './core.mjs'
import {explain} from './src/server/provider.mjs'
import {topic,kb} from './kb.mjs'
const rows=parse(readFileSync(new URL('./tests/fixtures/sample.csv',import.meta.url),'utf8'))
assert.deepEqual(monthly(rows).map(([,m])=>m.sales),[241000,315000,378000])
rows[0].label=3
assert.equal(monthly(rows)[2][1].sales,253000)
const csv='date,description,amount\n'
for(const bad of ['2026-02-30,QR,1','2026-01-01,=X,5','2026-01-01,QR,NaN','2026-01-01,QR,2,5','2026-01-01,QR,1.001','2026-01-01,QR,0','2026-01-01,QR,5\n'.repeat(5001)])assert.throws(()=>parse(csv+bad))
assert.equal(parse(csv+'2026-01-01,Jane,10')[0].desc,'•••')
assert.equal(score([80,60,50,70]),67)
assert.equal(score([100,0,0,0]),35)
assert.equal(topic('approve my loan',0),-1)
assert.equal(topic('ทำไม',2),2)
await assert.rejects(explain('private',1))
for(const provider of ['ollama','openai']){
 for(const output of ['approved','{"choice":2}','{"choice":1,"score":50}','{"choice":1}']){
  let request
  const response=await explain(0,1,{provider,model:'llama3.2:3b',key:'dummy'},async(url,opts)=>{
   request={url,...opts}
   return {ok:true,json:async()=>({message:{content:output},output:[{type:'message',content:[{text:output}]}]})}
  })
  assert(request.body.includes('ChuaJai Pass explanation agent'))
  assert(!request.body.includes('dummy')&&!request.body.includes('1250'))
  if(provider==='ollama'){
   assert.equal(request.url,'http://127.0.0.1:11434/api/chat')
   assert(!request.headers.Authorization)
  }else assert.equal(JSON.parse(request.body).store,false)
  const valid=output==='{"choice":1}'
  assert.equal(response.answer,kb[0][valid?3:1])
  assert.equal(response.mode==='Local guide',!valid)
 }
}
let calls=0
const offline=await explain(0,2,{provider:'ollama',model:'llama3.2:3b',key:'dummy'},async()=>{calls++;throw Error()})
assert.equal(offline.mode,'Local guide')
assert.equal(calls,1)
for(const provider of ['off','unknown','openai']){
 await explain(0,2,{provider},()=>{calls++})
}
assert.equal(calls,1)
console.log('Checks passed. Synthetic demo holdout · 16 cases · 4 per class')
// Intended meanings assigned by fixture group. Negative examples use a leading minus.
const groups=[['QR MERCHANT EAST','PROMPTPAY MERCHANT B','รับเงิน QR SHOP','MERCHANT PAY'],
 ['SELF QR MOVE','OWN ACCOUNT MOVE','โอนเอง QR','MY SAVINGS'],
 ['QR REFUND CREDIT','-REVERSAL SHOP','คืนเงิน QR','-REFUND PURCHASE'],
 ['QR FEE','-QR SALE','ATM CREDIT','BANK INTEREST']]
const cases=groups.flatMap((group,y)=>group.map(s=>({y,desc:s.replace(/^-/,'') ,cents:s.startsWith('-')?-100:100})))
for(const [name,predict] of [['QR-first baseline',baseline],['Priority rules',r=>classify(r)[0]]]){
 console.log('\n'+name+' · precision / recall')
 let macro=0
 labels.forEach((label,i)=>{
  const predicted=cases.filter(r=>predict(r)===i)
  const hits=predicted.filter(r=>r.y===i).length
  const p=hits/predicted.length||0,r=hits/4
  macro+=(2*p*r/(p+r)||0)/4
  console.log(label,p.toFixed(3),r.toFixed(3))
 })
 console.log('Macro-F1',macro.toFixed(3))
}
