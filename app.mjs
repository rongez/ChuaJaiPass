import {labels,monthly,score} from './core.mjs'
import {parse} from './parser.mjs'
import {kb,topic,bot} from './kb.mjs'
const $=id=>document.getElementById(id)
const money=n=>'฿'+(n/100).toLocaleString('en-US',{minimumFractionDigits:2})
let data=[],sample=false,revision=0
$('reset').onclick=()=>location.reload()
$('agree').checked=false
$('agree').onchange=()=>{$('load').disabled=$('upload').disabled=!$('agree').checked}
$('load').onclick=()=>openData()
$('upload').onclick=()=>$('file').click()
$('file').onchange=e=>{if(e.target.files.length)openData(e.target.files[0]);e.target.value=''}
async function openData(file){
 try{
  if(file && (file.size>1048576||!file.name.match(/\.csv$/i)))throw Error('Choose a CSV up to 1 MiB.')
  const raw=file?await file.text():await (await fetch('/sample.csv')).text()
  if(!$('agree').checked||data.length)return
  data=parse(raw);sample=!file
  $('start').hidden=true;$('review').hidden=false
  $('source').textContent=sample?'SYNTHETIC SAMPLE':'LOCAL CSV · MASKED'
  data.forEach((r,i)=>{
   $('pick').add(new Option('#'+(i+1)+' · '+r.date+' · '+money(r.cents),i))
   const row=document.createElement('article')
   row.innerHTML='<div><strong></strong><br>'+r.date+' · #'+(i+1)+'</div><strong>'+money(r.cents)+'</strong><select aria-label="Label '+(i+1)+'"></select><div></div><button>Why?</button>'
   row.querySelector('strong').textContent=r.desc
   const select=row.querySelector('select')
   labels.forEach((label,j)=>select.add(new Option(label,j,false,j===r.label)))
   select.options[0].disabled=r.cents<0
   const update=()=>row.children[3].textContent=r.label===r.original?r.confidence+' · '+r.reason:'Manual correction · originally '+labels[r.original]
   update()
   select.onchange=()=>{r.label=+select.value;update();clear();render()}
   row.querySelector('button').onclick=()=>{$('pick').value=i;$('q').value='Why was this classified this way?';ask();$('guide').scrollIntoView()}
   $('rows').append(row)
  })
  render()
 }catch(e){$('error').textContent=e.message}
}
function render(){
 const months=monthly(data),max=Math.max(1,...months.map(([,m])=>m.sales))
 $('summary').innerHTML='<small>VERIFIED QR SALES · DEMO RULES ONLY</small><h2>'+money(months.reduce((s,[,m])=>s+m.sales,0))+'</h2>Gross credits · no bank verification'+months.map(([date,m])=>'<div class=month>'+date+'<progress max="'+max+'" value="'+m.sales+'"></progress><strong>'+money(m.sales)+'</strong><span>'+m.count+' sales · '+m.days.size+' days</span></div>').join('')
}
function clear(){revision++;$('answer').textContent=$('cite').textContent='';$('cite').removeAttribute('href')}
$('pick').onchange=clear
$('q').oninput=clear
document.querySelector('form').onsubmit=e=>{e.preventDefault();ask()}
async function ask(){
 clear()
 const version=revision,r=data[$('pick').value],q=$('q').value,lang=/[ก-๙]/.test(q)?2:1,id=topic(q,r.label)
 if(id<0){$('answer').textContent=lang===1?'The guide cannot answer that. Try sales, privacy, weights or guidelines.':'ไม่มีข้อมูลรองรับคำถามนี้';return}
 const prefix=id<4?(lang===1?(id===0?'Counted':'Excluded')+' · '+labels[id]+' — ':(id===0?'นับยอดขาย · ':'ไม่นับยอดขาย · '))+(r.label!==r.original?(lang===1?'Manual correction. ':'แก้ไขด้วยตนเอง '):''):''
 let response={answer:kb[id][lang],mode:'Local guide'}
 $('answer').textContent=prefix+response.answer
 $('cite').textContent=response.mode+' · '+kb[id][0]+(sample?' · Checking guide…':'')
 if(id===6)$('cite').href=bot
 if(sample)try{
  response=await (await fetch('/help',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,lang})})).json()
  if(version===revision){$('answer').textContent=prefix+response.answer;$('cite').textContent=response.mode+' · '+kb[id][0]}
 }catch{if(version===revision)$('cite').textContent='Local guide · '+kb[id][0]}
}
const values=[80,60,50,70]
function recalc(){$('result').textContent='Illustrative index · '+score(values).toFixed(2)+' / 100'}
;['QR flow 35%','Stall tenure 25%','Inventory 20%','Obligations 20%'].forEach((name,i)=>{
 const label=document.createElement('label')
 label.innerHTML=name+' <input type=range value="'+values[i]+'"> <output>'+values[i]+'</output>'
 label.oninput=e=>{values[i]=+e.target.value;label.lastChild.value=values[i];recalc()}
 $('ratings').append(label)
})
recalc()
fetch('/mode').then(r=>r.json()).then(({mode})=>{
 $('mode').textContent='Sample help · '+mode+'　 /　 CSV · Local guide only'
}).catch(()=>{})
