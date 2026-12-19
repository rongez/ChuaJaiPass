# ChuaJai Pass · proposal and Siebel demonstration

> **2026-12-19:** the app no longer ships synthetic vendor cases, sample PDFs or business profiles. Both views start from an uploaded statement. Steps below that open the fictional vendor or the sample PDFs describe the earlier demo; the fictional data now lives in `tests/fixtures/` for tests only.

Start with Node 24 from the Git root using `node server.mjs`. Open http://127.0.0.1:4173/ in Chrome. The fitted model is packaged locally. No Python or model server is needed for inference. Ollama with llama3.2:3b is the default guide provider. Set LLM_PROVIDER=off for fixed text, or explicitly select LLM_PROVIDER=openai and set OPENAI_API_KEY in the server environment. Never put keys into files. External mode has only been mock-tested.

## Application modes

| Launch from the repository root | Interface |
|---|---|
| `node server.mjs` or `APP_MODE=demo node server.mjs` | Demo only at http://127.0.0.1:4173/ |
| `APP_MODE=production node server.mjs` | Production only at http://127.0.0.1:4174/ |
| `APP_MODE=both node server.mjs` | Both local previews with a header switch |

Use one launch command at a time. Stop the process with Ctrl+C before changing modes. In both-mode previews, switching asks for confirmation when a review or file is present. The destination starts with an empty session. Use production-only startup when the demo must be unavailable on the machine. The switch is a convenience for local testing, not an authorization boundary.

Production serves the PDF intake and evidence workflow with seven explanation guides. Its server excludes the synthetic case generator, lender scenarios, training reports, sample files, legacy pages and legacy help. Demo adds these teaching features. Both modes use the same fitted classifier and provider configuration. The seller screen has no environment badge or demo link. Demo can open the seller screen. Printed summaries identify whether the case came from synthetic data or an uploaded PDF. Test both interfaces with `node pass/modes.cjs` while running APP_MODE=both with Playwright and Chrome installed.

Production names the restricted interface only. It is a local prototype with a synthetic-trained classifier. No production authentication, consent registry, operational audit trail, bank integration or validated credit model is provided. A user-supplied PDF cannot be authenticated by this tool. Do not expose either port publicly.

In Demo, the original signed PDF lab lives at /lab/index.html and the CSV review at /index.html. The new workflow is separate so the seven-class expense test and original V1 ratings remain reviewable without being confused with the proposal model.

## Three-minute presentation

1. Consent and open the fictional two-account vendor. Of THB 57,420 in digital sales, THB 51,840 is merchant QR and THB 5,580 is likely PromptPay. Outflows are THB 35,190 after excluding verified self-transfers. THB 22,230 kept / THB 57,420 = 38.71%, grade B. These are invented demonstration figures.
2. Filter PromptPay. Mark a sender personal, then remove the exclusion. Toggle Thai reasons. Compare the four-class prediction with the final policy label. A vendor can correct a line and see updated monthly evidence. Changes invalidate review confirmation. The exclusion toggle re-evaluates every row sharing that alias and clears its overrides. Reset discards the session.
3. Confirm review. Point to the same grade above all three profiles. The bank saves about THB 61.67 per approval after residual labor and fees. Nano finance saves about THB 13.33 but cannot recover its setup cost at 2,400 approvals. The cooperative loses about THB 46.67 per approval. Double volume. Nano finance now recovers its investment, but the cooperative loses more. A scalable classifier can magnify a poor process. Ask which lender should redesign its workflow before adopting the software.
4. Restore defaults. Change labor, fee, loss or term in each card. Setting the bank's remaining minutes to zero reproduces the proposal's approximately THB 167 manual review and THB 87 savings at THB 80 per approved loan. Defaults deliberately include residual lender review. Product income and loss assumptions affect contribution, not operating savings. The simulator uses tenant-specific hypothetical economics, never a real lending policy or offer.
5. Open the training comparison. Show the trade-off between false-sale amounts and uncounted receipts. Explain that requiring human review costs time and may change economics. Pilot metrics should include actual minutes per case, overrides, adoption, complaints and errors by market, lender and vendor segment.

