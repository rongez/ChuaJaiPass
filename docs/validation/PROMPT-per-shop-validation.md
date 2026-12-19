# Reusable prompt: per-shop real-world validation

The rubric asks for real-world validation that a reviewer can trust. Code alone can't add more real data, so paste the prompt below into Claude (or follow it by hand) each time you have new statements.

---

I have Krungsri business-account statements from my shops: a bar and restaurant, and a dessert shop. In the ChuaJai Pass repo:

1. For each shop, open the training workspace (`npm start`, then http://127.0.0.1:4174/train), add that shop's PDFs only, and check or correct every line the app flags. Use a month that is **later** than November 2026 so the model has not trained on it.
2. Before switching shop, copy `real/work/labels/app-labels.csv` to `real/work/labels/<shop>.csv` (for example `bar.csv`, `dessert.csv`) and empty the original, so each shop has its own file. Everything stays in `real/work/` (git-ignored).
3. Run `node ml/validation/run.mjs --shop "Bar and restaurant=real/work/labels/bar.csv" --shop "Dessert shop=real/work/labels/dessert.csv"`.
4. Check `docs/validation/README.md` contains only counts and rates (no descriptions, names, account numbers or single-line amounts), then rebuild the spec (`docs/spec/build.sh`), commit `docs/validation/` and the spec HTML, and push.
5. Report for each shop: lines reviewed, model correct before labelling, sales value found, false-sale value, and the largest confusion, and say honestly what the sample size allows us to claim.

Do not commit the label files or any model trained on them without my approval.
