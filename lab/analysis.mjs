import {predict} from './model.mjs'
import weights from './weights.mjs'
export function parseLines(lines){
 const rows=[],seen=new Set()
 let skipped=0
 for(const line of lines){
  const match=line.trim().match(/^(\d{4}-\d\d-\d\d|\d\d\/\d\d\/\d{4})\s+(.{1,150}?)\s+([+-]?(?:\d{1,8}|\d{1,2}(?:,\d{3}){1,2}|\d{3},\d{3})\.\d\d)$/)
  if(!match){if(/\d/.test(line)&&!/SYNTHETIC STATEMENT/.test(line))skipped++;continue}
  const [,raw,text,n]=match
  const date=raw.split('/').reverse().join('-')
  const cents=Math.round(Number(n.replaceAll(',',''))*100)
  if(!/^20/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||!cents||/\d[,.]\d\d\b/.test(text)){skipped++;continue}
  const prediction=predict(weights,text,cents)
  const key=date+' '+text+' '+cents
  rows.push({date,cents,...prediction,initial:prediction.label,duplicate:seen.has(key)})
  seen.add(key)
 }
 if(!rows.length||rows.length>1500)throw Error('No supported rows or over 1,500 entries. Use a text PDF with date, description and one signed amount. Scans require OCR.')
 return {rows,skipped}
}
export function analyse(rows){
 const map=new Map()
 for(const r of rows){
  const key=r.date.slice(0,7)
  if(!map.has(key))map.set(key,Array(7).fill(0))
  map.get(key)[r.label]+=r.cents
 }
 const months=[...map.keys()].sort().map(key=>{
  const [sales,transfer,refund,cost,personal,debt]=map.get(key)
  const profit=sales+Math.min(0,refund)+cost
  return {key,sales,cost:-cost,refund:-Math.min(0,refund),personal:-personal,debt:-debt,profit,free:profit+personal+debt}
 })
 if(!months.length)return {months,criteria:[],index:0,floor:0,complete:false}
 const mean=k=>months.reduce((s,m)=>s+m[k],0)/months.length
 const floor=Math.min(...months.map(m=>m.free))
 const ratio=(a,b)=>b>0?Math.min(1,Math.max(0,a/b)):0
 const criteria=[
  ['Sales stability',30,ratio(Math.min(...months.map(m=>m.sales)),mean('sales')),'Lowest monthly sales ÷ mean sales'],
  ['Operating margin',30,ratio(mean('profit'),mean('sales')),'Operating surplus ÷ sales'],
  ['Retained cash',25,ratio(mean('free'),mean('profit')),'Free cash ÷ operating surplus'],
  ['Positive months',15,months.filter(m=>m.free>0).length/months.length,'Months with positive free cash ÷ observed months']
 ]
 const index=criteria.reduce((s,[,w,value])=>s+w*value,0)
 const serial=months.map(m=>Number(m.key.slice(0,4))*12+Number(m.key.slice(5)))
 return {months,criteria,index,floor,complete:months.length>=3&&serial.at(-1)-serial[0]+1===months.length}
}
export function scenario(floor,share,rate,n,request){
 const budget=Math.max(0,floor)*share/100
 const r=rate/1200
 const factor=r?-Math.expm1(-n*Math.log1p(r))/r:n
 const ceiling=Math.floor(budget*factor/100)*100
 const payment=request/factor
 return {budget,ceiling,payment,interest:Math.max(0,payment*n-request)}
}
