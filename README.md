# ChuaJai Pass

Private classroom prototype for reviewing a market stall's gross QR receipts. No LINE OA, OCR, bank, bureau, partner, loan workflow or public deployment.

## Run

Use Node.js 24.12+ (tested on 24.22.3). From this repository run `node server.mjs` and open http://127.0.0.1:4173 on the same machine. No packages or API key required. Stop with Ctrl+C. Run `node test.mjs` to reproduce evaluation.txt. Optional end-to-end test with the server running and Chrome installed uses `npm install --no-save --package-lock=false playwright` then `node browser.cjs`.

Consent, open the synthetic sample, inspect March, change entry 1 to Other and watch March drop from ฿3,780 to ฿2,530. Click Why? or ask “ทำไม” for the selected entry. Explore V1 and reset. For a second pass choose sample.csv locally. Do not use real records.

## Inspect the flow

- parser.mjs accepts only plain UTF-8 CSV with header date,description,amount. Up to 500 lines of data and 64 KiB. Dates YYYY-MM-DD in 2000–2099, descriptions 1–60 Thai/English characters or spaces, nonzero signed THB with up to eight whole digits and two decimals. No quoting, thousands separators or formulas. Unknown words are masked after classification. No OCR or account matching. Duplicate rows count twice.
- core.mjs prioritizes refund/reversal markers, then own-account markers, then positive merchant credits such as QR SALE or PROMPTPAY MERCHANT. Other includes unclear transfers, fees and debits. High means an explicit marker, Low means unresolved. Neither is a probability. Manual overrides replace the rule label for aggregation. Check evidence before relabeling. Negative entries cannot become sales.
- app.mjs groups integer satang by month and counts sales and distinct sales dates. “Verified” is shorthand for passing the current label filter. Refunds are omitted, not subtracted. Cash, expenses, net income and missing months cannot be inferred.
- The isolated V1 sandbox uses fictional favorable ratings times the blueprint weights. No real ratings, stall documents, photos, location or bureau data. No validated mapping from flows to ratings exists. Assess necessity, consent, fairness, provenance and leakage before considering any signal.
- kb.mjs and SKILL.md define local help. Product rules come from this implementation and weights from the supplied V1 blueprint. [BOT context](https://www.bot.or.th/en/financial-innovation/sustainable-finance/Responsible-Lending.html) provides background only.

## Optional AI

In zsh run `read -rs 'OPENAI_API_KEY?API key: '`, then `export OPENAI_API_KEY`, then start or restart `node server.mjs` from that shell. Unset with `unset OPENAI_API_KEY` after stopping. Requires outbound HTTPS and API access to gpt-4.1-mini. [Responses API](https://developers.openai.com/api/reference/cli/resources/responses) uses store=false and a fixed pair of KB phrasings. Only exact matches display as AI-selected. Missing credentials, errors, timeout or invalid wording use Local guide. Mock-tested only. No free text or uploaded data reaches the model. Keep keys out of files and screenshots.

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
