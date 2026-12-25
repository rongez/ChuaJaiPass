"""ChuaJai Pass · Tum's own statement-line classifier.

Labels: the 'train' classes in src/config/categories.json (sale, capital_in, loan_in, salary, rental_income,
gov_support, interest, own_transfer, refund_reversal, stock_purchase, rent, wages, utilities, fees, transport,
packaging, equipment, tax, cash_withdrawal, debt_payment, personal, other).
Tum's domain rule (2026-12-19): money in is a sale unless it is an unusually large or round credit (capital_in)
or clearly another kind of income; money out is buying stock for sale (stock_purchase) unless its wording shows a
running cost, tax, cash withdrawal, debt or personal spending.

Training data, kept apart in every report:
  synthetic  work/base.csv and work/stress.csv (ml/generate_synthetic.py, made-up vendors)
  seed       ml/own/seed_formats.csv (hand-written wording for PDF/bank formats, also made up)
  public     work/public/netra_statements.csv (ml/public/fetch_netra.py; synthetic Thai statements, CC BY-SA 4.0,
             no labels: weak labels from ml/own/weak_labels.py, so public scores measure agreement with those rules)
  real       real/work/labels/*.csv (your own labelled statement lines, git-ignored)

Features are the same in Python and in the browser (src/domain/classifier.mjs):
  description words and 3-4 character pieces (TF-IDF, sublinear, L2),
  plus direction, amount band, time-of-day band, sender repeat band, round-hundred and round-thousand flags,
  and the credit's size relative to the statement's typical credit (median), so "unusually large" is learnable.
Amounts and times are bands, so an unusual amount cannot push a prediction to 1.000.

Usage: .venv/bin/python ml/own/train.py [--real-test-from YYYY-MM] [--note "text"]
Writes ml/own/models/chuajai-vNNN.json (+ .report.json, .parity.json). Promote with ml/own/promote.mjs.
"""
import argparse, csv, glob, hashlib, json, math, os, re, sys, datetime as dt
from collections import Counter
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from weak_labels import weak_label, rule_category, TRAIN_CLASSES, CATS
from scipy import sparse
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import precision_recall_fscore_support, f1_score, confusion_matrix

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OWN = os.path.join(ROOT, 'ml', 'own')
MODELS = os.path.join(OWN, 'models')
CLASSES = TRAIN_CLASSES
FORMAT = 'chuajai-own-3'
ALIASES = {
    'sale': 'sale', 'qr sale': 'sale', 'confirmed sale': 'sale', 'likely sale': 'sale', 's': 'sale',
    'own': 'own_transfer', 'own_transfer': 'own_transfer', 'own transfer': 'own_transfer', 'o': 'own_transfer',
    'refund': 'refund_reversal', 'refund_reversal': 'refund_reversal', 'reversal': 'refund_reversal', 'r': 'refund_reversal',
    'capital_in': 'capital_in', 'capital in': 'capital_in', 'capital': 'capital_in', 'owner capital': 'capital_in', 'loan proceeds': 'capital_in', 'c': 'capital_in',
    'stock_purchase': 'stock_purchase', 'stock purchase': 'stock_purchase', 'stock': 'stock_purchase', 'business cost': 'stock_purchase', 'purchase': 'stock_purchase', 'b': 'stock_purchase',
    'other': 'other', 'x': 'other', 'loan proceeds': 'loan_in', 'debt payment': 'debt_payment', 'personal': 'personal',
}
for _c in CATS.values():  # every class name and app label name (e.g. "Staff wages") is accepted too
    if _c.get('train'):
        ALIASES.setdefault(_c['train'], _c['train']); ALIASES.setdefault(_c['train'].replace('_', ' '), _c['train']); ALIASES.setdefault(_c['en'].lower(), _c['train'])

# ---------- features (mirror in src/domain/classifier.mjs: keep both in step) ----------
def normalize(text):
    s = (text or '').upper()
    s = re.sub(r'[0-9\u0E50-\u0E59]+', '#', s)
    s = re.sub(r'[^A-Z#\u0E00-\u0E7F ]+', ' ', s)
    return re.sub(r' +', ' ', s).strip()

