# Data to train the ChuaJai model: what exists (checked 26 Dec 2026)

Goal: more labelled statement lines for four labels (sale, own_transfer, refund_reversal, other). Current real data: 163 lines from one owner, macro-F1 0.487 (target 0.85). Gaps: other vendors, loans, family money, bare bank codes such as "PP RECEIVE". Only free sources are listed.

**Bottom line:** I found no public dataset of Thai bank-statement lines. The Bank of Thailand publishes only monthly totals, and statement lines are personal data. Public datasets can only help with English wording for "other" and refunds. The 0.487 will only move with more real Thai lines from more owners.

## Could help, with care

| Dataset | Real or synthetic | Licence | Language and size | Labels | How it helps |
|---|---|---|---|---|---|
| [US Bank Transaction Categories v2](https://huggingface.co/datasets/DoDataThings/us-bank-transaction-categories-v2) | Synthetic (templates) | MIT | English, 68,000 lines, `[debit]`/`[credit]` prefix | 17 spending categories | Map loan, bill, ATM, fee and income lines to **other**, and refunds to **refund_reversal**. US wording (Zelle, ACH), so use a low weight and never as test data. |
| [Indian Bank Statement Synthetic Dataset](https://huggingface.co/datasets/shashankshingare/Indian-Bank-Statements) | Synthetic | Apache-2.0 | English, 10k–100k statements (PDF + JSON) | None | Its UPI, NEFT, IMPS, reversal and cash narrations look like Thai PromptPay codes. You would have to label them. Also useful for testing the PDF reader. |
| [MoneyData Bank Transactions](https://data.mendeley.com/datasets/dnxtg6n4rv) | **Real**, anonymised | CC BY 4.0 | Language not stated, about 6,500 lines over 7 years | None stated | Real narrations from one account. Good for checking how the model handles a stranger's statement after you label a sample. Not Thai. |

## Will not help

- [PaySim](https://www.kaggle.com/datasets/ealaxi/paysim1) and [IBM AML-Data](https://github.com/IBM/AML-Data) (CDLA-Sharing-1.0): synthetic fraud and money-laundering data with no narration text.
- Berka / PKDD'99 Czech bank: real but uses Czech codes, licence unclear, and [its page](https://relational.fel.cvut.cz/dataset/Financial) didn't load.
- [Business Transactions](https://huggingface.co/datasets/utkarshugale/BusinessTransactions) (CC BY 4.0): LLM-generated merchant strings, some containing leftover generator text.
- [pythainlp/thai-financial-dataset](https://huggingface.co/datasets/pythainlp/thai-financial-dataset) (CC BY 4.0): Thai financial news, not transactions.
- [BOT payment statistics](https://zenodo.org/records/25089446) and [PromptPay usage tables](https://app.bot.or.th/BTWS_STAT/statistics/DownloadFile.aspx?file=PS_PT_018_ENG.PDF): monthly totals only. Usable as a sanity check, not for training.
- [SME transactions paper](https://arxiv.org/abs/2508.05425): real UK data, but not released.

## Tried on 26 Dec 2026
US v2 was added to training as candidates D, E and H (`ml/own/experiment.py`). Real-line accuracy stayed at 98.8%, so it is not in the model in use. Results: `docs/experiments/training.md`.

## Recommended order before the next retrain
1. **More real Thai lines, from more owners.** Use your other shop accounts and 3–5 vendors from the evidence kit, with consent. Aim for about 500 labelled lines from at least 3 owners. Test on an owner the model has not seen, not only on a later month.
2. **Write down the bare codes you see** ("PP RECEIVE", "X1", Thai bank short codes) with their correct label in `seed_formats.csv`. Label loans and family money explicitly as `other`.
3. **Only then** add US v2 as a low-weight "other/refund" source (about 2,000 mapped lines), and report real-data scores with and without it. Keep it only if the real score improves.
4. Keep every external source out of the real test set, and name each source and its licence in the report.
