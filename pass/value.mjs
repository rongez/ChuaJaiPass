import {economics} from './engine.mjs'
const $=id=>document.getElementById(id)
const baht=n=>n.toLocaleString('en-US',{style:'currency',currency:'THB',currencyDisplay:'narrowSymbol',maximumFractionDigits:2})
const names=['Commercial bank','Nano finance','Cooperative']
const fields=[
 ['minutes','Manual minutes',0,240],['remaining','Assisted minutes',0,240],['wage','Hourly cost ฿',1,5000],
 ['approval','Approval share %',1,100],['fee','Fee per approval ฿',0,10000],['volume','Annual approvals',1,1000000],
 ['setup','Integration ฿',0,100000000],['funding','Funding % p.a.',0,100],['loss','Portfolio loss %',0,100],
 ['principal','Example loan ฿',1,1000000],['interest','Interest income ฿',0,1000000],['months','Term in months',1,120],
 ['share','Kept cash cap %',1,50],['history','Months required',3,24]]
const defaults=[
 [20,3,300,60,80,5000,120000,2,1,10000,420,4,50,3],
 [18,4,240,60,80,2400,45000,8,2,10000,420,4,40,6],
 [12,5,200,70,80,900,18000,5,1,10000,420,4,30,3]
]
let current,checked
export function setup(){
 $('lenders').replaceChildren()
 names.forEach((name,i)=>{
  const card=document.createElement('div')
  card.className='card'
  card.innerHTML='<small>LENDER '+String.fromCharCode(65+i)+'</small><h3>'+name+'</h3><div id="out'+i+'"></div><details><summary>Edit assumptions</summary></details>'
  fields.forEach(([key,title,min,max],j)=>{
   const label=document.createElement('label')
   label.className='line'
   label.innerHTML=title+'<input type="number" id="'+key+i+'" min="'+min+'" max="'+max+'" step="'+(['volume','history','months'].includes(key)?1:.01)+'" value="'+defaults[i][j]+'">'
   label.oninput=draw
   card.lastChild.append(label)
  })
  $('lenders').append(card)
 })
 draw()
}
$('defaults').onclick=setup
for(const [id,key] of [['friction','setup'],['volume','volume']])$(id).onclick=()=>{
 names.forEach((_,i)=>{const el=$(key+i);el.value=Math.min(+el.max,2*el.valueAsNumber)})
 draw()
}
export function compare(summary,ready){current=summary;checked=ready;draw()}
function draw(){
 if(!current)return
 const s=current
 $('fixed').textContent='Same evidence for all three · '+s.months.length+' months · Grade '+s.grade+' · '+baht(s.kept/100)+' kept across the period. Assumptions are fictional.'
 const results=[]
 names.forEach((name,i)=>{
  const params={},out=$('out'+i)
  for(const [key] of fields){
   const el=$(key+i)
   if(!el.value||!el.validity.valid){out.textContent='Check the highlighted input ranges.';return}
   params[key]=el.valueAsNumber
  }
  const v=economics(params)
  results.push({name,...v})
  const ready=checked&&s.history&&s.months.length>=params.history&&/^[ABC]$/.test(s.grade)
  const budget=Math.max(0,s.kept/100/s.months.length)*params.share/100
  const payment=(params.principal+params.interest)/params.months
  const row=(k,v)=>'<div class="line">'+k+'<b>'+v+'</b></div>'
  out.innerHTML='<strong class="'+(v.net<0?'negative':'positive')+'">'+baht(v.net)+'</strong><p>First-year net savings</p>'+
   row('Manual cost',baht(v.manual))+row('Assisted cost',baht(v.after))+row('Saved per approval',baht(v.saving))+
   row('Break-even approvals',v.breakEven??'No unit saving')+row('Loan contribution',baht(v.contribution))+
   row('Monthly example',baht(payment))+row('Monthly cap',ready?baht(budget):'Held')+
   '<p>'+(ready?(payment<=budget?'Within':'Above')+' illustrative cap · '+params.share+'% of average kept cash.':s.grade==='D'?'Manual review for grade D.':'Check evidence and confirm at least '+params.history+' consecutive months.')+'</p>'
 })
 const gain=results.filter(x=>x.net>0)
 $('takeaway').textContent=results.length<3?'Correct invalid inputs before comparing lenders.':
  gain.length+' of 3 lenders recover setup cost and generate positive savings in year one. '+results.map(r=>r.name+': '+(r.saving<=0?'assisted review costs at least as much as manual review':r.net<=0?'unit savings do not exceed integration cost at this volume':'volume covers integration cost')).join('. ')+'.'
}
