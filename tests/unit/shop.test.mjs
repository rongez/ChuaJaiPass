// Shop details: read from the statement, night shops, and which payments get asked about.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {learnShop,isOpen,checkShop,shopSignal} from '../../src/domain/shop.mjs'
import {classify,label} from '../../src/domain/classifier.mjs'
const row=(time,baht,masked='TRANSFER FROM',date='2026-11-10')=>({date,time,cents:baht*100,masked,account:'A',channel:'UNKNOWN'})
const days=start=>Array.from({length:60},(_,i)=>row(String((start+i%8)%24).padStart(2,'0')+':15',100,'QR PAYMENT','2026-11-'+String(i%28+1).padStart(2,'0')))
const shop={business:'food',open:8,close:16,usual:100}
test('fills in hours and usual sale, also past midnight',()=>{
 assert.deepEqual(learnShop(days(8)),{open:8,close:16,usual:100,timed:1})
 const night=learnShop(days(20));assert.equal(night.open,20);assert.equal(night.close,4)
 assert.equal(isOpen('02:00',night),true);assert.equal(isOpen('12:00',night),false)
})
test('leaves hours empty without enough times',()=>{
 const s=learnShop(days(8).map(r=>({...r,time:''})));assert.equal(s.open,null);assert.equal(isOpen('04:00',s),null)
})
test('asks about 20,000 baht at 04:00 when the shop opens at 08:00, and does not count it as a sale',()=>{
 const r=row('04:00',20000);classify([...days(8),r],new Set(),shop)
 assert.equal(label(r),10);assert.equal(r.unsure,true);assert.match(r.reason,/04:00.*closed/)
 const before=row('04:00',20000);classify([...days(8),before]);assert.equal(before.unsure,false)
})
test('groups normal-looking payments, keeps small odd-hour ones single, and changes nothing without shop details',()=>{
 const noon=row('12:00',120),early=row('04:00',120);classify([...days(8),noon,early],new Set(),shop)
 assert.equal(noon.fits&&noon.unsure,true);assert.equal(early.fits,false)
 const plain=row('12:00',120);classify([...days(8),plain]);assert.equal(plain.fits,false)
})
test('a usual sale typed far above the statement is not believed',()=>{
 assert.equal(shopSignal(row('12:00',5000),{...shop,usual:9000},100),null)
 assert.equal(shopSignal(row('04:00',5000),{...shop,usual:9000},100),'ask')
 for(const bad of [{...shop,business:'x'},{...shop,open:24},{...shop,usual:0}])assert.throws(()=>checkShop(bad))
})
