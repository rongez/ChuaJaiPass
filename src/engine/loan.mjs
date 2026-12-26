// Indicative loan offer for a fresh-market seller: amount, yearly rate and repayment plans with a recommendation.
// INDICATIVE ESTIMATE from an unvalidated baseline, NOT a credit decision. Settings: LOAN in src/config/policy.mjs.
// Runs in the browser and in Node. No I/O. Money in satang (1/100 baht) like the rest of the engine.
import {LOAN,GATES} from '../config/policy.mjs'
import {label,CATEGORIES} from '../domain/classifier.mjs'

const quantile=(a,q)=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*q,lo=Math.floor(i);return s[lo]+(s[Math.ceil(i)]-s[lo])*(i-lo)}
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0
const cv=a=>{const m=mean(a);return m>0?Math.sqrt(mean(a.map(v=>(v-m)**2)))/m:Infinity}

// Level payment on a reducing balance: principal, rate per period, number of periods.
export function installment(principal,rate,n){return rate>0?principal*rate/(1-(1+rate)**-n):principal/n}
// Principal that a level payment repays.
export function principalFor(payment,rate,n){return rate>0?payment*(1-(1+rate)**-n)/rate:payment*n}

// Money kept per day, week and month (sales minus everything paid out except own transfers and duplicates),
// plus how many days a week the seller has sales and how steady weekly sales are.
export function cashPattern(rows){
 const sale=r=>{const k=CATEGORIES[label(r)]?.kind;return k==='sale'&&r.cents>0}
 const counted=r=>{const l=label(r);return l!==2&&l!==9}
 const by={day:new Map(),week:new Map(),month:new Map()},saleDays=new Set()
 for(const r of rows){
  if(!counted(r))continue
  const d=new Date(r.date+'T00:00:00Z'),w=new Date(d);w.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7)
  const keys={day:r.date,week:w.toISOString().slice(0,10),month:r.date.slice(0,7)}
  for(const p of ['day','week','month']){
   const v=by[p].get(keys[p])||{sales:0,kept:0}
   if(sale(r)){v.sales+=r.cents;v.kept+=r.cents}
   else if(r.cents<0)v.kept+=r.cents
   by[p].set(keys[p],v)
  }
  if(sale(r))saleDays.add(r.date)
 }
 const days=rows.length?(Date.parse(rows.reduce((a,r)=>r.date>a?r.date:a,''))-Date.parse(rows.reduce((a,r)=>r.date<a?r.date:a,'9999')))/864e5+1:0
 const weeks=[...by.week.values()]
 return {by,saleDaysPerWeek:days?7*saleDays.size/days:0,weeklySalesCv:cv(weeks.map(w=>w.sales)),
  weakKept:{daily:quantile([...by.day.values()].map(v=>v.kept),.25),weekly:quantile(weeks.map(v=>v.kept),.25),monthly:quantile([...by.month.values()].map(v=>v.kept),.25)}}
}

