// Drift and correction check for your own classifier: is it still seeing the kind of lines it was tested on?
//
// Usage:  node src/governance/monitor.mjs [labels.csv ...]        (default: every CSV in real/work/labels/)
//         node src/governance/monitor.mjs --json [labels.csv ...]  (machine-readable)
//         node src/governance/monitor.mjs --test-baseline ...      (always compare with the synthetic test set)
//
// Compares the lines in your exported label files with the lines the model was tested on
// (ml/own/seed_formats.csv plus the unseen synthetic vendors V28-39, Oct-Nov, from work/stress.csv when present).
// Each check is GREEN, AMBER or RED. Nothing is changed; it only reports. Exit code 2 when any check is RED.
//
// Adapted from the Population Stability Index (PSI) check and GREEN/AMBER/RED trigger pattern in
// 05_governance/monitoring_triggers.py of AI-Credit-Intelligence-System by Hiral Sarkar (MIT License,
// https://github.com/hiralsarkar/AI-Credit-Intelligence-System). Rewritten in JavaScript for this app's
// classifier; see THIRD_PARTY_NOTICES.md for the licence text. The correction-rate and wording checks are ChuaJai's own.
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import model from '../../ml/model.mjs'
import {predict,context} from '../domain/classifier.mjs'

// Same PSI bands as the source: below 0.10 stable, 0.10-0.25 monitor, 0.25 and above act.
export const THRESHOLDS={
 psi:{amber:0.10,red:0.25},
 // Share of reviewed lines you had to correct. ChuaJai's choice for a small pilot, not from the source repo.
 corrected:{amber:0.10,red:0.20},
 // Share of reviewed lines where the model agrees with your final label.
 agreement:{amber:0.85,red:0.75},
 // Share of lines whose wording the model mostly knows (coverage >= 0.5, the app's own rule).
 familiar:{amber:0.80,red:0.60},
 minRows:20
}
const root=new URL('../../',import.meta.url)

export function status(value,{amber,red},higherIsWorse=true){
 if(value==null||Number.isNaN(value))return 'NO DATA'
 if(higherIsWorse)return value>=red?'RED':value>=amber?'AMBER':'GREEN'
 return value<=red?'RED':value<=amber?'AMBER':'GREEN'
}

// PSI over shares of categories. Empty buckets get 1e-4, as in the source, so the log stays finite.
export function psi(expected,actual){
 const keys=new Set([...Object.keys(expected),...Object.keys(actual)])
 const n=o=>Object.values(o).reduce((a,b)=>a+b,0)||1
 const ne=n(expected),na=n(actual)
 let s=0
 for(const k of keys){
  const e=Math.max((expected[k]||0)/ne,1e-4),a=Math.max((actual[k]||0)/na,1e-4)
  s+=(a-e)*Math.log(a/e)
 }
 return s
}
const count=xs=>xs.reduce((m,x)=>(m[x]=(m[x]||0)+1,m),{})
const decile=v=>'b'+Math.min(9,Math.floor(v*10))

// Minimal CSV reader for the app's own exports (quoted fields allowed).
export function parseCSV(text){
 const rows=[];let row=[],cell='',q=false
 text=text.replace(/^\uFEFF/,'')
 for(let i=0;i<text.length;i++){
  const c=text[i]
  if(q){if(c==='"'&&text[i+1]==='"'){cell+='"';i++}else if(c==='"')q=false;else cell+=c}
  else if(c==='"')q=true
  else if(c===','){row.push(cell);cell=''}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}
  else cell+=c
 }
 if(cell||row.length){row.push(cell);rows.push(row)}
 const head=rows.shift()||[]
 return rows.filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(head.map((h,i)=>[h.trim(),r[i]??''])))
}

