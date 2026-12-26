"""Download the US Bank Transaction Categories v2 file (MIT licence, synthetic) at a pinned revision.

Source: https://huggingface.co/datasets/DoDataThings/us-bank-transaction-categories-v2
Used only by ml/own/experiment.py (candidates D, E and H). The model in use does not contain it.
Writes work/public/usv2/transactions-synthetic.csv (git-ignored).
Usage: .venv/bin/python ml/public/fetch_usv2.py
"""
import hashlib, os, urllib.request
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
REV = '3e8d052cb7b362fb1a04b6064d2331982553ea56'
URL = f'https://huggingface.co/datasets/DoDataThings/us-bank-transaction-categories-v2/resolve/{REV}/transactions-synthetic.csv'
OUT = os.path.join(ROOT, 'work', 'public', 'usv2', 'transactions-synthetic.csv')
EXPECTED = '0424aed6e76f74a5'  # first 16 hex of sha256, as recorded in docs/experiments/training.json

def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with urllib.request.urlopen(URL, timeout=120) as r: data = r.read()
    got = hashlib.sha256(data).hexdigest()[:16]
    if got != EXPECTED: raise SystemExit(f'Unexpected file (sha256 {got}). Not saved.')
    open(OUT, 'wb').write(data)
    print(f'wrote {OUT} ({len(data)} bytes, sha256 {got})')

if __name__ == '__main__':
    main()
