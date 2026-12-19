// PROVISIONAL adapter for bank data shared through Thailand's "Your Data" programme or a bank's open API.
// The final field names depend on the published specification; until then this maps the common
// open-banking transaction shape (as in UK Open Banking v3 "Transactions"):
//   {transactions:[{bookingDateTime, amount:{amount, currency}, creditDebitIndicator:'Credit'|'Debit',
//     transactionInformation, proprietaryBankTransactionCode?:{code}, debtorAccount?:{identification}}]}
// Only THB is accepted. Replace the field mapping here when the real specification is available;
// the rest of the app only sees the contract shape.
import {mask,CHANNELS} from '../contract.mjs'
const CODE_TO_CHANNEL={QR_MERCHANT:'QRM',QR:'QR',PROMPTPAY:'PP',TRANSFER:'TRF',REVERSAL:'REV',REFUND:'REV',BILL_PAYMENT:'BILL',INTEREST:'INT',LOAN:'LN'}
export function fromYourData(payload){
 const list=Array.isArray(payload?.transactions)?payload.transactions:Array.isArray(payload?.Data?.Transaction)?payload.Data.Transaction:null
 if(!list)throw new TypeError('Expected {transactions:[...]} or {Data:{Transaction:[...]}}')
 return list.map(t=>{
  const iso=String(t.bookingDateTime||t.BookingDateTime||'')
  // Local Bangkok wall-clock time from an ISO timestamp with offset.
  const local=iso?new Date(Date.parse(iso)+7*3600e3).toISOString():''
  const amt=t.amount||t.Amount||{}
  const value=Number(amt.amount??amt.Amount)
  const sign=String(t.creditDebitIndicator||t.CreditDebitIndicator).toLowerCase()==='debit'?-1:1
  const code=String(t.proprietaryBankTransactionCode?.code||t.ProprietaryBankTransactionCode?.Code||'').toUpperCase()
  const currency=String(amt.currency||amt.Currency||'')
  return {date:local.slice(0,10),time:local.slice(11,16),cents:currency==='THB'&&Number.isFinite(value)?sign*Math.round(Math.abs(value)*100):NaN,
   masked:mask(t.transactionInformation||t.TransactionInformation||code||'Bank transaction'),
   channel:CHANNELS.includes(CODE_TO_CHANNEL[code])?CODE_TO_CHANNEL[code]:'UNKNOWN',
   senderRef:sign>0&&(t.debtorAccount?.identification||t.DebtorAccount?.Identification)?mask(t.debtorAccount?.identification||t.DebtorAccount?.Identification):undefined,
   source:'yourdata'}
 })
}
