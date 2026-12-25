# Experiments, 25 December 2026

Run `npm run experiments`. Seeds are fixed. Real lines stay on the owner's Mac; only counts and rates appear here. Synthetic results show how the method behaves, **not** real-world performance.

## A. Eight methods, same data
Train 112,587 lines (28 synthetic vendors, seed and public lines). Test: vendors never trained on (10,924 standard, 11,572 with noisy wording) and 163 real lines.

| Method | Macro F1 standard | Macro F1 noisy | False-sale value, noisy | Real accuracy |
|---|---|---|---|---|
| Always "sale" (majority) | 0.043 | 0.043 | 60.1% | 87.1% |
| Keyword rules | 0.889 | 0.895 | 21.7% | 98.8% |
| Naive Bayes | 0.933 | 0.953 | 0.1% | 90.8% |
| **Logistic regression (used)** | 0.977 | 0.986 | 1.0% | 98.8% |
| Linear SVM | 0.977 | 0.984 | 1.0% | 98.8% |
| Decision tree | 0.942 | 0.971 | 1.1% | 74.9% |
| Random forest | 0.976 | 0.985 | 1.0% | 87.7% |
| Neural network, 64 units | 0.982 | 0.987 | 1.2% | 98.2% |

The tree models look fine on synthetic data and fail on real lines, so synthetic scores alone cannot choose a model. Rules match the model on the real lines because that sample is easy: it has no loan, salary or family money coming in.

## B. Wording never seen in training (559 lines)
Logistic regression 42% right overall; at 0.90 confidence it decides 14% of lines and is right on 95%. SVM scores 77% and random forest 74%. Behind the gate the gap closes: on their surest 14% of lines logistic regression is right on 95% and SVM on 96%, and neither calls a non-sale credit a sale (`gate.json`). SVM stays reliable further down (92% right on its surest half, against 68%), so it is the challenger for the next version. Keyword rules score 99.8% only because they were written with those words.

## C. What a labelling error does to the loan
24 synthetic vendors, six months, 35% of sales kept.

| | Lines to check a month | False-sale value (median) | Loan too high by (median) | Loans over 10% too high |
|---|---|---|---|---|
| Rules only | 408 | 7.9% | 51.9% | 23 of 24 |
| Rules and model, nobody checks | 34 | 0.7% | 2.9% | 4 of 24 |
| Rules and model, vendor checks flagged lines | 34 | 0.0% | 0.0% | 0 of 24 |

The size depends on the margin assumption. With 30% kept, the first two rows become 96.4% and 5.8%; with 45% kept, 9.4% and 0.0%.

## D. Fairness, language model, economics
See `fairness.json`, `llm.json` (110 synthetic lines: llama3.2 3B, no examples given, 33.6% right; logistic regression 98.2%) and `economics.json`, where every input is listed. Most cost inputs are assumptions.
