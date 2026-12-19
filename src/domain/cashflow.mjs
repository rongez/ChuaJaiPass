// Cash flow views for the charts: where money came from, where it went, and weekly buys vs sells.
// Runs in the browser and in Node. No I/O. Duplicates (label 9) are never counted.
import {label} from './classifier.mjs'

// Groups in fixed order. A group keeps its key (and chart colour) in both directions.
export const GROUPS=Object.freeze({
 in:[['sale','Sales',[0,1]],['capital','Capital in',[10]],['own','Own transfer',[2]],['refund','Refund',[3]],['other','Other',[5,6,7]],['review','Needs review',[8]]],
 out:[['stock','Buy stock',[4]],['own','Own transfer',[2]],['personal','Personal',[5]],['debt','Debt payment',[6]],['refund','Refund',[3]],['other','Other',[7,0,1,10]],['review','Needs review',[8]]]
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
