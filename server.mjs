import {guidance} from './lab/agents.mjs'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {explain,config} from './provider.mjs'
if(process.argv[1]===new URL(import.meta.url).pathname || import.meta.main){
 const host='127.0.0.1:4173'
 createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  try{
   if(req.headers.host!==host)throw Error()
   if(req.method==='POST'&&['/help','/agent'].includes(req.url)&&req.headers.origin==='http://'+host&&req.headers['content-type']==='application/json'){
    let body=''
    for await(const chunk of req){body+=chunk;if(body.length>64)throw Error()}
    const payload=JSON.parse(body)
    const {id,lang}=payload
    if(req.url==='/agent'&&Object.keys(payload).join()!=='id')throw Error()
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify(req.url==='/agent'?await guidance(id):await explain(id,lang)))
   }
   if(req.method==='GET'&&req.url==='/mode'){
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify({mode:config.provider==='ollama'?'Local Ollama':config.provider==='openai'&&config.key?'External OpenAI':'Local guide'}))
   }
   const file=req.url==='/'?'pass/index.html':req.url.slice(1)
   if(!['pass/index.html','pass/ui.mjs','pass/style.css','pass/engine.mjs','pass/value.mjs','ml/model.mjs','ml/base.json','ml/stress.json','lab/index.html','lab/ui.mjs','lab/lab.css','lab/pdf.mjs','lab/analysis.mjs','lab/model.mjs','lab/weights.mjs','lab/market.pdf','lab/protected.pdf','lab/vendor/pdf.min.mjs','lab/vendor/pdf.worker.min.mjs','index.html','style.css','app.mjs','core.mjs','parser.mjs','kb.mjs','sample.csv'].includes(file))throw Error()
   res.setHeader('Content-Type',({'json':'application/json','pdf':'application/pdf','html':'text/html','css':'text/css','csv':'text/csv','mjs':'text/javascript'})[file.split('.').pop()]+'; charset=utf-8')
   res.end(await readFile(new URL(file,import.meta.url)))
  }catch{res.writeHead(400);res.end()}
 }).listen(4173,'127.0.0.1',()=>console.log('http://'+host))
}
