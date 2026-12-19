import assert from 'node:assert/strict'
import {demo} from '../../tests/fixtures/statement.mjs'
import {economics} from '../../src/domain/economics.mjs'
import {classify} from '../../src/domain/classifier.mjs'
import {evidence} from '../../src/domain/evidence.mjs'
import {scenario} from '../../tests/fixtures/scenarios.mjs'
import {behavior} from '../behavior.mjs'
const profile={minutes:18,remaining:4,wage:240,approval:60,fee:80,volume:2400,setup:45000,funding:8,loss:2,principal:10000,interest:420,months:4}
const result=economics(profile)
assert.equal(Math.round(result.net),-13000)
assert.equal(Math.round(economics({...profile,volume:4800}).net),19000)
assert.equal(Math.round(economics({...profile,inference:1,overhead:5000}).net),-22000)
assert.equal(economics({...profile,setup:0}).roi,null)
assert.equal(economics({...profile,fee:150}).payback,null)
assert.equal(result.applications,4000)
for(let i=0;i<10;i++){
 const rows=scenario(demo(),i)
 classify(rows,new Set(['P01']))
 const periods=behavior(rows)
 const s=evidence(rows)
 for(const map of Object.values(periods))assert.equal([...map.values()].reduce((v,r)=>v+r.sales-r.out,0),s.kept)
 if(i===9)assert(!s.history)
 if(i===5)assert(s.pending>0)
}
console.log('Ten cases, daily/weekly/monthly totals, ROI, volume, review cost and break-even passed')
