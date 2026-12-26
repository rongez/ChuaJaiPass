// Bank CSV export → contract shape. Required columns: date, description, amount (signed THB).
// Optional: time, channel, sender_ref, balance (after the payment; checked, never shown). Thousands separators in amount are accepted.
import {parseCSV} from '../csv.mjs'
import {mask,balanceOf,CHANNELS} from '../contract.mjs'
export function fromCSV(text){
 return parseCSV(text).map(r=>{
  const amount=Number(String(r.amount??'').replace(/,/g,''))
  const channel=String(r.channel||'UNKNOWN').trim().toUpperCase()
  return {date:String(r.date||'').trim().slice(0,10),time:String(r.time||'').trim().slice(0,5),
   cents:Number.isFinite(amount)?Math.round(amount*100):NaN,masked:mask(r.description),
   channel:CHANNELS.includes(channel)?channel:'UNKNOWN',senderRef:r.sender_ref?mask(r.sender_ref):undefined,source:'csv',...balanceOf(String(r.balance??'').replace(/,/g,''))}
 })
}
