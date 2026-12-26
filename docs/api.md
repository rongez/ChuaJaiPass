# ChuaJai Pass API v1

For a bank's mobile app or a LINE Official Account backend. Stateless: nothing a request carries is stored. Every result is an **indicative estimate, not a credit decision**.

## Switch it on
```bash
CHUAJAI_API_KEYS="key-for-bank-app-0001,key-for-line-oa-0002" npm start
```
Keys are 16+ characters, comma-separated. With no keys the API answers `503`. Send `Authorization: Bearer <key>`. Limit: 60 requests a minute per key. Body up to 2 MB.

The server binds to 127.0.0.1. To reach it from a phone app or LINE, deploy it behind an HTTPS reverse proxy (or a cloud host) that terminates TLS. Never call it straight from a phone with a key inside the app: call it from your own backend.

## Endpoints
| Method | Path | Key | Purpose |
|---|---|---|---|
| GET | `/api/v1/health` | no | `{status, apiVersion, enabled}` |
| GET | `/api/v1/categories` | yes | Category keys, English and Thai names, direction |
| POST | `/api/v1/assess` | yes | Classify transactions and return summary, score, loan estimate, charts |

### POST /api/v1/assess
```json
{
  "transactions": [
    {"date":"2026-11-03","time":"08:15","amount":1250.50,"description":"QR PROMPTPAY IN","channel":"QRM","counterparty":"hashed-sender-id"},
    {"date":"2026-11-03","amount":-3000,"description":"ค่าเช่าแผง"}
  ],
  "verified": true,
  "consent": {"given": true, "at": "2026-12-19T10:00:00+07:00"},
  "corrections": [{"index": 1, "category": "rent"}]
}
```
- `amount`: signed THB (+ money in, − money out). `channel` optional: QRM, QR, PP, TRF, REV, BILL, INT, LN. `counterparty` optional, only used to spot repeat senders, never returned.
- Instead of `transactions` you may send `"source":"yourdata","yourdata":{...open-banking transactions...}` or `"source":"csv","csv":"date,description,amount\n..."`.
- `balance` optional: the balance after each payment, on every row and in statement order. If the balances do not add up there is no offer.
- `corrections`: the seller's choices from your app, by `index` in the returned `transactions` list and a category key from `/categories`. Send the same transactions again with corrections to get updated numbers.
- `verified`: the seller confirmed the statement is complete.

Response (money in baht):
```json
{
  "requestId":"…","apiVersion":"1.0.0","model":"chuajai-v007","engine":"engine-1.0.0","indicative":true,"disclaimer":"…",
  "summary":{"months":[{"month":"2026-09","sales":41200,"kept":12800,"costs":27100,"otherIncome":0,"debtPayments":0,"cashWithdrawals":0}],"totalSales":…,"totalKept":…,"consecutiveHistory":true,"rejectedLines":0},
  "score":{"value":86,"band":1,"status":"unvalidated-baseline","outcome":"READY","needsReview":0},
  "offer":{"available":true,"amount":71000,"annualRate":0.16,"rateMethod":"effective (reducing balance)","legalCapAnnualRate":0.25,
   "recommendedPlan":"weekly-52","reasons":{"en":["…"],"th":["…"]},
   "plans":[{"id":"daily-120","frequency":"daily","payments":120,"installment":607.5,"totalInterest":1899,"totalRepaid":72899,"recommended":false,"comfortable":false}]},
  "charts":{"moneyIn":[{"group":"sale","name":"Sales","amount":…,"share":0.97}],"moneyOut":[…],"weekly":[{"weekStart":"2026-09-01","sell":…,"buy":…}]},
  "transactions":[{"date":"2026-11-03","time":"08:15","amount":1250.5,"description":"QR PROMPTPAY IN","category":"sale","categoryId":1,"categoryName":"Sale","categoryNameTh":"…","needsReview":false}]
}
```
`statementCheck` in the response is `{"level":"none|check|stop","bankConfirmed":false,"findings":[{"code","level","message","messageTh"}]}`. `check` sends the case to a person; `stop` gives no offer. `none` does not prove the statement is genuine. See `docs/model-cards/statement-checks.md`.

Errors: `400` bad body, `401` key, `413` too large, `415` not JSON, `422` no valid transactions (with `details`), `429` rate limit, `503` API off.

## LINE OA flow
1. The seller sends a PDF or links a bank account in LINE. Your LINE bot backend (Messaging API webhook) reads the statement into transactions. PDF reading currently runs in the browser (lab/pdf.mjs); a server-side PDF reader is a follow-up.
2. The backend calls `POST /api/v1/assess` and replies with a Flex Message: loan amount, rate, recommended plan, and quick-reply buttons for each `needsReview` line (categories from `/categories`).
3. On a button tap, call `assess` again with `corrections` and send the updated estimate.

## Bank app flow
1. With the customer's consent, the app backend pulls account transactions (or Your Data / open-banking data, `source:"yourdata"`).
2. Call `assess`; show the offer card and plans; let the customer fix `needsReview` lines; call again with `corrections`.
3. The lender's own credit decision follows. This API never approves a loan.
