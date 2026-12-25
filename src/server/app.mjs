// HTTP server for ChuaJai Pass.
//   /         client page for sellers (web/client): upload, results, loan estimate, charts
//   /train    training workspace (the former seller view and demo, merged): review, label, retrain, lender demo
//   /api/v1/* API for a bank app or LINE OA (src/server/api.mjs, docs/api.md)
// Modes (APP_MODE): local (default; everything on 4174, and 4173 redirects to /train) or production
// (client page and API only: no training workspace, no label writing, no retraining).
// Optional hints (local mode, SUGGEST_MODEL set): GET and POST /suggest (src/server/suggest.mjs).
// Training routes: GET /workspace, POST /expert, /help, /agent, /labels, /retrain, GET /mode.
import {assess,stages,kb,info} from '../../v4/expert.mjs'
import {guidance} from '../../lab/agents.mjs'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {explain,config} from './provider.mjs'
import {CORE,CLIENT,TRAINING} from './static.mjs'
import {saveLabels,retrain} from './training.mjs'
import {handleApi} from './api.mjs'
import {suggest,suggestModel} from './suggest.mjs'
const root=new URL('../../',import.meta.url)
export const PORTS=Object.freeze({demo:4173,seller:4174})
const MODES={local:'local',both:'local',demo:'local',production:'production'}
// Starts the servers for APP_MODE. Returns the http.Server objects.
export function start(selected=process.env.APP_MODE??'local',ports=PORTS){
 const mode=MODES[selected]
 if(!mode)throw Error('APP_MODE must be local or production')
 const servers=[serve(mode,ports.seller)]
 if(mode==='local')servers.push(redirect(ports.demo,'http://127.0.0.1:'+ports.seller+'/train'))
 return servers
}
// The old demo address now points at the merged training workspace.
export function redirect(port,to){
 return createServer((req,res)=>{res.writeHead(301,{Location:to});res.end()})
  .listen(port,'127.0.0.1',()=>{if(process.env.NODE_ENV!=='test')console.log('Redirect http://127.0.0.1:'+port+' → '+to)})
}
export function serve(mode,port){
 const host='127.0.0.1:'+port
 const training=mode==='local'
 const demo=training // the training workspace includes the lender-value demo
 const allowed=new Set(training?[...CORE,...CLIENT,...TRAINING]:[...CORE,...CLIENT])
 const switchLink='<a id="switchMode" href="/">Open client page</a>'

 return createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  try{
   if(req.headers.host!==host)throw Error()
   if(await handleApi(req,res))return
   if(!training&&['/workspace','/expert','/help','/agent','/labels','/retrain','/mode','/train','/suggest'].includes(req.url.split('?')[0])){res.writeHead(404);return res.end()}
   if(req.url==='/suggest'){
    res.setHeader('Content-Type','application/json')
    if(req.method==='GET')return res.end(JSON.stringify({on:!!suggestModel()}))
    if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json'){res.writeHead(403);return res.end()}
    let raw=''
    for await(const chunk of req){raw+=chunk;if(raw.length>1500)throw Error()}
    return res.end(JSON.stringify(await suggest(JSON.parse(raw))))
   }
   if(req.method==='GET'&&req.url==='/workspace'){
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify(demo?{stages,kb,info}:{info,stages:stages.map(({id,version,title})=>({id,version,title}))}))
   }
   if(req.url==='/expert'&&req.method==='POST'&&req.headers.origin==='http://'+host&&req.headers['content-type']==='application/json'){
    let raw=''
    for await(const chunk of req){raw+=chunk;if(raw.length>1500)throw Error()}
    const result=await assess(JSON.parse(raw))
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify(result))
   }
   if(!demo&&req.url==='/help'){res.writeHead(404);return res.end()}
   if(req.method==='POST'&&['/help','/agent'].includes(req.url)&&req.headers.origin==='http://'+host&&req.headers['content-type']==='application/json'){
    let body=''
    for await(const chunk of req){body+=chunk;if(body.length>64)throw Error()}
    const payload=JSON.parse(body)
    const {id,lang}=payload
    if(!demo&&(!Number.isInteger(id)||id<5||id>11))throw Error()
    if(req.url==='/agent'&&Object.keys(payload).join()!=='id')throw Error()
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify(req.url==='/agent'?await guidance(id):await explain(id,lang)))
   }
   // Training loop, seller view only. Same-origin JSON only, so other web pages can't write labels or start a retrain.
   if(training&&req.method==='POST'&&['/labels','/retrain'].includes(req.url)){
    if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json'){res.writeHead(403);return res.end()}
    let body=''
    for await(const chunk of req){body+=chunk;if(body.length>2e6){res.writeHead(413);return res.end()}}
    const payload=JSON.parse(body||'{}')
    res.setHeader('Content-Type','application/json')
    if(req.url==='/labels'){
     try{return res.end(JSON.stringify({saved:payload.lines.length,total:await saveLabels(payload.lines)}))}
     catch(e){res.writeHead(422);return res.end(JSON.stringify({error:e.message}))}
    }
    try{return res.end(JSON.stringify(await retrain(typeof payload.note==='string'?payload.note:'app labels')))}
    catch(e){res.writeHead(500);return res.end(JSON.stringify({error:e.message,log:e.log||''}))}
   }
   if(req.method==='GET'&&req.url==='/mode'){
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify({appMode:mode,mode:config.provider==='ollama'?'Local Ollama':config.provider==='openai'&&config.key?'External OpenAI':'Local guide'}))
   }
   const path=req.url.split('?')[0] // ?v=… only busts the browser cache (used when the model changes)
   const file=path==='/'?'web/client/index.html':path==='/train'?'pass/index.html':path.slice(1)
   if(req.method!=='GET'||!allowed.has(file)){res.writeHead(404);return res.end()}
   if(file==='pass/index.html'){
    const template=await readFile(new URL(file,root),'utf8')
    res.setHeader('Content-Type','text/html; charset=utf-8')
    return res.end(template.replace(/<!--(demo|production)-->([\s\S]*?)<!--end-->/g,(_,target,html)=>target===(demo?'demo':'production')?html:'')
     .replaceAll('{{mode}}','Training').replace('{{switch}}',switchLink).replace('{{open}}','open').replaceAll('{{step}}',demo?'04':'03'))
   }
   res.setHeader('Content-Type',({'svg':'image/svg+xml','json':'application/json','pdf':'application/pdf','html':'text/html','css':'text/css','csv':'text/csv','mjs':'text/javascript'})[file.split('.').pop()]+'; charset=utf-8')
   res.end(await readFile(new URL(file,root)))
  }catch{res.writeHead(400);res.end()}
 }).listen(port,'127.0.0.1',()=>{if(process.env.NODE_ENV!=='test')console.log((training?'Client http://'+host+'/ · Training http://'+host+'/train':'Client (production) http://'+host+'/')+' · API http://'+host+'/api/v1')})
}
