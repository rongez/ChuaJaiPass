# Validation report

Generated 2026-12-25 by `node ml/validation/run.mjs`. Classifier in use: chuajai-v007.

This report contains **counts and rates only** (no baht totals of the owner's business). The labelled real lines stay on the owner's Mac in `real/work/` (git-ignored); no descriptions, names, account numbers or single-line amounts are reproduced here.

## 1. Real-world validation

### All labelled lines

Source: the owner's own business bank statements (Krungsri), lines reviewed in the training workspace. Months: 2026-10, 2026-11. Lines: **163**.

| Measure | Result | What it means |
|---|---|---|
| App suggestion accepted by the owner | **98.2%** (160/163) | Share of reviewed lines where the category the app proposed (rules + model) was right |
| Model prediction correct, before the line was labelled | **93.9%** (153/163) | Out-of-sample: the model (chuajai-v002, chuajai-v003, chuajai-v005) had not seen these lines when it predicted |
| Sales value correctly found | **85.9%** | Share of true sales (in baht) the model labelled as sales |
| False-sale value | **0.0%** | Baht the model called sales that were not (the error a lender cares about most) |
| Corrected by the owner | 3 | Lines where the app's category was changed |

Per class (model prediction against the owner's label):

| Class | Lines | Precision | Recall |
|---|---|---|---|
| capital_in | 0 | 0.0% | – |
| other | 1 | 0.0% | 0.0% |
| rent | 1 | – | 0.0% |
| sale | 142 | 100.0% | 96.5% |
| stock_purchase | 19 | 88.9% | 84.2% |

By line size (model correct):

| Size | Lines | Correct |
|---|---|---|
| small (< ฿500) | 114 | 98.2% |
| medium (฿500–4,999) | 41 | 85.4% |
| large (≥ ฿5,000) | 8 | 75.0% |

**Limits.** The lines are the ones the owner reviewed, so they lean towards lines the app flagged; the review rate over whole statements is not in this file. All lines come from a short period, so a later-month test is still needed for a clean out-of-time figure. Two businesses (a bar and restaurant, and a dessert shop) were tested; give each shop its own label file and run with `--shop` to report them separately.

## 2. Failure analysis

### Where the current model confuses classes

**Synthetic stress (noisy wording)** · top confusions

| True class | Predicted | Lines | Share of that class |
|---|---|---|---|
| sale | other | 101 | 1.0% |
| other | sale | 54 | 29.0% |
| sale | own_transfer | 1 | 0.0% |
| equipment | packaging | 1 | 16.7% |

**Public Thai statements** · top confusions

| True class | Predicted | Lines | Share of that class |
|---|---|---|---|
| – | – | 0 | none |

**Real statements** · every confusion

| True class | Model predicted | Lines |
|---|---|---|
| sale | capital_in | 4 |
| stock_purchase | other | 3 |
| other | stock_purchase | 1 |
| rent | stock_purchase | 1 |
| sale | other | 1 |

### Error types, tested with invented look-alike lines

Each line below is made up to copy the shape of a known hard case and is run through the full app pipeline (rules, model and defaults) inside a normal month of QR sales.

| Error type | Expected | App result | Flagged for review | Risk if wrong |
|---|---|---|---|---|
| Friend repays a personal loan in small amounts | other | ✗ sale | yes | Inflates sales |
| Family top-up of a round amount | capital_in | ✓ capital_in | no | Inflates sales if missed |
| Large one-off catering order paid by transfer | sale | ✗ capital_in | no | Understates sales |
| Delivery platform payout | sale | ✓ sale | yes | Understates sales |
| Card machine settlement | sale | ✓ sale | yes | Understates sales |
| Supplier paid by plain transfer | stock_purchase | ✓ stock_purchase | no | None if default holds |
| Personal shopping paid from the shop account | personal | ✗ stock_purchase | yes | Overstates costs |
| Loan repayment with a bank wording | debt_payment | ✓ debt_payment | no | Hides existing debt |
| Own account transfer without SELF wording | own_transfer | ✓ own_transfer | no | Overstates costs |
| Electricity bill | utilities | ✓ utilities | no | Small |
| Refund to a customer | refund_reversal | ✓ refund_reversal | no | Small |
| Alcohol wholesaler (bar) | stock_purchase | ✓ stock_purchase | yes | None if default holds |

**9 of 12** look-alikes handled correctly. Failures: friend repays a personal loan in small amounts; large one-off catering order paid by transfer; personal shopping paid from the shop account.

**Root causes and mitigations**

- *Default rule:* any ordinary credit counts as a sale, so private transfers in (friends, family) can inflate sales. Mitigation: the review queue shows them to the seller; a lender should check transfers from repeat named senders.
- *Unseen wording:* new platform or bank wordings (delivery payouts, card settlements) fall back to the default. Mitigation: add the wording to `categories.json` or label a few lines and retrain.
- *Own accounts without SELF wording:* look like costs. Mitigation: own-account detection by matching transfers across the seller's accounts (mirrored lines) and the seller's confirmation.
- *Small samples:* rare classes in real data have few lines, so their precision and recall are unstable.

## 3. Fairness and over-indebtedness checks

ChuaJai Pass collects no gender, age, ethnicity or location, so fairness is checked across **business type** and **business size**, the groups the model could treat differently because their statements look different. The profiles below are synthetic (four months, same rules), so they test whether the rules behave consistently, not real-world outcomes.

| Business type | Size | Outcome | Score | Rate | Estimate | Estimate ÷ monthly sales | All debt payments ÷ money kept | Payable if sales −20% |
|---|---|---|---|---|---|---|---|---|
| Fresh-market stall | Small | READY | 79 | 19% | ฿28,000 | 0.55× | 32.4% | yes |
| Fresh-market stall | Medium | READY | 80 | 19% | ฿88,000 | 0.53× | 31.4% | yes |
| Fresh-market stall | Large | READY | 78 | 19% | ฿100,000 | 0.23× | 19.8% | yes |
| Dessert shop | Small | READY | 91 | 16% | ฿34,000 | 1.14× | 44.5% | yes |
| Dessert shop | Medium | READY | 92 | 16% | ฿99,000 | 1.14× | 43.9% | yes |
| Dessert shop | Large | READY | 93 | 16% | ฿100,000 | 0.39× | 14.7% | yes |
| Bar and restaurant | Small | READY | 79 | 19% | ฿100,000 | 0.45× | 22.4% | yes |
| Bar and restaurant | Medium | READY | 80 | 19% | ฿100,000 | 0.13× | 6.8% | yes |
| Bar and restaurant | Large | READY | 83 | 19% | ฿100,000 | 0.05× | 2.4% | yes |
| Noodle stall | Small | READY | 88 | 16% | ฿19,000 | 1.12× | 24.8% | yes |
| Noodle stall | Medium | READY | 86 | 16% | ฿62,000 | 1.13× | 25.6% | yes |
| Noodle stall | Large | READY | 89 | 16% | ฿100,000 | 0.71× | 30.5% | yes |

- Estimate ÷ monthly sales ranges by size: Small 0.45–1.14×, Medium 0.13–1.14×, Large 0.05–0.71×. Differences come from margin (money kept), steadiness and the ฿100,000 cap, not from business type itself.
- **Finding:** rates follow the evidence score, and the score rewards a high share of sales kept. Low-margin businesses such as fresh-market stalls (about 30% kept in these profiles) land in band 2 (19%) while dessert and noodle shops land in band 1 (16%), even with equally steady sales. That is a structural disadvantage for the target group; a lender should judge retention against a margin benchmark for the business type before pricing on it.
- Every estimate keeps all debt payments within 50% of money kept and stays payable in a month with sales 20% lower: **yes for all profiles above**.
- Real-data fairness needs outcomes from many sellers of each type; with two of the owner's own shops this cannot be measured yet. The classifier's accuracy by line size on real data is in section 1.

## 4. Over-indebtedness rules in force

| Rule | Setting |
|---|---|
| No estimate if existing loan repayments exceed | 30% of sales |
| All loan repayments (existing + new) at most | 50% of money kept before debt |
| New repayment at most | 50% of money kept and 20% of sales |
| Stress test | still payable if sales fall 20% with costs unchanged |
| Recommended plan | payment ≤ 50% of money kept in a slow period (25th percentile) |
| Amount caps | 1.5× monthly sales and ฿100,000; halved with under 3 months of history |
