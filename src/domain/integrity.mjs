// Statement checks: signs that a PDF was edited, that its numbers do not add up, or that its payments look made up.
// Every finding is a reason for a person to look, never proof of fraud. No findings does not prove a statement is genuine:
// a careful forgery with every balance redone passes (see docs/model-cards/statement-checks.md).
// Fixed rules, not a trained model: there are no confirmed fraud cases to learn from. Runs in the browser and in Node. No I/O.
import {label,CATEGORIES} from './classifier.mjs'
import {INTEGRITY as P} from '../config/policy.mjs'

// level 'stop': impossible in a genuine statement, so no estimate. 'check': a person must compare with the bank's original.
export const FINDINGS=Object.freeze({
 balance:{level:'stop',en:'The running balance does not match the payments.',th:'ยอดคงเหลือไม่ตรงกับรายการเงินเข้าออก'},
 future:{level:'stop',en:'Some payments are dated in the future.',th:'มีรายการที่ลงวันที่ในอนาคต'},
 before_payments:{level:'stop',en:'The PDF was made before some of the payments in it.',th:'ไฟล์ PDF ถูกสร้างก่อนวันที่ของบางรายการในไฟล์'},
 editor:{level:'check',en:'The PDF was made or saved with an editing or office program, not directly by a bank.',th:'ไฟล์ PDF ถูกสร้างหรือบันทึกด้วยโปรแกรมแก้ไขหรือโปรแกรมสำนักงาน ไม่ได้มาจากธนาคารโดยตรง'},
 reprinted:{level:'check',en:'The PDF was printed or saved again on a computer or phone, so it is not the bank\'s own file.',th:'ไฟล์ PDF ถูกพิมพ์หรือบันทึกใหม่จากคอมพิวเตอร์หรือโทรศัพท์ จึงไม่ใช่ไฟล์ต้นฉบับของธนาคาร'},
 resaved:{level:'check',en:'The PDF was changed or saved again after it was first made.',th:'ไฟล์ PDF ถูกแก้ไขหรือบันทึกซ้ำหลังจากสร้างครั้งแรก'},
 overlay:{level:'check',en:'Something was added on top of the PDF page, such as a text box.',th:'มีการวางข้อความหรือสิ่งอื่นทับบนหน้า PDF'},
 fonts:{level:'check',en:'A few amounts use a different font from the rest.',th:'ตัวเลขบางรายการใช้แบบอักษรต่างจากรายการอื่น'},
 no_balance:{level:'check',en:'This statement layout has no balance the app can check.',th:'รูปแบบรายการเดินบัญชีนี้ไม่มียอดคงเหลือให้แอปตรวจสอบ'},
 copied_month:{level:'check',en:'Two months have almost the same payments on the same days.',th:'มีสองเดือนที่รายการเกือบเหมือนกันในวันเดียวกัน'},
 round_trip:{level:'check',en:'Large amounts come in and the same amounts go out again within two days.',th:'มีเงินก้อนใหญ่เข้าแล้วออกในจำนวนเดียวกันภายในสองวัน'},
 one_sender:{level:'check',en:'Much of the sales money comes from one sender.',th:'ยอดขายส่วนใหญ่มาจากผู้โอนรายเดียว'},
 same_times:{level:'check',en:'Many payments arrive at exactly the same few times of day.',th:'หลายรายการเข้ามาในเวลาเดียวกันซ้ำ ๆ เพียงไม่กี่เวลา'},
 sales_jump:{level:'check',en:'Sales in the latest month are far above the months before.',th:'ยอดขายเดือนล่าสุดสูงกว่าเดือนก่อนหน้ามาก'},
 seller_changes:{level:'check',en:'A large share of the result depends on payments the seller changed by hand.',th:'ผลลัพธ์ส่วนใหญ่ขึ้นอยู่กับรายการที่ผู้ขายแก้ไขเอง'}
})
// Report generators that banks use, such as "Microsoft Reporting Services", are not editors.
const GENERATORS=/reporting services|distiller/i
const EDITORS=/\b(ilovepdf|smallpdf|sejda|pdfescape|pdf-?xchange|foxit|nitro|pdffiller|dochub|soda ?pdf|pdfelement|wondershare|canva|photoshop|illustrator|inkscape|gimp|microsoft|excel|word|powerpoint|libreoffice|openoffice|google (docs|sheets)|numbers|pages|acrobat)\b/i
const REPRINT=/quartz pdfcontext|skia\/pdf|print to pdf|cups/i
const day=ms=>new Date(ms).toISOString().slice(0,10)
const bangkokDay=now=>day(now.getTime()+7*3600e3)

