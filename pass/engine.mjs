import model from '../ml/model.mjs'

// Mirror sklearn char_wb TF-IDF, OneHotEncoder, StandardScaler and multinomial softmax.
export function probabilities(text,cat,num){
 const x=new Map()
 for(const token of text.toUpperCase().replace(/\d/g,'#').toLowerCase().split(/\s+/).filter(Boolean)){
  const word=' '+token+' '
  for(let n=3;n<=5;n++){
   for(let i=0;i<=word.length-n;i++){
    const j=model.words[word.slice(i,i+n)]
    if(Number.isInteger(j))x.set(j,(x.get(j)||0)+model.idf[j])
   }
   if(n>=word.length)break
  }
 }
 const norm=Math.hypot(...x.values())||1
 for(const [i,v] of x)x.set(i,v/norm)
 let offset=model.idf.length
 model.categories.forEach((values,i)=>{
  const j=values.indexOf(cat[i])
  if(j>=0)x.set(offset+j,1)
  offset+=values.length
 })
 num.forEach((v,i)=>x.set(offset+i,(v-model.mean[i])/model.scale[i]))
 const logits=model.weights.map((w,i)=>{
  let z=model.bias[i]
  for(const [j,v] of x)z+=w[j]*v
  return z
 })
 const p=logits.map(v=>Math.exp(v-Math.max(...logits)))
 return p.map(v=>v/p.reduce((s,t)=>s+t))
}
export const labels=['Confirmed sale','Likely sale','Own transfer','Refund','Business cost','Personal','Debt payment','Other','Review','Duplicate']
export function demo(){
 const rows=[]
 for(let m=1;m<=3;m++){
  function add(day,time,amount,channel,desc,sender='',account='A'){
   rows.push({date:'2026-0'+m+'-'+String(day).padStart(2,'0'),time,cents:amount*100,channel,own:desc.includes('OWN'),masked:desc,sender,account,bankName:account==='A'?'KBANK':'SCB'})
  }
  for(let d=1;d<=24;d++){
   add(d,'07:12',680+m*20,'QRM','K SHOP QR PAYMENT REF728761')
   add(d,'08:20',65+d,'PP','PROMPTPAY TRF FR CUSTOMER '+d,'P'+(m*100+d),'B')
  }
  add(5,'20:15',2000,'PP','TRANSFER FROM PERSONAL','P01')
  add(8,'09:00',-1500,'TRF','TRANSFER TO OWN')
  add(8,'09:01',1500,'TRF','TRF FR OWN','','B')
  add(9,'07:30',-180,'REV','QR REFUND')
  add(12,'13:20',-6800,'BILL','SUPPLIER STOCK')
  add(19,'11:30',-2050,'BILL','STALL RENT')
  add(22,'18:00',-1800,'BILL','HOUSEHOLD')
  add(26,'12:45',-900,'BILL','LOAN PAYMENT')
 }
 return rows
}
export function classify(rows,personal=new Set()){
 const contacts=new Map(),pairs=new Map()
 for(const r of rows){
  r.mirror=false
  if(r.sender){
   if(!contacts.has(r.sender))contacts.set(r.sender,[])
   contacts.get(r.sender).push(Math.abs(r.cents)/100)
  }
  if(!r.time)continue
  const t=Date.parse(r.date+'T'+r.time+'Z')
  for(const s of pairs.get(-r.cents)||[]){
   if(s.account!==r.account&&Math.abs(s.t-t)<=300000)r.mirror=s.row.mirror=true
  }
  if(!pairs.has(r.cents))pairs.set(r.cents,[])
  pairs.get(r.cents).push({account:r.account,t,row:r})
 }
 for(const a of contacts.values())a.sort((x,y)=>x-y)
 for(const r of rows){
  const a=contacts.get(r.sender)||[],n=a.length,amt=Math.abs(r.cents)/100
  const median=n?(a[n>>1]+a[(n-1)>>1])/2:0
  const hour=r.time?Number(r.time.slice(0,2)):null
  const credit=r.cents>0,channel=r.channel||'UNKNOWN'
  const p=probabilities(r.masked,[credit?'CR':'DR',channel,r.bankName||'UNKNOWN'],
   [Math.log1p(amt),hour??model.mean[1],(new Date(r.date).getUTCDay()+6)%7,+!!r.own,+r.mirror,n,median,+(amt%100===0)])
  r.conf=Math.max(...p);r.pred=model.classes[p.indexOf(r.conf)]
  r.frequency=n
  const decision=(label,reason,thai)=>Object.assign(r,{suggested:label,reason,thai})
  if(r.duplicate)decision(8,'Possible repeat. Compare both entries.','อาจซ้ำ โปรดตรวจสอบทั้งสองรายการ')
  else if(channel==='REV'||r.initial===2)decision(3,'Refund marker','รายการคืนเงิน')
  else if(r.sender&&personal.has(r.sender))decision(7,'Vendor marked this sender as personal','ผู้ค้าระบุว่าเป็นเงินส่วนตัว')
  else if(r.own||r.initial===1)decision(2,'Own-account marker','โอนระหว่างบัญชีตนเอง')
  else if(r.mirror)decision(8,'Opposite flow on another account within five minutes. Verify ownership.','พบยอดตรงกันต่างบัญชีภายในห้านาที โปรดยืนยัน')
  else if(!credit&&[3,4,5].includes(r.initial))decision(r.initial+1,'Expense wording · check purpose','ตรวจสอบวัตถุประสงค์ของรายจ่าย')
  else if(!credit&&/SUPPLIER STOCK|STALL RENT/.test(r.masked))decision(4,'Supplier or stall expense','ค่าสินค้าหรือค่าเช่า')
  else if(!credit&&/HOUSEHOLD|LOAN PAYMENT/.test(r.masked))decision(r.masked==='HOUSEHOLD'?5:6,'Household or loan marker','ค่าใช้จ่ายส่วนตัวหรือชำระหนี้')
  else if(!credit)decision(8,'Debit counted in outflows. Check purpose.','นับเป็นเงินออก กรุณาตรวจสอบประเภท')
  else if(channel==='QRM')decision(0,'Merchant QR channel','รับเงินผ่านคิวอาร์ร้านค้า')
  else if(channel==='PP'&&r.pred==='sale'&&r.conf>=.7&&hour!==null&&hour>=5&&hour<=13&&amt<500&&r.sender)
   decision(1,'Model suggests sale · small daytime PromptPay','แบบจำลองคาดว่าเป็นยอดขาย เงินเข้าช่วงค้าขาย')
  else if(['INT','LN'].includes(channel))decision(7,'Interest or loan proceeds','ดอกเบี้ยหรือเงินกู้')
  else decision(8,'Insufficient evidence. Check receipt.','ข้อมูลไม่พอ โปรดตรวจสอบหลักฐาน')
 }
}
export function label(r){return r.override??r.suggested}
export function evidence(rows,skipped=0){
 const groups=new Map()
 let pending=0
 for(const r of rows){
  const l=label(r)
  if(l===9)continue
  const key=r.date.slice(0,7)
  if(!groups.has(key))groups.set(key,{key,confirmed:0,likely:0,out:0,cost:0,personal:0,debt:0,refund:0})
  const m=groups.get(key)
  if(l===8)pending++
  if(l===0)m.confirmed+=r.cents
  if(l===1)m.likely+=r.cents
  if(r.cents<0&&l!==2){
   m.out-=r.cents
   if(l>=3&&l<=6)m[['refund','cost','personal','debt'][l-3]]-=r.cents
  }
 }
 const months=[...groups.values()].sort((a,b)=>a.key.localeCompare(b.key))
 for(const m of months){
  m.sales=m.confirmed+m.likely;m.kept=m.sales-m.out
  m.surplus=m.sales-m.refund-m.cost
 }
 const sum=k=>months.reduce((s,m)=>s+m[k],0)
 const serial=months.map(m=>Number(m.key.slice(0,4))*12+Number(m.key.slice(5)))
 const history=months.length>=3&&serial.at(-1)-serial[0]+1===months.length
 const sales=sum('sales'),kept=sum('kept'),ratio=sales?kept/sales:null
 const grade=skipped||pending||!sales?'Pending':ratio>=.4?(history?'A':'History needed'):ratio>=.25?'B':ratio>=.1?'C':'D'
 return {months,history,grade,pending,ratio,sales,kept,confirmed:sum('confirmed'),likely:sum('likely'),out:sum('out')}
}
export function economics({minutes,wage,approval,fee,remaining,volume,setup,funding,principal,interest,months,loss}){
 const manual=minutes*wage/60/(approval/100)
 const after=remaining*wage/60/(approval/100)+fee
 const saving=manual-after
 const net=saving*volume-setup
 const contribution=interest-after-principal*.5*(funding/100)*months/12-principal*loss/100
 return {manual,after,saving,net,contribution,breakEven:saving>0?Math.ceil(setup/saving):null}
}
