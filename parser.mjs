import {classify} from './core.mjs'
export function parse(raw){
 const fail=()=>{throw Error('Check the CSV format and limits. Use the sample as a template.')}
 const [header,...lines]=raw.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n')
 if(header!=='date,description,amount'||!lines.length||lines.length>5000||raw.length>1048576)fail()
 return lines.map(line=>{
  const [date,description,amount,...extra]=line.split(',')
  if(extra.length||!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||
   !/^[a-zA-Zก-๙ ]{1,60}$/u.test(description||'')||!description.trim()||!/^-?(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(amount)||!Number(amount))fail()
  const desc=description.trim().toUpperCase(), cents=Math.round(Number(amount)*100)
  const [label,confidence,reason]=classify({desc,cents})
  return {date,cents,desc:desc.replace(/[^ ]+/g,w=>['QR','SALE','MARKET','SELF','OWN','ACCOUNT','TRANSFER','REFUND','REVERSAL','MERCHANT','PROMPTPAY','รับเงิน','คืนเงิน','โอนเอง'].includes(w)?w:'•••'),label,original:label,confidence,reason}
 })
}
