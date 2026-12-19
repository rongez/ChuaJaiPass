// Validation report: real-world results, failure analysis and fairness checks, written to docs/validation/.
// Usage: node ml/validation/run.mjs [--shop "Dessert shop=real/work/labels/dessert.csv" ...]
// With no --shop, it reads real/work/labels/app-labels.csv (the training page's label file) as one group.
//
// PRIVACY: the label files hold your real statement lines and stay in real/work/ (git-ignored).
// The report contains counts and rates only: no descriptions, dates, amounts of single lines, names or account numbers.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs'
import {classify,label,labels,CATEGORIES,modelInfo} from '../../src/domain/classifier.mjs'
import {report} from '../../src/service/report.mjs'
import {LOAN} from '../../src/config/policy.mjs'

const root=new URL('../../',import.meta.url)
const out=new URL('docs/validation/',root)
mkdirSync(out,{recursive:true})
const pct=(a,b)=>b?(100*a/b).toFixed(1)+'%':'–'
const baht=c=>'฿'+Math.round(c).toLocaleString('en-US')
const train=CATEGORIES.map(c=>c.train||'')

// ---------- CSV ----------
function parseCSV(text){
 const rows=[];let row=[],cell='',q=false
 for(let i=0;i<text.length;i++){
  const ch=text[i]
  if(q){if(ch==='"'&&text[i+1]==='"'){cell+='"';i++}else if(ch==='"')q=false;else cell+=ch;continue}
  if(ch==='"')q=true;else if(ch===','){row.push(cell);cell=''}else if(ch==='\n'){row.push(cell);rows.push(row);row=[];cell=''}else if(ch!=='\r')cell+=ch
 }
 if(cell||row.length){row.push(cell);rows.push(row)}
 const [head,...body]=rows
 return body.filter(r=>r.length>1).map(r=>Object.fromEntries(head.map((h,i)=>[h,r[i]??''])))
}

// ---------- 1. Real-world validation ----------
const shops=[]
for(let i=2;i<process.argv.length;i++)if(process.argv[i]==='--shop'){const [name,file]=process.argv[++i].split('=');shops.push({name,file})}
if(!shops.length)shops.push({name:'All labelled lines',file:'real/work/labels/app-labels.csv'})

function metrics(lines){
 // Keep the latest label when the same line was saved twice.
 const key=l=>[l.date,l.time,l.description,l.amount].join('|'),latest=new Map()
 for(const l of lines)latest.set(key(l),l)
 const L=[...latest.values()]
 const classes=[...new Set(L.flatMap(l=>[l.label,l.model_pred]).filter(Boolean))].sort()
 const conf={};for(const t of classes){conf[t]={};for(const p of classes)conf[t][p]=0}
 let modelRight=0,accepted=0,saleTrue=0,saleRight=0,falseSale=0,predSale=0
 const bands={small:[0,0],medium:[0,0],large:[0,0]}
 const band=a=>Math.abs(a)<500?'small':Math.abs(a)<5000?'medium':'large'
 for(const l of L){
  const a=Number(l.amount),t=l.label,p=l.model_pred||'(none)'
  conf[t]??={};conf[t][p]=(conf[t][p]||0)+1
  if(p===t)modelRight++
  if(l.source==='checked')accepted++
  if(t==='sale'){saleTrue+=a;if(p==='sale')saleRight+=a}
  if(p==='sale'){predSale+=a;if(t!=='sale')falseSale+=a}
  const b=bands[band(a)];b[0]++;if(p===t)b[1]++
 }
 const per={}
 for(const c of classes){
  const tp=L.filter(l=>l.label===c&&l.model_pred===c).length,pp=L.filter(l=>l.model_pred===c).length,ap=L.filter(l=>l.label===c).length
  per[c]={support:ap,precision:pp?tp/pp:null,recall:ap?tp/ap:null}
 }
 return {n:L.length,duplicates:lines.length-L.length,months:[...new Set(L.map(l=>l.date.slice(0,7)))].sort(),
  versions:[...new Set(L.map(l=>l.model_version).filter(Boolean))].sort(),modelRight,accepted,corrected:L.length-accepted,
  saleTrue,saleRight,falseSale,predSale,per,conf,classes,bands}
}

