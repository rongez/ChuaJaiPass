#!/bin/sh
set -eu
mkdir -p work
python ml/generate_synthetic.py work/base.csv 7
python ml/generate_synthetic.py work/stress.csv 11 hard
python ml/train.py work/base.csv work/base
python ml/train.py work/stress.csv work/stress
cp work/stress/model.mjs ml/model.mjs
cp work/stress/parity.json ml/parity.json
cp work/base/results.json ml/base.json
cp work/stress/results.json ml/stress.json
