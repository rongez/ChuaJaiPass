"""Tum's domain rule as code, used to label lines that have no human label (public statements).

Money in  -> sale, unless it is clearly not from a customer:
             refund/reversal, own-account transfer, salary, interest -> their own labels,
             an unusually large credit -> capital_in (owner capital, family money, loan).
Money out -> stock_purchase (buying goods for sale), unless it is clearly something else:
             cash withdrawal, fees, tax, utility and service bills, loan or card payments -> other.

"Unusually large" (same numbers as CAPITAL_RULE in src/config/policy.mjs; keep both in step):
  amount >= 10,000 baht AND (>= 5x the statement's median credit OR a round thousand and >= 3x it).
Scores against these labels measure agreement with the rule, not real accuracy.
"""
import re
CAPITAL_MIN_BAHT, CAPITAL_REL, CAPITAL_REL_ROUND = 10000, 5, 3

REFUND = re.compile(r'REFUND|REVERS|RETURN|คืนเงิน|ยกเลิกรายการ', re.I)
OWN = re.compile(r'\bSELF\b|\bOWN\b|โอนเอง|บัญชีตนเอง|ระหว่างบัญชี', re.I)
LOAN_IN = re.compile(r'LOAN DISBURSE|เงินกู้|สินเชื่อเข้า|LOAN PROCEEDS', re.I)
SALARY = re.compile(r'เงินเดือน|PAYROLL|SALARY', re.I)
INTEREST = re.compile(r'ดอกเบี้ย|INTEREST|ปันผล|DIVIDEND', re.I)
NOT_STOCK = re.compile(r'ATM|ถอนเงิน|ค่าธรรมเนียม|\bFEE\b|ภาษี|WITHHOLDING|TAX|ชำระบิล|ชำระค่าบริการ|BILL PAYMENT|MEA|PEA|ค่าไฟ|ค่าน้ำ|ประปา|'
                       r'โทรศัพท์|อินเทอร์เน็ต|บรอดแบนด์|ไฟเบอร์|นิติบุคคล|ประกัน|ผ่อน|บัตรเครดิต|LOAN PAYMENT|INSTALLMENT|HOUSEHOLD', re.I)

def is_capital(baht, typical):
    if baht < CAPITAL_MIN_BAHT or typical <= 0: return False
    rel = baht / typical
    return rel >= CAPITAL_REL or (baht % 1000 == 0 and rel >= CAPITAL_REL_ROUND)

def weak_label(text, cents, typical):
    """typical: median credit of the same statement, in baht."""
    t = text or ''
    if REFUND.search(t): return 'refund_reversal'
    if OWN.search(t): return 'own_transfer'
    if cents > 0:
        if LOAN_IN.search(t): return 'capital_in'
        if SALARY.search(t) or INTEREST.search(t): return 'other'
        return 'capital_in' if is_capital(cents / 100, typical) else 'sale'
    return 'other' if NOT_STOCK.search(t) else 'stock_purchase'
