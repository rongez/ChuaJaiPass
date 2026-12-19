import {readFileSync} from 'node:fs'
import {kb} from '../../kb.mjs'

const skill=readFileSync(new URL('../../SKILL.md',import.meta.url),'utf8')
const localURL='http://127.0.0.1:11434/api/chat'
const remoteURL='https://api.openai.com/v1/responses'
export const config={
 provider:process.env.LLM_PROVIDER??'ollama',
 model:process.env.OLLAMA_MODEL||'llama3.2:3b',
 key:process.env.ENABLE_EXTERNAL_LLM==='true'?process.env.OPENAI_API_KEY:undefined
}
export async function explain(id,lang,{provider,model,key}=config,send=fetch,agent){
 if(!Number.isInteger(id)||id<0||id>=kb.length||![1,2].includes(lang))throw Error()
 const answer=agent?.options[0]??kb[id][lang], fallback={answer,mode:'Local guide'}
 const local=provider==='ollama'
 if(local ? !/^[a-zA-Z0-9._-]+(:[a-zA-Z0-9._-]+)?$/.test(model||'')||/cloud/i.test(model) : provider!=='openai'||!key)return fallback
 const options=agent?.options??[answer,kb[id][lang+2]]
 const policy=agent?.skill??skill
 const prompt=JSON.stringify({source:agent?.title??kb[id][0],language:lang===1?'English':'Thai',options})
 const schema={type:'object',properties:{choice:{type:'integer',enum:[0,1]}},required:['choice'],additionalProperties:false}
 const headers={'Content-Type':'application/json'}
 let body
 if(local){
  body={model,stream:false,options:{temperature:0,num_predict:32},format:schema,
   messages:[{role:'system',content:policy},{role:'user',content:prompt}]}
 }else{
  headers.Authorization='Bearer '+key
  body={model:'gpt-4.1-mini',store:false,instructions:policy,input:prompt,
   text:{format:{type:'json_schema',name:'guide',strict:true,schema}}}
 }
 try{
  const r=await send(local?localURL:remoteURL,{method:'POST',headers,redirect:'error',
   signal:AbortSignal.timeout(local?30000:10000),body:JSON.stringify(body)})
  if(!r.ok)return fallback
  const data=await r.json()
  const result=JSON.parse(local?data.message.content:data.output.find(x=>x.type==='message').content[0].text)
  if(Object.keys(result).length===1&&[0,1].includes(result.choice))
   return {answer:options[result.choice],mode:local?'Ollama · '+model:'OpenAI · external'}
 }catch{}
 return fallback
}
