// Data retention for the training label file (real/work/labels/app-labels.csv, git-ignored, mode 0600).
// Deletes label lines saved more than N days ago. Run it yourself; nothing deletes automatically.
// Usage: node real/retention.mjs --older-than-days 365 [--dry-run]
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
const file=new URL('./work/labels/app-labels.csv',import.meta.url)
const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:undefined}
const days=Number(arg('--older-than-days')),dry=process.argv.includes('--dry-run')
if(!(days>0)){console.error('Usage: node real/retention.mjs --older-than-days <days> [--dry-run]');process.exit(1)}
if(!existsSync(file)){console.log('No label file. Nothing to delete.');process.exit(0)}
const [head,...lines]=readFileSync(file,'utf8').trimEnd().split('\n')
const col=head.split(',').indexOf('saved_at'),cut=Date.now()-days*864e5
// saved_at is the last column and never contains a comma.
const keep=lines.filter(l=>{const t=Date.parse(l.slice(l.lastIndexOf(',')+1));return !(col>=0&&Number.isFinite(t)&&t<cut)})
console.log(`${lines.length-keep.length} of ${lines.length} label lines are older than ${days} days.`)
if(!dry&&keep.length<lines.length){writeFileSync(file,[head,...keep].join('\n')+'\n',{mode:0o600});console.log('Deleted. Retrain to remove them from the next model; earlier model files still reflect them until deleted.')}
