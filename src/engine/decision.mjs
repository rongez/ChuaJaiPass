// Decision engine: applies the routing policy to a composite signal in a fixed, auditable order
// and returns the outcome, reason codes, what would change it, and a plain narrative.
//
// Order and shape adapted from make_decision() and _counterfactuals() in 04_decision_engine/engine.py
// of AI-Credit-Intelligence-System by Hiral Sarkar (MIT License). See THIRD_PARTY_NOTICES.md.
// Pricing, RAROC and IFRS 9 steps are left out: they need loan performance data ChuaJai does not have.
//
// No outcome is a lending decision. READY means "ready for a lender's own review".
import {ROUTING,HARD_OVERRIDE_FLAGS,DECISIONS,ENGINE_VERSION,SCORE_STATUS,GATES} from '../config/policy.mjs'
import {REASONS,explain} from './reasons.mjs'

const FLAG_CODES={sharp_drop:'CJ34',zero_sales_month:'CJ35',high_debt_share:'CJ36'}
export const DISPLAY=Object.freeze({
 NOT_READY:'Check your statements',
 READY:'Ready for lender review',
 RESIZE:'Ready at a smaller monthly payment',
 MANUAL_REVIEW:'A person needs to review this case',
 DECLINE:'Not ready on current evidence'
})

// gates: {skipped, pending, sales, consecutiveMonths, verified, integrity:'none'|'check'|'stop'}
export function gateCodes(g){
 const codes=[]
 if(g.skipped)codes.push('CJ01')
 if(g.pending)codes.push('CJ02')
 if(!g.sales)codes.push('CJ03')
 if((g.consecutiveMonths??0)<GATES.minConsecutiveMonths)codes.push('CJ04')
 if(!g.verified)codes.push('CJ05')
 if(g.integrity==='stop')codes.push('CJ40')
 return codes
}

export function makeDecision(composite,gates,{now=()=>new Date().toISOString()}={}){
 const codes=gateCodes(gates)
 const aff=composite.signals?.find(s=>s.module==='affordability')
 const base={engine:ENGINE_VERSION,scoreStatus:SCORE_STATUS,score:composite.score,risk:composite.risk,band:composite.band,
  weights:composite.weights,missing:composite.missing||[],contributions:composite.contributions||[],timestamp:now()}
 const done=(decision,extra={})=>{
  const reasons=[...new Set(codes)]
  return {...base,decision,display:DISPLAY[decision],reasons,explained:explain(reasons),blocking:reasons.filter(c=>REASONS[c]?.blocks),
   whatWouldChange:counterfactuals(decision,composite,aff),narrative:narrative(decision,composite,reasons),...extra}
 }
 // 1. Evidence gates. Nothing score-based is shown until they pass.
 if(codes.length||!composite.available)return done(DECISIONS.NOT_READY)
 if(!aff?.available)codes.push('CJ37')
 const overrides=composite.flags.filter(f=>HARD_OVERRIDE_FLAGS.includes(f))
 for(const f of overrides)codes.push(FLAG_CODES[f])
 const over=aff?.available&&aff.detail.cap>0&&aff.detail.payment>aff.detail.cap
 // 2. Very weak evidence.
 if(composite.risk>=ROUTING.declineMin){codes.unshift('CJ33');return done(DECISIONS.DECLINE)}
 // 3. Hard overrides go to a person whatever the score.
 if(overrides.length){codes.unshift('CJ32');return done(DECISIONS.MANUAL_REVIEW,{overrides})}
 // Statement checks found something: never ready without a person.
 if(gates.integrity==='check'){codes.unshift('CJ41');return done(DECISIONS.MANUAL_REVIEW)}
 // 4. Payment too high: offer a smaller payment when the evidence supports it.
 if(over){
  if(composite.risk<ROUTING.resizeMax){codes.unshift('CJ31');return done(DECISIONS.RESIZE,{suggestedPayment:aff.detail.cap})}
  codes.unshift('CJ38');return done(DECISIONS.MANUAL_REVIEW)
 }
 // 5. Ready band.
 if(composite.risk<ROUTING.readyMax){codes.unshift('CJ30');return done(DECISIONS.READY,{guidelinePayment:aff?.detail.cap??null})}
 // 6. Everything else: a person decides.
 codes.unshift('CJ32');return done(DECISIONS.MANUAL_REVIEW)
}

// The smallest change to each driver that would move the outcome.
export function counterfactuals(decision,composite,aff){
 const out=[]
 if(decision===DECISIONS.NOT_READY){out.push('Clear the checklist items above; the score is shown only after that.');return out}
 if(decision===DECISIONS.READY)return out
 const risk=composite.risk
 if(risk>=ROUTING.readyMax){
  const need=Math.round(100*(1-ROUTING.readyMax))
  out.push('An evidence score above '+need+' (now '+composite.score+') reaches the ready band.')
  const weakest=composite.signals.filter(s=>s.available).sort((a,b)=>b.risk-a.risk)[0]
  if(weakest)out.push('The weakest part is '+weakest.module+'.')
 }
 if(aff?.available&&aff.detail.payment>aff.detail.cap)out.push('A monthly payment of at most '+(aff.detail.cap/100).toFixed(2)+' THB fits the guideline.')
 if(composite.flags.some(f=>HARD_OVERRIDE_FLAGS.includes(f)))out.push('Clearing the flagged pattern removes the forced review.')
 return out
}

export function narrative(decision,composite,codes){
 const head=DISPLAY[decision]+'.'
 if(decision===DECISIONS.NOT_READY)return head+' '+codes.map(c=>REASONS[c].en).join(' ')
 return head+' Evidence score '+composite.score+'/100 (band '+composite.band+', '+composite.bandLabel+'). '+
  'This is an unvalidated baseline built from statement evidence, not a probability of default or a lending decision.'
}
