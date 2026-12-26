// ChuaJai Pass HTTP API, version 1: for a bank's mobile app or a LINE Official Account backend.
// Stateless: nothing a client sends is stored. Every result is an INDICATIVE estimate, not a credit decision.
// Docs: docs/api.md. Spec: docs/openapi.yaml.
//
// Auth: "Authorization: Bearer <key>". Keys come from the CHUAJAI_API_KEYS environment variable (comma-separated).
// With no keys set the API answers 503 (switched off), so a fresh install never exposes it by accident.
import {createHash,timingSafeEqual,randomUUID} from 'node:crypto'
import {ingest} from '../ingest/index.mjs'
import {classify,CATEGORIES,modelInfo,fits} from '../domain/classifier.mjs'
import {checkBalances} from '../domain/integrity.mjs'
import {report,publicLine} from '../service/report.mjs'
import {ENGINE_VERSION,SCORE_STATUS} from '../config/policy.mjs'

export const API_VERSION='1.0.0'
const MAX_BODY=2_000_000,RATE=Object.freeze({perMinute:60})
const digest=s=>createHash('sha256').update(String(s)).digest()
const keys=()=>(process.env.CHUAJAI_API_KEYS||'').split(',').map(k=>k.trim()).filter(k=>k.length>=16).map(digest)
const hits=new Map()

function send(res,status,body){
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
 res.end(JSON.stringify(body))
}
function authorized(req){
 const list=keys()
 if(!list.length)return {status:503,error:'API is switched off. Set CHUAJAI_API_KEYS (keys of 16+ characters) to enable it.'}
 const m=/^Bearer (.+)$/.exec(req.headers.authorization||'')
 const given=m&&digest(m[1])
 const ok=given&&list.some(k=>timingSafeEqual(k,given))
 if(!ok)return {status:401,error:'Missing or wrong API key.'}
 const id=given.toString('hex').slice(0,16),now=Date.now(),window=(hits.get(id)||[]).filter(t=>now-t<60000)
 if(window.length>=RATE.perMinute)return {status:429,error:'Too many requests. Limit '+RATE.perMinute+' a minute per key.'}
 window.push(now);hits.set(id,window)
 return null
}
async function readJson(req){
 if(!/^application\/json/.test(req.headers['content-type']||''))throw Object.assign(Error('Send Content-Type: application/json.'),{status:415})
 let body=''
 for await(const chunk of req){body+=chunk;if(body.length>MAX_BODY)throw Object.assign(Error('Body over 2 MB.'),{status:413})}
 try{return JSON.parse(body)}catch{throw Object.assign(Error('Body is not valid JSON.'),{status:400})}
}

