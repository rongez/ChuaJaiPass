# ChuaJai model: where it stands and how to go live

*Internal working document for the team. It is separate from the course submission to the professor and is not part of it.* Last updated 26 December 2026.

## 1. Where the model is now

| | |
|---|---|
| Model in use | **chuajai-v007** (`ml/own/models/CURRENT`), logistic regression, 22 categories |
| What it does | Sorts each statement line, mainly customer sale against everything else, so the app can total sales and money kept. It does not decide loans, score default risk or detect fake statements (fixed rules do that: `docs/model-cards/statement-checks.md`). |
| Trained on | 225,480 made-up market-vendor lines, 84 hand-written format lines, 8,061 public synthetic Thai statement lines (Netra, CC BY-SA 4.0). **No real line**, so it can be shared. |
| Tested on | 163 real lines from one owner's two shops (Oct–Nov 2026): **98.8% right** (95% range 95.6–99.7%), no non-sale counted as a sale. Owner's-own-model test (October in training, November tested): 97.2%. |
| Best of | 8 training recipes compared on 26 Dec 2026 (`docs/experiments/training.md`) and 8 algorithms on 25 Dec (`docs/experiments/README.md`). The recipe in use scored highest; adding US data did not help. |
| Stage | **Working prototype on one Mac.** Good enough to demo and to collect labels. **Not yet proven for lending decisions with other sellers.** |

**The main gap is data, not code.** All real evidence comes from one owner, with no loans, family money or salary in the sample. Tum's rule alone also scores 98.8% on it, so the model has not yet shown it beats the rule on real data.

## 2. Gates before each stage (all must pass)

| Gate | Prototype (now) | Pilot | Limited production |
|---|---|---|---|
| Real labelled lines | 163, 1 owner ✔ | ≥ 500 from ≥ 3 owners | ≥ 3,000 from ≥ 30 owners, ≥ 3 business types |
| Non-sale credits in the test (loans, family, capital) | 0 ✘ | ≥ 50 | ≥ 300 |
| Accuracy on owners never trained on | 98.8% on 1 owner | ≥ 97% | ≥ 97%, steady for 3 months |
| False-sale value (baht wrongly counted as sales) | 0.0% | ≤ 1% | ≤ 1% for each business type and size band |
| Model beats rules on real lines | not shown ✘ | yes, on non-sale credits | yes |
| Out-of-time test (later month) | 1 month | 2 months | 3 months |
| Second labeller agreement (Cohen's kappa) | none ✘ | ≥ 0.8 on 100 lines | ≥ 0.8 |
| Monitoring (`npm run monitor`) | available | weekly review | alerts on PSI > 0.25 or correction rate > 5% |

## 3. Path to live production

**Stage 1 · Collect (now to Feb 2027).** Use the training page at `/train` on the Mac. Label your other accounts and 3–5 consenting vendors from the evidence kit, and record business type with each file (`--shop`). Add bare bank codes you meet ("PP RECEIVE" and so on) to `ml/own/seed_formats.csv`. Check with the instructor whether ethics approval is needed before collecting vendor data.

**Stage 2 · Retrain and choose.** Run `npm run train:compare`. The winner is chosen on real lines from owners not used in training. Promote it with `node ml/own/promote.mjs chuajai-vNNN`, which refuses a model whose browser maths differs from training. Roll back the same way. Models trained on real lines stay off GitHub unless Tum approves.

**Stage 3 · Shadow pilot with one lender (about 3 months).** The lender's officer reviews statements as usual while ChuaJai Pass runs beside them. Measure agreement, review time saved, false sales and seller corrections. No lending decision uses ChuaJai output yet.

**Stage 4 · Limited production.**
- Hosting: run `APP_MODE=production` (client page and API only, no training endpoints) behind HTTPS.
- API: one key per partner (`CHUAJAI_API_KEYS`), rotated; request log with no personal data.
- Legal: Thai privacy notice, consent wording, data processing agreement with each lender, record of processing (PDPA). Confirm ChuaJai Pass's role under BOT "Your Data" with qualified legal advice.
- Security: independent review and penetration test (`docs/security.md`).
- Operations: monthly retrain with the gate above, weekly monitoring, a named owner for rollback and incidents.

**Stage 5 · Scale.** Connect statement sources through BOT "Your Data" or dStatement once available to the lender (`src/ingest` already has a provisional adapter). Consider a business-type feature and the SVM challenger only when Stage 4 data shows a gain on real lines.

## 4. Who decides
- Tum: which data is collected, which model is promoted, what is published.
- The lender: every credit decision. ChuaJai Pass only prepares reviewed evidence, and its loan figures are indicative.
- An independent reviewer: sign-off at the pilot and production gates.
