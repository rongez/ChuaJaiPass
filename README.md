# ChuaJai Pass · Technical specification

ChuaJai Pass turns a fresh-market seller's bank statements into an **income pass**: categorised transactions, monthly sales and money kept, an evidence score, and an **indicative** loan amount, interest rate and repayment plan. It runs on the seller's device (or a lender's server) and offers an API for a bank app or LINE OA.

> **Status, 26 December 2026 (v0.7.0): classroom prototype.** The classifier has been checked on only 163 real lines from two shops with one owner, the evidence score is an **unvalidated baseline** (not a probability of default), and every loan figure is an **indicative estimate, not a credit decision**. Only a lender decides. See [Limits](#10-limits-and-honest-status).

Contents: [1 Scope](#1-scope) · [2 Pages and API](#2-pages-and-api) · [3 Architecture](#3-architecture) · [4 Data flow](#4-data-flow) · [5 Classifier](#5-statement-line-classifier) · [6 Evidence engine](#6-evidence-engine) · [7 Loan estimate](#7-loan-estimate) · [8 Training loop](#8-training-loop) · [9 Security and privacy](#9-security-and-privacy) · [10 Limits](#10-limits-and-honest-status) · [11 Run, test, deploy](#11-run-test-and-deploy) · [12 Repository map](#12-repository-map) · [13 Licences](#13-licences-and-attribution)

## 1. Scope

| In scope | Out of scope |
|---|---|
| Reading Thai bank-statement PDFs (password-protected too) in the browser | OCR of photographed statements |
| Classifying every line into 25 seller categories (22 trainable classes) | Credit bureau, collateral, guarantor checks |
| Monthly sales, costs, money kept, weekly Buy vs Sell, cash flow charts | Loan approval, disbursement, collection |
| Evidence score, routed outcome and reason codes | A validated probability of default |
| Indicative loan amount, rate and repayment plans within Thai caps | Sales-linked or flexible repayment |
| Seller corrections with live update; lender-side labelling and retraining | Hosted multi-tenant service (needs deployment work, see §11) |
| API v1 for a bank app or LINE OA backend | LINE Messaging API bot itself |

## 2. Pages and API

One Node server. `APP_MODE=local` (default) serves everything on **127.0.0.1:4174**; the old demo address 127.0.0.1:4173 redirects to `/train`. `APP_MODE=production` serves only the client page and the API.

| Address | Audience | What it does |
|---|---|---|
| `/` client page (`web/client/`) | Sellers | Upload PDFs (8 MB each, password supported, duplicate files rejected), consent, results: status, income score ring, typical monthly sales, money kept, costs, other income; loan estimate card with plans and a recommended plan; "Check these payments" queue with one-tap categories; cash flow donuts, category bars and weekly Buy vs Sell; next steps; print to PDF. English and Thai. Shows **no** model names, confidence or reason codes. Corrections stay in the browser. |
| `/train` training workspace (`pass/`) | Analysts, lenders, the team | Line-by-line statement review with model confidence, one-click labels saved on this Mac, **Train model now** (retrain, gate, promote, hot-swap), evidence engine detail with reason codes, the lender value demo, PDF lab and the original CSV demo. Not served in production mode. |
| `/api/v1/*` (`src/server/api.mjs`) | Bank app or LINE OA backend | `GET health`, `GET categories`, `POST assess`. Bearer API keys from `CHUAJAI_API_KEYS`; **off (503) when unset**. 60 requests a minute per key, 2 MB body, stateless. Full contract in [docs/api.md](docs/api.md). |

`POST /api/v1/assess` takes `{transactions:[{date, time?, amount (signed THB), description, channel?, counterparty?}], verified?, corrections?:[{index, category}]}` (or `source:"yourdata"` open-banking JSON, or `source:"csv"`) and returns summary by month, score and outcome, the loan estimate with all plans, chart data and the categorised transactions. Seller corrections from the bank app or LINE are sent back as `corrections` to get updated numbers.

## 3. Architecture

Layered after [AI-Credit-Intelligence-System](https://github.com/hiralsarkar/AI-Credit-Intelligence-System) (MIT): modules produce signals, one decision engine applies policy in a fixed order with reason codes, a governance layer records and monitors. Detail: [docs/architecture.md](docs/architecture.md).

```mermaid
flowchart LR
  PDF[(Statement PDF)] --> P[lab/pdf.mjs]
  API[(API / LINE OA / bank app)] --> I
  YD[(Your Data, provisional)] --> I
  P --> I[src/ingest<br/>adapters + contract]
  I --> C[src/domain/classifier.mjs<br/>rules + chuajai model]
  C --> E[src/domain/evidence.mjs<br/>months, kept, checklist]
  E --> S[src/engine<br/>4 signals → score → outcome]
  E --> L[src/engine/loan.mjs<br/>amount, rate, plans]
  C --> F[src/domain/cashflow.mjs<br/>chart data]
  S & L & F --> R[src/service/report.mjs]
  R --> W[Client page /] & A[API /api/v1] & T[Training /train]
  T -.labels.-> M[ml/own retrain → gate → promote]
  M -.ml/model.mjs.-> C
```

| Layer | Owns | Rule |
|---|---|---|
| `src/config/` | `policy.mjs` (every threshold, weight, band, loan rule), `categories.json` (single category list, shared with Python) | No other file repeats a policy number |
| `src/ingest/` | Transaction contract and adapters: `pdf`, `csv`, `yourdata`, `api` | Every row passes `validate()`; account numbers masked |
| `src/domain/` | Classifier, evidence, cash flow | Pure, runs in browser and Node |
| `src/engine/` | Signals, decision, reason codes, loan estimate | Pure, fixed order |
| `src/service/report.mjs` | One call that the page and the API share | Same answer everywhere |
| `src/governance/` | Audit record (hashed), drift monitor (PSI) | Reports only |
| `src/server/` | Routes, static allow-list, API, training endpoints, LLM provider | Only layer with network and file I/O |
| `ml/` | Python training, synthetic generator, model export | `ml/model.mjs` is generated |

## 4. Data flow

1. **Read.** `lab/pdf.mjs` (PDF.js) extracts rows in the browser; the file never leaves the device.
2. **Ingest.** The adapter maps rows to the contract `{date, time, cents, masked, account, channel, senderRef?, source}`; runs of 4+ digits are masked; invalid rows are counted as skipped, never guessed.
3. **Classify.** Hard rules, category wording, then the model (§5). Lines the model is unsure of are flagged for review.
4. **Evidence.** Per month: sales, stock and running costs, debt, personal, tax, cash withdrawals, other income, money kept. Gate: 3 consecutive months.
5. **Statement checks.** Signs of an edited file, wrong balances, impossible dates or invented patterns stop the estimate or send the case to a person ([limits](docs/model-cards/statement-checks.md)).
6. **Score and outcome.** Four signals → composite risk → band and outcome (§6).
7. **Loan estimate.** Amount, rate, plans, recommendation (§7).
8. **Correct.** A seller tap (client) or label (training) changes the line; steps 4–7 re-run immediately.

## 5. Statement-line classifier

| | |
|---|---|
| Version | `chuajai-v007` (format `chuajai-own-3`), pointer in `ml/own/models/CURRENT` |
| Categories | 25 ids in `src/config/categories.json` (append-only). Money in: confirmed sale, likely sale, capital in, loan received, salary, rental income, government support, interest. Money out: buy stock, stall rent, staff wages, utilities and phone, market and bank fees, transport and fuel, packaging, equipment, tax, cash withdrawal, debt payment, personal. Either way: own transfer, refund, other. System: review, duplicate. |
| Default rule (owner's decision) | Money in is a sale and money out is buying stock, unless the line says otherwise. An unusually large credit (≥ ฿10,000 and ≥ 5× the statement median, or a round thousand ≥ 3× median) is capital in. |
| Order | duplicate → refund marker → own-account marker → mirrored transfer → merchant QR (sale) → category wording and bank channel codes (`match_order`, specific first) → unusually large credit → model, if it knows ≥ 50% of the word pieces and is ≥ 0.90 sure → default rule |
| Model | Multinomial logistic regression (scikit-learn) on character and word TF-IDF plus direction, amount band, round thousand, size relative to the statement, hour and sender-repeat tokens; square-root class balancing. Exported to JSON; the browser predictor mirrors training features and `promote.mjs` checks parity (gap < 1e-9). |
| Training data (rows) | Synthetic vendors 225,480; hand-written seed 84; public Thai statements (Netra Thai Accounting Synth, CC BY-SA 4.0) 8,061. **No real line** is in the shipped model: it was trained with `--no-real`, so a clean clone reproduces it and all 163 real lines stay a test |

**Results, each source reported separately.** None of these is real-world accuracy.

| Test set | What it shows | chuajai-v007 | Keyword rules alone |
|---|---|---|---|
| Synthetic, unseen vendors | Learned the made-up patterns | macro-F1 0.977, false-sale value 0.2% | 0.889, 18.9% |
| Synthetic stress (noisy wording) | Robustness to wording | 0.986, 1.0% | 0.895, 21.7% |
| Public Netra validation (379 statements) | Agreement with the rule that labelled it | 1.000 | 1.000 |
| Real statements, the owner's two shops (163 reviewed lines, Oct and Nov 2026) | Lines the model never trained on | **98.8%** of lines, macro-F1 0.487 (rent and other have one line each) | 98.8%, 0.487 |

Two warnings. Every real credit in the sample was a sale, so it cannot test the false-sale error, and on lines this easy keyword rules do as well as the model. The first live figure, predictions made before labelling, was 93.9%; the large-payment fix in v007 was designed after seeing those errors, so 98.8% is not independent. See the [validation report](docs/validation/README.md). Model card: [docs/model-cards/classifier.md](docs/model-cards/classifier.md).

## 6. Evidence engine

`engine-1.0.0`, status `unvalidated-baseline`. Hand-set weights, not fitted to any outcome. Model card: [docs/model-cards/decision-engine.md](docs/model-cards/decision-engine.md).

| Signal | Weight | Risk |
|---|---|---|
| Retention | 0.40 | 1 − (kept ÷ sales) ÷ 0.50 |
| Stability | 0.30 | CV of monthly sales ÷ 0.60; flags sharp drop (< 50% of earlier median) and empty months |
| Evidence quality | 0.20 | weighted share of review, unfamiliar and hand-corrected lines ÷ 0.30 |
| Affordability | 0.10 | requested payment ÷ (50% of monthly kept) − 1; flags debt > 30% of sales |

Score = 100 × (1 − composite risk). Bands 1–5 at risk 0.15 / 0.30 / 0.45 / 0.60. Outcomes in fixed order: **NOT_READY** (gate failed) → **DECLINE** (risk ≥ 0.60, shown to sellers as "not ready yet") → **MANUAL_REVIEW** (hard flag) → **RESIZE** (payment too high, risk < 0.45) → **READY** (risk < 0.30) → else MANUAL_REVIEW. Reason codes CJ01–CJ38; per-signal contributions explain the score. A missing signal is dropped and the others re-weighted, never assumed.

## 7. Loan estimate

`src/engine/loan.mjs`, rules in `LOAN` (`src/config/policy.mjs`). Indicative only. Model card: [docs/model-cards/loan-offer.md](docs/model-cards/loan-offer.md).

| Item | Rule | Basis |
|---|---|---|
| Rate | Effective (reducing-balance) 16% / 19% / 22% / 25% a year for bands 1–4; no estimate for band 5 or DECLINE | BOT ceiling for supervised personal loans 25% a year (FPG 4/2563); BOT is reviewing its caps in early 2027 (the 20% figure in the news is a proposal for buy-now-pay-later) |
| Amount | Present value of min(50% of typical monthly money kept, 20% of typical monthly sales) over 6 months; ≤ 1.5 × monthly sales; ≤ ฿100,000; × 0.5 under 3 months of history; rounded down to ฿1,000; under ฿3,000 → none | Nano-finance limit ฿100,000 per borrower; "typical" = median month |
| Plans | Daily 120 days (the proposal's plan), weekly 26 or 52 weeks, monthly 6 or 12 months; level installments | Standard amortizing loans, not sales-linked |
| Over-indebtedness | No estimate if existing loan repayments seen in the statement exceed 30% of sales; all loan repayments (existing + new) ≤ 50% of money kept before debt; new payment still payable if sales fall 20% with costs unchanged; checks shown to the seller | Responsible lending |
| Recommendation | Seller's rhythm from the statement (daily if sales ≥ 6 days a week and steady, weekly if most days, else monthly). A plan is comfortable when its payment ≤ 50% of money kept in a slow period (25th percentile). Recommend the comfortable plan in that rhythm with the least total interest; else the longest plan with a note to borrow less. | Good for the seller (affordable, least interest) and the lender (shortest safe exposure) |
| Check | ฿10,000 over 120 days at 25% ≈ ฿420 interest, as in the proposal (unit test) | |

## 7a. Validation, failure analysis and fairness

`npm run validate` writes [docs/validation/README.md](docs/validation/README.md) (counts and rates only; real lines stay in `real/work/`):

- **Real-world:** 163 reviewed lines from the owner's own Krungsri business statements (a bar and restaurant, and a dessert shop). App suggestion accepted 98.2%; model correct before labelling 93.9%; sales value found 85.9%; false-sale value 0.0%. Per-shop results with `--shop "Name=file.csv"`.
- **Failure analysis:** top confusions on synthetic, public and real data, and 12 invented look-alike hard cases run through the full pipeline (9 handled; failures: a friend repaying a loan counted as a sale, a large catering transfer counted as capital, personal shopping counted as stock), with root causes and mitigations.
- **Fairness:** 4 business types × 3 sizes of synthetic sellers through the same rules. Finding: low-margin businesses (fresh-market stalls) get a higher rate band than high-margin ones with equally steady sales; flagged for lenders.
- **Over-indebtedness:** every estimate keeps all debt payments within 50% of money kept and passes the 20% sales-drop stress test.

## 7b. Experiments

`npm run experiments` rebuilds every number in [docs/experiments/](docs/experiments/README.md): eight algorithms on the same split, unseen wording, what a labelling error does to the loan amount, fairness twins, a local language model baseline and the cost model.

## 8. Training loop

1. In `/train`, unsure lines appear in a review queue with category buttons. One click saves the line to `real/work/labels/app-labels.csv` (git-ignored, mode 0600) via `POST /labels` (same-origin JSON only).
2. **Train model now** calls `POST /retrain`, which runs `ml/own/retrain.sh`: train (`train.py`) → gate (`gate.mjs`, compares the new version with the one in use on held-out real lines; advisory) → promote (`promote.mjs`, parity check, writes `ml/model.mjs`, bumps `CURRENT`). The page loads the new model without a restart.
3. Every version is kept for rollback. The report for each version separates synthetic, public and real results; real accuracy is measured on a later month than the training months.

Client-page corrections are **not** sent to training.

## 9. Security and privacy

Full detail, threats and PDPA gaps: [docs/security.md](docs/security.md).

- Consent: the client page and training page require a consent tick before reading statements; the consent time is printed on the income pass inside a tamper-evident record. The API refuses `assess` without `consent:{given:true, at}`.
- Retention: training labels can be deleted by age with `node real/retention.mjs --older-than-days 365`.

- PDFs are read in the browser; files and passwords are not uploaded. Account and reference numbers are masked at ingest.
- Server binds to 127.0.0.1, checks the Host header, serves only an allow-list of files, sets CSP `default-src 'self'`, `frame-ancestors 'none'`, `no-store` caching.
- Training endpoints accept same-origin JSON only and do not exist in production mode.
- API: off by default; bearer keys compared by SHA-256 in constant time; per-key rate limit; body and content-type checks; stateless (nothing stored); never returns sender references or model confidence.
- Explanations by a local LLM (Ollama) receive preset topics only, never statement data. The optional AI hint (`SUGGEST_MODEL`, off by default, local mode only) sends one masked payment at a time to Ollama on this computer; the seller must tap to accept it.

## 10. Limits and honest status

- **Classifier:** the real figures come from 163 lines in the owner's own two shops, labelled with the app's suggestion on screen; a later month and more sellers are needed for a robust figure.
- **Default rule:** every ordinary credit counts as a sale, so a friend's repayment in small amounts would be counted as income.
- **Score:** unvalidated baseline; the bands have no measured default rate. Needs repayment outcomes to fit weights and test discrimination and calibration.
- **Loan estimate:** policy rules, not calibrated on repayment; debts not visible in the statement are not seen. A lender must apply its own credit policy.
- **Data:** public training data is synthetic; the share-alike licence may apply to model files trained with it.
- **Fairness:** checked on synthetic profiles only; real fairness needs outcomes from many sellers per business type.

## 11. Run, test and deploy

Requires Node.js 24.12+ (uses `node:sqlite`) and, for training only, Python 3 with scikit-learn in `.venv`.

```bash
npm start                                  # local: client /, training /train, API on 127.0.0.1:4174
CHUAJAI_API_KEYS="a-key-of-16-or-more-chars" npm start   # with the API on
APP_MODE=production npm start              # client page and API only
npm run experiments                        # rebuild docs/experiments (about two minutes)
npm test                                   # unit, integration, legacy suites
ml/own/retrain.sh                          # retrain from the command line
```

Tests: 123 unit and 20 integration tests (`node:test`; integration starts real servers on ports 4183–4185), plus legacy scripts. No statement to hand? Open `/` and upload the fictional `tests/fixtures/market.pdf`.

| Problem | Fix |
|---|---|
| `node:sqlite` not found | Use Node.js 24.12 or later (`node -v`) |
| Port 4174 in use | Stop the other copy of the server |
| API answers 503 | Set `CHUAJAI_API_KEYS`; see `.env.example` |
| Model looks unchanged after training | Reload the page; `ml/own/models/CURRENT` names the version in use |

Deploying for a bank app or LINE OA needs an HTTPS reverse proxy or cloud host in front of the server, key management, and logging that meets PDPA; the server never stores request data itself.

## 12. Repository map

| Path | Contents |
|---|---|
| `web/client/` | Client page |
| `pass/` | Training workspace, charts, styles |
| `src/` | config, ingest, domain, engine, service, governance, server |
| `ml/own/` | Classifier training, gate, promote, model versions ([README](ml/own/README.md)) |
| `ml/public/` | Public data fetch (data itself git-ignored) |
| `lab/`, `v4/`, root `*.mjs` | PDF reader, earlier prototypes, CSV demo ([notes](docs/legacy-prototype.md)) |
| `tests/` | Unit, integration, fictional fixtures (never served) |
| `docs/` | Architecture, API, model cards |
| `real/` | Tools for your own statements; `real/work/` is git-ignored |

## 13. Licences and attribution

Adapted MIT code and ideas from AI-Credit-Intelligence-System; public data from Netra Thai Accounting Synth (CC BY-SA 4.0); PDF.js (Apache-2.0, notice kept in `lab/vendor/`). Details in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and the review in [OPEN_SOURCE_REVIEW.md](OPEN_SOURCE_REVIEW.md). How to contribute: [CONTRIBUTING.md](CONTRIBUTING.md).
