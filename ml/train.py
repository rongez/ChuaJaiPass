"""ChuaJai Pass transaction classifier demo on SYNTHETIC data.
Compares a transparent rules baseline with a logistic-regression classifier.
Split: train on vendors V00-V27, months Jun-Sep; test on unseen vendors V28-V39, months Oct-Nov.
All numbers are SYNTHETIC-DEMO results and say nothing about real-world performance.
Usage: python ml/train.py synthetic_statements.csv results_dir"""
import sys, re, json, os
import numpy as np, pandas as pd
from scipy import sparse
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, precision_recall_fscore_support, confusion_matrix
CLASSES = ["sale", "own_transfer", "refund_reversal", "other"]
src, outdir = sys.argv[1], sys.argv[2]; os.makedirs(outdir, exist_ok=True)
df = pd.read_csv(src, keep_default_na=False)
if not (df.SYNTHETIC == "YES").all(): raise ValueError("Synthetic input required")
if len(sys.argv)!=3: raise ValueError('Synthetic evaluation only')
df["ts"] = pd.to_datetime(df.timestamp); df["month"] = df.ts.dt.month
df["hour"] = df.ts.dt.hour; df["dow"] = df.ts.dt.dayofweek
df["amount"] = df.amount.astype(float)

# ---- label-free engineered features (computed within each vendor only) ----
df["own_name"] = [int(bool(c) and c.upper() == h.upper()) for c, h in zip(df.counterparty, df.account_holder)]
key = df.vendor_id + "|" + df.amount.astype(str)
mirror = np.zeros(len(df), int)
from collections import defaultdict, deque
recent=defaultdict(deque)
for i in df.ts.sort_values().index:
    q=recent[key[i]]
    while q and (df.ts[i]-df.ts[q[0]]).total_seconds()>300: q.popleft()
    for j in q:
        if df.account_id[i]!=df.account_id[j] and df.direction[i]!=df.direction[j]:
            mirror[i]=mirror[j]=1
    q.append(i)
df["mirror"] = mirror
cpk = df.vendor_id + "|" + df.counterparty
df["cp_count"] = np.where(df.counterparty == "", 0, cpk.map(cpk.value_counts()))
df["cp_med_amt"] = np.where(df.counterparty == "", 0, df.groupby(cpk).amount.transform("median"))
df["round100"] = (df.amount % 100 == 0).astype(int)
df["log_amt"] = np.log1p(df.amount)
df["desc_norm"] = df.description.str.upper().str.replace(r"\d", "#", regex=True)

# ---- rules baseline (transparent, hand-written) ----
def rules(r):
    d = r.description.upper()
    if r.channel == "REV" or re.search(r"REFUND|REVERS|RETURN", d): return "refund_reversal", "reversal keyword/channel"
    if r.own_name or r.mirror: return "own_transfer", "account-holder name or mirrored transfer"
    if r.direction == "CR" and (r.channel == "QRM" or "QR" in d): return "sale", "merchant QR channel/keyword"
    if r.direction == "CR" and r.channel == "PP" and r.amount < 500 and 5 <= r.hour <= 13: return "sale", "small PromptPay in trading hours"
    return "other", "no sale pattern"
rr = df.apply(rules, axis=1, result_type="expand"); df["rule_pred"], df["rule_reason"] = rr[0], rr[1]

# ---- splits ----
vnum = df.vendor_id.str[1:].astype(int)
train = (vnum <= 27) & (df.month <= 9)
test = (vnum >= 28) & (df.month >= 10)
num_cols = ["log_amt", "hour", "dow", "own_name", "mirror", "cp_count", "cp_med_amt", "round100"]
cat_cols = ["direction", "channel", "bank"]
def fit_predict(tr, te):
    tf = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=3, max_features=5000)
    oh = OneHotEncoder(handle_unknown="ignore"); sc = StandardScaler()
    Xtr = sparse.hstack([tf.fit_transform(df.desc_norm[tr]), oh.fit_transform(df[cat_cols][tr]), sc.fit_transform(df[num_cols][tr])]).tocsr()
    Xte = sparse.hstack([tf.transform(df.desc_norm[te]), oh.transform(df[cat_cols][te]), sc.transform(df[num_cols][te])]).tocsr()
    clf = LogisticRegression(max_iter=3000, class_weight="balanced")
    clf.fit(Xtr, df.label[tr])
    P = clf.predict_proba(Xte); cls = list(clf.classes_)
    model=dict(classes=cls, words={k:int(v) for k,v in tf.vocabulary_.items()},idf=tf.idf_.tolist(),
        categories=[a.tolist() for a in oh.categories_],mean=sc.mean_.tolist(),scale=sc.scale_.tolist(),
        weights=clf.coef_.tolist(),bias=clf.intercept_.tolist())
    with open(f"{outdir}/model.mjs","w") as f: f.write("export default "+json.dumps(model)+"\n")
    with open(f"{outdir}/parity.json","w") as f:
        json.dump([dict(text=df.desc_norm[i],cat=df.loc[i,cat_cols].tolist(),num=df.loc[i,num_cols].astype(float).tolist(),p=p.tolist()) for i,p in zip(df[te].index[:80],P)],f)
    return np.array(cls)[P.argmax(1)], P, cls
