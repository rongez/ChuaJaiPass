"""Which method should sit behind the confidence gate? Unseen wording, same folds as test B in compare.py.

For each method: how many lines it gets right when it may answer only its surest 14%, 30%, 50% or 100%, and how often it
calls money that is not a sale "sale" (the error a lender pays for). Sureness is the top probability, or for the
support vector machine the gap between its two best scores. Writes docs/experiments/gate.json."""
import json, os
import numpy as np
import compare as K
T = K.T

def main():
    S, seed, public = K.data()
    tr = [r for r in S['base'] + S['stress'] if K.vn(r) <= 27 and r['month'] <= '2026-09'] + seed + [r for r in public if r['set'] == 'train']
    test = {k: [r for r in S[k] if K.vn(r) >= 28 and r['month'] >= '2026-10'] for k in S}
    ex = [(c['train'], e) for c in K.CATS.values() if c.get('examples') for e in c['examples']]
    norm = {e: T.normalize(e) for _, e in ex}; rng = np.random.default_rng(K.SEED); fold = {}
    for c in sorted({c for c, _ in ex}):
        es = [e for k, e in ex if k == c]; rng.shuffle(es)
        for i, e in enumerate(es): fold[norm[e]] = i % 3
    small = [r for r in tr if r['label'] != 'sale'] + [r for i, r in enumerate([r for r in tr if r['label'] == 'sale']) if i % 5 == 0]
    rows = {n: [] for n in ('Logistic regression', 'Support vector machine')}
    for f in range(3):
        held = {k for k, v in fold.items() if v == f}
        a = [r for r in small if T.normalize(r['text']) not in held]; b = [r for k in test for r in test[k] if T.normalize(r['text']) in held]
        g = T.Featurizer().fit([r['text'] for r in a]); XA, XB = g.matrix(a), g.matrix(b); y = np.array([r['label'] for r in a]); w = K.weights(a)
        for n, key in zip(rows, ('Logistic regression (selected)', 'Support vector machine (linear)')):
            m = K.METHODS[key]().fit(XA, y, sample_weight=w); s = m.predict_proba(XB) if 'Log' in n else m.decision_function(XB)
            top = np.sort(s, 1); sure = top[:, -1] if 'Log' in n else top[:, -1] - top[:, -2]
            rows[n] += list(zip(sure, m.predict(XB), [r['label'] for r in b], [r['cents'] > 0 for r in b]))
    out = {'rows': len(rows['Logistic regression']), 'methods': {}}
    for n, v in rows.items():
        v = sorted(v, key=lambda z: -z[0]); o = {}
        for share in (.138, .3, .5, 1.):
            q = v[:round(share * len(v))]; ns = [z for z in q if z[2] != 'sale' and z[3]]
            o[f'{share:.0%}'] = {'right': round(float(np.mean([z[1] == z[2] for z in q])), 3), 'other_credits': len(ns), 'called_sale': sum(z[1] == 'sale' for z in ns)}
        out['methods'][n] = o
    json.dump(out, open(os.path.join(K.OUT, 'gate.json'), 'w'), indent=1); print(json.dumps(out, indent=1))
if __name__ == '__main__': main()
