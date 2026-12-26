// Shop context: opening hours and the usual sale. Used only to decide which money-in lines to ask the seller about.
// It never turns a sale into something else by itself: an odd time or amount is a reason to ask, not proof.
// The app fills these in from the statement, so the seller mostly confirms (web/client). Test: ml/experiments/shop.mjs.
export const SHOP_RULE=Object.freeze({
 bigTimes:5,minBaht:500, // ask when the shop is closed AND the amount is at least 5 times the usual sale and 500 baht
 fitsTimes:3,            // shop open AND at most 3 times the usual sale: ask about these together, in one question
 graceMinutes:60,        // payments just before opening or after closing still count as open
 minLines:30,minTimed:.8,coverage:.95 // hours are only filled in with enough timed payments; they cover 95% of them
})
export const BUSINESSES=Object.freeze(['food','fresh','drinks','goods','service','other'])
const median=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n?(s[n>>1]+s[(n-1)>>1])/2:0}
const minutes=t=>/^\d\d:\d\d/.test(t||'')?Number(t.slice(0,2))*60+Number(t.slice(3,5)):null

// Reads the usual sale and the shortest stretch of whole hours (it may pass midnight) that holds 95% of money-in lines.
export function learnShop(rows){
 const credits=rows.filter(r=>r.cents>0&&!r.duplicate),usual=Math.round(median(credits.map(r=>r.cents/100)))
 const hours=credits.map(r=>minutes(r.time)).filter(m=>m!=null).map(m=>Math.floor(m/60))
 let open=null,close=null
 if(hours.length>=SHOP_RULE.minLines&&hours.length>=credits.length*SHOP_RULE.minTimed){
  const count=Array(24).fill(0);for(const h of hours)count[h]++
  search:for(let length=1;length<=24;length++){
   let best=-1,start=0
   for(let s=0;s<24;s++){let n=0;for(let i=0;i<length;i++)n+=count[(s+i)%24];if(n>best){best=n;start=s}}
   if(best>=hours.length*SHOP_RULE.coverage){open=start;close=(start+length)%24;break search}
  }
 }
 return {open,close,usual,timed:credits.length?hours.length/credits.length:0}
}
// Whole hours; close may be smaller than open (night shops). Equal hours mean open all day. null when the time is unknown.
export function isOpen(time,{open,close},grace=SHOP_RULE.graceMinutes){
 const m=minutes(time)
 if(m==null||!Number.isInteger(open)||!Number.isInteger(close))return null
 const length=((close-open+24)%24||24)*60+2*grace
 return length>=1440||((m-open*60+grace)%1440+1440)%1440<=length
}
export function checkShop(s){
 const hour=h=>h===null||(Number.isInteger(h)&&h>=0&&h<24)
 if(!s||!BUSINESSES.includes(s.business)||!hour(s.open)||!hour(s.close)||!(s.usual>0&&s.usual<=1e6))throw Error('Unknown shop details')
 return {business:s.business,open:s.open,close:s.close,usual:s.usual}
}
// 'ask', 'fits' or null (no opinion). `typical` is the statement's own median: a usual sale typed far above it is not believed,
// so nobody can make large payments look normal by typing a big number.
export function shopSignal(r,shop,typical){
 if(!shop||r.cents<=0||!(shop.usual>0))return null
 const usual=typical>0?Math.min(shop.usual,typical*3):shop.usual,baht=r.cents/100,open=isOpen(r.time,shop)
 if(open===false&&baht>=SHOP_RULE.minBaht&&baht>=usual*SHOP_RULE.bigTimes)return 'ask'
 if(open===true&&baht<=usual*SHOP_RULE.fitsTimes)return 'fits'
 return null
}