pred, P, cls = fit_predict(train, test)
T = df[test].copy(); T["ml_pred"] = pred; T["ml_conf"] = P.max(1)

def scores(y, p):
    pr, rc, f, n = precision_recall_fscore_support(y, p, labels=CLASSES, zero_division=0)
    return {"macro_f1": round(f1_score(y, p, labels=CLASSES, average="macro"), 4),
            "accuracy": round(float((y == p).mean()), 4),
            "per_class": {c: {"precision": round(pr[i], 4), "recall": round(rc[i], 4), "support": int(n[i])} for i, c in enumerate(CLASSES)}}
def money(D, col, abstain=None):
    D = D.copy()
    if abstain is not None: D.loc[D.ml_conf < abstain, col] = "review"
    sign = lambda lab, dirn: np.where((lab == "sale") & (dirn == "CR"), 1, np.where((lab == "refund_reversal") & (dirn == "DR"), -1, 0))
    D["true_s"] = D.amount * sign(D.label, D.direction); D["pred_s"] = D.amount * sign(D[col], D.direction)
    pred_sale = (D[col] == "sale") & (D.direction == "CR")
    false_sale = (pred_sale & (D.label != "sale")).astype(float) * D.amount
    vm = D.groupby(["vendor_id", "month"])[["true_s", "pred_s"]].sum()
    err = (vm.pred_s - vm.true_s).abs() / vm.true_s
    return {"false_sale_amount_share": round(false_sale.sum() / (pred_sale * D.amount).sum(), 5),
            "false_sale_rows": int((pred_sale & (D.label != "sale")).sum()),
            "monthly_abs_err_median": round(float(err.median()), 4), "monthly_abs_err_max": round(float(err.max()), 4),
            "monthly_signed_err_mean": round(float(((vm.pred_s - vm.true_s) / vm.true_s).mean()), 4),
            "review_rate": round(float((D[col] == "review").mean()), 4), "vendor_months": int(len(vm))}
def calibration(P, y, cls, bins=10):
    Y = np.array([[1.0 if yy == c else 0.0 for c in cls] for yy in y])
    brier = float(((P - Y) ** 2).sum(1).mean())
    conf = P.max(1); correct = (np.array(cls)[P.argmax(1)] == np.array(y)).astype(float)
    edges = np.linspace(0, 1, bins + 1); ece = 0
    for a, b in zip(edges[:-1], edges[1:]):
        m = (conf > a) & (conf <= b)
        if m.any(): ece += m.mean() * abs(conf[m].mean() - correct[m].mean())
    return {"brier_multiclass": round(brier, 5), "ece_top_label": round(float(ece), 5)}

res = {"note": "SYNTHETIC-DEMO results; not evidence of real-world performance",
       "rows_total": int(len(df)), "rows_train": int(train.sum()), "rows_test": int(test.sum()),
       "split": "train V00-V27 Jun-Sep 2026; test unseen V28-V39 Oct-Nov 2026",
       "rules": {**scores(T.label, T.rule_pred), **money(T, "rule_pred")},
       "logreg": {**scores(T.label, T.ml_pred), **money(T, "ml_pred"), **calibration(P, T.label, cls)},
       "logreg_abstain_0.7": money(T, "ml_pred", abstain=0.7)}
reviewed=T.ml_pred.where(T.ml_conf>=.7,'review')
res['logreg_abstain_0.7']['macro_f1']=scores(T.label,reviewed)['macro_f1']
cm = pd.DataFrame(confusion_matrix(T.label, T.ml_pred, labels=CLASSES), index=["true_" + c for c in CLASSES], columns=["pred_" + c for c in CLASSES])
cm_r = pd.DataFrame(confusion_matrix(T.label, T.rule_pred, labels=CLASSES), index=["true_" + c for c in CLASSES], columns=["pred_" + c for c in CLASSES])
json.dump(res, open(f"{outdir}/results.json", "w"), indent=2)
cm.to_csv(f"{outdir}/confusion_logreg.csv"); cm_r.to_csv(f"{outdir}/confusion_rules.csv")
T[["vendor_id","account_id","timestamp","amount","direction","channel","description","label","rule_pred","rule_reason","ml_pred","ml_conf"]].head(300).to_csv(f"{outdir}/sample_predictions.csv", index=False)
print(json.dumps(res, indent=2)); print(cm_r); print(cm)
