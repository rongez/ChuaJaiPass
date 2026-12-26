// ChuaJai Pass client page: upload PDF statements, see income, score, loan estimate and charts,
// and fix the payments the model was not sure about with one tap (everything updates live).
// Shows no model internals (versions, confidence, reason codes). Everything runs in this browser.
import {readPDF} from '../../lab/pdf.mjs'
import {ingest} from '../../src/ingest/index.mjs'
import {classify,label,labels,thaiLabels} from '../../src/domain/classifier.mjs'
import {learnShop,checkShop,BUSINESSES} from '../../src/domain/shop.mjs'
import {report} from '../../src/service/report.mjs'
import {drawCashflow} from '../../pass/charts.mjs'
import {decisionRecord} from '../../src/governance/audit.mjs'
import {checkFile} from '../../src/domain/integrity.mjs'
import {evidence,handoff} from '../../src/domain/evidence.mjs'

const $=id=>document.getElementById(id)
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
let lang='en',rows=[],skipped=0,shown=6,consentAt=null
const files=new Map(),senders=new Map(),hashes=new Set()

const TEXT={
 en:{eyebrow:'For fresh-market sellers',title:'Your bank statement, turned into a loan you can afford',
  lead:'Add your PDF bank statements. In a minute you see what your stall earns, how much you could borrow, at what rate, and the repayment plan that fits your sales.',
  p1:'Stays on this device: nothing is sent to a lender',p2:'Free and takes about two minutes',p3:'You stay in control of every category',
  addTitle:'Add your statements',drop:'Choose PDF files or drop them here',dropHint:'One file per month works best. Three months or more for a loan estimate.',
  pwTitle:'My PDF has a password',pwPlaceholder:'PDF password',consent:'I agree to have my statements analysed on this device.',analyse:'See my results',restart:'Start over',
  sMonthly:'Typical monthly sales',sKept:'Money kept per month',sCosts:'Stock and running costs',sOther:'Other money in (not sales)',
  offerEyebrow:'Your loan estimate',rate:'Interest rate',disclaimer:'This is an estimate from your statement, not a loan approval. Only a lender decides the amount, the rate and the plan. Rates shown use the effective (reducing-balance) method and stay within the Bank of Thailand\'s 25% a year ceiling for personal loans.',
  reviewEyebrow:'Help us get it right',reviewText:'We weren\'t sure about these payments. Tap the right category: your results update straight away.',keepAll:'They\'re all correct',more:'Show more',hint:name=>'AI hint: '+name+'? Tap to confirm.',
  outEyebrow:'Money going out',outTitle:'Your biggest payments out',outText:'These lower the money you have left. Mark a payment only if it went to another account of your own. Your results update straight away.',outOwn:'My own transfer',outUndo:'Undo',outMarked:'Marked as your own transfer',claims:(n,a)=>'The seller marked '+n+(n===1?' payment':' payments')+' out ('+a+') as own transfers. A lender should check this.',
  shopEyebrow:'One quick check',shopTitle:'Is this your shop?',shopText:'We filled this in from your statement. Tap what you sell and fix anything that is wrong.',shopSell:'What do you sell?',shopOpen:'Open from',shopClose:'to',shopUsual:'Usual sale (baht)',shopOk:'Yes, show my results',notSure:'Not sure',
  business:{food:'Cooked food',fresh:'Fresh produce',drinks:'Drinks and desserts',goods:'Clothes and goods',service:'Services',other:'Something else'},
  groupTitle:(n,a,b)=>n+' payments look like normal sales: '+a+' to '+b+', while your shop is open.',groupAsk:'Are they all from customers?',groupYes:'Yes, all sales',groupShow:'Show me each one',
  chartsEyebrow:'Cash flow',chartsTitle:'Where your money comes from and goes',nextTitle:'To show this to a lender',
  verify:'I checked my statements: the dates and categories are right and nothing is missing.',print:'Save my income pass (PDF)',addMore:'Add another statement',
  foot:'ChuaJai Pass reads your statements on this device. Nothing is shared unless you save and send your income pass yourself. Estimates only; a lender makes every lending decision.',
  reading:'Reading…',lines:n=>n+' payments',failed:'Could not read this file',dup:'Already added',tooBig:'File is over 8 MB',password:'Needs the right password',balance:'The balances in this file do not add up. Download it again from your bank.',
  intEyebrow:'Statement check',intLimit:'This check looks for signs of editing. It cannot prove that a statement is genuine; only the bank can confirm that.',
  intTitle:{none:'No signs of editing found',check:'A lender will need to see the bank\'s original',stop:'This statement cannot be used'},
  intText:{none:'The file and payments look consistent.',check:'This can happen with a genuine statement too. For the best result, upload the file exactly as your bank sent it.',stop:'Something here cannot be right in a genuine statement. Download a new copy from your bank and start over.'},
  review:n=>n?n+(n===1?' payment to check':' payments to check'):'All payments checked',allDone:'Everything is categorised. Thank you!',
  upTo:'Up to ',perYear:'a year',ceiling:'Legal ceiling 25% a year',noOffer:'No loan estimate yet',
  months:n=>n+(n===1?' month':' months')+' of statements',
  plan:{daily:'Daily',weekly:'Weekly',monthly:'Monthly'},per:{daily:'a day',weekly:'a week',monthly:'a month'},
  forN:(n,f)=>'for '+n+' '+({daily:'days',weekly:'weeks',monthly:'months'})[f],interest:'Total interest ',best:'Best for you',
  limited:{affordability:'Sized so repayments stay within half of the money you keep.',sales:'Limited to one and a half months of sales.',legal:'Capped at ฿100,000, the nano-finance limit per borrower.',
   existing_debt:'Lowered because you already repay other loans: all your loan payments stay within half of what you keep.',stress:'Lowered so you could still pay in a month when sales drop 20%.'},
  checks:{debt:'Loans you already repay',debtOf:'of sales (limit 30%)',total:'All loan payments with this one',totalOf:'of money kept (limit 50%)',stress:'If sales drop 20% in a month',pass:'Still payable',fail:'Too tight'},
  short:'Fewer than three months of statements, so the estimate is halved. Add more months for a fuller estimate.',
  status:{NOT_READY:'Almost there',READY:'Ready to show a lender',RESIZE:'Ready, with a smaller amount',MANUAL_REVIEW:'A lender will look at this with you',DECLINE:'Not ready yet'},
  statusText:{NOT_READY:'Finish the steps below and your income pass is ready to share.',READY:'Your statements show steady income. Save your income pass and take it to a lender.',
   RESIZE:'Your income supports a loan, but a smaller one than the payment you asked about.',MANUAL_REVIEW:'Something in your statements needs a person to look at, such as a sudden drop in sales.',
   DECLINE:'Your statements don\'t yet show enough steady income. Keep selling through your account and try again next month.'},
  band:{1:'Very strong',2:'Strong',3:'Fair',4:'Building',5:'Early'},scoreOf:'Income score',
  steps:{review:n=>'Choose a category for '+n+' payment'+(n===1?'':'s')+' above.',history:'Add statements for at least three months in a row.',verify:'Tick the box below once you have checked everything.',
   skipped:n=>n+' lines in your PDF could not be read. Check them against your statement.',none:'Everything is ready. Save your income pass below.'},
  record:(id,at)=>'Income pass record '+id+' · consent given '+at+' on this device',
  sale:'Sale'},
 th:{eyebrow:'สำหรับพ่อค้าแม่ค้าตลาดสด',title:'เปลี่ยนรายการเดินบัญชี เป็นวงเงินกู้ที่ผ่อนไหว',
  lead:'ใส่ไฟล์ PDF รายการเดินบัญชีของคุณ ภายในหนึ่งนาทีคุณจะเห็นรายได้ของร้าน วงเงินที่อาจกู้ได้ อัตราดอกเบี้ย และแผนผ่อนที่เหมาะกับยอดขาย',
  p1:'ข้อมูลอยู่ในเครื่องนี้เท่านั้น ไม่ส่งให้ผู้ให้กู้',p2:'ฟรี ใช้เวลาประมาณสองนาที',p3:'คุณกำหนดหมวดของทุกรายการได้เอง',
  addTitle:'เพิ่มรายการเดินบัญชี',drop:'เลือกไฟล์ PDF หรือลากมาวางที่นี่',dropHint:'เดือนละหนึ่งไฟล์จะดีที่สุด ต้องมีอย่างน้อยสามเดือนเพื่อประเมินวงเงินกู้',
  pwTitle:'ไฟล์ PDF มีรหัสผ่าน',pwPlaceholder:'รหัสผ่าน PDF',consent:'ฉันยินยอมให้วิเคราะห์รายการเดินบัญชีบนเครื่องนี้',analyse:'ดูผลลัพธ์',restart:'เริ่มใหม่',
  sMonthly:'ยอดขายต่อเดือนโดยทั่วไป',sKept:'เงินที่เหลือต่อเดือน',sCosts:'ค่าสินค้าและค่าใช้จ่ายร้าน',sOther:'เงินเข้าอื่น (ไม่ใช่ยอดขาย)',
  offerEyebrow:'ประมาณการวงเงินกู้ของคุณ',rate:'อัตราดอกเบี้ย',disclaimer:'นี่เป็นการประมาณการจากรายการเดินบัญชี ไม่ใช่การอนุมัติสินเชื่อ ผู้ให้กู้เป็นผู้ตัดสินวงเงิน อัตราดอกเบี้ย และแผนผ่อนเท่านั้น อัตราที่แสดงคิดแบบลดต้นลดดอก (effective rate) และไม่เกินเพดาน 25% ต่อปีของสินเชื่อส่วนบุคคลตามที่ธนาคารแห่งประเทศไทยกำหนด',
  reviewEyebrow:'ช่วยเราให้แม่นยำขึ้น',reviewText:'เราไม่แน่ใจรายการเหล่านี้ แตะหมวดที่ถูกต้อง ผลลัพธ์จะอัปเดตทันที',keepAll:'ถูกต้องทั้งหมด',hint:name=>'AI แนะนำ: '+name+'? แตะเพื่อยืนยัน',
  outEyebrow:'เงินออก',outTitle:'รายการเงินออกที่ใหญ่ที่สุด',outText:'รายการเหล่านี้ทำให้เงินที่เหลือลดลง ทำเครื่องหมายเฉพาะรายการที่โอนไปบัญชีอื่นของคุณเอง ผลลัพธ์จะอัปเดตทันที',outOwn:'โอนเข้าบัญชีตัวเอง',outUndo:'ยกเลิก',outMarked:'ทำเครื่องหมายว่าโอนเข้าบัญชีตัวเองแล้ว',claims:(n,a)=>'ผู้ขายระบุว่าเงินออก '+n+' รายการ ('+a+') เป็นการโอนเข้าบัญชีตัวเอง ผู้ให้กู้ควรตรวจสอบ',
  shopEyebrow:'ตรวจสอบสั้น ๆ',shopTitle:'นี่คือร้านของคุณใช่ไหม',shopText:'เรากรอกให้จากรายการเดินบัญชีแล้ว แตะประเภทสินค้า และแก้ไขหากไม่ถูกต้อง',shopSell:'คุณขายอะไร',shopOpen:'เปิดตั้งแต่',shopClose:'ถึง',shopUsual:'ยอดขายปกติต่อครั้ง (บาท)',shopOk:'ใช่ ดูผลลัพธ์',notSure:'ไม่แน่ใจ',
  business:{food:'อาหารปรุงสุก',fresh:'ของสด',drinks:'เครื่องดื่มและขนม',goods:'เสื้อผ้าและของใช้',service:'บริการ',other:'อื่น ๆ'},
  groupTitle:(n,a,b)=>n+' รายการดูเป็นยอดขายปกติ: '+a+' ถึง '+b+' ในเวลาเปิดร้าน',groupAsk:'ทั้งหมดมาจากลูกค้าใช่ไหม',groupYes:'ใช่ ยอดขายทั้งหมด',groupShow:'ดูทีละรายการ',more:'ดูเพิ่มเติม',
  chartsEyebrow:'กระแสเงินสด',chartsTitle:'เงินของคุณมาจากไหนและไปที่ไหน',nextTitle:'ก่อนนำไปให้ผู้ให้กู้ดู',
  verify:'ฉันตรวจสอบแล้ว วันที่และหมวดถูกต้อง และไม่มีรายการขาดหาย',print:'บันทึกใบรับรองรายได้ (PDF)',addMore:'เพิ่มรายการเดินบัญชี',
  foot:'ChuaJai Pass อ่านรายการเดินบัญชีบนเครื่องนี้ ไม่มีการแชร์ข้อมูลเว้นแต่คุณบันทึกและส่งใบรับรองรายได้เอง ตัวเลขทั้งหมดเป็นการประมาณการ ผู้ให้กู้เป็นผู้ตัดสินใจเรื่องสินเชื่อ',
  reading:'กำลังอ่าน…',lines:n=>n+' รายการ',failed:'อ่านไฟล์นี้ไม่ได้',dup:'เพิ่มไฟล์นี้แล้ว',tooBig:'ไฟล์ใหญ่เกิน 8 MB',password:'ต้องใช้รหัสผ่านที่ถูกต้อง',balance:'ยอดคงเหลือในไฟล์นี้ไม่ตรงกัน โปรดดาวน์โหลดใหม่จากธนาคาร',
  intEyebrow:'ตรวจรายการเดินบัญชี',intLimit:'การตรวจนี้หาร่องรอยการแก้ไขเท่านั้น ไม่สามารถยืนยันว่าเอกสารเป็นของจริง มีเพียงธนาคารที่ยืนยันได้',
  intTitle:{none:'ไม่พบร่องรอยการแก้ไข',check:'ผู้ให้กู้ต้องขอดูต้นฉบับจากธนาคาร',stop:'ใช้รายการเดินบัญชีนี้ไม่ได้'},
  intText:{none:'ไฟล์และรายการต่าง ๆ สอดคล้องกัน',check:'เอกสารจริงก็อาจพบกรณีนี้ได้ เพื่อผลที่ดีที่สุด โปรดอัปโหลดไฟล์ตามที่ได้รับจากธนาคารโดยไม่แก้ไข',stop:'มีบางอย่างที่เป็นไปไม่ได้ในเอกสารจริง โปรดดาวน์โหลดไฟล์ใหม่จากธนาคารแล้วเริ่มใหม่'},
  review:n=>n?'ตรวจสอบ '+n+' รายการ':'ตรวจสอบครบทุกรายการแล้ว',allDone:'จัดหมวดครบแล้ว ขอบคุณ!',
  upTo:'สูงสุด ',perYear:'ต่อปี',ceiling:'เพดานตามกฎหมาย 25% ต่อปี',noOffer:'ยังประเมินวงเงินกู้ไม่ได้',
  months:n=>'รายการเดินบัญชี '+n+' เดือน',
  plan:{daily:'รายวัน',weekly:'รายสัปดาห์',monthly:'รายเดือน'},per:{daily:'ต่อวัน',weekly:'ต่อสัปดาห์',monthly:'ต่อเดือน'},
  forN:(n,f)=>n+' '+({daily:'วัน',weekly:'สัปดาห์',monthly:'เดือน'})[f],interest:'ดอกเบี้ยรวม ',best:'เหมาะกับคุณที่สุด',
  limited:{affordability:'คำนวณให้ค่างวดไม่เกินครึ่งหนึ่งของเงินที่เหลือ',sales:'จำกัดไม่เกินยอดขายหนึ่งเดือนครึ่ง',legal:'สูงสุด 100,000 บาท ตามเพดานสินเชื่อนาโนไฟแนนซ์ต่อราย',
   existing_debt:'ลดวงเงินลงเพราะคุณมีหนี้เดิมที่ผ่อนอยู่ ค่างวดหนี้ทั้งหมดรวมกันไม่เกินครึ่งหนึ่งของเงินที่เหลือ',stress:'ลดวงเงินลงเพื่อให้ยังผ่อนไหวแม้ยอดขายลดลง 20% ในเดือนใดเดือนหนึ่ง'},
  checks:{debt:'หนี้เดิมที่ผ่อนอยู่',debtOf:'ของยอดขาย (ไม่เกิน 30%)',total:'ค่างวดหนี้ทั้งหมดรวมสินเชื่อนี้',totalOf:'ของเงินที่เหลือ (ไม่เกิน 50%)',stress:'ถ้ายอดขายลดลง 20% ในหนึ่งเดือน',pass:'ยังผ่อนไหว',fail:'ตึงเกินไป'},
  short:'มีรายการเดินบัญชีไม่ถึงสามเดือน วงเงินจึงลดลงครึ่งหนึ่ง เพิ่มเดือนเพื่อประเมินเต็มวงเงิน',
  status:{NOT_READY:'ใกล้เสร็จแล้ว',READY:'พร้อมนำไปให้ผู้ให้กู้ดู',RESIZE:'พร้อม แต่ควรลดวงเงิน',MANUAL_REVIEW:'ผู้ให้กู้จะพิจารณาร่วมกับคุณ',DECLINE:'ยังไม่พร้อม'},
  statusText:{NOT_READY:'ทำขั้นตอนด้านล่างให้ครบ ใบรับรองรายได้ก็พร้อมใช้',READY:'รายการเดินบัญชีแสดงรายได้สม่ำเสมอ บันทึกใบรับรองรายได้แล้วนำไปให้ผู้ให้กู้',
   RESIZE:'รายได้รองรับการกู้ได้ แต่ในวงเงินที่น้อยลง',MANUAL_REVIEW:'มีบางอย่างที่ควรให้เจ้าหน้าที่ดู เช่น ยอดขายลดลงกะทันหัน',
   DECLINE:'รายการเดินบัญชียังไม่แสดงรายได้ที่สม่ำเสมอพอ ขายผ่านบัญชีต่อไปแล้วลองใหม่เดือนหน้า'},
  band:{1:'แข็งแรงมาก',2:'แข็งแรง',3:'พอใช้',4:'กำลังสร้าง',5:'เริ่มต้น'},scoreOf:'คะแนนรายได้',
  steps:{review:n=>'เลือกหมวดให้ '+n+' รายการด้านบน',history:'เพิ่มรายการเดินบัญชีอย่างน้อยสามเดือนติดต่อกัน',verify:'ติ๊กช่องด้านล่างเมื่อตรวจสอบครบแล้ว',
   skipped:n=>'มี '+n+' บรรทัดใน PDF ที่อ่านไม่ได้ โปรดเทียบกับรายการเดินบัญชี',none:'ทุกอย่างพร้อมแล้ว บันทึกใบรับรองรายได้ด้านล่าง'},
  record:(id,at)=>'เลขที่ใบรับรองรายได้ '+id+' · ให้ความยินยอมเมื่อ '+at+' บนเครื่องนี้',
  sale:'ยอดขาย'}
}
const T=()=>TEXT[lang]
const baht=c=>(Math.round(c/100)<0?'−':'')+'฿'+Math.abs(Math.round(c/100)).toLocaleString('en-US')
const bahtExact=c=>'฿'+(c/100).toLocaleString('en-US',{maximumFractionDigits:0})
// Category buttons, in the order a seller thinks of them.
const CHOICES={in:[1,10,11,12,13,14,15,2,3,7],out:[4,16,17,18,19,20,21,22,23,24,6,5,2,3,7]}
const catName=id=>lang==='th'?(id===1?T().sale:thaiLabels[id]):(id===1?T().sale:labels[id])

