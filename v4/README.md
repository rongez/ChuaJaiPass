# ChuaJai Pass V4 · local operating guide

From the repository root use Node 24.24 or compatible Node with built-in SQLite. No npm dependencies are needed to serve the app. Start the Ollama app and run `ollama list`. Install the tested model with `ollama pull llama3.2:3b` if needed. Keep only trusted local tags and disable cloud processing in Ollama. Start both previews with `APP_MODE=both node server.mjs`. Seller is http://127.0.0.1:4174/ and Demo is http://127.0.0.1:4173/. Select `APP_MODE=production` or `APP_MODE=demo` for a single interface. Stop with Ctrl+C.

The configuration example documents environment variables. Export them in the launch shell. Temperature is fixed at zero. The local expert only accepts 127.0.0.1 endpoints. Unavailable models may fall back to the configured local tag after HTTP 404. Other failures show manual review. To try Qwen after freeing enough disk space run `ollama create chuajai-qwen -f v4/Modelfile`, then `OLLAMA_MODEL=chuajai-qwen APP_MODE=both node server.mjs`. Run the benchmark before deployment. Model switching is server controlled. `LLM_PROVIDER=off` disables inference. For external preset guides only, set LLM_PROVIDER=openai, ENABLE_EXTERNAL_LLM=true and OPENAI_API_KEY via a secret manager. No external expert path exists. API integration is mock-tested only.

## Data flow and scope

PDF.js extracts locally. Receipt labels, transfer features and four-way classifier probabilities stay in the browser. Monthly evidence and repayment illustrations are deterministic. A local check is optional per selected transaction. Consent allows only broad direction, amount band, timing band, industry, frequency, relation, fixed topic tags, transfer flags, model class and a prior category. The local server refuses unrecognized fields. It uses the active income or expense skill with identity, behavior, attribution and audit guidance. Ollama chooses constrained fields from enumerations. The verifier checks domain, direction, subcategory, alternative and citation membership. The host supplies wording and never applies a prediction. Inspect a receipt before selecting Apply verified label. A matching source identifier does not guarantee that its passage supports every inference.

The ten stage folders describe logical work. Financial tools run in browser code. Seven legacy generic guide calls are independent of the per-row expert. The trace displays their distinct roles. No autonomous money movement, lender submission, bank authentication or credit decision. The expert does not read raw names, full statements, unstructured profile notes, exact amounts or vendor passwords. Alias collisions and partial months still need human review.

The KB uses JSON and supports Markdown with a one-line JSON metadata header and blank-line-separated passages. Add only reviewed public materials. Run `.venv/bin/python v4/index.py` to rebuild the bilingual 18-dimensional TF-IDF / truncated SVD vocabulary, then restart the app. SQLite in memory holds public passages and vectors. Exact terms and cosine similarity are ranked together after industry filtering. The vocabulary is deliberately small. Out-of-vocabulary entries may retrieve no relevant passage. ENABLE_RAG=false disables expert advice. The retrieval test compares keyword and hybrid modes. No external embedding service or customer index.

## Private examples

Use a different workspace alias and strong passphrase per owner. Without unlocking, labels stay in tab memory. Saving requires separate confirmation and a private merchant alias. The browser stores AES-GCM encrypted examples with a random salt and PBKDF2-SHA256 key derivation. Entries retain category, previous label, subcategory, alias, direction, profile identifier, industry, timestamp and verification flags. The key stays in memory. Reopen the same browser origin, workspace and profile to retrieve a matching alias in the same direction. Lock clears loaded examples. Revoke removes the unlocked workspace. Reset clears the current page only. Printed and exported files persist separately. This local vault is not a multi-user access control system. Deleting browser storage loses saved examples. No password recovery.

## Evaluation and maintenance

Use the existing Python 3.12 venv or install ml/requirements.txt in a fresh one. Activate it and run `sh ml/run.sh`. Candidate outputs stay under work/candidate. `node ml/review.mjs` checks base and stress thresholds. `node ml/review.mjs --promote-reviewed` requires all checks to pass and is for a human reviewer only. Recheck probability parity and commit a version after review. Never feed customer exports into this synthetic generator.

Run `node test.mjs`, `node lab/test.mjs`, `node pass/test.mjs`, `node v4/tests/unit.mjs`. Run `node v4/tests/live.mjs` with Ollama to overwrite the synthetic diagnostic results. For browser tests install Playwright and Chrome, run both local ports and execute `node pass/modes.cjs`, `node pass/browser.cjs`, `node v4/tests/browser.cjs`, `node browser.cjs` and `(cd lab && node browser.cjs)`. Browser tests create isolated ephemeral contexts. The price and adoption assumptions in Demo are fictional.

## Five-minute classroom script

- 0:00–0:45. Open Seller. Show the password field, account selector, language switch and consent. Explain why account transfers and family payments complicate income verification.
- 0:45–1:35. In Demo choose Restaurant and open the case. Filter Needs review. Inspect the ambiguous Makro purchase. Point out how a restaurant and a household may use the same store.
- 1:35–2:30. Enter a synthetic merchant alias, consent and ask the local expert. Compare the KB reference, statistical result and suggested alternative. Verify against a fictional receipt, choose a category and save a correction in a disposable workspace. Repeat across sessions and revoke.
- 2:30–3:20. Open the default fresh-market case. Check THB 57,420 digital sales, THB 22,230 retained and Grade B. Confirm review and print a private summary. Show the unresolved case alongside it.
- 3:20–4:20. Compare bank, nano-finance and cooperative assumptions. Double volume. Point out how a negative unit saving becomes a bigger loss. Change review workload or setup cost.
- 4:20–5:00. Show the stress-test hold, synthetic diagnostic results and the real-data pilot needed before any lending use.
