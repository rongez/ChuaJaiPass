import {readPDF} from './pdf.mjs'
import {analyse,scenario} from './analysis.mjs'
import {labels} from './model.mjs'
const $=id=>document.getElementById(id)
const money=c=>(c/100).toLocaleString('en-US',{style:'currency',currency:'THB',currencyDisplay:'narrowSymbol'})
let rows=[],skipped=0,summary,bank=false
$('reset').onclick=()=>location.reload()
$('print').onclick=()=>window.print()
$('consent').checked=false
$('consent').onchange=()=>{$('demo').disabled=$('run').disabled=!$('consent').checked}
$('demo').onclick=()=>load(true)
$('upload').onsubmit=e=>{e.preventDefault();load(false)}
async function load(sample){
 if(!$('consent').checked)return
 $('run').disabled=$('demo').disabled=$('consent').disabled=true
 $('error').textContent='Reading locally…'
 const password=$('password').value
 $('password').value=''
 try{
  const file=sample?await (await fetch('/lab/market.pdf')).blob():$('file').files[0]
  const parsed=await readPDF(file,sample?'':password)
  bank=parsed.bank;rows=parsed.rows;skipped=parsed.skipped
  $('entry').hidden=true;$('report').hidden=false
  $('file').value=''
  $('checked').checked=false
  rows.forEach((r,i)=>{
   delete r.senderRef
   const row=document.createElement('article')
   row.innerHTML='<div></div><strong></strong><select aria-label="Entry '+(i+1)+'"></select><div></div>'
   row.children[0].textContent='#'+(i+1)+' · '+r.date+' · '+r.masked
   row.children[1].textContent=money(r.cents)
   const select=row.children[2]
   for(const [j,name] of [...labels,'Exclude duplicate'].entries()){
    const option=new Option(name,j,false,r.label===j)
    option.disabled=j===0?r.cents<0:[3,4,5].includes(j)&&r.cents>0
    select.add(option)
   }
   function explain(){
    row.lastChild.textContent=(r.duplicate?'Possible repeat · ':'')+(r.label!==r.initial?'Edited · ':'')+r.reason+(r.bank?'':' · '+labels[r.winner]+' match '+r.match+'%')
   }
   select.onchange=()=>{r.bulk=false;r.label=+select.value;explain();$('checked').checked=false;render()}
   explain();$('rows').append(row)
  })
  if(bank){
   const groups=[...new Set(rows.map(r=>r.masked))]
   for(const name of groups){
    const group=rows.filter(r=>r.masked===name)
    $('filter').add(new Option(name,name))
    const line=document.createElement('div')
    line.textContent=name+' · '+group.length+' entries · '+money(group.reduce((s,r)=>s+r.cents,0))
    $('breakdown').append(line)
   }
   $('filter').onchange=()=>{
    $('ledger').open=true
    rows.forEach((r,i)=>$('rows').children[i].hidden=!!$('filter').value&&r.masked!==$('filter').value)
   }
   function batch(undo){
    if(!undo&&!confirm('Have you verified every remaining incoming QR payment against merchant records? This changes all unclassified QR credits across the statement.'))return
    rows.forEach((r,i)=>{
     if(undo?r.bulk:r.candidate&&r.label===6){
      r.bulk=!undo;r.label=undo?6:0
      const item=$('rows').children[i]
      item.children[2].value=r.label
      item.lastChild.textContent=undo?r.reason:'Reviewer confirmed · QR merchant sale'
     }
    })
    $('checked').checked=false;render()
   }
   $('confirmQR').onclick=()=>batch(false)
   $('undoQR').onclick=()=>batch(true)
  }
  $('report').dataset.source=sample?'Synthetic PDF':'Uploaded PDF'
  render()
  $('guides').click()
 }catch(e){$('error').textContent=e.message}
 finally{$('run').disabled=$('demo').disabled=$('consent').disabled=false}
}
function render(){
 summary=analyse(rows.filter(r=>r.label!==7))
 const {months,index,criteria}=summary
 const incomplete=bank&&rows.some(r=>r.label===6)
 $('bank').hidden=!bank
 const pending=rows.filter(r=>r.candidate&&r.label===6).length
 $('confirmQR').disabled=!pending
 $('undoQR').hidden=!rows.some(r=>r.bulk)
 $('quality').textContent=bank?
  'Krungsri · Running balances and both statement totals reconciled. '+rows.length+' rows extracted · '+pending+' incoming QR payments awaiting confirmation · '+rows.filter(r=>r.label===6).length+' entries without a confirmed purpose.':
  rows.length+' rows extracted · '+rows.filter(r=>r.label===6).length+' Other · '+rows.filter(r=>r.duplicate&&r.label!==7).length+' possible repeats · '+skipped+' unmatched numeric lines. Check against the original.'
 $('overview').innerHTML='<small>'+ $('report').dataset.source+'　 /　 '+months.length+' OBSERVED MONTHS</small><h2>'+money(months.reduce((s,m)=>s+m.sales,0))+'</h2>Gross QR sales · subject to review'
 if(bank&&pending)$('overview').innerHTML='<small>KRUNGSRI　 /　 '+months.length+' OBSERVED MONTH(S)</small><h2>'+money(rows.filter(r=>r.candidate&&r.label===6).reduce((s,r)=>s+r.cents,0))+'</h2>Incoming QR payments awaiting review · excluded from sales'
 $('months').replaceChildren()
 for(const m of months){
  const card=document.createElement('div')
  card.innerHTML='<strong>'+m.key+'</strong>'
  for(const [key,name] of Object.entries({sales:'QR sales',refund:'Refund debits',cost:'Business costs',profit:'Operating surplus',personal:'Personal',debt:'Debt paid',free:'Free cash'}))
   if(!incomplete||!['profit','free'].includes(key))card.innerHTML+='<div>'+name+' <b>'+money(m[key])+'</b></div>'
  $('months').append(card)
 }
 $('index').textContent=months.length&&(!bank||summary.complete&&!incomplete)?'Cash-flow index · '+index.toFixed(1)+' / 100':months.length?'Index withheld · check coverage and unresolved entries':'No entries remain'
 $('criteria').innerHTML=months.length&&(!bank||summary.complete&&!incomplete)?criteria.map(([name,w,v,why])=>'<div><strong>'+name+' · '+(w*v).toFixed(1)+' / '+w+'</strong><progress max="1" value="'+v+'"></progress>'+why+'</div>').join(''):''
 terms()
}
function terms(){
 const el=$('terms')
 if(bank&&rows.some(r=>r.label===6)){el.textContent='Review required. Resolve unclassified payments and provide at least three consecutive months.';return}
 if(!summary.complete||skipped){el.textContent='Review required. Scenarios need at least three consecutive months and no unmatched numeric lines.';return}
 if(!$('checked').checked){el.textContent='Confirm the statement review to calculate examples.';return}
 const fields=['amount','rate','share'].map($)
 if(fields.some(x=>!x.value||!x.validity.valid)){el.textContent='Check the amount, annual rate and budget share.';return}
 const [amount,rate,share]=fields.map(x=>Number(x.value))
 const floor=summary.floor
 el.innerHTML='<p>Lowest monthly free cash '+money(floor)+' · Payment budget '+money(Math.max(0,floor)*share/100)+'</p>'
 for(const n of [3,6,12]){
  const s=scenario(floor,share,rate,n,amount*100)
  el.innerHTML+='<div><strong>'+n+' monthly payments of '+money(s.payment)+'</strong><br>Total interest '+money(s.interest)+' · Total repayment '+money(s.interest+amount*100)+'<br>Principal at budget '+money(s.ceiling)+' · '+(s.payment>s.budget?'Above budget':'Within example budget')+'</div>'
 }
}
for(const id of ['checked','amount','rate','share'])$(id).oninput=terms
fetch('/mode').then(r=>r.json()).then(x=>$('mode').textContent=x.mode)
$('guides').onclick=async()=>{
 $('guides').disabled=true;$('notes').replaceChildren()
 for(let id=0;id<5;id++){
  const note=document.createElement('p')
  $('notes').append(note);note.textContent='Loading guide '+(id+1)+' of 5…'
  try{
   const r=await fetch('/agent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})})
   const x=await r.json()
   note.textContent=x.title+' · '+x.mode+' — '+x.answer
  }catch{note.textContent='Guide unavailable. Review the calculations above.'}
 }
 $('guides').disabled=false
}