const real=[]
for(const s of shops){
 const path=new URL(s.file,root)
 if(!existsSync(path)){real.push({...s,missing:true});continue}
 real.push({...s,...metrics(parseCSV(readFileSync(path,'utf8')))})
}

// ---------- 2. Failure analysis ----------
const current=readFileSync(new URL('ml/own/models/CURRENT',root),'utf8').trim()
const rep=JSON.parse(readFileSync(new URL(`ml/own/models/${current}.report.json`,root),'utf8'))
function topConfusions(m,classes,k=6){
 const pairs=[]
 classes.forEach((t,i)=>classes.forEach((p,j)=>{if(i!==j&&m[i][j])pairs.push({truth:t,pred:p,count:m[i][j],of:m[i].reduce((a,b)=>a+b,0)})}))
 return pairs.sort((a,b)=>b.count-a.count).slice(0,k)
}
const synthClasses=Object.keys(rep.synthetic_holdout.stress.model.per_class)
const trainClasses=[...new Set(CATEGORIES.map(c=>c.train).filter(Boolean))]
const confClasses=rep.synthetic_holdout.stress.model.confusion.length===trainClasses.length?trainClasses:synthClasses

// Look-alike probes: invented lines that copy the shape of known hard cases (no real data).
const probes=[
 {type:'Friend repays a personal loan in small amounts',line:{cents:150000,masked:'TRANSFER FROM SOMSRI'},expect:'other',risk:'Inflates sales'},
 {type:'Family top-up of a round amount',line:{cents:2000000,masked:'TRANSFER FROM MOM'},expect:'capital_in',risk:'Inflates sales if missed'},
 {type:'Large one-off catering order paid by transfer',line:{cents:1800000,masked:'TRANSFER FROM CATERING ORDER'},expect:'sale',risk:'Understates sales'},
 {type:'Delivery platform payout',line:{cents:875000,masked:'GRAB TAXI THAILAND PAYOUT'},expect:'sale',risk:'Understates sales'},
 {type:'Card machine settlement',line:{cents:432000,masked:'EDC SETTLEMENT KRUNGSRI'},expect:'sale',risk:'Understates sales'},
 {type:'Supplier paid by plain transfer',line:{cents:-640000,masked:'TRANSFER TO SOMCHAI'},expect:'stock_purchase',risk:'None if default holds'},
 {type:'Personal shopping paid from the shop account',line:{cents:-259000,masked:'CENTRAL DEPARTMENT STORE'},expect:'personal',risk:'Overstates costs'},
 {type:'Loan repayment with a bank wording',line:{cents:-500000,masked:'KRUNGSRI LOAN PAYMENT'},expect:'debt_payment',risk:'Hides existing debt'},
 {type:'Own account transfer without SELF wording',line:{cents:-1000000,masked:'TRANSFER TO KRUNGSRI SAVINGS'},expect:'own_transfer',risk:'Overstates costs'},
 {type:'Electricity bill',line:{cents:-321000,masked:'BILL PAYMENT PEA'},expect:'utilities',risk:'Small'},
 {type:'Refund to a customer',line:{cents:-35000,masked:'REFUND QR PAYMENT'},expect:'refund_reversal',risk:'Small'},
 {type:'Alcohol wholesaler (bar)',line:{cents:-1250000,masked:'TRANSFER TO BOONRAWD TRADING'},expect:'stock_purchase',risk:'None if default holds'},
]
const day=d=>new Date(Date.UTC(2026,9,1)+d*864e5).toISOString().slice(0,10)
const probeRows=[]
for(let d=0;d<28;d++)for(let k=0;k<5;k++)probeRows.push({date:day(d),time:'08:0'+k,cents:(300+((d*37+k*91)%400))*100,masked:'QR PROMPTPAY IN',channel:'QRM',account:'A'})
const probeAt=probeRows.length
probes.forEach((p,i)=>probeRows.push({date:day(10+i),time:'14:00',channel:'UNKNOWN',account:'A',...p.line}))
classify(probeRows)
for(const [i,p] of probes.entries()){const r=probeRows[probeAt+i];p.got=train[label(r)]||labels[label(r)];p.ok=p.got===p.expect;p.review=!!r.unsure}

