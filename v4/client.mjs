import {profiles,taxonomy,context,directions,toLabel,hints} from './domain.mjs'
import {unlock} from './memory.mjs'
import {behavior} from './behavior.mjs'
import {label,labels} from '../src/domain/classifier.mjs'
const $=id=>document.getElementById(id)
const demo=document.documentElement.dataset.mode==='Demo'
const workspace=await fetch('/workspace').then(r=>r.json())
const cases=demo?await import('./scenarios.mjs'):null
const money=n=>(n/100).toLocaleString('en-US',{style:'currency',currency:'THB',currencyDisplay:'narrowSymbol'})
const plain=s=>s.replaceAll('_',' ')
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n}
const options=(id,list)=>$(id).replaceChildren(...list.map(([key,title])=>new Option(title,key)))
const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b}
const profileData=new Map()
let rows=[],selected,refresh,vault,editId,buckets,assessment,revision=0,session=[],modelCalls=0
const current=()=>$('profile').value
const language=()=>document.documentElement.lang==='th'
const msg=(en,th)=>language()?th:en
const alias=()=>$('alias').value.trim().toUpperCase()
const history=()=>[...session.filter(e=>e.business===current()),...vault?.list(current())||[]]
function fields(){
 return {name:$('bizName').value,industry:$('industry').value,branches:$('branches').value,products:$('products').value,hours:$('hours').value,relationships:$('relationships').value,accounts:$('accounts').value,channels:$('channels').value,typical:$('typical').value,recurring:$('recurring').value}
}
function profile(){
 const saved=profileData.get(current())||{}
 const [name,industry,branches]=profiles[current()]||[current(),'unknown',1]
 for(const [id,value] of Object.entries({...fields(),...Object.fromEntries(Object.keys(fields()).map(k=>[k,''])),name,industry,branches,...saved}))$(id==='name'?'bizName':id).value=value
 revision++;editId=null;showMemory()
 if(selected)inspect(selected,false)
}
function saveProfile(){
 profileData.set(current(),fields())
 $('profileStatus').textContent=msg('Saved for this session only.','บันทึกเฉพาะในเซสชันนี้')
 profile()
}
function showMemory(){
 $('history').replaceChildren()
 for(const item of history()){
  const p=el('p',item.alias+' · '+plain(item.category)+' · '+item.date.slice(0,10)+(item.consent?' · saved':' · session'))
  p.append(button(msg('Edit','แก้ไข'),()=>{
   editId=item.id
   $('alias').value=item.alias
   $('book').value=item.category
   if(!$('book').value){$('memoryStatus').textContent='Choose a matching direction first.';editId=null;return}
   subtypes();$('sub').value=item.subcategory||'none'
   $('remember').checked=item.consent
   $('expert').scrollIntoView()
  }),button(msg('Delete','ลบ'),async()=>{
   if(item.consent)await vault.remove(item.id)
   session=session.filter(x=>x.id!==item.id);editId=null;showMemory();previous()
  }))
  $('history').append(p)
 }
 $('vaultStatus').textContent=vault?msg('Private workspace unlocked','เปิดพื้นที่ส่วนตัวแล้ว'):msg('Session only','เฉพาะเซสชันนี้')
 $('remember').disabled=!vault
 if(!vault)$('remember').checked=false
}
function prior(){
 return history().filter(e=>e.alias===alias()&&e.direction===(selected?.cents>0?'IN':'OUT')).sort((a,b)=>b.date.localeCompare(a.date))
}
function previous(){
 revision++
 const verified=prior()
 $('prior').textContent=verified.length?msg('Verified history','ประวัติที่ยืนยันแล้ว')+' · '+verified.map(e=>plain(e.category)).join(', '):msg('No matching verified example.','ไม่พบประวัติที่ตรงกัน')
 $('advice').replaceChildren()
}
function subtypes(){
 const list=taxonomy[$('book').value]||[]
 options('sub',[['none','—'],...list.map(k=>[k,plain(k)])])
}
export function inspect(r,scroll=true){
 selected=r;editId=null
 $('expert').hidden=false
 $('selected').textContent='#'+(rows.indexOf(r)+1)+' · '+r.date+' · '+r.masked+' · '+money(r.cents)
 $('alias').value=r.alias||''
 $('relationship').value='unknown'
 $('receipt').checked=$('confirmBook').checked=$('remember').checked=$('localConsent').checked=false
 $('askExpert').disabled=true
 options('book',directions[r.cents>0?'IN':'OUT'].map(k=>[k,plain(k)]))
 $('book').value=r.category||'uncategorized';subtypes();$('sub').value=r.subcategory||'none'
 $('split').value=100
 $('comparison').textContent='Rules · '+labels[r.suggested]+' | Logistic · '+r.pred+' '+r.conf.toFixed(3)+' | Current · '+labels[label(r)]+' | '+(r.recurring?'Recurring amount':'No recurring amount')+(r.large?' · Over 5× median':'')
 $('memoryStatus').textContent=''
 previous()
 if(scroll)$('expert').scrollIntoView({block:'start'})
}
async function investigate(){
 const r=selected,version=++revision
 const matched=prior()
 const memory=new Set(matched.map(e=>e.category)).size===1?matched[0]:null
 const relation=$('relationship').value
 const data=context(r,{industry:$('industry').value,relationship:relation},memory,$('localConsent').checked)
 data.tags=[...new Set([...(r.tags||hints(r.masked)),...hints(alias())])]
 if(r.recurring)data.frequency='repeated'
 if(!data.consent)return
 const result=$('advice')
 result.textContent=msg('Checking local evidence…','กำลังตรวจสอบข้อมูล…')
 $('askExpert').disabled=true
 try{
  const res=await fetch('/expert',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  if(!res.ok)throw Error()
  const x=await res.json()
  if(version!==revision||!$('localConsent').checked)return
  result.replaceChildren()
  assessment=x;modelCalls++
  const y=x.advice
  if(y){
   const source=x.docs.find(d=>d.id===y.source)
   const questions={receipt:['Can you verify the receipt?','ตรวจสอบใบเสร็จได้หรือไม่'],purpose:['What was this payment for?','รายการนี้จ่ายเพื่ออะไร'],ownership:['Who owns the other account?','บัญชีปลายทางเป็นของใคร'],branch:['Which branch used it?','สาขาไหนใช้รายการนี้'],settlement:['Does the payout include fees?','ยอดรับนี้หักค่าธรรมเนียมแล้วหรือยัง']}
   result.append(el('h3',msg('Suggestion','ข้อเสนอ')+' · '+plain(y.category)+' / '+(y.subcategory==='none'?'—':plain(y.subcategory))),
    el('p',msg('Business','ธุรกิจ')+' · '+(y.attribution==='selected'?current():y.attribution)+' · '+msg('Confidence','ความมั่นใจ')+' '+y.confidence+' · '+msg('Alternative','ทางเลือก')+' '+plain(y.alternative)),
    el('p',source?.text||msg('The suggestion refers to your verified example.','ใช้ตัวอย่างที่คุณยืนยันแล้ว')),
    el('b',questions[y.question][language()?1:0]))
   if(x.conflict||matched.length&&!memory)result.append(el('p',msg('Conflicting signals. Check the original record.','ข้อมูลขัดแย้ง กรุณาตรวจสอบต้นฉบับ')))
   result.append(el('p',msg('Source','แหล่งข้อมูล')+' · '+y.source+' · '+msg('Advisory only. Your totals are unchanged.','เป็นเพียงข้อเสนอ ยอดเงินยังไม่เปลี่ยนแปลง')))
  }else result.append(el('p',msg('No validated local suggestion. Review manually.','ไม่พบคำแนะนำที่ตรวจสอบได้ โปรดตรวจสอบด้วยตนเอง')))
  if(demo)result.append(el('p',x.mode+' · '+x.ms+' ms · '+x.stages.join(' → ')+' · '+x.docs.map(d=>d.id).join(', ')))
  trace()
 }catch{result.textContent=msg('Local guide unavailable. Review manually.','กรุณาตรวจสอบด้วยตนเอง')}
 finally{$('askExpert').disabled=!$('localConsent').checked}
}
async function verify(){
 const r=selected,k=$('book').value,sub=$('sub').value,share=+$('split').value
 const status=$('memoryStatus')
 if(!$('confirmBook').checked||!directions[r.cents>0?'IN':'OUT'].includes(k)||!$('split').validity.valid||!share){status.textContent=msg('Check the fields and confirm your choice.','ตรวจสอบข้อมูลและยืนยัน');return}
 if((r.own||r.initial===1||$('relationship').value==='owner')&&k!=='owner_transfer'){status.textContent='Verified own transfers must stay excluded.';return}
 if(k==='sales'&&(r.personal||$('relationship').value==='family')){status.textContent='Check the personal exclusion first.';return}
 if(share<100&&($('second').value===current()||current()==='UNKNOWN')){status.textContent='Select two distinct businesses.';return}
 const item={id:editId||crypto.randomUUID(),alias:alias(),business:current(),previous:r.category||labels[label(r)],category:k,subcategory:sub==='none'?null:sub,direction:r.cents>0?'IN':'OUT',date:new Date().toISOString(),verified:true,consent:$('remember').checked,industry:$('industry').value}
 if(item.alias&&!/^[A-Zก-๙_-]{2,28}$/.test(item.alias)){status.textContent='Use a short merchant alias without identifiers.';return}
 if(item.consent&&!item.alias){status.textContent='Add a merchant alias to save this example.';return}
 if(editId&&history().find(e=>e.id===editId)?.consent!==item.consent){status.textContent='Keep the original storage choice or delete that example first.';return}
 if(item.consent){try{await vault.save(item)}catch{status.textContent='Could not save. Unlock your workspace again.';return}}
 else if(item.alias)session=[...session.filter(e=>e.id!==item.id),item]
 if(!editId){
  r.override=k==='sales'&&$('receipt').checked?0:toLabel[k]
  r.category=k;r.subcategory=item.subcategory;r.alias=item.alias
  r.allocations=[[current(),share],...share<100?[[$('second').value,100-share]]:[]]
  refresh()
 }
 editId=null;showMemory();inspect(r,false)
 status.textContent=msg('Verified. Check the recalculated summary.','ยืนยันแล้ว กรุณาตรวจสอบยอดใหม่')
}
function period(){
 const data=buckets[$('period').value]
 $('series').replaceChildren()
 const peak=Math.max(1,...Array.from(data.values(),x=>Math.max(x.out,x.sales)))
 for(const [k,v] of data){
  const line=el('div',k+' · '+money(v.sales)+' / '+money(v.out))
  for(const n of [v.sales,v.out]){const bar=document.createElement('progress');bar.max=peak;bar.value=n;line.append(bar)}
  $('series').append(line)
 }
}
function trace(){
 if(!demo)return
 const summary=[rows.length+' entries',rows.filter(r=>r.mirror).length+' mirrors',rows.filter(r=>label(r)<2).length+' receipts',rows.filter(r=>r.cents<0).length+' debits',rows.filter(r=>r.allocations).length+' assigned',rows.filter(r=>r.recurring).length+' recurring',buckets?.month.size+' months',rows.filter(r=>label(r)===8).length+' open', $('grade').textContent,history().length+' examples']
 $('pipeline').replaceChildren()
 workspace.stages.forEach((s,i)=>{
  const d=document.createElement('details')
  d.append(el('summary',s.title+' · '+summary[i]),el('p',s.input.description+' → '+s.tool+' → '+s.output.description),el('p',s.skill))
  if(assessment?.stages.includes(s.id))d.append(el('p','Last shared assessment · '+assessment.mode+' · '+assessment.ms+' ms · '+assessment.docs.map(doc=>doc.id).join(', ')))
  $('pipeline').append(d)
 })
 $('calls').textContent=modelCalls+' expert checks · skills v4.0 · '+workspace.info.index
}
export function update(data,changed){
 rows=data;refresh=changed;buckets=behavior(rows);period()
 const groups=new Map()
 for(const r of rows)if(r.allocations&&![2,9].includes(label(r))){
  for(const [id,part] of r.allocations)groups.set(id,(groups.get(id)||0)+r.cents*part/100)
 }
 $('allocation').textContent=msg('Allocated net movement','กระแสเงินที่จัดสรร')+' · '+([...groups].map(([k,v])=>k+' '+money(v)).join(' / ')||'—')
 $('flags').textContent=msg('Repeated amounts across months','ยอดซ้ำข้ามเดือน')+' '+rows.filter(r=>r.recurring).length+' · '+msg('Over five times median','สูงกว่าค่ากลางห้าเท่า')+' '+rows.filter(r=>r.large).length
 trace()
}
export function sample(data){return demo?cases.scenario(data,+$('case').value):data}
export function initialize(){
 options('profile',Object.entries(profiles).map(([k,v])=>[k,v[0]]))
 $('profile').value='FRESH_MARKET_VENDOR'
 const second=()=>options('second',Array.from($('profile').options,o=>[o.value,o.text]))
 second()
 $('profile').onchange=profile;$('saveProfile').onclick=saveProfile
 $('create').onclick=()=>{
  const name=$('bizName').value.trim()
  if(!name)return
  const id='CUSTOM_'+name.toUpperCase().replace(/[^A-Zก-๙0-9]/g,'').slice(0,30)
  if(id==='CUSTOM_'||profileData.has(id))return
  $('profile').add(new Option(name,id));$('profile').value=id;second();saveProfile()
 }
 $('period').onchange=period
 $('book').onchange=subtypes
 $('alias').oninput=previous;$('relationship').onchange=previous
 $('localConsent').onchange=()=>{previous();$('askExpert').disabled=!$('localConsent').checked}
 $('askExpert').onclick=investigate;$('verifyBook').onclick=verify
 $('openVault').onclick=async()=>{
  const key=$('secret').value;$('secret').value=''
  try{
   const next=await unlock($('workspaceId').value,key)
   vault?.lock();vault=next;session=[];editId=null;showMemory();previous()
  }catch{$('vaultStatus').textContent=msg('Check workspace alias and password.','ตรวจสอบชื่อและรหัสผ่าน')}
 }
 $('lock').onclick=()=>{vault?.lock();vault=null;session=[];editId=null;showMemory();previous()}
 $('revoke').onclick=()=>{if(confirm(msg('Erase all saved corrections in this unlocked workspace?','ลบประวัติที่บันทึกไว้ทั้งหมดหรือไม่'))){vault?.revoke();$('lock').click()}}
 $('export').onclick=()=>{
  const exportRows=history().filter(x=>x.consent).map(({category,industry,subcategory,direction})=>({category,industry,subcategory,direction}))
  const a=document.createElement('a');a.download='verified-examples.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(exportRows)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)
 }
 $('vaultFields').hidden=!workspace.info.memory
 if(demo){
  options('case',cases.scenarios.map((s,i)=>[String(i),s]))
  $('case').onchange=()=>{$('profile').value=['FRESH_MARKET_VENDOR','KHIT','KANOM','DIAMOND','PERSONAL'][+$('case').value]||'FRESH_MARKET_VENDOR';profile()}
  $('providerStatus').textContent=workspace.info.model+' · '+(workspace.info.local?'Local only':'Expert offline')+' · '+(workspace.info.enabled?workspace.info.index:'Retrieval off')
  for(const doc of workspace.kb){
   const d=document.createElement('details');d.append(el('summary',doc.id+' · '+doc.industry+' · '+doc.version),el('p',doc.text),el('p',doc.source));$('catalog').append(d)
  }
  $('searchKB').oninput=()=>{for(const d of $('catalog').children)d.hidden=!d.textContent.toLowerCase().includes($('searchKB').value.toLowerCase())}
  fetch('/v4/benchmark.json').then(r=>r.json()).then(results=>{
   for(const variant of ['Expert','No retrieval']){
    const list=results.filter(x=>x.variant===variant)
    $('benchmark').append(el('p',variant+' · '+list.filter(x=>x.category===x.target).length+'/'+list.length+' expected categories · '+Math.round(list.reduce((s,x)=>s+x.ms,0)/list.length)+' ms mean'))
   }
  })
 }
 profile()
}
