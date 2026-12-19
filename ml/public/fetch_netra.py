"""Download the bank-statement rows of the public Netra Thai Accounting Synth dataset (text only, no images).

Source: https://huggingface.co/datasets/botnick/Netra-Thai-Accounting-Synth (config photos_all_types,
doc_type bank_statement). Licence CC BY-SA 4.0. Every name, account and amount in it is synthetic.
Attribution and share-alike notes: THIRD_PARTY_NOTICES.md.

Writes work/public/netra_statements.csv (git-ignored) with one row per statement line:
statement_id,split,date,time,code,description,amount
Usage: .venv/bin/python ml/public/fetch_netra.py
"""
import csv, json, os, sys, time, urllib.parse, urllib.request
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'work', 'public', 'netra_statements.csv')
API = 'https://datasets-server.huggingface.co/filter'
DATASET = 'botnick/Netra-Thai-Accounting-Synth'

def page(split, offset):
    q = urllib.parse.urlencode({'dataset': DATASET, 'config': 'photos_all_types', 'split': split,
                                'where': "\"doc_type\"='bank_statement'", 'offset': offset, 'length': 100})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(API + '?' + q, timeout=60) as r:
                return json.load(r)
        except Exception as e:
            time.sleep(2 ** attempt)
    raise SystemExit('Download failed: ' + str(e))

def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    n = 0
    with open(OUT, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(['statement_id', 'split', 'date', 'time', 'code', 'description', 'amount'])
        for split in ['train', 'validation']:
            offset, total = 0, None
            while total is None or offset < total:
                j = page(split, offset)
                total = j.get('num_rows_total', 0)
                for row in j.get('rows', []):
                    r = row['row']
                    kie = json.loads(r['kie'])
                    for it in kie.get('items') or []:
                        amt = (it.get('deposit') or 0) - (it.get('withdrawal') or 0)
                        if not amt or not it.get('date') or not it.get('desc'): continue
                        w.writerow([r['id'], split, it['date'], it.get('time') or '', it.get('code') or '', it['desc'], round(amt, 2)]); n += 1
                offset += 100
    print(f'wrote {n} statement lines to {OUT}')

if __name__ == '__main__':
    main()
