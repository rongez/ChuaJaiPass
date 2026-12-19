export const scenarios=['Fresh market','Restaurant','Dessert café · two branches','Jewelry','Mixed accounts','Multiple banks','Ambiguous supplier','Family transfers','Seasonal sales','Incomplete history']
export function scenario(rows,i){
 if(i===9)return rows.filter(r=>r.date.startsWith('2026-01'))
 if(i===8)for(const r of rows)if(r.channel==='QRM'&&r.date.startsWith('2026-02'))r.cents=Math.round(r.cents*.35)
 const texts=['','MAKRO','PACKAGING','DIAMOND STOCK','VET PET SHOP','','MAKRO','TRANSFER FAMILY','','']
 if(texts[i])for(const r of rows)if(r.masked==='SUPPLIER STOCK'){
  r.masked=texts[i];r.sender='M02';r.account=i===2&&r.date.startsWith('2026-02')?'B':'A'
 }
 if(i===5)for(const r of rows)if(r.own){r.own=false;r.masked=r.cents<0?'TRANSFER OUT':'TRANSFER IN'}
 if(i===7)for(const r of rows)if(r.sender==='P01')r.cents=8800
 return rows
}