def text_tokens(text):
    out = []
    for w in normalize(text).split(' '):
        if not w: continue
        out.append('w:' + w)
        p = ' ' + w + ' '
        for n in (3, 4):
            for i in range(len(p) - n + 1):
                out.append('c:' + p[i:i + n])
    return out

def band(v, edges, names):
    for e, n in zip(edges, names):
        if v < e: return n
    return names[-1]

def context_tokens(cents, time, senders, typical=0):
    baht = abs(cents) / 100
    out = ['dir:' + ('CR' if cents > 0 else 'DR'),
           'amt:' + band(baht, [50, 100, 200, 500, 1000, 2000, 5000, 10000], ['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8']),
           'round:' + ('y' if cents != 0 and abs(cents) % 10000 == 0 else 'n'),
           'k:' + ('y' if cents != 0 and abs(cents) % 100000 == 0 else 'n'),
           # credit size against the statement's median credit (typical, baht). Debits and unknown: none.
           'rel:' + (band(baht / typical, [2, 5, 10], ['x1', 'x2', 'x5', 'x10']) if cents > 0 and typical > 0 else 'none')]
    if time:
        h = int(time[:2])
        out.append('hr:' + band(h, [5, 11, 14, 18], ['night', 'morning', 'midday', 'afternoon', 'evening']))
    else:
        out.append('hr:none')
    out.append('rep:' + ('none' if not senders else band(senders, [2, 4, 10], ['r1', 'r2', 'r3', 'r4'])))
    return out

class Featurizer:
    def fit(self, texts, min_df=1):
        df = Counter()
        for t in texts: df.update(set(text_tokens(t)))
        vocab = sorted(k for k, v in df.items() if v >= min_df)
        self.words = {k: i for i, k in enumerate(vocab)}
        n = len(texts)
        self.idf = [math.log((1 + n) / (1 + df[k])) + 1 for k in vocab]
        ctx = sorted({'dir:CR', 'dir:DR', 'round:y', 'round:n', 'k:y', 'k:n', 'hr:none', 'rep:none'} |
                     {'rel:' + x for x in ['none', 'x1', 'x2', 'x5', 'x10']} |
                     {'amt:a%d' % i for i in range(9)} | {'hr:' + x for x in ['night', 'morning', 'midday', 'afternoon', 'evening']} |
                     {'rep:r%d' % i for i in range(1, 5)})
        self.context = {k: i for i, k in enumerate(ctx)}
        return self

    def row(self, text, cents, time, senders, typical=0):
        tf = Counter(j for j in (self.words.get(t) for t in text_tokens(text)) if j is not None)
        vals = {j: (1 + math.log(c)) * self.idf[j] for j, c in tf.items()}
        norm = math.sqrt(sum(v * v for v in vals.values())) or 1.0
        cols = list(vals); data = [v / norm for v in vals.values()]
        off = len(self.idf)
        for t in context_tokens(cents, time, senders, typical):
            if t in self.context: cols.append(off + self.context[t]); data.append(1.0)
        return cols, data

    def matrix(self, rows):
        indptr, idx, dat = [0], [], []
        for r in rows:
            c, d = self.row(r['text'], r['cents'], r['time'], r['senders'], r.get('typical', 0))
            idx += c; dat += d; indptr.append(len(idx))
        return sparse.csr_matrix((dat, idx, indptr), shape=(len(rows), len(self.idf) + len(self.context)))

    def coverage(self, text):
        toks = text_tokens(text)
        return sum(t in self.words for t in toks) / len(toks) if toks else 0.0

