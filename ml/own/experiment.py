"""Compare training recipes for the ChuaJai model and keep the one that scores best on real statement lines.

Every candidate uses the same features and code as ml/own/train.py. The only things that change are the data
sources, their weights and the regularisation strength. Each candidate is scored three ways, kept apart:

  real_heldout   all labelled real lines; no real line is used in training (main score, used to pick the winner)
  real_month     real lines from the first month go into training, later months are the test (owner's own model)
  synthetic      unseen synthetic vendors V28-V39, Oct-Nov (stress set); says nothing about real statements
  public         Netra validation statements; labels are Tum's rule, so this is agreement with the rule

How the winner is picked, in order: real_heldout accuracy, then real_heldout false-sale value (lower is better),
then real_heldout macro-F1, then synthetic stress macro-F1. Ties go to the simpler recipe (earlier in the list).

Usage: .venv/bin/python ml/own/experiment.py [--out docs/experiments/training.json]
"""
import argparse, csv, hashlib, json, os, re, sys, time
from collections import Counter
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import train as T

ROOT = T.ROOT
USV2 = os.path.join(ROOT, 'work', 'public', 'usv2', 'transactions-synthetic.csv')
USV2_SOURCE = 'DoDataThings/us-bank-transaction-categories-v2 (MIT), revision 3e8d052cb7b362fb1a04b6064d2331982553ea56'

# US categories that mean the same thing for a Thai market seller. Groceries, Restaurants, Shopping and Transfer are
# left out on purpose: for a food seller groceries can be stock, and "Transfer" mixes own transfers with instalments.
USV2_MAP = {'Utilities': 'utilities', 'Rent': 'rent', 'Fees': 'fees', 'Transportation': 'transport',
            'Mortgage': 'debt_payment', 'Insurance': 'personal', 'Entertainment': 'personal', 'Personal Care': 'personal',
            'Healthcare': 'personal', 'Education': 'personal', 'Travel': 'personal', 'Subscription': 'personal'}
INCOME = [(re.compile(r'REFUND|RETURN', re.I), 'refund_reversal'), (re.compile(r'PAYROLL|DIR DEP|SALARY', re.I), 'salary'),
          (re.compile(r'US GOVERNMENT|TREAS|SSA|IRS', re.I), 'gov_support'), (re.compile(r'INTEREST', re.I), 'interest')]

def load_usv2(per_class, rng):
    """Mapped, sampled US lines. The file has no amounts, so each line gets an amount drawn from the category's
    usual baht range in src/config/categories.json (sign from the [debit]/[credit] prefix)."""
    if not os.path.exists(USV2): return []
    ranges = {c['train']: c['baht'] for c in T.CATS.values() if c.get('train') and c.get('baht')}
    pool = {}
    with open(USV2, newline='', encoding='utf-8') as f:
        for r in csv.DictReader(f):
            d = r['description']; credit = d.startswith('[credit]')
            text = re.sub(r'^\[(debit|credit)\]\s*', '', d)
            label = USV2_MAP.get(r['category'])
            if r['category'] == 'Income':
                label = next((lab for rx, lab in INCOME if rx.search(text)), None) if credit else None
            elif credit:
                label = None  # a credit in a spending category (e.g. an insurance payout) is not that category
            if not label: continue
            pool.setdefault(label, []).append((text, credit))
    rows = []
    for label in sorted(pool):
        items = pool[label]
        for k in rng.choice(len(items), size=min(per_class, len(items)), replace=False):
            text, credit = items[int(k)]
            lo, hi = ranges.get(label, (50, 5000))
            baht = float(np.exp(rng.uniform(np.log(lo), np.log(hi))))
            rows.append(dict(source='usv2', set='usv2', vendor='usv2', month='', text=text,
                             cents=(1 if credit else -1) * max(100, round(baht * 100)), time='', senders=0, label=label, typical=0))
    return rows

