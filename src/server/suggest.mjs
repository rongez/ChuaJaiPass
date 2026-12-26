// Optional hint for a payment the app is unsure about: a language model on this computer suggests one category.
// Off unless SUGGEST_MODEL names an installed Ollama model, for example SUGGEST_MODEL=gemma4:12b. Local mode only.
// The hint never changes a category: the seller taps a choice, or nothing happens. Only the masked wording, direction,
// amount, time and typical credit are sent, and only to 127.0.0.1. Test results: docs/experiments/README.md, section D.
import {readFileSync} from 'node:fs'
import {CATEGORIES,CLASS_LABEL,fits} from '../domain/classifier.mjs'
const prompt=JSON.parse(readFileSync(new URL('../config/suggest-prompt.json',import.meta.url),'utf8'))
const classes=[...new Set(CATEGORIES.filter(c=>c.train&&c.id!==0).map(c=>c.train))] // same order as the tested prompt
const system=prompt.intro+'\n'+classes.map(c=>'- '+c+': '+prompt.guide[c]).join('\n')+'\n'+prompt.outro
const format={type:'object',properties:{category:{type:'string',enum:classes}},required:['category']}
export const suggestModel=()=>{
 const m=process.env.SUGGEST_MODEL||''
 return /^[a-zA-Z0-9._-]+(:[a-zA-Z0-9._-]+)?$/.test(m)&&!/cloud/i.test(m)?m:null
}
export function checkLine(x){
 if(!x||Object.keys(x).sort().join()!=='cents,text,time,typical')throw Error('Send cents, text, time and typical only.')
 if(!Number.isSafeInteger(x.cents)||x.cents===0||!(x.typical>=0&&x.typical<1e9))throw Error('Bad amount.')
 if(typeof x.text!=='string'||!x.text||x.text.length>160||/\d{6,}/.test(x.text))throw Error('Bad or unmasked text.')
 if(x.time!==''&&!/^\d\d:\d\d$/.test(x.time))throw Error('Bad time.')
 return x
}
// Returns {id} of a category that fits the direction, or {id:null} when there is no usable answer.
export async function suggest(line,{model=suggestModel(),send=fetch}={}){
 const x=checkLine(line)
 if(!model)return {id:null}
 const content=(x.cents>0?'IN ':'OUT ')+(Math.abs(x.cents)/100).toFixed(0)+' THB at '+(x.time||'unknown time')+': '+x.text+' (typical money in: '+x.typical.toFixed(0)+' THB)'
 try{
  const r=await send('http://127.0.0.1:11434/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(60000),
   body:JSON.stringify({model,stream:false,think:false,format,keep_alive:'5m',options:{temperature:0,seed:7,num_predict:40,num_ctx:2048},
    messages:[{role:'system',content:system},{role:'user',content}]})})
  if(!r.ok)return {id:null}
  const id=CLASS_LABEL[JSON.parse((await r.json()).message.content).category]
  return {id:id!=null&&id!==8&&fits(id,x.cents)?id:null}
 }catch{return {id:null}}
}
