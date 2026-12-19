export const profiles={KHIT:['Khit Bar & Restaurant','restaurant',1],KANOM:['KanomnomCha','cafe',2],DIAMOND:['Tum Diamond Shop','jewelry',1],FRESH_MARKET_VENDOR:['Fresh market stall','market',1],PERSONAL:['Personal','personal',1],UNKNOWN:['Unknown','unknown',1]}
export const taxonomy={
 sales:[],business_cost:'ingredients beverages_alcohol packaging staff_salary staff_benefit rent utilities equipment repair_maintenance marketing_ads delivery_platform_fee bank_fee software_subscription transport_logistics cleaning_supplies other_cost'.split(' '),
 personal:'family_support household pets car_personal food_dining shopping health education travel entertainment other_personal'.split(' '),
 debt_payment:'loan_principal loan_interest credit_card_settlement vehicle_installment leasing unknown_debt_payment'.split(' '),
 refund:[],owner_transfer:[],tax_government:[],capital_expenditure:[],inventory_purchase:[],owner_capital:[],loan_proceeds:[],uncategorized:[]}
export const directions={IN:['sales','refund','owner_transfer','owner_capital','loan_proceeds','uncategorized'],OUT:Object.keys(taxonomy).filter(k=>!['sales','owner_capital','loan_proceeds'].includes(k))}
export const signals={
 grocery:/MAKRO|LOTUS|BIG C|TOPS|แม็คโคร|ซูเปอร์/,platform:/GRAB|LINE MAN|ROBINHOOD|SHOPEE|แพลตฟอร์ม/,commission:/COMMISSION|ค่าคอม/,rent:/RENT|ค่าเช่า/,stock:/STOCK|SUPPLIER|INVENTORY|วัตถุดิบ|ซื้อสินค้า/,pet:/VET|PET SHOP|สัตว์เลี้ยง/,debt:/LOAN PAYMENT|KTC|INSTALLMENT|CREDIT CARD|ผ่อน|ลีสซิ่ง/,proceeds:/DISBURSEMENT|LOAN PROCEEDS|เงินกู้เข้า/,power:/ELECTRICITY|UTILITY|ค่าไฟ|ค่าน้ำ/,tax:/VAT|SSO|ภาษี|ประกันสังคม/,wages:/SALARY|PAYROLL|เงินเดือน/,fee:/FEE|ค่าธรรมเนียม/,equipment:/OVEN|REFRIGERATOR|อุปกรณ์/,refund:/REFUND|REVERSAL|คืนเงิน/,transfer:/TRANSFER|โอนเงิน/,qr:/QR|PROMPTPAY|พร้อมเพย์/,cash:/ATM|CASH WITHDRAWAL|ถอนเงิน/,family:/HOUSEHOLD|ครอบครัว/,packaging:/PACKAGING|บรรจุภัณฑ์/,merchant:/QR SALE|MERCHANT|รับเงิน QR/,jewelry:/GEMSTONE|DIAMOND|เพชร/}
export const hints=text=>Object.keys(signals).filter(k=>signals[k].test(text.toUpperCase()))
export function context(r,profile,memory,consent){
 const tags=r.tags||hints(r.masked)
 return {consent,direction:r.cents>0?'IN':'OUT',industry:profile.industry,tags,amount:Math.abs(r.cents)>200000?'large':'small',
 frequency:r.frequency>1?'repeated':'unknown',timing:r.time?Number(r.time.slice(0,2))<14?'early':'late':'unknown',
 owner:!!(r.own||r.initial===1),mirror:!!r.mirror,personal:!!r.personal,known:profile.relationship||'unknown',
 prediction:r.pred,memory:memory?.category||'none'}
}
export const toLabel={sales:1,business_cost:4,personal:5,debt_payment:6,refund:3,owner_transfer:2,tax_government:7,capital_expenditure:7,inventory_purchase:7,owner_capital:7,loan_proceeds:7,uncategorized:8}
export function validInput(x){
 const enums={industry:['restaurant','cafe','market','jewelry','personal','unknown'],amount:['small','large'],timing:['early','late','unknown'],frequency:['repeated','unknown'],prediction:['sale','own_transfer','refund_reversal','other'],known:['supplier','staff','owner','unknown','customer','family'],memory:['none',...Object.keys(taxonomy)],direction:['IN','OUT']}
 return !!x&&x.consent===true&&Object.keys(x).length===Object.keys(enums).length+5&&['owner','personal','mirror'].every(k=>typeof x[k]==='boolean')&&Object.entries(enums).every(([k,a])=>a.includes(x[k]))&&Array.isArray(x.tags)&&x.tags.length<=24&&x.tags.every(t=>typeof t==='string'&&Object.hasOwn(signals,t))
}
