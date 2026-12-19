export function demo(){
 const rows=[]
 for(let m=1;m<=3;m++){
  function add(day,time,amount,channel,desc,sender='',account='A'){
   rows.push({date:'2026-0'+m+'-'+String(day).padStart(2,'0'),time,cents:amount*100,channel,own:desc.includes('OWN'),masked:desc,sender,account,bankName:account==='A'?'KBANK':'SCB'})
  }
  for(let d=1;d<=24;d++){
   add(d,'07:12',680+m*20,'QRM','K SHOP QR PAYMENT REF728761')
   add(d,'08:20',65+d,'PP','PROMPTPAY TRF FR CUSTOMER '+d,'P'+(m*100+d),'B')
  }
  add(5,'20:15',2000,'PP','TRANSFER FROM PERSONAL','P01')
  add(8,'09:00',-1500,'TRF','TRANSFER TO OWN')
  add(8,'09:01',1500,'TRF','TRF FR OWN','','B')
  add(9,'07:30',-180,'REV','QR REFUND')
  add(12,'13:20',-6800,'BILL','SUPPLIER STOCK')
  add(19,'11:30',-2050,'BILL','STALL RENT')
  add(22,'18:00',-1800,'BILL','HOUSEHOLD')
  add(26,'12:45',-900,'BILL','LOAN PAYMENT')
 }
 return rows
}
export function economics({minutes,wage,approval,fee,remaining,volume,setup,funding,principal,interest,months,loss,inference=0,review=100,overhead=0,acquisition=0}){
 const manual=minutes*wage/60/(approval/100)
 const perCase=remaining*wage/60*(review/100)+inference
 const after=perCase/(approval/100)+fee
 const saving=manual-after
 const recurring=saving*volume-overhead
 const net=recurring-setup
 const contribution=interest-after-acquisition-overhead/volume-principal*.5*(funding/100)*months/12-principal*loss/100
 return {manual,after,saving,net,contribution,recurring,applications:volume/(approval/100),
  perCase:perCase+fee*approval/100,roi:setup?net/setup*100:null,payback:recurring>0?12*setup/recurring:null,
  breakEven:saving>0?Math.ceil((setup+overhead)/saving):null}
}
