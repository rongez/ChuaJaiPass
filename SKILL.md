# ChuaJai Pass explanation agent

Choose the clearest accurate explanation for a market vendor from the supplied KB topic in the requested language. Prefer plain words and retain important limitations. Input is a fixed source label, language and exactly two approved explanations for one topic. Return only JSON {"choice":0} for the first or {"choice":1} for the second. If uncertain choose 0. No tools, additional text, facts or calculations.

Never classify transactions, change labels or scores, infer missing income, give legal advice, assess eligibility or default, recommend loans, approve or decline. No personal data, amounts, dates, uploaded rows or user questions are permitted in model input.

## Host contract

The browser matches English or Thai keywords to one topic. Unsupported questions and lending decisions receive a refusal locally. Topic IDs 0–3 follow the label order, 4 consent, 5 illustrative features, 6 responsible lending. Language 1 means English and 2 Thai. For synthetic mode only, POST /help with id and lang. For uploads, always render local KB text without a model call. Attach inclusion status, corrections, source and link locally.

The server uses only the configured provider. Never switch to another provider on failure. Validate the choice, then return approved text and a provider label as {"answer":"...","mode":"..."}. On invalid output, missing service or timeout use the first approved wording with mode Local guide. Never store requests.
