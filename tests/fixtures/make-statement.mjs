// Builds small made-up bank statement PDFs for the statement checks: a clean one and tampered copies. Fictional data only.
const money=c=>(c/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const esc=s=>String(s).replace(/[\\()]/g,m=>'\\'+m)
const pdfDate=iso=>'D:'+iso.replace(/\D/g,'').slice(0,14)+"+07'00'"

// rows: [{date,time,cents,detail}] in order. Returns a Krungsri-style layout with running balances and totals.
export function bankPages(rows,{opening=500000,perPage=10}={}){
 const pages=[],totals=[0,0];let balance=opening,page=[],y
 const head=()=>{page=[];y=780;page.push({x:25,y,s:'Date/Time'},{x:110,y,s:'Withdrawal'},{x:190,y,s:'Deposit'},{x:262,y,s:'Balance'},{x:352,y,s:'Details'});y-=24
  page.push({x:262,y,s:money(balance)},{x:322,y,s:'B/F'});y-=24;pages.push(page)}
 rows.forEach((r,i)=>{
  if(i%perPage===0)head()
  balance+=r.cents;totals[Number(r.cents>0)]+=Math.abs(r.cents)
  page.push({x:25,y,s:r.date.split('-').reverse().join('/')},{x:r.cents<0?105:190,y,s:money(Math.abs(r.cents)),row:i,amount:true},{x:262,y,s:money(balance),row:i,balance:true},{x:352,y,s:r.detail||'Payment - QR PromptPay'})
  page.push({x:25,y:y-12,s:(r.time||'09:00')+':00'},...(r.from?[{x:352,y:y-12,s:'From Acc No. : '+r.from}]:[]));y-=30
 })
 y-=10;page.push({x:25,y,s:'Total'},{x:105,y:y-14,s:money(totals[0])},{x:190,y:y-28,s:money(totals[1])})
 return pages
}
// One line per payment, no balance: "2026-09-01 QR SALE 120.00".
export function plainPages(rows,perPage=30){
 const pages=[]
 rows.forEach((r,i)=>{if(i%perPage===0)pages.push([]);const y=780-(i%perPage)*22
  pages.at(-1).push({x:40,y,s:r.date},{x:130,y,s:r.detail||'QR SALE'},{x:420,y,s:(r.cents<0?'-':'')+money(Math.abs(r.cents))})})
 return pages
}
export function makePDF(pages,{producer='Example Bank Statement Service',creator='Example Bank',created='2026-12-02T08:00:00',modified=created,note=false,update=false}={}){
 const objects=[],add=s=>objects.push(s)
 const n=pages.length,first=6
 add('<</Type/Catalog/Pages 2 0 R>>')
 add('<</Type/Pages/Count '+n+'/Kids['+pages.map((_,i)=>(first+i*2)+' 0 R').join(' ')+']>>')
 add('<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>')
 add('<</Type/Font/Subtype/Type1/BaseFont/Times-Roman>>')
 add('<</Producer('+esc(producer)+')/Creator('+esc(creator)+')/CreationDate('+pdfDate(created)+')/ModDate('+pdfDate(modified)+')>>')
 pages.forEach((items,i)=>{
  const text=items.map(t=>'BT /F'+(t.font||1)+' 9 Tf '+t.x+' '+t.y+' Td ('+esc(t.s)+') Tj ET').join('\n')
  add('<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents '+(first+i*2+1)+' 0 R'+(note&&i===0?'/Annots[<</Type/Annot/Subtype/FreeText/Rect[180 700 240 715]/Contents(9,000.00)/DA(/Helv 9 Tf)>>]':'')+'>>')
  add('<</Length '+text.length+'>>\nstream\n'+text+'\nendstream')
 })
 let out='%PDF-1.4\n';const at=[]
 objects.forEach((o,i)=>{at.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n'})
 const xref=out.length
 out+='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'+at.map(a=>String(a).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<</Size '+(objects.length+1)+'/Root 1 0 R/Info 5 0 R>>\nstartxref\n'+xref+'\n%%EOF\n'
 if(update){ // a second save that appends one changed object, as PDF editors do
  const p=out.length;out+='1 0 obj\n'+objects[0]+'\nendobj\n';const x=out.length
  out+='xref\n1 1\n'+String(p).padStart(10,'0')+' 00000 n \ntrailer\n<</Size '+(objects.length+1)+'/Root 1 0 R/Info 5 0 R/Prev '+xref+'>>\nstartxref\n'+x+'\n%%EOF\n'
 }
 return Buffer.from(out,'latin1')
}
// A made-up food stall: irregular sales every day, stock and rent. Same seed, same stall.
export function stall({months=['2026-09','2026-10','2026-11'],seed=7,base=900}={}){
 let s=seed;const rnd=()=>(s=(s*16807)%2147483647)/2147483647,rows=[]
 for(const m of months)for(let d=1;d<=28;d++){
  const day=m+'-'+String(d).padStart(2,'0'),list=[]
  for(let k=0,n=3+Math.floor(rnd()*4);k<n;k++)list.push({date:day,time:String(8+Math.floor(rnd()*8)).padStart(2,'0')+':'+String(Math.floor(rnd()*60)).padStart(2,'0'),cents:100*Math.round(30+rnd()*base/2.5),detail:'Payment - QR PromptPay',from:'xxx-x-'+(10000+Math.floor(rnd()*89999))})
  if(d%2)list.push({date:day,time:'06:'+String(10+Math.floor(rnd()*49)),cents:-100*Math.round(300+rnd()*500),detail:'Bill Payment'})
  if(d===5)list.push({date:day,time:'18:05',cents:-250000,detail:'Bill Payment'})
  rows.push(...list.sort((a,b)=>a.time.localeCompare(b.time)))
 }
 return rows
}
// Every case the browser check uploads: name → {file, want} where want is 'clean', 'check', 'stop', 'refused' or 'missed'.
export function cases(){
 const rows=stall(),pages=()=>bankPages(rows),amounts=p=>p.flat().filter(t=>t.amount)
 const edited=fn=>{const p=pages();fn(p);return p}
 const bigger=rows.map((r,i)=>r.cents>0&&i%3===0?{...r,cents:r.cents*4}:r)
 const oct=rows.filter(r=>r.date.startsWith('2026-10'))
 const copied=[...rows.filter(r=>r.date<'2026-10'),...oct,...oct.map(r=>({...r,date:r.date.replace('-10-','-11-')}))]
 const loops=rows.flatMap((r,i)=>i%40===9?[r,{date:r.date,time:r.time,cents:900000,detail:'Payment - QR PromptPay',from:'xxx-x-55555'},{date:r.date,time:r.time,cents:-900000,detail:'Bill Payment'}]:[r])
 return {
  'clean bank statement':{file:makePDF(pages()),want:'clean'},
  'one amount changed':{file:makePDF(edited(p=>{amounts(p)[4].s='9,999.00'})),want:'refused'},
  'one payment deleted':{file:makePDF(edited(p=>{p[0].splice(p[0].findIndex(t=>t.row===2)-1,4)})),want:'refused'},
  'total changed':{file:makePDF(edited(p=>{p.at(-1).at(-1).s='999,999.00'})),want:'refused'},
  'edited in a PDF editor':{file:makePDF(pages(),{producer:'iLovePDF',modified:'2026-12-20T21:00:00'}),want:'check'},
  'made in a spreadsheet':{file:makePDF(pages(),{producer:'Microsoft: Print To PDF',creator:'Microsoft Excel'}),want:'check'},
  'saved again after it was made':{file:makePDF(pages(),{update:true,modified:'2026-12-20T21:00:00'}),want:'check'},
  'text box placed on top':{file:makePDF(pages(),{note:true}),want:'check'},
  'numbers in another font':{file:makePDF(edited(p=>{for(const i of [3,9,20])amounts(p)[i].font=2})),want:'check'},
  'number typed over a number':{file:makePDF(edited(p=>{const a=amounts(p)[5];p[0].push({x:a.x+2,y:a.y,s:a.s.replace(/\d/,'8')})})),want:'check|refused'},
  'payments after the file was made':{file:makePDF(pages(),{created:'2026-10-02T08:00:00'}),want:'stop'},
  'payments in the future':{file:makePDF(bankPages(stall({months:['2030-01','2030-02','2030-03']})),{created:'2026-12-02T08:00:00'}),want:'stop'},
  'one month copied into the next':{file:makePDF(bankPages(copied)),want:'check'},
  'same money in and out again':{file:makePDF(bankPages(loops)),want:'check'},
  'unknown layout with no balance':{file:makePDF(plainPages(rows)),want:'check'},
  'careful forgery, all balances redone':{file:makePDF(bankPages(bigger)),want:'missed'}
 }
}
