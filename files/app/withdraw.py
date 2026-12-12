"""Cash withdrawals (1.81.18, asked: 領錢): money moves from a bank account (the card's account) to the cash account, and the machine's fee is an expense.

How a withdrawal is recorded (two ordinary entries, nothing new in the database)
- a TRANSFER card account -> cash, note "提領（本行）" or "提領（他行・<bank>）"; transfers are not income or expense.
- an EXPENSE on the card's account, category "手續費", note "提領手續費", at exactly the same time: the fee comes out of the card's own account
  (that is where the bank charges it) and counts as spending. Taking the card to another bank's machine costs a fee (15 per withdrawal by default, changeable; the
  bank may give some free ones a month); the own bank's machine or counter costs nothing, so then there is no second entry.
- the two are found as a pair again by what they are (same account, same time, those notes; the fee's category is not looked at, so renaming or merging
  the category 手續費 does not break a pair), so deleting one asks for both to go and the undo
  puts both back; nothing about the pair is stored anywhere else, so backups, the phone's own copy and the old books need no change.
- the settings ("withdraw"): {"fee": 15, "banks": {"富邦": 15, "郵局": 5}, "free": {"<account id>": n}}: the fee of the bank whose machine was used
  (typed in the form; the default fee for a bank that is not listed), and how many withdrawals a month are free, per card account.
"""
import json

MARK = "提領（"                      # the transfer's note starts with this
MARK_OTHER = "提領（他行"            # ... and with this when another bank's machine was used (these are the ones that are counted for the free ones)
FEE_NOTE = "提領手續費"
FEE_CATEGORY = "手續費"
DEFAULT_FEE = 15


