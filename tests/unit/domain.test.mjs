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
  assert.deepEqual(context({cents:-12000,time:'07:30',senders:3}),['dir:DR','amt:a2','round:n','hr:morning','rep:r2'])
  assert.equal(context({cents:10000,time:'',senders:0})[3],'hr:none')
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