## Model and evaluation

The adapted generator and trainer come from the workspace ChuaJaiPass_Demo project. In an isolated Python 3.12 environment run these commands from the Git root.

```sh
python3 -m venv work/venv
. work/venv/bin/activate
python -m pip install -r ml/requirements.txt
sh ml/run.sh
node tests/unit/pass.test.mjs
node lab/test.mjs
node test.mjs
```

For browser testing install Playwright in your test environment and Chrome, start the preview, then run `node pass/browser.cjs`. Training writes generated CSVs and intermediate metrics under work/. Only the stress model, synthetic parity cases and two reports are needed for review. Never put customer files there or in Git.

Seeds 7 and 11 recreate the standard and harder synthetic datasets byte-for-byte. The 40 simulated vendors in each run are not independent pilot samples. Fit vendors 00–27 June–September and evaluate 28–39 October–November. The harder model trained on 52,604 of 112,909 rows and evaluated 11,347 unseen rows. Sender count and median use the available vendor window, including future rows relative to individual entries. This is a retrospective statement exercise. Rebuild rolling features before any event-time use. Synthetic channel markers and repeated templates make results optimistic.

The browser reproduces the Python character TF-IDF, categorical encoding, standardized numeric features and four-way softmax. The probability parity test uses 80 pre-engineered held-out vectors, not a guarantee of PDF feature parity. The application applies additional review rules. Only incoming personal PromptPay with a sender alias, a sale prediction of at least 0.70, 05:00–13:59 and less than THB 500 can enter likely sales automatically. This fixed pilot heuristic is not vendor-specific. Explicit merchant evidence, personal exclusions, refunds and own-account flags take priority. Matched opposite flows within five minutes flag possible cross-account transfers. They require verification unless separately known. Shared surnames are not extracted. A known personal sender is a vendor assertion, never inferred from a family relationship.

False-sale value = incorrect gross sale credits / all predicted gross sale credits. Median monthly error uses absolute relative errors per vendor-month net of refund debits, consistent with the supplied Python script. In the web grade, refunds are counted once as outflows. Held entries are treated as missed true labels in four-class macro-F1, with no fifth review class in the average. This policy test simulates abstention before resolution. The 5.26% stress error exceeds the 5% target. The supplied proposal Table 3 differs from these reruns. Never attribute these results to the PDF parser, full review workflow or real repayment behavior.

## Agent boundaries and limitations

Seven SKILL.md and KB.json pairs under pass/agents define stage-specific reminders. Browser code executes the stages and propagates corrections. Ollama selects a validated KB reminder per stage. It never receives the file, aliases, password, classifications, amounts or grade. The case-specific Thai reasons are deterministic. No autonomous credit decisions, lender API, LINE signup, multi-user consent registry, appeals queue, credit bureau, real pricing or repayment prediction are implemented.

PDF inputs support the existing Krungsri English text layout and signed generic rows. Only a source that actually identifies a merchant channel can establish a confirmed sale. Generic uploads lack the trained bank channels and often omit times and sender references. Unknown banks are encoded as unknown, missing hours use the training mean, and absent identifiers disable automatic likely sales. Bank categories and masked sender fragments may collide. Check the underlying receipts. Printing defaults to the summary. Select the optional masked ledger to include line-level evidence. Keep printouts private. Partial months, overlapping exports, cash, liability completeness and authenticity need human verification. Treat all grades as illustrative. Profiles may require more history or a lower budget share than the proposal's 50% ceiling. D remains manual review.


## Seller income pass

Open http://127.0.0.1:4174/ with APP_MODE=production or APP_MODE=both. Only the demo shows the environment and simulator. The seller receives an indicative grade and a checklist. All model confidence below 0.70 goes to human review. The proposed A/B/C paths and monthly guideline require the seller to confirm the source, zero skipped or unresolved entries and at least three consecutive observed months. The guideline is half the nonnegative average monthly kept amount rounded down to satang. Grade D remains manual review. No application is sent. No amount, price or term is promised. A person must check whether months are complete.
