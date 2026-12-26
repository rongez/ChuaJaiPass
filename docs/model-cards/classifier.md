# Model card · chuajai statement-line classifier

| | |
|---|---|
| Current version | `ml/own/models/CURRENT` (chuajai-v007 on 2026-12-25; earlier versions kept for rollback) |
| Task | 22 categories per statement line, listed in `src/config/categories.json`. Money in: sale, capital_in, loan_in, salary, rental_income, gov_support, interest. Money out: stock_purchase, rent, wages, utilities, fees, transport, packaging, equipment, tax, cash_withdrawal, debt_payment, personal. Either way: own_transfer, refund_reversal, other. |
| Starting rule (Tum) | Money in is a sale and money out is buying stock, unless the line looks unusual. An unusually large credit is capital in (owner, family or loan money), not a customer payment. |
| "Unusually large" | Credit ≥ ฿10,000 and either ≥ 5× the statement's median credit, or a round thousand ≥ 3× the median. Settings in `src/config/policy.mjs` (`CAPITAL_RULE`) and `ml/own/weak_labels.py`. |
| Model | Multinomial logistic regression on character/word TF-IDF plus banded amount, time, sender-repeat, round-thousand and size-relative-to-statement features |
| Training data | Synthetic vendors V00–27 plus generated lines for each category from the example wordings in `categories.json`; `ml/own/seed_formats.csv` (84 hand-written lines); 500 public synthetic Thai statements (Netra, CC BY-SA 4.0, weak-labelled with the rule); no real lines (`--no-real`, so the 163 real lines are a pure test). v007 adds synthetic large customer payments (3 to 12 times the usual sale, under ฿10,000) because the first real test showed they were mistaken for capital. Class weights are square-root balanced so a rare class can't swallow sales. |
| Data ledger | Exact counts, sources, licences and file hashes: [docs/experiments/training.md](../experiments/training.md). On 26 Dec 2026 eight training recipes were compared on the real lines; this recipe won and stays in use. Status and path to production: [docs/model-status-and-go-live.md](../model-status-and-go-live.md). |
| Code | Training `ml/own/train.py`; browser predictor `src/domain/classifier.mjs`; parity checked by `ml/own/promote.mjs` and `tests/unit/pass.test.mjs` |

## Results (each source reported separately)
| Test set | What it measures | chuajai-v007 | Keyword rules |
|---|---|---|---|
| Synthetic, unseen vendors V28–39 | Learning the made-up patterns | macro-F1 0.977, false-sale value 0.2% | 0.889, 18.9% |
| Synthetic stress (noisy wording) | Robustness | 0.986, 1.0% | 0.895, 21.7% |
| Public Netra validation (379 lines) | Agreement with Tum's rule on Thai bank wording | 1.000 | 1.000 |
| Real statements, 163 lines, two shops, one owner | Lines never trained on | accuracy 98.8%, macro-F1 0.487 | 98.8%, 0.487 |

The category lines in the synthetic set come from the same example wordings the rules use, so the synthetic score for those categories mostly shows the model learned that wording. The public score is agreement with the rule that produced its labels. The real sample holds no non-sale credit and was labelled with the suggestion on screen, so it cannot test false sales and may flatter both columns. Algorithm comparison, unseen-wording test and error-to-loan results: [docs/experiments](../experiments/README.md).

## How it is used
Hard rules first: duplicates, refund markers, own-account markers (flag or wording such as SELF, OWN, โอนเอง), mirrored transfers, merchant QR (sale), then category wording and bank channel codes from `categories.json` in its `match_order` (specific before generic), then an unusually large credit (capital in). The model may override the default only when it knows ≥ 50% of the word pieces and is ≥ 0.90 confident. Whatever is left follows the default: credit → sale, debit → buy stock. Generic "BILL PAYMENT" wording is left to the model and the default, because Tum's own labels count it as buying stock. Only mirrored transfers with no own-account clue still go to review.

## Monitoring
`npm run monitor` (`src/governance/monitor.mjs`): PSI on confidence, predicted labels, known wording, amount, time and sender bands (0.10 amber, 0.25 red), plus correction rate and agreement on reviewed lines.

## Known weaknesses
- The default rule counts every ordinary credit as a sale. A friend repaying a loan in small amounts will be counted as income unless the sender is on the personal list.
- "Unusually large" is relative to the statement. A seller whose normal sales are large, or a statement with few credits, may need a different threshold.
- Wording it has never seen: accuracy falls to 42% when whole phrasings are held out. The 0.90 confidence gate then lets it decide only 14% of those lines, and it is right on 95% of them; the rest go to the default rule or review.
- The model alone can still misread a large payment in unfamiliar wording. The app tests cover the full rule order, not the model alone.
- Real accuracy rests on 163 lines from one owner. More sellers and real non-sale credits come first.
- Model files trained with the public data may carry CC BY-SA 4.0 share-alike terms. See `THIRD_PARTY_NOTICES.md`.
