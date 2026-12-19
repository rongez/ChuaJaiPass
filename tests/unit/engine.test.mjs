import {describe,it} from 'node:test'
import assert from 'node:assert/strict'
import {retentionSignal,stabilitySignal,evidenceSignal,affordabilitySignal,aggregate,riskBand,makeDecision,gateCodes,assess,consecutiveMonths,REASONS} from '../../src/engine/index.mjs'
import {SIGNAL_WEIGHTS,ROUTING,DECISIONS,SCORE_STATUS} from '../../src/config/policy.mjs'

const month=(key,sales,kept,debt=0)=>({key,sales,kept,debt})
const steady=[month('2026-01',100000,40000),month('2026-02',100000,40000),month('2026-03',100000,40000)]
const okGates={skipped:0,pending:0,sales:300000,consecutiveMonths:3,verified:true}
const fixedNow={now:()=>'2026-12-19T00:00:00.000Z'}

describe('signals',()=>{
 it('retention scores 0 at or above the full-retention share and rises as kept falls',()=>{
  assert.equal(retentionSignal([month('2026-01',100,50)]).risk,0)
  assert.equal(retentionSignal([month('2026-01',100,25)]).risk,0.5)
  assert.equal(retentionSignal([month('2026-01',100,-10)]).risk,1)
 })
 it('retention is unavailable without sales, never assumed',()=>{
  const r=retentionSignal([month('2026-01',0,0)])
  assert.equal(r.available,false);assert.equal(r.risk,null)
 })
 it('stability uses the coefficient of variation and flags a sharp drop and empty months',()=>{
  assert.equal(stabilitySignal(steady).risk,0)
  const drop=stabilitySignal([month('2026-01',100,0),month('2026-02',100,0),month('2026-03',30,0)])
  assert(drop.flags.includes('sharp_drop'))
  assert(stabilitySignal([month('2026-01',100,0),month('2026-02',0,0)]).flags.includes('zero_sales_month'))
  assert.equal(stabilitySignal([month('2026-01',100,0)]).available,false)
 })
 it('evidence quality weighs review, unfamiliar and corrected lines',()=>{
  assert.equal(evidenceSignal({total:100}).risk,0)
  assert.equal(evidenceSignal({total:100,review:60}).risk,1)
  assert.equal(evidenceSignal({total:0}).available,false)
 })
 it('affordability is left out without a request and scores the payment against the cap',()=>{
  assert.equal(affordabilitySignal(steady,null).available,false)
  const a=affordabilitySignal(steady,{monthlyPayment:20000})
  assert.equal(a.detail.cap,20000);assert.equal(a.risk,0)
  assert.equal(affordabilitySignal(steady,{monthlyPayment:40000}).risk,1)
  assert(affordabilitySignal([month('2026-01',100,10,40)],null).flags.includes('high_debt_share'))
 })
 it('rejects bad input',()=>{
  assert.throws(()=>retentionSignal([{key:'2026-1',sales:1,kept:1}]),TypeError)
  assert.throws(()=>evidenceSignal({total:'x'}),TypeError)
  assert.throws(()=>affordabilitySignal(steady,{monthlyPayment:-1}),RangeError)
 })
})

describe('aggregate',()=>{
 it('re-weights over the available modules only',()=>{
  const c=aggregate([retentionSignal(steady),stabilitySignal(steady),evidenceSignal({total:10}),affordabilitySignal(steady,null)])
  assert.deepEqual(c.missing,['affordability'])
  const total=SIGNAL_WEIGHTS.retention+SIGNAL_WEIGHTS.stability+SIGNAL_WEIGHTS.evidence
  assert.equal(c.weights.retention,+(SIGNAL_WEIGHTS.retention/total).toFixed(4))
  assert.equal(c.status,SCORE_STATUS)
 })
 it('maps risk to bands and a 0-100 evidence score',()=>{
  assert.equal(riskBand(0).band,1);assert.equal(riskBand(0.99).band,5)
  const c=aggregate([retentionSignal(steady)])
  assert.equal(c.score,Math.round(100*(1-c.risk)))
 })
 it('is unavailable when nothing can be computed',()=>{
  assert.equal(aggregate([retentionSignal([month('2026-01',0,0)])]).available,false)
 })
})

