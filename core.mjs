export const labels=['QR merchant sale','Own-account transfer','Refund / reversal','Other']
export function classify({desc,cents}){
 const has=re=>re.test(desc)
 if(has(/\b(REFUND|REVERSAL)\b|คืนเงิน/)) return [2,'High','Refund or reversal marker takes priority.']
 if(has(/\b(SELF|OWN ACCOUNT)\b|โอนเอง/)) return [1,'High','Own-account marker takes priority.']
 if(cents>0 && has(/\bQR (SALE|MARKET|MERCHANT)\b|รับเงิน QR|PROMPTPAY MERCHANT/))
   return [0,'High','Positive credit with a merchant payment marker.']
 return [3,'Low','No clear merchant credit or exclusion marker. Review manually.']
}
export function baseline(row){
 return row.cents>0 && /\bQR\b/.test(row.desc)?0:/REFUND|REVERSAL/.test(row.desc)?2:/SELF|OWN ACCOUNT/.test(row.desc)?1:3
}
export function monthly(rows){
 const out={}
 for(const {date,cents,label} of rows){
  const m=out[date.slice(0,7)]??={sales:0,count:0,days:new Set()}
  if(label===0 && cents>0){m.sales+=cents;m.count++;m.days.add(date)}
 }
 return Object.entries(out).sort()
}
export const score=values=>values.reduce((sum,v,i)=>sum+v*[35,25,20,20][i],0)/100
