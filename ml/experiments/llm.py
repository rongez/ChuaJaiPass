"""Local language models (Ollama) against the rules and the selected classifier. SYNTHETIC lines only; no real statement
line is sent to any language model, and nothing leaves this computer.

  A  110 lines, 5 per category, vendors nobody trained on. Two prompts: "short" (category names only) and "guide" (one
     plain sentence per category, written without copying the training wordings).
  B  wording never seen in training: up to 12 lines per category from test B in compare.py. The classifier is retrained
     three times without the wording; the language model has never seen any of our data.
  C  only when work/experiments/flagged.json exists (written by pipeline.mjs --export): the lines the app would ask the
     vendor about. Answers go to work/experiments/llm-flagged-<model>.json for pipeline.mjs to use.

  D  new-wording.json: 66 invented wordings through the app's real code (app-order.mjs: rules, then model, then default).
     "app then llm" lets the language model answer only the lines the app is unsure about.

Usage: .venv/bin/python ml/experiments/llm.py [A] [B] [C] [D] model [model ...]   → docs/experiments/llm.json
Answers are cached in work/experiments/llm-cache-<model>.jsonl, so an interrupted run can continue."""
import json, os, re, subprocess, sys, time, urllib.request
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compare as K
T = K.T
P = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/config/suggest-prompt.json')))
BASE, GUIDE = P['intro'], P['guide']   # the app's optional hint uses the same prompt
assert set(GUIDE) == set(T.CLASSES), set(GUIDE) ^ set(T.CLASSES)
SYSTEM = {'short': BASE + ', '.join(T.CLASSES) + '.', 'guide': BASE + '\n' + '\n'.join(f'- {c}: {GUIDE[c]}' for c in T.CLASSES) + '\n' + P['outro']}
SCHEMA = {'type': 'object', 'properties': {'category': {'type': 'string', 'enum': list(T.CLASSES)}}, 'required': ['category']}

class LLM:
    def __init__(s, name):
        s.name = name; s.path = os.path.join(K.WORK, 'llm-cache-' + re.sub(r'\W', '-', name) + '.jsonl'); s.cache = {}; s.ms = []; s.bad = 0
        if os.path.exists(s.path):
            for l in open(s.path): k, v, ms = json.loads(l); s.cache[k] = (v, ms)
        s.f = open(s.path, 'a')
        think = 'thinking' in json.load(s.post('show', {'model': name})).get('capabilities', [])
        s.extra = {'think': False} if think else {}
        s.call('short', 'IN 100 THB at 08:00: QR (typical money in: 100 THB)')   # load the model before timing
    def post(s, path, body):
        return urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:11434/api/' + path, json.dumps(body).encode(), {'Content-Type': 'application/json'}), timeout=300)
    def call(s, prompt, line):
        t = time.time()
        r = json.load(s.post('chat', {'model': s.name, 'stream': False, 'format': SCHEMA, **s.extra, 'keep_alive': '5m', 'options': {'temperature': 0, 'seed': 7, 'num_predict': 40, 'num_ctx': 2048},
            'messages': [{'role': 'system', 'content': SYSTEM[prompt]}, {'role': 'user', 'content': line}]}))
        try: c = json.loads(r['message']['content'])['category']
        except (ValueError, KeyError): c = 'other'; s.bad += 1
        return c, 1000 * (time.time() - t)
    def ask(s, prompt, r):
        line = f"{'IN' if r['cents'] > 0 else 'OUT'} {abs(r['cents']) / 100:.0f} THB at {r['time'] or 'unknown time'}: {r['text']} (typical money in: {r['typical']:.0f} THB)"
        k = prompt + '|' + line
        if k not in s.cache:
            s.cache[k] = s.call(prompt, line); s.f.write(json.dumps([k, *s.cache[k]], ensure_ascii=False) + '\n'); s.f.flush()
        s.ms.append(s.cache[k][1]); return s.cache[k][0]
    def run(s, prompt, rows):
        s.ms = []; return [s.ask(prompt, r) for r in rows], round(float(np.median(s.ms)), 1)
    def memory(s):
        m = [x for x in json.load(urllib.request.urlopen('http://127.0.0.1:11434/api/ps'))['models'] if x['name'] == s.name]
        return {'memory_gb': round(m[0]['size'] / 1e9, 1), 'on_gpu': round(m[0]['size_vram'] / m[0]['size'], 2)} if m else {}

def sets():
    S, seed, public = K.data()
    test = {k: [r for r in S[k] if K.vn(r) >= 28 and r['month'] >= '2026-10'] for k in S}; pool = [r for k in S for r in test[k]]
    rng = np.random.default_rng(K.SEED); A = []
    for c in T.CLASSES:
        p = [r for r in pool if r['label'] == c]; A += [p[i] for i in rng.choice(len(p), 5, replace=False)]
    return S, seed, public, test, A

