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
See `fairness.json` and `economics.json`, where every input is listed. `fairness-weak.json` tests if the margin benchmark still notices a weak shop: it does for a dessert shop that keeps 27% (usual 45%), and it does not for a fresh-market stall that keeps 24% (usual 30%), so the benchmark stays switched off. Most cost inputs are assumptions.

### Bigger local language models (`llm.json`, `pipeline.json`)
MacBook Pro, M5 Pro, 24 GB. Ollama, temperature 0, no examples given, one plain sentence per category ("guide" prompt). All lines are synthetic or invented; no real statement line was sent to any language model.

| | A: 110 synthetic lines | B: 199 unseen wordings | D: app's 41 unsure lines, right | Time per line | Memory |
|---|---|---|---|---|---|
| Llama 3.2 3B | 43% (34% with the short prompt) | 49% | 16 | 0.1 s | 2 GB |
| Qwen 3.5 9B | 82% | 89% | 36 | 0.4 s | 16 GB |
| **Gemma 4 12B (hint)** | 85% | 93% | 36 | 0.4 s | 15 GB |
| Gemma 4 26B | 87% | 95% | 40 | 0.4 s | 19 GB |
| Our logistic regression | 98% | 47% | n/a | under 1 ms | tiny |
| App today | n/a | n/a | 5 | under 1 ms | tiny |

- **A favours our classifier**, which trained on lines from the same generator. In **B** the keyword rules score 99.5% because they were written with those words, so B says little about the full app.
- **D** is 66 wordings invented before any model saw them, 3 per category, run through the app's real code. The app alone is right on 25 (38%) and unsure about 41. With Gemma 4 12B on the unsure lines it would be right on 56 (85%), with 26B on 60 (91%). The wordings were written by the AI assistant that built the test and are clearer than many real lines. The gap between 12B and 26B is within the margin of error.
- **C: no help on bare bank codes.** The 5,103 lines the app would ask 24 synthetic vendors about have only four wordings, such as "PP RECEIVE". Gemma 4 12B called all 190 non-sales a sale, and the median loan stayed 2.9% too high. Only the vendor knows, so the check stays.
- **Decision:** the classifier stays in charge. A language model may offer a hint on unsure lines (`SUGGEST_MODEL`, off by default), which the seller must tap to accept. 12B rather than 26B, because 26B takes 19 of 24 GB.

## E. Opening hours and usual sale (`shop.json`)
24 synthetic vendors, six months, real app code. "Worst case" means the seller answers single questions correctly but accepts the whole group without looking.

| | Single questions a month | Payments in the group | False-sale value, worst case (median / worst vendor) | Loan too high, worst case (median / worst) |
|---|---|---|---|---|
| Today | 34.4 | none | 0.01% / 0.3% | 0% / 0% |
| Usual sale only | 5.2 | 29 | 0.3% / 1.8% | 0% / 12.5% |
| Hours and usual sale | 5.2 | 29 | 0.3% / 1.8% | 0% / 12.5% |

- **The gain is less work, not better labels.** A seller who opens the group gets today's accuracy.
- **Time adds little by itself here:** single questions catch 59 of 220 misread payments with hours and 52 without. We also wrote the hours of the synthetic sales, so this is not evidence about real shops.
- **An odd time is a reason to ask, not proof.** THB 20,000 at 04:00 for a shop open 08:00 to 16:00 stays out of sales and is asked about.
- **Real lines:** all 163 carry a time. 136 of 142 real sales came outside 08:00 to 16:00 even with an hour's grace, because these shops trade at night. A fixed daytime rule would raise questions from 11 to 18; hours read from the statement give 12. There is no real non-sale credit, so real lines cannot show whether hours catch one.
- **Business type** is printed on the pass and does not change any label. Cash habits are not asked: no data here has cash deposits, so the benefit cannot be tested.