const ALIASES={sale:'sale',qr_sale:'sale',own_transfer:'own_transfer',own:'own_transfer',refund_reversal:'refund_reversal',refund:'refund_reversal',reversal:'refund_reversal',other:'other'}
function profile(lines){
 const scored=lines.map(l=>{
  const m=predict(l.text,{cents:l.cents,time:l.time,senders:l.senders})
  const ctx=context({cents:l.cents,time:l.time,senders:l.senders})
  return {...l,m,amt:ctx[1],hr:ctx[3],rep:ctx[4]}
 })
 return {
  n:scored.length,scored,
  confidence:count(scored.map(s=>decile(s.m.conf))),
  predicted:count(scored.map(s=>s.m.pred)),
  coverage:count(scored.map(s=>decile(s.m.coverage))),
  amount:count(scored.map(s=>s.amt)),
  time:count(scored.map(s=>s.hr)),
  repeat:count(scored.map(s=>s.rep))
 }
}

// What the model was tested on: the hand-written formats and the unseen synthetic vendors.
export function reference(dir=root){
 const lines=[]
 for(const r of parseCSV(readFileSync(new URL('ml/own/seed_formats.csv',dir),'utf8')))
  lines.push({text:r.description,cents:Math.round(Number(r.amount)*100),time:(r.time||'').slice(0,5),senders:Number(r.sender_count||0)})
 const stress=new URL('work/stress.csv',dir)
 let synthetic=0
 if(existsSync(stress)){
  const data=parseCSV(readFileSync(stress,'utf8'))
  const pairs=count(data.filter(r=>r.counterparty).map(r=>r.vendor_id+'|'+r.counterparty))
  for(const r of data){
   const v=Number(r.vendor_id.slice(1)),month=Number(r.timestamp.slice(5,7))
   if(v<28||month<10)continue
   const text=r.counterparty?r.description.split(r.counterparty).join(' '):r.description
   lines.push({text,cents:Math.round(Number(r.amount)*100)*(r.direction==='CR'?1:-1),time:r.timestamp.slice(11,16),senders:r.counterparty?pairs[r.vendor_id+'|'+r.counterparty]:0})
   synthetic++
  }
 }
 return {lines,synthetic,seed:lines.length-synthetic}
}

export function readLabels(paths){
 const lines=[]
 for(const p of paths)for(const r of parseCSV(readFileSync(p,'utf8'))){
  const amount=Number(String(r.amount||'').replace(/,/g,''))
  if(!r.description||!Number.isFinite(amount)||amount===0)continue
  lines.push({text:r.description,cents:Math.round(amount*100),time:(r.time||'').slice(0,5),senders:Number(r.sender_count||0),
   label:ALIASES[(r.label||r.true_label||'').trim().toLowerCase()]||null,source:(r.source||'').trim(),file:p,month:(r.date||'').slice(0,7)})
 }
 return lines
}

// When your labelled lines cover two or more months, the latest month is compared with the earlier ones
// (real against real, which is what PSI is for). Before that, the only reference is the synthetic test set,
// so the input checks will read high: that says the model has not seen real lines yet, not that something broke.
export function split(lines,mode='auto'){
 const months=[...new Set(lines.map(l=>l.month).filter(Boolean))].sort()
 if(mode!=='test'&&months.length>=2){
  const latest=months.at(-1),earlier=lines.filter(l=>l.month&&l.month<latest)
  if(earlier.length>=THRESHOLDS.minRows)return {kind:'real',label:'your earlier months '+months[0]+(months.length>2?' to '+months.at(-2):''),current:lines.filter(l=>l.month===latest),latest,ref:{lines:earlier,synthetic:0,seed:0,real:earlier.length}}
 }
 return {kind:'test',label:'the synthetic and seed lines the model was tested on',current:lines,ref:null}
}

