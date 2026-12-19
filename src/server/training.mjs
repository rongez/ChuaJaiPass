// Seller-view training loop: save the seller's labels on this Mac and retrain + switch the model on request.
// Labels go to real/work/labels/app-labels.csv (git-ignored), in the same columns as the "Download labels" file,
// so ml/own/train.py reads both. Retraining runs ml/own/retrain.sh (train → gate → promote).
import {appendFile,mkdir,readFile,stat} from 'node:fs/promises'
import {execFile} from 'node:child_process'
import {dirname} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const root=new URL('../../',import.meta.url)
// CHUAJAI_LABEL_FILE overrides the location (tests use a temp file).
export const LABEL_FILE=process.env.CHUAJAI_LABEL_FILE?pathToFileURL(process.env.CHUAJAI_LABEL_FILE):new URL('real/work/labels/app-labels.csv',root)
import spec from '../config/categories.json' with {type:'json'}
// Model classes and the money direction each may have ('both', 'in' or 'out'), from src/config/categories.json.
const DIR=new Map()
for(const c of spec.categories)if(c.train)DIR.set(c.train,DIR.has(c.train)&&DIR.get(c.train)!==c.dir?'both':c.dir)
export const CLASSES=Object.freeze([...DIR.keys()])
const HEAD='date,time,description,amount,sender_count,app_label,model_version,model_pred,model_conf,label,source,typical,saved_at'
const q=v=>{const s=String(v??'');return /[",\n\r]/.test(s)?'"'+s.replaceAll('"','""')+'"':s}
const text=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\u0000-\u0008\u000b-\u001f]/.test(v)

// Checks one line from the browser. Returns the CSV row or throws.
export function labelRow(x,now=new Date()){
 if(!x||typeof x!=='object')throw Error('bad line')
 if(!/^\d{4}-\d{2}-\d{2}$/.test(x.date??''))throw Error('bad date')
 if(!/^(\d{2}:\d{2}(:\d{2})?)?$/.test(x.time??''))throw Error('bad time')
 if(!text(x.description,200))throw Error('bad description')
 if(!Number.isFinite(x.amount)||x.amount===0||Math.abs(x.amount)>1e9)throw Error('bad amount')
 if(!CLASSES.includes(x.label))throw Error('bad label')
 const dir=DIR.get(x.label)
 if(dir==='in'&&x.amount<0||dir==='out'&&x.amount>0)throw Error('label does not fit direction')
 for(const k of ['app_label','model_version','model_pred'])if(x[k]!=null&&!text(x[k],60))throw Error('bad '+k)
 const n=v=>Number.isFinite(v)?v:''
 return [x.date,x.time||'',x.description,x.amount.toFixed(2),Number.isInteger(x.sender_count)?x.sender_count:0,x.app_label??'',x.model_version??'',x.model_pred??'',
  Number.isFinite(x.model_conf)?x.model_conf.toFixed(3):'',x.label,x.source==='checked'?'checked':'corrected',n(x.typical),now.toISOString()].map(q).join(',')
}

let writing=Promise.resolve()
// Appends lines (array, at most 5,000). Returns how many lines the file now holds.
export async function saveLabels(lines,file=LABEL_FILE){
 if(!Array.isArray(lines)||!lines.length||lines.length>5000)throw Error('bad lines')
 const csv=lines.map(x=>labelRow(x)).join('\n')+'\n'
 const job=writing.then(async()=>{
  await mkdir(new URL('./',file),{recursive:true})
  const exists=await stat(file).then(()=>true,()=>false)
  await appendFile(file,(exists?'':HEAD+'\n')+csv,{mode:0o600})
  return (await readFile(file,'utf8')).trim().split('\n').length-1
 })
 writing=job.catch(()=>{})
 return job
}

let running=null
// Runs the full retrain. One at a time: a second call while one runs gets the same result.
export function retrain(note='app labels',{script='ml/own/retrain.sh',timeout=15*60*1000}={}){
 if(running)return running
 const cwd=fileURLToPath(root)
 // Put this Node first on PATH: the scripts call `node`.
 const env={...process.env,PATH:dirname(process.execPath)+':'+(process.env.PATH||'/usr/bin:/bin')}
 running=new Promise((resolve,reject)=>{
  execFile('sh',[script,String(note).slice(0,80)],{cwd,env,timeout,maxBuffer:8<<20},(error,stdout,stderr)=>{
   running=null
   if(error)return reject(Object.assign(Error('Retraining failed'),{log:(stdout+stderr).slice(-2000)}))
   resolve(summary(stdout))
  })
 })
 return running
}

// What the page shows after a retrain: the new version and its scores, each source kept separate.
export async function summary(log=''){
 const dir=new URL('ml/own/models/',root)
 const version=(await readFile(new URL('CURRENT',dir),'utf8')).trim()
 const report=JSON.parse(await readFile(new URL(version+'.report.json',dir),'utf8'))
 const pick=m=>m&&{macro_f1:m.macro_f1,false_sale_value_share:m.false_sale_value_share,rows:m.rows}
 const real=report.real||{}
 return {version,
  synthetic:pick(report.synthetic_holdout?.base?.model),
  public:pick(report.public_holdout?.model),
  real:real.with_your_labels?{...pick(real.with_your_labels.model),test_rows:real.test_rows,test_from:real.test_from}:{status:real.status||'Not enough real labels to test yet.'},
  realRows:Object.values(report.training_rows?.real||{}).reduce((a,b)=>a+b,0),
  gate:log.split('\n').filter(l=>/^Real test lines|scores lower/.test(l)).join(' ')}
}
