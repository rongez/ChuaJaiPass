import {describe,it} from 'node:test'
import assert from 'node:assert/strict'
import {normalize,tokens,context,predict,classify,label,labels} from '../../src/domain/classifier.mjs'
import {evidence,handoff,trainingCSV} from '../../src/domain/evidence.mjs'

describe('classifier features',()=>{
 it('normalizes digits and punctuation',()=>{
  assert.equal(normalize('qr sale 123/ref'),'QR SALE # REF')
 })
 it('builds word and 3-4 character pieces',()=>{
  const t=tokens('QR')
  assert(t.includes('w:QR'));assert(t.includes('c: QR'))
 })
 it('bands amount, time and sender repeats',()=>{
  assert.deepEqual(context({cents:-12000,time:'07:30',senders:3}),['dir:DR','amt:a2','round:n','k:n','rel:none','hr:morning','rep:r2'])
  assert.equal(context({cents:10000,time:'',senders:0})[5],'hr:none')
  // credit of 20,000 when the statement's typical credit is 500 → round thousand, more than 10x typical
  assert.deepEqual(context({cents:2000000,time:'',senders:0,typical:500}).slice(3,5),['k:y','rel:x10'])
 })
 it('returns a probability vector that sums to 1',()=>{
  const p=predict('QR SALE',{cents:12000,time:'',senders:0})
  assert(Math.abs(p.p.reduce((a,b)=>a+b)-1)<1e-12)
  assert(p.coverage>0)
 })
})

describe('labelling rules',()=>{
 const row=(o)=>({date:'2026-01-01',time:'',cents:10000,masked:'QR SALE',channel:'UNKNOWN',...o})
 it('refund marker beats everything after duplicates',()=>{
  const r=[row({channel:'REV',cents:-500})];classify(r);assert.equal(labels[label(r[0])],'Refund')
 })
 it('own-account marker becomes Own transfer',()=>{
  const r=[row({own:true})];classify(r);assert.equal(labels[label(r[0])],'Own transfer')
 })
 it('merchant QR channel is a confirmed sale',()=>{
  const r=[row({channel:'QRM'})];classify(r);assert.equal(labels[label(r[0])],'Confirmed sale')
 })
 it('a manual override wins',()=>{
  const r=[row({channel:'QRM'})];classify(r);r[0].override=7;assert.equal(labels[label(r[0])],'Other')
 })
})

// Tum's rule: money in is a sale and money out is buying stock, unless the line is unusual.
describe('default rule: in = sale, out = stock, large round credit = capital',()=>{
 const day=(i,o)=>({date:'2026-01-'+String(i%28+1).padStart(2,'0'),time:'',masked:'TRANSFER IN',channel:'UNKNOWN',...o})
 const statement=extra=>{const rows=[...Array(20)].map((_,i)=>day(i,{cents:(400+i*20)*100})),r=day(25,extra);rows.push(r);classify(rows);return labels[label(r)]}
 it('an ordinary credit counts as a sale',()=>assert.match(statement({cents:55000}),/sale/))
 it('a round 20,000 credit on a ~600 baht statement is capital in',()=>assert.equal(statement({cents:2000000}),'Capital in'))
 it('an ordinary debit counts as buying stock',()=>assert.equal(statement({cents:-80000,masked:'TRANSFER OUT'}),'Buy stock'))
 it('an ATM withdrawal is not stock',()=>assert.equal(statement({cents:-200000,masked:'ATM WITHDRAWAL'}),'Cash withdrawal'))
 it('a small self transfer is an own transfer, not a sale',()=>assert.equal(statement({cents:12000,masked:'SELF TRANSFER'}),'Own transfer'))
 it('a loan disbursement is a loan received, not a sale',()=>assert.equal(statement({cents:3000000,masked:'LOAN DISBURSEMENT',channel:'LN'}),'Loan received'))
})

// Fresh-market seller categories (src/config/categories.json).
describe('seller categories',()=>{
 const day=(i,o)=>({date:'2026-01-'+String(i%28+1).padStart(2,'0'),time:'',masked:'TRANSFER IN',channel:'UNKNOWN',...o})
 const statement=extra=>{const rows=[...Array(20)].map((_,i)=>day(i,{cents:(400+i*20)*100})),r=day(25,extra);rows.push(r);classify(rows);return labels[label(r)]}
 const cases=[['ค่าเช่าแผง',-300000,'Stall / shop rent'],['STAFF WAGES',-50000,'Staff wages'],['ค่าไฟฟ้า',-85000,'Utilities & phone'],['MARKET FEE',-2000,'Market & bank fees'],
  ['PTT STATION',-60000,'Transport & fuel'],['KERRY EXPRESS',-9000,'Transport & fuel'],['ถุงพลาสติก',-12000,'Packaging & supplies'],['HOMEPRO',-450000,'Equipment & repairs'],['WITHHOLDING TAX',-1500,'Tax'],
  ['SALARY',1500000,'Salary received'],['รับค่าเช่าห้อง',450000,'Rental income'],['เบี้ยยังชีพ',60000,'Government support'],['ดอกเบี้ยเงินฝาก',1200,'Interest received'],['LOAN PAYMENT',-200000,'Debt payment'],['HOUSEHOLD',-150000,'Personal']]
 for(const [text,cents,want] of cases)it(text+' → '+want,()=>assert.equal(statement({cents,masked:text}),want))
 it('words only match in their own direction',()=>assert.match(statement({cents:60000,masked:'RENT'}),/sale/))
})

describe('evidence buckets for the new categories',()=>{
 it('counts running costs as business costs and other income outside sales',()=>{
  const r=(cents,suggested)=>({date:'2026-01-05',cents,suggested})
  const s=evidence([r(100000,1),r(500000,12),r(-20000,4),r(-10000,16),r(-5000,18),r(-30000,24),r(-1000,23)])
  const m=s.months[0]
  assert.equal(s.sales,100000);assert.equal(m.income,500000);assert.equal(m.cost,35000);assert.equal(m.cash,30000);assert.equal(m.tax,1000);assert.equal(m.out,66000)
 })
})

describe('evidence and checklist',()=>{
 const rows=['01','02','03'].flatMap(m=>[{date:'2026-'+m+'-01',cents:10000,suggested:0},{date:'2026-'+m+'-02',cents:-5000,suggested:4}])
 it('computes kept share and grade',()=>{
  const s=evidence(rows)
  assert.equal(s.sales,30000);assert.equal(s.kept,15000);assert.equal(s.grade,'A')
 })
 it('withholds the guideline until verified',()=>{
  const s=evidence(rows)
  assert.equal(handoff(s,0,false).budget,null)
  assert.equal(handoff(s,0,true).budget,2500)
 })
 it('exports only corrected or checked lines for training',()=>{
  const r=rows.map(x=>({...x,masked:'QR SALE',modelVersion:'v',pred:'sale',conf:0.9}))
  r[0].override=7
  assert.equal(trainingCSV(r).labelled,1)
  assert.equal(trainingCSV(r,true).labelled,6)
 })
})