# ---------- data ----------
def load_synthetic(path, tag, rng, bulk=True):
    rows = []
    if not os.path.exists(path): return rows
    with open(path, newline='', encoding='utf-8') as f:
        data = list(csv.DictReader(f))
    counts = Counter((r['vendor_id'], r['counterparty']) for r in data if r['counterparty'])
    for r in data:
        if r['SYNTHETIC'] != 'YES': raise ValueError(path + ' must be synthetic')
        text = r['description']
        if r['counterparty']: text = re.sub(re.escape(r['counterparty']), ' ', text, flags=re.I)  # the app masks names
        ts = dt.datetime.fromisoformat(r['timestamp'])
        cents = round(float(r['amount']) * 100) * (1 if r['direction'] == 'CR' else -1)
        senders = counts[(r['vendor_id'], r['counterparty'])] if r['counterparty'] else 0
        # Many real files lack time or sender: hide them sometimes so the model learns to cope.
        time = ts.strftime('%H:%M') if rng.random() > 0.4 else ''
        if rng.random() < 0.4: senders = 0
        rows.append(dict(source='synthetic', set=tag, vendor=r['vendor_id'], month=ts.strftime('%Y-%m'), text=text,
                         cents=cents, time=time, senders=senders, label=relabel(r), channel=r['channel']))
    base = list(rows)
    rows += capital_rows(rows, tag, rng) + category_rows(rows, tag, rng)
    if bulk: rows += bulk_rows(base, tag)
    return with_typical(rows, lambda r: r['vendor'])

STOCK_DR = re.compile(r'MAKRO|SUPPLIER|VENDOR SUPPLY|STOCK')
def relabel(r):
    """The generator's 'other' mixes several things; split it with Tum's rule (truth is known by construction)."""
    if r['label'] != 'other': return r['label']
    if r['direction'] == 'CR' and r['channel'] == 'LN': return 'loan_in'
    if r['direction'] == 'CR' and r['channel'] == 'TRF': return 'capital_in'  # family/investor transfer 1,000-20,000
    if r['direction'] == 'DR' and STOCK_DR.search(r['description']): return 'stock_purchase'
    i = rule_category(r['description'], 1 if r['direction'] == 'CR' else -1, r['channel'])
    return CATS[i]['train'] if i is not None else 'other'  # interest, ATM, utility bills; friend repayments stay other

CAPITAL_TEXT = ['CASH DEPOSIT', 'CDM DEPOSIT', 'DEPOSIT', 'TRANSFER FROM', 'TRF FR', 'ฝากเงินสด', 'ฝากเงินสดผ่านเครื่อง', 'โอนเงินเข้า', 'รับโอนเงิน', 'OWNER CAPITAL']
OWN_TEXT = ['SELF TRANSFER', 'TRANSFER FROM OWN ACCOUNT', 'TRANSFER TO OWN ACCOUNT', 'OWN ACCOUNT TRF', 'TRF OWN ACC', 'SAVINGS TO CURRENT',
            'โอนเงินระหว่างบัญชี', 'โอนเงินเข้าบัญชีตนเอง', 'โอนไปบัญชีตนเอง', 'โอนเอง']
def category_rows(rows, tag, rng, p=0.3):
    """Lines for the seller categories (rent, wages, utilities, salary, ...) from the example wordings in
    src/config/categories.json. Made up: they teach wording, not how often each category happens."""
    out, vendors = [], sorted({r['vendor'] for r in rows})
    cats = [c for c in CATS.values() if c.get('examples')]
    for v in vendors:
        for m in sorted({r['month'] for r in rows if r['vendor'] == v}):
            for c in cats:
                if rng.random() >= p: continue
                lo, hi = c['baht']
                baht = float(np.exp(rng.uniform(np.log(lo), np.log(hi))))
                baht = round(baht, 2) if rng.random() < 0.5 else float(round(baht, -1 if baht > 100 else 0))
                sign = 1 if c['dir'] == 'in' else -1
                out.append(dict(source='synthetic', set=tag, vendor=v, month=m, text=str(rng.choice(c['examples'])),
                                cents=sign * max(100, round(baht * 100)), time='' if rng.random() < 0.4 else '%02d:%02d' % (rng.integers(6, 22), rng.integers(0, 60)),
                                senders=0, label=c['train'], channel=''))
    return out

