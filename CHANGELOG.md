# Changelog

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
