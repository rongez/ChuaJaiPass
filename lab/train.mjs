import {train,predict,labels} from './model.mjs'
import {writeFileSync} from 'node:fs'
import {classify} from '../core.mjs'
const sets=[
 ['QR SALE','QR MARKET','PROMPTPAY MERCHANT','รับเงิน QR','QR MERCHANT','QR SHOP'],
 ['SELF TRANSFER','OWN ACCOUNT','SELF QR','โอนเอง','OWN TRANSFER','TRANSFER SELF'],
 ['QR REFUND','REVERSAL','คืนเงิน','PAYMENT REVERSAL','MERCHANT REFUND','REFUND'],
 ['STOCK PURCHASE','STALL RENT','SUPPLIER PAYMENT','ซื้อสินค้า','INVENTORY','PACKAGING'],
 ['HOUSEHOLD','SCHOOL FEES','PERSONAL','ค่าใช้จ่ายส่วนตัว','FAMILY','HOME RENT'],
 ['LOAN PAYMENT','DEBT SERVICE','INSTALLMENT','ชำระหนี้','DEBT PAYMENT','LOAN REPAYMENT'],
 ['BANK TRANSFER','INTEREST','CASH DEPOSIT','ATM','FEE','UNKNOWN']
]
const model=train(sets)
writeFileSync(new URL('weights.mjs',import.meta.url),'export default '+JSON.stringify(model,null,2)+'\n')
const development=[
 ['QR SALE AM','QR SHOP B','PROMPTPAY MERCHANT PAY','RECEIPT'],
 ['OWN QR MOVE','SELF BANK','โอนเอง A','MY SAVINGS'],
 ['QR REVERSAL','คืนเงิน QR','REFUND SHOP','RETURN'],
 ['SUPPLIER STOCK','RENT STALL','PACKAGING GOODS','WHOLESALE'],
 ['SCHOOL FAMILY','PERSONAL SHOP','HOME HOUSEHOLD','TUITION'],
 ['LOAN INSTALLMENT','DEBT REPAYMENT','ชำระหนี้ BANK','FINANCE'],
 ['FEE BANK','CASH ATM','UNKNOWN IN','QR GIFT']
]
const holdout=[
 ['QR MARKET EAST','รับเงิน QR B','PROMPTPAY SHOP','CUSTOMER PAYMENT'],
 ['TRANSFER OWN ACCOUNT','SELF MOVE','OWN FUNDS','INTERNAL'],
 ['REVERSAL CARD','REFUND QR PAY','คืนเงิน SALE','VOID'],
 ['PURCHASE STOCK','INVENTORY SHOP','STALL RENT MAY','GAS'],
 ['FAMILY HOME','SCHOOL FEES MAY','HOUSEHOLD FOOD','LIVING'],
 ['INSTALLMENT MAY','REPAYMENT LOAN','SERVICE DEBT','AUTO PAY'],
 ['QR CREDIT','BANK FEE','DEPOSIT CASH','SALARY']
]
const rows=holdout.flatMap((g,y)=>g.map((text,i)=>({text,y,amount:([3,4,5].includes(y)||y===2&&i===0?-1:1)*(i+1)*100})))
console.log('Synthetic only · 42 training descriptions · 28 held-out descriptions · no borrower outcomes')
for(const [name,fn] of [['Rules',r=>{
 const c=classify({desc:r.text,cents:r.amount})[0]
 return c!==3?c:/STOCK|SUPPLIER/.test(r.text)?3:/PERSONAL/.test(r.text)?4:/LOAN/.test(r.text)?5:6
}],['Multinomial naive Bayes + guards',r=>predict(model,r.text,r.amount).label]]){
 console.log(name,'· precision / recall')
 let macro=0,err=0,sales=0
 for(const r of rows){r.pred=fn(r);if(r.y===0)sales+=r.amount;if((r.pred===0)!==(r.y===0))err+=Math.abs(r.amount)}
 labels.forEach((l,i)=>{
  const pred=rows.filter(r=>r.pred===i),hit=pred.filter(r=>r.y===i).length
  const p=hit/pred.length||0,r=hit/4
  macro+=(2*p*r/(p+r)||0)/labels.length
  console.log(l,p.toFixed(2),r.toFixed(2))
 })
 console.log('Macro-F1',macro.toFixed(3),'· misclassified sales value / true sales',err/sales)
}
