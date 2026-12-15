import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {kb} from './kb.mjs'
export async function explain(id,lang,key,send=fetch){
 if(!Number.isInteger(id)||id<0||id>=kb.length||![1,2].includes(lang))throw Error()
 const answer=kb[id][lang], fallback={answer,mode:'Local guide'}
 if(!key)return fallback
 const options=[answer,(lang===1?'In this demo, ':'ในตัวอย่างนี้ ')+answer]
 try{
  const r=await send('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),body:JSON.stringify({model:'gpt-4.1-mini',store:false,input:'Return exactly one of these approved explanations verbatim in the given language. Choose the clearest for a market vendor. '+JSON.stringify(options)})})
  const result=(await r.json()).output.find(x=>x.type==='message').content[0].text.trim()
  if(options.includes(result))return {answer:result,mode:'AI-selected guide'}
 }catch{}
 return fallback
}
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
    return res.end(JSON.stringify(await explain(id,lang,process.env.OPENAI_API_KEY)))
   }
   const file=req.url==='/'?'index.html':req.url.slice(1)
   if(!['index.html','style.css','app.mjs','core.mjs','parser.mjs','kb.mjs','sample.csv'].includes(file))throw Error()
   res.setHeader('Content-Type',({'html':'text/html','css':'text/css','csv':'text/csv','mjs':'text/javascript'})[file.split('.')[1]]+'; charset=utf-8')
   res.end(await readFile(new URL(file,import.meta.url)))
  }catch{res.writeHead(400);res.end()}
 }).listen(4173,'127.0.0.1',()=>console.log('http://'+host))
}
