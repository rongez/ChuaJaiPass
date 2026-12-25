// Behaviour added for the December 2026 progress release.
import test from 'node:test'
import assert from 'node:assert/strict'
import {classify,label,predict,CATEGORIES} from '../../src/domain/classifier.mjs'
import {retentionSignal} from '../../src/engine/signals.mjs'
import {report} from '../../src/service/report.mjs'
const month=(keep=.3)=>{const rows=[]
 for(let d=0;d<120;d++){const date=new Date(Date.UTC(2026,7,1)+d*864e5).toISOString().slice(0,10)
  for(let k=0;k<10;k++)rows.push({date,time:'07:'+(10+k),cents:20000,masked:'QR PROMPTPAY IN',channel:'QRM',account:'A'})
  rows.push({date,time:'05:30',cents:-Math.round(200000*(1-keep)),masked:'TRANSFER OUT',channel:'UNKNOWN',account:'A'})}
 return rows}
test('a returned transfer is a refund, not a sale',()=>{
 for(const masked of ['RETURN #','REVERSAL #','ยกเลิกรายการ']){
  const rows=[...month(),{date:'2026-08-05',time:'09:00',cents:15000,masked,channel:'UNKNOWN',account:'A'}]
  classify(rows);assert.equal(CATEGORIES[label(rows.at(-1))].train,'refund_reversal',masked)
 }
})
test('a large customer payment under 10,000 baht is counted as a sale by the app',()=>{
 // Checked through the full rule order: the model alone can still misread sizes far beyond what it was trained on.
 for(const baht of [640,1280,2350,6480])for(const masked of ['QR PROMPTPAY IN','TRANSFER IN']){
  const rows=[...month(),{date:'2026-08-05',time:'20:10',cents:baht*100,masked,channel:'UNKNOWN',account:'A'}]
  classify(rows);assert.equal(CATEGORIES[label(rows.at(-1))].kind,'sale',masked+' '+baht)
 }
})
test('a large round credit is still capital',()=>{
 assert.equal(predict('TRANSFER IN',{cents:5000000,time:'10:00',senders:0,typical:300}).pred,'capital_in')
})
test('margin benchmark is optional, checked and changes only the retention signal',()=>{
 const months=[{key:'2026-08',sales:1000,kept:300}]
 assert.equal(retentionSignal(months).risk,.4)
 assert.equal(retentionSignal(months,.3).risk,0)
 for(const bad of [0,-1,1.2,NaN,'x'])assert.throws(()=>retentionSignal(months,bad))
 const rows=month();classify(rows);for(const r of rows)r.checked=true
 const a=report(rows,{verified:true}),b=report(rows,{verified:true,retentionFull:.3})
 assert.equal(a.offer.apr,.19);assert.equal(b.offer.apr,.16)
 assert.deepEqual(a.summary,b.summary)
 assert.ok(b.offer.checks.passesStress&&b.offer.checks.totalDebtShareOfKept<=.5)
})
