// Statement-line classifier: features, the browser predictor for Tum's own model, and the labelling rules.
// Runs in the browser and in Node. No I/O.
import {shopSignal,isOpen} from './shop.mjs'
import bundled from '../../ml/model.mjs'
// The model in use. useModel() swaps in a freshly trained one without reloading the page.
let model=bundled
import {CAPITAL_RULE} from '../config/policy.mjs'
import spec from '../config/categories.json' with {type:'json'}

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
// typical: the statement's median credit in baht (0 when unknown). Tokens a model does not know are ignored,
// so older chuajai-own-1 models keep working.
export function context({cents,time,senders,typical=0}){
 const baht=Math.abs(cents)/100
 return ['dir:'+(cents>0?'CR':'DR'),
  'amt:'+band(baht,[50,100,200,500,1000,2000,5000,10000],['a0','a1','a2','a3','a4','a5','a6','a7','a8']),
  'round:'+(cents!==0&&Math.abs(cents)%10000===0?'y':'n'),
  'k:'+(cents!==0&&Math.abs(cents)%100000===0?'y':'n'),
  'rel:'+(cents>0&&typical>0?band(baht/typical,[2,5,10],['x1','x2','x5','x10']):'none'),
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
const info=m=>({version:m.version,format:m.format,real:Object.values(m.training?.rows?.real||{}).reduce((a,b)=>a+b,0)})
export const modelInfo=info(model)
export function useModel(m){
 if(!m||!Array.isArray(m.weights)||!m.words||!m.classes)throw Error('Not a ChuaJai model')
 model=m;Object.assign(modelInfo,info(m))
}
// Categories live in src/config/categories.json. The index is stored in overrides and label files: append only.
export const CATEGORIES=spec.categories
export const labels=CATEGORIES.map(c=>c.en)
export const thaiLabels=CATEGORIES.map(c=>c.th)
// Which label a model class becomes (sale → Likely sale; the app keeps Confirmed sale for the merchant QR channel).
export const CLASS_LABEL=Object.freeze(Object.fromEntries(CATEGORIES.filter(c=>c.train&&c.id!==0).map(c=>[c.train,c.id])))
const WORDS=new Map(CATEGORIES.filter(c=>c.words).map(c=>[c.id,new RegExp(c.words.join('|'),'i')]))
// First category (spec.match_order) whose channel code or words match, or null.
export function ruleCategory(text,cents,channel=''){
 for(const id of spec.match_order[cents>0?'in':'out']){
  const c=CATEGORIES[id]
  if(channel&&c.channels?.includes(channel))return id
  if(WORDS.get(id)?.test(text))return id
 }
 return null
}
// A label fits a line when its direction matches (used to grey out choices).
export const fits=(id,cents)=>CATEGORIES[id].dir==='both'||(CATEGORIES[id].dir==='in')===(cents>0)

const median=a=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y),n=s.length;return (s[n>>1]+s[(n-1)>>1])/2}
// Tum's rule for "unusually large": same numbers as ml/own/weak_labels.py.
export function isCapital(cents,typical){
 const baht=cents/100
 if(cents<=0||baht<CAPITAL_RULE.minBaht||!(typical>0))return false
 const rel=baht/typical
 return rel>=CAPITAL_RULE.rel||(baht%1000===0&&rel>=CAPITAL_RULE.relRound)
}
// Same words as REFUND in ml/own/weak_labels.py.
const REFUND_WORDS=/REFUND|REVERS|RETURN|คืนเงิน|ยกเลิกรายการ/
const OWN_WORDS=/\bSELF\b|\bOWN\b|โอนเอง|บัญชีตนเอง|ระหว่างบัญชี/
// shop (optional): the seller's opening hours and usual sale, see shop.mjs. Without it nothing changes.
export function classify(rows,personal=new Set(),shop=null){
 const contacts=new Map(),pairs=new Map()
 // The statement's typical credit: the reference for "unusually large" money in.
 const typical=median(rows.filter(r=>r.cents>0&&!r.duplicate).map(r=>r.cents/100))
 for(const r of rows){
  r.mirror=false
  if(r.sender){
   if(!contacts.has(r.sender))contacts.set(r.sender,[])
   contacts.get(r.sender).push(Math.abs(r.cents)/100)
  }
  if(!r.time)continue
  const t=Date.parse(r.date+'T'+r.time.slice(0,5)+'Z')
  for(const s of pairs.get(-r.cents)||[]){
   if(s.account!==r.account&&Math.abs(s.t-t)<=300000)r.mirror=s.row.mirror=true
  }
  if(!pairs.has(r.cents))pairs.set(r.cents,[])
  pairs.get(r.cents).push({account:r.account,t,row:r})
 }
 for(const r of rows){
  const n=(contacts.get(r.sender)||[]).length
  const credit=r.cents>0,channel=r.channel||'UNKNOWN',text=String(r.masked||'').toUpperCase()
  const m=predict(r.masked,{cents:r.cents,time:r.time,senders:r.sender?n:0,typical})
  // The model speaks only when it knows the wording and is confident. Otherwise Tum's rule decides:
  // money in is a sale unless it is unusually large; money out is buying stock.
  const sure=m.coverage>=.5&&m.conf>=.9
  r.conf=m.conf;r.pred=m.coverage<.5?'unfamiliar wording':m.pred;r.coverage=m.coverage;r.modelVersion=model.version
  r.frequency=n;r.typical=typical;r.fits=r.note=false // fits: asked as one group; note: the reason is safe to show the seller
  // unsure: the line follows the default rule (or needs review) because the model was not sure. The app asks the seller about these.
  const decision=(label,reason,thai,unsure=false)=>Object.assign(r,{suggested:label,reason,thai,unsure:unsure||label===8})
  const said=' · your model '+m.pred.replaceAll('_',' ')+' '+m.conf.toFixed(3)
  if(r.duplicate)decision(9,'Same date, time, amount and text as another line. Not counted.','ซ้ำกับรายการอื่น ไม่นับรวม')
  else if(channel==='REV'||r.initial===2||REFUND_WORDS.test(text))decision(3,'Refund marker','รายการคืนเงิน')
  else if(r.sender&&personal.has(r.sender))decision(7,'Vendor marked this sender as personal','ผู้ค้าระบุว่าเป็นเงินส่วนตัว')
  else if(r.own||r.initial===1||OWN_WORDS.test(text))decision(2,'Own-account marker','โอนระหว่างบัญชีตนเอง')
  else if(r.mirror)decision(8,'Opposite flow on another account within five minutes. Verify ownership.','พบยอดตรงกันต่างบัญชีภายในห้านาที โปรดยืนยัน')
  else if(sure&&m.pred==='refund_reversal')decision(3,'Refund wording'+said,'แบบจำลองของคุณคาดว่าเป็นการคืนเงิน')
  else if(sure&&m.pred==='own_transfer')decision(2,'Own-transfer wording'+said+' · check it is your account','แบบจำลองของคุณคาดว่าเป็นการโอนระหว่างบัญชีตนเอง')
  else{
   const rule=ruleCategory(text,r.cents,channel)
   const cat=id=>CATEGORIES[id]
   const fromModel=sure?CLASS_LABEL[m.pred]:undefined
   if(credit&&channel==='QRM')decision(0,'Merchant QR channel','รับเงินผ่านคิวอาร์ร้านค้า')
   else if(rule!=null)decision(rule,cat(rule).en+' wording','ข้อความตรงกับหมวด '+cat(rule).th)
   else if(credit&&shop&&isCapital(r.cents,typical)){
    // With shop details the app asks what a large payment was (a catering order, a loan, family money). Not a sale until answered.
    const closed=isOpen(r.time,shop)===false
    decision(10,closed?'Large payment at '+r.time.slice(0,5)+', when the shop is closed. Not counted as a sale unless you say so.':'Much larger than your usual sale. Not counted as a sale unless you say so.',
     closed?'ยอดใหญ่เข้าเวลา '+r.time.slice(0,5)+' นอกเวลาเปิดร้าน ยังไม่นับเป็นยอดขายจนกว่าคุณจะยืนยัน':'สูงกว่ายอดขายปกติมาก ยังไม่นับเป็นยอดขายจนกว่าคุณจะยืนยัน',true).note=true
   }
   else if(credit&&isCapital(r.cents,typical))decision(10,'Much larger than your usual money in (typical '+Math.round(typical).toLocaleString('en-US')+' THB). Counted as capital, not a sale.','ยอดเงินเข้าสูงกว่าปกติมาก นับเป็นเงินทุน ไม่ใช่ยอดขาย')
   else if(fromModel!=null&&fromModel!==1&&fromModel!==4&&fits(fromModel,r.cents))decision(fromModel,cat(fromModel).en+said,'แบบจำลองของคุณคาดว่าเป็น '+cat(fromModel).th,fromModel===10&&!!shop)
   else if(credit){
    const signal=shopSignal(r,shop,typical),known=sure&&m.pred==='sale'
    if(signal==='ask')decision(1,'Came in at '+r.time.slice(0,5)+', when the shop is closed, and is much larger than your usual sale','เงินเข้าเวลา '+r.time.slice(0,5)+' นอกเวลาเปิดร้าน และสูงกว่ายอดขายปกติมาก',true).note=true
    else if(signal==='fits'&&!known){decision(1,'Fits your opening hours and usual sale','ตรงกับเวลาเปิดร้านและยอดขายปกติ',true);r.fits=true} // asked as one group
    else decision(1,'Money in is counted as a sale'+(m.coverage>=.5?said:''),'เงินเข้านับเป็นยอดขาย',!known)
   }
   else if([3,4,5].includes(r.initial))decision(r.initial+1,'Expense wording','รายจ่ายตามคำอธิบาย')
   else decision(4,'Money out is counted as buying stock'+(m.coverage>=.5?said:''),'เงินออกนับเป็นการซื้อสินค้า',!(sure&&m.pred==='stock_purchase'))
  }
 }
}
export function label(r){return r.override??r.suggested}
