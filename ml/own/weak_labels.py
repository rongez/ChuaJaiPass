"""Tum's domain rule as code, used to label lines that have no human label (public statements, generated lines).

Money in  -> sale, unless it is clearly not from a customer: refund, own-account transfer, a category whose
             words match (loan, salary, rental income, government support, interest, capital), or an
             unusually large credit -> capital_in.
Money out -> stock_purchase (buying goods for sale), unless a category's words match (rent, wages,
             utilities, fees, transport, packaging, equipment, tax, cash withdrawal, debt, personal).

Categories, words and rule order come from src/config/categories.json, the same file the app uses.
"Unusually large" uses CAPITAL_RULE from src/config/policy.mjs (numbers repeated below; keep both in step):
  amount >= 10,000 baht AND (>= 5x the statement's median credit OR a round thousand and >= 3x it).
Scores against these labels measure agreement with the rule, not real accuracy.
"""
import json, os, re
CAPITAL_MIN_BAHT, CAPITAL_REL, CAPITAL_REL_ROUND = 10000, 5, 3
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SPEC = json.load(open(os.path.join(ROOT, 'src', 'config', 'categories.json'), encoding='utf-8'))
CATS = {c['id']: c for c in SPEC['categories']}
TRAIN_CLASSES = list(dict.fromkeys(c['train'] for c in SPEC['categories'] if c.get('train')))
WORDS = {i: re.compile('|'.join(c['words']), re.I) for i, c in CATS.items() if c.get('words')}

REFUND = re.compile(r'REFUND|REVERS|RETURN|คืนเงิน|ยกเลิกรายการ', re.I)
OWN = re.compile(r'\bSELF\b|\bOWN\b|โอนเอง|บัญชีตนเอง|ระหว่างบัญชี', re.I)

def is_capital(baht, typical):
    if baht < CAPITAL_MIN_BAHT or typical <= 0: return False
    rel = baht / typical
    return rel >= CAPITAL_REL or (baht % 1000 == 0 and rel >= CAPITAL_REL_ROUND)

def rule_category(text, cents, channel=''):
    """The first category (by match_order) whose words or channel code match, or None."""
    for i in SPEC['match_order']['in' if cents > 0 else 'out']:
        c = CATS[i]
        if channel and channel in c.get('channels', []): return i
        if i in WORDS and WORDS[i].search(text or ''): return i
    return None

def weak_label(text, cents, typical, channel=''):
    """typical: median credit of the same statement, in baht. Returns a training class."""
    t = text or ''
    if REFUND.search(t): return 'refund_reversal'
    if OWN.search(t): return 'own_transfer'
    i = rule_category(t, cents, channel)
    if i is not None: return CATS[i]['train']
    if cents > 0: return 'capital_in' if is_capital(cents / 100, typical) else 'sale'
    return 'stock_purchase'
