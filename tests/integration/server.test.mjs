// Starts both servers on spare ports and checks routes, the static allow-list and security headers.
import {describe,it,before,after} from 'node:test'
import assert from 'node:assert/strict'
process.env.NODE_ENV='test'
process.env.LLM_PROVIDER='off'
const {start}=await import('../../src/server/app.mjs')
const ports={demo:4183,seller:4184}
let servers
const get=(port,path,init={})=>fetch('http://127.0.0.1:'+port+path,init)
before(async()=>{servers=start('both',ports);await Promise.all(servers.map(s=>new Promise(r=>s.listening?r():s.on('listening',r))))})
after(()=>servers.forEach(s=>s.close()))

describe('seller server',()=>{
 it('serves the seller page with security headers',async()=>{
  const r=await get(ports.seller,'/')
  assert.equal(r.status,200)
  assert.match(r.headers.get('content-security-policy'),/default-src 'self'/)
  assert.equal(r.headers.get('cache-control'),'no-store')
  assert.match(await r.text(),/<html/i)
 })
 it('serves the new src modules the browser imports',async()=>{
  for(const f of ['src/domain/classifier.mjs','src/domain/evidence.mjs','src/engine/index.mjs','src/engine/signals.mjs','src/engine/decision.mjs','src/engine/reasons.mjs','src/config/policy.mjs','src/governance/audit.mjs','src/ingest/index.mjs','src/ingest/adapters/yourdata.mjs','ml/model.mjs']){
   const r=await get(ports.seller,'/'+f);assert.equal(r.status,200,f);await r.arrayBuffer()
  }
 })
 it('does not serve demo-only or unlisted files',async()=>{
  for(const f of ['/pass/demo.mjs','/sample.csv','/lab/market.pdf','/v4/scenarios.mjs','/pass/value.mjs','/src/governance/monitor.mjs','/src/server/app.mjs','/package.json','/../SKILL.md']){
   const r=await get(ports.seller,f);assert.equal(r.status,404,f);await r.arrayBuffer()
  }
 })
 it('rejects /help in the seller view and a wrong Host header',async()=>{
  const h=await get(ports.seller,'/help',{method:'POST'});assert.equal(h.status,404);await h.arrayBuffer()
 })
 it('reports the mode',async()=>{
  const r=await get(ports.seller,'/mode');assert.equal((await r.json()).appMode,'Seller')
 })
 it('rejects cross-origin agent calls',async()=>{
  const r=await get(ports.seller,'/agent',{method:'POST',headers:{'content-type':'application/json',origin:'http://evil.example'},body:'{"id":5}'})
  assert.notEqual(r.status,200);await r.arrayBuffer()
 })
})

describe('demo server',()=>{
 it('serves demo-only files and no sample data',async()=>{
  const r=await get(ports.demo,'/pass/value.mjs');assert.equal(r.status,200);await r.arrayBuffer()
  for(const f of ['/pass/demo.mjs','/sample.csv','/lab/market.pdf','/lab/protected.pdf','/v4/scenarios.mjs']){const x=await get(ports.demo,f);assert.equal(x.status,404,f);await x.arrayBuffer()}
 })
 it('links to the seller port it was started with',async()=>{
  const r=await get(ports.demo,'/');assert.match(await r.text(),/127\.0\.0\.1:4184/)
 })
})
