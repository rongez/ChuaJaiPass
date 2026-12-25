# Loan offer estimate (src/engine/loan.mjs)

**Status: indicative estimate from an unvalidated baseline. Not a credit decision, not a loan offer.** Only a lender decides the amount, rate and plan. The rules below are a starting point that a lending partner must replace with its own credit policy and calibrate on real repayment outcomes.

## What it returns
- **Amount**: what the seller's statement suggests they can repay.
- **Interest rate**: effective (reducing-balance) annual rate, by evidence band.
- **Repayment plans**: daily 120 days, weekly 26 or 52 weeks, monthly 6 or 12 months, each with installment, total interest and total repaid, plus one recommended plan and the reason in English and Thai.

## Rules (all in `LOAN`, src/config/policy.mjs)
| Rule | Value | Why |
|---|---|---|
| Rate by band 1/2/3/4 | 16% / 19% / 22% / 25% | Stays at or under the BOT cap for supervised personal loans |
| Legal ceiling | 25% a year, effective rate | BOT Notification FPG 4/2563 (personal loans under supervision). BOT is reviewing its caps in January and February 2027 (the reported 20% is a proposal for buy-now-pay-later): update `legalCapApr` and `aprByBand` if confirmed |
| Nano finance limits | 33% a year, ฿100,000 per borrower | Nano finance rules (cap cut from 36% to 33%). Amount is capped at ฿100,000; rates never use the 33% ceiling |
| Affordability | Monthly-equivalent payment ≤ 50% of a typical month's money kept and ≤ 20% of typical monthly sales, over a 6-month sizing term | Leaves the seller half of what they keep for living and slow weeks |
| Size cap | ≤ 1.5 × typical monthly sales | Keeps short-term working-capital loans proportionate |
| Short history | < 3 consecutive months → amount × 0.5 | Less evidence, smaller exposure |
| Rounding | Down to ฿1,000; under ฿3,000 → no offer | |
| No offer | No sales, money kept ≤ 0, outcome DECLINE or band 5 | |

"Typical month" uses the median month, so one big month does not inflate the amount.

## Recommendation (good for seller and lender)
1. Rhythm from the statement: sales on 6+ days a week with steady weekly sales (CV ≤ 0.35) → daily; sales most days → weekly; otherwise monthly.
2. A plan is **comfortable** when its payment is at most half of the money kept in a slow period (25th percentile day, week or month; daily plans are judged per week).
3. Recommend the comfortable plan in the seller's rhythm with the least total interest (shorter term: less cost for the seller, less time at risk for the lender). If none is comfortable, recommend the longest plan and say the amount should be lower.

The proposal's example (฿10,000 over 120 days at 25%, about ฿420 interest) is reproduced by a unit test. All plans are standard amortizing loans; none is sales-linked.

## Sources
- BOT, FPG 4/2563 personal loan ceiling: https://www.bot.or.th/content/dam/bot/fipcs/documents/FPG/2563/EngPDF/25630184.pdf
- Nano finance rules: https://www.bot.or.th/content/dam/bot/fipcs/documents/FPG/2558/EngPDF/25580018.pdf
- Rate cap news: https://www.nationthailand.com/business/banking-finance/40074086 and https://www.bangkokpost.com/business/general/2713091/ministry-sees-key-role-for-smaller-lenders

## Limits
Not calibrated on repayment data. Ignores other debts not visible in the statement (debt payments seen in the statement do reduce money kept). No collateral, guarantor or bureau check.
