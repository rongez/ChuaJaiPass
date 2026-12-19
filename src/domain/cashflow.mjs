// Cash flow views for the charts: where money came from, where it went, and weekly buys vs sells.
// Runs in the browser and in Node. No I/O. Duplicates (label 9) are never counted.
import {label,labels} from './classifier.mjs'

// Pie slices in fixed order (at most eight per pie, so the colours stay distinct). A slice keeps its key
// (and colour) in both pies. Every label id appears in exactly one slice per direction; byCategory() has the detail.
export const GROUPS=Object.freeze({
 in:[['sale','Sales',[0,1]],['capital','Capital & loans',[10,11]],['salary','Salary',[12]],['income','Other income',[13,14,15]],['own','Own transfer',[2]],['other','Other',[3,7,4,5,6,16,17,18,19,20,21,22,23,24]],['review','Needs review',[8]]],
 out:[['stock','Buy stock',[4]],['running','Running costs',[16,17,18,19,20,21,22]],['cash','Cash withdrawal',[24]],['debt','Debt payment',[6]],['personal','Personal',[5]],['own','Own transfer',[2]],['other','Other',[3,7,23,0,1,10,11,12,13,14,15]],['review','Needs review',[8]]]
})

// {in:[{key,name,cents,share}], out:[...], totalIn, totalOut}; cents are positive; empty groups dropped.
export function breakdown(rows){
 const out={}
 for(const dir of ['in','out']){
  const list=rows.filter(r=>(dir==='in'?r.cents>0:r.cents<0)&&label(r)!==9)
  const total=list.reduce((s,r)=>s+Math.abs(r.cents),0)
  out[dir]=GROUPS[dir].map(([key,name,ids])=>{
   const cents=list.filter(r=>ids.includes(label(r))).reduce((s,r)=>s+Math.abs(r.cents),0)
   return {key,name,cents,share:total?cents/total:0}
  }).filter(g=>g.cents>0)
  out[dir==='in'?'totalIn':'totalOut']=total
 }
 return out
}

// Monday of the row's week, YYYY-MM-DD.
export function weekOf(date){
 const d=new Date(date+'T00:00:00Z')
 d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7)
 return d.toISOString().slice(0,10)
}

// [{week, sell, buy}] in date order, every week between the first and last line (empty weeks are 0).
// Sell = money in counted as a sale (labels 0, 1). Buy = money out counted as buying stock (label 4).
export function weekly(rows){
 const map=new Map()
 for(const r of rows){
  const l=label(r),k=weekOf(r.date)
  if(!map.has(k))map.set(k,{week:k,sell:0,buy:0})
  if(r.cents>0&&(l===0||l===1))map.get(k).sell+=r.cents
  if(r.cents<0&&l===4)map.get(k).buy-=r.cents
 }
 if(!map.size)return []
 const keys=[...map.keys()].sort(),out=[]
 for(let d=new Date(keys[0]+'T00:00:00Z');d.toISOString().slice(0,10)<=keys.at(-1);d.setUTCDate(d.getUTCDate()+7)){
  const k=d.toISOString().slice(0,10);out.push(map.get(k)||{week:k,sell:0,buy:0})
 }
 return out
}

// Every category with money in it, largest first: {in:[{id,name,cents,share}], out:[...]}. Duplicates excluded.
export function byCategory(rows){
 const out={in:new Map(),out:new Map()}
 for(const r of rows){
  const l=label(r)
  if(l===9||!r.cents)continue
  const m=out[r.cents>0?'in':'out']
  m.set(l,(m.get(l)||0)+Math.abs(r.cents))
 }
 const list=m=>{const total=[...m.values()].reduce((a,b)=>a+b,0);return [...m].map(([id,cents])=>({id,name:labels[id],cents,share:total?cents/total:0})).sort((a,b)=>b.cents-a.cents)}
 return {in:list(out.in),out:list(out.out)}
}