export function monitor(lines,ref,kind='test',label='the lines the model was tested on'){
 const base=profile(ref.lines),now=profile(lines),checks=[]
 const add=(name,value,th,higherIsWorse,note)=>checks.push({name,value:value==null?null:+value.toFixed(4),status:now.n<THRESHOLDS.minRows?'NO DATA':status(value,th,higherIsWorse),note})
 for(const [key,name] of [['confidence','Confidence spread (PSI)'],['predicted','Predicted label mix (PSI)'],['coverage','Known wording (PSI)'],['amount','Amount bands (PSI)'],['time','Time bands (PSI)'],['repeat','Sender repeat bands (PSI)']])
  add(name,psi(base[key],now[key]),THRESHOLDS.psi,true,'vs '+label)
 const familiar=now.n?now.scored.filter(s=>s.m.coverage>=.5).length/now.n:null
 add('Lines with familiar wording',familiar,THRESHOLDS.familiar,false,'coverage >= 0.5; below this the rules decide')
 const reviewed=now.scored.filter(s=>s.label)
 const corrected=reviewed.length?reviewed.filter(s=>s.source==='corrected').length/reviewed.length:null
 const agree=reviewed.length?reviewed.filter(s=>s.m.pred===s.label).length/reviewed.length:null
 checks.push({name:'Lines you corrected',value:corrected==null?null:+corrected.toFixed(4),status:reviewed.length<THRESHOLDS.minRows?'NO DATA':status(corrected,THRESHOLDS.corrected,true),note:reviewed.length+' reviewed lines'})
 checks.push({name:'Model agrees with your label',value:agree==null?null:+agree.toFixed(4),status:reviewed.length<THRESHOLDS.minRows?'NO DATA':status(agree,THRESHOLDS.agreement,false),note:'model '+model.version+' re-run on each line'})
 const rank={'NO DATA':0,GREEN:1,AMBER:2,RED:3}
 const overall=checks.reduce((w,c)=>rank[c.status]>rank[w]?c.status:w,'NO DATA')
 const advice={RED:'Real lines differ a lot from what the model was tested on, or you correct it often. Label more lines and retrain (sh ml/own/retrain.sh), and keep human review on.',
  AMBER:'Some drift. Keep reviewing; retrain when you have more labelled months.',GREEN:'No drift flags on these lines.',
  'NO DATA':'Need at least '+THRESHOLDS.minRows+' lines (and reviewed lines for the label checks).'}[overall]
 const caveat=kind==='test'?'Input checks compare real lines with synthetic test lines, so high values are expected until you have two labelled months.':''
 return {model:model.version,baseline:kind,caveat,reference:{rows:ref.lines.length,synthetic:ref.synthetic,seed:ref.seed,real:ref.real||0},lines:now.n,reviewed:reviewed.length,overall,advice,checks}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),json=args.includes('--json')
 let files=args.filter(a=>!a.startsWith('--'))
 if(!files.length){
  const dir=new URL('real/work/labels/',root)
  files=existsSync(dir)?readdirSync(dir).filter(f=>f.endsWith('.csv')).map(f=>fileURLToPath(new URL(f,dir))):[]
 }
 if(!files.length){console.log('No label files. Export from the seller view into real/work/labels/ or pass a CSV path.');process.exit(0)}
 const sp=split(readLabels(files),args.includes('--test-baseline')?'test':'auto')
 const r=monitor(sp.current,sp.ref||reference(),sp.kind,sp.label)
 if(sp.latest)r.month=sp.latest
 if(json)console.log(JSON.stringify(r,null,1))
 else{
  console.log(`Model ${r.model} · ${r.lines} lines${r.month?' in '+r.month:''} from ${files.length} file(s), ${r.reviewed} reviewed · baseline ${r.reference.rows} lines (${r.baseline==='real'?r.reference.real+' real':r.reference.synthetic+' synthetic, '+r.reference.seed+' seed'})`)
  for(const c of r.checks)console.log(`${c.status.padEnd(7)} ${c.name.padEnd(30)} ${c.value==null?'–':c.value}  ${c.note}`)
  console.log(`Overall ${r.overall}. ${r.advice}`)
  if(r.caveat)console.log(r.caveat)
 }
 process.exit(r.overall==='RED'?2:0)
}
