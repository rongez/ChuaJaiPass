// What a labelling error costs the business: from statement lines to the loan estimate.
// 24 made-up vendors the model never saw (V28-V39 in both synthetic files), six months each, run through the real app
// code: rules → model → default → evidence → loan estimate. The holdout model is trained on V00-V27 only
// (ml/experiments/compare.py writes it). SYNTHETIC: this measures error propagation, not real-world accuracy.
//
// Channel codes are hidden, because most PDF statements do not carry them. Money out is scaled so each vendor keeps
// 35% of sales, with 30% and 45% as a check (the generator's own spending leaves almost no surplus, so no loan could be estimated).
//
// Usage: node ml/experiments/pipeline.mjs   → docs/experiments/pipeline.json
//        node ml/experiments/pipeline.mjs --export   → work/experiments/flagged.json, the lines the app would ask about,
//        for llm.py part C. Each llm-flagged-<model>.json it leaves behind then becomes an extra arm: a local language model
//        answers the checks and nobody else does.
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {classify,label,useModel,CATEGORIES} from '../../src/domain/classifier.mjs'
import {report} from '../../src/service/report.mjs'
import {mask} from '../../src/ingest/contract.mjs'
const root=new URL('../../',import.meta.url)
const holdout=JSON.parse(readFileSync(new URL('work/experiments/holdout-model.json',root)))
const KEEPS=[0.35,0.30,0.45] // the first is the main case, the others test how much the result depends on it
const idOf=train=>CATEGORIES.find(c=>c.train===train&&c.id!==0).id
const kindOf=r=>CATEGORIES[label(r)].kind
// The generator's "other" mixes several things. Same split as relabel() in ml/own/train.py.
function truth(r){
 if(r.label!=='other')return r.label
 if(r.direction==='CR')return r.channel==='LN'?'loan_in':r.channel==='TRF'?'capital_in':r.channel==='INT'?'interest':'other'
 if(/MAKRO|SUPPLIER|VENDOR SUPPLY/.test(r.description))return 'stock_purchase'
 return /MEA/.test(r.description)?'utilities':'cash_withdrawal'
}
function load(file,tag){
 const [head,...lines]=readFileSync(new URL('work/'+file,root),'utf8').trim().split(/\r?\n/)
 const h=head.split(','),by=new Map()
 for(const l of lines){
  const r=Object.fromEntries(l.split(',').map((v,i)=>[h[i],v]))
  if(Number(r.vendor_id.slice(1))<28)continue
  const k=tag+r.vendor_id;if(!by.has(k))by.set(k,[]);by.get(k).push(r)
 }
 return by
}
function rowsOf(raw,KEEP){
 const accounts=[...new Set(raw.map(r=>r.account_id))]
 const rows=raw.map(r=>{
  let text=r.description;if(r.counterparty)text=text.replace(new RegExp(r.counterparty.replace('.','\\.'),'i'),' ')
  const [date,time]=r.timestamp.split('T')
  return {date,time:time.slice(0,5),cents:Math.round(r.amount*100)*(r.direction==='CR'?1:-1),masked:mask(text)||'Bank transaction',
   account:String.fromCharCode(65+accounts.indexOf(r.account_id)),channel:'UNKNOWN',
   sender:r.counterparty&&r.direction==='CR'&&r.counterparty!==r.account_holder?r.counterparty:undefined,
   own:!!r.counterparty&&r.counterparty===r.account_holder,truth:truth(r)}
 })
 const sales=rows.filter(r=>r.truth==='sale').reduce((s,r)=>s+r.cents,0)
 const out=rows.filter(r=>r.cents<0&&r.truth!=='own_transfer'&&r.truth!=='refund_reversal')
 const k=(1-KEEP)*sales/-out.reduce((s,r)=>s+r.cents,0)
 for(const r of out)r.cents=Math.round(r.cents*k)
 return rows
}
const clone=rows=>rows.map(r=>({...r}))
const quant=(a,q)=>{const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*q,l=Math.floor(i);return s[l]+(s[Math.ceil(i)]-s[l])*(i-l)}
const round=(v,d=4)=>Number(v.toFixed(d))
const empty={...holdout,words:{},context:{},weights:holdout.weights.map(()=>[]),idf:[],bias:holdout.bias} // knows no words: the default rule decides
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647
const ARMS={
 'Rules only':{model:empty},
 'Rules + model, nobody checks':{model:holdout},
 'Rules + model, vendor checks flagged lines':{model:holdout,check:1},
 'Rules + model, vendor gets 1 in 5 checks wrong':{model:holdout,check:.8}
}
const keyOf=r=>[r.cents,r.time,r.masked].join('|')
const typical=rows=>{const c=rows.filter(r=>r.cents>0).map(r=>r.cents);return quant(c,.5)/100}
const exporting=process.argv.includes('--export'),lines=new Map()
if(!exporting)for(const f of readdirSync(new URL('work/experiments/',root))){
 const m=/^llm-flagged-(.+)\.json$/.exec(f)
 if(m)ARMS['Rules + model, local LLM answers checks ('+m[1]+')']={model:holdout,answers:JSON.parse(readFileSync(new URL('work/experiments/'+f,root)))}
}
const vendors=[...load('base.csv','b'),...load('stress.csv','s')]
const byKeep={}
for(const KEEP of KEEPS){
const result=byKeep[KEEP]={}
for(const [name,arm] of Object.entries(ARMS)){
 if(KEEP!==KEEPS[0]&&(arm.check===.8||arm.answers||exporting))continue
 useModel(arm.model)
 const v=[]
 for(const [id,raw] of vendors){
  const real=rowsOf(raw,KEEP),guess=clone(real)
  classify(real);for(const r of real)r.override=idOf(r.truth)
  classify(guess)
  const flagged=guess.filter(r=>r.unsure)
  if(exporting&&arm.model===holdout){const t=typical(real);for(const r of flagged)lines.set(keyOf(r),{key:keyOf(r),vendor:id,cents:r.cents,time:r.time,text:r.masked,typical:t,label:r.truth})}
  if(arm.answers)for(const r of flagged){const a=arm.answers[keyOf(r)];if(!a)throw Error('no answer for a flagged line; export and run llm.py again');r.override=idOf(a)}
  if(arm.check)for(const r of flagged)if(rnd()<arm.check)r.override=idOf(r.truth)
  const months=new Set(real.map(r=>r.date.slice(0,7))).size
  let pred=0,wrong=0,trueSales=0
  guess.forEach((r,i)=>{const s=kindOf(r)==='sale'&&r.cents>0;if(s){pred+=r.cents;if(r.truth!=='sale')wrong+=r.cents};if(r.truth==='sale')trueSales+=r.cents})
  for(const r of [...real,...guess])r.checked=true
  const a=report(real,{verified:true}).offer,b=report(guess,{verified:true}).offer
  v.push({id,lines:real.length/months,flagged:flagged.length/months,falseSale:wrong/pred,salesError:(pred-trueSales)/trueSales,
   loanTrue:a.available?a.amount/100:0,loanGuess:b.available?b.amount/100:0,aprTrue:a.apr,aprGuess:b.apr})
 }
 const loans=v.filter(x=>x.loanTrue>0),err=loans.map(x=>(x.loanGuess-x.loanTrue)/x.loanTrue)
 result[name]={vendors:v.length,linesPerMonth:Math.round(quant(v.map(x=>x.lines),.5)),flaggedPerMonth:round(quant(v.map(x=>x.flagged),.5),1),
  falseSaleValue:round(quant(v.map(x=>x.falseSale),.5)),worstFalseSaleValue:round(Math.max(...v.map(x=>x.falseSale))),
  salesError:round(quant(v.map(x=>x.salesError),.5)),worstSalesError:round(Math.max(...v.map(x=>x.salesError))),
  loansCompared:loans.length,loanOverstatedMedian:round(quant(err,.5)),loanOverstatedWorst:round(Math.max(...err)),
  loansMoreThan10pcTooHigh:err.filter(e=>e>.10).length,rateChanged:loans.filter(x=>x.aprTrue!==x.aprGuess).length}
}
}
if(exporting){writeFileSync(new URL('work/experiments/flagged.json',root),JSON.stringify([...lines.values()]));console.log(lines.size,'flagged lines exported');process.exit()}
const result=byKeep[KEEPS[0]]
const out=new URL('docs/experiments/',root);mkdirSync(out,{recursive:true})
writeFileSync(new URL('pipeline.json',out),JSON.stringify({generated:new Date().toISOString().slice(0,10),synthetic:true,keptShare:KEEPS[0],arms:result,sensitivity:Object.fromEntries(KEEPS.slice(1).map(k=>[k,byKeep[k]]))},null,1)+'\n')
console.table(result)
for(const k of KEEPS)console.log('kept',k,Object.entries(byKeep[k]).map(([n,v])=>n+': loan +'+(100*v.loanOverstatedMedian).toFixed(1)+'% ('+v.loansMoreThan10pcTooHigh+'/'+v.loansCompared+' over 10%)').join(' · '))
