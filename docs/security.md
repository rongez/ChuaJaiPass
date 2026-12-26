# Security, privacy and consent

What protects sellers' data in ChuaJai Pass today, where it lives in the code, and what a hosted deployment still needs.

## Controls in place

| Area | Control | Where |
|---|---|---|
| Consent (client page) | Analysis button stays disabled until the seller ticks "I agree to have my statements analysed on this device". The time of consent is kept and printed on the income pass with a tamper-evident record ID. | `web/client/client.mjs` (`consentAt`, `#print`), `src/governance/audit.mjs` (`consent` field) |
| Consent (training page) | Same consent checkbox before any statement is read. | `pass/index.html`, `pass/ui.mjs` |
| Consent (API) | `POST /api/v1/assess` refuses a request without `consent:{given:true, at:<ISO time>}`; the response echoes it for the caller's audit trail. | `src/server/api.mjs` |
| Completeness confirmation | The seller ticks "I checked my statements" before a pass is READY (gate CJ05). | `src/engine/decision.mjs` |
| API keys | Off by default (503) until `CHUAJAI_API_KEYS` is set; keys of 16+ characters; compared as SHA-256 digests in constant time (`timingSafeEqual`); keys never logged or returned. | `src/server/api.mjs` |
| Rate limiting | 60 requests a minute per API key (429 above). | `src/server/api.mjs` |
| Input limits | PDF only, 8 MB per file, duplicate files rejected by SHA-256 (client); API body 2 MB, JSON only (415 otherwise); at most 5,000 rows; every row validated against the transaction contract. | `web/client/client.mjs`, `src/server/api.mjs`, `src/ingest/` |
| Data minimisation | Statement files and PDF passwords never leave the browser. Runs of 4+ digits (account, card, reference numbers) are masked at ingest. The API never returns sender references or model confidence. | `lab/pdf.mjs`, `src/ingest/contract.mjs`, `src/service/report.mjs` |
| Storage | Client page: memory only, cleared on reload. API: stateless, stores nothing. Training labels: `real/work/labels/app-labels.csv`, git-ignored, file mode 0600. | `src/server/training.mjs`, `.gitignore` |
| Retention | Training labels can be deleted by age: `node real/retention.mjs --older-than-days 365`. Proposed policy: keep labels at most 12 months, delete earlier if the seller asks. | `real/retention.mjs` |
| Web hardening | Server binds to 127.0.0.1; Host header checked; allow-list of files (404 otherwise); CSP `default-src 'self'`, `frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'none'`; `Cache-Control: no-store`; `X-Content-Type-Options: nosniff` on the API. | `src/server/app.mjs`, `src/server/static.mjs` |
| Training endpoints | `/labels` and `/retrain` accept same-origin JSON only (403 otherwise) and do not exist in production mode. | `src/server/app.mjs` |
| Audit | Each income pass can carry a record with a SHA-256 fingerprint of the lines and labels, model and engine versions, outcome, reason codes and consent; `verifyRecord()` detects edits. | `src/governance/audit.mjs` |
| AI explanations | The local model (Ollama) receives preset help topics only, never statement data; external providers are off unless configured. | `src/server/provider.mjs` |
| AI hints | Off by default and absent in production mode. When `SUGGEST_MODEL` is set, the masked wording, direction, amount, time and typical credit of an unsure payment go to Ollama on 127.0.0.1 only; cloud model names are refused. The answer is limited to the category list and never applied without a tap, so wording that tries to instruct the model can at most produce a wrong hint. | `src/server/suggest.mjs` |

Tests covering these: `tests/integration/server.test.mjs` (headers, allow-list, same-origin, API auth, consent, limits, production mode) and `tests/unit/governance.test.mjs` (record tamper check).

## Threats and responses

| Threat | Response |
|---|---|
| Someone calls the API without permission | Keys required; off by default; rate limited |
| A key leaks | Remove it from `CHUAJAI_API_KEYS` and restart; one key per partner so others keep working |
| Another website tries to write labels or start training | Same-origin and content-type checks; endpoints absent in production |
| A seller's statement is exposed | Files stay in the browser; the server never receives PDFs; masked text only |
| A seller uploads an edited or invented statement | Statement checks refuse, stop or mark it (`src/domain/integrity.mjs`); a careful forgery can still pass, so a lender must confirm with the bank |
| A printed pass is edited | Record ID and hash change; `verifyRecord()` fails |
| Real labels reach the public repository | `real/work/` is git-ignored; models trained on real labels are not committed without the owner's approval |

## Still needed for a hosted service (PDPA)

- HTTPS in front of the server; key management per partner (rotation, expiry).
- A privacy notice in Thai and English naming the controller, purpose, lawful basis (consent), retention and the seller's rights (access, deletion, withdrawal of consent).
- Data processing agreements with lending partners; a record of processing activities.
- Request logging without personal data (request ID, key ID, time, outcome) and a breach response procedure.
- An independent security review and penetration test before real sellers use a hosted version.