// ---------- 3. Fairness and over-indebtedness across business types and sizes ----------
// Synthetic profiles: no real sellers, no protected attributes (the app collects none).
const types=[
 {name:'Fresh-market stall',days:6.5,ticket:[60,400],margin:.30,saleTimes:['06','07','08']},
 {name:'Dessert shop',days:6,ticket:[50,250],margin:.45,saleTimes:['13','15','17']},
 {name:'Bar and restaurant',days:5,ticket:[300,2500],margin:.35,saleTimes:['19','21','23']},
 {name:'Noodle stall',days:6,ticket:[50,120],margin:.40,saleTimes:['11','12','18']},
]
const sizes=[{name:'Small',perDay:8},{name:'Medium',perDay:25},{name:'Large',perDay:70}]
function profile(t,s,seed){
 let x=seed;const rnd=()=>(x=(x*16807)%2147483647)/2147483647
 const rows=[]
 for(let d=0;d<120;d++){
  const date=new Date(Date.UTC(2026,7,3)+d*864e5).toISOString().slice(0,10)
  if(rnd()>t.days/7)continue
  let daySales=0
  const n=Math.max(1,Math.round(s.perDay*(0.7+0.6*rnd())))
  for(let k=0;k<n;k++){const c=Math.round((t.ticket[0]+rnd()*(t.ticket[1]-t.ticket[0]))*100);daySales+=c;rows.push({date,time:t.saleTimes[k%3]+':'+String(10+k%50).padStart(2,'0'),cents:c,masked:'QR PROMPTPAY IN',channel:'QRM',account:'A'})}
  rows.push({date,time:'05:30',cents:-Math.round(daySales*(1-t.margin)*(0.85+0.3*rnd())),masked:'TRANSFER OUT',channel:'UNKNOWN',account:'A'})
 }
 classify(rows);for(const r of rows)r.checked=true
 return report(rows,{verified:true})
}
const fair=[]
let seed=7
for(const t of types)for(const s of sizes){
 const x=profile(t,s,seed+=101),o=x.offer,tm=o.typicalMonth
 fair.push({type:t.name,size:s.name,outcome:x.decision.decision,score:x.composite.score,band:x.composite.band,
  available:o.available,amount:o.amount||0,apr:o.apr,sales:tm?.sales,kept:tm?.kept,
  amountToSales:o.available?o.amount/tm.sales:null,rec:o.recommended,
  burden:o.available?o.checks.totalDebtShareOfKept:null,stress:o.available?o.checks.passesStress:null,reason:o.reason})
}

// ---------- Write ----------
const L=[]
L.push('# Validation report','',`Generated ${new Date().toISOString().slice(0,10)} by \`node ml/validation/run.mjs\`. Classifier in use: ${modelInfo.version||current}.`,'',
 'This report contains **counts and rates only** (no baht totals of the owner\'s business). The labelled real lines stay on the owner\'s Mac in `real/work/` (git-ignored); no descriptions, names, account numbers or single-line amounts are reproduced here.','')

