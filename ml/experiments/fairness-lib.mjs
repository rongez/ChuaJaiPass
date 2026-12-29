// Synthetic shop profiles shared by fairness.mjs and fairness-weak.mjs. SYNTHETIC only.
import {classify} from '../../src/domain/classifier.mjs'
import {report} from '../../src/service/report.mjs'
export const STALL={name:'Fresh-market stall',days:6.5,ticket:[60,400],margin:.30,times:['06','07','08']}
export const TYPES=[STALL,
 {name:'Dessert shop',days:6,ticket:[50,250],margin:.45,times:['13','15','17']},
 {name:'Bar and restaurant',days:5,ticket:[300,2500],margin:.35,times:['19','21','23']},
 {name:'Noodle stall',days:6,ticket:[50,120],margin:.40,times:['11','12','18']}]
export function make(t,{days=122,perDay=25,seed=11,season=()=>1,visible=1,family=0}={}){
 let x=seed;const rnd=()=>(x=(x*16807)%2147483647)/2147483647,rows=[]
 for(let d=0;d<days;d++){
  const day=new Date(Date.UTC(2026,7,1)+d*864e5),date=day.toISOString().slice(0,10)
  if(rnd()>t.days/7)continue
  let sales=0;const n=Math.max(1,Math.round(perDay*season(day.getUTCMonth()+1)*(.7+.6*rnd())))
  for(let k=0;k<n;k++){
   const c=Math.round((t.ticket[0]+rnd()*(t.ticket[1]-t.ticket[0]))*100);sales+=c
   if(rnd()<visible)rows.push({date,time:t.times[k%3]+':'+String(10+k%50).padStart(2,'0'),cents:c,masked:'QR PROMPTPAY IN',channel:'QRM',account:'A'})
  }
  // The seller pays suppliers from the account up to what is there: with mostly cash sales, most stock is bought in cash too.
  rows.push({date,time:'05:30',cents:-Math.round(sales*(1-t.margin)*(visible<1?visible+.1:1)*(.85+.3*rnd())),masked:'TRANSFER OUT',channel:'UNKNOWN',account:'A'})
  if(family&&rnd()<family)rows.push({date,time:'20:15',cents:(200+Math.floor(rnd()*8)*100)*100,masked:'TRANSFER FROM',channel:'UNKNOWN',account:'A',sender:'F1'})
 }
 return rows
}
export function run(rows,opt={}){
 classify(rows);for(const r of rows)r.checked=true
 const x=report(rows,{verified:true,...opt}),o=x.offer
 return {outcome:x.decision.decision,score:x.composite.score,rate:o.available?o.apr:null,amount:o.available?o.amount/100:0,reason:o.reason??null,
  sales:Math.round(x.summary.sales/x.summary.months.length/100)}
}
