"""Generate a clearly SYNTHETIC multi-bank statement dataset for ChuaJai Pass.
No real customer data is used. Ground-truth labels are known by construction.
Usage: python generate_synthetic.py [out.csv] [seed] [hard]"""
import sys, random, csv, datetime as dt
OUT = sys.argv[1] if len(sys.argv) > 1 else "synthetic_statements.csv"
SEED = int(sys.argv[2]) if len(sys.argv) > 2 else 7
HARD = len(sys.argv) > 3 and sys.argv[3] == "hard"  # stress test: more look-alike P2P money, poorer descriptions
FRIEND_P = 0.30 if HARD else 0.05
TRUNC_P = 0.25 if HARD else 0.06
rng = random.Random(SEED)
BANKS = ["KBANK", "SCB", "KTB"]
FIRST = ["Somchai","Lek","Noi","Daeng","Nok","Pim","Ploy","Arun","Malee","Sombat","Wan","Kanya","Tong","Jit","Boon","Chai","Fon","Ning","Oat","Pong"]
LAST = ["S.","K.","P.","T.","W.","R.","J.","C.","B.","N."]
MERCHANT_DESC = {"KBANK": "K SHOP QR PAYMENT REF{r}", "SCB": "PROMPTPAY MAE MANEE {r}", "KTB": "THUNG NGERN QR RECEIVE {r}"}
P2P_DESC = {"KBANK": "TRANSFER FROM {n}", "SCB": "PROMPTPAY TRF FR {n}", "KTB": "PP RECEIVE {n}"}
OWN_IN = {"KBANK": "TRANSFER FROM {n} {b} X{a}", "SCB": "TRF FR {n} {b} X{a}", "KTB": "RECEIVE {n} {b} X{a}"}
OWN_OUT = {"KBANK": "TRANSFER TO {n} {b} X{a}", "SCB": "TRF TO {n} {b} X{a}", "KTB": "TRANSFER {n} {b} X{a}"}
def person(): return f"{rng.choice(FIRST)} {rng.choice(LAST)}"
rows = []
HOLDER = {}
def add(v, acct, bank, ts, amt, direction, channel, desc, cp, label):
    rows.append(dict(SYNTHETIC="YES", vendor_id=f"V{v:02d}", account_holder=HOLDER[v], account_id=acct, bank=bank,
        timestamp=ts.isoformat(timespec="minutes"), amount=round(amt, 2), direction=direction,
        channel=channel, description=desc, counterparty=cp, label=label))
