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
export function loanOffer({rows,summary,composite,decision},policy=LOAN){
 const months=summary.months
 const no=(reason,why)=>({available:false,reason,why:[why],whyTh:[],indicative:true})
 if(!months.length||!summary.sales)return no('no_sales','No customer sales found yet.')
 if(decision?.decision==='DECLINE'||composite?.band===5)return no('weak_evidence','The statement does not yet show enough steady income for an offer.')
 const band=composite?.band??4
 const apr=Math.min(policy.aprByBand[band]??policy.legalCapApr,policy.legalCapApr)
 // A typical month: the lower of the mean and the median, so one good month does not inflate the offer.
 const typical=k=>Math.min(mean(months.map(m=>m[k])),quantile(months.map(m=>m[k]),.5))
 const sales=typical('sales'),kept=typical('kept'),debt=typical('debt')
 // Over-indebtedness checks. Debt repayments already in the statement count against the seller first.
 const existingDebtShare=sales>0?debt/sales:0
 if(existingDebtShare>policy.maxExistingDebtShare)return {...no('existing_debt','You already repay more than '+Math.round(policy.maxExistingDebtShare*100)+'% of your sales to other loans. Adding another loan now could be too much.'),
  whyTh:['คุณผ่อนหนี้เดิมเกิน '+Math.round(policy.maxExistingDebtShare*100)+'% ของยอดขายแล้ว การกู้เพิ่มตอนนี้อาจเป็นภาระเกินไป'],checks:{existingDebtShare}}
 if(kept<=0)return no('no_margin','Money paid out is as large as sales, so there is no room for a repayment yet.')
 const stressedKept=kept-policy.salesShock*sales
 const limits=[
  ['affordability',Math.min(policy.paymentShareOfKept*kept,policy.paymentShareOfSales*sales)],
  ['existing_debt',policy.maxTotalDebtShare*(kept+debt)-debt],
  ['stress',stressedKept]]
 const payLimit=limits.reduce((a,b)=>b[1]<a[1]?b:a)
 const monthlyPayment=Math.max(0,payLimit[1])
 if(monthlyPayment<=0)return {...no('stress','If sales fell by '+Math.round(policy.salesShock*100)+'% in a month, there would be nothing left for a repayment.'),
  whyTh:['ถ้ายอดขายลดลง '+Math.round(policy.salesShock*100)+'% ในเดือนใดเดือนหนึ่ง จะไม่เหลือเงินพอผ่อน'],checks:{existingDebtShare,stressedKept}}
 let amount=principalFor(monthlyPayment,apr/12,policy.sizingTermMonths)
 const caps=[[payLimit[0],amount],['sales',policy.maxMonthsOfSales*sales],['legal',policy.maxAmountBaht*100]]
 const binding=caps.reduce((a,b)=>b[1]<a[1]?b:a)
 amount=binding[1]
 const shortHistory=(summary.history===false)||months.length<GATES.minConsecutiveMonths
 if(shortHistory)amount*=policy.shortHistoryFactor
 const step=policy.roundToBaht*100
 amount=Math.floor(amount/step)*step
 if(amount<policy.minAmountBaht*100)return no('too_small','The amount the statement supports is below ฿'+policy.minAmountBaht.toLocaleString('en-US')+'.')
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