def capital_rows(rows, tag, rng):
    """Owner capital / family money injections (round, large) and a few large customer bulk orders as hard negatives."""
    out, vendors = [], sorted({r['vendor'] for r in rows})
    for v in vendors:
        months = sorted({r['month'] for r in rows if r['vendor'] == v})
        for m in months:
            if rng.random() < 0.5:
                out.append(dict(source='synthetic', set=tag, vendor=v, month=m, text=str(rng.choice(CAPITAL_TEXT)),
                                cents=int(rng.choice([10, 15, 20, 30, 50, 80, 100])) * 100000, time='' if rng.random() < 0.5 else '%02d:%02d' % (rng.integers(8, 20), rng.integers(0, 60)),
                                senders=0, label='capital_in', channel='TRF'))
            if rng.random() < 0.8:  # moving money between the seller's own accounts: any size, either direction
                amt = int(rng.choice([int(rng.integers(20, 900)), int(rng.integers(1, 30)) * 1000]))
                out.append(dict(source='synthetic', set=tag, vendor=v, month=m, text=str(rng.choice(OWN_TEXT)),
                                cents=amt * 100 * (1 if rng.random() < 0.5 else -1), time='%02d:%02d' % (rng.integers(7, 22), rng.integers(0, 60)),
                                senders=0, label='own_transfer', channel='TRF'))
            if rng.random() < 0.3:
                out.append(dict(source='synthetic', set=tag, vendor=v, month=m, text='K SHOP QR PAYMENT REF',
                                cents=int(rng.integers(1500, 6000)) * 100 + int(rng.integers(1, 99)), time='%02d:%02d' % (rng.integers(6, 12), rng.integers(0, 60)),
                                senders=0, label='sale', channel='QRM'))
    return out

BULK_TEXT = ['QR PROMPTPAY IN', 'TRANSFER IN', 'TRANSFER FROM', 'TRF FR', 'PROMPTPAY TRF FR', 'รับโอนเงิน', 'รับโอนพร้อมเพย์', 'โอนเงินเข้า']
def bulk_rows(rows, tag, seed=20261225):
    """Large customer payments (a table bill, a party order): 3-12x the seller's typical credit, under 10,000 baht and
    not a round thousand. Added 2026-12-25 because earlier versions read such payments as capital on real statements.
    Made up; no real line is copied. Uses its own random stream so the other synthetic rows stay unchanged."""
    rng, out = np.random.default_rng(seed + len(tag)), []
    typical = {}
    for r in rows:
        if r['cents'] > 0: typical.setdefault(r['vendor'], []).append(r['cents'] / 100)
    for v in sorted(typical):
        med = float(np.median(typical[v]))
        for m in sorted({r['month'] for r in rows if r['vendor'] == v}):
            for _ in range(int(rng.integers(1, 5))):
                baht = round(min(9900.0, med * float(rng.uniform(3, 12))))
                if baht % 1000 == 0: baht += 40
                out.append(dict(source='synthetic', set=tag, vendor=v, month=m, text=str(rng.choice(BULK_TEXT)), cents=int(baht) * 100,
                                time='' if rng.random() < 0.4 else '%02d:%02d' % (rng.integers(6, 23), rng.integers(0, 60)),
                                senders=int(rng.integers(0, 3)), label='sale', channel=''))
    return out

def with_typical(rows, group):
    """Median credit (baht) of each statement group, the reference for 'unusually large'."""
    credits = {}
    for r in rows:
        if r['cents'] > 0: credits.setdefault(group(r), []).append(r['cents'] / 100)
    med = {k: float(np.median(v)) for k, v in credits.items()}
    for r in rows: r['typical'] = med.get(group(r), 0.0)
    return rows

def load_public(path):
    """Synthetic Thai statements from the public Netra dataset, weak-labelled with Tum's rule."""
    if not os.path.exists(path): return []
    rows = []
    with open(path, newline='', encoding='utf-8') as f:
        for r in csv.DictReader(f):
            text = re.sub(r'\s(จาก|ไป|FROM|TO)\s.*$', ' ', r['description']).strip() or r['description']  # drop counterparty names
            rows.append(dict(source='public', set=r['split'], vendor=r['statement_id'], month=r['date'][:7], text=text,
                             cents=round(float(r['amount']) * 100), time=(r['time'] or '')[:5], senders=0, label=None, code=r.get('code', '')))
    rows = with_typical(rows, lambda r: r['vendor'])
    for r in rows: r['label'] = weak_label(r['text'], r['cents'], r['typical'], r.get('code', ''))
    return rows

