# ChuaJai Pass

## For developers

Layout, decision order and layer rules: [docs/architecture.md](docs/architecture.md). How to test and where code goes: [CONTRIBUTING.md](CONTRIBUTING.md). Model cards: [classifier](docs/model-cards/classifier.md), [evidence engine](docs/model-cards/decision-engine.md). Run `npm test` and `npm run start:both` with Node 24. The app ships no sample data; fictional test data is in `tests/fixtures/`.

## Pages and API

Start with `npm start` (Node 24), then open:

- **Client page** http://127.0.0.1:4174/ for sellers: add PDF statements, see sales, money kept, the income score, an indicative loan amount, rate and repayment plans, and cash flow charts. Tap a category on any payment the model was unsure about and everything updates. Shows no model internals. English and Thai.
- **Training workspace** http://127.0.0.1:4174/train (the former seller view and lender demo, merged; the old http://127.0.0.1:4173/ redirects here): line-by-line review, one-click labels saved on this Mac, "Train model now", and the lender value demo.
- **API** http://127.0.0.1:4174/api/v1 for a bank app or LINE OA backend. Off until `CHUAJAI_API_KEYS` is set. See [docs/api.md](docs/api.md).

`APP_MODE=production npm start` serves only the client page and the API (no training workspace, no label writing, no retraining).

Loan estimates are indicative, from an unvalidated baseline: not a credit decision. Rules and Thai rate caps are in `src/config/policy.mjs` (LOAN) and [docs/model-cards/loan-offer.md](docs/model-cards/loan-offer.md).

## Proposal workflow and business value