def summary(s):
    if not s: return None
    keep = ['rows', 'accuracy', 'macro_f1', 'false_sale_value_share', 'sale_value_error']
    out = {k: s[k] for k in keep if k in s}
    out['per_class'] = {c: v for c, v in s['per_class'].items() if v['support']}
    return out

def run(cand, data, log):
    t0 = time.time()
    S, seed, public, real, usv2 = data['S'], data['seed'], data['public'], data['real'], data['usv2']
    pub_train = [r for r in public if r['set'] == 'train']; pub_test = [r for r in public if r['set'] != 'train']
    extra = usv2 if cand.get('usv2') else []
    pubw = cand.get('public_weight', 2.0)
    def w(rows):
        return [5.0 if r['source'] == 'real' else 3.0 if r['source'] == 'seed' else pubw if r['source'] == 'public'
                else cand.get('usv2_weight', 1.0) if r['source'] == 'usv2' else 1.0 for r in rows]
    use_public = cand.get('public', True)
    all_syn = S['base'] + S['stress']
    vnum = lambda r: int(r['vendor'][1:])
    res = {}
    # main score: no real line in training
    train = all_syn + seed + (public if use_public else []) + extra
    fz, clf = T.fit(train, w(train), cand['C'])
    ev = T.evaluate(fz, clf, real)
    res['real_heldout'] = summary(ev['model']); res['rules_on_real'] = summary(ev['rules'])
    res['train_rows'] = dict(Counter(r['source'] for r in train))
    # owner's own model: first real month in training, later months tested
    months = sorted({r['month'] for r in real})
    tr_real = [r for r in real if r['month'] == months[0]]; te_real = [r for r in real if r['month'] != months[0]]
    train2 = train + tr_real
    fz2, clf2 = T.fit(train2, w(train2), cand['C'])
    res['real_month'] = {'train_month': months[0], **summary(T.evaluate(fz2, clf2, te_real)['model'])}
    # synthetic stress, unseen vendors and months
    tr = [r for r in S['stress'] if vnum(r) <= 27 and r['month'] <= '2026-09']
    te = [r for r in S['stress'] if vnum(r) >= 28 and r['month'] >= '2026-10']
    train3 = tr + seed + (pub_train if use_public else []) + extra
    fz3, clf3 = T.fit(train3, w(train3), cand['C'])
    res['synthetic_stress'] = summary(T.evaluate(fz3, clf3, te)['model'])
    if use_public and pub_test:
        res['public_rule_agreement'] = summary(T.evaluate(fz, clf, pub_test)['model'])
    res['seconds'] = round(time.time() - t0, 1)
    log(f"  {cand['name']:<34} real acc {res['real_heldout']['accuracy']:.3f} · macro-F1 {res['real_heldout']['macro_f1']:.3f}"
        f" · false-sale {res['real_heldout']['false_sale_value_share'] or 0:.1%} · month-split acc {res['real_month']['accuracy']:.3f}"
        f" · synth stress F1 {res['synthetic_stress']['macro_f1']:.3f} · {res['seconds']}s")
    return res

CANDIDATES = [
    {'name': 'A current recipe (chuajai-v007)', 'C': 2.0},
    {'name': 'B no public Thai data', 'C': 2.0, 'public': False},
    {'name': 'C public Thai data weight 4', 'C': 2.0, 'public_weight': 4.0},
    {'name': 'D + US categories (MIT), 300/class', 'C': 2.0, 'usv2': 300},
    {'name': 'E + US categories, 1000/class', 'C': 2.0, 'usv2': 1000},
    {'name': 'F stronger regularisation C=0.5', 'C': 0.5},
    {'name': 'G weaker regularisation C=8', 'C': 8.0},
    {'name': 'H US 300/class + C=0.5', 'C': 0.5, 'usv2': 300},
]

