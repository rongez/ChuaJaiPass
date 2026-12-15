export const bot='https://www.bot.or.th/en/financial-innovation/sustainable-finance/Responsible-Lending.html'
export const kb=[
 ['Sales rule','Only positive credits labeled QR merchant sale count. “Verified” means reviewed by demo rules, without bank confirmation.','นับเฉพาะเงินเข้าที่จัดเป็นยอดขาย QR ตามกฎสาธิต ธนาคารไม่ได้ยืนยัน'],
 ['Transfer rule','Moving money between your own accounts adds no customer sales.','การโอนระหว่างบัญชีของตนเองไม่ใช่ยอดขาย'],
 ['Refund rule','Refunds and reversals are excluded. Gross sales do not net them against earlier payments.','ไม่นับรายการคืนเงินหรือกลับรายการ และไม่หักออกจากยอดขายเดิม'],
 ['Other rule','Unclear entries stay outside sales until reviewed. Cash is invisible here.','ไม่นับรายการที่ไม่ชัดเจน ระบบไม่เห็นเงินสด'],
 ['Consent','Statements stay in this tab. Reset clears the session. Only predefined help topics can reach the explanation service.','ข้อมูลอยู่ในแท็บนี้ รีเซ็ตเพื่อล้างข้อมูล ส่งเฉพาะหัวข้อความช่วยเหลือที่กำหนดไว้'],
 ['V1 blueprint','The illustrative index weights QR flow, tenure, inventory and obligations at 35/25/20/20. It cannot predict default.','ตัวอย่างใช้น้ำหนักกระแสเงิน QR ระยะเวลาเช่า สินค้า และภาระหนี้ 35/25/20/20 ไม่ใช้ทำนายการผิดนัด'],
 ['Bank of Thailand · Responsible Lending Guidelines','The BOT describes responsible lending guidelines. This demo has no regulatory endorsement and makes no credit decision.','ธปท. เผยแพร่แนวทางการให้สินเชื่ออย่างรับผิดชอบ ระบบสาธิตนี้ไม่ได้รับการรับรองและไม่ตัดสินสินเชื่อ']
]
export function topic(q,label){
 if(/loan|qualif|approv|default|eligible|กู้|อนุมัติ|สินเชื่อ/i.test(q))return -1
 if(/privacy|consent|store|ข้อมูล/i.test(q))return 4
 if(/weight|score|คะแนน/i.test(q))return 5
 if(/guideline|regulat|ธปท/i.test(q))return 6
 if(/why|count|sale|ทำไม|ยอดขาย/i.test(q))return label
 return -1
}
