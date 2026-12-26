// Public entry point: from a monthly evidence summary to a routed outcome.
// summary: output of evidence() in src/pipeline/evidence (months with sales, kept, debt in satang; pending; history).
import {retentionSignal,stabilitySignal,evidenceSignal,affordabilitySignal,aggregate} from './signals.mjs'
import {makeDecision} from './decision.mjs'
export {REASONS,explain} from './reasons.mjs'
export * from './signals.mjs'
export * from './decision.mjs'

export function consecutiveMonths(months){
 const serial=months.map(m=>Number(m.key.slice(0,4))*12+Number(m.key.slice(5)))
 let best=serial.length?1:0,run=best
 for(let i=1;i<serial.length;i++){run=serial[i]===serial[i-1]+1?run+1:1;best=Math.max(best,run)}
 return best
}

export function assess(summary,{lines,skipped=0,verified=false,request=null,now,retentionFull,integrity}={}){
 const months=summary.months.map(m=>({key:m.key,sales:m.sales,kept:m.kept,debt:m.debt||0}))
 const signals=[retentionSignal(months,retentionFull),stabilitySignal(months),evidenceSignal(lines),affordabilitySignal(months,request)]
 const composite=aggregate(signals)
 const gates={skipped,pending:summary.pending,sales:summary.sales,consecutiveMonths:consecutiveMonths(months),verified,integrity}
 return {composite,decision:makeDecision(composite,gates,now?{now}:{})}
}
export * from './loan.mjs'
