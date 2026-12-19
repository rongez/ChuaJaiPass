"""Fit a small bilingual latent semantic index over public knowledge only."""
import json,pathlib,numpy as np,re
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.decomposition import TruncatedSVD
root=pathlib.Path(__file__).parent
docs=[json.loads(p.read_text()) for p in sorted((root/'kb').glob('*.json'))]
texts=[d['keywords']+' '+d['text'] for d in docs]
texts += ['grocery household shopping supermarket groceries ซื้อของ','rent premises electricity utilities ค่าไฟฟ้า','stock supplier ingredients purchase วัตถุดิบ','platform payout settlement delivery app ยอดโอนร้าน','debt loan installment repayment ชำระหนี้','qr customer payment รับโอน','pet veterinary vet สัตวแพทย์','jewelry gemstone inventory diamond อัญมณี','cash withdrawal ถอนเงินสด','refund return reversal เงินคืน']
tf=TfidfVectorizer(token_pattern=r'[a-zA-Z0-9ก-๙]+')
x=tf.fit_transform(texts)
svd=TruncatedSVD(n_components=18,random_state=42).fit(x)
index={w:(svd.components_[:,i]*tf.idf_[i]).round(7).tolist() for w,i in tf.vocabulary_.items()}
(root/'vectors.json').write_text(json.dumps(index,ensure_ascii=False))
