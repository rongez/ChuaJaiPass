// Label statement lines in Terminal, one at a time. Saves after every answer, so you can stop and resume.
// Usage: node ml/own/label.mjs real/work/labels/<file>.csv
// Works with files from the app's "Download labels" button and from real/convert.mjs (statement_to_label.csv).
import {readFileSync,writeFileSync} from 'node:fs'
import {createInterface} from 'node:readline/promises'
import {predict,CATEGORIES} from '../../src/domain/classifier.mjs'
const file=process.argv[2]
if(!file){console.error('Usage: node ml/own/label.mjs <labels.csv>');process.exit(1)}
function parse(text){
 const rows=[];let row=[],cell='',q=false
 for(let i=0;i<text.length;i++){const c=text[i]
  if(q){if(c==='"'&&text[i+1]==='"'){cell+='"';i++}else if(c==='"')q=false;else cell+=c}
  else if(c==='"')q=true;else if(c===','){row.push(cell);cell=''}else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell=''}else if(c!=='\r')cell+=c}
 if(cell||row.length){row.push(cell);rows.push(row)}
 return rows
}
const q=v=>/[",\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v
const [head,...rows]=parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
let col=head.indexOf('label');if(col<0)col=head.indexOf('true_label')
if(col<0){head.push('label');col=head.length-1}
const src=head.indexOf('source')
const at=k=>head.indexOf(k)
const save=()=>writeFileSync(file,[head,...rows].map(r=>r.map(v=>q(v??'')).join(',')).join('\n')+'\n')
const keys={s:'sale',c:'capital_in',o:'own_transfer',r:'refund_reversal',b:'stock_purchase',x:'other'}
// Any category's class name also works, e.g. rent, wages, utilities, salary (src/config/categories.json).
for(const c of CATEGORIES)if(c.train)keys[c.train]=c.train
const todo=rows.filter(r=>r.length>1&&!r[col])
console.log(todo.length+' of '+rows.length+' lines need a label.\n s = sale · c = capital in (owner/family money, loan) · o = own-account transfer · r = refund/reversal · b = buying stock · x = other · or type a category: '+[...new Set(CATEGORIES.map(c=>c.train).filter(Boolean))].slice(7).join(', ')+' · k = skip · q = save and quit\n See ChuaJaiPass_Demo/LABEL_GUIDE.md. Money in is usually s, money out usually b. Unusually large money in is c.')
const rl=createInterface({input:process.stdin,output:process.stdout})
let done=0
for(const r of todo){
 const amount=Number(r[at('amount')]),desc=r[at('description')],time=at('time')>=0?r[at('time')]:''
 const m=predict(desc,{cents:Math.round(amount*100),time,senders:Number(at('sender_count')>=0?r[at('sender_count')]:0)})
 const a=(await rl.question(`\n${r[at('date')]} ${time||''}  ${amount>0?'+':''}${amount.toFixed(2)}  ${desc}\n  model: ${m.coverage<.5?'unfamiliar wording':m.pred+' '+m.conf.toFixed(2)}  > `)).trim().toLowerCase()
 if(a==='q')break
 if(!keys[a]){console.log('  skipped');continue}
 r[col]=keys[a];if(src>=0)r[src]='terminal';save();done++
}
rl.close();save()
console.log(`\nSaved ${done} new labels to ${file}. Retrain with: sh ml/own/retrain.sh`)
