# Model card · ChuaJai evidence engine

| | |
|---|---|
| Version | engine-1.0.0 (`src/config/policy.mjs` `ENGINE_VERSION`) |
| Status | **Unvalidated baseline.** Hand-set weights and thresholds. Not fitted to any outcome. |
| Output | Composite risk 0–1, evidence score 0–100 (= 100 × (1 − risk)), band 1–5, routed outcome, reason codes |
| Not | A probability of default, a credit score, or a lending decision |

## Inputs
Monthly sales, kept cash and debt payments from `src/domain/evidence.mjs`; line counts (total, needing review, unfamiliar wording, corrected by hand); optional requested monthly payment.

## Modules and weights
| Module | Weight | Risk formula |
|---|---|---|
| Retention | 0.40 | 1 − (kept ÷ sales) ÷ 0.50, clamped |
| Stability | 0.30 | coefficient of variation of monthly sales ÷ 0.60, clamped; flags sharp drop (< 50% of earlier median) and empty months |
| Evidence quality | 0.20 | (0.5 review + 0.3 unfamiliar + 0.2 corrected) ÷ lines ÷ 0.30, clamped |
| Affordability | 0.10 | payment ÷ cap − 1, clamped; cap = 50% of average monthly kept; flags debt > 30% of sales |

A module that cannot be computed is left out and the remaining weights are rescaled (reason CJ37 when affordability is missing).

## Known limits
- Weights come from judgement, not data. The bands therefore have no measured default rate.
- Cash sales and obligations not on the statement are invisible.
- Synthetic demo cases score well because they are tidy.

## Before relying on it
Collect repayment outcomes for sellers who went through the pass, then fit the weights (for example logistic regression on the module risks), measure discrimination (AUC, KS) and calibration per band, and record the result here with a new `ENGINE_VERSION`.

## Change log
- 2026-12-25: `assess(..., {retentionFull})` lets a lender set the kept share that earns full marks by business type. Off by default, so scores are unchanged. Tested on synthetic shops only.
- engine-1.0.0 (2026-12-19): first version, structure adapted from AI-Credit-Intelligence-System (MIT).
