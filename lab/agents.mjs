import {readFileSync} from 'node:fs'
import {explain,config} from '../src/server/provider.mjs'
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const agents=['intake','labels','cash','score','terms'].map(name=>({
 ...JSON.parse(read('agents/'+name+'/KB.json')),skill:read('agents/'+name+'/SKILL.md')
}))
for(const name of ["source", "identity", "sales", "expenses", "flows", "grade", "dispute"]){
 const dir='../pass/agents/'+name+'/'
 agents.push({...JSON.parse(read(dir+'KB.json')),skill:read(dir+'SKILL.md')})
}
export async function guidance(id,settings=config,send=fetch){
 if(!Number.isInteger(id)||!agents[id])throw Error()
 const {title,options,skill}=agents[id]
 return {...await explain(0,1,settings,send,{title,options,skill}),title}
}
