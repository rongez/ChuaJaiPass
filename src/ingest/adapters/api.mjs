// API transactions → contract shape. The simple format a bank app or a LINE OA backend sends:
//   {date:'2026-11-03', time?:'08:15', amount:1250.5 (signed THB: + in, − out), description:'QR PROMPTPAY IN',
//    channel?:'QRM'|'PP'|'TRF'|…, counterparty?:'opaque id for the sender, hashed or masked by the caller'}
import {mask,CHANNELS} from '../contract.mjs'
export function fromApi(list){
 if(!Array.isArray(list))throw new TypeError('Expected transactions: [...]')
 return list.map(t=>{
  const amount=Number(t?.amount)
  const channel=String(t?.channel||'UNKNOWN').toUpperCase()
  return {date:String(t?.date??''),time:t?.time?String(t.time).slice(0,5):'',cents:Number.isFinite(amount)?Math.round(amount*100):NaN,
   masked:mask(t?.description||'Bank transaction'),channel:CHANNELS.includes(channel)?channel:'UNKNOWN',
   senderRef:amount>0&&t?.counterparty?String(t.counterparty).slice(0,40):undefined,source:'api'} // senderRef only groups repeat senders; never returned
 })
}
