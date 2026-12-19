# Model card · chuajai statement-line classifier

| | |
|---|---|
| Current version | `ml/own/models/CURRENT` (chuajai-v002 on 2026-12-19; chuajai-v001 kept for rollback) |
| Task | Six labels per statement line: sale, capital_in, own_transfer, refund_reversal, stock_purchase, other |
| Starting rule (Tum) | Money in is a sale and money out is buying stock, unless the line looks unusual. An unusually large credit is capital in (owner, family or loan money), not a customer payment. |
| "Unusually large" | Credit ≥ ฿10,000 and either ≥ 5× the statement's median credit, or a round thousand ≥ 3× the median. Settings in `src/config/policy.mjs` (`CAPITAL_RULE`) and `ml/own/weak_labels.py`. |
| Model | Multinomial logistic regression on character/word TF-IDF plus banded amount, time, sender-repeat, round-thousand and size-relative-to-statement features |
| Training data | Synthetic vendors V00–27; `ml/own/seed_formats.csv` (84 hand-written lines); 500 public synthetic Thai statements (Netra, CC BY-SA 4.0, weak-labelled with the rule). No real labelled lines yet. |
| Code | Training `ml/own/train.py`; browser predictor `src/domain/classifier.mjs`; parity checked by `ml/own/promote.mjs` and `tests/unit/pass.test.mjs` |

## Results (each source reported separately)
| Test set | What it measures | chuajai-v002 | Keyword rules |
|---|---|---|---|
| Synthetic, unseen vendors V28–39 | Learning the made-up patterns | macro-F1 0.987, false-sale value 0.2% | 0.757, 19.6% |
| Synthetic stress (noisy wording) | Robustness | 0.962, 0.8% | 0.719, 22.0% |
| Public Netra validation (379 lines) | Agreement with Tum's rule on Thai bank wording | 1.000 (all four labels present) | 1.000 |
| Real statements | Real-world accuracy | **Not measurable yet: no labelled real lines** | |

The public score is agreement with the rule that produced its labels, so it shows the model handles Thai bank wording, not that the rule is right. None of these numbers is real-world accuracy.

## How it is used
Hard rules first: duplicates, refund markers, personal senders, own-account markers (flag or wording such as SELF, OWN, โอนเอง), mirrored transfers, merchant QR (sale), interest or salary (other), loan or unusually large credit (capital in), household, loan and card payments. The model may override the default only when it knows ≥ 50% of the word pieces and is ≥ 0.90 confident. Whatever is left follows the default: credit → sale, debit → stock purchase. Only mirrored transfers with no own-account clue still go to review.

## Monitoring
`npm run monitor` (`src/governance/monitor.mjs`): PSI on confidence, predicted labels, known wording, amount, time and sender bands (0.10 amber, 0.25 red), plus correction rate and agreement on reviewed lines.

## Known weaknesses
- The default rule counts every ordinary credit as a sale. A friend repaying a loan in small amounts will be counted as income unless the sender is on the personal list.
- "Unusually large" is relative to the statement. A seller whose normal sales are large, or a statement with few credits, may need a different threshold.
- Real accuracy is unknown until real labels exist. Label one or two real months and retrain to get the first real score.
- Model files trained with the public data may carry CC BY-SA 4.0 share-alike terms. See `THIRD_PARTY_NOTICES.md`.
