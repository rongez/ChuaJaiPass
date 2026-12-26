# Training record: which data, how much, and which model won (26 December 2026)

Run `npm run train:compare` (`ml/own/experiment.py`). Full numbers: `training.json`. Fixed random seeds. Real lines stay on the owner's Mac; only counts and rates appear here.

## What the model is trained for
One job: put each bank-statement line into one of 22 categories (`src/config/categories.json`), mainly to separate **customer sales** from everything else, so the app can total real sales and money kept for a lender. It does not score credit risk, decide loans or detect fraud. Fake-statement checks are fixed rules, not this model.

## Data used (every source has a reference)

| Source | Real or made up | Licence | Lines | Labels | Used in the model in use? |
|---|---|---|---|---|---|
| ChuaJai synthetic vendors (`ml/generate_synthetic.py`, plus made-up category, capital and large-order lines) | Made up | Ours | 225,480 | Known by construction | Yes |
| Hand-written format examples (`ml/own/seed_formats.csv`) | Made up | Ours | 84 | Written by hand | Yes |
| [Netra Thai Accounting Synth](https://huggingface.co/datasets/botnick/Netra-Thai-Accounting-Synth), bank-statement lines | Made up (Thai) | CC BY-SA 4.0 | 8,061 | Weak: Tum's rule | Yes |
| [US Bank Transaction Categories v2](https://huggingface.co/datasets/DoDataThings/us-bank-transaction-categories-v2), pinned revision 3e8d052 | Made up (English) | MIT | 68,000 in file; mapped lines tried (spending categories use debits only, income credits only) | 12 of 17 categories mapped by hand | **No**: it did not help (see below) |
| Owner's own Krungsri statements, reviewed in the app | **Real** | Private | 163 (Oct–Nov 2026, two shops, one owner) | Owner | **No**: test only, so the score is honest and the model can be shared |

Not used, with reasons: `ml/own/DATA_SOURCES.md` (no public Thai statement-line dataset exists; PaySim, IBM AML, Czech bank data and Thai news don't fit).

## Eight recipes compared

Main score: accuracy on the 163 real lines, none of which were in training. Second: the owner's-own-model test (October real lines in training, 144 November lines tested). Synthetic and public scores are shown apart and do not pick the winner.

| Recipe | Real accuracy (163) | False-sale value | Owner test (144) | Synthetic stress macro-F1 |
|---|---|---|---|---|
| **A current recipe (chuajai-v007)** | **98.8%** | 0.0% | 97.2% | 0.976 |
| B without the Thai public data | 94.5% | 0.0% | 96.5% | 0.973 |
| C Thai public data counted twice as much | 98.8% | 0.0% | 97.2% | 0.975 |
| D + US data, 300 lines a category | 98.8% | 0.0% | 97.2% | 0.975 |
| E + US data, 1,000 lines a category | 98.8% | 0.0% | 97.2% | 0.974 |
| F simpler model (C=0.5) | 96.9% | 0.0% | 96.5% | 0.972 |
| G more flexible model (C=8) | 98.8% | 0.0% | 96.5% | 0.975 |
| H US data + simpler model | 96.9% | 0.0% | 96.5% | 0.964 |

**Winner: A, the recipe already in use.** Nothing scored higher on real lines, and ties go to the simpler recipe, so **chuajai-v007 stays in use and no new version was made.** The Thai public data clearly helps (B loses 4.3 points). The US data neither helps nor hurts, so it stays out (no extra licence to carry).

## How sure is 98.8%?
161 of 163 lines right. The 95% range is 95.6% to 99.7%. The two misses are the only "rent" and the only "other" line, which is why macro-F1 reads 0.487: with one line in a class, one miss makes that class score zero. The real sample is all sales and stock purchases, with no loans, family money or salary, and the owner labelled it with the app's suggestion on screen. So it shows the model works on this owner's statements, not that it works for every seller. Tum's rule on its own also scores 98.8% here, so these 163 lines cannot yet show the model doing better than the rule.

## Business type and seller behaviour
- **Already in the model:** how big a credit is compared with the statement's usual credit, whether the sender repeats, time of day, round amounts. These are the seller-behaviour signals that separate a large customer order from owner money.
- **Business type: not added yet, on purpose.** No training source has business type, and the real lines mix two shops with no shop field, so a business-type feature could not be trained or checked. Next step: record the business type with each labelled file (the validation script already accepts `--shop`), collect at least two types with about 200 lines each, then test a `biz:` feature the same way as above.

## Rerun
```
.venv/bin/python ml/public/fetch_netra.py      # Thai public data (CC BY-SA 4.0)
.venv/bin/python ml/public/fetch_usv2.py       # US data, hash-checked (MIT), experiments only
npm run train:compare                          # writes docs/experiments/training.json
```