// The assessment an outside system gets. Money in baht. No model internals beyond the version ids.
export function assessPayload(payload){
 // The seller's consent, collected by the calling app, is required and echoed in the response for its audit trail.
 const consent=payload?.consent
 if(consent?.given!==true||!Number.isFinite(Date.parse(consent?.at)))throw Object.assign(Error('consent is required: {"given":true,"at":"<ISO time the seller agreed>"}.'),{status:400})
 const source=payload?.source??'transactions'
 const kinds={transactions:['api',payload?.transactions],yourdata:['yourdata',payload?.yourdata],csv:['csv',payload?.csv]}
 if(!kinds[source])throw Object.assign(Error('source must be transactions, yourdata or csv.'),{status:400})
 const [kind,raw]=kinds[source]
 let ingested
 try{ingested=ingest(kind,raw,{account:'A'})}catch(e){throw Object.assign(Error(e.message),{status:400})}
 const {rows,rejected}=ingested
 if(!rows.length)throw Object.assign(Error('No valid transactions.'),{status:422,details:rejected.slice(0,20)})
 const added=checkBalances(rows) // in the order the caller sent, before sorting
 rows.sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')))
 classify(rows)
 // Corrections the seller made in the bank app or LINE: [{index, category}] where index refers to the returned list.
 const ids=new Map(CATEGORIES.filter(c=>c.train).map(c=>[c.train,c.id===0?1:c.id]))
 for(const c of Array.isArray(payload?.corrections)?payload.corrections:[]){
  const r=rows[c?.index],id=typeof c?.category==='number'?c.category:ids.get(c?.category)
  if(!r||!CATEGORIES[id]?.train||!fits(id,r.cents))throw Object.assign(Error('Bad correction '+JSON.stringify(c)),{status:400})
  r.override=id===r.suggested?undefined:id;r.checked=true
 }
 const x=report(rows,{skipped:rejected.length,verified:payload?.verified===true,files:[{findings:added}]})
 const o=x.offer,b=v=>Math.round(v)/100
 return {requestId:randomUUID(),apiVersion:API_VERSION,consent:{given:true,at:new Date(Date.parse(consent.at)).toISOString()},model:modelInfo.version,engine:ENGINE_VERSION,indicative:true,
  disclaimer:'Indicative estimate from bank statement evidence. Not a credit decision or a loan offer; only a lender decides. The score is an unvalidated baseline, not a probability of default.',
  summary:{months:x.summary.months.map(m=>({month:m.key,sales:b(m.sales),kept:b(m.kept),costs:b(m.cost),otherIncome:b(m.income),debtPayments:b(m.debt),cashWithdrawals:b(m.cash)})),
   totalSales:b(x.summary.sales),totalKept:b(x.summary.kept),consecutiveHistory:x.summary.history,rejectedLines:rejected.length},
  score:{value:x.composite.available?x.composite.score:null,band:x.composite.band,status:SCORE_STATUS,outcome:x.decision.decision,needsReview:x.review.length},
  offer:o.available?{available:true,amount:b(o.amount),annualRate:o.apr,rateMethod:'effective (reducing balance)',legalCapAnnualRate:o.legalCapApr,limitedBy:o.limitedBy,shortHistory:o.shortHistory,
   recommendedPlan:o.recommended,reasons:{en:o.why,th:o.whyTh},
   checks:{existingDebtShareOfSales:o.checks.existingDebtShare,existingDebtMonthly:b(o.checks.existingDebtMonthly),totalDebtShareOfKept:o.checks.totalDebtShareOfKept,
    maxTotalDebtShare:o.checks.maxTotalDebtShare,salesShock:o.checks.salesShock,passesStress:o.checks.passesStress},
   plans:o.plans.map(p=>({id:p.id,frequency:p.frequency,payments:p.periods,installment:b(p.installment),totalInterest:b(p.interest),totalRepaid:b(p.total),recommended:p.recommended,comfortable:p.comfortable}))}
   :{available:false,reason:o.reason,message:o.why?.[0],messageTh:o.whyTh?.[0]},
  statementCheck:{level:x.integrity.level,bankConfirmed:false,findings:x.integrity.findings.map(f=>({code:f.code,level:f.level,message:f.en,messageTh:f.th}))},
  charts:{moneyIn:x.charts.breakdown.in.map(g=>({group:g.key,name:g.name,amount:b(g.cents),share:g.share})),moneyOut:x.charts.breakdown.out.map(g=>({group:g.key,name:g.name,amount:b(g.cents),share:g.share})),
   weekly:x.charts.weekly.map(w=>({weekStart:w.week,sell:b(w.sell),buy:b(w.buy)}))},
  transactions:rows.map(publicLine)}
}

// Returns true when it handled the request.
export async function handleApi(req,res){
 const path=req.url.split('?')[0]
 if(!path.startsWith('/api/'))return false
 try{
  if(req.method==='GET'&&path==='/api/v1/health')return send(res,200,{status:'ok',apiVersion:API_VERSION,enabled:keys().length>0}),true
  const denied=authorized(req)
  if(denied)return send(res,denied.status,{error:denied.error}),true
  if(req.method==='GET'&&path==='/api/v1/categories')
   return send(res,200,{categories:CATEGORIES.filter(c=>c.train).map(c=>({id:c.id,key:c.train,name:c.en,nameTh:c.th,direction:c.dir}))}),true
  if(req.method==='POST'&&path==='/api/v1/assess')return send(res,200,assessPayload(await readJson(req))),true
  return send(res,404,{error:'Unknown endpoint. See docs/api.md.'}),true
 }catch(e){return send(res,e.status||500,{error:e.status?e.message:'Internal error',...(e.details?{details:e.details}:{})}),true}
}
