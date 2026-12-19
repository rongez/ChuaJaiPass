# Open-source credit projects: what ChuaJai Pass took and why

Reviewed 2026-12-19 on branch `oss-credit-review`. ChuaJai Pass turns a market seller's bank statement into income evidence (QR sales, own transfers, refunds, other) and an indicative A to D grade. It has no repayment or default labels, so any idea that needs them cannot be used honestly.

| Project | Licence | What it is | Used? |
|---|---|---|---|
| [hiralsarkar/AI-Credit-Intelligence-System](https://github.com/hiralsarkar/AI-Credit-Intelligence-System) | MIT | Four Python risk models (application, behavioural, pricing, IFRS 9) feeding a rule-ordered decision engine with reason codes, audit log and drift monitoring | Yes, the governance parts |
| [the-ai-apprentice/automated-credit-scoring](https://github.com/the-ai-apprentice/automated-credit-scoring) | Apache 2.0 | Streamlit app: logistic regression on loan-default data, WOE/IV feature selection, SMOTE-Tomek, maps P(no default) to a 300 to 900 score | No |
| [mongodb-industry-solutions/Credit_score](https://github.com/mongodb-industry-solutions/Credit_score) | MIT | MongoDB demo: hand-weighted score, hosted LLM (Fireworks) explains a card rejection, vector search recommends cards | No |

## Added

1. **Drift and correction monitor** (`src/governance/monitor.mjs`). Your classifier was trained on synthetic lines, so the most useful thing to know is when real statements stop looking like what it was tested on. It reads the label files you export into `real/work/labels/` and reports GREEN, AMBER or RED for:
   - PSI of model confidence, predicted label mix, known-wording share, amount bands, time bands and sender-repeat bands (bands 0.10 and 0.25, from the MIT project);
   - share of lines with familiar wording (the app's coverage ≥ 0.5 rule);
   - share of reviewed lines you corrected, and how often the model agrees with your final label.

   With two or more labelled months it compares the latest month with your earlier months. Before that it can only compare with the synthetic test set, and it says so, because those input checks will read high.

   ```
   npm run monitor
   ```

   Exit code 2 on RED, so it can sit after `ml/own/gate.mjs` in `retrain.sh` if you want.

2. **Reason codes and decision record** (`src/governance/audit.mjs`). Each blocking checklist item and each grade gets a stable code (CJ01 to CJ20) with English and Thai text. `decisionRecord()` builds a record with the model and engine versions, a SHA-256 fingerprint of every line (masked description, date, time, amount, final label), the label mix, hand corrections, the grade, route and guideline, and a hash over all of it. `verifyRecord()` shows whether anything was edited afterwards. This answers "which lines, labels and model produced this grade?" for a lender. It does not prove the PDF is genuine and is not a credit decision.

   It now shows on the seller screen with the evidence engine result.

3. Tests: `npm test`.

## Not used, and why

- **300 to 900 credit score and Poor to Excellent rating** (automated-credit-scoring). It rescales a default probability trained on loan outcomes. ChuaJai has no repayment data, so a score like this would look precise while measuring nothing about default risk.
- **WOE/IV feature selection, SMOTE-Tomek, Optuna** (automated-credit-scoring). Built for a binary default target on tabular borrower data. The ChuaJai classifier works on statement wording with four classes, and its weakness is too few real labelled lines, which resampling cannot fix.
- **Hand-weighted score and normal-curve percentile** (Credit_score). Fixed weights with no fitted basis.
- **Hosted LLM explanations and vector search card recommendations** (Credit_score). ChuaJai already keeps explanations local with llama3.2:3b and never sends amounts or files to a model; the hosted route would weaken that.
- **IFRS 9, RAROC, pricing and multi-model blending** (AI-Credit-Intelligence-System). Lender portfolio tools that need loan performance data.

## Something the monitor work turned up

chuajai-v001 lets the amount band outweigh the wording for own transfers: `SELF TRANSFER` for ฿5,000 is predicted own transfer, but for ฿120 it is predicted sale at 0.94. In the app the own-account marker rule runs before the model, so marked lines are safe, but an unmarked small self-transfer could reach Likely sale. More real labelled own transfers at small amounts, or seed lines like `SELF TRANSFER,120`, would fix it at the next retrain.

## Second round: architecture

The layout and decision engine of AI-Credit-Intelligence-System were then adapted: see [docs/architecture.md](docs/architecture.md) and [the engine model card](docs/model-cards/decision-engine.md). Its score is an unvalidated baseline built from statement evidence, not a probability of default.
