# Statement checks

Looks for signs that a statement was edited or that its payments look made up. Code: `src/domain/integrity.mjs`, limits: `INTEGRITY` in `src/config/policy.mjs`.

**These are fixed rules, not a trained model.** There are no confirmed fraud cases to learn from, so no fraud accuracy can be claimed. A finding is a reason for a person to look, never proof of fraud. No finding does not prove a statement is genuine.

## What happens

| Result | Findings | Effect |
|---|---|---|
| File refused | Krungsri layout: running balance or totals do not add up | The file is not read; the seller is told to download it again |
| Stop | PDF made before its own payments; payments dated in the future; balances sent by CSV or API do not add up | No loan estimate (`CJ40`) |
| Check | Editing or office program; printed or saved again; changed after it was made; something placed on the page; amounts in another font; layout with no balance; a month copied; money in and out again; one main sender; a few repeated times; a jump in sales; large changes by the seller | Estimate stays, the case goes to a person (`CJ41`), and the printed pass lists the findings |

The loan rules themselves are unchanged.

## Tests

- `tests/unit/integrity.test.mjs`: each rule, plus cases it must leave alone.
- 16 made-up PDFs uploaded in a browser (`tests/fixtures/make-statement.mjs`), 26 December 2026. The clean one passed. Of 15 tampered ones, 14 were refused, stopped or marked. Before these checks 4 were refused and 11 got an estimate with no warning.
- `node ml/experiments/tamper.mjs`, 24 synthetic vendors, payment patterns only:

| Payments | Marked |
|---|---|
| Honest | 0 of 24 |
| Last month copied from the one before | 24 of 24 |
| One friend pays most of the sales | 24 of 24 |
| Invented sales at the same few times | 24 of 24 |
| Last month's sales times four | 23 of 24 |
| Own money sent round 6 times | 3 of 24 (126 of the 144 deposits were already not counted as sales) |
| Every sale raised by half | 0 of 24 |
| 100 extra small sales at random times | 0 of 24 |

The tampered examples were written by the same author as the rules, so these are checks that the rules work, not a measured fraud detection rate. The false alarm rate on genuine bank PDFs is unknown. The 163 labelled real payments gave no findings, but they carry no PDF details.

## What it cannot catch

- A careful forgery where every amount, balance and total is redone and the file details are cleaned. This is one of the 16 test files, and it passes.
- Real transfers from friends that look like ordinary small sales.
- Missing accounts, loans or cash.
- A changed copy of the app or of the printed pass. Everything runs on the seller's own device, so a lender must run the checks itself.
- Digital signatures: a signature is noticed but not verified.

## Before real lending

Get the data from the bank, not the seller. Thailand's dStatement service sends statements directly between banks; the Bank of Thailand describes it at <https://www.bot.or.th/en/financial-innovation/digital-finance/open-data/digital-bank-statement.html>. Then collect confirmed outcomes, measure false alarms on genuine statements, and set the limits again.
