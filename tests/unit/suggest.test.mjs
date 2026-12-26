// The optional AI hint: off by default, strict input, and only answers the seller could choose.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {suggest,suggestModel,checkLine} from '../../src/server/suggest.mjs'
const line={cents:-300000,text:'STALL SPACE MONTHLY',time:'14:10',typical:100}
const reply=category=>async()=>({ok:true,json:async()=>({message:{content:JSON.stringify({category})}})})
test('off unless a local model is named',async()=>{
 delete process.env.SUGGEST_MODEL;assert.equal(suggestModel(),null)
 let calls=0;assert.deepEqual(await suggest(line,{send:async()=>{calls++}}),{id:null});assert.equal(calls,0)
 process.env.SUGGEST_MODEL='gpt-oss:120b-cloud';assert.equal(suggestModel(),null)
 process.env.SUGGEST_MODEL='gemma4:12b';assert.equal(suggestModel(),'gemma4:12b');delete process.env.SUGGEST_MODEL
})
test('sends one masked line to this computer and returns a category',async()=>{
 let url,body
 const r=await suggest(line,{model:'m',send:async(u,o)=>{url=u;body=o.body;return reply('rent')()}})
 assert.deepEqual(r,{id:16});assert.equal(new URL(url).hostname,'127.0.0.1');assert.match(body,/OUT 3000 THB at 14:10: STALL SPACE MONTHLY/)
})
test('rejects a category for the wrong direction, unusable replies and failures',async()=>{
 for(const send of [reply('salary'),reply('invented'),async()=>({ok:false}),async()=>{throw Error('offline')}])
  assert.deepEqual(await suggest(line,{model:'m',send}),{id:null})
})
test('refuses unmasked numbers, extra fields and bad values',()=>{
 for(const bad of [{...line,text:'ACC 1234567'},{...line,sender:'x'},{...line,cents:0},{...line,time:'x'},{...line,text:''}])assert.throws(()=>checkLine(bad))
})
