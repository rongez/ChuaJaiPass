# The ChuaJai model (your own classifier)

A small model you train on your own labelled statement lines. Four labels: `sale` (QR sale), `own_transfer`, `refund_reversal`, `other`. It runs in the browser on your Mac. llama3.2:3b is not used for classification; it only writes explanations.

## What is in v1 (chuajai-v001)
Trained on synthetic statements (40 made-up vendors) plus ~55 hand-written wording examples for PDF and Krungsri formats (`seed_formats.csv`). **No real labelled lines yet**, so it has no measured real-world accuracy. Each retrain with your labels makes it more yours.

## Label → retrain → use (about 5 minutes)
1. In the seller view, review your PDF. Correct any wrong labels. When everything is checked, tick "I checked coverage, labels…" (then every reviewed line is exported, not only the ones you changed).
2. Click **Download labels to train my model**. Move the file into `real/work/labels/` (git-ignored, stays on your Mac).
   Or label in Terminal: `node ml/own/label.mjs real/work/labels/<file>.csv` (also reads `statement_to_label.csv` from `real/convert.mjs`).
3. Retrain and switch the app to the new version:
   ```
   cd ~/"Documents/AI for Business/ChuaJaiPass"
   sh ml/own/retrain.sh "added November labels"
   ```
4. Reload the page. No server restart needed. Each line shows `Model chuajai-v00N`.

Roll back any time: `node ml/own/promote.mjs chuajai-v001`. Older files named `own-vNNN` still load the same way.

## How it is tested (kept separate in every report)
- **Synthetic**: unseen synthetic vendors V28–39, Oct–Nov. Says nothing about real statements.
- **Real**: your labels, split by time. Earlier months train, the latest ~25% of lines (or `--real-test-from YYYY-MM`) test. It also shows the model without your labels and a keyword-rules baseline on the same lines. Needs at least 20 test lines.
Reports: `ml/own/models/chuajai-vNNN.report.json`. Every version is kept with its data hash and settings.

## How the app uses it
Hard rules go first (duplicates, refund and own-account markers, your personal-sender list, mirrored transfers, merchant-QR channel). Then the model may suggest **Likely sale**, **Own transfer** (credits only) or **Refund**, but only when it knows the wording (≥50% of word pieces seen in training) and is ≥0.90 confident. Otherwise the earlier rules decide, and anything left goes to Review. Amounts and times are bands, so an unusual amount can no longer push the model to "other · 1.000" (the old model's problem: it was trained on synthetic channel/bank codes and small amounts that these PDFs never contain).

Features (same in `train.py` and `src/domain/classifier.mjs`): description words and 3–4 character pieces, direction, amount band, time band, sender repeat band, round-hundred flag. `promote.mjs` refuses a version if the browser code disagrees with sklearn.

## Check for drift
`npm run monitor` (or `node src/governance/monitor.mjs`) compares your label files with what the model was tested on and reports GREEN, AMBER or RED.
