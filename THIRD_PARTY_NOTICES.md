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
