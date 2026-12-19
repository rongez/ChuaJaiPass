// HTTP server for the seller view (4174) and the demo (4173).
// Routes: GET /workspace, POST /expert, POST /help, POST /agent, GET /mode, and an allow-list of static files.
import {assess,stages,kb,info} from '../../v4/expert.mjs'
import {guidance} from '../../lab/agents.mjs'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {explain,config} from './provider.mjs'
import {SHARED,DEMO_ONLY} from './static.mjs'
const root=new URL('../../',import.meta.url)
export const PORTS=Object.freeze({demo:4173,seller:4174})
// Starts the servers for APP_MODE (demo, production or both). Returns the http.Server objects.
export function start(selected=process.env.APP_MODE??'demo',ports=PORTS){
 if(!['demo','production','both'].includes(selected))throw Error('APP_MODE must be demo, production or both')
 const servers=[]
 if(selected!=='production')servers.push(serve(true,ports.demo,selected==='both',ports))
 if(selected!=='demo')servers.push(serve(false,ports.seller,selected==='both',ports))
 return servers
}
export function serve(demo,port,both,ports=PORTS){
 const host='127.0.0.1:'+port
 const mode=demo?'Demo':'Seller'
 const switchLink=both&&demo?'<a id="switchMode" href="http://127.0.0.1:'+ports.seller+'/">Switch to seller view</a>':''
 const allowed=new Set(demo?[...SHARED,...DEMO_ONLY]:SHARED)

 return createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  try{
   if(req.headers.host!==host)throw Error()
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
   if(req.method==='GET'&&req.url==='/mode'){
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify({appMode:mode,mode:config.provider==='ollama'?'Local Ollama':config.provider==='openai'&&config.key?'External OpenAI':'Local guide'}))
   }
   const file=req.url==='/'?'pass/index.html':req.url.slice(1)
   if(req.method!=='GET'||!allowed.has(file)){res.writeHead(404);return res.end()}
   if(file==='pass/index.html'){
    const template=await readFile(new URL(file,root),'utf8')
    res.setHeader('Content-Type','text/html; charset=utf-8')
    return res.end(template.replace(/<!--(demo|production)-->([\s\S]*?)<!--end-->/g,(_,target,html)=>target===(demo?'demo':'production')?html:'')
     .replaceAll('{{mode}}',mode).replace('{{switch}}',switchLink).replace('{{open}}',demo?'':'open').replaceAll('{{step}}',demo?'04':'03'))
   }
   res.setHeader('Content-Type',({'svg':'image/svg+xml','json':'application/json','pdf':'application/pdf','html':'text/html','css':'text/css','csv':'text/csv','mjs':'text/javascript'})[file.split('.').pop()]+'; charset=utf-8')
   res.end(await readFile(new URL(file,root)))
  }catch{res.writeHead(400);res.end()}
 }).listen(port,'127.0.0.1',()=>{if(process.env.NODE_ENV!=='test')console.log(mode,'http://'+host)})
}
