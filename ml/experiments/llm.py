"""Zero-shot test of a small local language model (Ollama llama3.2:3b) against the selected classifier and the rules.
Same 110 SYNTHETIC lines for all three: 5 per category from vendors none of them trained on. Nothing leaves this computer
and no real statement line is used. Usage: .venv/bin/python ml/experiments/llm.py → docs/experiments/llm.json"""
import json, os, sys, time, urllib.request
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compare as C
T = C.T
S, seed, public = C.data()
pool = [r for k in S for r in S[k] if C.vn(r) >= 28 and r['month'] >= '2026-10']
rng = np.random.default_rng(C.SEED); rows = []
for c in T.CLASSES:
    p = [r for r in pool if r['label'] == c]
    rows += [p[i] for i in rng.choice(len(p), 5, replace=False)]
SCHEMA = {'type': 'object', 'properties': {'category': {'type': 'string', 'enum': T.CLASSES}}, 'required': ['category']}
SYSTEM = ('You label one line of a Thai market seller\'s bank statement. Money in is normally "sale" (a customer payment) and money out is normally '
          '"stock_purchase", unless the wording shows something else. An unusually large credit is "capital_in". Categories: ' + ', '.join(T.CLASSES) + '.')
def ask(r):
    line = f"{'IN' if r['cents'] > 0 else 'OUT'} {abs(r['cents']) / 100:.0f} THB at {r['time'] or 'unknown time'}: {r['text']} (typical money in: {r['typical']:.0f} THB)"
    body = {'model': 'llama3.2:3b', 'stream': False, 'format': SCHEMA, 'options': {'temperature': 0, 'seed': 7, 'num_predict': 30},
            'messages': [{'role': 'system', 'content': SYSTEM}, {'role': 'user', 'content': line}]}
    q = urllib.request.Request('http://127.0.0.1:11434/api/chat', json.dumps(body).encode(), {'Content-Type': 'application/json'})
    return json.loads(json.load(urllib.request.urlopen(q, timeout=60))['message']['content'])['category']
ask(rows[0]); t = time.time(); llm = [ask(r) for r in rows]; ms = 1000 * (time.time() - t) / len(rows)
model = json.load(open(os.path.join(C.WORK, 'holdout-model.json')))
t = time.time(); lr = [T.predict_saved(model, r)[0] for r in rows]; ms2 = 1000 * (time.time() - t) / len(rows)
out = {'synthetic': True, 'rows': len(rows), 'per_category': 5, 'methods': {
    'Local LLM, zero-shot (llama3.2:3b)': {**C.measure(rows, llm), 'ms_per_line': round(ms, 1)},
    'Logistic regression (selected)': {**C.measure(rows, lr), 'ms_per_line': round(ms2, 1)},
    'Keyword rules': C.measure(rows, [T.rules(r) for r in rows])}}
json.dump(out, open(os.path.join(C.OUT, 'llm.json'), 'w'), indent=1); print(json.dumps(out, indent=1))
