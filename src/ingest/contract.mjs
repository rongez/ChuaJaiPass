// The statement transaction contract. Every source (PDF today; CSV, Thailand's "Your Data" / bank APIs later)
// must produce rows in this shape before classification. Validation is strict so a new source cannot
// quietly feed bad rows into the classifier, the engine or the audit record.
//
// Idea of explicit data contracts with tests from AI-Credit-Intelligence-System (MIT, tests/test_data_contracts.py).
//
// Transaction {
//   date      'YYYY-MM-DD', 2000-2099, a real calendar date
//   time      '' or 'HH:MM' (24h)
//   cents     non-zero integer, signed (credit > 0, debit < 0), |cents| < 10^10
//   masked    1-120 chars, description with long digit runs removed (no account numbers)
//   account   one capital letter, the seller's own account label
//   channel   one of CHANNELS
//   senderRef optional, the source's masked counterparty reference (becomes an alias like P01)
//   balance   optional integer, balance after the payment, only used by the statement checks
//   source    'pdf' | 'csv' | 'yourdata' | 'api'
// }
export const CHANNELS=Object.freeze(['QRM','QR','PP','TRF','REV','BILL','INT','LN','UNKNOWN'])
export const SOURCES=Object.freeze(['pdf','csv','yourdata','api'])
export const LIMITS=Object.freeze({maxRows:5000,maxText:120,maxCents:1e10})

export function validDate(d){
 if(typeof d!=='string'||!/^20\d\d-\d\d-\d\d$/.test(d))return false
 const t=Date.parse(d+'T00:00:00Z')
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d
}

// Removes runs of 4+ digits (account, card and reference numbers) and collapses spaces.
export function mask(text){
 return String(text??'').replace(/[0-9xX*]{4,}/g,'#').replace(/\s+/g,' ').trim().slice(0,LIMITS.maxText)
}

// Optional balance after a payment, in satang. Missing or unreadable values are left out.
export function balanceOf(v){
 const n=v==null||String(v).trim()===''?NaN:Number(v)
 return Number.isFinite(n)?{balance:Math.round(n*100)}:{}
}

export function validate(t){
 const errors=[]
 if(!t||typeof t!=='object')return ['not an object']
 if(!validDate(t.date))errors.push('date')
 if(t.time!==''&&!(typeof t.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)))errors.push('time')
 if(!Number.isInteger(t.cents)||t.cents===0||Math.abs(t.cents)>=LIMITS.maxCents)errors.push('cents')
 if(typeof t.masked!=='string'||!t.masked.length||t.masked.length>LIMITS.maxText||/\d{6,}/.test(t.masked))errors.push('masked')
 if(typeof t.account!=='string'||!/^[A-Z]$/.test(t.account))errors.push('account')
 if(!CHANNELS.includes(t.channel))errors.push('channel')
 if(t.senderRef!=null&&(typeof t.senderRef!=='string'||t.senderRef.length>40))errors.push('senderRef')
 if(!SOURCES.includes(t.source))errors.push('source')
 return errors
}
