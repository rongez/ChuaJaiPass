// Who could the rules treat unfairly? Synthetic twins: the same stall, changed in one way at a time.
// 1) Vulnerable situations: new stall, rainy season, mostly cash, family money in the same account.
// 2) Margin benchmark by business type: does it remove the rate gap between low- and high-margin sellers?
// SYNTHETIC profiles through the real app code. Benchmarks are the profiles' own typical margins, so part 2 shows the
// mechanism works, not that these numbers are right for real shops.
// Usage: node ml/experiments/fairness.mjs   → docs/experiments/fairness.json
import {writeFileSync,mkdirSync} from 'node:fs'
import {classify} from '../../src/domain/classifier.mjs'
import {report} from '../../src/service/report.mjs'
const STALL={name:'Fresh-market stall',days:6.5,ticket:[60,400],margin:.30,times:['06','07','08']}
const TYPES=[STALL,
 {name:'Dessert shop',days:6,ticket:[50,250],margin:.45,times:['13','15','17']},
 {name:'Bar and restaurant',days:5,ticket:[300,2500],margin:.35,times:['19','21','23']},
 {name:'Noodle stall',days:6,ticket:[50,120],margin:.40,times:['11','12','18']}]
function make(t,{days=122,perDay=25,seed=11,season=()=>1,visible=1,family=0}={}){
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
function run(rows,opt={}){
 classify(rows);for(const r of rows)r.checked=true
 const x=report(rows,{verified:true,...opt}),o=x.offer
 return {outcome:x.decision.decision,score:x.composite.score,rate:o.available?o.apr:null,amount:o.available?o.amount/100:0,reason:o.reason??null,
  sales:Math.round(x.summary.sales/x.summary.months.length/100)}
}
const SEEDS=[11,112,213,314,415]
const mid=(f)=>{const v=SEEDS.map(f),m=k=>{const a=v.map(z=>z[k]??0).sort((p,q)=>p-q);return a[2]};return {...v[2],outcomes:[...new Set(v.map(z=>z.outcome))],score:m('score'),rate:m('rate')||null,amount:m('amount'),sales:m('sales')}}
const situations={
 'Steady stall (reference)':{},
 'New stall, 2 months of history':{days:61},
 'Rainy season: sales down 40% for 2 months':{season:m=>m===9||m===10?.6:1},
 'Mostly cash: 30% of sales by QR':{visible:.3},
 'Family money in the same account':{family:.5}}
const vulnerable=Object.fromEntries(Object.entries(situations).map(([k,o])=>[k,mid(seed=>run(make(STALL,{...o,seed})))]))
const benchmark=Object.fromEntries(TYPES.map(t=>[t.name,{margin:t.margin,
 same_rule_for_all:mid(seed=>run(make(t,{seed}))),
 own_benchmark:mid(seed=>run(make(t,{seed}),{retentionFull:t.margin}))}]))
const out=new URL('../../docs/experiments/',import.meta.url);mkdirSync(out,{recursive:true})
writeFileSync(new URL('fairness.json',out),JSON.stringify({generated:new Date().toISOString().slice(0,10),synthetic:true,seeds:SEEDS.length,vulnerable,benchmark},null,1)+'\n')
console.table(vulnerable);console.table(Object.fromEntries(Object.entries(benchmark).map(([k,v])=>[k,{score:v.same_rule_for_all.score,rate:v.same_rule_for_all.rate,amount:v.same_rule_for_all.amount,score2:v.own_benchmark.score,rate2:v.own_benchmark.rate,amount2:v.own_benchmark.amount}])))
