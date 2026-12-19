# Model card · chuajai statement-line classifier

| | |
|---|---|
| Current version | `ml/own/models/CURRENT` (chuajai-v005 on 2026-12-19; earlier versions kept for rollback) |
| Task | 22 categories per statement line, listed in `src/config/categories.json`. Money in: sale, capital_in, loan_in, salary, rental_income, gov_support, interest. Money out: stock_purchase, rent, wages, utilities, fees, transport, packaging, equipment, tax, cash_withdrawal, debt_payment, personal. Either way: own_transfer, refund_reversal, other. |
| Starting rule (Tum) | Money in is a sale and money out is buying stock, unless the line looks unusual. An unusually large credit is capital in (owner, family or loan money), not a customer payment. |
| "Unusually large" | Credit ≥ ฿10,000 and either ≥ 5× the statement's median credit, or a round thousand ≥ 3× the median. Settings in `src/config/policy.mjs` (`CAPITAL_RULE`) and `ml/own/weak_labels.py`. |
| Model | Multinomial logistic regression on character/word TF-IDF plus banded amount, time, sender-repeat, round-thousand and size-relative-to-statement features |
| Training data | Synthetic vendors V00–27 plus generated lines for each category from the example wordings in `categories.json`; `ml/own/seed_formats.csv` (84 hand-written lines); 500 public synthetic Thai statements (Netra, CC BY-SA 4.0, weak-labelled with the rule); 144 of Tum's own labelled lines (Nov 2026, saved from the app). Class weights are square-root balanced so a rare class can't swallow sales. |
| Code | Training `ml/own/train.py`; browser predictor `src/domain/classifier.mjs`; parity checked by `ml/own/promote.mjs` and `tests/unit/pass.test.mjs` |

## Results (each source reported separately)
| Test set | What it measures | chuajai-v005 | Keyword rules |
|---|---|---|---|
| Synthetic, unseen vendors V28–39 | Learning the made-up patterns | macro-F1 0.969, false-sale value 0.2% | 0.889, 19.6% |
| Synthetic stress (noisy wording) | Robustness | 0.975, 1.0% | 0.895, 22.3% |
| Public Netra validation (379 lines) | Agreement with Tum's rule on Thai bank wording | 1.000 | 1.000 |
| Real statements | Real-world accuracy | **Not measurable yet**: Tum's 144 labelled lines are all from one month, so there is no later month to test on | |

The category lines in the synthetic set come from the same example wordings the rules use, so the synthetic score for those categories mostly shows the model learned that wording. The public score is agreement with the rule that produced its labels. None of these numbers is real-world accuracy.

## How it is used
Hard rules first: duplicates, refund markers, own-account markers (flag or wording such as SELF, OWN, โอนเอง), mirrored transfers, merchant QR (sale), then category wording and bank channel codes from `categories.json` in its `match_order` (specific before generic), then an unusually large credit (capital in). The model may override the default only when it knows ≥ 50% of the word pieces and is ≥ 0.90 confident. Whatever is left follows the default: credit → sale, debit → buy stock. Generic "BILL PAYMENT" wording is left to the model and the default, because Tum's own labels count it as buying stock. Only mirrored transfers with no own-account clue still go to review.

## Monitoring
`npm run monitor` (`src/governance/monitor.mjs`): PSI on confidence, predicted labels, known wording, amount, time and sender bands (0.10 amber, 0.25 red), plus correction rate and agreement on reviewed lines.

## Known weaknesses
- The default rule counts every ordinary credit as a sale. A friend repaying a loan in small amounts will be counted as income unless the sender is on the personal list.
- "Unusually large" is relative to the statement. A seller whose normal sales are large, or a statement with few credits, may need a different threshold.
- Real accuracy is unknown until real labels exist. Label one or two real months and retrain to get the first real score.
- Model files trained with the public data may carry CC BY-SA 4.0 share-alike terms. See `THIRD_PARTY_NOTICES.md`.
