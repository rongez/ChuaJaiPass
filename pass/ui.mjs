import {initialize,update,inspect} from '../v4/client.mjs'
import {localize} from '../v4/lang.mjs'
import {classify,label,labels,modelInfo,useModel} from '../src/domain/classifier.mjs'
import {evidence,handoff,trainingCSV,labelLine} from '../src/domain/evidence.mjs'
import {drawCashflow} from './charts.mjs'
import {assess,explain,MODULE_NAMES} from '../src/engine/index.mjs'
import {decisionRecord} from '../src/governance/audit.mjs'
import {readPDF} from '../lab/pdf.mjs'
import {ingest} from '../src/ingest/index.mjs'
const isDemo=document.documentElement.dataset.mode==='Demo'
const simulator=isDemo?await import('./value.mjs'):null
const $=id=>document.getElementById(id)
const cash=n=>(n/100).toLocaleString('en-US',{style:'currency',currency:'THB',currencyDisplay:'narrowSymbol'})
const pct=n=>(100*n).toFixed(2)+'%'
const personal=new Set(),senders=new Map(),files=new Set()
let rows=[],skipped=0,page=0,bankFiles=0
const switcher=$('switchMode')
if(switcher)switcher.onclick=e=>{
 if((rows.length||$('file').files.length||$('password').value)&&!confirm('Switch modes and clear this review? Unsaved corrections will be lost.'))e.preventDefault()
}
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
$('reset').onclick=()=>location.reload()
$('print').onclick=()=>window.print()
window.addEventListener('beforeprint',()=>{
 if(!$('includeRows').checked)return
 const list=$('appendix')
 list.replaceChildren()
 for(const r of rows){
  const line=document.createElement('div')
  line.textContent=[r.date,r.time||'',r.channel||'–',r.account,r.sender||'–',cash(r.cents),labels[label(r)],r.override==null?'':'Edited','Model '+r.modelVersion+' '+r.pred+' '+r.conf.toFixed(3),$('thai').checked?r.thai:r.reason].filter(Boolean).join(' · ')
  list.append(line)
 }
})
window.addEventListener('afterprint',()=>$('appendix').replaceChildren())
$('consent').checked=false
function controls(){
 $('add').disabled=!$('consent').checked
 $('process').disabled=!$('consent').checked||!rows.length
}
$('consent').onchange=controls
$('process').onclick=start
$('upload').onsubmit=async e=>{
 e.preventDefault()
 const file=$('file').files[0],password=$('password').value,account=$('account').value
 $('password').value=''
 for(const id of ['consent','add','process'])if($(id))$(id).disabled=true
 $('error').textContent=''
 try{
  if(file.size>8388608)throw Error('PDF exceeds 8 MiB.')
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))).join('-')
  if(files.has(hash))throw Error('This PDF has already been added.')
  $('files').textContent='Reading PDF…'
  const parsed=await readPDF(file,password)
  // Every source goes through the same contract (src/ingest); rows that fail it count as unmatched lines.
  const {rows:accepted,rejected}=ingest('pdf',parsed.rows,{account,existing:rows,senders})
  files.add(hash);rows.push(...accepted);skipped+=(parsed.skipped||0)+rejected.length
  if(parsed.bank)bankFiles++
  $('files').textContent=files.size+' PDFs · '+rows.length+' entries · '+bankFiles+' Krungsri files reconciled. Add another file or start review.'
  $('file').value=''
 }catch(error){$('files').textContent=files.size+' PDFs · '+rows.length+' entries';$('error').textContent=error.message}
 finally{$('consent').disabled=false;controls()}
}
function start(){
 if(!$('consent').checked)return
 senders.clear()
 rows.sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')))
 for(const r of rows)r.personal=personal.has(r.sender)
 classify(rows,personal)
 $('start').hidden=$('intro').hidden=true;$('report').hidden=false
 $('verified').checked=false
 simulator?.setup();render();if(isDemo)metrics();guides()
}
// Decision engine (src/engine): evidence score, routing and reason codes, plus a hashed record ID.
// The score is an unvalidated baseline, not a probability of default; the UI says so every time.
let recordTicket=0
function engineView(s){
 const verified=$('verified').checked
 const lines={total:rows.length,review:rows.filter(r=>label(r)===8).length,unfamiliar:rows.filter(r=>r.coverage!=null&&r.coverage<.5).length,corrected:rows.filter(r=>r.override!=null&&r.override!==r.suggested).length}
 let out
 try{out=assess(s,{lines,skipped,verified}).decision}catch{return}
 const lang=$('thai').checked?'th':'en'
 const box=document.createElement('div')
 box.className='decision engine'
 const head=document.createElement('b')
 head.textContent='Evidence engine · '+out.display+(out.score==null||out.decision==='NOT_READY'?'':' · score '+out.score+'/100, band '+out.band)
 const list=document.createElement('ul')
 for(const r of explain(out.reasons,lang)){const li=document.createElement('li');li.textContent=r.code+' · '+r.text;list.append(li)}
 for(const w of out.whatWouldChange){const li=document.createElement('li');li.textContent=w;list.append(li)}
 const drivers=document.createElement('p')
 if(out.decision!=='NOT_READY'&&out.contributions.length){
  drivers.textContent=(lang==='th'?'สิ่งที่มีผลต่อคะแนน · ':'What lowered the score · ')+out.contributions.map(c=>MODULE_NAMES[c.module][lang]+' '+Math.round(100*c.share)+'%').join(' · ')
 }
 const note=document.createElement('p')
 note.className='hint'
 note.textContent='Unvalidated baseline built from statement evidence. It is not a probability of default and not a lending decision. Engine '+out.engine+'.'
 const id=document.createElement('p')
 id.className='hint'
 id.textContent='Record ID · calculating…'
 box.append(head,list,drivers,note,id)
 $('handoff').append(box)
 const ticket=++recordTicket
 decisionRecord(rows,s,handoff(s,skipped,verified),{skipped,verified,source:'upload',outcome:out})
  .then(r=>{if(ticket===recordTicket)id.textContent='Record ID · '+r.id+' · model '+r.model})
  .catch(()=>{id.textContent='Record ID · unavailable in this browser'})
}
function render(){
 const s=evidence(rows,skipped)
 const accounts=new Set(rows.map(r=>r.account)).size
 const metric=(name,v)=>'<div>'+name+'<strong>'+v+'</strong></div>'
 $('evidence').innerHTML='<small>LOCAL PDF　 /　 '+accounts+' ACCOUNTS　 /　 '+rows.length+' ENTRIES</small><div class="grid">'+metric('Confirmed sales',cash(s.confirmed))+metric('Likely sales',cash(s.likely))+metric('Indicative grade',s.grade)+'</div>'
 const review=handoff(s,skipped,$('verified').checked)
 const range=s.months.length?s.months[0].key+' – '+s.months.at(-1).key:'No included months'
 const gradeReason=s.grade==='A'?'At least 40% kept with three months of history.':s.grade==='B'?'You kept at least 25% and less than 40% of sales.':s.grade==='C'?'You kept at least 10% and less than 25% of sales.':s.grade==='D'?'You kept less than 10% of sales.':'Your grade will appear when the required evidence is available.'
 $('handoff').innerHTML='<small>YOUR INCOME PASS　 /　 '+range+'</small><h2>'+review.status+'</h2><p>'+gradeReason+'</p><div class="grid">'+
 metric('Total sales',cash(s.sales))+metric('Money kept',cash(s.kept))+metric('Share kept',s.ratio===null?'—':pct(s.ratio))+'</div>'+
 '<div class="decision"><b>Illustrative lender path · '+review.route+'</b><br>Monthly repayment guideline · '+(review.budget===null?'Withheld':cash(review.budget)+' maximum, based on half of average monthly money kept')+'</div>'+
 (review.reasons.length?'<ul>'+review.reasons.map(msg=>'<li>'+msg+'</li>').join('')+'</ul>':'<p>Save this summary and share it only with your chosen lender.</p>')+
 '<p class="hint">Cash sales are missing. Only a lender can decide approval, amount, interest and repayment terms. No application has been submitted.</p>'
 engineView(s)
 if($('thai').checked){
  const thai=document.createElement('p')
  thai.lang='th'
  thai.textContent=(/^[ABCD]$/.test(s.grade)?'เกรด '+s.grade+' · เงินคงเหลือ '+pct(s.ratio)+' ของยอดขาย':'กรุณาตรวจสอบรายการและประวัติยอดขายเพิ่มเติม')+' · ผู้ให้กู้เป็นผู้พิจารณาอนุมัติสินเชื่อเท่านั้น'
  $('handoff').append(thai)
 }
 $('months').innerHTML=s.months.map(m=>'<div class="card"><h3>'+m.key+'</h3>'+Object.entries({confirmed:'Confirmed',likely:'Likely',sales:'Total sales',out:'Paid out',cost:'Business costs',refund:'Refunds',personal:'Personal',debt:'Debt payments',surplus:'Operating surplus',kept:'Money kept'}).map(([k,title])=>'<div class="line">'+title+'<b>'+cash(m[k])+'</b></div>').join('')+'</div>').join('')
 $('grade').textContent=cash(s.sales)+' sales − '+cash(s.out)+' paid out = '+cash(s.kept)+' kept · '+(s.ratio==null?'No verified sales':pct(s.ratio))+' · Grade '+s.grade+'. '+(s.pending||skipped?'Provisional totals. Uncertain credits excluded. All unresolved debits reduce kept cash.':(isDemo?'Confirm coverage before using the scenario caps.':'Check the source before printing the evidence pack.'))
 $('quality').textContent=s.pending+' need review · '+skipped+' unmatched numeric lines · '+rows.filter(r=>r.override!=null).length+' corrections · '+bankFiles+' bank files reconciled. '+'Sender references may be masked or shared. Check identity before excluding a group. Missing sender or time blocks automatic likely sales.'
 $('personal').textContent='Personal sender exclusions · '+([...personal].join(', ')||'None')
 $('verified').disabled=!!(skipped||s.pending||!s.sales)
 simulator?.compare(s,$('verified').checked&&!$('verified').disabled)
 const trace=[
  ['Intake',files.size+' local files · '+skipped+' unmatched lines'],
  ['Identity',personal.size+' personal sender aliases · '+rows.filter(r=>r.mirror).length+' mirrored entries'],
  ['Sales',cash(s.confirmed)+' confirmed · '+cash(s.likely)+' likely'],
  ['Expenses',cash(s.months.reduce((sum,m)=>sum+m.cost,0))+' identified business costs'],
  ['Cash flow',cash(s.kept)+' kept over '+s.months.length+' months'],
  ['Grade',s.grade+' · '+s.pending+' open reviews'],
  ['Explanation & disputes',rows.filter(r=>r.override!=null).length+' session corrections · '+($('verified').checked?'review confirmed':'awaiting review')]
 ]
 $('trace').innerHTML=trace.map(([k,v],i)=>'<p><b>0'+(i+1)+'　'+k+'</b>　'+v+'</p>').join('')
 update(rows,changed);drawCashflow($('charts'),rows);queue();ledger()
}
function ledger(){
 const filter=$('filter').value
 const view=rows.filter(r=>filter==='all'||(filter==='pending'&&label(r)===8)||(filter==='pp'&&r.channel==='PP')||(filter==='edited'&&r.override!=null))
 page=Math.max(0,Math.min(page,Math.ceil(view.length/10)-1))
 $('page').textContent=view.length?'Page '+(page+1)+' / '+Math.ceil(view.length/10):'No entries'
 $('previous').disabled=!page;$('next').disabled=(page+1)*10>=view.length
 $('rows').replaceChildren()
 for(const r of view.slice(page*10,page*10+10)){
  const row=document.createElement('article')
  const identity=document.createElement('div')
  identity.textContent=r.date+' '+(r.time||'')+' · '+r.account+' · '+r.masked
  if(r.sender){
   const toggle=document.createElement('button')
   toggle.textContent=r.sender+' × '+r.frequency+(personal.has(r.sender)?' · Remove exclusion':' · Mark personal')
   toggle.onclick=()=>{
    if(rows.some(item=>item.sender===r.sender&&item.override!=null)&&!confirm('Changing this sender rule clears manual edits for that sender. Continue?'))return
    if(personal.has(r.sender))personal.delete(r.sender)
    else personal.add(r.sender)
    for(const item of rows)if(item.sender===r.sender){delete item.override;delete item.allocations;delete item.category}
    for(const r of rows)r.personal=personal.has(r.sender)
 classify(rows,personal);changed()
   }
   identity.append(document.createElement('br'),toggle)
  }
  const middle=document.createElement('div')
  const select=document.createElement('select')
  select.setAttribute('aria-label','Label '+(rows.indexOf(r)+1))
  labels.forEach((name,j)=>{
   const option=new Option(name,j,false,label(r)===j)
   option.disabled=j<2?r.cents<0:[4,5,6].includes(j)&&r.cents>0
   select.add(option)
  })
  select.onchange=()=>choose(r,+select.value)
  middle.innerHTML='<strong>'+cash(r.cents)+'</strong><br>'
  middle.append(select)
  const why=document.createElement('div')
  why.textContent='Model '+r.modelVersion+' · '+(r.pred==='unfamiliar wording'?'unfamiliar wording, rules decide':r.pred.replaceAll('_',' ')+' · '+r.conf.toFixed(3))+' — '+(r.override!=null?($('thai').checked?'ผู้ใช้แก้ไขรายการ · ':'Edited · '):'')+($('thai').checked?r.thai:r.reason)
  const expert=document.createElement('button')
  expert.textContent='Inspect & classify'
  expert.onclick=()=>inspect(r)
  why.append(document.createElement('br'),expert)
  row.append(identity,middle,why);$('rows').append(row)
 }
}
function changed(){$('verified').checked=false;render()}