// summary: evidence(); composite: assess().composite; decision: assess().decision.
export function loanOffer({rows,summary,composite,decision,integrity},policy=LOAN){
 const months=summary.months
 // A typical month: the lower of the mean and the median, so one good month does not inflate the offer.
 const typical=k=>Math.min(mean(months.map(m=>m[k])),quantile(months.map(m=>m[k]),.5))
 const sales=typical('sales'),kept=typical('kept'),debt=typical('debt'),paidOut=mean(months.map(m=>m.out??m.sales-m.kept))
 const figures={sales:Math.round(sales),paidOut:Math.round(paidOut),kept:Math.round(kept),debt:Math.round(debt)}
 // Every "no" says why in English and Thai, with the seller's own monthly numbers.
 const no=(reason,en,th,extra={})=>({available:false,indicative:true,reason,why:[en],whyTh:[th],figures,...extra})
 const thb=c=>'฿'+Math.round(c/100).toLocaleString('en-US'),pc=v=>Math.round(v*100)+'%'
 if(!months.length||!summary.sales)return {...no('no_sales','No customer sales found yet. Check that this is the account your customers pay into.','ยังไม่พบยอดขายจากลูกค้า โปรดตรวจสอบว่าเป็นบัญชีที่ลูกค้าโอนเงินเข้า'),figures:null}
 if(integrity==='stop')return no('statement_check','Something in this statement cannot be right, so no estimate is given. See the statement check below and download a new copy from your bank.','มีบางอย่างในรายการเดินบัญชีที่ไม่ถูกต้อง จึงยังประเมินไม่ได้ โปรดดูผลการตรวจด้านล่าง และดาวน์โหลดไฟล์ใหม่จากธนาคาร')
 // Over-indebtedness checks. Debt repayments already in the statement count against the seller first.
 // The order below only picks the clearest reason: each of these cases has always meant no estimate.
 const existingDebtShare=sales>0?debt/sales:0
 if(existingDebtShare>policy.maxExistingDebtShare)return no('existing_debt',
  'You already repay about '+thb(debt)+' a month to other loans. That is '+pc(existingDebtShare)+' of your sales, and the limit is '+pc(policy.maxExistingDebtShare)+'. Adding another loan now could be too much.',
  'คุณผ่อนหนี้เดิมประมาณเดือนละ '+thb(debt)+' คิดเป็น '+pc(existingDebtShare)+' ของยอดขาย ซึ่งเกินเกณฑ์ '+pc(policy.maxExistingDebtShare)+' การกู้เพิ่มตอนนี้อาจเป็นภาระเกินไป',{checks:{existingDebtShare}})
 if(kept<=0)return paidOut>=sales?no('no_margin',
  'Each month, sales come to about '+thb(sales)+' but about '+thb(paidOut)+' is paid out. Nothing is left for a loan payment.',
  'แต่ละเดือนมียอดขายประมาณ '+thb(sales)+' แต่มีเงินออกประมาณ '+thb(paidOut)+' จึงไม่เหลือเงินสำหรับผ่อนเงินกู้'):
  no('no_margin','In a typical month, more money is paid out than your sales bring in, so nothing is left for a loan payment.','ในเดือนทั่วไป เงินออกมากกว่ายอดขาย จึงไม่เหลือเงินสำหรับผ่อนเงินกู้')
 if(decision?.decision==='DECLINE'||composite?.band===5)return no('weak_evidence',
  'You keep about '+thb(kept)+' a month from sales of about '+thb(sales)+', but your income is not yet steady or clear enough for an estimate. '+(summary.history===false?'Add statements for at least three months in a row.':'Check the payments below.'),
  'คุณเหลือเงินประมาณเดือนละ '+thb(kept)+' จากยอดขายประมาณ '+thb(sales)+' แต่รายได้ยังไม่สม่ำเสมอหรือชัดเจนพอที่จะประเมิน '+(summary.history===false?'โปรดเพิ่มรายการเดินบัญชีอย่างน้อยสามเดือนติดต่อกัน':'โปรดตรวจสอบรายการด้านล่าง'))
 const band=composite?.band??4
 const apr=Math.min(policy.aprByBand[band]??policy.legalCapApr,policy.legalCapApr)
 const stressedKept=kept-policy.salesShock*sales
 const limits=[
  ['affordability',Math.min(policy.paymentShareOfKept*kept,policy.paymentShareOfSales*sales)],
  ['existing_debt',policy.maxTotalDebtShare*(kept+debt)-debt],
  ['stress',stressedKept]]
 const payLimit=limits.reduce((a,b)=>b[1]<a[1]?b:a)
 const monthlyPayment=Math.max(0,payLimit[1])
 if(monthlyPayment<=0&&payLimit[0]==='existing_debt')return no('existing_debt',
  'Your loan payments, about '+thb(debt)+' a month, already take half or more of what your shop has left. There is no room for another loan.',
  'ค่างวดหนี้เดิมประมาณเดือนละ '+thb(debt)+' ใช้เงินที่เหลือของร้านไปแล้วครึ่งหนึ่งหรือมากกว่า จึงไม่มีที่ว่างสำหรับเงินกู้เพิ่ม',{checks:{existingDebtShare,stressedKept}})
 if(monthlyPayment<=0)return no('stress',
  'You keep about '+thb(kept)+' a month from sales of about '+thb(sales)+'. To be safe if sales drop '+pc(policy.salesShock)+', you need to keep more than '+thb(policy.salesShock*sales)+'.',
  'คุณเหลือเงินประมาณเดือนละ '+thb(kept)+' จากยอดขายประมาณ '+thb(sales)+' เพื่อให้ปลอดภัยหากยอดขายลดลง '+pc(policy.salesShock)+' ต้องเหลือมากกว่า '+thb(policy.salesShock*sales),{checks:{existingDebtShare,stressedKept}})
 let amount=principalFor(monthlyPayment,apr/12,policy.sizingTermMonths)
 const caps=[[payLimit[0],amount],['sales',policy.maxMonthsOfSales*sales],['legal',policy.maxAmountBaht*100]]
 const binding=caps.reduce((a,b)=>b[1]<a[1]?b:a)
 amount=binding[1]
 const shortHistory=(summary.history===false)||months.length<GATES.minConsecutiveMonths
 if(shortHistory)amount*=policy.shortHistoryFactor
 const step=policy.roundToBaht*100
 amount=Math.floor(amount/step)*step
 if(amount<policy.minAmountBaht*100)return no('too_small',
  'You keep about '+thb(kept)+' a month, which supports a loan below the smallest amount, '+thb(policy.minAmountBaht*100)+'.'+(shortHistory?' With three months in a row, the estimate is no longer halved.':''),
  'คุณเหลือเงินประมาณเดือนละ '+thb(kept)+' ซึ่งรองรับวงเงินต่ำกว่าขั้นต่ำ '+thb(policy.minAmountBaht*100)+(shortHistory?' หากมีรายการครบสามเดือนติดต่อกัน วงเงินจะไม่ถูกลดครึ่งหนึ่ง':''))
 const pattern=cashPattern(rows)
 const plans=policy.options.map(o=>{
  const pay=installment(amount,apr/o.perYear,o.periods),total=pay*o.periods
  // A single day's money kept swings too much (stock days are negative), so daily plans are judged by their weekly total.
  const [burden,weak]=o.frequency==='daily'?[pay*7,pattern.weakKept.weekly]:[pay,pattern.weakKept[o.frequency]]
  return {...o,installment:Math.ceil(pay),total:Math.round(total),interest:Math.round(total-amount),
   months:Math.round(12*o.periods/o.perYear*10)/10,
   shareOfWeakKept:weak>0?burden/weak:null,
   // Comfortable: fits a slow period, and its monthly total stays within the debt and stress limits.
   comfortable:weak>0&&burden<=policy.comfortShare*weak&&pay*o.perYear/12<=monthlyPayment*1.005}
 })
 // Recommendation, good for both sides: pay in the rhythm the seller earns in (fewer missed payments for the lender,
 // no big monthly lump for the seller), then the shortest comfortable term (least interest for the seller).
 const rhythm=pattern.saleDaysPerWeek>=policy.dailyMinSaleDays&&pattern.weeklySalesCv<=policy.dailyMaxWeeklyCv?'daily':pattern.saleDaysPerWeek>=3?'weekly':'monthly'
 const order=['daily','weekly','monthly'].sort((a,b)=>(a===rhythm?-1:b===rhythm?1:0))
 let best=null
 for(const f of order){best=plans.filter(p=>p.frequency===f&&p.comfortable).sort((a,b)=>a.interest-b.interest)[0];if(best)break}
 best??=plans.filter(p=>p.frequency===rhythm).sort((a,b)=>b.periods-a.periods)[0]
 for(const p of plans)p.recommended=p===best
 const why=[
  best.frequency==='daily'?'You sell almost every day and your weekly sales are steady, so small daily payments fit how money comes in.':
  best.frequency==='weekly'?(rhythm==='daily'?'You sell almost every day. Weekly payments keep each payment small while leaving room for slow days.':'You sell on most days but sales vary from week to week, so weekly payments leave room for slow days.'):
  'Sales come in on few days, so a monthly payment fits better.',
  best.comfortable?'Payments stay under half of what you keep in a slow '+(best.frequency==='monthly'?'month':'week')+', with the least interest among plans that do.':
  'Even the longest plan takes more than half of a slow period\'s money kept. Consider a smaller amount.'
 ]
 const unit=best.frequency==='monthly'?'เดือน':'สัปดาห์'
 const whyTh=[
  best.frequency==='daily'?'คุณขายแทบทุกวันและยอดขายรายสัปดาห์สม่ำเสมอ การผ่อนรายวันจำนวนน้อยจึงเข้ากับจังหวะเงินเข้า':
  best.frequency==='weekly'?'คุณขายเกือบทุกวัน การผ่อนรายสัปดาห์ทำให้แต่ละงวดไม่หนักและเผื่อวันที่ขายได้น้อย':
  'เงินเข้าไม่กี่วันต่อสัปดาห์ การผ่อนรายเดือนจึงเหมาะกว่า',
  best.comfortable?'ค่างวดไม่เกินครึ่งหนึ่งของเงินที่เหลือใน'+unit+'ที่ขายได้น้อย และเสียดอกเบี้ยน้อยที่สุดในบรรดาแผนที่ผ่านเกณฑ์นี้':
  'แม้แผนที่ยาวที่สุดก็ใช้เงินเกินครึ่งของเงินที่เหลือในช่วงที่ขายได้น้อย ควรพิจารณาวงเงินที่น้อยลง'
 ]
 // Checks shown to the seller and the lender. Payments are compared per month (daily and weekly plans scaled up).
 const monthlyOf=p=>p.installment*p.perYear/12
 const checks={existingDebtShare,existingDebtMonthly:Math.round(debt),
  totalDebtShareOfKept:(debt+monthlyOf(best))/(kept+debt),maxTotalDebtShare:policy.maxTotalDebtShare,
  salesShock:policy.salesShock,stressedKept:Math.round(stressedKept),passesStress:monthlyOf(best)<=stressedKept}
 return {available:true,indicative:true,whyTh,checks,amount,apr,legalCapApr:policy.legalCapApr,band,shortHistory,limitedBy:binding[0],
  monthlyCapacity:Math.round(monthlyPayment),typicalMonth:{sales:Math.round(sales),kept:Math.round(kept)},
  rhythm,saleDaysPerWeek:Math.round(pattern.saleDaysPerWeek*10)/10,plans,recommended:best.id,why}
}
