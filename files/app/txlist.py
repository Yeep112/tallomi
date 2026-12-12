"""The transaction list with its filters and the totals of everything that matches (split out of book.py in 1.81.19; a mixin of Book)."""
import unicodedata
from decimal import Decimal

from . import money
from .txsearch import parse_tx_query, tx_query_hit


class TxListMixin:
    def list_transactions(self, conn, q="", typ="", account_id=None, category="",
                          date_from="", date_to="", limit=200, offset=0, transfers=True, tag="", group="", ids=None):
        rows, _, accts = self.ledger(conn, shared=True)
        q = (q or "").strip().lower()
        terms = parse_tx_query(q)
        tags = self.tags_map(conn)
        tag = (tag or "").strip().casefold()
        res = []
        for r in rows:
            if ids is not None and r["id"] not in ids:
                continue
            if tag and tag not in {t.casefold() for t in tags.get(r["id"], [])}:
                continue
            if typ and ("transfer" if r.get("settle_of") and r.get("no_stats") else r["type"]) != typ:      # a repayment of an advance left out of the statistics is a transfer; otherwise income (1.68.0)
                continue
            if account_id and account_id not in (r["account_id"], r["to_account_id"]):
                continue
            if category and r["category"] != category:
                continue
            if date_from and r["time"][:10] < date_from:
                continue
            if date_to and r["time"][:10] > date_to:
                continue
            if terms:
                hay = " ".join([r["note"], r["category"], " ".join(tags.get(r["id"], [])), accts[r["account_id"]]["name"],
                                accts[r["to_account_id"]]["name"] if r["to_account_id"] else ""]).lower()
                hay = unicodedata.normalize("NFKC", hay)
                amounts = [money.to_major(r["amount_minor"], accts[r["account_id"]]["currency"])]
                if r["to_account_id"] and r.get("to_amount_minor") is not None:
                    amounts.append(money.to_major(r["to_amount_minor"], accts[r["to_account_id"]]["currency"]))
                if not tx_query_hit(terms, hay, amounts):
                    continue
            res.append(r)
        totals = self._tally(conn, res, accts, q, account_id, transfers)
        res.reverse()  # newest first
        total = len(res)
        group = group if group in ("day", "month", "year") else ""
        width = {"day": 10, "month": 7, "year": 4}.get(group, 0)
        out = {"total": total, "totals": totals}
        if group in ("month", "year"):                    # one summary line per month / year, no individual rows
            out["items"] = []
        else:
            receipts = self.receipts_map(conn)
            repaid = self.kept(conn, "repaid", lambda: self.repaid_map(rows), daily=False)
            origin = self.kept(conn, "origin", lambda: self.origin_map(rows, accts), daily=False)
            out["items"] = [self.format_tx(r, accts, tags, receipts, repaid, origin) for r in res[offset:offset + limit]]
            evs = self.tx_events(conn, [t["id"] for t in out["items"]])          # 1.77.1: which event an entry was recorded from
            for t in out["items"]:
                if t["id"] in evs:
                    t["events"] = evs[t["id"]]
        if group:
            out["group"] = group
            wanted = {r["time"][:width] for r in res[offset:offset + limit]} if group == "day" else None
            buckets = {}
            for r in res:                                  # newest first, so the buckets are too
                key = r["time"][:width]
                if wanted is None or key in wanted:
                    buckets.setdefault(key, []).append(r)
            groups = []
            for key, rs in buckets.items():
                t = self._tally(conn, rs, accts, q, account_id, transfers)
                groups.append({"key": key, "count": len(rs), "income": t["income"], "expense": t["expense"], "net": t["net"],
                               "missing_rates": t["missing_rates"]})
            out["groups"] = groups
        return out

    def _tally(self, conn, rows, accts, q="", account_id=None, transfers=True):
        """Income / expense over ALL rows that match the filter (not just the page shown).
        Zeroing adjustments are never income or expense. A transfer (Cube Bank -> Post, 1000) is seen from each
        side: 1000 expense for Cube Bank, 1000 income for Post. With `transfers=False` it is left out entirely.
        Which sides count follows the filter: filtering on an account counts only that account's side; a text
        search that matches just one of the two account names counts just that side; otherwise both sides."""
        base = self.base_currency(conn)
        rates = self.get_rates(conn)
        per = {}                                   # currency -> [income_minor, expense_minor]
        counts = {"income": 0, "expense": 0, "transfer": 0, "adjust": 0}
        both = 0                                   # transfers counted on both sides (no account / name narrowed it down)
        words = [t[1] for t in parse_tx_query(q) if t[0] == "text"] if q else []      # (1.81.16: the words searched for; amounts say nothing about a side)

        def add(ccy, idx, minor):
            per.setdefault(ccy, [0, 0])[idx] += minor

        for r in rows:
            counts[r["type"]] += 1
            if r["type"] in ("income", "expense"):
                if r.get("no_stats"):
                    continue
                add(accts[r["account_id"]]["currency"], 0 if r["type"] == "income" else 1, r["amount_minor"])
            elif r["type"] == "transfer" and transfers:
                out_side = in_side = True
                if account_id:
                    out_side, in_side = r["account_id"] == account_id, r["to_account_id"] == account_id
                elif words:
                    a_out, a_in = accts[r["account_id"]], accts[r["to_account_id"]]
                    txt = unicodedata.normalize("NFKC", f"{r['note']} {r['category']}".lower())
                    if not all(w in txt for w in words):
                        o, i = unicodedata.normalize("NFKC", a_out["name"].lower()), unicodedata.normalize("NFKC", a_in["name"].lower())
                        hit_out, hit_in = all(w in txt or w in o for w in words), all(w in txt or w in i for w in words)
                        if hit_out != hit_in:
                            out_side, in_side = hit_out, hit_in
                both += out_side and in_side
                if out_side:
                    add(accts[r["account_id"]]["currency"], 1, r["amount_minor"])
                if in_side:
                    add(accts[r["to_account_id"]]["currency"], 0, r["to_amount_minor"])
        inc = exp = Decimal(0)
        missing = []
        by_ccy = []
        for ccy, (i_min, e_min) in sorted(per.items()):
            by_ccy.append({"currency": ccy, "income": money.from_minor(i_min, ccy), "expense": money.from_minor(e_min, ccy)})
            if ccy not in rates:
                missing.append(ccy)
                continue
            inc += money.to_major(i_min, ccy) * rates[ccy]
            exp += money.to_major(e_min, ccy) * rates[ccy]
        return {"base": base, "income": float(inc), "expense": float(exp), "net": float(inc - exp),
                "count": counts, "by_currency": by_ccy, "missing_rates": missing, "transfers_counted": bool(transfers),
                "both_sides": both > 0}
