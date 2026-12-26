// Single source of truth for every threshold and weight used by the decision engine.
// Change a value here and it propagates to the signals, the decision, the reason texts and the tests.
//
// Structure adapted from 04_decision_engine/constants.py of AI-Credit-Intelligence-System
// by Hiral Sarkar (MIT License). See THIRD_PARTY_NOTICES.md.
//
// IMPORTANT: these numbers are an UNVALIDATED BASELINE chosen by hand for a classroom prototype.
// ChuaJai Pass has no repayment or default data, so nothing here is fitted, and the composite
// score is NOT a probability of default. Re-fit or replace every value once real repayment
// outcomes exist, and record the change in docs/model-cards/decision-engine.md.

export const ENGINE_VERSION='engine-1.0.0'
export const SCORE_STATUS='unvalidated-baseline'

// Evidence gates. Fail any and the case is NOT_READY; no score-based outcome is shown.
export const GATES=Object.freeze({
 minConsecutiveMonths:3
})

// Module weights in the composite risk index (0 = strongest evidence, 1 = weakest).
// A module that cannot be computed is left out and the others are re-weighted;
// no value is ever assumed for it (the source project's thin-file rule).
export const SIGNAL_WEIGHTS=Object.freeze({
 retention:0.40,     // share of sales the seller keeps after outflows
 stability:0.30,     // month-to-month steadiness of sales
 evidence:0.20,      // how much of the statement the model and seller could confirm
 affordability:0.10  // requested monthly payment against kept cash (only when a request is given)
})

// Module A · cash retention. kept/sales at or above `full` scores 0 risk.
export const RETENTION=Object.freeze({full:0.50})

// Module B · stability. Coefficient of variation of monthly sales at or above `cvMax` scores 1.
export const STABILITY=Object.freeze({
 cvMax:0.60,
 sharpDropShare:0.50   // latest month below this share of the earlier median triggers review
})

// Module C · evidence quality. Shares of lines that are unresolved, unfamiliar to the model or corrected by hand.
export const EVIDENCE=Object.freeze({
 reviewWeight:0.5,
 unfamiliarWeight:0.3,
 correctedWeight:0.2,
 shareMax:0.30         // a weighted share at or above this scores 1
})

// Module D · affordability. Monthly payment cap as a share of average monthly kept cash.
export const AFFORDABILITY=Object.freeze({
 paymentCapShare:0.50, // same 50% guideline as the seller income pass
 debtShareFlag:0.30    // debt repayments above this share of sales trigger review
})

// Composite bands on the 0..1 risk index.
export const RISK_BANDS=Object.freeze([
 {band:1,max:0.15,label:'Very strong evidence'},
 {band:2,max:0.30,label:'Strong evidence'},
 {band:3,max:0.45,label:'Moderate evidence'},
 {band:4,max:0.60,label:'Weak evidence'},
 {band:5,max:Infinity,label:'Very weak evidence'}
])

// Routing thresholds on the composite risk index, applied in decision.mjs in a fixed order.
export const ROUTING=Object.freeze({
 readyMax:0.30,     // below: READY for lender review
 resizeMax:0.45,    // below, and the payment is too high: RESIZE
 declineMin:0.60    // at or above: DECLINE (not ready on current evidence)
})

// Flags that force MANUAL_REVIEW whatever the score.
export const HARD_OVERRIDE_FLAGS=Object.freeze(['sharp_drop','zero_sales_month','high_debt_share'])

export const DECISIONS=Object.freeze({
 NOT_READY:'NOT_READY',
 READY:'READY',
 RESIZE:'RESIZE',
 MANUAL_REVIEW:'MANUAL_REVIEW',
 DECLINE:'DECLINE'
})

// Classifier rule for "unusually large" money in (Tum, 2026-12-19). Same numbers in ml/own/weak_labels.py.
// A credit is capital (owner money, family money, loan), not a sale, when it is at least minBaht and
// at least `rel` times the statement's median credit, or a round thousand at least `relRound` times it.
export const CAPITAL_RULE=Object.freeze({minBaht:10000,rel:5,relRound:3})