def unseen(S, seed, public, test):
    """Same folds as compare.py test B; returns rows with the classifier's answer and confidence."""
    tr = [r for k in S for r in S[k] if K.vn(r) <= 27 and r['month'] <= '2026-09'] + seed + [r for r in public if r['set'] == 'train']
    ex = [(c['train'], e) for c in K.CATS.values() if c.get('examples') for e in c['examples']]
    norm = {e: T.normalize(e) for _, e in ex}; rng = np.random.default_rng(K.SEED); fold = {}
    for c in sorted({c for c, _ in ex}):
        es = [e for k, e in ex if k == c]; rng.shuffle(es)
        for i, e in enumerate(es): fold[norm[e]] = i % 3
    small = [r for r in tr if r['label'] != 'sale'] + [r for i, r in enumerate([r for r in tr if r['label'] == 'sale']) if i % 5 == 0]
    rows, pred, conf = [], [], []
    for f in range(3):
        held = {k for k, v in fold.items() if v == f}
        a = [r for r in small if T.normalize(r['text']) not in held]; b = [r for k in test for r in test[k] if T.normalize(r['text']) in held]
        g = T.Featurizer().fit([r['text'] for r in a]); m = K.METHODS['Logistic regression (selected)']().fit(g.matrix(a), [r['label'] for r in a], sample_weight=K.weights(a))
        P = m.predict_proba(g.matrix(b)); rows += b; pred += list(m.classes_[P.argmax(1)]); conf += list(P.max(1))
    keep = []; rng = np.random.default_rng(K.SEED)
    for c in sorted({r['label'] for r in rows}):
        i = [j for j, r in enumerate(rows) if r['label'] == c]; keep += list(rng.permutation(i)[:12])
    return [rows[i] for i in keep], [pred[i] for i in keep], [float(conf[i]) for i in keep]

def score(rows, pred):
    y = [r['label'] for r in rows]; ns = [(a, b) for a, b, r in zip(y, pred, rows) if a != 'sale' and r['cents'] > 0]
    ok = sum(a == b for a, b in zip(y, pred))
    return {'rows': len(y), 'right': round(ok / len(y), 4), 'right_95': K.wilson(ok, len(y)), 'macro_f1': round(float(K.f1_score(y, pred, labels=sorted(set(y)), average='macro', zero_division=0)), 4),
            'other_credits': len(ns), 'other_credits_called_sale': sum(b == 'sale' for _, b in ns)}

def main():
    parts = [a for a in sys.argv[1:] if a in 'ABCD']; models = [a for a in sys.argv[1:] if a not in 'ABCD']
    path = os.path.join(K.OUT, 'llm.json'); out = json.load(open(path)) if os.path.exists(path) else {}
    if out.get('format') != 2: out = {'format': 2, 'synthetic': True, 'A': {}, 'B': {}, 'models': {}}
    S, seed, public, test, A = sets(); lr = json.load(open(os.path.join(K.WORK, 'holdout-model.json')))
    if 'A' in parts:
        out['A']['Logistic regression'] = score(A, [T.predict_saved(lr, r)[0] for r in A]); out['A']['Keyword rules'] = score(A, [T.rules(r) for r in A])
    if 'B' in parts:
        B, bp, bc = unseen(S, seed, public, test); unsure = [i for i, c in enumerate(bc) if c < .9]
        out['B']['Logistic regression'] = {**score(B, bp), 'below_gate': score([B[i] for i in unsure], [bp[i] for i in unsure])}
        out['B']['Keyword rules'] = score(B, [T.rules(r) for r in B])
    if 'D' in parts:
        D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'new-wording.json')))['rows']
        app = json.loads(subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'app-order.mjs')], capture_output=True, text=True, check=True).stdout)
        ask = [i for i, a in enumerate(app) if a['unsure']]
        out.setdefault('D', {})['App today: rules, model, default'] = {**score(D, [a['label'] for a in app]), 'lines_app_is_unsure_about': len(ask), 'unsure_right': sum(app[i]['label'] == D[i]['label'] for i in ask)}
    for name in models:
        m = LLM(name)
        for p in SYSTEM:
            if 'A' in parts: q, ms = m.run(p, A); out['A'][f'{name}, {p}'] = {**score(A, q), 'ms_per_line': ms}; print('A', name, p, out['A'][f'{name}, {p}'], flush=True)
        if 'B' in parts:
            short = score(B, m.run('short', B)[0]); q, ms = m.run('guide', B); mix = [bp[i] if bc[i] >= .9 else q[i] for i in range(len(B))]
            out['B'][name] = {**score(B, q), 'ms_per_line': ms, 'below_gate': score([B[i] for i in unsure], [q[i] for i in unsure]), 'classifier_then_llm': score(B, mix), 'short_prompt_right': short['right']}; print('B', name, out['B'][name], flush=True)
        if 'D' in parts:
            for p in SYSTEM:
                q, ms = m.run(p, D); mix = [q[i] if a['unsure'] else a['label'] for i, a in enumerate(app)]
                out['D'][f'{name}, {p}'] = {'alone': score(D, q), 'app_then_llm': score(D, mix), 'unsure_right': sum(q[i] == D[i]['label'] for i in ask), 'ms_per_line': ms}; print('D', name, p, out['D'][f'{name}, {p}'], flush=True)
        if 'C' in parts:
            C = json.load(open(os.path.join(K.WORK, 'flagged.json'))); q, ms = m.run('guide', C); s = score(C, q); print('C', name, s, ms, flush=True)
            json.dump({r['key']: a for r, a in zip(C, q)}, open(os.path.join(K.WORK, 'llm-flagged-' + re.sub(r'\W', '-', name) + '.json'), 'w'))
            out.setdefault('C', {})[name] = {**s, 'ms_per_line': ms}
        out['models'][name] = {**m.memory(), 'unreadable_answers': m.bad}
        json.dump(out, open(path, 'w'), indent=1); m.post('generate', {'model': name, 'keep_alive': 0}).read()
if __name__ == '__main__': main()