L.push('## 1. Real-world validation','')
for(const r of real){
 if(r.missing){L.push(`**${r.name}:** label file not found on this machine (\`${r.file}\`).`,'');continue}
 L.push(`### ${r.name}`,'',
  `Source: the owner's own business bank statements (Krungsri), lines reviewed in the training workspace. Months: ${r.months.join(', ')}. Lines: **${r.n}**${r.duplicates?` (${r.duplicates} repeated saves removed)`:''}.`,'',
  '| Measure | Result | What it means |','|---|---|---|',
  `| App suggestion accepted by the owner | **${pct(r.accepted,r.n)}** (${r.accepted}/${r.n}) | Share of reviewed lines where the category the app proposed (rules + model) was right |`,
  `| Model prediction correct, before the line was labelled | **${pct(r.modelRight,r.n)}** (${r.modelRight}/${r.n}) | Out-of-sample: the model (${r.versions.join(', ')}) had not seen these lines when it predicted |`,
  `| Sales value correctly found | **${pct(r.saleRight,r.saleTrue)}** | Share of true sales (in baht) the model labelled as sales |`,
  `| False-sale value | **${pct(r.falseSale,r.predSale)}** | Baht the model called sales that were not (the error a lender cares about most) |`,
  `| Corrected by the owner | ${r.corrected} | Lines where the app's category was changed |`,'')
 L.push('Per class (model prediction against the owner\'s label):','','| Class | Lines | Precision | Recall |','|---|---|---|---|')
 for(const [c,v] of Object.entries(r.per))if(v.support||v.precision!=null)L.push(`| ${c} | ${v.support} | ${v.precision==null?'–':pct(v.precision,1)} | ${v.recall==null?'–':pct(v.recall,1)} |`)
 L.push('','By line size (model correct):','','| Size | Lines | Correct |','|---|---|---|')
 for(const [b,[n,ok]] of Object.entries(r.bands))L.push(`| ${b} (${b==='small'?'< ฿500':b==='medium'?'฿500–4,999':'≥ ฿5,000'}) | ${n} | ${pct(ok,n)} |`)
 L.push('')
}
L.push('**Limits.** The lines are the ones the owner reviewed, so they lean towards lines the app flagged; the review rate over whole statements is not in this file. All lines come from a short period, so a later-month test is still needed for a clean out-of-time figure. Two businesses (a bar and restaurant, and a dessert shop) were tested; give each shop its own label file and run with `--shop` to report them separately.','')

L.push('## 2. Failure analysis','','### Where the current model confuses classes','')
const blocks=[['Synthetic stress (noisy wording)',rep.synthetic_holdout.stress.model.confusion],['Public Thai statements',rep.public_holdout.model.confusion]]
for(const [name,m] of blocks){
 L.push(`**${name}** · top confusions`,'','| True class | Predicted | Lines | Share of that class |','|---|---|---|---|')
 const top=topConfusions(m,confClasses)
 if(!top.length)L.push('| – | – | 0 | none |')
 for(const p of top)L.push(`| ${p.truth} | ${p.pred} | ${p.count} | ${pct(p.count,p.of)} |`)
 L.push('')
}
const realTop=real.filter(r=>!r.missing).flatMap(r=>Object.entries(r.conf).flatMap(([t,ps])=>Object.entries(ps).filter(([p,n])=>p!==t&&n).map(([p,n])=>({truth:t,pred:p,count:n})))).sort((a,b)=>b.count-a.count)
L.push('**Real statements** · every confusion','','| True class | Model predicted | Lines |','|---|---|---|')
for(const p of realTop)L.push(`| ${p.truth} | ${p.pred} | ${p.count} |`)
L.push('','### Error types, tested with invented look-alike lines','',
 'Each line below is made up to copy the shape of a known hard case and is run through the full app pipeline (rules, model and defaults) inside a normal month of QR sales.','',
 '| Error type | Expected | App result | Flagged for review | Risk if wrong |','|---|---|---|---|---|')
for(const p of probes)L.push(`| ${p.type} | ${p.expect} | ${p.ok?'✓ ':'✗ '}${p.got} | ${p.review?'yes':'no'} | ${p.risk} |`)
const fails=probes.filter(p=>!p.ok)
L.push('',`**${probes.length-fails.length} of ${probes.length}** look-alikes handled correctly. Failures: ${fails.map(p=>p.type.toLowerCase()).join('; ')||'none'}.`,'',
 '**Root causes and mitigations**','',
 '- *Default rule:* any ordinary credit counts as a sale, so private transfers in (friends, family) can inflate sales. Mitigation: the review queue shows them to the seller; a lender should check transfers from repeat named senders.',
 '- *Unseen wording:* new platform or bank wordings (delivery payouts, card settlements) fall back to the default. Mitigation: add the wording to `categories.json` or label a few lines and retrain.',
 '- *Own accounts without SELF wording:* look like costs. Mitigation: own-account detection by matching transfers across the seller\'s accounts (mirrored lines) and the seller\'s confirmation.',
 '- *Small samples:* rare classes in real data have few lines, so their precision and recall are unstable.','')

