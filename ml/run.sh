#!/bin/sh
# Build a candidate only. Production files change only via explicit review.
set -eu
mkdir -p work/candidate
python ml/generate_synthetic.py work/base.csv 7
python ml/generate_synthetic.py work/stress.csv 11 hard
python ml/train.py work/base.csv work/base
python ml/train.py work/stress.csv work/stress
cp work/stress/model.mjs work/candidate/model.mjs
cp work/stress/parity.json work/candidate/parity.json
cp work/base/results.json work/candidate/base.json
cp work/stress/results.json work/candidate/stress.json
node ml/review.mjs
