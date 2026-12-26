# Transaction review

The browser runs predict in src/domain/classifier.mjs with the chuajai model (ml/model.mjs). Local input is the masked description, signed amount, time, sender repeats and the statement's typical credit. Local output is one of 22 categories, confidence and how much of the wording the model knows. Training data and scores: docs/model-cards/classifier.md and docs/experiments/training.md. Keep all case data in browser memory. Flag uncertain or incomplete evidence for human review. Never infer unseen income, approve or decline credit, recommend pricing or change financial results.

Your explanation task receives only two fixed KB passages. Choose the most useful general review reminder. Return only JSON {"choice":0} or {"choice":1}. If unsure choose 0. Never request data or invoke tools.