// PDF date text "D:20261202080000+07'00'" → ms, or null.
export function pdfTime(s){
 const m=/^D?:?(\d{4})(\d\d)(\d\d)(\d\d)?(\d\d)?(\d\d)?(?:([+-])(\d\d)'?(\d\d)?|Z)?/.exec(s||'')
 if(!m)return null
 const t=Date.UTC(+m[1],m[2]-1,+m[3],+(m[4]||0),+(m[5]||0),+(m[6]||0)),off=m[7]?(Number(m[8])*60+Number(m[9]||0))*6e4*(m[7]==='+'?1:-1):0
 return Number.isFinite(t)?t-off:null
}

// Facts taken from the raw bytes: how often the file was saved, and whether it holds a signature (not verified).
export function byteFacts(bytes){
 let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768))
 const saves=(text.match(/startxref/g)||[]).length,linear=/\/Linearized\b/.test(text)
 return {revisions:Math.max(1,saves-(linear?1:0)),signed:/\/ByteRange\s*\[/.test(text)}
}
// pages: groups of pdf.js text items, one group per printed line. Looks only at amounts on payment lines.
export function pageFacts(pages){
 const amounts=[];let overlaps=0
 for(const page of pages)for(const group of page){
  const items=[...group].sort((a,b)=>a.transform[4]-b.transform[4])
  if(!/^\d\d[/-]\d\d[/-]\d{4}|^\d{4}-\d\d-\d\d/.test(items[0]?.str.trim()||''))continue
  const n=items.filter(x=>/^[+-]?[\d,]+\.\d\d$/.test(x.str.trim()))
  n.forEach((x,i)=>{
   amounts.push(x)
   const next=n[i+1];if(next&&next.transform[4]<x.transform[4]+(x.width||0)*.7)overlaps++
  })
 }
 const by=new Map();for(const a of amounts){const f=a.fontName||'';by.set(f,(by.get(f)||0)+1)}
 const main=Math.max(0,...by.values()),odd=amounts.length-main
 return {overlaps,oddFonts:amounts.length>=P.fontMinAmounts&&odd>0&&odd<=amounts.length*P.fontMaxShare?odd:0}
}

// file: {producer,creator,created,modified,revisions,signed,overlays,overlaps,oddFonts,hasBalance}; rows: that file's payments.
export function checkFile(file,rows=[]){
 const out=[],add=(code,count)=>out.push(count==null?{code}:{code,count})
 const made=pdfTime(file.created),changed=pdfTime(file.modified),last=rows.reduce((a,r)=>r.date>a?r.date:a,'')
 if(made!=null&&last&&last>day(made+7*3600e3+864e5))add('before_payments',rows.filter(r=>r.date>day(made+7*3600e3+864e5)).length)
 const program=(file.producer||'')+' '+(file.creator||'')
 if(EDITORS.test(program)&&!GENERATORS.test(program))add('editor')
 else if(REPRINT.test(program))add('reprinted')
 // Signing a PDF also saves it again, so a signed file is not marked for that alone.
 if((made!=null&&changed!=null&&changed-made>P.resaveMinutes*6e4)||(file.revisions>1&&!file.signed))add('resaved')
 if(file.overlays||file.overlaps)add('overlay',(file.overlays||0)+(file.overlaps||0))
 if(file.oddFonts)add('fonts',file.oddFonts)
 if(file.hasBalance===false)add('no_balance')
 return out
}
// Balances sent with rows (CSV or API): each must equal the one before plus the payment, in the order given (oldest or newest first).
export function checkBalances(rows){
 const b=rows.filter(r=>Number.isInteger(r.balance))
 if(b.length<2||b.length!==rows.length)return []
 const wrong=list=>list.slice(1).filter((r,i)=>list[i].balance+r.cents!==r.balance).length
 const n=Math.min(wrong(b),wrong([...b].reverse()))
 return n?[{code:'balance',count:n}]:[]
}
const isSale=r=>r.cents>0&&CATEGORIES[label(r)]?.kind==='sale'&&!r.duplicate

