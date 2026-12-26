import {describe,it} from 'node:test'
import assert from 'node:assert/strict'
import {installment,principalFor,loanOffer} from '../../src/engine/loan.mjs'
import {LOAN} from '../../src/config/policy.mjs'
import {classify} from '../../src/domain/classifier.mjs'
import {report} from '../../src/service/report.mjs'

describe('loan maths (effective, reducing balance)',()=>{
 it('matches the proposal example: ฿10,000 over 120 days at 25% costs about ฿420',()=>{
  const pay=installment(1000000,.25/365,120)
  assert(Math.abs(pay*120-1000000-41600)<1000,String(pay*120-1000000))
 })
 it('principalFor inverts installment',()=>{
  const p=principalFor(installment(5000000,.2/12,6),.2/12,6);assert(Math.abs(p-5000000)<1e-6)
 })
})

const seller=({days=120,saleEvery=1,margin=1,debt=0}={})=>{
 const rows=[]
 for(let d=0;d<days;d++){
  const day=new Date(Date.UTC(2026,7,3)+d*864e5).toISOString().slice(0,10)
  if(d%7===6||d%saleEvery)continue
  for(let k=0;k<6;k++)rows.push({date:day,time:'08:00',cents:(250+((d*37+k*91)%400))*100,masked:'QR PROMPTPAY IN',channel:'QRM'})
  if(d%2===0)rows.push({date:day,time:'05:00',cents:-Math.round((2500+(d*53)%1500)*100*margin),masked:'TRANSFER OUT',channel:'UNKNOWN'})
  if(debt&&d%30===3)rows.push({date:day,time:'10:00',cents:-debt*100,masked:'LOAN PAYMENT',channel:'UNKNOWN'})
 }
 classify(rows);for(const r of rows)r.checked=true
 return rows
}
describe('indicative offer',()=>{
 const x=report(seller(),{verified:true}),o=x.offer
 it('gives an amount within the legal and policy caps',()=>{
  assert.equal(o.available,true);assert(o.amount>=LOAN.minAmountBaht*100&&o.amount<=LOAN.maxAmountBaht*100)
  assert.equal(o.amount%(LOAN.roundToBaht*100),0)
  assert(o.apr<=LOAN.legalCapApr)
 })
 it('keeps the monthly-equivalent payment within half of a typical month kept',()=>{
  const m=o.plans.find(p=>p.id==='monthly-6');assert(m.installment<=o.typicalMonth.kept*LOAN.paymentShareOfKept+100)
 })
 it('recommends exactly one plan, in the seller\'s rhythm or a comfortable one',()=>{
  const rec=o.plans.filter(p=>p.recommended);assert.equal(rec.length,1);assert(rec[0].comfortable)
  assert.equal(o.why.length,2);assert.equal(o.whyTh.length,2)
 })
 it('halves the amount with less than three months of history',()=>{
  const short=report(seller({days:45}),{verified:true}).offer
  assert.equal(short.shortHistory,true);assert(short.amount<o.amount)
 })
 it('makes no offer when money paid out eats all sales',()=>{
  const thin=report(seller({margin:4}),{verified:true}).offer
  assert.equal(thin.available,false);assert.match(thin.reason,/no_margin|weak_evidence/)
 })
 it('explains every no in English and Thai with the seller\'s own numbers',()=>{
  const month=(sales,out,debt=0)=>({sales,out,kept:sales-out,debt}),thb=/฿[\d,]+/
  const ask=(m,band=2,history=true)=>loanOffer({rows:[],summary:{months:[m,m,m],sales:m.sales*3,history},composite:{band},decision:{}})
  const cases={no_margin:ask(month(10000000,16500000),5),stress:ask(month(10000000,8500000)),existing_debt:ask(month(10000000,6000000,3500000)),
   weak_evidence:ask(month(10000000,5000000),5),too_small:ask(month(500000,350000))}
  for(const [reason,o] of Object.entries(cases)){
   assert.equal(o.available,false);assert.equal(o.reason,reason)
   assert.match(o.why[0],thb);assert.match(o.whyTh[0],thb);assert.match(o.whyTh[0],/[ก-๙]/)
  }
  assert.match(cases.no_margin.why[0],/฿100,000.*฿165,000/);assert.match(cases.stress.why[0],/฿15,000.*20%.*฿20,000/)
  const none=loanOffer({rows:[],summary:{months:[],sales:0},composite:{},decision:{}});assert.match(none.whyTh[0],/[ก-๙]/)
 })
 it('makes no offer without sales',()=>{
  assert.equal(loanOffer({rows:[],summary:{months:[],sales:0},composite:{},decision:{}}).available,false)
 })
 it('counts loans the seller already repays: all payments stay within half of money kept',()=>{
  const d=report(seller({debt:12000}),{verified:true}).offer
  assert.equal(d.available,true);assert(d.amount<o.amount);assert(d.checks.existingDebtShare>0.1)
  assert(d.checks.totalDebtShareOfKept<=LOAN.maxTotalDebtShare+0.01)
 })
 it('makes no offer when existing debt repayments are over 30% of sales',()=>{
  const d=report(seller({debt:30000}),{verified:true}).offer
  assert.equal(d.available,false);assert.equal(d.reason,'existing_debt')
 })
 it('stays payable if sales fall 20% with costs unchanged',()=>{
  assert.equal(o.checks.passesStress,true);assert.equal(o.checks.salesShock,LOAN.salesShock)
 })
})