L.push('## 3. Fairness and over-indebtedness checks','',
 'ChuaJai Pass collects no gender, age, ethnicity or location, so fairness is checked across **business type** and **business size**, the groups the model could treat differently because their statements look different. The profiles below are synthetic (four months, same rules), so they test whether the rules behave consistently, not real-world outcomes.','',
 '| Business type | Size | Outcome | Score | Rate | Estimate | Estimate ÷ monthly sales | All debt payments ÷ money kept | Payable if sales −20% |','|---|---|---|---|---|---|---|---|---|')
for(const f of fair)L.push(`| ${f.type} | ${f.size} | ${f.outcome} | ${f.score??'–'} | ${f.apr?Math.round(f.apr*100)+'%':'–'} | ${f.available?baht(f.amount/100):'none ('+f.reason+')'} | ${f.amountToSales==null?'–':f.amountToSales.toFixed(2)+'×'} | ${f.burden==null?'–':pct(f.burden,1)} | ${f.stress==null?'–':f.stress?'yes':'no'} |`)
const avail=fair.filter(f=>f.available)
const bySize=Object.fromEntries(sizes.map(s=>[s.name,avail.filter(f=>f.size===s.name)]))
const rng=a=>a.length?`${Math.min(...a).toFixed(2)}–${Math.max(...a).toFixed(2)}×`:'–'
L.push('',
 `- Estimate ÷ monthly sales ranges by size: ${sizes.map(s=>`${s.name} ${rng(bySize[s.name].map(f=>f.amountToSales))}`).join(', ')}. Differences come from margin (money kept), steadiness and the ฿100,000 cap, not from business type itself.`,
 `- **Finding:** rates follow the evidence score, and the score rewards a high share of sales kept. Low-margin businesses such as fresh-market stalls (about 30% kept in these profiles) land in band 2 (19%) while dessert and noodle shops land in band 1 (16%), even with equally steady sales. That is a structural disadvantage for the target group; a lender should judge retention against a margin benchmark for the business type before pricing on it.`,
 `- Every estimate keeps all debt payments within ${LOAN.maxTotalDebtShare*100}% of money kept and stays payable in a month with sales ${LOAN.salesShock*100}% lower: ${avail.every(f=>f.burden<=LOAN.maxTotalDebtShare+0.01&&f.stress)?'**yes for all profiles above**':'**not for all profiles: see the table**'}.`,
 '- Real-data fairness needs outcomes from many sellers of each type; with two of the owner\'s own shops this cannot be measured yet. The classifier\'s accuracy by line size on real data is in section 1.','',
 '## 4. Over-indebtedness rules in force','',
 `| Rule | Setting |`,'|---|---|',
 `| No estimate if existing loan repayments exceed | ${LOAN.maxExistingDebtShare*100}% of sales |`,
 `| All loan repayments (existing + new) at most | ${LOAN.maxTotalDebtShare*100}% of money kept before debt |`,
 `| New repayment at most | ${LOAN.paymentShareOfKept*100}% of money kept and ${LOAN.paymentShareOfSales*100}% of sales |`,
 `| Stress test | still payable if sales fall ${LOAN.salesShock*100}% with costs unchanged |`,
 `| Recommended plan | payment ≤ ${LOAN.comfortShare*100}% of money kept in a slow period (25th percentile) |`,
 `| Amount caps | ${LOAN.maxMonthsOfSales}× monthly sales and ฿${LOAN.maxAmountBaht.toLocaleString('en-US')}; halved with under 3 months of history |`,'')
writeFileSync(new URL('README.md',out),L.join('\n'))
writeFileSync(new URL('validation.json',out),JSON.stringify({generated:new Date().toISOString(),model:modelInfo.version||current,
 // Rates only: no baht totals of the owner's business.
 real:real.map(({conf,saleTrue,saleRight,falseSale,predSale,file,...r})=>({...r,saleValueFound:saleTrue?saleRight/saleTrue:null,falseSaleValue:predSale?falseSale/predSale:null})),probes:probes.map(({line,...p})=>p),fairness:fair},null,1))
console.log('Wrote docs/validation/README.md and validation.json')
console.log(real.map(r=>r.missing?r.name+': missing':`${r.name}: ${r.n} lines, accepted ${pct(r.accepted,r.n)}, model ${pct(r.modelRight,r.n)}`).join('\n'))
console.log('Probes:',probes.filter(p=>p.ok).length+'/'+probes.length)
