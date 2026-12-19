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