def pick(results):
    def key(i):
        r = results[i]['scores']['real_heldout']
        return (-r['accuracy'], r['false_sale_value_share'] or 0, -r['macro_f1'], -results[i]['scores']['synthetic_stress']['macro_f1'], i)
    return min(range(len(results)), key=key)

def sha(path):
    if not os.path.exists(path): return None
    h = hashlib.sha256()
    with open(path, 'rb') as f: h.update(f.read())
    return h.hexdigest()[:16]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join(ROOT, 'docs', 'experiments', 'training.json'))
    ap.add_argument('--only', help='comma-separated candidate letters, e.g. A,D')
    a = ap.parse_args()
    rng = np.random.default_rng(20261219)
    synth = {'base': os.path.join(ROOT, 'work', 'base.csv'), 'stress': os.path.join(ROOT, 'work', 'stress.csv')}
    S = {k: T.load_synthetic(p, k, rng) for k, p in synth.items()}
    seed = T.load_seed(os.path.join(T.OWN, 'seed_formats.csv'))
    public = T.load_public(os.path.join(ROOT, 'work', 'public', 'netra_statements.csv'))
    real, files, problems = T.load_real(os.path.join(ROOT, 'real', 'work', 'labels', '*.csv'))
    if not real: sys.exit('No labelled real lines in real/work/labels/. The winner is chosen on real lines, so stop here.')
    cands = [c for c in CANDIDATES if not a.only or c['name'][0] in a.only.split(',')]
    results = []
    print(f"Real lines: {len(real)} ({dict(Counter(r['label'] for r in real))}), months {sorted({r['month'] for r in real})}")
    for c in cands:
        usv2 = load_usv2(c['usv2'], np.random.default_rng(7)) if c.get('usv2') else []
        results.append({'candidate': c, 'scores': run(c, dict(S=S, seed=seed, public=public, real=real, usv2=usv2), print)})
    best = pick(results)
    print(f"\nWinner: {results[best]['candidate']['name']}")
    out = {'generated': time.strftime('%Y-%m-%d'),
           'rule': 'Winner = highest accuracy on held-out real lines (no real line in training), then lowest false-sale value, '
                   'then macro-F1, then synthetic stress macro-F1; ties go to the earlier, simpler recipe.',
           'real_lines': {'count': len(real), 'labels': dict(Counter(r['label'] for r in real)),
                          'months': sorted({r['month'] for r in real}), 'source': "owner's own Krungsri statements, reviewed in the app",
                          'file_hash': [sha(p) for p in files]},
           'data_sources': {
               'synthetic': {'what': 'ml/generate_synthetic.py, 40 made-up market vendors, Jun-Nov 2026, plus made-up category, capital and bulk-order lines',
                             'rows': len(S['base']) + len(S['stress']), 'hash': [sha(p) for p in synth.values()]},
               'seed': {'what': 'ml/own/seed_formats.csv, hand-written wording for PDF and bank formats', 'rows': len(seed)},
               'public_thai': {'what': 'botnick/Netra-Thai-Accounting-Synth bank_statement lines (CC BY-SA 4.0, synthetic), weak labels from Tum rule',
                               'url': 'https://huggingface.co/datasets/botnick/Netra-Thai-Accounting-Synth', 'rows': len(public),
                               'hash': sha(os.path.join(ROOT, 'work', 'public', 'netra_statements.csv'))},
               'us_categories': {'what': USV2_SOURCE + '; 12 of 17 categories mapped, amounts drawn from category ranges',
                                 'url': 'https://huggingface.co/datasets/DoDataThings/us-bank-transaction-categories-v2',
                                 'rows_in_file': 68000, 'hash': sha(USV2)}},
           'candidates': results, 'winner': results[best]['candidate']['name'], 'winner_index': best}
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(out, open(a.out, 'w'), ensure_ascii=False, indent=1)
    print('Wrote', os.path.relpath(a.out, ROOT))

if __name__ == '__main__':
    main()
