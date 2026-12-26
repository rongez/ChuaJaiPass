// Do opening hours and the usual sale help? 24 synthetic vendors the model never saw, six months each, through the real app code.
// SYNTHETIC: we also wrote the hours of the made-up sales (05:00 to 18:00), so gains here are an upper bound.
// "After checks" is the worst case: the seller answers single questions correctly but accepts the whole group without looking.
// Real lines (owner's Mac only): counts of questions, no line is printed or stored. They hold no non-sale credit, so they can
// only show false alarms. Usage: node ml/experiments/shop.mjs → docs/experiments/shop.json
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {classify,label,useModel,CATEGORIES} from '../../src/domain/classifier.mjs'
import shipped from '../model.mjs'
import {learnShop,isOpen} from '../../src/domain/shop.mjs'
import {report} from '../../src/service/report.mjs'
import {load,rowsOf} from './vendors.mjs'
const root=new URL('../../',import.meta.url),holdout=JSON.parse(readFileSync(new URL('work/experiments/holdout-model.json',root)))
const idOf=t=>CATEGORIES.find(c=>c.train===t&&c.id!==0).id,kind=r=>CATEGORIES[label(r)].kind
const mid=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n?(s[n>>1]+s[(n-1)>>1])/2:0},r4=v=>Number(v.toFixed(4))
const vendors=[...load('base.csv','b'),...load('stress.csv','s')].map(([,raw])=>rowsOf(raw,.35))
const noHours=s=>({...s,open:0,close:0}) // open all day: only the usual sale is left
const ARMS={'Today: no shop details':()=>null,'Usual sale only':r=>noHours(learnShop(r)),'Hours and usual sale, read from the statement':learnShop,
 'Hours and usual sale, given by the seller (05:00 to 18:00)':r=>({...learnShop(r),open:5,close:18})}
useModel(holdout)
const out={generated:new Date().toISOString().slice(0,10),synthetic:true,vendors:vendors.length,arms:{}}
for(const [name,shopOf] of Object.entries(ARMS)){
 const v=vendors.map(base=>{
  const rows=base.map(r=>({...r})),truth=base.map(r=>({...r}));classify(truth);for(const r of truth)r.override=idOf(r.truth)
  classify(rows,new Set(),shopOf(rows))
  const months=new Set(rows.map(r=>r.date.slice(0,7))).size,asked=rows.filter(r=>r.unsure&&!r.fits),group=rows.filter(r=>r.fits),bad=rows.filter(r=>r.cents>0&&r.truth!=='sale'&&kind(r)==='sale')
  const share=()=>{let all=0,wrong=0;for(const r of rows)if(r.cents>0&&kind(r)==='sale'){all+=r.cents;if(r.truth!=='sale')wrong+=r.cents}return wrong/all}
  const before=share();for(const r of asked)r.override=idOf(r.truth)
  const after=share();for(const r of [...rows,...truth])r.checked=true
  const a=report(truth,{verified:true}).offer,b=report(rows,{verified:true}).offer
  return {asked:asked.length/months,group:group.length/months,bad:bad.length,caught:bad.filter(r=>r.unsure&&!r.fits).length,badValue:bad.reduce((s,r)=>s+r.cents,0),caughtValue:bad.filter(r=>r.unsure&&!r.fits).reduce((s,r)=>s+r.cents,0),before,after,loan:a.available?((b.available?b.amount:0)-a.amount)/a.amount:null}
 })
 const sum=k=>v.reduce((s,x)=>s+x[k],0),loans=v.map(x=>x.loan).filter(x=>x!=null)
 out.arms[name]={questionsPerMonth:Number(mid(v.map(x=>x.asked)).toFixed(1)),paymentsInTheGroupPerMonth:Number(mid(v.map(x=>x.group)).toFixed(1)),nonSalesReadAsSales:sum('bad'),ofThoseAsked:sum('caught'),ofThatMoneyAsked:r4(sum('caughtValue')/sum('badValue')),
  falseSaleValueBeforeChecks:r4(mid(v.map(x=>x.before))),falseSaleValueAfterChecks:r4(mid(v.map(x=>x.after))),worstAfterChecks:r4(Math.max(...v.map(x=>x.after))),
  loanTooHighAfterChecksMedian:r4(mid(loans)),loanTooHighAfterChecksWorst:r4(Math.max(...loans))}
}
// The question Tum asked: 20,000 baht at 04:00 for a shop open 08:00 to 16:00, plus variations.
useModel(shipped)
const day=Array.from({length:60},(_,i)=>({date:'2026-11-'+String(i%28+1).padStart(2,'0'),time:String(8+i%8).padStart(2,'0')+':15',cents:10000,masked:'QR PAYMENT',account:'A',channel:'UNKNOWN'}))
out.examples=[[20000,'04:00'],[20000,'12:00'],[2000,'04:00'],[2000,'12:00'],[120,'04:00'],[120,'12:00']].map(([baht,time])=>{
 const one=shop=>{const r={date:'2026-11-29',time,cents:baht*100,masked:'TRANSFER FROM',account:'A',channel:'UNKNOWN'};classify([...day.map(x=>({...x})),r],new Set(),shop);return CATEGORIES[label(r)].en+(r.fits?', in the group':r.unsure?', ask':'')}
 return {baht,time,today:one(null),withShop:one({business:'food',open:8,close:16,usual:100})}
})
const real=new URL('real/work/labels/app-labels.csv',root)
if(existsSync(real)){
 const [h,...ls]=readFileSync(real,'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(l=>[...l.matchAll(/("([^"]|"")*"|[^,]*)(,|$)/g)].map(m=>m[1].replace(/^"|"$/g,'').replaceAll('""','"')))
 const by=new Map();for(const l of ls){const r=Object.fromEntries(h.map((k,i)=>[k,l[i]]));const k=r.source||'one';if(!by.has(k))by.set(k,[]);by.get(k).push({date:r.date,time:r.time,cents:Math.round(Number(r.amount)*100),masked:r.description,account:'A',channel:'UNKNOWN',truth:r.label})}
 const all=[...by.values()].flat(),sales=all.filter(r=>r.cents>0),learned=learnShop(all)
 const n=shop=>{const x=all.map(r=>({...r}));classify(x,new Set(),shop);return {asked:x.filter(r=>r.unsure&&!r.fits).length,inTheGroup:x.filter(r=>r.fits).length}}
 out.real={lines:all.length,withTime:all.filter(r=>r.time).length,credits:sales.length,creditsThatAreSales:sales.filter(r=>r.truth==='sale').length,
  outsideDaytime8to16:sales.filter(r=>isOpen(r.time,{open:8,close:16})===false).length,outsideLearnedHours:sales.filter(r=>isOpen(r.time,learned)===false).length,
  questionsToday:n(null),questionsWithLearnedShop:n(learned),questionsIfWronglyDaytime:n({...learned,open:8,close:16})}
}
writeFileSync(new URL('docs/experiments/shop.json',root),JSON.stringify(out,null,1)+'\n');console.log(JSON.stringify(out,null,1))
