# Third-party notices

## AI-Credit-Intelligence-System

Source: https://github.com/hiralsarkar/AI-Credit-Intelligence-System (reviewed 2026-12-19, default branch).

Used in ChuaJai Pass:

- Overall layout (modules → decision engine → governance) described in `docs/architecture.md`.
- `src/config/policy.mjs`: single settings file, structure adapted from `04_decision_engine/constants.py`.
- `src/engine/signals.mjs`: one builder per module and a weighted aggregate that drops missing modules, adapted from `04_decision_engine/signal_aggregator.py`. ChuaJai's own risk formulas.
- `src/engine/decision.mjs`: fixed-order routing, reason codes, counterfactuals and narrative, adapted from `make_decision()` and `_counterfactuals()` in `04_decision_engine/engine.py`. Rewritten in JavaScript; pricing, RAROC and IFRS 9 steps not included.
- `src/engine/signals.mjs` `contributions()`: per-module share of the composite, adapted from `explain_signal_contributions()` in `04_decision_engine/explainability.py`.
- `src/ingest/contract.mjs` and `tests/unit/ingest.test.mjs`: the idea of explicit, tested data contracts from `tests/test_data_contracts.py`. No code copied.
- `src/governance/monitor.mjs`: the Population Stability Index formula (with the 1e-4 floor for empty buckets), the 0.10 and 0.25 PSI bands and the GREEN, AMBER and RED status pattern, adapted from `05_governance/monitoring_triggers.py` and rewritten in JavaScript.
- `src/governance/audit.mjs`: the idea of stable reason codes per decision and a decision record holding inputs, model version and engine version, from `04_decision_engine/explainability.py` and `04_decision_engine/audit_logger.py`. No code was copied for this file.

The project is distributed under the following licence:

```
MIT License

Copyright (c) 2026 Hiral Sarkar

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Netra Thai Accounting Synth (training data)

Source: https://huggingface.co/datasets/botnick/Netra-Thai-Accounting-Synth (fetched 2026-12-19, config `photos_all_types`, rows with `doc_type` = `bank_statement`, text fields only).
Licence: Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), https://creativecommons.org/licenses/by-sa/4.0/.

Used in ChuaJai Pass:

- `ml/public/fetch_netra.py` downloads the statement lines into `work/public/netra_statements.csv`. That file is git-ignored and is not redistributed with this repository.
- Every name, account and amount in the dataset is synthetic. Counterparty names after จาก/ไป/FROM/TO are removed before training.
- Labels were not in the dataset. ChuaJai adds them with its own rule (`ml/own/weak_labels.py`). Changes made: description trimmed, labels added.
- `ml/own/models/chuajai-v002.json` and the generated `ml/model.mjs` were trained partly on this data.

Share-alike note: whether trained model weights are "adapted material" under CC BY-SA 4.0 is not settled. To be safe, treat `chuajai-v002` (and later versions trained with the public file present) as licensed under CC BY-SA 4.0 with attribution to the dataset above if you share them outside the team. To train a model with no share-alike data, delete or move `work/public/netra_statements.csv` and retrain; `train.py` then skips the public source. The application code is not affected.

## US Bank Transaction Categories v2 (experiments only)

Source: https://huggingface.co/datasets/DoDataThings/us-bank-transaction-categories-v2, revision 3e8d052cb7b362fb1a04b6064d2331982553ea56 (fetched 2026-12-26). Licence: MIT. Synthetic.

- `ml/public/fetch_usv2.py` downloads `transactions-synthetic.csv` into `work/public/usv2/` (git-ignored, not redistributed) and checks its hash.
- `ml/own/experiment.py` maps 12 of its 17 categories to ChuaJai categories and adds amounts for candidates D, E and H. No model in use was trained on it (`docs/experiments/training.md`).