// One-click review: lines the model was not sure about. Each click sets the label, saves it on this Mac
// (real/work/labels/app-labels.csv) and counts toward the next retrain.
const CHOICES={in:[[1,'Sale'],[10,'Capital in'],[2,'Own transfer'],[3,'Refund'],[7,'Other']],
 out:[[4,'Buy stock'],[2,'Own transfer'],[5,'Personal'],[6,'Debt payment'],[3,'Refund'],[7,'Other']]}
let savedLabels=0,saveNote=''
const el=(tag,text,attrs={})=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e}
async function record(list,source){
 const lines=list.map(r=>labelLine(r,source)).filter(Boolean)
 if(!lines.length)return
 try{
  const res=await fetch('/labels',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lines})})
  if(!res.ok)throw Error(res.status===404?'demo':(await res.json().catch(()=>({}))).error||'HTTP '+res.status)
  savedLabels+=lines.length;saveNote=''
 }catch(e){saveNote=e.message==='demo'?'Labels are not saved in the demo view.':'Could not save labels on this Mac ('+e.message+'). Use Download labels instead.'}
 queue()
}
function choose(r,id){
 delete r.allocations;delete r.category;delete r.subcategory
 r.override=id===r.suggested?undefined:id
 r.checked=true
 changed()
 record([r],r.override==null?'checked':'corrected')
}
function queue(){
 const box=$('queue')
 if(!rows.length){box.hidden=true;return}
 const open=rows.filter(r=>r.unsure&&r.override==null&&!r.checked&&label(r)!==9)
 box.hidden=false;box.replaceChildren()
 box.append(el('h3',open.length?open.length+' lines need your choice':'Nothing left to check'),
  el('p',open.length?'The model was not sure about these. Click the right category: it is saved on this Mac and used the next time you train. The highlighted button is the current guess.':'Every line the model was unsure about has a label from you.'))
 for(const r of open.slice(0,8)){
  const item=el('article'),left=el('div'),choices=el('div',null,{class:'choices',role:'group','aria-label':'Category for '+r.masked})
  left.append(el('strong',cash(r.cents)),el('br'),el('span',r.date+' '+(r.time||'')+' · '+r.masked),el('br'),el('span',($('thai').checked?r.thai:r.reason),{class:'hint'}))
  for(const [id,name] of CHOICES[r.cents>0?'in':'out']){
   const b=el('button',name,{type:'button'})
   if(id===r.suggested||(id===1&&r.suggested===0))b.className='suggested'
   b.onclick=()=>choose(r,id===1&&r.suggested===0?0:id)
   choices.append(b)
  }
  item.append(left,choices);box.append(item)
 }
 const train=el('div',null,{id:'trainBox'})
 if(open.length){
  const keep=el('button','Keep the current guess for all '+open.length,{type:'button'})
  keep.onclick=()=>{for(const r of open)r.checked=true;changed();record(open,'checked')}
  train.append(keep)
 }
 const go=el('button','Train model now',{type:'button',id:'trainNow'})
 go.disabled=training||!savedLabels
 go.onclick=trainNow
 train.append(go,el('span',(savedLabels?savedLabels+' labels saved this session. ':'')+'Model in use: '+modelInfo.version+'. '+saveNote+trainNote,{role:'status'}))
 box.append(train)
}
let training=false,trainNote=''
async function trainNow(){
 training=true;trainNote=' Training… this takes about a minute.';queue()
 try{
  const res=await fetch('/retrain',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({note:'app: '+savedLabels+' labels'})})
  const x=await res.json()
  if(!res.ok)throw Error(x.error||'HTTP '+res.status)
  const next=(await import('/ml/model.mjs?v='+encodeURIComponent(x.version)+'-'+Date.now())).default
  useModel(next)
  classify(rows,personal) // your labels stay; only the suggestions change
  const f=v=>v==null?'–':v.toFixed(3)
  trainNote=' Switched to '+x.version+' (trained with '+x.realRows+' of your lines). '+
   (x.real.test_rows?'On your held-out lines from '+x.real.test_from+': macro-F1 '+f(x.real.macro_f1)+' on '+x.real.test_rows+' lines.':'Real accuracy: '+x.real.status)+
   ' Synthetic check: macro-F1 '+f(x.synthetic?.macro_f1)+'.'
  savedLabels=0
 }catch(e){trainNote=' Training failed: '+e.message+'. The previous model is still in use.'}
 training=false;changed()
}
$('verified').onchange=render
$('filter').onchange=()=>{page=0;ledger()}
$('thai').onchange=render
$('previous').onclick=()=>{page--;ledger()}
$('next').onclick=()=>{page++;ledger()}
async function metrics(){
 const values=await Promise.all(['base','stress'].map(k=>fetch('/ml/'+k+'.json').then(r=>r.json())))
 $('metrics').innerHTML='<p>Synthetic, unseen vendors V28–39 in October–November. Legacy synthetic benchmark of the earlier model. The browser now runs your own classifier '+modelInfo.version+' (see ml/own/models for its report). These figures are before app-specific rules and manual corrections.</p><table><tr><th>Dataset</th><th>Method</th><th>Macro-F1</th><th>False sale value</th><th>Median monthly error</th></tr>'+values.map((d,i)=>['rules','logreg','logreg_abstain_0.7'].map((key,j)=>'<tr><td>'+(i?'Stress':'Standard')+'</td><td>'+['Rules','Logistic','Below 0.70 held'][j]+'</td><td>'+d[key].macro_f1+'</td><td>'+pct(d[key].false_sale_amount_share)+'</td><td>'+pct(d[key].monthly_abs_err_median)+'</td></tr>').join('')).join('')+'</table><p>Stress review misses the 5% monthly target. Held entries await review. Results differ from proposal Table 3. This test does not validate borrower risk or live bank performance.</p>'
}
async function guides(){
 $('guides').disabled=true;$('notes').replaceChildren()
 for(let id=5;id<12;id++){
  const p=document.createElement('p');$('notes').append(p);p.textContent='Preparing reminder…'
  try{
   const res=await fetch('/agent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})})
   const x=await res.json()
   p.textContent=x.title+' · '+x.mode+' — '+x.answer
  }catch{p.textContent='Guide temporarily unavailable.'}
 }
 $('guides').disabled=false
}
$('guides').onclick=guides
$('exportLabels').onclick=()=>{
 const {csv,labelled}=trainingCSV(rows,$('verified').checked&&!$('verified').disabled)
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}))
 link.download='chuajai-labels-'+new Date().toISOString().slice(0,10)+'.csv'
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
 $('exportStatus').textContent=labelled+' of '+rows.length+' lines carry a label. Move the file to real/work/labels/ and run ml/own/retrain.sh.'
}
fetch('/mode').then(r=>r.json()).then(x=>$('mode').textContent=x.mode+' · Seven general reminders use preset topics. Individual expert checks require separate consent.')

initialize();localize();$('consent').disabled=false
