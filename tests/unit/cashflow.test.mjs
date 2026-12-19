import {describe,it} from 'node:test'
import assert from 'node:assert/strict'
import {breakdown,weekly,weekOf} from '../../src/domain/cashflow.mjs'
import {labelRow} from '../../src/server/training.mjs'
import {labelLine} from '../../src/domain/evidence.mjs'

const row=(date,cents,suggested,o={})=>({date,cents,suggested,...o})
describe('cash flow breakdown (pie charts)',()=>{
 const rows=[row('2026-01-05',10000,1),row('2026-01-06',30000,0),row('2026-01-07',2000000,10),row('2026-01-07',-50000,4),row('2026-01-08',-50000,4,{override:5}),row('2026-01-08',10000,9)]
 it('groups money in and money out, ignoring duplicates',()=>{
  const b=breakdown(rows)
  assert.deepEqual(b.in.map(g=>[g.key,g.cents]),[['sale',40000],['capital',2000000]])
  assert.deepEqual(b.out.map(g=>[g.key,g.cents]),[['stock',50000],['personal',50000]])
  assert.equal(b.totalIn,2040000)
  assert.equal(b.out[0].share,.5)
 })
 it('uses the seller label over the suggestion',()=>assert.equal(breakdown(rows).out.find(g=>g.key==='personal').cents,50000))
})
describe('weekly buy vs sell (bar chart)',()=>{
 it('weeks start on Monday',()=>{assert.equal(weekOf('2026-01-04'),'2025-12-29');assert.equal(weekOf('2026-01-05'),'2026-01-05')})
 it('sums sales and stock buys per week and fills empty weeks',()=>{
  const w=weekly([row('2026-01-05',10000,1),row('2026-01-06',-4000,4),row('2026-01-07',-9000,6),row('2026-01-20',5000,0),row('2026-01-21',900000,10)])
  assert.deepEqual(w,[{week:'2026-01-05',sell:10000,buy:4000},{week:'2026-01-12',sell:0,buy:0},{week:'2026-01-19',sell:5000,buy:0}])
 })
 it('is empty with no rows',()=>assert.deepEqual(weekly([]),[]))
})
describe('saved labels',()=>{
 const r={date:'2026-02-01',time:'10:00',masked:'QR "A", B',cents:-12000,suggested:4,modelVersion:'chuajai-v002',pred:'stock_purchase',conf:.95,typical:500}
 it('turns a reviewed line into a training line',()=>{
  const x=labelLine(r,'checked')
  assert.equal(x.label,'stock_purchase');assert.equal(x.amount,-120);assert.equal(x.source,'checked')
  assert.equal(labelLine({...r,suggested:8}),null)
 })
 it('quotes CSV text and refuses bad input',()=>{
  const csv=labelRow(labelLine(r),new Date('2026-02-02T00:00:00Z'))
  assert.match(csv,/^2026-02-01,10:00,"QR ""A"", B",-120.00,0,Buy stock,chuajai-v002,stock_purchase,0.950,stock_purchase,corrected,500,2026-02-02T00:00:00.000Z$/)
  assert.throws(()=>labelRow({...labelLine(r),label:'cheese'}))
  assert.throws(()=>labelRow({...labelLine(r),label:'salary'}),/direction/)
  assert.match(labelRow({...labelLine(r),label:'rent'}),/,rent,corrected,/)
  assert.throws(()=>labelRow({...labelLine(r),date:'1/2/26'}))
  assert.throws(()=>labelRow({...labelLine(r),description:'x'.repeat(201)}))
 })
})

describe('category detail',()=>{
 it('lists every category with money, largest first',async()=>{
  const {byCategory}=await import('../../src/domain/cashflow.mjs')
  const c=byCategory([row('2026-01-05',10000,1),row('2026-01-05',-30000,16),row('2026-01-06',-5000,18),row('2026-01-06',-5000,18),row('2026-01-06',-5000,9)])
  assert.deepEqual(c.out.map(x=>[x.name,x.cents]),[['Stall / shop rent',30000],['Utilities & phone',10000]])
  assert.equal(c.in[0].name,'Likely sale')
 })
 it('puts each new category in a pie slice',async()=>{
  const {GROUPS}=await import('../../src/domain/cashflow.mjs')
  for(const dir of ['in','out']){const ids=GROUPS[dir].flatMap(g=>g[2]);for(let i=0;i<25;i++)if(i!==9)assert.equal(ids.filter(x=>x===i).length,1,dir+' '+i)}
 })
})
