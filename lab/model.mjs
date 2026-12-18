export const labels=['QR sale','Own transfer','Refund','Business cost','Personal','Debt payment','Other']
export const tokens=s=>s.toUpperCase().match(/[A-Zก-๙]+/gu)||[]
export function train(groups){
 return groups.map(group=>{
  const counts={}
  for(const text of group)for(const t of tokens(text))counts[t]=(counts[t]||0)+1
  return {counts,total:Object.values(counts).reduce((a,b)=>a+b)}
 })
}
export function predict(model,text,amount){
 const words=tokens(text)
 const vocab=new Set(model.flatMap(m=>Object.keys(m.counts)))
 const known=words.filter(t=>vocab.has(t))
 const scores=model.map(({counts,total})=>known.reduce((s,t)=>s+Math.log(((counts[t]||0)+.1)/(total+.1*vocab.size)),0))
 const max=Math.max(...scores),winner=scores.indexOf(max)
 const strength=1/scores.reduce((s,x)=>s+Math.exp(x-max),0)
 let label=winner
 let reason='Text match · '+known.join(' ')
 if(!known.length||strength<.45){label=6;reason='Weak or unfamiliar wording'}
 if(label===0&&(!words.some(w=>['QR','PROMPTPAY'].includes(w))||!words.some(w=>['SALE','MARKET','SHOP','MERCHANT','รับเงิน'].includes(w))||amount<0)){label=6;reason='No positive QR evidence'}
 if([3,4,5].includes(label)&&amount>0){label=6;reason='Expected a debit'}
 if(words.some(t=>['SELF','OWN','โอนเอง'].includes(t))){label=1;reason='Own-account marker'}
 if(words.some(t=>['REFUND','REVERSAL','คืนเงิน'].includes(t))){label=2;reason='Refund marker'}
 return {label,reason,match:Math.round(strength*100),winner,masked:known.join(' ')||'Masked entry'}
}