function localize(){
 document.documentElement.lang=lang
 $('lang').textContent=lang==='en'?'ไทย':'English'
 for(const e of document.querySelectorAll('[data-t]')){const v=T()[e.dataset.t];if(typeof v==='string')e.textContent=v}
 for(const e of document.querySelectorAll('[data-tp]'))e.placeholder=T()[e.dataset.tp]
 listFiles();if(!$('shop').hidden)drawShop();if(!$('results').hidden)render()
}
$('lang').onclick=()=>{lang=lang==='en'?'th':'en';localize()}
$('restart').onclick=()=>location.reload()

// ---------- upload ----------
function listFiles(){
 $('fileList').replaceChildren(...[...files.values()].map(f=>{const li=el('li',null,f.bad?'bad':'');li.append(el('span',f.name),el('span',f.bad?T()[f.bad]:f.count==null?T().reading:T().lines(f.count)));return li}))
 $('analyse').disabled=!$('consent').checked||!rows.length
}
async function add(list){
 $('error').textContent=''
 for(const file of list){
  const id=crypto.randomUUID()
  files.set(id,{name:file.name});listFiles()
  try{
   if(file.size>8388608)throw Object.assign(Error(),{key:'tooBig'})
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))).join('-')
   if(hashes.has(hash))throw Object.assign(Error(),{key:'dup'})
   const parsed=await readPDF(file,$('password').value)
   const {rows:accepted,rejected}=ingest('pdf',parsed.rows,{account:'A',existing:rows,senders})
   hashes.add(hash);rows.push(...accepted);skipped+=(parsed.skipped||0)+rejected.length
   files.set(id,{name:file.name,count:accepted.length,findings:parsed.file?checkFile(parsed.file,accepted):[]})
  }catch(e){files.set(id,{name:file.name,file,bad:e.key||(/password/i.test(e.message||e.name||'')?'password':'failed')})}
  listFiles()
 }
}
$('file').onchange=()=>{add([...$('file').files]);$('file').value=''}
// A password typed after choosing the file opens the locked files straight away.
$('password').onchange=()=>{const locked=[...files].filter(([,f])=>f.bad==='password');for(const [id] of locked)files.delete(id);add(locked.map(([,f])=>f.file))}
const drop=$('drop')
drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')}
drop.ondragleave=()=>drop.classList.remove('over')
drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');add([...e.dataTransfer.files].filter(f=>/\.pdf$/i.test(f.name)))}
$('consent').onchange=()=>{consentAt=$('consent').checked?new Date().toISOString():null;listFiles()}
// ---------- shop: three details, two already filled in from the statement ----------
let shop=null,business=null,groupOpen=false
const hourName=h=>String(h).padStart(2,'0')+':00'
function drawShop(){
 $('shopType').replaceChildren(...BUSINESSES.map(k=>{const b=el('button',T().business[k],'chip'+(k===business?' guess':''));b.type='button';b.setAttribute('aria-pressed',k===business);b.onclick=()=>{business=k;drawShop()};return b}))
 for(const id of ['shopFrom','shopTo']){
  const v=$(id).value;$(id).replaceChildren(...['',...Array(24).keys()].map(h=>{const o=el('option',h===''?T().notSure:hourName(h));o.value=h;return o}));$(id).value=v
 }
 $('shopOk').disabled=!business
}
function showShop(){
 const s=shop||learnShop(rows)
 drawShop();$('shopFrom').value=s.open??'';$('shopTo').value=s.close??'';$('shopUsualSale').value=s.usual||''
 $('welcome').hidden=true;$('shop').hidden=false;$('restart').hidden=false;window.scrollTo({top:0})
}
$('shopForm').onsubmit=e=>{
 e.preventDefault()
 const hour=id=>$(id).value===''?null:Number($(id).value),open=hour('shopFrom'),close=hour('shopTo')
 shop=checkShop({business,open:close===null?null:open,close:open===null?null:close,usual:Number($('shopUsualSale').value)})
 showResults()
}
function showResults(){
 rows.sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')))
 classify(rows,new Set(),shop)
 $('welcome').hidden=true;$('shop').hidden=true;$('results').hidden=false;$('restart').hidden=false
 render();window.scrollTo({top:0})
}
$('analyse').onclick=showShop
// For tests and other front ends (for example a LINE LIFF page) that already hold contract rows.
export function load(contractRows,{skippedLines=0,language,shopDetails=null}={}){
 rows=[...contractRows];skipped=skippedLines;shop=shopDetails&&checkShop(shopDetails)
 if(language)lang=language==='th'?'th':'en'
 localize();showResults()
}
$('addMore').onclick=()=>{$('results').hidden=true;$('welcome').hidden=false;window.scrollTo({top:0})}
$('verified').onchange=render
// The printed pass carries a tamper-evident record ID and when the seller gave consent.
$('print').onclick=async()=>{
 const verified=$('verified').checked,s=evidence(rows,skipped),x=report(rows,{skipped,verified,files:[...files.values()]})
 const rec=await decisionRecord(rows,s,handoff(s,skipped,verified),{skipped,verified,source:'client-upload',outcome:x.decision,consent:{given:true,at:consentAt||new Date().toISOString()}})
 $('record').textContent=T().record(rec.id,new Date(rec.consent.at).toLocaleString(lang==='th'?'th-TH':'en-GB'))+(shop?' · '+T().business[shop.business]+(shop.open!==null?' · '+hourName(shop.open)+'–'+hourName(shop.close):'')+' · '+T().shopUsual+' '+shop.usual:'')
 window.print()
}

