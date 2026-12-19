// One entry point for every statement source: adapt → validate against the contract → assign account,
// sender aliases and duplicate flags. The UI and any future API call this instead of handling rows directly.
import {validate,LIMITS} from './contract.mjs'
import {fromPdfRows} from './adapters/pdf.mjs'
import {fromCSV} from './adapters/csv.mjs'
import {fromYourData} from './adapters/yourdata.mjs'
import {fromApi} from './adapters/api.mjs'
export {validate,mask,CHANNELS,SOURCES,LIMITS} from './contract.mjs'
export {parseCSV} from './csv.mjs'
export const ADAPTERS=Object.freeze({pdf:fromPdfRows,csv:fromCSV,yourdata:fromYourData,api:fromApi})

const key=r=>[r.account,r.date,r.time,r.cents,r.masked].join('|')

// raw: whatever the adapter for `kind` accepts. existing: rows already in the review.
// senders: Map from source reference to alias, shared across files so P01 stays P01.
export function ingest(kind,raw,{account='A',existing=[],senders=new Map()}={}){
 const adapt=ADAPTERS[kind]
 if(!adapt)throw new Error('Unknown source '+kind)
 const candidates=adapt(raw)
 if(existing.length+candidates.length>LIMITS.maxRows)throw new RangeError('Combined review exceeds '+LIMITS.maxRows.toLocaleString('en-US')+' rows.')
 const prior=new Set(existing.map(key)),rows=[],rejected=[]
 candidates.forEach((c,index)=>{
  const r={...c,account}
  const errors=validate(r)
  if(errors.length){rejected.push({index,errors});return}
  if(prior.has(key(r)))r.duplicate=true
  if(r.senderRef){
   if(!senders.has(r.senderRef))senders.set(r.senderRef,'P'+String(senders.size+1).padStart(2,'0'))
   r.sender=senders.get(r.senderRef)
  }
  delete r.senderRef
  rows.push(r)
 })
 return {rows,rejected}
}
