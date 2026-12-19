export function behavior(rows){
 const grouped=new Map(),buckets={day:new Map(),week:new Map(),month:new Map()}
 const amounts=rows.map(r=>Math.abs(r.cents)).sort((a,b)=>a-b)
 const median=amounts[amounts.length>>1]
 for(const r of rows){
  const key=r.sender||r.tags?.join('/')||r.masked
  if(!grouped.has(key))grouped.set(key,[])
  grouped.get(key).push(r)
  const week=new Date(r.date+'T00:00:00Z')
  week.setUTCDate(week.getUTCDate()-(week.getUTCDay()+6)%7)
  for(const [mode,k] of [['day',r.date],['week',week.toISOString().slice(0,10)],['month',r.date.slice(0,7)]]){
   const map=buckets[mode],v=map.get(k)||{sales:0,out:0}
   const l=r.override??r.suggested
   if(l<2)v.sales+=r.cents
   if(l!==2&&l!==9&&r.cents<0)v.out-=r.cents
   map.set(k,v)
  }
  r.large=!!median&&Math.abs(r.cents)>5*median
 }
 for(const group of grouped.values()){
  const repeated=new Set(group.map(r=>r.date.slice(0,7))).size>1
  const byAmount=new Map()
  for(const r of group){
   if(!byAmount.has(r.cents))byAmount.set(r.cents,new Set())
   byAmount.get(r.cents).add(r.date.slice(0,7))
  }
  for(const r of group)r.recurring=repeated&&byAmount.get(r.cents).size>1
 }
 return buckets
}