// ---------- results ----------
function render(){
 const r=report(rows,{skipped,verified:$('verified').checked,files:[...files.values()]})
 const {summary,composite,decision,offer}=r,t=T()
 const months=summary.months
 $('period').textContent=months.length?months[0].key+' – '+months.at(-1).key+' · '+t.months(months.length):''
 $('status').textContent=t.status[decision.decision]||''
 $('statusText').textContent=t.statusText[decision.decision]||''
 const score=composite.available?composite.score:null
 $('score').textContent=score??'–'
 $('scoreLabel').textContent=t.scoreOf+(composite.band?' · '+t.band[composite.band]:'')
 const ring=$('ringValue'),c=2*Math.PI*50
 ring.setAttribute('stroke-dasharray',c.toFixed(1));ring.setAttribute('stroke-dashoffset',(c*(1-(score??0)/100)).toFixed(1))
 ring.classList.toggle('low',score!=null&&score<55)
 const avg=k=>months.length?months.reduce((s,m)=>s+m[k],0)/months.length:0
 $('sSales').textContent=baht((offer.typicalMonth??offer.figures)?.sales??avg('sales'))
 $('sKept').textContent=baht((offer.typicalMonth??offer.figures)?.kept??avg('kept'))
 $('sCosts').textContent=baht(avg('cost'))
 $('sOther').textContent=baht(avg('income'))
 renderOffer(offer)
 renderOut(offer)
 renderIntegrity(r.integrity)
 renderQueue(r.review)
 drawCashflow($('charts'),rows,{lang})
 const steps=[]
 if(r.review.length)steps.push(t.steps.review(r.review.length))
 if(!summary.history)steps.push(t.steps.history)
 if(skipped)steps.push(t.steps.skipped(skipped))
 if(!$('verified').checked)steps.push(t.steps.verify)
 if(!steps.length)steps.push(t.steps.none)
 $('nextSteps').replaceChildren(...steps.map(s=>el('li',s)))
}
function renderOffer(o){
 const t=T()
 document.querySelector('.offer .rate').hidden=!o.available
 $('plans').replaceChildren();$('why').replaceChildren();$('checks').replaceChildren()
 if(!o.available){
  $('offerAmount').textContent=t.noOffer;$('offerSub').textContent=((lang==='th'?o.whyTh:o.why)||[]).join(' ')
  $('offerRate').textContent='–';$('rateNote').textContent='';return
 }
 $('offerAmount').textContent=t.upTo+bahtExact(o.amount)
 $('offerSub').textContent=[t.limited[o.limitedBy],o.shortHistory?t.short:''].filter(Boolean).join(' ')
 $('offerRate').textContent=(o.apr*100).toFixed(0)+'% '+t.perYear
 $('rateNote').textContent=t.ceiling
 const order=[...o.plans].sort((a,b)=>(b.recommended-a.recommended))
 for(const p of order){
  const card=el('div',null,'plan'+(p.recommended?' recommended':'')+(p.comfortable?'':' tight'))
  if(p.recommended)card.append(el('span',t.best,'badge'))
  card.append(el('small',t.plan[p.frequency]+' · '+t.forN(p.periods,p.frequency)),el('b',baht(p.installment)+' '+t.per[p.frequency]),el('small',t.interest+baht(p.interest)))
  $('plans').append(card)
 }
 for(const line of (lang==='th'?o.whyTh:o.why))$('why').append(el('p',line))
 const c=o.checks,pct=v=>Math.round(v*100)+'%'
 const check=(title,value,detail,ok=true)=>{const li=el('li',null,ok?'':'fail');li.append(el('small',title),el('b',value),el('small',detail));return li}
 if(c)$('checks').append(check(t.checks.debt,pct(c.existingDebtShare),t.checks.debtOf),
  check(t.checks.total,pct(c.totalDebtShareOfKept),t.checks.totalOf,c.totalDebtShareOfKept<=c.maxTotalDebtShare+0.005),
  check(t.checks.stress,c.passesStress?t.checks.pass:t.checks.fail,'',c.passesStress))
}
// The largest payments out, shown when there is no estimate, so the seller can mark transfers to their own accounts.
// Marked payments stay in the list (with Undo) and are stated on the printed pass, because only the seller vouches for them.
let outShown=5
const markedOwn=r=>r.cents<0&&r.override===2&&r.suggested!==2
function renderOut(o){
 const t=T(),marked=rows.filter(markedOwn)
 const list=rows.filter(r=>r.cents<0&&label(r)!==9&&(label(r)!==2||markedOwn(r))).sort((a,b)=>a.cents-b.cents)
 $('outSection').hidden=!list.length||!((!o.available&&o.reason!=='no_sales')||marked.length)
 $('claims').hidden=!marked.length
 $('claims').textContent=marked.length?t.claims(marked.length,bahtExact(-marked.reduce((s,r)=>s+r.cents,0))):''
 $('outList').replaceChildren(...list.slice(0,outShown).map(r=>{
  const own=markedOwn(r),li=el('li',null,own?'marked':''),text=el('div'),b=el('button',own?t.outUndo:t.outOwn,'chip');b.type='button'
  text.append(el('b','−'+bahtExact(-r.cents)),el('span',r.date+(r.time?' '+r.time.slice(0,5):'')+' · '+r.masked),el('small',own?t.outMarked:catName(label(r)),'muted'))
  b.onclick=()=>{
   if(own){r.override=r.before?.override;r.checked=r.before?.checked}
   else{r.before={override:r.override,checked:r.checked};r.override=2;r.checked=true}
   render()
  }
  li.append(text,b);return li
 }))
 $('outMore').hidden=list.length<=outShown
}
function renderIntegrity(c){
 const t=T()
 $('intTitle').textContent=t.intTitle[c.level];$('intText').textContent=t.intText[c.level]
 $('intList').replaceChildren(...c.findings.map(f=>{const li=el('li');li.append(el('span',f[lang]));return li}))
}
$('outMore').onclick=()=>{outShown+=10;render()}
// Optional hint from a language model on this computer (off by default, see src/server/suggest.mjs).
// It only marks a choice. The seller still has to tap, and "They're all correct" leaves hinted payments open.
let hints=false
fetch('/suggest').then(r=>r.ok?r.json():{}).then(x=>{hints=x.on===true;if(hints&&!$('results').hidden)render()}).catch(()=>{})
const differs=r=>r.hint!=null&&r.hint!==label(r)&&!(r.hint===1&&label(r)===0)
async function askHints(list){
 for(const r of list){
  if(r.hint!==undefined||r.checked)continue
  r.hint=null
  try{
   const a=await fetch('/suggest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cents:r.cents,text:r.masked,time:(r.time||'').slice(0,5),typical:r.typical||0})})
   if(a.ok)r.hint=(await a.json()).id
  }catch{}
  if(differs(r)&&!r.checked)render()
 }
}
// Payments that fit the shop's hours and usual sale: one question instead of many.
function groupCard(list){
 const t=T(),c=list.map(r=>r.cents),item=el('article',null,'item group'),actions=el('div',null,'chips')
 const yes=el('button',t.groupYes,'chip guess'),show=el('button',t.groupShow,'chip')
 yes.type=show.type='button'
 yes.onclick=()=>{for(const r of list)r.checked=true;render()}
 show.onclick=()=>{groupOpen=true;render()}
 actions.append(yes,show);item.append(el('b',t.groupTitle(list.length,bahtExact(Math.min(...c)),bahtExact(Math.max(...c)))),el('span',t.groupAsk),actions)
 return item
}
function renderQueue(list){
 const t=T()
 $('reviewTitle').textContent=t.review(list.length)
 $('keepAll').hidden=!list.length
 $('queue').replaceChildren()
 if(!list.length){$('queue').append(el('div',t.allDone,'empty'));$('more').hidden=true;return}
 const group=groupOpen?[]:list.filter(r=>r.fits&&!differs(r)),single=group.length>1?list.filter(r=>!group.includes(r)):list
 if(group.length>1)$('queue').append(groupCard(group))
 for(const r of single.slice(0,shown)){
  const item=el('article',null,'item'),head=el('header')
  head.append(el('span',r.date+(r.time?' '+r.time:'')+' · '+r.masked),el('b',(r.cents>0?'+':'−')+bahtExact(Math.abs(r.cents)),r.cents>0?'in':'out'))
  const chips=el('div',null,'chips')
  const choices=CHOICES[r.cents>0?'in':'out']
  for(const id of differs(r)&&!choices.includes(r.hint)?[...choices,r.hint]:choices){
   const b=el('button',catName(id),'chip'+((id===label(r)||(id===1&&label(r)===0))?' guess':''));b.type='button'
   b.onclick=()=>{r.override=id===r.suggested?undefined:(id===1&&r.suggested===0?undefined:id);r.checked=true;item.classList.add('done');setTimeout(()=>{render();for(const x of document.querySelectorAll('.offer,.statusBar,.stats .stat'))x.classList.add('flash');setTimeout(()=>document.querySelectorAll('.flash').forEach(x=>x.classList.remove('flash')),900)},220)}
   chips.append(b)
  }
  item.append(head);if(r.note)item.append(el('small',lang==='th'?r.thai:r.reason,'muted'));if(differs(r))item.append(el('small',t.hint(catName(r.hint)),'hint'))
  item.append(chips);$('queue').append(item)
 }
 $('more').hidden=single.length<=shown
 if(hints)askHints(single.slice(0,shown))
}
$('more').onclick=()=>{shown+=6;render()}
$('keepAll').onclick=()=>{for(const r of report(rows,{skipped}).review)if(!differs(r))r.checked=true;render()}
localize()
