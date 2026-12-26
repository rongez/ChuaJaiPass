import {describe,it} from 'node:test'
import assert from 'node:assert/strict'
import {integrity,checkFile,checkRows,checkBalances,byteFacts,pageFacts,pdfTime,FINDINGS} from '../../src/domain/integrity.mjs'
import {classify} from '../../src/domain/classifier.mjs'
import {ingest} from '../../src/ingest/index.mjs'
import {report} from '../../src/service/report.mjs'
import {assessPayload} from '../../src/server/api.mjs'
import {krungsri} from '../../lab/analysis.mjs'
import {stall,bankPages,makePDF,cases} from '../fixtures/make-statement.mjs'

const now=new Date('2026-12-26T05:00:00Z')
const rowsOf=list=>{const x=list.map(r=>({date:r.date,time:r.time,cents:r.cents,masked:r.cents>0?'QR PROMPTPAY IN':'BILL PAYMENT OUT',account:'A',channel:'PP',source:'pdf',sender:r.sender}));classify(x);return x}
const codes=list=>checkRows(rowsOf(list),{now}).map(f=>f.code)
const good={producer:'Example Bank',creator:'Example Bank',created:"D:20261202080000+07'00'",modified:"D:20261202080000+07'00'",revisions:1,signed:false,overlays:0,overlaps:0,oddFonts:0,hasBalance:true}
const file=(x,rows=[])=>checkFile({...good,...x},rows).map(f=>f.code)
const cells=pages=>pages.map(p=>{const by=new Map();for(const t of p){if(!by.has(t.y))by.set(t.y,[]);by.get(t.y).push({str:t.s,width:t.s.length*4.5,fontName:'F'+(t.font||1),transform:[1,0,0,1,t.x,t.y]})}return [...by.values()]})

describe('statement checks: the file',()=>{
 it('finds nothing in a file as the bank made it',()=>assert.deepEqual(file({},stall()),[]))
 it('marks editing and office programs but not bank report generators',()=>{
  for(const producer of ['iLovePDF','Microsoft: Print To PDF','LibreOffice 24.2','Canva','Adobe Acrobat Pro'])assert.deepEqual(file({producer}),['editor'],producer)
  for(const producer of ['Microsoft Reporting Services PDF Rendering Extension','Acrobat Distiller 9','iText 7','JasperReports','Crossword Systems'])assert.deepEqual(file({producer}),[],producer)
  assert.deepEqual(file({producer:'macOS Version 15 Quartz PDFContext'}),['reprinted'])
 })
 it('marks a file saved again, but not only because it is signed',()=>{
  assert.deepEqual(file({modified:"D:20261220210000+07'00'"}),['resaved']);assert.deepEqual(file({revisions:2}),['resaved'])
  assert.deepEqual(file({revisions:2,signed:true}),[])
 })
 it('stops a file made before its own payments, allowing one day for time zones',()=>{
  assert.deepEqual(file({created:"D:20261002080000+07'00'",modified:null},[{date:'2026-11-01'}]),['before_payments'])
  assert.deepEqual(file({},[{date:'2026-12-03'}]),[])
 })
 it('marks overlays, odd fonts and layouts with no balance',()=>assert.deepEqual(file({overlays:1,oddFonts:3,hasBalance:false}),['overlay','fonts','no_balance']))
 it('copes with missing file details',()=>{assert.deepEqual(checkFile({}),[]);assert.equal(pdfTime('rubbish'),null);assert.equal(pdfTime("D:20261202080000+07'00'"),Date.UTC(2026,11,2,1))})
 it('reads saves and signatures from the bytes',()=>{
  const pages=bankPages(stall())
  assert.deepEqual(byteFacts(makePDF(pages)),{revisions:1,signed:false});assert.equal(byteFacts(makePDF(pages,{update:true})).revisions,2)
  assert.equal(byteFacts(Buffer.from('/Linearized startxref startxref')).revisions,1)
 })
 it('sees amounts in another font and numbers on top of numbers',()=>{
  const pages=bankPages(stall());assert.deepEqual(pageFacts(cells(pages)),{overlaps:0,oddFonts:0})
  const a=pages.flat().filter(t=>t.amount);a[3].font=2;pages[0].push({x:a[5].x+2,y:a[5].y,s:'888.00'})
  assert.deepEqual(pageFacts(cells(pages)),{overlaps:1,oddFonts:1})
 })
 it('refuses bank statements whose balances or totals do not add up, with its own message',()=>{
  const ok=krungsri(cells(bankPages(stall())));assert.equal(ok.rows.length,stall().length)
  const one=bankPages(stall());one.flat().filter(t=>t.amount)[4].s='9,999.00';assert.throws(()=>krungsri(cells(one)),{key:'balance'})
  const total=bankPages(stall());total.at(-1).at(-1).s='999,999.00';assert.throws(()=>krungsri(cells(total)),{key:'balance'})
 })
})