start = dt.date(2026, 6, 1)
for v in range(40):
    owner = f"{rng.choice(FIRST).upper()} {rng.choice(LAST)}"; HOLDER[v] = owner
    nacc = rng.choice([1, 2, 2, 2, 3])
    banks = rng.sample(BANKS, nacc)
    accts = [(f"V{v:02d}-{b}-{rng.randint(1000,9999)}", b) for b in banks]
    merchant_share = rng.uniform(0.3, 0.95)     # share of sales via merchant QR vs personal PromptPay
    base = rng.uniform(500, 2200)                # mean daily digital sales (THB)
    regulars = [person() for _ in range(rng.randint(5, 15))]
    friends = [person() for _ in range(rng.randint(2, 5))]
    ref = rng.randint(100000, 900000)
    for day in range(183):  # ~6 months
        d = start + dt.timedelta(days=day)
        if rng.random() < 0.12: continue  # day off
        season = 0.8 if d.month in (8, 9) and rng.random() < 0.5 else 1.0  # rainy-season dip
        target = base * season * rng.uniform(0.6, 1.4)
        tot = 0
        while tot < target:
            amt = max(10, round(rng.lognormvariate(4.3, 0.6)))
            ts = dt.datetime.combine(d, dt.time(rng.choice([5,6,6,7,7,7,8,8,9,10,11,12,16,17]), rng.randint(0,59)))
            acct, bank = rng.choice(accts)
            ref += 1
            if rng.random() < merchant_share:
                desc = MERCHANT_DESC[bank].format(r=ref)
                if rng.random() < TRUNC_P: desc = desc.split()[0]  # truncated description
                add(v, acct, bank, ts, amt, "CR", "QRM", desc, "", "sale")
            else:
                cp = rng.choice(regulars) if rng.random() < 0.4 else person()
                add(v, acct, bank, ts, amt, "CR", "PP", P2P_DESC[bank].format(n=cp.upper()), cp, "sale")
            tot += amt
            # occasional reversal of a failed payment / customer refund
            if rng.random() < 0.01:
                kind = rng.random()
                if kind < 0.5:
                    add(v, acct, bank, ts + dt.timedelta(minutes=rng.randint(3, 90)), amt, "DR", "REV" if rng.random()<0.7 else "TRF",
                        f"REFUND QR REF{ref}" if rng.random()<0.6 else f"REVERSAL {ref}", "", "refund_reversal")
                else:
                    add(v, acct, bank, ts + dt.timedelta(minutes=rng.randint(3, 600)), amt, "CR", "REV",
                        f"REVERSE FAILED TRF {ref}" if rng.random()<0.7 else f"RETURN {ref}", "", "refund_reversal")
        # own-account transfers between linked accounts
        if nacc > 1 and rng.random() < 0.15:
            (a1, b1), (a2, b2) = rng.sample(accts, 2)
            amt = rng.choice([500, 1000, 1500, 2000, 3000, 5000, rng.randint(300, 4000)])
            ts = dt.datetime.combine(d, dt.time(rng.randint(12, 21), rng.randint(0, 59)))
            last2 = a2[-4:]; last1 = a1[-4:]
            add(v, a1, b1, ts, amt, "DR", "TRF", OWN_OUT[b1].format(n=owner, b=b2, a=last2), owner, "own_transfer")
            add(v, a2, b2, ts + dt.timedelta(minutes=rng.randint(0, 2)), amt, "CR", "TRF", OWN_IN[b2].format(n=owner, b=b1, a=last1), owner, "own_transfer")
        # other credits: family, friend repayment (hard case), loan, interest
        r = rng.random()
        acct, bank = rng.choice(accts)
        if r < FRIEND_P:
            cp = rng.choice(friends + ([person()] if HARD else []))
            amt = rng.choice([100, 150, 200, 300, 500, rng.randint(50, 400)])  # looks like a sale
            add(v, acct, bank, dt.datetime.combine(d, dt.time(rng.randint(6, 20), rng.randint(0,59))), amt, "CR", "PP", P2P_DESC[bank].format(n=cp.upper()), cp, "other")
        elif r < FRIEND_P + 0.03:
            cp = person()
            add(v, acct, bank, dt.datetime.combine(d, dt.time(rng.randint(8, 22), rng.randint(0,59))), rng.choice([1000,2000,3000,5000]), "CR", "TRF", P2P_DESC[bank].format(n=cp.upper()), cp, "other")
        elif r < FRIEND_P + 0.033:
            add(v, acct, bank, dt.datetime.combine(d, dt.time(10, 0)), rng.choice([5000, 10000, 20000]), "CR", "LN", "LOAN DISBURSEMENT", "", "other")
        if d.day == 25:
            add(v, acct, bank, dt.datetime.combine(d, dt.time(23, 59)), round(rng.uniform(1, 40), 2), "CR", "INT", "INTEREST", "", "other")
        # ordinary debits: suppliers, cash withdrawal, bills
        for _ in range(rng.randint(0, 2)):
            acct, bank = rng.choice(accts)
            desc, ch = rng.choice([("PAYMENT MAKRO", "BILL"), ("TRANSFER TO TALAD THAI SUPPLIER", "TRF"), ("ATM WITHDRAWAL", "ATM"), ("BILL PAYMENT MEA", "BILL"), ("PROMPTPAY TO VENDOR SUPPLY", "PP")])
            add(v, acct, bank, dt.datetime.combine(d, dt.time(rng.randint(3, 20), rng.randint(0,59))), rng.randint(200, 4000), "DR", ch, desc, "", "other")
rows.sort(key=lambda r: (r["vendor_id"], r["timestamp"]))
with open(OUT, "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
print(f"wrote {len(rows)} SYNTHETIC rows for 40 synthetic vendors to {OUT}")