def load_seed(path):
    rows = []
    with open(path, newline='', encoding='utf-8') as f:
        for r in csv.DictReader(f):
            rows.append(dict(source='seed', set='seed', vendor='seed', month='', text=r['description'],
                             cents=round(float(r['amount']) * 100), time=r['time'][:5], senders=int(r['sender_count'] or 0),
                             label=r['label'], typical=float(r.get('typical') or 0)))
    return rows

def load_real(pattern):
    rows, files, problems = [], [], []
    for path in sorted(glob.glob(pattern)):
        files.append(path)
        with open(path, newline='', encoding='utf-8-sig') as f:
            for n, r in enumerate(csv.DictReader(f), 2):
                raw = (r.get('label') or r.get('true_label') or '').strip().lower()
                if not raw: continue
                label = ALIASES.get(raw)
                if not label: problems.append(f'{os.path.basename(path)} line {n}: unknown label "{raw}"'); continue
                try:
                    amount = float(str(r.get('amount', '')).replace(',', ''))
                except ValueError:
                    problems.append(f'{os.path.basename(path)} line {n}: bad amount'); continue
                date = (r.get('date') or '')[:10]
                rows.append(dict(source='real', set=os.path.basename(path), vendor='real', month=date[:7],
                                 text=r.get('description', ''), cents=round(amount * 100), time=(r.get('time') or '')[:5],
                                 senders=int(float(r.get('sender_count') or 0)), label=label, date=date,
                                 given_typical=float(r.get('typical') or 0)))
    # the same line labelled twice counts once: the latest label wins (files in name order, lines in file order)
    seen, unique = set(), []
    for r in reversed(rows):
        k = (r['date'], r['time'], r['cents'], r['text'])
        if k in seen: continue
        seen.add(k); unique.append(r)
    unique.reverse()
    unique = with_typical(unique, lambda r: r['set'])
    for r in unique:  # the app saves the statement's own typical credit; a file of single lines can't compute it
        if r['given_typical'] > 0: r['typical'] = r['given_typical']
    return unique, files, problems

# ---------- model, rules baseline and metrics ----------
def fit(rows, weights, C):
    fz = Featurizer().fit([r['text'] for r in rows])
    # Square-root class balance: rare categories still count, but a tiny class (e.g. 'other') can't swallow sales.
    y = [r['label'] for r in rows]
    n = Counter(y)
    w = np.asarray(weights, dtype=float) * np.array([math.sqrt(len(y) / (len(n) * n[c])) for c in y])
    clf = LogisticRegression(alpha=1 / C, max_iter=4000)
    clf.fit(fz.matrix(rows), y, sample_weight=w)
    return fz, clf

def proba(fz, clf, rows):
    P = clf.predict_proba(fz.matrix(rows))
    order = [list(clf.classes_).index(c) for c in CLASSES]
    return P[:, order]

def rules(r):
    """Baseline: Tum's rule alone (ml/own/weak_labels.py), no model."""
    return weak_label(r['text'], r['cents'], r.get('typical', 0))

