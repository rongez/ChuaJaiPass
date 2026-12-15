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
   if(req.method==='POST'&&req.url==='/help'&&req.headers.origin==='http://'+host&&req.headers['content-type']==='application/json'){
    let body=''
    for await(const chunk of req){body+=chunk;if(body.length>64)throw Error()}
    const {id,lang}=JSON.parse(body)
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify(await explain(id,lang)))
   }
   if(req.method==='GET'&&req.url==='/mode'){
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify({mode:config.provider==='ollama'?'Local Ollama':config.provider==='openai'&&config.key?'External OpenAI':'Local guide'}))
   }
   const file=req.url==='/'?'index.html':req.url.slice(1)
   if(!['index.html','style.css','app.mjs','core.mjs','parser.mjs','kb.mjs','sample.csv'].includes(file))throw Error()
   res.setHeader('Content-Type',({'html':'text/html','css':'text/css','csv':'text/csv','mjs':'text/javascript'})[file.split('.')[1]]+'; charset=utf-8')
   res.end(await readFile(new URL(file,import.meta.url)))
  }catch{res.writeHead(400);res.end()}
 }).listen(4173,'127.0.0.1',()=>console.log('http://'+host))
}
