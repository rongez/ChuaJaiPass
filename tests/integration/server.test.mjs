// Starts the local server (client page, training workspace, API) and a production server on spare ports,
// and checks routes, the static allow-lists, security headers, the training loop and the API.
import {describe,it,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
process.env.NODE_ENV='test'
process.env.LLM_PROVIDER='off'
const tmp=mkdtempSync(join(tmpdir(),'chuajai-'))
process.env.CHUAJAI_LABEL_FILE=join(tmp,'labels.csv')
const KEY='test-key-0123456789abcdef'
process.env.CHUAJAI_API_KEYS=KEY
const {start,serve}=await import('../../src/server/app.mjs')
const ports={demo:4183,seller:4184},prod=4185
let servers
const get=(port,path,init={})=>fetch('http://127.0.0.1:'+port+path,{redirect:'manual',...init})
const listening=s=>new Promise(r=>s.listening?r():s.on('listening',r))
before(async()=>{servers=[...start('local',ports),serve('production',prod)];await Promise.all(servers.map(listening))})
after(()=>{servers.forEach(s=>s.close());rmSync(tmp,{recursive:true,force:true})})

describe('local server: pages',()=>{
 it('serves the client page at / with security headers',async()=>{
  const r=await get(ports.seller,'/')
  assert.equal(r.status,200)
  assert.match(r.headers.get('content-security-policy'),/default-src 'self'/)
  assert.equal(r.headers.get('cache-control'),'no-store')
  const html=await r.text()
  assert.match(html,/client\.mjs/);assert.doesNotMatch(html,/chuajai-v\d|confidence|CJ\d\d/i)
 })
 it('serves the merged training workspace at /train',async()=>{
  const r=await get(ports.seller,'/train');const html=await r.text()
  assert.equal(r.status,200);assert.match(html,/Training workspace/);assert.match(html,/data-mode="Training"/);assert.match(html,/id="value"/)
 })
 it('redirects the old demo address to /train',async()=>{
  const r=await get(ports.demo,'/');assert.equal(r.status,301);assert.equal(r.headers.get('location'),'http://127.0.0.1:4184/train')
 })
 it('serves the modules both pages import',async()=>{
  for(const f of ['web/client/client.mjs','web/client/client.css','pass/charts.css','src/service/report.mjs','src/engine/loan.mjs','src/ingest/adapters/api.mjs','src/config/categories.json','src/domain/cashflow.mjs','pass/charts.mjs','src/domain/classifier.mjs','src/engine/index.mjs','src/config/policy.mjs','src/governance/audit.mjs','ml/model.mjs','pass/value.mjs']){
   const r=await get(ports.seller,'/'+f);assert.equal(r.status,200,f);await r.arrayBuffer()
  }
 })
 it('keeps AI hints off by default, same-origin only and out of production',async()=>{
  const r=await get(ports.seller,'/suggest');assert.deepEqual(await r.json(),{on:false})
  const other=await get(ports.seller,'/suggest',{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://example.test'},body:'{}'});assert.equal(other.status,403)
  const p=await get(prod,'/suggest');assert.equal(p.status,404)
 })
 it('does not serve sample data or server code',async()=>{
  for(const f of ['/pass/demo.mjs','/sample.csv','/lab/market.pdf','/v4/scenarios.mjs','/src/governance/monitor.mjs','/src/server/app.mjs','/src/server/api.mjs','/package.json','/../SKILL.md','/real/work/labels/app-labels.csv']){
   const r=await get(ports.seller,f);assert.equal(r.status,404,f);await r.arrayBuffer()
  }
 })
 it('rejects cross-origin agent calls',async()=>{
  const r=await get(ports.seller,'/agent',{method:'POST',headers:{'content-type':'application/json',origin:'http://evil.example'},body:'{"id":5}'})
  assert.notEqual(r.status,200);await r.arrayBuffer()
 })
})

describe('training loop',()=>{
 const post=(port,path,body,origin='http://127.0.0.1:'+port)=>get(port,path,{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify(body)})
 const line={date:'2026-01-05',time:'09:10',description:'TRANSFER IN',amount:20000,label:'capital_in',source:'corrected',typical:600}
 it('saves a label line on this Mac',async()=>{
  const r=await post(ports.seller,'/labels',{lines:[line]})
  assert.equal(r.status,200)
  assert.deepEqual(await r.json(),{saved:1,total:1})
  const csv=readFileSync(process.env.CHUAJAI_LABEL_FILE,'utf8').split('\n')
  assert.match(csv[0],/^date,time,description,amount/)
  assert.match(csv[1],/^2026-01-05,09:10,TRANSFER IN,20000.00,.*capital_in,corrected,600,/)
 })
 it('refuses a label that does not fit the direction',async()=>{
  const r=await post(ports.seller,'/labels',{lines:[{...line,amount:-500,label:'sale'}]})
  assert.equal(r.status,422);await r.arrayBuffer()
 })
 it('refuses labels and retrain from another origin',async()=>{
  for(const path of ['/labels','/retrain']){
   const r=await post(ports.seller,path,{lines:[line]},'http://evil.example');assert.equal(r.status,403,path);await r.arrayBuffer()
  }
 })
 it('serves the model with a cache-busting query',async()=>{
  const r=await get(ports.seller,'/ml/model.mjs?v=x-1');assert.equal(r.status,200);await r.arrayBuffer()
 })
})

describe('production server',()=>{
 it('serves the client page and no training workspace',async()=>{
  const r=await get(prod,'/');assert.equal(r.status,200);await r.arrayBuffer()
  for(const f of ['/train','/pass/ui.mjs','/pass/index.html','/pass/value.mjs','/v4/client.mjs','/lab/index.html']){const x=await get(prod,f);assert.equal(x.status,404,f);await x.arrayBuffer()}
 })
 it('has no label writing or retraining',async()=>{
  for(const path of ['/labels','/retrain','/agent','/help','/expert']){
   const r=await get(prod,path,{method:'POST',headers:{'content-type':'application/json',origin:'http://127.0.0.1:'+prod},body:'{}'});assert.equal(r.status,404,path);await r.arrayBuffer()
  }
 })
})

describe('API v1',()=>{
 const consent={given:true,at:'2026-12-19T10:00:00+07:00'}
 const api=(path,body,key=KEY,port=prod)=>get(port,'/api/v1'+path,body===undefined?{headers:{authorization:'Bearer '+key}}:{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(body.noConsent?{...body,noConsent:undefined}:{consent,...body})})
 const tx=[]
 for(let d=0;d<95;d++){
  const day=new Date(Date.UTC(2026,7,3)+d*864e5).toISOString().slice(0,10)
  if(d%7===6)continue
  for(let k=0;k<5;k++)tx.push({date:day,time:'08:'+String(10+k),amount:250+((d*37+k*91)%400),description:'QR PROMPTPAY IN',channel:'QRM'})
  if(d%2===0)tx.push({date:day,time:'05:00',amount:-(2000+(d*53)%1500),description:'TRANSFER OUT'})
 }
 tx.push({date:'2026-09-01',amount:-3000,description:'ค่าเช่าแผง'},{date:'2026-09-02',amount:-850,description:'BILL PAYMENT PEA'},{date:'2026-09-03',amount:15000,description:'SALARY'},{date:'2026-09-04',amount:-120,description:'UNKNOWN THING'})
 it('reports health without a key',async()=>{
  const r=await get(prod,'/api/v1/health');assert.equal(r.status,200);assert.equal((await r.json()).enabled,true)
 })
 it('refuses a missing or wrong key',async()=>{
  const r=await api('/categories',undefined,'wrong-key-xxxxxxxxxxxx');assert.equal(r.status,401);await r.arrayBuffer()
  const n=await get(prod,'/api/v1/categories');assert.equal(n.status,401);await n.arrayBuffer()
 })
 it('lists categories',async()=>{
  const r=await api('/categories');const x=await r.json()
  assert.equal(r.status,200);assert(x.categories.some(c=>c.key==='rent'&&c.nameTh==='ค่าเช่าแผง/ร้าน'))
 })
 it('assesses transactions: summary, score, loan offer, charts and categories',async()=>{
  const r=await api('/assess',{transactions:tx,verified:true});const x=await r.json()
  assert.equal(r.status,200,JSON.stringify(x))
  assert.equal(x.indicative,true);assert.match(x.disclaimer,/Not a credit decision/)
  assert(x.summary.months.length>=3);assert(x.summary.totalSales>0)
  assert(Number.isInteger(x.score.value))
  assert.equal(x.offer.available,true);assert(x.offer.amount>0&&x.offer.amount<=100000);assert(x.offer.annualRate<=0.25)
  assert.equal(x.offer.plans.filter(p=>p.recommended).length,1)
  assert.equal(x.consent.given,true);assert.equal(typeof x.offer.checks.passesStress,'boolean');assert(x.offer.checks.totalDebtShareOfKept<=0.5)
  assert(x.charts.weekly.length>10)
  const find=d=>x.transactions.find(t=>t.description===d)
  assert.equal(find('ค่าเช่าแผง').category,'rent');assert.equal(find('BILL PAYMENT PEA').category,'utilities');assert.equal(find('SALARY').category,'salary')
  for(const t of x.transactions)assert(!('conf' in t)&&!('pred' in t)&&!('modelVersion' in t))
 })
 it('applies the seller\'s corrections',async()=>{
  const first=await (await api('/assess',{transactions:tx})).json()
  const index=first.transactions.findIndex(t=>t.description==='UNKNOWN THING')
  const x=await (await api('/assess',{transactions:tx,corrections:[{index,category:'packaging'}]})).json()
  assert.equal(x.transactions[index].category,'packaging');assert.equal(x.transactions[index].needsReview,false)
  const bad=await api('/assess',{transactions:tx,corrections:[{index,category:'salary'}]});assert.equal(bad.status,400);await bad.arrayBuffer()
 })
 it('requires the seller\'s consent',async()=>{
  const r=await api('/assess',{transactions:tx,noConsent:true});assert.equal(r.status,400);assert.match((await r.json()).error,/consent/)
 })
 it('rejects bad bodies',async()=>{
  const a=await api('/assess',{transactions:'nope'});assert.equal(a.status,400);await a.arrayBuffer()
  const b=await api('/assess',{transactions:[{date:'x',amount:'y'}]});assert.equal(b.status,422);await b.arrayBuffer()
  const c=await get(prod,'/api/v1/assess',{method:'POST',headers:{authorization:'Bearer '+KEY,'content-type':'text/plain'},body:'{}'});assert.equal(c.status,415);await c.arrayBuffer()
 })
})