class WithdrawMixin:
    def withdraw_cfg(self, conn) -> dict:
        try:
            d = json.loads(self.get_setting(conn, "withdraw", "{}"))
        except ValueError:
            d = {}
        return self._withdraw_clean(d)

    @staticmethod
    def _withdraw_clean(d) -> dict:
        d = d if isinstance(d, dict) else {}
        fee = d.get("fee")
        fee = fee if isinstance(fee, (int, float)) and not isinstance(fee, bool) and 0 <= fee <= 1000 else DEFAULT_FEE
        free = {}
        for k, v in (d.get("free") or {}).items() if isinstance(d.get("free"), dict) else []:
            if str(k).isdigit() and isinstance(v, int) and not isinstance(v, bool) and 1 <= v <= 99:
                free[str(int(k))] = v
        banks = {}
        for k, v in (d.get("banks") or {}).items() if isinstance(d.get("banks"), dict) else []:
            name = " ".join(str(k).split())[:20]
            if name and isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v <= 1000 and len(banks) < 40:
                banks[name] = v
        return {"fee": fee, "banks": banks, "free": free}

    def set_withdraw_cfg(self, d):
        with self.session() as c:
            self.set_setting(c, "withdraw", json.dumps(self._withdraw_clean(d)))

    def withdraw_info(self, account_id, place="other", when=None, bank=None) -> dict:
        """What a withdrawal from this card account costs now: the fee, and how many free ones are left this month."""
        from .book import BookError, now_iso
        with self.session() as c:
            a = c.execute("SELECT * FROM accounts WHERE id=?", (account_id,)).fetchone()
            if not a:
                raise BookError("找不到這個帳戶", 404)
            cfg = self.withdraw_cfg(c)
            month = str(when or now_iso())[:7]
            used = c.execute("SELECT COUNT(*) FROM transactions WHERE type='transfer' AND account_id=? AND note LIKE ? AND time LIKE ?",
                             (account_id, MARK_OTHER + "%", month + "%")).fetchone()[0]
            quota = cfg["free"].get(str(account_id), 0)
            left = max(0, quota - used)
            bank = " ".join(str(bank or "").split())[:20]
            base = cfg["banks"].get(bank, cfg["fee"]) if bank else cfg["fee"]               # 1.81.19: the fee of the bank whose machine it is (else the default)
            fee = 0 if place == "own" or left > 0 else base
            return {"fee": fee, "default_fee": cfg["fee"], "bank_fee": cfg["banks"].get(bank) if bank else None, "bank": bank, "quota": quota, "used": used,
                    "free_left": left, "currency": a["currency"], "month": month}

    def withdraw_mates(self, c, row) -> list:
        """The other half of a withdrawal pair (the fee of a withdrawal transfer, or the transfer of a fee), or []."""
        note = row["note"] or ""
        if row["type"] == "transfer" and note.startswith(MARK):
            return c.execute("SELECT * FROM transactions WHERE type='expense' AND account_id=? AND time=? AND note=?",
                             (row["account_id"], row["time"], FEE_NOTE)).fetchall()
        if row["type"] == "expense" and note == FEE_NOTE:
            return c.execute("SELECT * FROM transactions WHERE type='transfer' AND account_id=? AND time=? AND note LIKE ?",
                             (row["account_id"], row["time"], MARK + "%")).fetchall()
        return []

    @staticmethod
    def withdraw_still_pair(v) -> bool:
        """After an edit, is this entry still one half of a withdrawal pair (a withdrawal transfer, or the fee)? If it was turned into something else the other half is left alone."""
        note = v["note"] or ""
        if v["type"] == "transfer":
            return note.startswith(MARK)
        return v["type"] == "expense" and note == FEE_NOTE

    def withdraw_report(self, year=None) -> dict:
        """1.81.19 提領統計 for one year: per currency, how many withdrawals, how much was taken out, what it cost in fees, per month, per card and per bank.
        A withdrawal is a transfer whose note starts with 「提領（」; its fee is the expense of the same account and time with the note 「提領手續費」."""
        from . import money
        from .book import now_iso
        year = int(year) if str(year or "").isdigit() else int(now_iso()[:4])
        with self.session() as c:
            ys = sorted({int(r[0]) for r in c.execute("SELECT SUBSTR(time,1,4) FROM transactions WHERE type='transfer' AND note LIKE ?", (MARK + "%",)) if str(r[0]).isdigit()})
            fees = {}
            for r in c.execute("SELECT account_id, time, SUM(amount_minor) m FROM transactions WHERE type='expense' AND note=? AND time LIKE ? GROUP BY account_id, time",
                               (FEE_NOTE, f"{year:04d}%")):
                fees[(r["account_id"], r["time"])] = r["m"]
            rows = c.execute("SELECT t.id, t.time, t.note, t.amount_minor, t.account_id, a.name acct, a.currency ccy FROM transactions t JOIN accounts a ON a.id=t.account_id "
                             "WHERE t.type='transfer' AND t.note LIKE ? AND t.time LIKE ? ORDER BY t.time", (MARK + "%", f"{year:04d}%")).fetchall()
            out = {}
            for r in rows:
                note = r["note"]
                other = note.startswith(MARK_OTHER)
                bank = ""
                if other and "・" in note.split("）", 1)[0]:
                    bank = note.split("）", 1)[0].split("・", 1)[1].strip()
                fee_minor = fees.get((r["account_id"], r["time"]), 0)
                g = out.setdefault(r["ccy"], {"currency": r["ccy"], "months": {}, "cards": {}, "banks": {}, "total": {"count": 0, "amount_minor": 0, "fee_minor": 0, "free": 0, "other": 0, "own": 0}})
                month = int(r["time"][5:7])
                for tgt, key in ((g["total"], None), (g["months"].setdefault(month, _blank()), None), (g["cards"].setdefault(r["acct"], _blank()), None),
                                 (g["banks"].setdefault(bank or ("本行" if not other else "（沒填銀行）"), _blank()), None)):
                    tgt["count"] += 1
                    tgt["amount_minor"] += r["amount_minor"]
                    tgt["fee_minor"] += fee_minor
                    tgt["other"] += 1 if other else 0
                    tgt["own"] += 0 if other else 1
                    tgt["free"] += 1 if other and not fee_minor else 0
            res = []
            for ccy, g in out.items():
                def fin(d):
                    d = dict(d)
                    d["amount"] = money.from_minor(d.pop("amount_minor"), ccy)
                    d["fee"] = money.from_minor(d.pop("fee_minor"), ccy)
                    return d
                res.append({"currency": ccy, "total": fin(g["total"]),
                            "months": [{"month": m, **fin(v)} for m, v in sorted(g["months"].items())],
                            "cards": [{"account": k, **fin(v)} for k, v in sorted(g["cards"].items(), key=lambda kv: -kv[1]["count"])],
                            "banks": [{"bank": k, **fin(v)} for k, v in sorted(g["banks"].items(), key=lambda kv: -kv[1]["count"])]})
            return {"year": year, "years": ys, "currencies": res}


def _blank():
    return {"count": 0, "amount_minor": 0, "fee_minor": 0, "free": 0, "other": 0, "own": 0}
