# Contributing

## Setup
Node.js 24.12 or later (the server uses `node:sqlite`). No npm packages are needed to run or test. Python 3.12 only for retraining (`ml/requirements.txt`).

```sh
npm test               # unit + integration + legacy suites
npm run test:unit
npm run test:integration
npm run start:both     # demo on 4173, seller view on 4174
npm run monitor        # drift check on real/work/labels/*.csv
```

## Where code goes
See [docs/architecture.md](docs/architecture.md). Business rules go in `src/`, never in UI files. Policy numbers go only in `src/config/policy.mjs`. A browser module must be listed in `src/server/static.mjs` or the server returns 404.

## Adding a statement source
Write an adapter in `src/ingest/adapters/` that returns rows in the contract shape (`src/ingest/contract.mjs`), register it in `ADAPTERS` in `src/ingest/index.mjs`, add it to `src/server/static.mjs` if the browser loads it, and add tests in `tests/unit/ingest.test.mjs`. The Your Data adapter is provisional until the official specification is available.

## Rules for changes
- Every change to `src/` comes with a test in `tests/unit` (or `tests/integration` for routes).
- Changing a threshold or weight: bump `ENGINE_VERSION` and add a line to `docs/model-cards/decision-engine.md`.
- Reason codes are stable. Add new ones at the end of `src/engine/reasons.mjs`; never renumber or reuse.
- Changing classifier features: change `ml/own/train.py` and `src/domain/classifier.mjs` together; `promote.mjs` refuses a model whose browser output differs from sklearn.
- Test data goes in `tests/fixtures/` only. The app must not ship sample statements, synthetic cases or preset profiles.
- Never commit customer statements, label files or keys. `real/work/` and `work/` are git-ignored.
- Third-party code: check its licence first, copy only what it allows, and record it in `THIRD_PARTY_NOTICES.md`.

## Style
ES modules, no build step. `.editorconfig` sets line endings and charset.