The lender demo is part of the [training workspace](http://127.0.0.1:4174/train). See the [walkthrough, model reproduction and limitations](pass/README.md) for the seven-stage workflow, fitted logistic regression, A–D grade and lender economics. The [PDF lab](http://127.0.0.1:4174/lab/index.html) retains the earlier illustrative index. The remaining notes cover the [original CSV demo](http://127.0.0.1:4174/index.html).

Private classroom prototype for reviewing a market stall's gross QR receipts. No LINE OA, OCR, bank, bureau, partner, loan workflow or public deployment.

## Run

Use Node.js 24.12+ (tested on 24.22.3). From this repository run `node server.mjs` and open http://127.0.0.1:4174 on the same machine. No packages or API key required. Stop with Ctrl+C. Run `node test.mjs` to reproduce evaluation.txt. Optional end-to-end test with the server running and Chrome installed uses `npm install --no-save --package-lock=false playwright` then `node browser.cjs`.

Consent, open the synthetic sample, inspect March, change entry 1 to Other and watch March drop from ฿3,780 to ฿2,530. Click Why? or ask “ทำไม” for the selected entry. Explore V1 and reset. For a second pass choose sample.csv locally. Do not use real records.

## Inspect the flow

- parser.mjs accepts only plain UTF-8 CSV with header date,description,amount. Up to 500 lines of data and 64 KiB. Dates YYYY-MM-DD in 2000–2099, descriptions 1–60 Thai/English characters or spaces, nonzero signed THB with up to eight whole digits and two decimals. No quoting, thousands separators or formulas. Unknown words are masked after classification. No OCR or account matching. Duplicate rows count twice.
- core.mjs prioritizes refund/reversal markers, then own-account markers, then positive merchant credits such as QR SALE or PROMPTPAY MERCHANT. Other includes unclear transfers, fees and debits. High means an explicit marker, Low means unresolved. Neither is a probability. Manual overrides replace the rule label for aggregation. Check evidence before relabeling. Negative entries cannot become sales.
- app.mjs groups integer satang by month and counts sales and distinct sales dates. “Verified” is shorthand for passing the current label filter. Refunds are omitted, not subtracted. Cash, expenses, net income and missing months cannot be inferred.
- The isolated V1 sandbox uses fictional favorable ratings times the blueprint weights. No real ratings, stall documents, photos, location or bureau data. No validated mapping from flows to ratings exists. Assess necessity, consent, fairness, provenance and leakage before considering any signal.
- kb.mjs and SKILL.md define local help. Product rules come from this implementation and weights from the supplied V1 blueprint. [BOT context](https://www.bot.or.th/en/financial-innovation/sustainable-finance/Responsible-Lending.html) provides background only.

## Local-first explanations

Run Ollama locally with llama3.2:3b installed (check with `ollama list`, download once if necessary with `ollama pull llama3.2:3b`). Start the Ollama app or `ollama serve`, then `node server.mjs`. No hosted account or internet is needed after installing the runtime and weights. Ollama and model weights are separate local prerequisites, not copied into Git. Use only trusted local model tags. For offline-only operation disable cloud features in Ollama as well.

- Default `LLM_PROVIDER=ollama` uses [Ollama chat](https://docs.ollama.com/api/chat) at 127.0.0.1:11434. Override with `OLLAMA_MODEL=llama3.2:3b node server.mjs`. The initial screen shows configuration. After asking, the source line shows which provider actually responded.
- `LLM_PROVIDER=off node server.mjs` uses the built-in guide only.
- Optional external mode in zsh: run `read -rs 'OPENAI_API_KEY?API key: '`, then `export OPENAI_API_KEY`, then `LLM_PROVIDER=openai node server.mjs`. Stop with Ctrl+C and run `unset OPENAI_API_KEY`. Requires outbound HTTPS and access to gpt-4.1-mini. The [Responses API](https://developers.openai.com/api/reference/cli/resources/responses) uses store=false. Only the external adapter was mock-tested. An API key alone never enables it.

Restart the server after configuration or policy changes. provider.mjs loads SKILL.md and retrieves two curated KB variants by topic and language. The model selects one using constrained JSON. The server validates the index and supplies all displayed wording. It cannot produce open-ended text. Model requests contain the policy and one preset topic only. No uploaded data or user question goes to either provider. Failure, timeout or malformed replies fall back to Local guide, never another model. Tests cover both adapters and fallback. The live local model was checked in English and Thai.

Loopback only, static allowlist, origin check on POST, no application logs or database. Reset reloads the page. The original file and browser-managed history remain under user control. No authentication or rate limiting. Do not expose to a network.

## Evidence and limits

The Additional Effort (5%) evidence is runnable classification, correction, bilingual constrained help, comparative metrics and automated browser/privacy tests. test.mjs contains a separate hand-authored synthetic fixture set with four examples per class, including ambiguous unseen aliases. QR-first counts positive QR tokens before English exclusions. Priority rules check exclusions first and require stronger sale markers. Precision = correct predictions / predictions, recall = correct predictions / true examples. Macro-F1 averages class harmonic means. No training, independent field validation or inference about real performance. See evaluation.txt.

Next measure reviewer agreement, correction time and false sales on consented, independently labeled statements split by vendor, time and bank. For any future risk study define a default horizon first, collect lawful representative mature outcomes and measure event and non-event counts by subgroup. Require adequate precision from a sample-size analysis, out-of-time calibration, fairness and leakage checks and independent lender review. No fixed loan count or synthetic outcomes establish readiness.

## GitHub screening · 15 December 2026

Public GitHub repository metadata showed all unarchived. Last pushes in December 2026 except scorecardpy (July). Repository security-advisories endpoints returned empty lists, which cannot establish safety. Interface review only. No external implementation imported or runtime compatibility claimed. Before adoption pin releases, inspect dependency advisories and licenses, and test actual input contracts.

- [Papa Parse](https://github.com/mholt/PapaParse) MIT supports browser CSV. Broader dialects unnecessary for the restricted schema.
- [Frappe Lending](https://github.com/frappe/lending) GPL-3.0, [Fineract](https://github.com/apache/fineract) Apache-2.0 and [Mifos web app](https://github.com/openMF/web-app) MPL-2.0 are workflow references. Their backend or service APIs exceed a local review task.
- [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) and [docTR](https://github.com/mindee/doctr) Apache-2.0 require a separate image pipeline and measured Thai layout and numeric accuracy before use.
- [LightGBM](https://github.com/microsoft/LightGBM) MIT, [XGBoost](https://github.com/dmlc/xgboost) and [CatBoost](https://github.com/catboost/catboost) Apache-2.0 are later tabular challengers. [OptBinning](https://github.com/guillermo-navas-palencia/optbinning) Apache-2.0 and [scorecardpy](https://github.com/ShichenXie/scorecardpy) MIT could support interpretable comparisons. [SHAP](https://github.com/shap/shap) MIT explains fitted models. None supplies repayment labels or a required native browser interface here.

## Testing on your own statement

See `real/README_TH.md` (Thai). `real/convert.mjs` converts a Thai bank CSV export locally (BE dates, Thai months, deposit/withdrawal columns, quoted amounts) and masks account numbers, references and listed names. `real/evaluate.mjs` scores the rules against your own labels. Real files stay in `real/work/`, which git ignores.
