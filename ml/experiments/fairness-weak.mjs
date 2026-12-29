// Can the margin benchmark still notice a vendor who does worse than others in the same business?
// Two business types, each with its usual margin and with a weaker one; 30 synthetic vendors per case, real app code.
// Usage: node ml/experiments/fairness-weak.mjs   → docs/experiments/fairness-weak.json
import {writeFileSync} from 'node:fs'
import {make,run,TYPES} from './fairness-lib.mjs'
const SEEDS=Array.from({length:30},(_,i)=>1000+i*137)
const count=a=>a.reduce((o,x)=>(o[x]=(o[x]||0)+1,o),{})
const type=n=>TYPES.find(t=>t.name===n)
const cases=[['Dessert shop',.45],['Dessert shop',.27],['Fresh-market stall',.30],['Fresh-market stall',.24]].map(([name,keeps])=>{
 const t=type(name),rates=opt=>count(SEEDS.map(seed=>run(make({...t,margin:keeps},{seed}),opt).rate))
 return {name,usualMargin:t.margin,keeps,ratesSameRule:rates({}),ratesOwnBenchmark:rates({retentionFull:t.margin})}
})
writeFileSync(new URL('../../docs/experiments/fairness-weak.json',import.meta.url),JSON.stringify({generated:new Date().toISOString().slice(0,10),synthetic:true,vendorsPerCase:SEEDS.length,cases},null,1)+'\n')
console.log(JSON.stringify(cases,null,1))
