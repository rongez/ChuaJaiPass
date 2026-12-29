// Who could the rules treat unfairly? Synthetic twins: the same stall, changed in one way at a time.
// 1) Vulnerable situations: new stall, rainy season, mostly cash, family money in the same account.
// 2) Margin benchmark by business type: does it remove the rate gap between low- and high-margin sellers?
// SYNTHETIC profiles through the real app code. Benchmarks are the profiles' own typical margins, so part 2 shows the
// mechanism works, not that these numbers are right for real shops.
// Usage: node ml/experiments/fairness.mjs   → docs/experiments/fairness.json
import {writeFileSync,mkdirSync} from 'node:fs'
import {STALL,TYPES,make,run} from './fairness-lib.mjs'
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
