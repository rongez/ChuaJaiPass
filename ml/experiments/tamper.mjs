// How often do the payment-pattern checks mark honest made-up vendors, and how often do they catch invented payments?
// 24 synthetic vendors (V28-V39 in both files). Uses the app's own labels. File checks are tested in the browser with
// tests/fixtures/make-statement.mjs. Run: node ml/experiments/tamper.mjs
import {classify,label} from '../../src/domain/classifier.mjs'
import {checkRows} from '../../src/domain/integrity.mjs'
import {load,rowsOf} from './vendors.mjs'
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647
const month=r=>r.date.slice(0,7),usual=x=>{const a=x.filter(r=>r.cents>0).map(r=>r.cents).sort((p,q)=>p-q);return a[a.length>>1]}
const pad=n=>String(n).padStart(2,'0')
const CASES={
 'honest':x=>x,
 'last month copied from the one before':x=>{const m=[...new Set(x.map(month))].sort(),a=m.at(-2),b=m.at(-1);return [...x.filter(r=>month(r)!==b),...x.filter(r=>month(r)===a&&r.date.slice(8)<='28').map(r=>({...r,date:b+r.date.slice(7)}))]},
 'own money sent round 6 times':x=>{const days=[...new Set(x.map(r=>r.date))].sort(),total=x.filter(r=>r.cents>0).reduce((s,r)=>s+r.cents,0),each=Math.round(total*.05);return [...x,...[1,2,3,4,5,6].flatMap(i=>{const d=days[Math.floor(i*days.length/7)];return [{date:d,time:'12:00',cents:each+i,masked:'QR SALE',account:'A',channel:'QR'},{date:d,time:'12:30',cents:-each-i,masked:'TRANSFER',account:'A',channel:'TRF'}]})]},
 'one friend pays most of the sales':x=>x.map((r,i)=>r.cents>0&&i%5<3?{...r,sender:'FRIEND'}:r),
 'invented sales, all at the same times':x=>x.map((r,i)=>r.cents>0?{...r,time:['09:00','10:00','11:00','12:00'][i%4]}:r),
 'last month sales times four':x=>{const b=[...new Set(x.map(month))].sort().at(-1);return x.map(r=>r.cents>0&&month(r)===b?{...r,cents:r.cents*4}:r)},
 'every sale raised by half (careful)':x=>x.map(r=>r.cents>0?{...r,cents:Math.round(r.cents*1.5)}:r),
 '100 extra small sales, random times (careful)':x=>{const days=[...new Set(x.map(r=>r.date))],u=usual(x);return [...x,...Array.from({length:100},()=>({date:days[Math.floor(rnd()*days.length)],time:pad(8+Math.floor(rnd()*8))+':'+pad(Math.floor(rnd()*60)),cents:Math.round(u*(.5+rnd())/100)*100,masked:'QR SALE',account:'A',channel:'QR'}))]}
}
const vendors=[...load('base.csv','b'),...load('stress.csv','s')]
for(const [name,fn] of Object.entries(CASES)){
 let marked=0,looped=0,counted=0;const by={}
 for(const [,raw] of vendors){const x=fn(rowsOf(raw,.3)).map(r=>({...r})).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));classify(x)
  if(name.startsWith('own money'))for(const r of x)if(r.time==='12:00'&&r.masked==='QR SALE'&&x.some(o=>o.cents===-r.cents&&o.date===r.date)){looped++;if(label(r)<2)counted++}
  const f=checkRows(x,{now:new Date('2099-01-01')});if(f.length)marked++;for(const g of f)by[g.code]=(by[g.code]||0)+1}
 console.log(name.padEnd(46),marked+' of '+vendors.length+' marked',JSON.stringify(by)+(looped?' · '+counted+' of '+looped+' round-trip deposits were counted as sales at all':''))
}