def scores(rows, pred, P=None):
    y = [r['label'] for r in rows]
    pr, rc, f, n = precision_recall_fscore_support(y, pred, labels=CLASSES, average=None, zero_division=0)
    sale_pred = [p == 'sale' and r['cents'] > 0 for p, r in zip(pred, rows)]
    pred_value = sum(r['cents'] for s, r in zip(sale_pred, rows) if s)
    false_value = sum(r['cents'] for s, r, t in zip(sale_pred, rows, y) if s and t != 'sale')
    true_value = sum(r['cents'] for r, t in zip(rows, y) if t == 'sale' and r['cents'] > 0)
    out = {'rows': len(rows), 'macro_f1': round(float(f1_score(y, pred, labels=sorted(set(y)), average='macro', zero_division=0)), 4),
           'accuracy': round(float(np.mean([a == b for a, b in zip(y, pred)])), 4),
           'per_class': {c: {'precision': round(float(pr[i]), 4), 'recall': round(float(rc[i]), 4), 'support': int(n[i])} for i, c in enumerate(CLASSES)},
           'false_sale_value_share': round(false_value / pred_value, 4) if pred_value else None,
           'sale_value_error': round((pred_value - true_value) / true_value, 4) if true_value else None,
           'confusion': confusion_matrix(y, pred, labels=CLASSES).tolist()}
    if P is not None:
        Y = np.array([[1.0 if t == c else 0.0 for c in CLASSES] for t in y])
        conf = P.max(1); ok = (np.array(CLASSES)[P.argmax(1)] == np.array(y)).astype(float)
        ece = sum((m.mean() * abs(conf[m].mean() - ok[m].mean())) for a, b in zip(np.linspace(0, 1, 11)[:-1], np.linspace(0, 1, 11)[1:])
                  for m in [(conf > a) & (conf <= b)] if m.any())
        out['brier'] = round(float(((P - Y) ** 2).sum(1).mean()), 4)
        out['ece'] = round(float(ece), 4)
        out['max_confidence'] = round(float(conf.max()), 4)
    return out

def evaluate(fz, clf, rows):
    if not rows: return None
    P = proba(fz, clf, rows)
    return {'model': scores(rows, [CLASSES[i] for i in P.argmax(1)], P), 'rules': scores(rows, [rules(r) for r in rows])}

