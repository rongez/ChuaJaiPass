// One call from classified statement lines to everything a seller or an API client sees:
// income evidence, the evidence score, the indicative loan offer, chart data and the lines that need a choice.
// Shared by the client page (web/client) and the API (src/server/api.mjs). Runs in the browser and in Node. No I/O.
import {label,labels,thaiLabels,CATEGORIES} from '../domain/classifier.mjs'
import {evidence} from '../domain/evidence.mjs'
import {breakdown,byCategory,weekly} from '../domain/cashflow.mjs'
import {integrity} from '../domain/integrity.mjs'
import {assess,loanOffer} from '../engine/index.mjs'

export function report(rows,{skipped=0,verified=false,retentionFull,files=[],now}={}){
 const summary=evidence(rows,skipped)
 const lines={total:rows.length,review:rows.filter(r=>label(r)===8).length,unfamiliar:rows.filter(r=>r.coverage!=null&&r.coverage<.5).length,
  corrected:rows.filter(r=>r.override!=null&&r.override!==r.suggested).length}
 const checks=integrity(rows,{files,now})
 const {composite,decision}=assess(summary,{lines,skipped,verified,retentionFull,integrity:checks.level})
 const offer=loanOffer({rows,summary,composite,decision,integrity:checks.level})
 const review=rows.filter(r=>(r.unsure||label(r)===8)&&r.override==null&&!r.checked&&label(r)!==9)
 return {summary,composite,decision,offer,integrity:checks,charts:{breakdown:breakdown(rows),byCategory:byCategory(rows),weekly:weekly(rows)},review}
}

// A line as an outside system should see it: no model internals.
export function publicLine(r){
 const l=label(r)
 return {date:r.date,time:r.time||null,amount:r.cents/100,description:r.masked,category:CATEGORIES[l].train||CATEGORIES[l].kind,
  categoryId:l,categoryName:labels[l],categoryNameTh:thaiLabels[l],needsReview:!!((r.unsure||l===8)&&r.override==null&&!r.checked)}
}
