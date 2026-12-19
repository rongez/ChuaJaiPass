import {describe,it} from 'node:test'
import assert from 'node:assert/strict'
import {ingest,validate,mask,parseCSV,ADAPTERS} from '../../src/ingest/index.mjs'

const good={date:'2026-03-01',time:'07:30',cents:12000,masked:'QR SALE',account:'A',channel:'QR',source:'csv'}

describe('contract',()=>{
 it('accepts a valid transaction',()=>assert.deepEqual(validate(good),[]))
 it('rejects impossible dates, zero amounts, bad times, channels and long digit runs',()=>{
  assert.deepEqual(validate({...good,date:'2026-02-30'}),['date'])
  assert.deepEqual(validate({...good,cents:0}),['cents'])
  assert.deepEqual(validate({...good,cents:1.5}),['cents'])
  assert.deepEqual(validate({...good,time:'25:00'}),['time'])
  assert.deepEqual(validate({...good,channel:'CASH'}),['channel'])
  assert.deepEqual(validate({...good,masked:'TRF FROM 1234567890'}),['masked'])
  assert.deepEqual(validate({...good,source:'email'}),['source'])
 })
 it('masks account-like numbers',()=>{
  assert.equal(mask('TRF FR 123-456-7890 x1234  ok'),'TRF FR 123-456-# # ok')
  assert.equal(mask('PAYMENT REF728761'),'PAYMENT REF#')
 })
})

describe('csv adapter',()=>{
 it('reads quoted fields and signed amounts with separators',()=>{
  assert.deepEqual(parseCSV('a,b\n"x, y","he said ""hi"""\n'),[{a:'x, y',b:'he said "hi"'}])
  const {rows,rejected}=ingest('csv','date,time,description,amount,channel,sender_ref\n2026-03-01,07:30,QR SALE,"1,200.50",qrm,\n2026-03-02,,REFUND,-50,rev,\n2026-13-01,,BAD,10,,\n',{account:'B'})
  assert.equal(rows.length,2);assert.equal(rejected.length,1);assert.deepEqual(rejected[0].errors,['date'])
  assert.equal(rows[0].cents,120050);assert.equal(rows[0].channel,'QRM');assert.equal(rows[0].account,'B')
  assert.equal(rows[1].cents,-5000)
 })
})

describe('Your Data adapter (provisional)',()=>{
 const payload={transactions:[
  {bookingDateTime:'2026-03-01T00:30:00Z',amount:{amount:'250.00',currency:'THB'},creditDebitIndicator:'Credit',transactionInformation:'PROMPTPAY IN',proprietaryBankTransactionCode:{code:'PROMPTPAY'},debtorAccount:{identification:'xxx-x-12345-x'}},
  {bookingDateTime:'2026-03-01T05:00:00+07:00',amount:{amount:'80.00',currency:'THB'},creditDebitIndicator:'Debit',transactionInformation:'BILL PAYMENT',proprietaryBankTransactionCode:{code:'BILL_PAYMENT'}},
  {bookingDateTime:'2026-03-01T05:00:00+07:00',amount:{amount:'10.00',currency:'USD'},creditDebitIndicator:'Credit',transactionInformation:'FX'}
 ]}
 it('maps to the contract in Bangkok time and rejects non-THB',()=>{
  const senders=new Map()
  const {rows,rejected}=ingest('yourdata',payload,{senders})
  assert.equal(rows.length,2);assert.deepEqual(rejected[0],{index:2,errors:['cents']})
  assert.equal(rows[0].date,'2026-03-01');assert.equal(rows[0].time,'07:30');assert.equal(rows[0].cents,25000);assert.equal(rows[0].channel,'PP')
  assert.equal(rows[0].sender,'P01');assert.equal(rows[0].senderRef,undefined)
  assert.equal(rows[1].cents,-8000);assert.equal(rows[1].time,'05:00');assert.equal(rows[1].channel,'BILL')
 })
 it('rejects an unknown payload shape',()=>assert.throws(()=>ADAPTERS.yourdata({}),TypeError))
})

describe('ingest',()=>{
 it('flags duplicates against existing rows and keeps sender aliases across files',()=>{
  const senders=new Map()
  const first=ingest('csv','date,description,amount,sender_ref\n2026-03-01,PP IN,100,ab12\n',{senders})
  const second=ingest('csv','date,description,amount,sender_ref\n2026-03-01,PP IN,100,ab12\n2026-03-02,PP IN,90,cd34\n',{existing:first.rows,senders})
  assert.equal(second.rows[0].duplicate,true);assert.equal(second.rows[0].sender,'P01');assert.equal(second.rows[1].sender,'P02')
 })
 it('maps generic PDF rows to channels from the parser label',()=>{
  const {rows}=ingest('pdf',[{date:'2026-03-01',time:'07:30:15',cents:100,masked:'QR SALE',initial:0},{date:'2026-03-01',time:'',cents:-100,masked:'REFUND',initial:2}])
  assert.equal(rows[0].channel,'QR');assert.equal(rows[0].time,'07:30');assert.equal(rows[1].channel,'REV')
 })
 it('refuses unknown sources and too many rows',()=>{
  assert.throws(()=>ingest('fax',[]));
  assert.throws(()=>ingest('pdf',Array(5001).fill(good)),RangeError)
 })
})
