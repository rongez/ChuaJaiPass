# Changelog

## 0.7.1 (31 December 2026)
The app, the model (chuajai-v007) and the loan rules are the same as in 0.7.0. This version adds the results that the progress report uses.

**Added**
- `ml/experiments/decided-by.mjs`: which part of the app labels each payment, and how often it is right.
- `ml/experiments/fairness-weak.mjs`: whether the margin benchmark still notices a shop that is doing worse than others of its type.
- `ml/experiments/economics.mjs` compares reaching vendors with our own staff and through a lender's app.

**Changed**
- Reports from earlier prototypes moved to `reports/archive/`, because their figures are out of date.
- Architecture is shown as a picture in the README, and the Technical Specification can be downloaded as a PDF, updated to v0.7.0 with new screenshots and the app's teal colours.
- Fixed: a cash flow donut with only one group was drawn as a solid circle that hid its total.

## 0.7.0 (26 December 2026)
**Added**
- Statement checks look for edited PDFs, balances that do not add up, impossible dates and invented payment patterns. An impossible statement gets no estimate; other findings send the case to a person and appear on the printed pass. The API returns `statementCheck` and accepts an optional `balance` per payment. Limits: `docs/model-cards/statement-checks.md`.
- `npm run train:compare`: eight training recipes compared on real lines, with every data source, count and licence in `docs/experiments/training.md`. The recipe in use won, so the model is still chuajai-v007.
- `docs/model-status-and-go-live.md`: where the model stands and the gates before real use.
- Optional AI hint on payments the app is unsure about, from a language model on the same computer. Off by default (`SUGGEST_MODEL`), local mode only, never applied without a tap.
- "Is this your shop?" step on the client page: opening hours and usual sale are read from the statement, the seller taps what they sell. Large payments, especially while the shop is closed, are asked about; normal-looking ones are asked about together.
- `ml/experiments/shop.mjs`: what those details change.
- Language model test with four sizes, unseen wording, 66 new wordings through the real app code, and the effect on the loan estimate.

**Changed**
- "No loan estimate yet" now gives the reason in English and Thai with the seller's own monthly numbers. The rules did not change: the same vendors get an estimate as before.
- When there is no estimate, the page lists the biggest payments out, so the seller can mark transfers to their own accounts. The printed pass tells the lender how many were marked and their total.
- Client page colours follow the team's slide deck (teal) instead of deep blue. The logo file is unchanged.

**Fixed**
- The Thai page showed no reason when most kinds of estimate were refused.
- The expert test no longer depends on `LLM_PROVIDER`, which made GitHub's test run fail.

**Known limits**
- A careful forgery with every balance redone passes the statement checks. They have not been tested on genuine bank PDFs, so the false alarm rate is unknown.
- On 66 new wordings the app alone is right on 25 and asks about 41. Two loan payouts were read as capital and three expenses went to the wrong expense category without a question.

## 0.6.0 (25 December 2026)
**Added**
- `npm run experiments`: eight-algorithm comparison, unseen wording, error-to-loan, fairness, local language model and cost model, with results in `docs/experiments/`.
- `train.py --no-real`, so the shipped model holds no real statement line and can be rebuilt from a clean clone.
- Optional margin benchmark by business type (`retentionFull`), off by default.
- `gate.py`: logistic regression against SVM behind the confidence gate.
- `.env.example`, troubleshooting table and four tests.

**Fixed**
- Money returned ("RETURN" wording) was counted as a sale in the app, though training treated it as a refund.
- Large customer payments under 10,000 baht were often read as capital. On synthetic data 93.5% are now right, up from 60.7%.
- The committed model pointer was chuajai-v002 while the documents described v005. Both now say v007.
- A PDF password typed after choosing the file is now used straight away.
- The 20% rate ceiling in the news is a buy-now-pay-later proposal, not a personal-loan one.

**Known limits**
- 163 real lines, two shops, one owner, no non-sale credit. Scores and loan figures are not validated on repayment.
