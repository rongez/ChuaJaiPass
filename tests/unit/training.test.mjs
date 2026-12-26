import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,existsSync} from 'node:fs'

const root=new URL('../../',import.meta.url)
const read=p=>readFileSync(new URL(p,root),'utf8')

test('training comparison picks the recipe with the best real-line score',()=>{
 const d=JSON.parse(read('docs/experiments/training.json'))
 const real=c=>c.scores.real_heldout
 const best=d.candidates[d.winner_index]
 assert.equal(best.candidate.name,d.winner)
 for(const [i,c] of d.candidates.entries()){
  const a=real(c),b=real(best)
  assert(a.accuracy<b.accuracy||(a.accuracy===b.accuracy&&i>=d.winner_index)||(a.accuracy===b.accuracy&&(a.false_sale_value_share??0)>(b.false_sale_value_share??0)),
   c.candidate.name+' should not beat the winner on real lines')
 }
 // no real line may be in the training rows of the main score
 for(const c of d.candidates)assert.equal(c.scores.train_rows.real,undefined)
 assert.equal(d.real_lines.count,real(best).rows)
})

test('every data source in the comparison names where it came from',()=>{
 const d=JSON.parse(read('docs/experiments/training.json'))
 for(const [name,s] of Object.entries(d.data_sources)){
  assert(s.what,name+' needs a description')
  if(name==='public_thai'||name==='us_categories'){assert.match(s.url,/^https:\/\/huggingface\.co\/datasets\//);assert(s.hash,name+' needs a file hash')}
 }
 const notices=read('THIRD_PARTY_NOTICES.md')
 assert.match(notices,/Netra-Thai-Accounting-Synth/)
 assert.match(notices,/us-bank-transaction-categories-v2/)
})

test('model in use matches the documented winner recipe',()=>{
 const current=read('ml/own/models/CURRENT').trim()
 assert.match(read('docs/model-status-and-go-live.md'),new RegExp(current))
 const card=read('docs/model-cards/classifier.md')
 assert.match(card,/training\.md/)
 assert.match(card,/model-status-and-go-live\.md/)
})

test('agent KB files keep the two-option shape and SKILL files name current tools',()=>{
 for(const base of ['pass/agents/','lab/agents/']){
  for(const name of readdirSync(new URL(base,root))){
   const dir=base+name+'/'
   if(!existsSync(new URL(dir+'KB.json',root)))continue
   const kb=JSON.parse(read(dir+'KB.json'))
   assert.equal(typeof kb.title,'string',dir)
   assert.equal(kb.options.length,2,dir+' needs exactly two options')
   for(const o of kb.options)assert(o.length>10&&o.length<200,dir+' option length')
   const skill=read(dir+'SKILL.md')
   assert.doesNotMatch(skill,/four-way|uses probabilities/,dir+' mentions the old four-class model')
   assert.match(skill,/\{"choice":0\}/,dir+' keeps the explanation contract')
  }
 }
 assert.doesNotMatch(read('v4/agents/revenue/SKILL.md'),/Host tool: probabilities/)
})
