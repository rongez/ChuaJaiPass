import {readFileSync,writeFileSync} from 'node:fs'
const data=JSON.parse(readFileSync('v4/benchmark.json'))
const base=JSON.parse(readFileSync('ml/base.json')),hard=JSON.parse(readFileSync('ml/stress.json'))
const money=n=>Math.round(n).toLocaleString('en-US')
const table=(titles,rows)=>'<table><thead><tr>'+titles.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const pages=[]
function page(section,title,content){pages.push('<section><header><b><img src="../pass/logo.svg">ChuaJai Pass</b><small>V4　 /　 '+section+'</small></header><h1>'+title+'</h1>'+content+'<footer><span>NEURALEDGE　 /　 PRIVATE CLASSROOM REVIEW</span><span>19 DEC 2026　　 '+String(pages.length+1).padStart(2,'0')+'</span></footer></section>')}
const style=`@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;font:14px/1.48 Arial,sans-serif;color:#17264c}section{position:relative;width:210mm;height:296mm;padding:16mm 17mm;break-after:page}section:last-child{break-after:auto}header,footer,.numbers,.flow{display:flex;align-items:center;justify-content:space-between;gap:9px}header b{font-size:21px}img{width:42px;vertical-align:middle;margin-right:10px}small,footer{font-size:11px;letter-spacing:1.25px;font-weight:bold;color:#37549a}h1{font-size:34px;letter-spacing:-1.2px;line-height:1.1;margin:28px 0 15px}h2{font-size:20px;letter-spacing:-.4px;margin:22px 0 7px}p{margin:7px 0 12px}aside,.flow>div,.numbers>div{background:#eef3ff;padding:15px;border-radius:11px;margin:12px 0}aside{padding:15px 19px}aside.warm{background:#fff0e9;border-left:4px solid coral}.numbers>div,.flow>div{flex:1;align-self:stretch;font-size:13px}.numbers b{display:block;color:#1945b5;font-size:25px}.flow b{display:block;font-size:15px}.flow{color:#20429c}.flow>div{margin:6px 0}table{border-collapse:collapse;width:100%;font-size:13px}th,td{padding:8px 9px;border-bottom:1px solid #d6dfef;text-align:left;vertical-align:top}th{background:#193986;color:white}td:first-child{font-weight:bold}footer{position:absolute;bottom:13mm;left:17mm;right:17mm;border-top:1px solid #dbe2f1;padding-top:12px}.note{font-size:12px;color:#455776}a{color:#2448ad}code{font-size:12px}li{margin-bottom:7px}.bar{display:inline-block;background:#2e53c5;height:11px;border-radius:3px}.neg{background:#e87551}section:first-child h1{font-size:36px}section:first-child header{margin-bottom:34px}`
page('EXECUTIVE SUMMARY','ChuaJai Pass V4 — Expert Agentic AI, Income Verification and Business Value Assessment',`
<p>Market vendors often receive customer payments, personal transfers and business expenses in the same account. ChuaJai Pass turns these records into a reviewable income summary. It leaves credit decisions with the lender.</p>
<div class="numbers"><div><b>0.9753</b>Stress-test macro-F1<br>Four-way classifier</div><div><b>5.26%</b>Median monthly error<br>When uncertain rows wait</div><div><b>4 of 6</b>Expected bookkeeping labels<br>Local expert diagnostic</div></div>
<aside class="warm"><b>Recommendation · Continue with a supervised pilot.</b><br>The statistical model reproduced its earlier results. The held-row workflow exceeds the proposal’s monthly error target. Local AI can help the owner ask better questions, but its suggestions require verification.</aside>
<h2>What changed</h2>
<p>The seller can select a business, inspect individual transactions, ask a local expert for help, assign costs across businesses and retain verified examples with consent. The demo exposes the retrieval sources, calculation stages and lender economics.</p>
<h2>Where business value comes from</h2>
<p>In the default scenario the commercial bank saves THB 188,333 in year one. Nano finance loses THB 13,000 at its initial volume. Doubling approvals makes that case positive. The cooperative loses more because assisted review costs more than manual review on every approval.</p>
<h2>Decision boundary</h2>
<p>ChuaJai Pass does not approve credit, authenticate bank documents, estimate unobserved cash or predict default. All performance figures come from synthetic cases. All lender figures are adjustable business assumptions.</p>
<p class="note">Scope · Local Mac demonstration. No customer transactions, credentials or account information are included in this report.</p>`)
page('PROPOSAL ALIGNMENT','From statement to seller evidence',`
<p>The core question remains whether an incoming payment came from a customer. Accounting and business attribution are additional review tools. Only a verified user action can apply an expert suggestion.</p>
${table(['Proposal requirement','Working implementation','Boundary'],[
['Intake and consent','Multiple local PDF files and account aliases. Krungsri running-balance and totals checks.','No live bank feed, OCR or LINE signup.'],
['Classify each line','Logistic regression, transaction features, direction checks and a 0.70 review threshold.','No real-vendor calibration. Fixed trading-hour proxy.'],
['Sales evidence','Merchant channel, likely PromptPay, personal exclusions, transfer matching and corrections.','Missing sender data limits automation.'],
['Expert extension','Business cost, personal, financing, stock, tax, capital and refund review with split shares.','Split attribution changes business allocation. It does not split one row into several accounting categories.'],
['Income Pass','Monthly confirmed and likely sales, outflows, money kept, grade and optional masked ledger.','No decision or rate quote. No lender submission.'],
['Feedback','Encrypted verified examples by profile and direction, deletion and local export.','No automatic retraining, external dispute queue or lender consent registry.']])}
<h2>Worked seller example · fictional market stall</h2>
<p>Confirmed receipts of THB 51,840 plus likely receipts of THB 5,580 produce THB 57,420 across three months. Deducting THB 35,190 in relevant payments leaves THB 22,230, or <b>38.71% retained, Grade B</b>. Half of average monthly retained cash is THB 3,705.</p>
<aside><b>Proposed grade bands</b><br>A starts at 40% with history. B starts at 25%, C at 10%, and D requires manual review below 10%. The app requires three consecutive observed months, owner confirmation and no unresolved rows before showing any repayment illustration. A partial month still requires manual verification.</aside>
<p class="note">Operating surplus excludes personal spending and repayments. Statement cash flow cannot establish accrual profit. A verified inventory purchase affects cash paid out even when it is not expensed immediately.</p>`)
page('SYSTEM DESIGN','How the local workflow operates',`
<div class="flow"><div><b>1 · Browser</b>PDF.js extraction<br>Reconciliation</div>→<div><b>2 · Browser</b>Features and logistic probabilities</div>→<div><b>3 · Owner</b>Review, correct and print</div></div>
<div class="flow"><div><b>Optional check</b>Selected row and explicit consent</div>→<div><b>Local service</b>SKILL documents, SQLite, ranked KB</div>→<div><b>Ollama</b>Constrained JSON, validation and advice</div></div>
<p>Ten logical responsibilities share one model. Browser tools perform extraction, feature engineering, arithmetic and rendering. The expert service selects the relevant instructions for each local check. The seven preset help topics remain a separate explanation path.</p>
${table(['Stage','Responsibility and evidence'],[
 ['01 · Statement','Read signed text or supported bank columns. Reject arithmetic mismatches.'],
 ['02 · Entity','Match owned accounts, declared aliases and possible mirrored movements.'],
 ['03 · Revenue','Compare the statistical prediction with merchant and personal payment evidence.'],
 ['04 · Expense','Consider business, household, inventory, financing and mixed spending.'],
 ['05 · Attribution','Combine industry context, declared relationship and prior verified category.'],
 ['06 · Behavior','Flag recurring amounts, frequency and payments over five times the median.'],
 ['07 · Cash flow','Aggregate sales and outflows by day, week and month in integer satang.'],
 ['08 · Validation','Check permitted categories, direction, answer fields and retrieved source IDs.'],
 ['09 · Income Pass','Calculate money kept, grade and outstanding evidence checks.'],
 ['10 · Feedback','Explain, correct, optionally save, retrieve and revoke verified examples.']])}
<aside class="warm">The workflow uses controlled application code. It has no unrestricted model tools. An agent label represents a responsibility, not an independent model call. No hidden reasoning or payment instructions are displayed.</aside>`)
page('KNOWLEDGE AND PRIVACY','What the expert can see',`
<h2>Contextual analysis</h2>
<p>Each stage has a versioned SKILL, system prompt, tool list, input and output contracts, and example cases. A selected transaction uses the relevant revenue or expense instructions alongside identity, behavior, attribution and validation guidance. A schema restricts the response to known fields. The host supplies explanations from retrieved passages and targeted questions.</p>
<div class="numbers"><div><b>20</b>Curated knowledge passages</div><div><b>6 / 8</b>Keyword top-three hits</div><div><b>8 / 8</b>Hybrid top-three hits</div></div>
<p>The local index combines keyword overlap with cosine similarity over 18 latent semantic dimensions learned from bilingual text. SQLite holds public passages and vectors in memory. Industry filtering precedes ranking. Eight author-designed checks probe the index vocabulary. Performance on unfamiliar Thai banking language remains unknown.</p>
<h2>What the owner controls</h2>
${table(['Location','Data and retention'],[
 ['Browser tab','PDF, password, exact amount, account alias and edits. Start over clears session state.'],
 ['Local expert','Only broad timing, amount band, direction, recognized topic tags, industry, relationship, flags, predicted class and a matching prior category. No raw text or file.'],
 ['Optional memory','A separate passphrase encrypts verified examples in the browser. Retrieval matches workspace, profile, alias and direction. Lock clears loaded examples. Revoke erases the selected vault.'],
 ['Printed or exported files','Separate copies remain under owner control. The optional export omits aliases, amounts and dates.'],
 ['External AI','Disabled by default. External preset help requires explicit server configuration. The transaction expert is local only.']])}
<p class="note">Knowledge sources include <a href="https://www.bot.or.th/en/financial-innovation/digital-finance/digital-payment/promptpay.html">Bank of Thailand PromptPay</a>, <a href="https://www.ifrs.org/issued-standards/list-of-standards/ias-2-inventories/">IAS 2</a> and <a href="https://www.ifrs.org/issued-standards/list-of-standards/ias-7-statement-of-cash-flows/">IAS 7</a>. Other review guidance is illustrative. The prototype does not establish legal or accounting compliance.</p>`)
page('MODEL EVALUATION','A lower false-sale rate has a cost',`
<p>The original generator produced 108,131 standard and 112,909 stress rows across 40 fictional vendors per run. The stress classifier trained on 52,604 June–September rows. Testing covered 11,347 October–November rows from 12 different vendors.</p>
${table(['Dataset and method','Macro-F1','False-sale value','Monthly error','Held'],[base,hard].flatMap((d,i)=>['rules','logreg','logreg_abstain_0.7'].map((k,j)=>{const v=d[k];return [(i?'Stress':'Standard')+' · '+['rules','logistic','hold <0.70'][j],v.macro_f1,(100*v.false_sale_amount_share).toFixed(3)+'%',(100*v.monthly_abs_err_median).toFixed(2)+'%',(100*v.review_rate).toFixed(2)+'%']})))}
<aside class="warm"><b>Candidate promotion held.</b> Stress review reduces the false-sale amount share from 0.376% to 0.178%. Median absolute monthly error increases from 2.79% to 5.26%. Excluded receipts remain missing while awaiting review. The project target is 5% or less.</aside>
<h2>Stress classifier by class</h2>
${table(['Class','Precision','Recall','Rows'],Object.entries(hard.logreg.per_class).map(([k,v])=>[k.replaceAll('_',' '),v.precision,v.recall,money(v.support)]))}
<p>Stress multiclass Brier score was 0.02487 and top-label calibration error was 0.01148. The 80 precomputed parity examples reproduced Python probabilities within 10⁻¹⁰ in JavaScript. This verifies inference on those vectors only.</p>
<p class="note">Proposal Table 3 gives 0.961 stress macro-F1 and 1.1% monthly error, then 2.4% with review. The reproducible local run differs. False-sale share is incorrect predicted sale value divided by predicted sale value. Monthly error is the vendor-month median absolute relative error net of refund debits. Sender history spans the vendor window, so this is retrospective evaluation.</p>`)
page('LOCAL OLLAMA','Where the expert helped and missed',`
<p>The local run used <b>llama3.2:3b</b> with temperature zero. The Mac had 8 GB RAM and about 1.4 GB free disk at inspection. The <a href="https://ollama.com/library/qwen2.5:7b">Qwen 2.5 7B package</a> is approximately 4.7 GB. Its Modelfile is included, but no Qwen performance claims are made.</p>
<h2>Six diagnostic cases · developer-assigned expectations</h2>
${table(['Signal','Expected category','Without retrieval','With retrieval'],data.filter(d=>d.variant==='Expert').map(d=>[d.tag,d.target.replaceAll('_',' '),data.find(x=>x.tag===d.tag&&x.variant==='No retrieval').category.replaceAll('_',' '),d.category.replaceAll('_',' ')]))}
<div class="numbers"><div><b>3 / 6</b>Without retrieval<br>2.64 s average</div><div><b>4 / 6</b>With retrieval<br>6.51 s average</div><div><b>2 / 6</b>Expert results with a specific category</div></div>
<p>Both variants enforce direction constraints. The expert received controlled tags and illustrative prior-class signals. Two expected answers were abstentions. Correct abstention is useful, but four matches do not establish accurate expense classification. The cases are too small and artificial for a statistical comparison.</p>
<aside><b>Observed memory effect</b><br>The browser test used a fictional restaurant purchase at Makro. Initially the model asked for a receipt. After a verified correction, reload and unlock, it suggested business cost. It still left attribution unknown. The café profile did not receive the restaurant example. Revocation removed the encrypted record.</aside>
<p class="note">An early response paired business cost with a debt subcategory. Validation rejected it. The grocery path now leaves the subtype unspecified. Citation membership is checked, but a general café passage was sometimes cited for an unrelated topic. Do not rely on the model without checking the underlying record.</p>`)
page('SIEBEL CASE','One platform, different returns',`
<p>The business question is whether a lender can change its review process enough to recover the cost of integration. Volume increases the effect of the unit economics, even when the effect is negative.</p>
${table(['Illustrative inputs','Bank','Nano finance','Cooperative'],[
['Manual / assisted minutes','20 / 3','18 / 4','12 / 5'],['Annual approvals','5,000','2,400','900'],['Setup, THB','120,000','45,000','18,000'],['Fee per approval, THB','80','80','80'],['Saving per approval, THB','61.67','13.33','−46.67'],['First-year net, THB','188,333','−13,000','−60,000'],['With double volume, THB','496,667','19,000','−102,000']])}
<h2>First-year net savings · same vendor evidence</h2>
${table(['Profile','Absolute size of gain or loss','THB'],[['Commercial bank','<span class="bar" style="width:225px"></span>','+188,333'],['Nano finance','<span class="bar neg" style="width:16px"></span>','−13,000'],['Cooperative','<span class="bar neg" style="width:72px"></span>','−60,000']])}
<aside class="warm"><b>What changes the decision?</b><br>The bank can recover setup cost under the example assumptions. Nano finance needs more approvals or lower setup expense. The cooperative needs cheaper review or a different fee structure before expanding.</aside>
<p>In the simulator, adjust applications, approval share, wages, review minutes, inference expense, fee, overhead, acquisition, funding and losses. Compare a custom profile with the three defaults. The vendor’s sales evidence remains fixed.</p>
<p class="note">Net savings = unit savings × approvals − setup − annual overhead. Unit savings compare manual and assisted labor per approval after inference and fees. ROI divides first-year net savings by setup cost. Funding, acquisition and portfolio losses affect contribution separately. No observed customer savings are claimed.</p>`)
page('VALIDATION AND NEXT STEPS','What is ready for a classroom pilot',`
${table(['Area','Observed result'],[
 ['Regression','Seller and Demo passed in Chrome at 375 px and 1280 px. Original CSV and PDF workflows also passed.'],
 ['PDF and correction','Password retry, multiple account aliases, duplicate-file rejection, reconciliation and correction-driven recalculation passed on fixtures.'],
 ['Advisory isolation','The expert request followed opt-in. The synthetic test found no raw merchant alias, amount or year in the payload. The response did not change income totals.'],
 ['Storage','Verified save, retrieval after reload, wrong-password rejection, cross-profile filtering and deletion passed.'],
 ['Safety','Invalid directions, unknown sources, unexpected fields, instruction-like tags and mocked service failure were rejected or held.'],
 ['Calculations','Grade boundaries, incomplete evidence holds, daily, weekly and monthly totals across ten cases, and cost scenarios passed.'],
 ['Language','Thai mobile PDF intake and review passed. Some detailed diagnostics, taxonomy and help passages remain English.']])}
<h2>Before any real lending use</h2>
<ol><li>Collect permissioned, de-identified statements and merchant receipt reports from 30–50 vendors. Build an independent label key, including ambiguous personal transfers and mixed purchases.</li><li>Run the proposed three-month pilot and three-month shadow review. Measure actual correction time, reviewer disagreement, adoption, expense attribution and error by vendor group. Reconcile Table 3 before external claims.</li><li>Obtain independent privacy, security, accounting and lender review. Add identity controls, consent records, retention and dispute service levels before connecting LINE or regulated providers.</li></ol>
<aside><b>Open limitations</b><br>No live bank, public deployment, independent business-attribution dataset, unrestricted advisory chat or autonomous lending. An adequately powered repayment study with mature events and independent validation is a separate requirement for any credit-risk model.</aside>
<p class="note">Reproducibility · See v4/README.md, ml/review.mjs, ml/stress.json, v4/benchmark.json and v4/tests. Original scope and thresholds come from Team NeuralEdge’s proposal, pages 1–2.</p>`)
writeFileSync('reports/archive/ChuaJai-Pass-V4.html','<!doctype html><html lang="en"><meta charset="utf-8"><title>ChuaJai Pass V4 — Expert Agentic AI, Income Verification and Business Value Assessment</title><style>'+style+'</style><body>'+pages.join('')+'</body></html>')