// Indicative loan offer (src/engine/loan.mjs). Tum, 2026-12-19: show the seller an amount, a rate and repayment
// options with a recommendation. INDICATIVE ESTIMATE from the unvalidated baseline above, NOT a credit decision:
// only a lender decides. Rates are effective (reducing-balance) yearly rates, as in the proposal economics.
// Legal ceilings, checked 2026-12-19 (verify against the latest BOT notification before any real use):
//  - BOT personal loan under supervision: total charges ≤ 25% a year, effective rate (FPG notification 2563/184,
//    https://www.bot.or.th/content/dam/bot/fipcs/documents/FPG/2563/EngPDF/25630184.pdf). BOT reviews its caps in
//    Jan-Feb 2027; the reported 20% is a buy-now-pay-later proposal (https://www.nationthailand.com/business/banking-finance/40074086). Update legalCapApr if it changes.
//  - BOT nano finance: ≤ 33% a year and ≤ ฿100,000 per borrower
//    (https://www.bangkokpost.com/business/general/2713091/ministry-sees-key-role-for-smaller-lenders).
// ChuaJai never prices above the lower personal-loan cap, even though nano finance allows 33%.
export const LOAN=Object.freeze({
 legalCapApr:0.25,            // never exceed (personal loan under supervision)
 nanoCapApr:0.33,             // nano finance ceiling, shown for reference only
 maxAmountBaht:100000,        // nano finance limit per borrower
 minAmountBaht:3000,          // below this, no offer
 roundToBaht:1000,
 // Rate by evidence band (1 strongest … 5 weakest). Band 5 gets no offer.
 aprByBand:{1:0.16,2:0.19,3:0.22,4:0.25},
 // Amount: the installment may use at most this share of a typical month's money kept (the income pass guideline)…
 paymentShareOfKept:0.50,
 // …and at most this share of a typical month's sales, so a seller with thin margins keeps cash for stock.
 paymentShareOfSales:0.20,
 // …and the loan is at most this many months of sales.
 maxMonthsOfSales:1.5,
 // Fewer than GATES.minConsecutiveMonths of history: amount is scaled down.
 shortHistoryFactor:0.5,
 // The term used to size the amount, in months.
 sizingTermMonths:6,
 // Repayment options offered for that amount. Fresh-market sellers earn daily, so daily and weekly plans are included.
 options:[
  {id:'daily-120',frequency:'daily',periods:120,perYear:365},
  {id:'weekly-26',frequency:'weekly',periods:26,perYear:52},
  {id:'weekly-52',frequency:'weekly',periods:52,perYear:52},
  {id:'monthly-6',frequency:'monthly',periods:6,perYear:12},
  {id:'monthly-12',frequency:'monthly',periods:12,perYear:12}
 ],
 // Recommendation: a plan whose installment stays under this share of money kept in a weak period (25th percentile)…
 comfortShare:0.50,
 // …choosing daily only when the seller sells on at least this many days a week and weekly sales are steady (CV below).
 dailyMinSaleDays:6,
 dailyMaxWeeklyCv:0.35,
 // Over-indebtedness guards (responsible lending). Debt repayments already seen in the statement:
 // above maxExistingDebtShare of sales there is no estimate, and all debt payments together (existing + new)
 // stay within maxTotalDebtShare of the money kept before debt payments.
 maxExistingDebtShare:0.30,
 maxTotalDebtShare:0.50,
 // Stress test: the new payment must still be payable from money kept if sales fall by salesShock
 // while every cost stays the same (a deliberately harsh month).
 salesShock:0.20
})

// Statement checks (src/domain/integrity.mjs). Set on made-up vendors and tested on others: ml/experiments/tamper.mjs.
export const INTEGRITY=Object.freeze({
 resaveMinutes:10,                    // changed this long after it was made
 fontMinAmounts:15,fontMaxShare:.1,   // at most this share of amounts in another font looks like an edit; more looks like a layout
 copyMinDays:8,copyShare:.6,          // equal daily totals in two months
 loopMinBaht:1000,loopTimes:3,loopMin:3,loopShare:.1, // money in and out again
 minSales:30,senderShare:.5,
 timesMin:60,timesShare:.1,
 jumpTimes:3,
 changedShare:.2
})
