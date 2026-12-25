// Module signals for the decision engine. Each builder takes plain numbers, never rows or text,
// and returns {module, available, risk (0..1, higher = weaker evidence), band, flags, detail}.
//
// Layout adapted from 04_decision_engine/signal_aggregator.py of AI-Credit-Intelligence-System
// by Hiral Sarkar (MIT License): one builder per module, then a weighted aggregate that leaves out
// any module it cannot compute instead of inventing a value. See THIRD_PARTY_NOTICES.md.
// The risk formulas are ChuaJai's own UNVALIDATED BASELINE (see src/config/policy.mjs).
import {SIGNAL_WEIGHTS,RETENTION,STABILITY,EVIDENCE,AFFORDABILITY,RISK_BANDS,SCORE_STATUS} from '../config/policy.mjs'

const clamp=v=>Math.min(1,Math.max(0,v))
const round=(v,d=4)=>v==null?null:Number(v.toFixed(d))
const finite=(v,name)=>{if(typeof v!=='number'||!Number.isFinite(v))throw new TypeError(name+' must be a finite number');return v}
const median=xs=>{if(!xs.length)return 0;const a=[...xs].sort((x,y)=>x-y),n=a.length;return (a[n>>1]+a[(n-1)>>1])/2}

export function riskBand(risk){
 finite(risk,'risk')
 return RISK_BANDS.find(b=>risk<b.max)
}
const result=(module,risk,flags,detail)=>({module,available:risk!=null,risk:round(risk),band:risk==null?null:riskBand(risk).band,flags,detail})

// months: [{key:'YYYY-MM', sales, kept, debt}] in satang, oldest first.
function checkMonths(months){
 if(!Array.isArray(months))throw new TypeError('months must be an array')
 for(const m of months){
  if(!/^\d{4}-\d{2}$/.test(m?.key))throw new TypeError('month key must be YYYY-MM')
  finite(m.sales,'sales');finite(m.kept,'kept')
 }
}

// Module A · cash retention: the share of sales the seller keeps after outflows.
// full: the kept share that scores zero risk. A lender may pass a benchmark for the business type (fairness check,
// ml/experiments/fairness.mjs). The default is the same for everyone.
export function retentionSignal(months,full=RETENTION.full){
 checkMonths(months)
 if(!(finite(full,'full')>0&&full<=1))throw new RangeError('full must be above 0 and at most 1')
 const sales=months.reduce((s,m)=>s+m.sales,0),kept=months.reduce((s,m)=>s+m.kept,0)
 if(sales<=0)return result('retention',null,[],{sales,kept,ratio:null})
 const ratio=kept/sales
 return result('retention',clamp(1-ratio/full),[],{sales,kept,ratio:round(ratio)})
}

// Module B · stability: how much monthly sales move, plus sharp-drop and empty-month flags.
export function stabilitySignal(months){
 checkMonths(months)
 if(months.length<2)return result('stability',null,[],{months:months.length})
 const s=months.map(m=>m.sales),mean=s.reduce((a,b)=>a+b,0)/s.length
 if(mean<=0)return result('stability',null,['zero_sales_month'],{months:months.length})
 const sd=Math.sqrt(s.reduce((a,v)=>a+(v-mean)**2,0)/s.length),cv=sd/mean
 const flags=[]
 if(s.some(v=>v<=0))flags.push('zero_sales_month')
 const earlier=median(s.slice(0,-1))
 if(earlier>0&&s.at(-1)<STABILITY.sharpDropShare*earlier)flags.push('sharp_drop')
 return result('stability',clamp(cv/STABILITY.cvMax),flags,{months:months.length,cv:round(cv),latestVsEarlier:earlier>0?round(s.at(-1)/earlier):null})
}

// Module C · evidence quality: how much of the statement is unresolved, unfamiliar to the model or corrected.
// lines: {total, review, unfamiliar, corrected} counts.
export function evidenceSignal(lines){
 const {total,review=0,unfamiliar=0,corrected=0}=lines||{}
 finite(total,'total');[review,unfamiliar,corrected].forEach((v,i)=>finite(v,['review','unfamiliar','corrected'][i]))
 if(total<=0)return result('evidence',null,[],{total})
 const share=(EVIDENCE.reviewWeight*review+EVIDENCE.unfamiliarWeight*unfamiliar+EVIDENCE.correctedWeight*corrected)/total
 return result('evidence',clamp(share/EVIDENCE.shareMax),[],{total,review,unfamiliar,corrected,weightedShare:round(share)})
}