describe('statement checks: the payments',()=>{
 it('finds nothing in an ordinary stall, with several seeds',()=>{for(let seed=1;seed<=20;seed++)assert.deepEqual(codes(stall({seed})),[],'seed '+seed)})
 it('stops payments dated after today in Bangkok',()=>{
  const list=stall({months:['2026-12']}).filter(r=>r.date<='2026-12-26');assert.deepEqual(codes(list),[])
  assert.deepEqual(codes([...list,{date:'2026-12-27',time:'09:00',cents:5000}]),['future'])
 })
 it('marks a month copied into the next',()=>{const s=stall(),o=s.filter(r=>r.date.startsWith('2026-10'));assert(codes([...o,...o.map(r=>({...r,date:r.date.replace('-10-','-11-')}))]).includes('copied_month'))})
 it('does not mark a stall with one fixed daily total',()=>{const s=[];for(const m of ['10','11'])for(let d=1;d<=28;d++)s.push({date:'2026-'+m+'-'+String(d).padStart(2,'0'),time:'',cents:50000});assert.deepEqual(codes(s),[])})
 it('marks large money that comes in and goes out again',()=>assert(codes(stall().flatMap((r,i)=>i%40===9?[r,{...r,cents:900000},{...r,cents:-900000}]:[r])).includes('round_trip')))
 it('marks one sender, repeated times and a sudden jump',()=>{
  const s=stall()
  assert.deepEqual(codes(s.map(r=>r.cents>0?{...r,sender:'P01'}:r)),['one_sender'])
  assert.deepEqual(codes(s.map(r=>({...r,time:'09:00'}))),['same_times'])
  assert.deepEqual(codes(s.map(r=>r.date>='2026-11'&&r.cents>0?{...r,cents:r.cents*4}:r)),['sales_jump'])
 })
 it('marks results that rest on changes by the seller, not small corrections',()=>{
  const x=rowsOf(stall());const outs=x.filter(r=>r.cents<0);outs[0].override=2;assert.deepEqual(checkRows(x,{now}),[])
  for(const r of outs)r.override=2;assert.deepEqual(checkRows(x,{now}).map(f=>f.code),['seller_changes'])
 })
 it('checks balances sent with the rows, in either order',()=>{
  let b=1000;const x=[500,-200,300].map(cents=>({cents,balance:b+=cents}))
  assert.deepEqual(checkBalances(x),[]);assert.deepEqual(checkBalances([...x].reverse()),[]);assert.deepEqual(checkBalances([{cents:5}]),[])
  x[1].cents=-20;assert.equal(checkBalances(x)[0].code,'balance')
 })
})

describe('statement checks: what they change',()=>{
 const run=files=>report(rowsOf(stall()),{verified:true,files,now})
 it('leaves a clean result alone, sends a finding to a person and stops an impossible statement',()=>{
  const clean=run([{findings:[]}]),check=run([{findings:[{code:'editor'}]}]),stop=run([{findings:[{code:'before_payments',count:2}]}])
  assert.equal(clean.integrity.level,'none');assert.equal(clean.integrity.bankConfirmed,false);assert.equal(clean.offer.available,true)
  assert.equal(check.decision.decision,'MANUAL_REVIEW');assert(check.decision.reasons.includes('CJ41'));assert.equal(check.offer.amount,clean.offer.amount)
  assert.equal(stop.decision.decision,'NOT_READY');assert(stop.decision.blocking.includes('CJ40'));assert.equal(stop.offer.reason,'statement_check');assert.match(stop.offer.whyTh[0],/[ก-๙]/)
 })
 it('has English and Thai text and never calls it fraud',()=>{for(const f of Object.values(FINDINGS)){assert.match(f.th,/[ก-๙]/);assert.doesNotMatch(f.en,/fraud|fake|forg/i);assert(['check','stop'].includes(f.level))}})
 it('checks API and CSV balances and reports the result',()=>{
  let b=5000;const t=stall({months:['2026-09']}).map(r=>({date:r.date,time:r.time,amount:r.cents/100,description:r.cents>0?'QR PROMPTPAY IN':'BILL',balance:b+=r.cents/100}))
  const ask=transactions=>assessPayload({consent:{given:true,at:'2026-12-01T00:00:00Z'},transactions})
  assert.equal(ask(t).statementCheck.level,'none')
  const bad=ask(t.map((r,i)=>i===9?{...r,amount:r.amount+5000}:r));assert.equal(bad.statementCheck.level,'stop');assert.equal(bad.offer.available,false);assert.equal(bad.statementCheck.findings[0].code,'balance')
  assert.equal(ingest('csv','date,description,amount,balance\n2026-03-01,QR,100,"1,100.00"\n').rows[0].balance,110000)
 })
 it('covers every tampered case used in the browser check',()=>assert.equal(Object.keys(cases()).length,16))
})
