"""Algorithm comparison for the Project Progress report (December 2026).

Question: which method should label a seller's statement lines, and what does each one get wrong?

Every method sees the same training rows (synthetic vendors V00-V27 to September, hand-written seed lines, public
synthetic Thai statements). No real line is ever used for training or tuning. Four separate tests:
  A  synthetic, unseen vendors V28-V39 and unseen months Oct-Nov (standard and noisy "stress" files)
  B  unseen wording: a third of each category's example wordings is removed from training and tested, three times over
  C  real: the owner's own labelled statement lines (counts and rates only are written)
  D  before and after the "large customer payment" training rows added on 2026-12-25

Usage: .venv/bin/python ml/experiments/compare.py          writes docs/experiments/comparison.json
Also writes work/experiments/holdout-model.json (trained on V00-V27 only) for ml/experiments/pipeline.mjs.
"""
import json, os, sys, time, math
from collections import Counter, defaultdict
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'ml', 'own'))
import train as T
from weak_labels import CATS
from sklearn.naive_bayes import MultinomialNB
from sklearn.svm import LinearSVC
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.metrics import f1_score
OUT = os.path.join(ROOT, 'docs', 'experiments'); os.makedirs(OUT, exist_ok=True)
WORK = os.path.join(ROOT, 'work', 'experiments'); os.makedirs(WORK, exist_ok=True)
SEED = 20261225
WEIGHT = {'seed': 3.0, 'public': 2.0, 'synthetic': 1.0}

def data(bulk=True):
    rng = np.random.default_rng(20261219)
    S = {k: T.load_synthetic(os.path.join(ROOT, 'work', k + '.csv'), k, rng, bulk) for k in ('base', 'stress')}
    seed = T.load_seed(os.path.join(ROOT, 'ml', 'own', 'seed_formats.csv'))
    public = T.load_public(os.path.join(ROOT, 'work', 'public', 'netra_statements.csv'))
    return S, seed, public

vn = lambda r: int(r['vendor'][1:])
def weights(rows):
    y = [r['label'] for r in rows]; n = Counter(y)
    return np.array([WEIGHT[r['source']] * math.sqrt(len(y) / (len(n) * n[r['label']])) for r in rows])

class Majority:
    def fit(self, X, y, sample_weight=None): self.c = Counter(y).most_common(1)[0][0]; return self
    def predict(self, X): return np.array([self.c] * X.shape[0])

METHODS = {
    'Majority class': lambda: Majority(),
    'Naive Bayes': lambda: MultinomialNB(alpha=0.1),
    'Logistic regression (selected)': lambda: T.LogisticRegression(alpha=0.5, max_iter=4000),
    'Support vector machine (linear)': lambda: LinearSVC(C=0.5, random_state=SEED),
    'Decision tree': lambda: DecisionTreeClassifier(min_samples_leaf=3, random_state=SEED),
    'Random forest (100 trees)': lambda: RandomForestClassifier(100, min_samples_leaf=2, n_jobs=-1, random_state=SEED),
    'Neural network (64 units)': lambda: MLPClassifier((64,), early_stopping=True, max_iter=15, batch_size=512, random_state=SEED),
}

def measure(rows, pred):
    s = T.scores(rows, list(pred))
    return {'rows': s['rows'], 'macro_f1': s['macro_f1'], 'accuracy': s['accuracy'], 'false_sale_value': s['false_sale_value_share'], 'sale_value_error': s['sale_value_error']}

def wilson(k, n, z=1.96):
    if not n: return None
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [round(c - h, 4), round(c + h, 4)]

def boot(rows, pred, B=2000):
    """95% interval for accuracy, resampling whole days so lines from the same day stay together."""
    days = defaultdict(list)
    for r, p in zip(rows, pred): days[r['date']].append(r['label'] == p)
    ks, rng = list(days), np.random.default_rng(SEED)
    v = [np.mean(np.concatenate([days[ks[i]] for i in rng.integers(0, len(ks), len(ks))])) for _ in range(B)]
    return [round(float(np.quantile(v, q)), 4) for q in (.025, .975)]

