// Stable reason codes with English and Thai text.
// Add new codes at the end; never reuse or renumber one, so stored records stay readable.
// `blocks: true` means the case cannot go to a lender until the reason is cleared.
export const REASONS=Object.freeze({
 // Evidence gates (checklist)
 CJ01:{en:'Check unmatched numeric lines against the original PDF.',th:'ตรวจสอบบรรทัดตัวเลขที่อ่านไม่ได้กับ PDF ต้นฉบับ',blocks:true},
 CJ02:{en:'Review unclassified entries.',th:'ตรวจสอบรายการที่ยังไม่ได้จัดประเภท',blocks:true},
 CJ03:{en:'Confirm which deposits are customer payments.',th:'ยืนยันว่ารายการเงินเข้าใดเป็นเงินจากลูกค้า',blocks:true},
 CJ04:{en:'Add statements covering at least three consecutive months.',th:'เพิ่มรายการเดินบัญชีให้ครบอย่างน้อยสามเดือนติดกัน',blocks:true},
 CJ05:{en:'Confirm the dates, payment labels and missing obligations.',th:'ยืนยันวันที่ ประเภทรายการ และภาระหนี้ที่ยังไม่แสดง',blocks:true},
 // Grade (kept share of sales)
 CJ10:{en:'Kept share of sales is at least 40% with three consecutive months.',th:'เงินคงเหลือไม่น้อยกว่า 40% ของยอดขาย และมีข้อมูลสามเดือนติดกัน',blocks:false},
 CJ11:{en:'Kept share of sales is 25% to under 40%.',th:'เงินคงเหลือ 25% ถึงต่ำกว่า 40% ของยอดขาย',blocks:false},
 CJ12:{en:'Kept share of sales is 10% to under 25%.',th:'เงินคงเหลือ 10% ถึงต่ำกว่า 25% ของยอดขาย',blocks:false},
 CJ13:{en:'Kept share of sales is under 10%. A person reviews the case.',th:'เงินคงเหลือต่ำกว่า 10% ของยอดขาย ต้องให้เจ้าหน้าที่ตรวจสอบ',blocks:false},
 CJ14:{en:'Kept share is 40% or more but three consecutive months are not shown.',th:'เงินคงเหลือ 40% ขึ้นไป แต่ยังไม่ครบสามเดือนติดกัน',blocks:true},
 CJ20:{en:'Some labels were changed by hand.',th:'มีการแก้ไขประเภทรายการด้วยตนเอง',blocks:false},
 // Decision engine
 CJ30:{en:'Evidence score is in the ready band.',th:'คะแนนหลักฐานอยู่ในช่วงพร้อมส่งผู้ให้กู้',blocks:false},
 CJ31:{en:'Requested monthly payment is above the guideline. A smaller payment fits.',th:'ค่างวดที่ขอสูงกว่าแนวทาง ควรลดค่างวด',blocks:false},
 CJ32:{en:'Evidence score is in the review band. A person decides.',th:'คะแนนหลักฐานอยู่ในช่วงที่ต้องให้เจ้าหน้าที่พิจารณา',blocks:false},
 CJ33:{en:'Evidence score is in the not-ready band.',th:'คะแนนหลักฐานยังไม่ถึงเกณฑ์',blocks:false},
 CJ34:{en:'Latest month sales dropped sharply against earlier months.',th:'ยอดขายเดือนล่าสุดลดลงมากเมื่อเทียบกับเดือนก่อน',blocks:false},
 CJ35:{en:'A month in the period shows no sales.',th:'มีเดือนที่ไม่มียอดขาย',blocks:false},
 CJ36:{en:'Debt repayments are a large share of sales.',th:'การชำระหนี้เป็นสัดส่วนสูงเมื่อเทียบกับยอดขาย',blocks:false},
 CJ37:{en:'No loan request given, so affordability was left out of the score.',th:'ไม่ได้ระบุค่างวด จึงไม่ได้รวมความสามารถในการชำระในคะแนน',blocks:false},
 CJ38:{en:'Requested payment is above the guideline and the evidence score is outside the resize band.',th:'ค่างวดสูงกว่าแนวทาง และคะแนนอยู่นอกช่วงที่ลดค่างวดได้',blocks:false},
 // Statement checks
 CJ40:{en:'The statement has a mistake a genuine one cannot have. Get a new copy from the bank.',th:'รายการเดินบัญชีมีข้อผิดพลาดที่ไม่ควรมีในเอกสารจริง โปรดขอฉบับใหม่จากธนาคาร',blocks:true},
 CJ41:{en:'The statement checks found something a person must compare with the bank original.',th:'การตรวจรายการเดินบัญชีพบจุดที่เจ้าหน้าที่ต้องเทียบกับต้นฉบับของธนาคาร',blocks:false}
})

export function explain(codes,lang='en'){return codes.map(code=>({code,text:REASONS[code]?.[lang]??code}))}
