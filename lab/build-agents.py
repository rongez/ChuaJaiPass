from pathlib import Path
import json
agents=[
('intake','Statement intake','Local PDF bytes and optional password','Masked rows, dates, signed satang, warnings','pdf.mjs and parseLines','Check the extracted row count and signs against the original. Scanned pages need OCR.','Confirm each debit is negative and every page is represented before using totals.'),
('labels','Transaction review','Local description and signed amount','Proposed class, token evidence and model strength','predict in model.mjs','Review unfamiliar descriptions and repeated entries. A QR reference alone cannot establish a sale.','Check transfers and refunds first. Correct any mistaken business or household labels.'),
('cash','Cash flow','Reviewed rows grouped by month','Sales, operating surplus and remaining cash','analyse in analysis.mjs','Subtract refund debits and business costs from QR sales. Personal spending and existing debt reduce remaining cash.','Statement surplus omits unrecorded costs and cash sales. Verify inventory and household withdrawals separately.'),
('score','Criteria review','Monthly summaries','Four weighted contributions and illustrative index','analyse in analysis.mjs','Stability, margin, retained cash and positive months describe observed activity. They do not predict repayment.','A partial month can distort this index. Check coverage and remember that the weights have no outcome validation.'),
('terms','Repayment scenarios','Lowest monthly free cash and explicit user assumptions','Monthly budget, principal equivalent, installments and total interest','scenario in analysis.mjs','At a fixed rate, a longer term lowers monthly payments but increases total interest when interest is positive.','The example reserves part of the weakest month for payments. Verify missing expenses and actual lender terms separately.')]
for name,title,inputs,outputs,tool,a,b in agents:
 p=Path('agents')/name;p.mkdir(parents=True,exist_ok=True)
 (p/'SKILL.md').write_text(f'''# {title}

The browser runs {tool}. Local input is {inputs}. Local output is {outputs}. Keep all case data in browser memory. Flag uncertain or incomplete evidence for human review. Never infer unseen income, approve or decline credit, recommend pricing or change financial results.

Your explanation task receives only two fixed KB passages. Choose the most useful general review reminder. Return only JSON {{"choice":0}} or {{"choice":1}}. If unsure choose 0. Never request data or invoke tools.
''')
 (p/'KB.json').write_text(json.dumps(dict(title=title,options=[a,b]),indent=2)+'\n')