// Module D · affordability: requested monthly payment against the payment cap, and debt share of sales.
// request: {monthlyPayment} in satang, or null when the seller has not asked for an amount.
export function affordabilitySignal(months,request){
 checkMonths(months)
 const sales=months.reduce((s,m)=>s+m.sales,0),debt=months.reduce((s,m)=>s+(m.debt||0),0)
 const flags=sales>0&&debt/sales>AFFORDABILITY.debtShareFlag?['high_debt_share']:[]
 const avgKept=months.length?Math.max(0,months.reduce((s,m)=>s+m.kept,0)/months.length):0
 const cap=Math.floor(avgKept*AFFORDABILITY.paymentCapShare)
 const detail={avgKept:Math.round(avgKept),cap,debtShare:sales>0?round(debt/sales):null,payment:null,paymentToCap:null}
 if(request?.monthlyPayment==null)return result('affordability',null,flags,detail)
 const payment=finite(request.monthlyPayment,'monthlyPayment')
 if(payment<=0)throw new RangeError('monthlyPayment must be positive')
 detail.payment=payment
 detail.paymentToCap=cap>0?round(payment/cap):null
 // At or under the cap scores 0; twice the cap or more scores 1.
 return result('affordability',cap>0?clamp(payment/cap-1):1,flags,detail)
}

// Weighted composite of the available modules. Missing modules are dropped and the rest re-weighted.
export function aggregate(signals,weights=SIGNAL_WEIGHTS){
 const used=signals.filter(s=>s.available)
 const total=used.reduce((a,s)=>a+(weights[s.module]??0),0)
 if(!used.length||total<=0)return {available:false,risk:null,band:null,score:null,weights:{},signals,status:SCORE_STATUS}
 const w=Object.fromEntries(used.map(s=>[s.module,round((weights[s.module]??0)/total)]))
 const risk=used.reduce((a,s)=>a+(weights[s.module]??0)*s.risk,0)/total
 const band=riskBand(risk)
 return {available:true,risk:round(risk),band:band.band,bandLabel:band.label,contributions:contributions(used,weights,total),
  // 0..100, higher is stronger evidence. Not a credit score and not a probability.
  score:Math.round(100*(1-risk)),weights:w,signals,
  flags:[...new Set(signals.flatMap(s=>s.flags))],missing:signals.filter(s=>!s.available).map(s=>s.module),status:SCORE_STATUS}
}

// How much each module adds to the composite risk, as points of risk and as a share of it, largest first.
// Adapted from explain_signal_contributions() in 04_decision_engine/explainability.py of
// AI-Credit-Intelligence-System (MIT). See THIRD_PARTY_NOTICES.md.
export const MODULE_NAMES=Object.freeze({
 retention:{en:'Money kept from sales',th:'เงินที่เหลือจากยอดขาย'},
 stability:{en:'Steadiness of monthly sales',th:'ความสม่ำเสมอของยอดขายรายเดือน'},
 evidence:{en:'Quality of the statement evidence',th:'คุณภาพของหลักฐานรายการเดินบัญชี'},
 affordability:{en:'Requested payment against kept cash',th:'ค่างวดที่ขอเทียบกับเงินคงเหลือ'}
})
export function contributions(used,weights=SIGNAL_WEIGHTS,total=used.reduce((a,s)=>a+(weights[s.module]??0),0)){
 const parts=used.map(s=>({module:s.module,weight:round((weights[s.module]??0)/total),risk:s.risk,points:((weights[s.module]??0)/total)*s.risk}))
 const sum=parts.reduce((a,p)=>a+p.points,0)
 return parts.map(p=>({...p,points:round(p.points),share:sum>0?round(p.points/sum):0})).sort((a,b)=>b.points-a.points)
}