def main():
    t0 = time.time(); res = {'generated': time.strftime('%Y-%m-%d'), 'seed': SEED, 'sklearn': __import__('sklearn').__version__}
    S, seed, public = data()
    pub_tr = [r for r in public if r['set'] == 'train']
    tr = [r for k in S for r in S[k] if vn(r) <= 27 and r['month'] <= '2026-09'] + seed + pub_tr
    test = {k: [r for r in S[k] if vn(r) >= 28 and r['month'] >= '2026-10'] for k in S}
    real, files, _ = T.load_real(os.path.join(ROOT, 'real', 'work', 'labels', '*.csv'))
    res['data'] = {'synthetic_rows': sum(map(len, S.values())), 'seed_rows': len(seed), 'public_rows': len(public), 'train_rows': len(tr),
                   'test_rows': {k: len(v) for k, v in test.items()},
                   'real_rows': len(real), 'real_credits': sum(r['cents'] > 0 for r in real), 'real_credits_not_sales': sum(r['cents'] > 0 and r['label'] != 'sale' for r in real),
                   'real_months': dict(Counter(r['month'] for r in real)), 'real_classes': dict(Counter(r['label'] for r in real))}
    fz = T.Featurizer().fit([r['text'] for r in tr]); X = fz.matrix(tr); y = np.array([r['label'] for r in tr]); w = weights(tr)
    res['data']['features'] = X.shape[1]
    XT = {k: fz.matrix(v) for k, v in test.items()}; XR = fz.matrix(real) if real else None
    A = {}
    def record(name, predict_syn, predict_real, secs):
        A[name] = {'train_seconds': round(secs, 1), **{k: measure(test[k], predict_syn(k)) for k in test}}
        if real:
            p = list(predict_real()); ok = sum(r['label'] == q for r, q in zip(real, p))
            m = measure(real, p); m['correct'] = ok; m['accuracy_ci_by_day'] = boot(real, p); m['accuracy_wilson'] = wilson(ok, len(real))
            m['errors'] = {f'{a} -> {b}': n for (a, b), n in Counter((r['label'], q) for r, q in zip(real, p) if r['label'] != q).items()}
            A[name]['real'] = m
        print(f"{name:<34} base {A[name]['base']['macro_f1']:.3f} stress {A[name]['stress']['macro_f1']:.3f} false {A[name]['stress']['false_sale_value']} real {A[name].get('real', {}).get('accuracy')} {secs:.0f}s", flush=True)
    record('Keyword rules', lambda k: [T.rules(r) for r in test[k]], lambda: [T.rules(r) for r in real], 0)
    for name, make in METHODS.items():
        t = time.time(); m = make()
        if 'Neural' in name: m.fit(X, y)          # this estimator is trained without class weights
        else: m.fit(X, y, sample_weight=w)
        record(name, lambda k: m.predict(XT[k]), lambda: m.predict(XR), time.time() - t)
        if 'selected' in name:
            ps = {k: m.predict_proba(XT[k]) for k in test}; cls = list(m.classes_)
            cov = []
            for th in (0, .5, .7, .8, .9, .95, .99):
                P = ps['stress']; c = P.max(1); q = np.array(cls)[P.argmax(1)]; keep = c >= th; rows = test['stress']
                yy = np.array([r['label'] for r in rows]); amt = np.array([r['cents'] / 100 for r in rows]); ps_ = keep & (q == 'sale') & (amt > 0)
                cov.append({'threshold': th, 'decided': round(float(keep.mean()), 4), 'accuracy_when_decided': round(float((q[keep] == yy[keep]).mean()), 4),
                            'false_sale_value': round(float(amt[ps_ & (yy != 'sale')].sum() / amt[ps_].sum()), 4)})
            res['confidence_threshold_stress'] = cov
    res['A_algorithms'] = A

    # Ablation on the selected method: text only, context only.
    nw = len(fz.idf); lr = METHODS['Logistic regression (selected)']; res['ablation'] = {}
    for name, sl in {'text only': slice(0, nw), 'context only (no words)': slice(nw, None)}.items():
        m = lr().fit(X[:, sl], y, sample_weight=w)
        res['ablation'][name] = {k: measure(test[k], m.predict(XT[k][:, sl])) for k in test}
        if real: res['ablation'][name]['real'] = measure(real, m.predict(XR[:, sl]))
        print('ablation', name, res['ablation'][name]['stress']['macro_f1'], flush=True)

    # B. Unseen wording, three folds. Sales are thinned in training to keep the run short; same rows for every method.
    ex = [(c['train'], e) for c in CATS.values() if c.get('examples') for e in c['examples']]
    norm = {e: T.normalize(e) for _, e in ex}; rng = np.random.default_rng(SEED); fold = {}
    for c in sorted({c for c, _ in ex}):
        es = [e for k, e in ex if k == c]; rng.shuffle(es)
        for i, e in enumerate(es): fold[norm[e]] = i % 3
    names = ['Naive Bayes', 'Logistic regression (selected)', 'Support vector machine (linear)', 'Decision tree', 'Random forest (100 trees)', 'Neural network (64 units)']
    hits = {n: [] for n in names + ['Keyword rules']}; conf_ok = []
    small = [r for r in tr if r['label'] != 'sale'] + [r for i, r in enumerate([r for r in tr if r['label'] == 'sale']) if i % 5 == 0]
    for f in range(3):
        held = {k for k, v in fold.items() if v == f}
        a = [r for r in small if T.normalize(r['text']) not in held]
        b = [r for k in test for r in test[k] if T.normalize(r['text']) in held]
        g = T.Featurizer().fit([r['text'] for r in a]); XA, XB = g.matrix(a), g.matrix(b); ya = np.array([r['label'] for r in a]); wa = weights(a)
        hits['Keyword rules'] += [(r['label'], T.rules(r)) for r in b]
        for n in names:
            m = METHODS[n](); m.fit(XA, ya) if 'Neural' in n else m.fit(XA, ya, sample_weight=wa)
            q = m.predict(XB); hits[n] += list(zip([r['label'] for r in b], q))
            if 'selected' in n: conf_ok += list(zip(m.predict_proba(XB).max(1), [r['label'] == z for r, z in zip(b, q)]))
    res['B_unseen_wording'] = {'wordings': len(fold), 'categories': len({c for c, _ in ex}), 'note': 'The keyword rules were written together with these wordings, so their score here is a ceiling, not a fair baseline.',
        'methods': {n: {'rows': len(h), 'accuracy': round(float(np.mean([a == b for a, b in h])), 4), 'macro_f1': round(float(f1_score([a for a, _ in h], [b for _, b in h], labels=sorted({a for a, _ in h}), average='macro', zero_division=0)), 4)} for n, h in hits.items()}}
    sure = [ok for c, ok in conf_ok if c >= .9]
    res['B_unseen_wording']['selected_at_0.90'] = {'decided': round(len(sure) / len(conf_ok), 4), 'accuracy_when_decided': round(float(np.mean(sure)), 4)}
    print(json.dumps(res['B_unseen_wording']['methods'], indent=0), res['B_unseen_wording']['selected_at_0.90'], flush=True)

    # D. Before and after the large-customer-payment rows, full training set, tested on real lines and on new large payments.
    def full(bulk):
        s, sd, pb = data(bulk); rows = [r for k in s for r in s[k] if vn(r) <= 27] + sd + pb
        g = T.Featurizer().fit([r['text'] for r in rows]); m = lr().fit(g.matrix(rows), [r['label'] for r in rows], sample_weight=weights(rows)); return g, m, rows
    big = [r for k in S for r in T.bulk_rows([q for q in S[k] if vn(q) >= 28 and q['channel'] in ('QRM', 'PP')], k, seed=99)]
    med = {}
    for k in S:
        for r in S[k]: med[(k, r['vendor'])] = r['typical']
    for r in big: r['typical'] = med[(r['set'], r['vendor'])]
    cap = [r for k in test for r in test[k] if r['label'] == 'capital_in']
    D = {}
    for name, b in (('before', False), ('after', True)):
        g, m, rows = full(b); q = lambda z: m.predict(g.matrix(z))
        D[name] = {'large_customer_payments_right': round(float(np.mean(q(big) == 'sale')), 4), 'capital_right': round(float(np.mean(q(cap) == 'capital_in')), 4)}
        if real:
            p = q(real); D[name]['real'] = {**measure(real, p), 'errors': {f'{a} -> {c}': n for (a, c), n in Counter((r['label'], x) for r, x in zip(real, p) if r['label'] != x).items()}}
        if b:
            order = [list(m.classes_).index(c) for c in T.CLASSES]
            json.dump({'format': T.FORMAT, 'version': 'holdout', 'classes': T.CLASSES, 'words': g.words, 'idf': g.idf, 'context': g.context,
                       'weights': [[round(float(v), 6) for v in m.coef_[i]] for i in order], 'bias': [float(m.intercept_[i]) for i in order]}, open(os.path.join(WORK, 'holdout-model.json'), 'w'), ensure_ascii=False)
    D['test_rows'] = {'large_customer_payments': len(big), 'capital': len(cap)}
    D['caution'] = 'The rows were added after seeing the November errors, so the November lines no longer give an independent test of this change.'
    res['D_large_payment_fix'] = D
    res['seconds'] = round(time.time() - t0)
    json.dump(res, open(os.path.join(OUT, 'comparison.json'), 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(D, indent=0)); print('done', res['seconds'], 's')
if __name__ == '__main__': main()
