# The ChuaJai model (your own classifier)

A small model you train on your own labelled statement lines. 22 categories, listed with their Thai names, wording and rule order in `src/config/categories.json` (the one file to edit to add or change a category: the app, the rules and training all read it). Money in: sale, capital in, loan received, salary, rental income, government support, interest. Money out: buy stock, stall/shop rent, staff wages, utilities & phone, market & bank fees, transport & fuel, packaging & supplies, equipment & repairs, tax, cash withdrawal, debt payment, personal. Either way: own transfer, refund, other. It runs in the browser on your Mac. llama3.2:3b is not used for classification; it only writes explanations.

## The starting rule
Money in is a sale and money out is buying stock, unless the line looks unusual. A credit of at least ฿10,000 that is 5× the statement's usual credit (or a round thousand at 3×) is **capital in**, not a customer payment. Wording that matches a category (salary, rent, electricity, fuel, ATM and so on) goes to that category instead. The rule is in `weak_labels.py` (training) and `src/domain/classifier.mjs` (app); the numbers are in `src/config/policy.mjs`.

## What is in v7 (chuajai-v007)
The shipped model. Same recipe as v5 below, plus synthetic large customer payments and **no real lines** (`.venv/bin/python ml/own/train.py --no-real`). Results: [docs/experiments](../../docs/experiments/README.md).

## What was in v5 (chuajai-v005, local only)
Trained on synthetic statements (40 made-up vendors) plus generated lines for each category, 84 hand-written lines (`seed_formats.csv`), 500 public synthetic Thai statements (Netra dataset, CC BY-SA 4.0, labelled with the rule above; fetch with `.venv/bin/python ml/public/fetch_netra.py`) and your 144 labelled lines from November 2026. Real accuracy can't be measured until you have labels from a second month. Earlier versions are kept for rollback (`node ml/own/promote.mjs chuajai-v004`).

## One click in the seller view (easiest)
1. After **Review my payments**, the payment review shows the lines the model was not sure about, with one button per category. Click the right one. Each click is saved straight away to `real/work/labels/app-labels.csv` on this Mac (git-ignored). **Keep the current guess for all** saves the rest as they are.
2. Click **Train model now**. The server runs `ml/own/retrain.sh` (about a minute), switches to the new version and the page re-labels your statement with it. Your own choices stay. The result line shows the real-line score once there are enough labelled lines in a later month (20 or more), otherwise it says so.
3. If you label the same line again, the newest label wins.

## Label → retrain → use by hand (about 5 minutes)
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
- **Public**: the Netra validation statements. Labels come from the rule, so this is agreement with the rule.
- **Real**: your labels, split by time. Earlier months train, the latest ~25% of lines (or `--real-test-from YYYY-MM`) test. It also shows the model without your labels and a keyword-rules baseline on the same lines. Needs at least 20 test lines.
Reports: `ml/own/models/chuajai-vNNN.report.json`. Every version is kept with its data hash and settings.

## How the app uses it
Hard rules go first (duplicates, refund and own-account markers, your personal-sender list, mirrored transfers, merchant-QR channel). Then the model may change the default only when it knows the wording (≥50% of word pieces seen in training) and is ≥0.90 confident. Anything left follows the starting rule: credit → Likely sale, debit → Business cost (stock). Only mirrored transfers with no own-account clue go to Review. Amounts and times are bands, so an unusual amount can no longer push the model to "other · 1.000" (the old model's problem: it was trained on synthetic channel/bank codes and small amounts that these PDFs never contain).

Features (same in `train.py` and `src/domain/classifier.mjs`): description words and 3–4 character pieces, direction, amount band, time band, sender repeat band, round-hundred and round-thousand flags, and size relative to the statement's median credit. `promote.mjs` refuses a version if the browser code disagrees with sklearn.

## Check for drift
`npm run monitor` (or `node src/governance/monitor.mjs`) compares your label files with what the model was tested on and reports GREEN, AMBER or RED.