describe('decision order',()=>{
 const composite=(risk,flags=[],aff)=>({available:true,risk,score:Math.round(100*(1-risk)),band:riskBand(risk).band,bandLabel:riskBand(risk).label,weights:{},missing:[],flags,
  signals:aff?[aff]:[]})
 it('NOT_READY first when any gate fails, with blocking codes',()=>{
  const d=makeDecision(composite(0),{...okGates,verified:false},fixedNow)
  assert.equal(d.decision,DECISIONS.NOT_READY);assert.deepEqual(d.blocking,['CJ05'])
 })
 it('gate codes match the seller checklist',()=>{
  assert.deepEqual(gateCodes({skipped:1,pending:2,sales:0,consecutiveMonths:1,verified:false}),['CJ01','CJ02','CJ03','CJ04','CJ05'])
 })
 it('DECLINE at or above the decline threshold, before overrides',()=>{
  assert.equal(makeDecision(composite(ROUTING.declineMin,['sharp_drop']),okGates).decision,DECISIONS.DECLINE)
 })
 it('hard override flags force MANUAL_REVIEW in the ready band',()=>{
  const d=makeDecision(composite(0.05,['zero_sales_month']),okGates)
  assert.equal(d.decision,DECISIONS.MANUAL_REVIEW);assert(d.reasons.includes('CJ35'))
 })
 it('RESIZE when the payment is above the cap and evidence is in the resize band',()=>{
  const aff=affordabilitySignal(steady,{monthlyPayment:30000})
  const d=makeDecision(composite(0.2,[],aff),okGates)
  assert.equal(d.decision,DECISIONS.RESIZE);assert.equal(d.suggestedPayment,20000)
  assert.equal(makeDecision(composite(0.5,[],aff),okGates).decision,DECISIONS.MANUAL_REVIEW)
 })
 it('READY in the ready band, MANUAL_REVIEW between bands',()=>{
  assert.equal(makeDecision(composite(0.1),okGates).decision,DECISIONS.READY)
  assert.equal(makeDecision(composite(0.4),okGates).decision,DECISIONS.MANUAL_REVIEW)
 })
 it('every reason code exists and the narrative says it is not a probability of default',()=>{
  const d=makeDecision(composite(0.4),okGates,fixedNow)
  for(const c of d.reasons)assert(REASONS[c],c)
  assert.match(d.narrative,/not a probability of default/)
  assert.equal(d.timestamp,'2026-12-19T00:00:00.000Z')
 })
})

describe('assess',()=>{
 it('runs end to end from a monthly summary',()=>{
  const r=assess({months:steady,pending:0,sales:300000},{lines:{total:30},verified:true,...fixedNow})
  assert.equal(r.decision.decision,DECISIONS.READY)
 })
 it('counts consecutive months',()=>{
  assert.equal(consecutiveMonths([{key:'2026-11'},{key:'2026-12'},{key:'2027-01'}]),3)
  assert.equal(consecutiveMonths([{key:'2026-01'},{key:'2026-03'}]),1)
 })
})

describe('contributions',()=>{
 it('splits the composite risk by module, largest first, summing to 1',async()=>{
  const {contributions}=await import('../../src/engine/signals.mjs')
  const c=aggregate([retentionSignal([month('2026-01',100,10),month('2026-02',100,10)]),stabilitySignal([month('2026-01',100,10),month('2026-02',100,10)]),evidenceSignal({total:10,review:1})])
  assert.equal(c.contributions[0].module,'retention')
  assert(Math.abs(c.contributions.reduce((a,x)=>a+x.share,0)-1)<1e-3)
  assert.deepEqual(contributions([{module:'retention',risk:0}]).map(x=>x.share),[0])
 })
})