def digest(paths):
    h = hashlib.sha256()
    for p in paths:
        with open(p, 'rb') as f: h.update(f.read())
    return h.hexdigest()[:16]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--real', default=os.path.join(ROOT, 'real', 'work', 'labels', '*.csv'))
    ap.add_argument('--real-test-from', help='YYYY-MM: real rows from this month on are held out for testing (default: last 25%% of real rows by date)')
    ap.add_argument('--real-weight', type=float, default=5.0)
    ap.add_argument('--seed-weight', type=float, default=3.0)
    ap.add_argument('--public-weight', type=float, default=2.0)
    ap.add_argument('--C', type=float, default=2.0)
    ap.add_argument('--note', default='')
    ap.add_argument('--no-real', action='store_true', help='Leave every real line out of training and use all of them as the test set. '
                    'The result can be published: it contains no wording from real statements.')
    a = ap.parse_args()
    rng = np.random.default_rng(20261219)
    synth = {'base': os.path.join(ROOT, 'work', 'base.csv'), 'stress': os.path.join(ROOT, 'work', 'stress.csv')}
    S = {k: load_synthetic(p, k, rng) for k, p in synth.items()}
    if not all(S.values()): sys.exit('Synthetic files missing. Run ml/own/retrain.sh, which generates them first.')
    seed = load_seed(os.path.join(OWN, 'seed_formats.csv'))
    real, real_files, problems = load_real(a.real)
    for p in problems: print('Skipped', p)

    public = load_public(os.path.join(ROOT, 'work', 'public', 'netra_statements.csv'))
    pub_train = [r for r in public if r['set'] == 'train']; pub_test = [r for r in public if r['set'] != 'train']

    def weights(rows):
        return [a.real_weight if r['source'] == 'real' else a.seed_weight if r['source'] == 'seed' else a.public_weight if r['source'] == 'public' else 1.0 for r in rows]
    vnum = lambda r: int(r['vendor'][1:])
    report = {'format': FORMAT, 'note': 'Synthetic and seed results are not evidence of real-world accuracy. Only the real section speaks to real statements.'}

    # 1) Synthetic check: unseen vendors V28-V39 and unseen months Oct-Nov.
    syn_eval = {}
    for k, rows in S.items():
        tr = [r for r in rows if vnum(r) <= 27 and r['month'] <= '2026-09']
        te = [r for r in rows if vnum(r) >= 28 and r['month'] >= '2026-10']
        fz, clf = fit(tr + seed + pub_train, weights(tr + seed + pub_train), a.C)
        syn_eval[k] = {'train_rows': len(tr), **evaluate(fz, clf, te)}
    report['synthetic_holdout'] = syn_eval

    # 1b) Public check: the dataset's own validation statements, never trained on here. Labels are Tum's rule,
    # so this is agreement with the rule (the rules baseline scores 1.0 by construction), not real accuracy.
    if pub_test:
        syn_tr = [r for k in S for r in S[k] if vnum(r) <= 27]
        fz, clf = fit(syn_tr + seed + pub_train, weights(syn_tr + seed + pub_train), a.C)
        report['public_holdout'] = {'source': 'botnick/Netra-Thai-Accounting-Synth (CC BY-SA 4.0), validation statements',
                                    'labels': 'weak: Tum rule', 'train_rows': len(pub_train), **evaluate(fz, clf, pub_test)}
    else:
        report['public_holdout'] = {'status': 'No public data. Run ml/public/fetch_netra.py.'}

    # 2) Real check: earlier months train, later months test. Never mixed with synthetic numbers.
    all_syn = S['base'] + S['stress']
    real_eval = None
    if real and a.no_real:
        fz0, clf0 = fit(all_syn + seed + public, weights(all_syn + seed + public), a.C)
        real_eval = {'test_from': min(r['month'] for r in real), 'train_rows': 0, 'test_rows': len(real), 'with_your_labels': evaluate(fz0, clf0, real)}
    elif real:
        months = sorted({r['month'] for r in real})
        cut = a.real_test_from
        if not cut:
            dates = sorted(r['date'] for r in real)
            cut = dates[int(len(dates) * 0.75)][:7] if len(months) > 1 else None
        test = [r for r in real if cut and r['month'] >= cut]
        train = [r for r in real if not (cut and r['month'] >= cut)]
        if len(test) >= 20 and train:
            fz0, clf0 = fit(all_syn + seed + public, weights(all_syn + seed + public), a.C)
            fz1, clf1 = fit(all_syn + seed + public + train, weights(all_syn + seed + public + train), a.C)
            real_eval = {'test_from': cut, 'train_rows': len(train), 'test_rows': len(test),
                         'without_your_labels': evaluate(fz0, clf0, test)['model'],
                         'with_your_labels': evaluate(fz1, clf1, test)}
            current = os.path.join(MODELS, 'CURRENT')
            if os.path.exists(current):
                name = open(current).read().strip()
                old = json.load(open(os.path.join(MODELS, name + '.json')))
                real_eval['current_model'] = {'version': name, **scores(test, [predict_saved(old, r)[0] for r in test])}
        else:
            real_eval = {'test_from': cut, 'train_rows': len(train), 'test_rows': len(test),
                         'status': 'Not enough real rows in a later month to test (need 20 or more). All real rows are used for training.'}
    report['real'] = real_eval or {'status': 'No labelled real rows yet. Put labelled CSV files in real/work/labels/.'}

    # 3) Final model: everything.
    if a.no_real: real, real_files = [], []
    final = all_syn + seed + public + real
    fz, clf = fit(final, weights(final), a.C)
    os.makedirs(MODELS, exist_ok=True)
    existing = [int(m.group(1)) for f in os.listdir(MODELS) for m in [re.match(r'(?:chuajai|own)-v(\d+)\.json$', f)] if m]
    version = 'chuajai-v%03d' % (max(existing, default=0) + 1)
    order = [list(clf.classes_).index(c) for c in CLASSES]
    counts = {s: dict(Counter(r['label'] for r in final if r['source'] == s)) for s in ['synthetic', 'seed', 'public', 'real']}
    model = {'format': FORMAT, 'version': version, 'created': dt.datetime.now().isoformat(timespec='seconds'), 'note': a.note,
             'classes': CLASSES, 'words': fz.words, 'idf': [round(x, 6) for x in fz.idf], 'context': fz.context,
             'weights': [[round(float(w), 6) for w in clf.coef_[i]] for i in order],
             'bias': [round(float(clf.intercept_[i]), 6) for i in order],
             'training': {'rows': counts, 'real_files': [os.path.basename(p) for p in real_files],
                          'data_hash': digest(list(synth.values()) + [os.path.join(OWN, 'seed_formats.csv')] + real_files
                                              + ([os.path.join(ROOT, 'work', 'public', 'netra_statements.csv')] if public else [])),
                          'public': 'botnick/Netra-Thai-Accounting-Synth, CC BY-SA 4.0, weak labels' if public else None,
                          'real_weight': a.real_weight, 'seed_weight': a.seed_weight, 'public_weight': a.public_weight, 'C': a.C,
                          'sklearn': __import__('sklearn').__version__}}
    # Parity cases let the browser check it computes the same probabilities as sklearn.
    probe = seed + S['stress'][:120] + [r for r in all_syn if r['label'] == 'capital_in'][:20] + public[:60] + real[:40]
    P = proba(fz, clf, probe)
    rounded_model = json.loads(json.dumps(model))
    parity = [dict(text=r['text'], cents=r['cents'], time=r['time'], senders=r['senders'], typical=r.get('typical', 0), p=predict_saved(rounded_model, r)[1]) for r in probe]
    sk_gap = max(abs(a_ - b_) for row, p in zip(parity, P) for a_, b_ in zip(row['p'], p))
    model['training']['rounding_gap_vs_sklearn'] = round(float(sk_gap), 6)
    report['version'] = version
    report['training_rows'] = counts
    json.dump(model, open(os.path.join(MODELS, version + '.json'), 'w'), ensure_ascii=False)
    json.dump(report, open(os.path.join(MODELS, version + '.report.json'), 'w'), ensure_ascii=False, indent=2)
    json.dump(parity, open(os.path.join(MODELS, version + '.parity.json'), 'w'), ensure_ascii=False)
    print_report(report)
    print(f'\nSaved ml/own/models/{version}.json  (promote with: node ml/own/promote.mjs {version})')

