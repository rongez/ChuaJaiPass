// Loads the 24 synthetic holdout vendors (V28-V39 in both files) as app rows with their true category.
import {readFileSync} from 'node:fs'
import {mask} from '../../src/ingest/contract.mjs'
const root=new URL('../../',import.meta.url)
// The generator's "other" mixes several things. Same split as relabel() in ml/own/train.py.
function truth(r){
 if(r.label!=='other')return r.label
 if(r.direction==='CR')return r.channel==='LN'?'loan_in':r.channel==='TRF'?'capital_in':r.channel==='INT'?'interest':'other'
 if(/MAKRO|SUPPLIER|VENDOR SUPPLY/.test(r.description))return 'stock_purchase'
 return /MEA/.test(r.description)?'utilities':'cash_withdrawal'
}
export function load(file,tag){
 const [head,...lines]=readFileSync(new URL('work/'+file,root),'utf8').trim().split(/\r?\n/)
 const h=head.split(','),by=new Map()
 for(const l of lines){
  const r=Object.fromEntries(l.split(',').map((v,i)=>[h[i],v]))
  if(Number(r.vendor_id.slice(1))<28)continue
  const k=tag+r.vendor_id;if(!by.has(k))by.set(k,[]);by.get(k).push(r)
 }
 return by
}
export function rowsOf(raw,KEEP){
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
