"""The transaction search box: what it understands and whether one entry matches (split out of book.py in 1.81.19)."""
import re
import unicodedata
from decimal import Decimal, InvalidOperation

# 1.81.16 (整合規劃 ⚡): the transaction search understands amounts and several words. Every word must match (AND):
#   1280      the amount is 1280 (or the text has 1280 in it, e.g. an invoice number in a note)
#   >500 <500 >=500 <=500 =500     amounts compared (in the entry's own currency)
#   100-300   100~300   an amount from 100 to 300 (or that text, e.g. 12-25 in a note)
#   -字       leave out entries whose text has 字
#   "兩 個字"  a phrase with a space in it
# Text is the note, category, tags and account names, as before; full-width signs and digits (＞、－、１２) count too.
_Q_NUM = r"(?:\d[\d,]*(?:\.\d+)?|\.\d+)"
_Q_CMP = re.compile(r"^(>=|<=|>|<|=)(" + _Q_NUM + r")$")
_Q_RANGE = re.compile(r"^(" + _Q_NUM + r")[-~](" + _Q_NUM + r")$")
_Q_ONE = re.compile(r"^" + _Q_NUM + r"$")


def _q_dec(t):
    try:
        return Decimal(t.replace(",", ""))
    except InvalidOperation:
        return None


def parse_tx_query(q):
    """'午餐 >100 -公司' -> [('text', '午餐'), ('amt', '>', 100), ('not', '公司')]. Empty / blank -> []."""
    q = unicodedata.normalize("NFKC", q or "").strip().lower()
    out = []
    for raw in re.findall(r'-?"[^"]*"|\S+', q):
        neg = raw.startswith("-") and len(raw) > 1 and not _Q_RANGE.match(raw)
        t = raw[1:] if neg else raw
        if t.startswith('"') and t.endswith('"') and len(t) >= 2:
            t = t[1:-1].strip()
            if t:
                out.append(("not" if neg else "text", t))
            continue
        if neg:
            out.append(("not", t))
            continue
        m = _Q_CMP.match(t)
        if m and _q_dec(m.group(2)) is not None:
            out.append(("amt", m.group(1), _q_dec(m.group(2))))
            continue
        m = _Q_RANGE.match(t)
        if m and _q_dec(m.group(1)) is not None and _q_dec(m.group(2)) is not None:
            lo, hi = sorted((_q_dec(m.group(1)), _q_dec(m.group(2))))
            out.append(("range", lo, hi, t))
            continue
        if _Q_ONE.match(t) and _q_dec(t) is not None:
            out.append(("num", _q_dec(t), t))
            continue
        out.append(("text", t))
    return out


def tx_query_hit(terms, hay, amounts):
    """Does an entry with this text (lower case) and these amounts (Decimal, its own currency) match every term?"""
    for term in terms:
        kind = term[0]
        if kind == "text":
            if term[1] not in hay:
                return False
        elif kind == "not":
            if term[1] in hay:
                return False
        elif kind == "num":
            if not (any(a == term[1] for a in amounts) or term[2] in hay or term[2].replace(",", "") in hay):
                return False
        elif kind == "range":
            if not (any(term[1] <= a <= term[2] for a in amounts) or term[3] in hay):      # (「12-25」 in a note is still found)
                return False
        elif kind == "amt":
            op, v = term[1], term[2]
            ok = {">": lambda a: a > v, "<": lambda a: a < v, ">=": lambda a: a >= v, "<=": lambda a: a <= v, "=": lambda a: a == v}[op]
            if not any(ok(a) for a in amounts):
                return False
    return True