def predict_saved(m, r):
    """Pure-Python copy of the browser predictor, using the saved (rounded) JSON."""
    toks = text_tokens(r['text'])
    tf = Counter(m['words'][t] for t in toks if t in m['words'])
    vals = {j: (1 + math.log(c)) * m['idf'][j] for j, c in tf.items()}
    norm = math.sqrt(sum(v * v for v in vals.values())) or 1.0
    x = {j: v / norm for j, v in vals.items()}
    off = len(m['idf'])
    for t in context_tokens(r['cents'], r['time'], r['senders'], r.get('typical', 0)):
        if t in m['context']: x[off + m['context'][t]] = 1.0
    z = [b + sum(w[j] * v for j, v in x.items()) for w, b in zip(m['weights'], m['bias'])]
    mx = max(z); e = [math.exp(v - mx) for v in z]; s = sum(e)
    p = [v / s for v in e]
    return m['classes'][p.index(max(p))], p

def print_report(rep):
    def line(name, s):
        if not s: return
        fs = s.get('false_sale_value_share')
        print(f"  {name:<28} macro-F1 {s['macro_f1']:.3f} · false-sale value {('–' if fs is None else f'{fs:.1%}')} · rows {s['rows']}"
              + (f" · ECE {s['ece']:.3f} · max conf {s['max_confidence']:.3f}" if 'ece' in s else ''))
    print('\nSYNTHETIC (made-up vendors; unseen vendors V28-V39, Oct-Nov) — not real-world evidence')
    for k, v in rep['synthetic_holdout'].items():
        line(k + ' · your model', v['model']); line(k + ' · keyword rules', v['rules'])
    pub = rep.get('public_holdout', {})
    print('\nPUBLIC (synthetic Thai statements, Netra dataset; labels = your rule, so this is agreement with the rule)')
    if 'status' in pub: print('  ' + pub['status'])
    else: line('your model', pub['model'])
    print('\nREAL (your labelled statement lines)')
    r = rep['real']
    if 'status' in r: print('  ' + r['status']); return
    print(f"  Train: real rows before {r['test_from']} ({r['train_rows']}) · Test: {r['test_rows']} rows from {r['test_from']}")
    if 'without_your_labels' in r: line('synthetic+seed only', r['without_your_labels'])
    line('this version', r['with_your_labels']['model'])
    line('keyword rules', r['with_your_labels']['rules'])
    if 'current_model' in r: line('current ' + r['current_model']['version'], r['current_model'])

if __name__ == '__main__':
    main()
