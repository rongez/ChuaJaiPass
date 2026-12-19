import model from '../ml/model.mjs'

// Tum's own classifier (ml/own/train.py). Mirrors its features exactly: keep both in step.
const band=(v,edges,names)=>{for(let i=0;i<edges.length;i++)if(v<edges[i])return names[i];return names.at(-1)}
export function normalize(text){
 return String(text||'').toUpperCase().replace(/[0-9\u0E50-\u0E59]+/g,'#').replace(/[^A-Z#\u0E00-\u0E7F ]+/g,' ').replace(/ +/g,' ').trim()
}
export function tokens(text){
 const out=[]
 for(const w of normalize(text).split(' ')){
  if(!w)continue
  out.push('w:'+w)
  const p=' '+w+' '
  for(const n of [3,4])for(let i=0;i<=p.length-n;i++)out.push('c:'+p.slice(i,i+n))
 }
 return out
}
export function context({cents,time,senders}){
 const baht=Math.abs(cents)/100
 return ['dir:'+(cents>0?'CR':'DR'),
  'amt:'+band(baht,[50,100,200,500,1000,2000,5000,10000],['a0','a1','a2','a3','a4','a5','a6','a7','a8']),
  'round:'+(cents!==0&&Math.abs(cents)%10000===0?'y':'n'),
  'hr:'+(time?band(Number(time.slice(0,2)),[5,11,14,18],['night','morning','midday','afternoon','evening']):'none'),
  'rep:'+(senders?band(senders,[2,4,10],['r1','r2','r3','r4']):'none')]
}
// Returns probabilities in model.classes order, the top class, its confidence and how much of the wording the model knows.
export function predict(text,ctx,m=model){
 const toks=tokens(text),tf=new Map()
 let known=0
 for(const t of toks){const j=m.words[t];if(Number.isInteger(j)){known++;tf.set(j,(tf.get(j)||0)+1)}}
 const x=new Map()
 for(const [j,c] of tf)x.set(j,(1+Math.log(c))*m.idf[j])
 const norm=Math.sqrt([...x.values()].reduce((s,v)=>s+v*v,0))||1
 for(const [j,v] of x)x.set(j,v/norm)
 const off=m.idf.length
 for(const t of context(ctx))if(Number.isInteger(m.context[t]))x.set(off+m.context[t],1)
 const z=m.weights.map((w,i)=>{let s=m.bias[i];for(const [j,v] of x)s+=w[j]*v;return s})
 const top=Math.max(...z),e=z.map(v=>Math.exp(v-top)),sum=e.reduce((a,b)=>a+b)
 const p=e.map(v=>v/sum),conf=Math.max(...p)
 return {p,pred:m.classes[p.indexOf(conf)],conf,coverage:toks.length?known/toks.length:0}
}
export const modelInfo={version:model.version,format:model.format,real:Object.values(model.training?.rows?.real||{}).reduce((a,b)=>a+b,0)}
export const labels=['Confirmed sale','Likely sale','Own transfer','Refund','Business cost','Personal','Debt payment','Other','Review','Duplicate']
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
  const m=predict(r.masked,{cents:r.cents,time:r.time,senders:r.sender?n:0})
  // The model speaks only when it knows the wording and is confident. Otherwise the rules decide.
  const sure=m.coverage>=.5&&m.conf>=.9
  r.conf=m.conf;r.pred=m.coverage<.5?'unfamiliar wording':m.pred;r.coverage=m.coverage;r.modelVersion=model.version
  r.frequency=n
  const decision=(label,reason,thai)=>Object.assign(r,{suggested:label,reason,thai})
  const said=' · your model '+m.pred.replaceAll('_',' ')+' '+m.conf.toFixed(3)
  if(r.duplicate)decision(8,'Possible repeat. Compare both entries.','อาจซ้ำ โปรดตรวจสอบทั้งสองรายการ')
  else if(channel==='REV'||r.initial===2)decision(3,'Refund marker','รายการคืนเงิน')
  else if(r.sender&&personal.has(r.sender))decision(7,'Vendor marked this sender as personal','ผู้ค้าระบุว่าเป็นเงินส่วนตัว')
  else if(r.own||r.initial===1)decision(2,'Own-account marker','โอนระหว่างบัญชีตนเอง')
  else if(r.mirror)decision(8,'Opposite flow on another account within five minutes. Verify ownership.','พบยอดตรงกันต่างบัญชีภายในห้านาที โปรดยืนยัน')
  else if(sure&&m.pred==='refund_reversal')decision(3,'Refund wording'+said,'แบบจำลองของคุณคาดว่าเป็นการคืนเงิน')
  else if(sure&&credit&&m.pred==='own_transfer')decision(2,'Own-transfer wording'+said+' · check it is your account','แบบจำลองของคุณคาดว่าเป็นการโอนระหว่างบัญชีตนเอง')
  else if(!credit&&[3,4,5].includes(r.initial))decision(r.initial+1,'Expense wording · check purpose','ตรวจสอบวัตถุประสงค์ของรายจ่าย')
  else if(!credit&&/SUPPLIER STOCK|STALL RENT/.test(r.masked))decision(4,'Supplier or stall expense','ค่าสินค้าหรือค่าเช่า')
  else if(!credit&&/HOUSEHOLD|LOAN PAYMENT/.test(r.masked))decision(r.masked==='HOUSEHOLD'?5:6,'Household or loan marker','ค่าใช้จ่ายส่วนตัวหรือชำระหนี้')
  else if(!credit)decision(8,'Debit counted in outflows. Check purpose.','นับเป็นเงินออก กรุณาตรวจสอบประเภท')
  else if(channel==='QRM')decision(0,'Merchant QR channel','รับเงินผ่านคิวอาร์ร้านค้า')
  else if(sure&&m.pred==='sale')decision(1,'Sale wording'+said+' · check receipt','แบบจำลองของคุณคาดว่าเป็นยอดขาย โปรดตรวจสอบหลักฐาน')
  else if(channel==='PP'&&(m.coverage<.5||(m.pred==='sale'&&m.conf>=.7))&&hour!==null&&hour>=5&&hour<=13&&amt<500&&r.sender)
   decision(1,'Small daytime PromptPay'+(m.coverage<.5?' · rule only':said),'เงินเข้าช่วงค้าขาย ยอดเล็ก')
  else if(['INT','LN'].includes(channel))decision(7,'Interest or loan proceeds','ดอกเบี้ยหรือเงินกู้')
  else decision(8,'Insufficient evidence'+(m.coverage>=.5?said:'')+'. Check receipt.','ข้อมูลไม่พอ โปรดตรวจสอบหลักฐาน')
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

export function handoff(s,skipped,verified){
 const routes={A:'Higher-limit review',B:'Standard loan review',C:'Small first-loan review',D:'Manual review'}
 const grade=routes[s.grade]?s.grade:null
 const reasons=[]
 if(skipped)reasons.push('Check '+skipped+' unmatched numeric lines against the original PDF.')
 if(s.pending)reasons.push('Review '+s.pending+' unclassified entries.')
 if(!s.sales)reasons.push('Confirm which deposits are customer payments.')
 if(!s.history)reasons.push('Add statements covering at least three consecutive months.')
 if(!verified)reasons.push('Confirm the dates, payment labels and missing obligations below.')
 const ready=grade&&reasons.length===0
 const budget=ready&&grade!=='D'?Math.floor(Math.max(0,s.kept)/(2*s.months.length)):null
 return {status:!ready?'Check your statements':grade==='D'?'Manual review needed':'Ready for lender review',
  route:ready?routes[grade]:'Waiting for review',budget,reasons}
}

// Labelled lines for retraining (ml/own/train.py reads real/work/labels/*.csv).
// A line gets a label when you corrected it, or when you ticked the review box (all lines checked). Review/Duplicate stay blank.
const trainingClass=['sale','sale','own_transfer','refund_reversal','other','other','other','other','','']
export function trainingCSV(rows,checked=false){
 const q=v=>{const s=String(v??'');return /[",\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s}
 const head='date,time,description,amount,sender_count,app_label,model_version,model_pred,model_conf,label,source'
 let labelled=0
 const lines=rows.map(r=>{
  const l=label(r),cls=trainingClass[l]
  const use=cls&&(r.override!=null||checked)
  if(use)labelled++
  return [r.date,r.time||'',r.masked,(r.cents/100).toFixed(2),r.sender?r.frequency:0,labels[l],r.modelVersion,r.pred,r.conf?.toFixed(3),use?cls:'',use?(r.override!=null?'corrected':'checked'):''].map(q).join(',')
 })
 return {csv:head+'\n'+lines.join('\n')+'\n',labelled}
}
