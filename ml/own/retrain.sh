#!/bin/sh
# Retrain your own classifier and switch the app to it if it is not worse on your real test lines.
# Usage: sh ml/own/retrain.sh ["what changed"]
set -eu
cd "$(dirname "$0")/../.."
PY=.venv/bin/python
[ -x "$PY" ] || { python3 -m venv .venv && .venv/bin/pip install -q -r ml/requirements.txt; }
mkdir -p work real/work/labels
[ -f work/base.csv ] || $PY ml/generate_synthetic.py work/base.csv 7
[ -f work/stress.csv ] || $PY ml/generate_synthetic.py work/stress.csv 11 hard
$PY ml/own/train.py --note "${1:-retrain}"
node ml/own/gate.mjs
node ml/own/promote.mjs
