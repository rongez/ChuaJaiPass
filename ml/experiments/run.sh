#!/bin/sh
# Reproduce every number in docs/experiments/. About two minutes. The real-line test runs only where the owner's
# git-ignored label file exists; llm.py needs a local Ollama with llama3.2:3b and is skipped without it.
set -eu
cd "$(dirname "$0")/../.."
[ -x .venv/bin/python ] || { python3 -m venv .venv && .venv/bin/pip install -q -r ml/requirements.txt; }
mkdir -p work
[ -f work/base.csv ] || .venv/bin/python ml/generate_synthetic.py work/base.csv 7
[ -f work/stress.csv ] || .venv/bin/python ml/generate_synthetic.py work/stress.csv 11 hard
[ -f work/public/netra_statements.csv ] || .venv/bin/python ml/public/fetch_netra.py
.venv/bin/python ml/experiments/compare.py
.venv/bin/python ml/experiments/gate.py
node ml/experiments/pipeline.mjs
node ml/experiments/fairness.mjs
node ml/experiments/economics.mjs
if curl -sf http://127.0.0.1:11434/api/tags | grep -q 'llama3.2:3b'; then .venv/bin/python ml/experiments/llm.py; else echo 'Skipped llm.py: no local llama3.2:3b'; fi
