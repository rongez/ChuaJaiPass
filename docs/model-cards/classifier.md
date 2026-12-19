# Model card · chuajai statement-line classifier

| | |
|---|---|
| Current version | `ml/own/models/CURRENT` (chuajai-v001 on 2026-12-19) |
| Task | Four labels per statement line: sale, own_transfer, refund_reversal, other |
| Model | Multinomial logistic regression on character/word TF-IDF plus banded amount, time and sender-repeat features |
| Training data | Synthetic vendors V00–27 and `ml/own/seed_formats.csv`. No real labelled lines yet. |
| Code | Training `ml/own/train.py`; browser predictor `src/domain/classifier.mjs`; parity checked by `ml/own/promote.mjs` and `tests/unit/pass.test.mjs` |

## How it is used
Hard rules first (duplicates, refund and own-account markers, personal senders, mirrored transfers, merchant QR channel). The model may only suggest a label when it knows ≥ 50% of the word pieces and is ≥ 0.90 confident. Everything else goes to human review.

## Monitoring
`npm run monitor` (`src/governance/monitor.mjs`): PSI on confidence, predicted labels, known wording, amount, time and sender bands (0.10 amber, 0.25 red), plus correction rate and agreement on reviewed lines.

## Known weaknesses
- The amount band can outweigh wording: "SELF TRANSFER" ฿5,000 → own_transfer, ฿120 → sale 0.94. Add small own-transfer examples before the next retrain.
- Real accuracy is unknown until real labels exist. Report synthetic and real results separately.
