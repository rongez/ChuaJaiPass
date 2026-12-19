import assert from 'node:assert/strict'
import {demo} from '../fixtures/statement.mjs'
import {economics} from '../../src/domain/economics.mjs'
import {readFileSync} from 'node:fs'
import {classify,predict,modelInfo,label} from '../../src/domain/classifier.mjs'
import {evidence,handoff} from '../../src/domain/evidence.mjs'
import {guidance} from '../../lab/agents.mjs'
const tests=JSON.parse(readFileSync(new URL('../../ml/own/models/'+modelInfo.version+'.parity.json',import.meta.url)))
const error=Math.max(...tests.flatMap(x=>predict(x.text,x).p.map((v,i)=>Math.abs(v-x.p[i]))))
assert(error<1e-10)
const rows=demo()
classify(rows,new Set(['P01']))
const s=evidence(rows)
assert.equal(s.grade,'B')
assert.equal(s.confirmed,5184000)
assert.equal(s.likely,558000)
assert.equal(s.kept,2223000)
assert.equal(label(rows.find(x=>x.sender==='P01')),7)
assert.equal(rows.filter(r=>r.mirror).length,6)
assert.equal(evidence(rows,1).grade,'Pending')
for(const [n,g] of [[40,'A'],[39,'B'],[25,'B'],[24,'C'],[10,'C'],[9,'D']]){
 const sample=['01','02','03'].flatMap(m=>[{date:'2026-'+m,cents:100,suggested:0},{date:'2026-'+m,cents:n-100,suggested:4}])
 assert.equal(evidence(sample).grade,g)
}
assert.equal(evidence(rows.slice(0,1)).grade,'History needed')
const v=economics({minutes:20,remaining:0,wage:300,approval:60,fee:80,volume:3000,setup:100000,principal:10000,interest:420,months:4,funding:2,loss:0})
assert.equal(Math.round(v.manual),167)
assert.equal(Math.round(v.net),160000)
assert.equal(v.breakEven,1154)
for(let id=5;id<12;id++){
 const g=await guidance(id,{provider:'off'})
 assert(g.answer&&g.title)
}
console.log('Passed · '+tests.length+' sklearn comparisons for '+modelInfo.version+', max error',error,'· grade boundaries, aliases, transfers, lender math, seven agent KBs')
const example=['01','02','03'].flatMap(m=>[[18400,0],[7780,1],[-14400,4]].map(([n,suggested])=>({date:'2026-'+m,cents:n*100,suggested})))
const proposal=evidence(example)
assert.equal(proposal.grade,'A')
assert.equal(proposal.kept/3,1178000)
assert.equal(handoff(proposal,0,true).budget,589000)
assert.equal(handoff(proposal,0,false).budget,null)
assert.equal(handoff(proposal,1,true).budget,null)
assert.equal(handoff(evidence([...example,{date:'2026-03',suggested:8,cents:2000}]),0,true).budget,null)
assert.equal(handoff({...proposal,grade:'D'},0,true).budget,null)
console.log('Proposal example and incomplete-review holds passed')
