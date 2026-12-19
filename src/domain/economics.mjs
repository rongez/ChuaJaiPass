// Lender workflow economics for the demo simulator: review cost, savings, break-even, ROI and loan contribution.
// Pure function. All inputs are the lender's own assumptions.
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
