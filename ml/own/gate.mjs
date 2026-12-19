// Show how the new version compares with the one in use, on your held-out real lines, before switching.
// Advisory only: the version in use may already have learned from those same lines, which flatters it.
import {readFileSync,readdirSync} from 'node:fs'
const dir=new URL('./models/',import.meta.url)
const num=f=>Number(f.match(/v(\d+)/)[1])
const latest=readdirSync(dir).filter(f=>/^(chuajai|own)-v\d+\.report\.json$/.test(f)).sort((a,b)=>num(a)-num(b)).at(-1)
const r=JSON.parse(readFileSync(new URL(latest,dir))).real
if(r.current_model){
 const a=r.current_model,b=r.with_your_labels.model,pct=v=>v==null?'–':(100*v).toFixed(1)+'%'
 console.log(`Real test lines: ${r.test_rows}. In use ${a.version}: macro-F1 ${a.macro_f1}, false-sale value ${pct(a.false_sale_value_share)}. New: macro-F1 ${b.macro_f1}, false-sale value ${pct(b.false_sale_value_share)}.`)
 if(b.macro_f1+0.02<a.macro_f1)console.log('The new version scores lower. Check the report. Roll back any time with: node ml/own/promote.mjs '+a.version)
}
