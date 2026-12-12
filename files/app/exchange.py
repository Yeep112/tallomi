"""Bank exchange rates and the 換匯 board: what each bank buys and sells at, the web fetch, the history (split out of book.py in 1.81.19; a mixin of Book)."""
import json
import logging
from datetime import datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP

from . import bankfetch, config, money
from .errors import BookError
from .timeutil import now_iso


class ExchangeMixin:
    # ------------------------------------------------------ bank rates / exchange
    # Rates are "base currency per 1 unit of foreign currency", exactly as the banks' apps show them.
    #   side "sell": the bank sells the foreign currency to you (you buy it with TWD)  -> "我要買外幣"
    #   side "buy":  the bank buys the foreign currency from you (you get TWD)         -> "我要賣外幣"
    @staticmethod
    def bank_of(name):
        low = str(name or "").lower()
        for key in config.BANKS:
            if low.startswith(key.lower()):
                return key
        return None

    @staticmethod
    def _clean_bank(bank):
        for key in config.BANKS:
            if str(bank or "").strip().lower() == key.lower():
                return key
        raise BookError("請選擇銀行：" + "、".join(config.BANKS))

    @staticmethod
    def _parse_rate(v, label):
        try:
            d = Decimal(str(v).replace(",", "").strip())
        except Exception:
            raise BookError(f"{label}的匯率格式不正確") from None
        if not d.is_finite() or d <= 0 or d > Decimal("100000000"):
            raise BookError(f"{label}的匯率必須大於 0")
        return d.quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP).normalize()

    def _record_rate(self, c, bank, ccy, side, d, source, at=None):
        """Append to the rate history unless it is the same number already recorded today."""
        at = at or now_iso()
        text = format(d, "f")
        last = c.execute("SELECT rate, at FROM bank_rates WHERE bank=? AND currency=? AND side=? ORDER BY at DESC, id DESC LIMIT 1",
                         (bank, ccy, side)).fetchone()
        if last and Decimal(last["rate"]) == d and last["at"][:10] == at[:10]:
            return False
        c.execute("INSERT INTO bank_rates(bank,currency,side,rate,at,source) VALUES(?,?,?,?,?,?)", (bank, ccy, side, text, at, source))
        return True

    def set_bank_rates(self, bank, currency, buy=None, sell=None, source="manual"):
        bank = self._clean_bank(bank)
        source = source if source in ("manual", "web", "exchange") else "manual"
        try:
            ccy = money.normalize_currency(currency)
        except ValueError as e:
            raise BookError(str(e)) from None
        with self.session() as c:
            if ccy == self.base_currency(c):
                raise BookError("換匯要選外幣，不能是本位幣")
            saved = []
            for side, v, label in (("buy", buy, "銀行買進"), ("sell", sell, "銀行賣出")):
                if v is None or str(v).strip() == "":
                    continue
                if self._record_rate(c, bank, ccy, side, self._parse_rate(v, label), source):
                    saved.append(side)
            return saved

    def bank_board(self, conn, currency):
        try:
            ccy = money.normalize_currency(currency)
        except ValueError as e:
            raise BookError(str(e)) from None
        rows = []
        for key, zh in config.BANKS.items():
            row = {"bank": key, "name": zh, "buy": None, "sell": None}
            for side in ("buy", "sell"):
                r = conn.execute("SELECT rate, at, source FROM bank_rates WHERE bank=? AND currency=? AND side=? ORDER BY at DESC, id DESC LIMIT 1",
                                 (key, ccy, side)).fetchone()
                if r:
                    row[side] = {"rate": float(Decimal(r["rate"])), "text": r["rate"], "at": r["at"], "source": r["source"]}
            rows.append(row)
        rates = self.get_rates(conn)
        mk = conn.execute("SELECT rate, updated_at FROM rates WHERE currency=?", (ccy,)).fetchone()
        return {"currency": ccy, "base": self.base_currency(conn), "banks": rows,
                "market": ({"rate": float(Decimal(mk["rate"])), "at": mk["updated_at"]} if mk else None)}

    def fx_currencies(self, conn):
        """Foreign currencies worth keeping up to date: those with an open account, plus any rated recently."""
        base = self.base_currency(conn)
        since = (datetime.now() - timedelta(days=60)).strftime("%Y-%m-%dT00:00:00")
        found = {r["currency"] for r in conn.execute("SELECT DISTINCT currency FROM accounts WHERE archived=0")}
        found |= {r["currency"] for r in conn.execute("SELECT DISTINCT currency FROM bank_rates WHERE at>=?", (since,))}
        return sorted(c for c in found if c != base and c in bankfetch.CCY_WORDS)

    def fetch_web_rates(self, currency, save=True, fetcher=None):
        """Read the four banks' own rate pages. Each bank succeeds or fails on its own; what was read is stored
        as history (source "web") and can always be corrected afterwards."""
        try:
            ccy = money.normalize_currency(currency)
        except ValueError as e:
            raise BookError(str(e)) from None
        with self.session() as c:
            if ccy == self.base_currency(c):
                raise BookError("換匯要選外幣，不能是本位幣")
            mk = c.execute("SELECT rate FROM rates WHERE currency=?", (ccy,)).fetchone()
            ref = float(Decimal(mk["rate"])) if mk else None
        results = (fetcher or bankfetch.fetch_all)(ccy, ref)
        saved = []
        if save:
            for r in results:
                if r.get("ok"):
                    if self.set_bank_rates(r["bank"], ccy, buy=r["buy"], sell=r["sell"], source="web"):
                        saved.append(r["bank"])
        if saved:                                          # 1.81.1 到價提醒: the new rates against the alerts
            try:
                from . import fxalerts
                fxalerts.check(self)
            except Exception:
                logging.getLogger(__name__).exception("fx alerts")
        return {"currency": ccy, "results": results, "saved": saved}

    def bank_history(self, conn, bank, currency, side, days=7):
        bank = self._clean_bank(bank)
        ccy = money.normalize_currency(currency)
        if side not in ("buy", "sell"):
            raise BookError("side 必須是 buy 或 sell")
        since = (datetime.now() - timedelta(days=int(days))).strftime("%Y-%m-%dT00:00:00")
        pts = {}
        for r in conn.execute("SELECT rate, at FROM bank_rates WHERE bank=? AND currency=? AND side=? AND at>=? ORDER BY at, id",
                              (bank, ccy, side, since)):
            pts[r["at"][:10]] = float(Decimal(r["rate"]))          # last record of each day
        series = [{"date": d, "rate": v} for d, v in sorted(pts.items())]
        vals = [p["rate"] for p in series]
        return {"bank": bank, "currency": ccy, "side": side, "days": int(days), "points": series,
                "high": max(vals) if vals else None, "low": min(vals) if vals else None}

    def exchange(self, p):
        """One currency exchange at a bank = a transfer between a base-currency account and a foreign-currency
        account, remembering the rate that was quoted."""
        bank = self._clean_bank(p.get("bank"))
        with self.session() as c:
            base = self.base_currency(c)
            def acct(key):
                try:
                    return c.execute("SELECT * FROM accounts WHERE id=?", (int(p.get(key)),)).fetchone()
                except (TypeError, ValueError):
                    return None
            a, t = acct("account_id"), acct("to_account_id")
            if not a or not t:
                raise BookError("請選擇轉出與轉入帳戶")
            if (a["currency"] == base) == (t["currency"] == base):
                raise BookError(f"換匯必須是 {base} 與外幣之間互換（一邊是 {base}，另一邊是外幣）")
            buying = a["currency"] == base                     # TWD -> foreign: the bank SELLS foreign to us
            ccy = t["currency"] if buying else a["currency"]
            side = "sell" if buying else "buy"
            rate = self._parse_rate(p.get("rate"), "銀行" + ("賣出" if buying else "買進"))
            try:
                amount = money.parse_amount(p.get("amount"))
            except ValueError as e:
                raise BookError(str(e)) from None
            if amount <= 0:
                raise BookError("金額必須大於 0")
            raw = p.get("to_amount")
            if raw is None or str(raw).strip() == "":
                to_amt = amount / rate if buying else amount * rate
            else:
                try:
                    to_amt = money.parse_amount(raw)
                except ValueError as e:
                    raise BookError(str(e)) from None
        note_rate = format(rate, "f")
        extra = str(p.get("note") or "").strip()
        note = f"換匯 {bank} {ccy} @{note_rate}" + (f" {extra}" if extra else "")
        tx_id = self.add_transaction({"type": "transfer", "account_id": a["id"], "to_account_id": t["id"], "amount": str(amount),
                                      "to_amount": str(to_amt), "time": p.get("time") or None, "note": note, "category": ""})
        self.set_bank_rates(bank, ccy, **{side: note_rate}, source="exchange")
        return {"id": tx_id, "currency": ccy, "side": side, "rate": float(rate)}