export function checkRows(rows,{now=new Date()}={}){
 const out=[],add=(code,count)=>out.push({code,count}),today=bangkokDay(now)
 const future=rows.filter(r=>r.date>today).length;if(future)add('future',future)
 const sales=rows.filter(isSale),total=sales.reduce((s,r)=>s+r.cents,0)
 if(!total)return out
 const sorted=sales.map(r=>r.cents).sort((a,b)=>a-b),usual=sorted[sorted.length>>1]

 // Same daily money-in totals on the same days of two months. Fixed prices alone rarely give equal day totals.
 const months=new Map()
 for(const r of rows){if(r.cents<=0||r.duplicate)continue;const k=r.date.slice(0,7);if(!months.has(k))months.set(k,new Map());const m=months.get(k),d=r.date.slice(8);m.set(d,(m.get(d)||0)+r.cents)}
 const list=[...months.values()];let copied=0
 for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
  const both=[...list[i].keys()].filter(d=>list[j].has(d)),same=both.filter(d=>list[i].get(d)===list[j].get(d))
  // At least a few different totals, so a stall with one steady daily transfer is not marked.
  if(same.length>=P.copyMinDays&&same.length>=both.length*P.copyShare&&new Set(same.map(d=>list[i].get(d))).size>=P.copyMinDays/2)copied=Math.max(copied,same.length)
 }
 if(copied)add('copied_month',copied)

 // Large money in counted as a sale, and the same amount out within two days, several times.
 const outs=rows.filter(r=>r.cents<0&&!r.duplicate).map(r=>({t:Date.parse(r.date),c:-r.cents,used:false}));let loops=0,looped=0
 for(const r of sales){
  if(r.cents<Math.max(P.loopMinBaht*100,usual*P.loopTimes))continue
  const t=Date.parse(r.date),hit=outs.find(o=>!o.used&&o.t>=t&&o.t<=t+2*864e5&&Math.abs(o.c-r.cents)<=r.cents*.005)
  if(hit){hit.used=true;loops++;looped+=r.cents}
 }
 if(loops>=P.loopMin&&looped>=total*P.loopShare)add('round_trip',loops)

 const sender=new Map();for(const r of sales)if(r.sender)sender.set(r.sender,(sender.get(r.sender)||0)+r.cents)
 const top=Math.max(0,...sender.values());if(sales.length>=P.minSales&&top>=total*P.senderShare)add('one_sender',Math.round(100*top/total))

 const timed=sales.filter(r=>r.time)
 if(timed.length>=P.timesMin&&new Set(timed.map(r=>r.time)).size<=Math.min(timed.length,200)*P.timesShare)add('same_times',new Set(timed.map(r=>r.time)).size)

 const bySaleMonth=new Map();for(const r of sales)bySaleMonth.set(r.date.slice(0,7),(bySaleMonth.get(r.date.slice(0,7))||0)+r.cents)
 const run=[...bySaleMonth].sort((a,b)=>a[0].localeCompare(b[0])).map(x=>x[1])
 if(run.length>=3&&run.at(-1)>=Math.max(...run.slice(0,-1))*P.jumpTimes)add('sales_jump',Math.round(run.at(-1)/Math.max(...run.slice(0,-1))))

 // Changes by the seller that make the result better: money in turned into sales, money out turned into own transfers.
 const kind=(r,id)=>CATEGORIES[id]?.kind
 const changed=rows.filter(r=>r.override!=null&&r.override!==r.suggested),better=changed.filter(r=>r.cents>0?isSale(r)&&kind(r,r.suggested)!=='sale':r.override===2)
 const gained=better.reduce((s,r)=>s+Math.abs(r.cents),0);if(gained>=total*P.changedShare)add('seller_changes',better.length)
 return out
}

// Everything together. files: [{findings}] from checkFile or checkBalances, one entry per source. Returns the worst level and one entry per code.
export function integrity(rows,{files=[],now}={}){
 const all=[...files.flatMap(f=>f.findings||[]),...checkRows(rows,{now})],by=new Map()
 for(const f of all)by.set(f.code,{code:f.code,...FINDINGS[f.code],count:(by.get(f.code)?.count||0)+(f.count||0)})
 const findings=[...by.values()].sort((a,b)=>(b.level==='stop')-(a.level==='stop'))
 return {level:findings.some(f=>f.level==='stop')?'stop':findings.length?'check':'none',findings,bankConfirmed:false}
}
