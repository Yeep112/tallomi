"""Core bookkeeping logic: accounts, transactions, running balances, FX rates.

Design notes
- Balance of an account is *derived*: opening balance + the effect of every
  transaction. Nothing is stored as "current balance", so editing or deleting
  an old transaction can never leave balances inconsistent.
- Amounts are integers in the currency's minor unit (see money.py).
- Transfers carry two amounts so that cross-currency transfers are exact:
  amount_minor (leaves `account`) and to_amount_minor (arrives in `to_account`).
"""
import calendar
import json
import logging
import os
import re
import shutil
import sqlite3
import threading
import unicodedata
from contextlib import contextmanager
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path

from . import bankfetch, config, db, money
from .bills import BillsMixin
from .catrules import CatRulesMixin
from .events import EventsMixin
from .exchange import ExchangeMixin
from .goals import GoalsMixin
from .inbox import InboxMixin
from .invest import InvestMixin
from .recurring import RecurringMixin
from .txlist import TxListMixin
from .withdraw import WithdrawMixin
from .config import (DEFAULT_ACCOUNTS, DEFAULT_BASE_CURRENCY, DEFAULT_CATEGORIES, DEFAULT_CATEGORY_KINDS, INITIAL_AMOUNTS, default_ui_color)

SEED_DEFAULT_CATEGORIES = True          # (the tests turn this off: most of them count on a book that starts with no categories of its own)
from .timeutil import normalize_time, now_iso

TX_TYPES = ("income", "expense", "transfer")
ADJUST_CATEGORY = "歸零調整"
CALIBRATE_CATEGORY = "difference"      # balance corrections are ordinary income/expense with this category ...
MAX_LIBRARY = 60                        # remembered uploaded pictures (the oldest are dropped beyond this)
MAX_PICTURE_ICON = 60_000               # characters of a data: URL (a 128 px PNG is usually 3-15 KB)
CALIBRATE_NOTE = "誤差"                 # ... and this note


from .errors import BookError
from .txsearch import parse_tx_query, tx_query_hit      # (1.81.19: the search box lives in txsearch.py; the names stay importable from here)



def initial_amount(name, currency):
    """Initial (opening) amount of one of the original accounts, in minor units; 0 for anything else."""
    if currency != DEFAULT_BASE_CURRENCY:
        return 0
    for k, v in INITIAL_AMOUNTS.items():
        if k.lower() == str(name).lower():
            return money.to_minor(v, currency)
    return 0


class Book(InvestMixin, RecurringMixin, WithdrawMixin, TxListMixin, ExchangeMixin, BillsMixin, CatRulesMixin, GoalsMixin, InboxMixin, EventsMixin):
    def __init__(self, data_dir):
        self.data_dir = Path(data_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.db_path = self.data_dir / "pennyworth.db"
        self.backup_dir = self.data_dir / "backups"
        self.export_dir = self.data_dir / "exports"
        self._lock = threading.RLock()
        self._rev_cond = threading.Condition()
        self.rev = 0
        self._stamp = 0                                          # goes up whenever a session has written something (quiet writes too): what a kept read is valid for
        self._ledger_cache = None                                # (stamp, rows, balances, accounts): the ledger replay of the book as last committed
        self._kept = {}                                          # name -> (key, value): other whole-book reads kept the same way (see kept())
        self._listeners = []
        self.notice = ""
        self.changed_on_start = False
        moved = db.set_aside_if_foreign(self.db_path)
        if moved:
            dest, why = moved
            logging.getLogger("pennyworth").warning("existing database set aside as %s (%s)", dest, why)
            self.notice = (f"在資料夾裡發現一個結構不同的舊資料庫，已原封不動改名保存為「{dest.name}」，"
                           "並建立全新的帳本。資料沒有被刪除。")
        with self.session() as c:
            db.init_db(c)
            if self.get_setting(c, "seeded") != "1":
                if c.execute("SELECT COUNT(*) FROM accounts").fetchone()[0] == 0:
                    for i, name in enumerate(DEFAULT_ACCOUNTS):
                        c.execute(
                            "INSERT INTO accounts(name,currency,opening_minor,sort_order,created_at) VALUES(?,?,?,?,?)",
                            (name, DEFAULT_BASE_CURRENCY, initial_amount(name, DEFAULT_BASE_CURRENCY), i, now_iso()))
                self.set_setting(c, "seeded", "1")
            if self.get_setting(c, "cat_defaults") is None:
                # 1.81.4: a book with nothing in it yet (a new one, or one opened but never used) gets the starting categories as its own:
                # they used to be suggestions shown only while the book was empty, and were gone after the first entry (asked: 記完第一筆，
                # 類別磚塊就消失). A book that already has entries or categories of its own is not touched.
                fresh = (SEED_DEFAULT_CATEGORIES and not c.execute("SELECT 1 FROM transactions LIMIT 1").fetchone()
                         and not c.execute("SELECT 1 FROM categories LIMIT 1").fetchone())
                if fresh:
                    c.executemany("INSERT OR IGNORE INTO categories(name,kind) VALUES(?,?)", list(DEFAULT_CATEGORY_KINDS.items()))
                self.set_setting(c, "cat_defaults", "1" if fresh else "0")
            if self.get_setting(c, "initial_amounts_applied") != "1":
                # Books created before 1.0.4 have these accounts at 0. Give them the old notebook's initial
                # amounts once, but only where the opening balance is still untouched (0).
                changed = []
                for a in c.execute("SELECT id,name,currency,opening_minor FROM accounts").fetchall():
                    amt = initial_amount(a["name"], a["currency"])
                    if amt and a["opening_minor"] == 0:
                        c.execute("UPDATE accounts SET opening_minor=? WHERE id=?", (amt, a["id"]))
                        changed.append(a["name"])
                self.set_setting(c, "initial_amounts_applied", "1")
                if changed:
                    self.changed_on_start = True
                    self.notice = (self.notice + " " if self.notice else "") + \
                        "已把舊版的初始金額設為這些帳戶的期初餘額：" + "、".join(changed) + "。"
            if self.get_setting(c, "base_currency") is None:
                self.set_setting(c, "base_currency", DEFAULT_BASE_CURRENCY)
            if config.DEFAULT_SHEET_KEY and self.get_setting(c, "sheets_key") is None:
                # Owner's copy only: keep the sheet in the book itself, so the link survives a copy of the program without the profile.
                self.set_setting(c, "sheets_key", config.DEFAULT_SHEET_KEY)
            fixed = self._repair_repayments(c)
            if fixed:
                self.changed_on_start = True
                self.notice = (self.notice + " " if self.notice else "") + \
                    f"已修正 {fixed} 筆代墊收款：它們曾被改成「轉帳」，現在還原成朋友還到某個帳戶的收款（帳戶餘額已重新計算）。"
            self._link_presets(c)
            seeded = self._seed_holdings(c)
            if seeded:
                self.changed_on_start = True
                self.notice = (self.notice + " " if self.notice else "") + \
                    "已登錄現有持股：" + "、".join(seeded) + "（到「投資」頁查看；沒有動到任何帳戶餘額）。"
        self._skin_files_into_book()
        self.skin_out_of_book()                                  # 1.81.20

    @classmethod
    def _repair_repayments(cls, c):
        """Before 1.66.0 the edit form let a friend's repayment be switched to "transfer" (or expense). Such a line kept its link to the advance but sent money out of
        the account it was meant to arrive in, and the advances page showed "Cube Bank → Cube Bank". It becomes a repayment again: income into the account the person
        chose as the receiving one when that account is of the advance's currency (otherwise it stays where it was), with the category and flags of a repayment."""
        n = 0
        for r in c.execute("SELECT * FROM transactions WHERE settle_of IS NOT NULL AND type<>'income'").fetchall():
            if r["type"] == "adjust":
                continue
            adv = c.execute("SELECT t.account_id, a.currency FROM transactions t JOIN accounts a ON a.id=t.account_id WHERE t.id=?", (r["settle_of"],)).fetchone()
            acc, minor = r["account_id"], r["amount_minor"]
            if r["type"] == "transfer" and r["to_account_id"]:
                dest = c.execute("SELECT currency FROM accounts WHERE id=?", (r["to_account_id"],)).fetchone()
                if dest and (adv is None or dest["currency"] == adv["currency"]):
                    acc = r["to_account_id"]
                    if r["to_amount_minor"]:
                        minor = r["to_amount_minor"]
            c.execute("UPDATE transactions SET type='income', account_id=?, amount_minor=?, to_account_id=NULL, to_amount_minor=NULL, category=?, no_stats=1, no_budget=1, "
                      "advance='', written_off=0, due_date='', updated_at=? WHERE id=?", (acc, minor, cls.REPAY_CATEGORY, now_iso(), r["id"]))
            n += 1
        return n

    # ------------------------------------------------------------ plumbing
    @contextmanager
    def session(self, notify=False, quiet=False):
        changed = False
        with self._lock:
            conn = db.connect(self.db_path)
            try:
                before = conn.total_changes
                yield conn
                changed = conn.total_changes != before
                conn.commit()
                if changed:
                    self._stamp += 1                             # still inside the lock: nobody can read between the commit and the new stamp
            except BaseException:
                conn.rollback()
                changed = False
                raise
            finally:
                conn.close()
        if changed and not quiet:
            self.bump_rev()
        if notify:
            self._notify()

    # A counter that goes up whenever anything is written. Other windows / the phone wait on it to know when to refresh.
    def bump_rev(self):
        with self._rev_cond:
            self.rev += 1
            self._rev_cond.notify_all()

    def wait_rev(self, since, timeout):
        """-> the current revision; returns early when it is newer than `since`."""
        with self._rev_cond:
            if self.rev <= since:
                self._rev_cond.wait(timeout)
            return self.rev

    def on_change(self, fn):
        self._listeners.append(fn)

    def _notify(self):
        for fn in self._listeners:
            try:
                fn()
            except Exception:
                pass

    # ------------------------------------------------------------ settings
    @staticmethod
    def get_setting(conn, key, default=None):
        r = conn.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
        return r["value"] if r else default

    @staticmethod
    def set_setting(conn, key, value):
        conn.execute("INSERT INTO settings(key,value) VALUES(?,?) "
                     "ON CONFLICT(key) DO UPDATE SET value=excluded.value", (key, str(value)))

    HIDE_PAGES = ("overview", "transactions", "accounts", "reports", "exchange", "invest", "tags", "calendar", "advances")

    def ui_prefs(self, conn):
        """Look-and-feel choices kept with the book: interface colour and which pages hide their amounts.
        `hide` is the master switch (Settings): every page hidden. `pages` are the per-page eye icons."""
        try:
            pages = set(json.loads(self.get_setting(conn, "ui_hide_pages", "[]")))
        except ValueError:
            pages = set()
        return {"color": self.get_setting(conn, "ui_color", default_ui_color()),
                "hide": self.get_setting(conn, "ui_hide", "0") == "1",
                "count_transfers": self.count_transfers(conn),
                "report_exclude": self.report_excluded(conn),
                "report_exclude_overview": self.get_setting(conn, "report_exclude_overview", "0") == "1",
                "report_view": self.report_view(conn),
                "report_bookmarks": self.report_bookmarks(conn),
                "view_state": self.view_state(conn),
                "hints_done": self.hints_done(conn),
                "tile_order": self.tile_order(conn),
                "home": self.home_layout(conn),
                "skin": self.skin(conn),
                "look": self.ui_look(conn),
                "tx_filters": self.tx_filters(conn),
                "alloc_target": self.alloc_target(conn),
                "card_cycles": self.card_cycles(conn),
                "withdraw": self.withdraw_cfg(conn),                                                # 1.81.18 提領（手續費、每月免費次數）
                "fx_alerts": self._fx_alerts(conn),                                                  # 1.81.1 到價提醒
                "fx_alert_hourly": self.get_setting(conn, "fx_alert_hourly", "0") == "1",           # 1.81.2 每小時檢查
                "pretest_idle": self.get_setting(conn, "pretest_idle", "1") == "1",                 # 1.81.3 閒置時先測試
                "pages": {p: p in pages for p in self.HIDE_PAGES}}

    def pretest_idle(self):
        """1.81.3: 閒置時先測試 (on unless switched off)."""
        with self.session(quiet=True) as c:
            return self.get_setting(c, "pretest_idle", "1") == "1"

    def set_pretest_idle(self, on):
        with self.session() as c:
            self.set_setting(c, "pretest_idle", "1" if on else "0")

    def _fx_alerts(self, conn):
        from . import fxalerts
        return fxalerts.alerts(self, conn)

    # 1.80.7 外觀 extras: follow the device's dark mode (auto_dark + dark colour), which way prices are coloured (updown), the phone tab bar (nav)
    LOOK_NAV = ("overview", "calendar", "transactions", "advances", "exchange", "invest", "accounts", "reports", "categories", "tags", "settings")
    LOOK_DEFAULT = {"auto_dark": False, "dark": "#1B2438", "updown": "tw", "nav": ["overview", "calendar", "transactions", "reports"]}

    def ui_look(self, conn) -> dict:
        try:
            d = json.loads(self.get_setting(conn, "ui_look", "{}"))
        except ValueError:
            d = {}
        return self._look_clean(d if isinstance(d, dict) else {}, dict(self.LOOK_DEFAULT))

    def _look_clean(self, d: dict, out: dict) -> dict:
        if "auto_dark" in d:
            out["auto_dark"] = bool(d["auto_dark"])
        if isinstance(d.get("dark"), str) and re.fullmatch(r"#?[0-9A-Fa-f]{6}", d["dark"].strip()):
            out["dark"] = "#" + d["dark"].strip().lstrip("#").upper()
        if d.get("updown") in ("tw", "intl"):
            out["updown"] = d["updown"]
        if isinstance(d.get("nav"), list):
            nav = []
            for k in d["nav"]:
                if k in self.LOOK_NAV and k not in nav:
                    nav.append(k)
            if 1 <= len(nav) <= 4:
                out["nav"] = nav
        return out

    # 1.80.8 常用篩選 (the transactions page): [{name, f: {q, type, account_id, tag, category, from, to}}], at most 12
    TXF_KEYS = ("q", "type", "account_id", "tag", "category", "from", "to")

    def tx_filters(self, conn) -> list:
        try:
            d = json.loads(self.get_setting(conn, "tx_filters", "[]"))
        except ValueError:
            d = []
        return self._txf_clean(d)

    def _txf_clean(self, d) -> list:
        out = []
        for x in (d if isinstance(d, list) else [])[:12]:
            if not isinstance(x, dict) or not str(x.get("name") or "").strip() or not isinstance(x.get("f"), dict):
                continue
            f = {k: str(v)[:60] for k, v in x["f"].items() if k in self.TXF_KEYS and v not in (None, "")}
            if f:
                out.append({"name": str(x["name"]).strip()[:20], "f": f})
        return out

    def set_tx_filters(self, d):
        with self.session() as c:
            self.set_setting(c, "tx_filters", json.dumps(self._txf_clean(d), ensure_ascii=False))

    # 1.80.8 資產配置目標 (the investments page): the share of 股票 wanted out of 股票 + 現金與銀行, and how far off is all right
    def alloc_target(self, conn):
        try:
            d = json.loads(self.get_setting(conn, "alloc_target", "null"))
        except ValueError:
            d = None
        if not isinstance(d, dict) or not isinstance(d.get("stocks"), (int, float)):
            return None
        return {"stocks": max(0, min(100, int(d["stocks"]))), "band": max(1, min(30, int(d.get("band") or 5)))}

    def set_alloc_target(self, d):
        with self.session() as c:
            if d is None:
                self.set_setting(c, "alloc_target", "null")
                return
            if not isinstance(d, dict) or not isinstance(d.get("stocks"), (int, float)) or isinstance(d.get("stocks"), bool):
                raise BookError("配置目標要填 0～100 的百分比")
            self.set_setting(c, "alloc_target", json.dumps({"stocks": max(0, min(100, int(d["stocks"]))), "band": max(1, min(30, int(d.get("band") or 5)))}))

    # 1.80.8 信用卡結帳日／繳款日: {account id: {close: day, due: day}} (days of the month; a short month uses its last day)
    def card_cycles(self, conn) -> dict:
        try:
            d = json.loads(self.get_setting(conn, "card_cycles", "{}"))
        except ValueError:
            d = {}
        return self._cards_clean(d)

    @staticmethod
    def _cards_clean(d) -> dict:
        out = {}
        for k, v in (d.items() if isinstance(d, dict) else []):
            if str(k).isdigit() and isinstance(v, dict) and all(isinstance(v.get(x), int) and not isinstance(v.get(x), bool) and 1 <= v[x] <= 31 for x in ("close", "due")):
                out[str(int(k))] = {"close": v["close"], "due": v["due"]}
                lim = v.get("limit")                       # 1.81.1 信用卡額度 (optional)
                if isinstance(lim, (int, float)) and not isinstance(lim, bool) and 0 < lim <= 1e9:
                    out[str(int(k))]["limit"] = lim
        return out

    def set_card_cycles(self, d):
        with self.session() as c:
            self.set_setting(c, "card_cycles", json.dumps(self._cards_clean(d)))

    def cards(self, conn, today=None) -> list:
        """Each card with a statement day: the last statement (its day, the amount owed then, what was paid since, what is left), the due
        date and how many days remain, what was spent in that statement and since. Balances come from the ledger replay."""
        from datetime import date as _date
        cfg = self.card_cycles(conn)
        if not cfg:
            return []
        rows, bal, accts = self.ledger(conn, shared=True)
        t = today or _date.today()
        from . import installments
        inst = {}
        for x in installments.left(self, conn, t):
            inst[x["account_id"]] = inst.get(x["account_id"], 0.0) + x["left_amount"]

        def day_in(y, m, d):
            while m < 1:
                y, m = y - 1, m + 12
            while m > 12:
                y, m = y + 1, m - 12
            return _date(y, m, min(d, calendar.monthrange(y, m)[1]))
        out = []
        for sid, c in cfg.items():
            a = accts.get(int(sid))
            if not a:
                continue
            ccy = a["currency"]
            lc = day_in(t.year, t.month, c["close"])
            if lc > t:
                lc = day_in(t.year, t.month - 1, c["close"])
            pc = day_in(lc.year, lc.month - 1, c["close"])
            dd = day_in(lc.year, lc.month, c["due"]) if c["due"] > c["close"] else day_in(lc.year, lc.month + 1, c["due"])
            lcs, pcs = lc.isoformat(), pc.isoformat()
            at_close, paid, spent, since = a["opening_minor"], 0, 0, 0
            for r in rows:
                d = r["time"][:10]
                if r["account_id"] == a["id"]:
                    if d <= lcs:
                        at_close = r["new_minor"]
                        if d > pcs and r["type"] == "expense":
                            spent += r["amount_minor"]
                    else:
                        moved = r["new_minor"] - r["prev_minor"]
                        if moved > 0:
                            paid += moved
                        elif r["type"] == "expense":
                            since += r["amount_minor"]
                if r.get("to_account_id") == a["id"]:
                    if d <= lcs:
                        at_close = r["to_new_minor"]
                    else:
                        paid += r["to_new_minor"] - r["to_prev_minor"]
            owed = max(0, -at_close)
            left = max(0, owed - paid)
            out.append({"account_id": a["id"], "name": a["name"], "currency": ccy, "close": c["close"], "due": c["due"],
                        "last_close": lcs, "due_date": dd.isoformat(), "days_left": (dd - t).days,
                        "owed": money.from_minor(owed, ccy), "paid": money.from_minor(min(paid, owed), ccy), "left": money.from_minor(left, ccy),
                        "spent": money.from_minor(spent, ccy), "since": money.from_minor(since, ccy),
                        # 1.81.1 額度: what the card owes now (this statement not yet paid plus what was spent since) against its limit
                        **self._card_limit(c.get("limit"), max(0, -bal.get(a["id"], a["opening_minor"])), ccy, inst.get(a["id"], 0.0))})
        return sorted(out, key=lambda x: x["due_date"])

    @staticmethod
    def _card_limit(limit, owed_now_minor, ccy, inst_left=0.0):
        """1.81.2: the parts of 分期付款 not recorded yet take up the limit too."""
        now = money.from_minor(owed_now_minor, ccy)
        used = round(now + inst_left, 6)
        if not limit:
            return {"owed_now": now, "installments_left": inst_left, "limit": None, "used_pct": None}
        return {"owed_now": now, "installments_left": inst_left, "limit": limit, "used_pct": round(used / limit * 100, 1)}

    def set_ui_look(self, d):
        if not isinstance(d, dict):
            raise BookError("外觀設定的格式不對")
        if "nav" in d and (not isinstance(d["nav"], list) or not 1 <= len([k for k in d["nav"] if k in self.LOOK_NAV]) <= 4):
            raise BookError("手機下方選單要選 1～4 個頁面")
        with self.session() as c:
            new = self._look_clean(d, self.ui_look(c))
            self.set_setting(c, "ui_look", json.dumps(new, ensure_ascii=False))
            return new

    def set_ui_prefs(self, color=None, hide=None, pages=None):
        with self.session() as c:
            if color is not None:
                text = str(color).strip()
                if not re.fullmatch(r"#?[0-9A-Fa-f]{6}", text):
                    raise BookError("顏色需要是 6 碼 Hex 色碼，例如 #E6E6FA")
                self.set_setting(c, "ui_color", "#" + text.lstrip("#").upper())
            if hide is not None:
                self.set_setting(c, "ui_hide", "1" if hide else "0")
            if pages is not None:
                if not isinstance(pages, dict) or any(k not in self.HIDE_PAGES for k in pages):
                    raise BookError("不認得的頁面")
                cur = {p for p, on in self.ui_prefs(c)["pages"].items() if on}
                for k, v in pages.items():
                    (cur.add if v else cur.discard)(k)
                self.set_setting(c, "ui_hide_pages", json.dumps(sorted(cur)))
            return self.ui_prefs(c)

    # ---- 1.78.0 外觀風格（動漫風）與角色圖片 -----------------------------------------------------------------
    SKIN_STYLES = ("classic", "anime")
    SKIN_PLACES = ("corner", "background", "side", "avatar", "banner")      # 1.78.1: banner = 標題區背景
    SKIN_PHONE = ("small", "banner", "background", "hide")
    SKIN_AVATAR_SIZES = ("s", "m", "l")                                       # 1.78.1: 頭像大小
    SKIN_AVATAR_POS = ("left", "right")                                      # 1.79.4: 頭像位置 (標題左邊 / 右上角)
    SKIN_ROTATE = ("fixed", "daily", "page")
    SKIN_GRAD_DIR = ("down", "diag", "side")
    SKIN_BG_FIT = ("contain", "cover")                                         # 1.78.1: 整頁背景 完整顯示（兩邊模糊補滿）／填滿畫面
    SKIN_PAGES = ("overview", "calendar", "transactions", "advances", "exchange", "invest", "accounts", "reports",
                  "categories", "tags", "settings")
    SKIN_DEFAULT = {"style": "classic", "petals": True, "images": [], "image": None, "place": "corner", "size": 46,
                    "opacity": 92, "blur": 0, "flip": False, "x": 50, "y": 30, "phone": "small", "rotate": "fixed", "pages": {},
                    "grad": None, "grad_dir": "diag", "avatar_size": "m", "avatar_pos": "left", "av_crop": {}, "bg_pos": {}, "bg_fit": "contain", "bg_zoom": 100,
                    "avatar_too": False, "avatar_image": None, "avatar_today": None, "skip_bg": [], "skip_avatar": [], "avatar_add": [], "classic_cards": False, "cards_alpha": 92, "read": "auto"}

    SKIN_ID_RE = r"[a-f0-9]{16}\.(?:webp|png|jpg|gif|mp4|webm)"             # 1.79.1: mp4 / webm = 頭像影片
    SKIN_MIME = {"webp": "image/webp", "png": "image/png", "jpg": "image/jpeg", "gif": "image/gif", "mp4": "video/mp4", "webm": "video/webm"}

    def skin(self, conn):
        """The look chosen in Settings → 外觀 → 風格, shared by every device of this book. The pictures themselves are in the book's
        skin_images table (1.78.2; before, files in data/skin); here only their ids and names."""
        try:
            raw = json.loads(self.get_setting(conn, "ui_skin", "{}"))
        except ValueError:
            raw = {}
        return self._clean_skin(raw if isinstance(raw, dict) else {}, self._skin_have(conn))

    @staticmethod
    def _skin_have(conn):
        return {r[0] for r in conn.execute("SELECT id FROM skin_images")}

    def _skin_files_into_book(self):
        """Pictures the book's list names but the book does not have come back from the files kept beside it:
        - data/skin: where 1.78.0–1.78.1 kept them (every file there moves in, as in 1.78.2);
        - backups/skin and the second copy's skin folder: 1.78.4 keeps each picture there once instead of inside every backup file, so a
          restored backup finds its pictures there.
        1.81.20: "have" = in the media folder (or still inside the book, before it is moved out); they come back into the media folder.
        Called when the book opens and after a restore. The folders themselves are left as they are."""
        try:
            with self.session(quiet=True) as c:
                rows = {r[0]: r[1] for r in c.execute("SELECT id, LENGTH(data) FROM skin_images")}
                have = {i for i, n in rows.items() if n or (self.media_dir / i).is_file()}
                try:
                    raw = json.loads(self.get_setting(c, "ui_skin", "{}"))
                except ValueError:
                    raw = {}
                wanted = {str(x) for im in (raw.get("images") or []) if isinstance(im, dict)
                          for x in (im.get("id"), im.get("poster")) if x} if isinstance(raw, dict) else set()   # 1.79.1: a video's still picture too
                second = self.get_setting(c, "ab_dir", "") or ""
                n = 0
                legacy = self.skin_dir
                if legacy.is_dir():
                    for f in sorted(legacy.iterdir()):
                        if f.is_file() and f.name not in rows and re.fullmatch(self.SKIN_ID_RE, f.name):
                            self._skin_put(c, f.name, f.read_bytes())
                            have.add(f.name); rows[f.name] = 0; n += 1
                stores = [self.backup_dir / "skin"] + ([Path(second) / "skin"] if second else [])
                for iid in sorted(wanted - have):
                    if not re.fullmatch(self.SKIN_ID_RE, iid):
                        continue
                    for d in stores:
                        f = d / iid
                        if f.is_file():
                            self._skin_put(c, iid, f.read_bytes())
                            n += 1
                            break
            return n
        except (OSError, sqlite3.Error):
            logging.getLogger("pennyworth").exception("bringing the character pictures back into the book failed")
            return 0

    # ---- 1.81.20 (使用者 2026-12-13：圖片越來越多會越來越重): the pictures and videos live in a media folder beside the book, one file each
    # (named by their content's hash, never changed once written); the book's skin_images table keeps the list (its data column empty).
    # The book stays a few MB however many pictures there are, so it opens, saves and backs up quickly — on the 用戶版 every change was
    # written back to the phone's storage as the whole book file, pictures and all. A book that still holds its pictures (made before,
    # a restored 「下載備份檔」) moves them out when it opens: each file is written and read back before its copy in the book is emptied.
    @property
    def media_dir(self):
        return self.data_dir / "media"

    def _media_write(self, iid, data):
        f = self.media_dir / iid
        if f.is_file() and f.stat().st_size == len(data):
            return f
        self.media_dir.mkdir(parents=True, exist_ok=True)
        tmp = self.media_dir / (iid + ".part")
        with open(tmp, "wb") as fh:
            fh.write(data)
            fh.flush()
            try:
                os.fsync(fh.fileno())
            except OSError:
                pass
        tmp.replace(f)
        return f

    def _skin_put(self, c, iid, data):
        """One picture into the media folder, and onto the book's list."""
        self._media_write(iid, bytes(data))
        c.execute("INSERT OR IGNORE INTO skin_images(id,data,created_at) VALUES(?,x'',?)", (iid, now_iso()))

    def _skin_drop(self, c, iid):
        """Off the list; its file goes to backups/skin (an older backup may still list it; prune_skin_store removes it when none does)."""
        c.execute("DELETE FROM skin_images WHERE id=?", (iid,))
        f = self.media_dir / iid
        if f.is_file():
            try:
                store = self.backup_dir / "skin"
                store.mkdir(parents=True, exist_ok=True)
                if (store / iid).is_file():
                    f.unlink()
                else:
                    f.replace(store / iid)
            except OSError:
                pass

    def _skin_prune_later(self):
        try:
            self.prune_skin_store(self.backup_dir)
        except (OSError, sqlite3.Error):
            pass

    def skin_out_of_book(self):
        """Pictures still inside the book move to the media folder (see above); returns how many. Safe to stop at any point: a picture's
        copy in the book is emptied only after its file is written and read back the same."""
        moved = 0
        try:
            with self._lock:
                conn = db.connect(self.db_path)
                try:
                    ids = [r[0] for r in conn.execute("SELECT id FROM skin_images WHERE LENGTH(data) > 0")]
                    for iid in ids:
                        if not re.fullmatch(self.SKIN_ID_RE, str(iid)):
                            continue
                        r = conn.execute("SELECT data FROM skin_images WHERE id=?", (iid,)).fetchone()
                        if not r or not r[0]:
                            continue
                        data = bytes(r[0])
                        f = self._media_write(iid, data)
                        if f.read_bytes() != data:
                            f.unlink(missing_ok=True)
                            continue
                        conn.execute("UPDATE skin_images SET data=x'' WHERE id=?", (iid,))
                        conn.commit()
                        moved += 1
                    if moved:
                        conn.execute("VACUUM")
                finally:
                    conn.close()
                if moved:
                    self._stamp += 1
        except (OSError, sqlite3.Error):
            logging.getLogger("pennyworth").exception("moving the character pictures out of the book failed (they stay inside it)")
        self.media_moved = getattr(self, "media_moved", 0) + moved      # (the 用戶版 saves its storage once after starting when this is set)
        return moved

    def media_to_store(self, store):
        """Every picture on the book's list, once, in a backup folder's skin store (a hard link where the drive allows: no second copy on
        the disk). Not on the 用戶版 phone: there the media folder itself is what its backups find."""
        if os.environ.get("PENNYWORTH_PHONE"):
            return 0
        n = 0
        with self.session() as c:
            ids = [r[0] for r in c.execute("SELECT id FROM skin_images")]
        for iid in ids:
            src, dst = self.media_dir / iid, Path(store) / iid
            if not src.is_file() or dst.is_file() or not re.fullmatch(self.SKIN_ID_RE, str(iid)):
                continue
            Path(store).mkdir(parents=True, exist_ok=True)
            try:
                os.link(src, dst)
            except OSError:
                tmp = Path(store) / (iid + ".part")
                shutil.copyfile(src, tmp)
                tmp.replace(dst)
            n += 1
        return n

    def _pictures_into(self, path):
        """A copy of the book with every picture inside it (「下載備份檔」, one file for another computer or phone)."""
        con = sqlite3.connect(str(path))
        try:
            for (iid,) in con.execute("SELECT id FROM skin_images WHERE LENGTH(data) = 0").fetchall():
                f = self.media_dir / iid
                if f.is_file():
                    con.execute("UPDATE skin_images SET data=? WHERE id=?", (f.read_bytes(), iid))
            con.commit()
        finally:
            con.close()

    def media_usage(self):
        """1.81.20 D: how much room the pictures and videos take — total, photos, videos and GIFs, and the largest ones (by name)."""
        with self.session() as c:
            sk = self.skin(c)
            inside = {r[0]: r[1] for r in c.execute("SELECT id, LENGTH(data) FROM skin_images")}
        size = lambda i: (inside.get(i) or 0) or ((self.media_dir / i).stat().st_size if i and (self.media_dir / i).is_file() else 0)
        items = []
        for im in sk["images"]:
            b = size(im["id"]) + (size(im.get("poster")) if im.get("poster") else 0)
            items.append({"id": im["id"], "name": im.get("name") or "", "kind": im.get("kind") or "photo", "bytes": b})
        tot = lambda k: sum(x["bytes"] for x in items if (x["kind"] == "photo") == (k == "photo"))
        try:
            book = self.db_path.stat().st_size
        except OSError:
            book = 0
        return {"count": len(items), "bytes": sum(x["bytes"] for x in items), "photo": tot("photo"), "motion": tot("motion"),
                "book": book, "largest": sorted(items, key=lambda x: -x["bytes"])[:8]}

    # ---- 1.78.4: backups keep each picture once, beside them, instead of inside every backup file --------------------------------
    def make_backup_file(self, reason, slim=True, pictures=True):
        """A backup of the book. With slim (every backup but 「下載備份檔」), the pictures are written once to backups/skin (by their hash
        names, so the same picture is never stored twice) and taken out of the backup file, which keeps only their list.
        1.81.20: the pictures are in the media folder: a slim backup links the new ones into backups/skin; 「下載備份檔」 puts them
        inside the file unless pictures is False (B: a small file with the entries only)."""
        path = db.make_backup(self.db_path, self.backup_dir, reason)
        if not slim:
            if pictures:
                try:
                    self._pictures_into(path)
                except (OSError, sqlite3.Error):
                    logging.getLogger("pennyworth").exception("putting the pictures into the backup file failed")
                    path.unlink(missing_ok=True)
                    raise BookError("備份檔做到一半失敗（圖片放不進去），請再試一次")
            return path
        if slim:
            try:
                self.media_to_store(self.backup_dir / "skin")
            except (OSError, sqlite3.Error):
                logging.getLogger("pennyworth").exception("keeping the pictures beside the backup failed")
            try:
                # this one, and any older backup that still holds its pictures (made by 1.78.2–1.78.3, or a 「下載備份檔」 copy)
                for p in sorted(self.backup_dir.iterdir()):
                    if db.BACKUP_RE.match(p.name) and (p == path or self._backup_holds_pictures(p)):
                        self._slim_backup(p, self.backup_dir / "skin")
                self.prune_skin_store(self.backup_dir)
            except (OSError, sqlite3.Error):
                logging.getLogger("pennyworth").exception("keeping the pictures beside the backup failed (they stay inside it)")
        return path

    @staticmethod
    def _backup_holds_pictures(path):
        try:
            con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
            try:
                return bool(con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='skin_images'").fetchone()
                            and con.execute("SELECT 1 FROM skin_images WHERE LENGTH(data) > 0 LIMIT 1").fetchone())
            finally:
                con.close()
        except sqlite3.Error:
            return False

    @classmethod
    def _slim_backup(cls, path, store):
        con = sqlite3.connect(str(path))
        try:
            if not con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='skin_images'").fetchone():
                return
            rows = con.execute("SELECT id, data FROM skin_images").fetchall()
            if not rows:
                return
            store.mkdir(parents=True, exist_ok=True)
            for iid, data in rows:
                f = store / iid
                if re.fullmatch(cls.SKIN_ID_RE, iid) and not f.is_file():
                    tmp = store / (iid + ".part")
                    tmp.write_bytes(data)
                    tmp.replace(f)
            con.execute("DELETE FROM skin_images")                     # only after every picture is safely beside it
            con.commit()
            con.execute("VACUUM")
        finally:
            con.close()

    @classmethod
    def backup_skin_ids(cls, path):
        """The pictures a backup file's settings list (empty for a file that cannot be read)."""
        try:
            con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
            try:
                r = con.execute("SELECT value FROM settings WHERE key='ui_skin'").fetchone()
            finally:
                con.close()
            raw = json.loads(r[0]) if r else {}
            return {str(x) for im in (raw.get("images") or []) if isinstance(im, dict) for x in (im.get("id"), im.get("poster")) if x}
        except (sqlite3.Error, ValueError, TypeError, AttributeError):
            return None

    def prune_skin_store(self, folder, keep_live=True):
        """Pictures in <folder>/skin that no backup there (nor the book itself) lists any more are deleted."""
        store = Path(folder) / "skin"
        if not store.is_dir():
            return 0
        used = set()
        for p in Path(folder).iterdir():
            if db.BACKUP_RE.match(p.name):
                ids = self.backup_skin_ids(p)
                if ids is None:
                    return 0                                         # a backup we cannot read: delete nothing
                used |= ids
        if keep_live:
            with self.session() as c:
                used |= self._skin_have(c)
        n = 0
        for f in store.iterdir():
            if f.is_file() and re.fullmatch(self.SKIN_ID_RE, f.name) and f.name not in used:
                f.unlink(); n += 1
        return n

    def skin_image(self, iid):
        """-> (mime, bytes) of one character picture."""
        if not re.fullmatch(self.SKIN_ID_RE, str(iid or "")):
            raise BookError("找不到這張圖片", 404)
        with self.session() as c:
            r = c.execute("SELECT data FROM skin_images WHERE id=?", (iid,)).fetchone()
        if r and r["data"]:
            return self.SKIN_MIME[iid.rsplit(".", 1)[1]], bytes(r["data"])
        f = self.media_dir / iid                                # 1.81.20: kept beside the book
        if r and f.is_file():
            return self.SKIN_MIME[iid.rsplit(".", 1)[1]], f.read_bytes()
        raise BookError("找不到這張圖片", 404)                  # 1.78.6: the phone's working copy keeps the names only: "not here", never an empty picture

    def _clean_skin(self, raw, have):
        d = dict(self.SKIN_DEFAULT)
        pick = lambda k, ok: raw.get(k) if raw.get(k) in ok else d[k]
        num = lambda k, lo, hi: max(lo, min(hi, int(raw[k]))) if isinstance(raw.get(k), (int, float)) and not isinstance(raw.get(k), bool) else d[k]
        d.update(style=pick("style", self.SKIN_STYLES), place=pick("place", self.SKIN_PLACES), phone=pick("phone", self.SKIN_PHONE),
                 rotate=pick("rotate", self.SKIN_ROTATE), size=num("size", 15, 90), opacity=num("opacity", 10, 100),
                 blur=num("blur", 0, 20), x=num("x", 0, 100), y=num("y", 0, 100), grad_dir=pick("grad_dir", self.SKIN_GRAD_DIR),
                 avatar_size=pick("avatar_size", self.SKIN_AVATAR_SIZES), avatar_pos=pick("avatar_pos", self.SKIN_AVATAR_POS), bg_fit=pick("bg_fit", self.SKIN_BG_FIT), bg_zoom=num("bg_zoom", 50, 200), cards_alpha=num("cards_alpha", 40, 100),
                 grad=str(raw["grad"]).upper() if re.fullmatch(r"#[0-9A-Fa-f]{6}", str(raw.get("grad") or "")) else None)   # 1.78.0: 漸層第二色
        # 1.79.0 看得到背景 ←→ 文字清楚: "auto" (each photo decides) or a fixed 40–100; a 經典風卡片 opacity set before (cards_alpha) carries over
        rd = raw.get("read")
        if isinstance(rd, (int, float)) and not isinstance(rd, bool):
            d["read"] = max(40, min(100, int(rd)))
        elif rd != "auto" and "read" not in raw and isinstance(raw.get("cards_alpha"), (int, float)) and not isinstance(raw.get("cards_alpha"), bool) \
                and int(raw["cards_alpha"]) != 92:
            d["read"] = max(40, min(100, int(raw["cards_alpha"])))
        for k in ("petals", "flip", "avatar_too", "classic_cards"):     # 1.78.3 avatar_too: the avatar beside the title together with the background; 1.78.7 classic_cards: 經典風卡片
            if isinstance(raw.get(k), bool):
                d[k] = raw[k]
        imgs = []
        for im in raw.get("images") or []:
            # a picture that is not in the book (e.g. the phone's working copy, which leaves them out) simply drops out of the list
            if isinstance(im, dict) and re.fullmatch(self.SKIN_ID_RE, str(im.get("id", ""))) and im["id"] in have:
                e = {"id": im["id"], "name": str(im.get("name") or "")[:40],
                     "color": im["color"] if re.fullmatch(r"#[0-9A-F]{6}", str(im.get("color", ""))) else None}
                g = str(im.get("group") or "").strip()[:20]      # 1.78.7: the picture's 分類 (kept only when there is one)
                if g:
                    e["group"] = g
                if re.fullmatch(r"[0-9a-f]{22}", str(im.get("ph") or "")):
                    e["ph"] = im["ph"]                            # 1.79.0: the picture's "looks like" fingerprint (duplicate check)
                # 1.79.1 頭像影片: a video (mp4/webm) or an animated GIF, with its still picture (which must be in the book too)
                vid = im["id"].rsplit(".", 1)[1] in ("mp4", "webm")
                if vid or (im.get("kind") == "gif" and im["id"].endswith(".gif")):
                    pst = str(im.get("poster") or "")
                    if not (re.fullmatch(self.SKIN_ID_RE, pst) and pst.rsplit(".", 1)[1] in ("jpg", "webp", "png") and pst in have):
                        if vid:
                            continue                              # (a video without its still picture cannot be shown well: left out)
                    else:
                        e["kind"] = "video" if vid else "gif"
                        e["poster"] = pst
                        if isinstance(im.get("dur"), (int, float)) and not isinstance(im.get("dur"), bool) and 0 < im["dur"] <= 11:
                            e["dur"] = round(float(im["dur"]), 2)
                        if vid and im.get("audio") is True:
                            e["audio"] = True
                if isinstance(im.get("hue"), int) and not isinstance(im.get("hue"), bool) and 0 <= im["hue"] < 360:
                    e["hue"] = im["hue"]                          # 1.78.7: the picture's main hue for chart colours, worked out once, shared by every device
                imgs.append(e)
        d["images"] = imgs                                  # 1.78.3: no limit on how many (it was 40)
        ids = {im["id"] for im in imgs}
        d["image"] = raw.get("image") if raw.get("image") in ids else (imgs[0]["id"] if imgs else None)
        d["avatar_image"] = raw.get("avatar_image") if raw.get("avatar_image") in ids else None     # 1.78.3: None = drawn like the background, but a different one
        for k in ("skip_bg", "skip_avatar", "avatar_add"):  # 1.78.4: pictures left out of the rotation (每天隨機換／每頁不同) of the background / the avatar;
            # 1.81.19 avatar_add: photos put into the avatar's rotation by hand (by default the avatar takes the videos and GIFs only, when there are any)
            v = raw.get(k) if isinstance(raw.get(k), list) else []
            d[k] = [i for i in dict.fromkeys(str(x) for x in v) if i in ids]
        pages = raw.get("pages") if isinstance(raw.get("pages"), dict) else {}
        d["pages"] = {k: v for k, v in pages.items() if k in self.SKIN_PAGES and (v == "none" or v in ids)}
        # 1.79.4 每張背景照片自己的位置 (dragged on the page so a face is not under the avatar or the title): {id: [x, y]} in % (0–100)
        bp = raw.get("bg_pos") if isinstance(raw.get("bg_pos"), dict) else {}
        okn = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
        d["bg_pos"] = {k: [max(0, min(100, int(v[0]))), max(0, min(100, int(v[1])))] for k, v in bp.items()
                       if k in ids and isinstance(v, (list, tuple)) and len(v) == 2 and okn(v[0]) and okn(v[1])}
        # 1.79.5 頭像裡的位置: which part of each picture or video shows inside the round avatar {id: [x %, y %, zoom %]} (x, y: the
        # centre of what shows; zoom 100–300)
        ac = raw.get("av_crop") if isinstance(raw.get("av_crop"), dict) else {}
        # 1.81.8: [u ‰, v ‰, zoom %, fill, 2] — the centre of what shows as a share of the WHOLE picture (-500 … 1500 ‰: also off its edge),
        # zoom 25–300 %, fill 0 picture colour / 1 white / 2 black / 3 clear; the older three numbers are kept as they were
        d["av_crop"] = {}
        for k, v in ac.items():
            if k not in ids or not isinstance(v, (list, tuple)) or not all(okn(x) for x in v):
                continue
            if len(v) == 3:
                d["av_crop"][k] = [max(0, min(100, int(v[0]))), max(0, min(100, int(v[1]))), max(100, min(300, int(v[2])))]
            elif len(v) == 5:
                d["av_crop"][k] = [max(-500, min(1500, int(v[0]))), max(-500, min(1500, int(v[1]))), max(25, min(300, int(v[2]))), max(0, min(3, int(v[3]))), 2]
        # 1.79.3 手動換頭像只換今天: {"day": "YYYY-MM-DD", "all": id, "pages": {route: id}}; the next day the daily draw goes on by itself
        t = raw.get("avatar_today") if isinstance(raw.get("avatar_today"), dict) else None
        d["avatar_today"] = None
        if t and re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(t.get("day") or "")):
            tp = t.get("pages") if isinstance(t.get("pages"), dict) else {}
            keep = {"day": t["day"], "all": t.get("all") if t.get("all") in ids else None,
                    "pages": {k: v for k, v in tp.items() if k in self.SKIN_PAGES and v in ids}}
            if keep["all"] or keep["pages"]:
                d["avatar_today"] = keep
        return d

    def set_skin(self, value):
        if not isinstance(value, dict):
            raise BookError("外觀設定格式不對")
        with self.session(quiet=True) as c:
            cur = self.skin(c)
            merged = {**cur, **value}
            if "images" not in value:
                merged["images"] = cur["images"]          # the image list changes only through upload / delete
            clean = self._clean_skin(merged, self._skin_have(c))
            self.set_setting(c, "ui_skin", json.dumps(clean, ensure_ascii=False))
            return clean

    @property
    def skin_dir(self):
        """Where 1.78.0–1.78.1 kept the pictures as files (now only read by _skin_files_into_book)."""
        return self.data_dir / "skin"

    def _skin_ext(self, data, video=False):
        kinds = {b"\x89PNG": "png", b"\xff\xd8\xff": "jpg", b"GIF8": "gif"}
        ext = next((e for sig, e in kinds.items() if data.startswith(sig)), None)
        if ext is None and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            ext = "webp"
        if video:                                                 # 1.79.1 頭像影片 (made small on the phone: about 320 px, at most 10 s)
            ext = "mp4" if data[4:8] == b"ftyp" else "webm" if data[:4] == b"\x1aE\xdf\xa3" else None
            if not ext:
                raise BookError("只接受 MP4、WebM 影片")
            if len(data) > 6 * 1024 * 1024:
                raise BookError("影片太大了（上限 6 MB；手機會先縮小，通常不到 1 MB）")
            return ext
        if not ext:
            raise BookError("只接受 PNG、JPG、WebP、GIF 圖片")
        if len(data) > 8 * 1024 * 1024:
            raise BookError("圖片太大了（上限 8 MB）")
        return ext

    def edit_skin_image(self, iid, data=None, name=None, color=None, copy=False, group=None, hue=False):
        """The picture editor's save: replace a picture in place (same spot in the list, same pages use it) or keep it and add the edited one as a copy."""
        import hashlib
        if copy:
            if data is None:
                raise BookError("沒有收到圖片")
            with self.session(quiet=True) as c:
                old = next((im for im in self.skin(c)["images"] if im["id"] == iid), None)
            if not old:
                raise BookError("找不到這張圖片")
            entry, clean = self.add_skin_image(data, name or (old["name"][:36] + " 2"), color if color is not None else old.get("color"))
            if old.get("group") and not entry.get("group"):
                return self.set_skin_group([entry["id"]], old["group"], entry_of=entry["id"])
            return entry, clean
        with self.session(quiet=True) as c:
            cur = self.skin(c)
            idx = next((i for i, im in enumerate(cur["images"]) if im["id"] == iid), None)
            if idx is None:
                raise BookError("找不到這張圖片")
            entry = dict(cur["images"][idx])
            new_id = iid
            if data is not None and entry.get("kind"):
                raise BookError("影片和動圖只能改名稱和分類")      # 1.79.1 (the picture editor is for photos)
            if data is not None:
                ext = self._skin_ext(data)
                new_id = hashlib.sha256(data).hexdigest()[:16] + "." + ext
                if new_id != iid and any(im["id"] == new_id for im in cur["images"]):
                    raise BookError("清單裡已經有一張一模一樣的圖片")
                self._skin_put(c, new_id, data)
                entry["id"] = new_id
                entry.pop("hue", None)                          # a changed picture: its main hue is worked out again
            if name is not None:
                entry["name"] = str(name).strip()[:40] or entry["name"]
            if color is not None:
                entry["color"] = color or None
            if group is not None:
                entry["group"] = str(group).strip()[:20]
            if hue is not False:
                entry["hue"] = hue if isinstance(hue, int) and not isinstance(hue, bool) and 0 <= hue < 360 else None
            cur["images"][idx] = entry
            if new_id != iid:                                   # everything that pointed at the old picture now points at the edited one
                if cur["image"] == iid:
                    cur["image"] = new_id
                cur["pages"] = {k: (new_id if v == iid else v) for k, v in cur["pages"].items()}
                self._skin_drop(c, iid)
            clean = self._clean_skin(cur, self._skin_have(c))
            self.set_setting(c, "ui_skin", json.dumps(clean, ensure_ascii=False))
        return next(im for im in clean["images"] if im["id"] == new_id), clean

    def add_skin_image(self, data, name, color=None, ph=None, kind=None, poster=None, dur=None, audio=None):
        """Save one uploaded picture (already shrunk by the page) beside the book; returns its entry.
        1.79.1 頭像影片: kind "video" (MP4 / WebM, made small on the phone) or "gif" (an animated GIF kept as it is), each with a still
        picture (poster: shown while it loads, in the picture box, and when the system asks for less motion), its length and whether it
        has sound (played only when it is opened large)."""
        import hashlib
        kind = kind if kind in ("video", "gif") else None
        ext = self._skin_ext(data, video=kind == "video")
        if kind == "gif" and ext != "gif":
            kind = None
        if kind and not poster:
            raise BookError("影片／動圖少了靜止畫面")
        pid = None
        if kind:
            pext = self._skin_ext(poster)
            if pext not in ("jpg", "webp", "png"):
                raise BookError("靜止畫面要是 JPG、WebP 或 PNG")
            pid = hashlib.sha256(poster).hexdigest()[:16] + "." + pext
        with self.session(quiet=True) as c:
            cur = self.skin(c)
            iid = hashlib.sha256(data).hexdigest()[:16] + "." + ext
            self._skin_put(c, iid, data)
            entry = {"id": iid, "name": str(name or "")[:40] or ("影片" if kind == "video" else "圖片"), "color": color}
            if pid:
                self._skin_put(c, pid, poster)
                entry.update(kind=kind, poster=pid)
                if isinstance(dur, (int, float)) and not isinstance(dur, bool) and 0 < dur <= 11:
                    entry["dur"] = round(float(dur), 2)
                if kind == "video" and audio is True:
                    entry["audio"] = True
            if ph and re.fullmatch(r"[0-9a-f]{22}", str(ph)):  # 1.79.0: the "looks like" fingerprint, for the duplicate check before uploads
                entry["ph"] = str(ph)
            if all(im["id"] != iid for im in cur["images"]):
                cur["images"].append(entry)
            clean = self._clean_skin(cur, self._skin_have(c))
            self.set_setting(c, "ui_skin", json.dumps(clean, ensure_ascii=False))
            return next(im for im in clean["images"] if im["id"] == iid), clean

    def set_skin_group(self, ids, group, entry_of=None):
        """1.78.7: put pictures in a 分類 ("" takes them out of any). -> the skin, or (entry, skin) when entry_of names a picture."""
        if not isinstance(ids, list) or not all(isinstance(i, str) for i in ids):
            raise BookError("要分類的圖片清單不正確")
        g = str(group or "").strip()[:20]
        with self.session(quiet=True) as c:
            cur = self.skin(c)
            want = set(ids)
            for im in cur["images"]:
                if im["id"] in want:
                    im["group"] = g
            clean = self._clean_skin(cur, self._skin_have(c))
            self.set_setting(c, "ui_skin", json.dumps(clean, ensure_ascii=False))
        if entry_of:
            return next(im for im in clean["images"] if im["id"] == entry_of), clean
        return clean

    def remove_skin_image(self, iid):
        with self.session(quiet=True) as c:
            cur = self.skin(c)
            if all(im["id"] != iid for im in cur["images"]):
                raise BookError("找不到這張圖片")
            gone = next(im for im in cur["images"] if im["id"] == iid)
            cur["images"] = [im for im in cur["images"] if im["id"] != iid]
            if cur["image"] == iid:
                cur["image"] = None
            self._skin_drop(c, iid)
            pst = gone.get("poster")                                 # 1.79.1: a video's still picture goes with it (unless another uses it)
            if pst and not any(im.get("poster") == pst or im["id"] == pst for im in cur["images"]):
                self._skin_drop(c, pst)
            clean = self._clean_skin(cur, self._skin_have(c))
            self.set_setting(c, "ui_skin", json.dumps(clean, ensure_ascii=False))
        self._skin_prune_later()
        return clean

    def tile_order(self, conn):
        """The order the user dragged the overview tiles into: {"expense": [names], "income": [names]}."""
        try:
            d = json.loads(self.get_setting(conn, "tile_order", "{}"))
        except ValueError:
            d = {}
        return {k: [str(x) for x in d.get(k, []) if isinstance(x, str)] for k in ("expense", "income")} if isinstance(d, dict) else {"expense": [], "income": []}

    def set_tile_order(self, kind, names):
        if kind not in ("expense", "income") or not isinstance(names, list):
            raise BookError("排序資料不正確")
        clean, seen = [], set()
        for n in names[:300]:
            n = str(n).strip()[:60]
            if n and n not in seen:
                seen.add(n); clean.append(n)
        with self.session() as c:
            cur = self.tile_order(c)
            cur[kind] = clean
            self.set_setting(c, "tile_order", json.dumps(cur, ensure_ascii=False))

    # The blocks of the overview page, in their usual order. The person can hide them and put them in another order (see set_home_layout).
    HOME_BLOCKS = ("summary", "review", "networth", "events", "reminders", "tiles", "budget", "goals", "accounts", "recent")
    HOME_OFF = ("networth",)            # blocks that start hidden: a new block must not change a page people already use

    def _clean_home(self, d):
        """-> {"order": [every block, once], "hidden": [blocks]}. A block this version has that the saved layout does not know (it came with a
        newer version) takes its usual place in the order, and starts hidden when it is one of the blocks that start hidden."""
        known = list(self.HOME_BLOCKS)
        if not isinstance(d, dict):
            return {"order": known, "hidden": [b for b in known if b in self.HOME_OFF]}
        order = []
        for x in d.get("order") if isinstance(d.get("order"), list) else []:
            if isinstance(x, str) and x in known and x not in order:
                order.append(x)
        hidden = {x for x in (d.get("hidden") if isinstance(d.get("hidden"), list) else []) if isinstance(x, str) and x in known}
        for i, b in enumerate(known):
            if b not in order:
                before = next((p for p in reversed(known[:i]) if p in order), None)
                order.insert(order.index(before) + 1 if before else 0, b)
                if b in self.HOME_OFF:
                    hidden.add(b)
        out = {"order": order, "hidden": [b for b in order if b in hidden]}
        if isinstance(d.get("side"), list):            # 1.78.7: the blocks a wide screen puts in the right-hand column (left out = the usual ones)
            out["side"] = [b for b in order if b in {x for x in d["side"] if isinstance(x, str)}]
        return out

    def home_layout(self, conn):
        try:
            d = json.loads(self.get_setting(conn, "home_layout", "") or "null")
        except ValueError:
            d = None
        return self._clean_home(d)

    def set_home_layout(self, d):
        """Save the overview's layout ({"order": [...], "hidden": [...]}); None or {} puts the usual layout back."""
        if d in (None, {}, False):
            with self.session() as c:
                c.execute("DELETE FROM settings WHERE key='home_layout'")
                return self.home_layout(c)
        if not isinstance(d, dict) or not isinstance(d.get("order"), list) or not isinstance(d.get("hidden", []), list) or not isinstance(d.get("side", []), list):
            raise BookError("首頁版面的資料不正確")
        if any(x not in self.HOME_BLOCKS for x in list(d["order"]) + list(d.get("hidden", [])) + list(d.get("side", []))):
            raise BookError("不認得的首頁區塊")
        with self.session() as c:
            self.set_setting(c, "home_layout", json.dumps(self._clean_home(d)))
            return self.home_layout(c)

    def count_transfers(self, conn):
        """Whether monthly totals and reports also count transfers (out = expense, in = income)."""
        return self.get_setting(conn, "count_transfers", "0") == "1"

    def report_excluded(self, conn):
        """1.77.1: categories the reports leave out (e.g. "difference", a balance adjustment kept as an expense): not real spending."""
        try:
            v = json.loads(self.get_setting(conn, "report_exclude", "[]"))
        except ValueError:
            return []
        return [str(x) for x in v if isinstance(x, str)][:50] if isinstance(v, list) else []

    def set_report_excluded(self, names):
        if not isinstance(names, (list, tuple)):
            raise BookError("報表不算的類別要是一個清單")
        out = []
        for n in names:
            n = str(n or "").strip()[:40]
            if n and n not in out:
                out.append(n)
        with self.session() as c:
            self.set_setting(c, "report_exclude", json.dumps(out[:50], ensure_ascii=False))
        return out

    REPORT_VIEW_KEYS = {"kind": str, "group": str, "span": str, "from": str, "to": str, "cmpKind": str, "cmpMode": str, "shareKind": str,
                        "shareBy": str, "bview": str, "range": str, "when": str, "year": int, "month": int, "vsA": dict, "vsB": dict}
    VIEW_STATE_KEYS = {                                   # 1.77.5: other pages' places, kept for every device
        "tx": {"q": str, "type": str, "account_id": str, "tag": str, "category": str, "from": str, "to": str, "group": str, "transfers": bool},
        "cal": {"y": int, "m": int, "when": str},
        "inv": {"wide": str},                             # 1.81.9: the holdings opened with 詳細 on the investment page (phone): account ids, comma-separated
    }
    VIEW_STATE_LEN = {"inv": 400}                         # (the others keep short values)

    @staticmethod
    def _clean_fields(v, keys, strlen=40):
        out = {}
        for k, typ in keys.items():
            x = v.get(k)
            if x is None:
                continue
            if typ is int and (isinstance(x, bool) or not isinstance(x, int)):
                continue
            if typ is dict:
                if isinstance(x, dict):
                    out[k] = {kk: str(vv)[:20] for kk, vv in x.items() if kk in ("span", "from", "to", "ym", "y") and isinstance(vv, str)}      # 1.77.6: ym / y = a chosen month or year
                continue
            if not isinstance(x, typ):
                continue
            out[k] = x[:strlen] if typ is str else (max(0, min(3000, x)) if typ is int else x)
        return out

    def view_state(self, conn):
        try:
            v = json.loads(self.get_setting(conn, "view_state", "{}"))
        except ValueError:
            return {}
        return v if isinstance(v, dict) else {}

    def set_view_state(self, v):
        """Merges one or more pages' places ({"tx": {...}} or {"cal": {...}}); a page set to None is forgotten."""
        if not isinstance(v, dict):
            raise BookError("頁面狀態格式不正確")
        with self.session(quiet=True) as c:
            cur = self.view_state(c)
            for page, keys in self.VIEW_STATE_KEYS.items():
                if page in v:
                    if v[page] is None:
                        cur.pop(page, None)
                    elif isinstance(v[page], dict):
                        cur[page] = self._clean_fields(v[page], keys, self.VIEW_STATE_LEN.get(page, 80))
            self.set_setting(c, "view_state", json.dumps(cur, ensure_ascii=False))
        return cur

    # 1.78.6: one-time tips the person closed with 「知道了」, kept with the book so they stay closed on every device (and after the
    # browser clears its storage). Only short names; adding is a union, so two devices never undo each other.
    HINT_RE = re.compile(r"^[a-z0-9_-]{1,40}$")

    def hints_done(self, conn):
        try:
            v = json.loads(self.get_setting(conn, "hints_done", "[]"))
        except ValueError:
            return []
        return [x for x in v if isinstance(x, str) and self.HINT_RE.match(x)][:60] if isinstance(v, list) else []

    def add_hints_done(self, names):
        if isinstance(names, str):
            names = [names]
        if not isinstance(names, list):
            raise BookError("提示名稱格式不正確")
        with self.session(quiet=True) as c:
            cur = self.hints_done(c)
            for n in names:
                if isinstance(n, str) and self.HINT_RE.match(n) and n not in cur:
                    cur.append(n)
            cur = cur[-60:]
            self.set_setting(c, "hints_done", json.dumps(cur))
        return cur

    def report_bookmarks(self, conn):
        try:
            v = json.loads(self.get_setting(conn, "report_bookmarks", "[]"))
        except ValueError:
            return []
        return v if isinstance(v, list) else []

    def set_report_bookmarks(self, items):
        """1.77.5: up to 12 named report views (a chart, a grouping and a period) to switch to with one tap."""
        if not isinstance(items, list):
            raise BookError("常用報表要是一個清單")
        out = []
        for b in items[:12]:
            if not isinstance(b, dict):
                continue
            name = str(b.get("name") or "").strip()[:30]
            view = b.get("view")
            if not name or not isinstance(view, dict):
                continue
            out.append({"name": name, "view": self._clean_fields(view, self.REPORT_VIEW_KEYS, 20)})
        with self.session(quiet=True) as c:
            self.set_setting(c, "report_bookmarks", json.dumps(out, ensure_ascii=False))
        return out

    def report_view(self, conn):
        """1.77.4: the report's last choices (chart, grouping, period), kept in the book so the computer and the phone open it the same way."""
        try:
            v = json.loads(self.get_setting(conn, "report_view", "null"))
        except ValueError:
            return None
        return v if isinstance(v, dict) else None

    def set_report_view(self, v):
        if v is None:
            out = None
        else:
            if not isinstance(v, dict):
                raise BookError("報表選擇格式不正確")
            out = self._clean_fields(v, self.REPORT_VIEW_KEYS, 20)
        with self.session(quiet=True) as c:                # quiet: the other device picks it up with its next refresh, nothing is redrawn now
            self.set_setting(c, "report_view", json.dumps(out, ensure_ascii=False))
        return out

    def set_count_transfers(self, on):
        with self.session() as c:
            self.set_setting(c, "count_transfers", "1" if on else "0")

    TRANSFER_LABEL = "轉帳"

    def flows(self, rows, accts, with_transfers=False, tags=None):
        """Income / expense lines of the ledger for the totals and reports. A transfer is two lines when
        `with_transfers` is on: the sending account's side is an expense, the receiving account's side an income
        (in its own currency, so an exchange shows its spread). Zeroing adjustments are never counted."""
        for r in rows:
            if r["type"] in ("income", "expense"):
                if r.get("no_stats"):                       # an advance for a friend / a claim: money moved, but it is not really spending
                    if with_transfers and (r.get("settle_of") or r.get("advance")):      # ... a transfer, in the eyes of the person who turned "count transfers" on (1.66.0)
                        a = accts[r["account_id"]]
                        yield {"id": r["id"], "type": r["type"], "time": r["time"], "ccy": a["currency"], "minor": r["amount_minor"],
                               "category": self.TRANSFER_LABEL, "note": r["note"], "account": a["name"], "transfer": True,
                               "tags": (tags or {}).get(r["id"], [])}
                    continue
                a = accts[r["account_id"]]
                yield {"id": r["id"], "type": r["type"], "time": r["time"], "ccy": a["currency"], "minor": r["amount_minor"],
                       "category": r["category"], "note": r["note"], "account": a["name"], "tags": (tags or {}).get(r["id"], []),
                       "no_budget": bool(r.get("no_budget"))}
            elif r["type"] == "transfer" and with_transfers:
                a, b = accts[r["account_id"]], accts[r["to_account_id"]]
                yield {"id": r["id"], "type": "expense", "time": r["time"], "ccy": a["currency"], "minor": r["amount_minor"],
                       "category": self.TRANSFER_LABEL, "note": r["note"], "account": a["name"], "transfer": True,
                       "tags": (tags or {}).get(r["id"], [])}
                yield {"id": r["id"], "type": "income", "time": r["time"], "ccy": b["currency"], "minor": r["to_amount_minor"],
                       "category": self.TRANSFER_LABEL, "note": r["note"], "account": b["name"], "transfer": True,
                       "tags": (tags or {}).get(r["id"], [])}

    def base_currency(self, conn):
        return self.get_setting(conn, "base_currency", DEFAULT_BASE_CURRENCY)

    # --------------------------------------------------------------- rates
    def get_rates(self, conn):
        """{currency: Decimal} where 1 currency = rate base units. Base is always 1."""
        base = self.base_currency(conn)
        rates = {r["currency"]: Decimal(r["rate"]) for r in conn.execute("SELECT currency,rate FROM rates")}
        rates[base] = Decimal(1)
        return rates

    def fx_cost(self, conn, ccy: str) -> dict:
        """1.80.8 外幣平均成本: what the foreign money still held cost on average, from the exchanges (a transfer between a base-currency
        account and an account in `ccy`): buying adds to the cost, selling takes out its share at the average cost (moving average) and the
        difference is the realised gain; the rest is valued at today's rate."""
        base = self.base_currency(conn)
        ccy = money.normalize_currency(ccy) if ccy else ""
        out = {"currency": ccy, "base": base, "held": 0.0, "avg": None, "rate": None, "unrealized": None, "realized": 0.0, "buys": 0, "sells": 0}
        if not ccy or ccy == base:
            return out
        rows = conn.execute("""SELECT t.amount_minor am, t.to_amount_minor tm, a.currency fc, b.currency tc FROM transactions t
                               JOIN accounts a ON a.id=t.account_id JOIN accounts b ON b.id=t.to_account_id
                               WHERE t.type='transfer' AND t.to_amount_minor IS NOT NULL ORDER BY t.time, t.id""").fetchall()
        qty = cost = realized = Decimal(0)
        for r in rows:
            if r["fc"] == base and r["tc"] == ccy:
                q, paid = money.to_major(r["tm"], ccy), money.to_major(r["am"], base)
                if q > 0:
                    qty += q; cost += paid; out["buys"] += 1
            elif r["fc"] == ccy and r["tc"] == base:
                q, got = money.to_major(r["am"], ccy), money.to_major(r["tm"], base)
                if q > 0:
                    out["sells"] += 1
                    if qty > 0:
                        avg = cost / qty
                        sold = min(q, qty)
                        realized += (got / q - avg) * sold
                        cost -= avg * sold; qty -= sold
        out["realized"] = float(round(realized, 2))
        if qty > 0:
            avg = cost / qty
            out["held"], out["avg"] = float(qty), float(round(avg, 6))
            rate = self.get_rates(conn).get(ccy)
            if rate:
                out["rate"] = float(rate)
                out["unrealized"] = float(round((rate - avg) * qty, 2))
        return out

    def rates_info(self, conn):
        base = self.base_currency(conn)
        stored = {r["currency"]: (r["rate"], r["updated_at"]) for r in conn.execute("SELECT * FROM rates")}
        used = sorted({r["currency"] for r in conn.execute("SELECT DISTINCT currency FROM accounts")} | set(stored))
        out = []
        for ccy in used:
            if ccy == base:
                continue
            rate, upd = stored.get(ccy, (None, None))
            out.append({"currency": ccy, "rate": float(rate) if rate else None, "updated_at": upd})
        return {"base": base, "rates": out}

    def set_rates(self, mapping):
        with self.session(notify=True) as c:
            base = self.base_currency(c)
            for ccy, val in mapping.items():
                ccy = money.normalize_currency(ccy)
                if ccy == base:
                    continue
                try:
                    d = Decimal(str(val).replace(",", "").strip())
                except Exception:
                    raise BookError(f"{ccy} 的匯率格式不正確") from None
                if not d.is_finite() or d <= 0:
                    raise BookError(f"{ccy} 的匯率必須大於 0")
                self._store_rate(c, ccy, d)

    @staticmethod
    def _store_rate(c, ccy, d: Decimal):
        d = d.quantize(Decimal("0.0000000001"), rounding=ROUND_HALF_UP)
        c.execute("INSERT INTO rates(currency,rate,updated_at) VALUES(?,?,?) "
                  "ON CONFLICT(currency) DO UPDATE SET rate=excluded.rate, updated_at=excluded.updated_at",
                  (ccy, format(d, "f"), now_iso()))

    def refresh_rates(self, fetcher=None):
        """Pull live rates. `fetcher(base) -> {code: units of code per 1 base}`."""
        from .fx import fetch_rates
        fetcher = fetcher or fetch_rates
        with self.session(notify=True) as c:
            base = self.base_currency(c)
            wanted = ({r["currency"] for r in c.execute("SELECT DISTINCT currency FROM accounts")}
                      | {r["currency"] for r in c.execute("SELECT currency FROM rates")}) - {base}
            if not wanted:
                return {"updated": [], "missing": []}
            table = fetcher(base)
            updated, missing = [], []
            for ccy in sorted(wanted):
                x = table.get(ccy)
                if not x or Decimal(str(x)) <= 0:
                    missing.append(ccy)
                    continue
                self._store_rate(c, ccy, Decimal(1) / Decimal(str(x)))
                updated.append(ccy)
            return {"updated": updated, "missing": missing}

    def set_base_currency(self, new_base):
        new_base = money.normalize_currency(new_base)
        with self.session(notify=True) as c:
            old = self.base_currency(c)
            if new_base == old:
                return
            rates = self.get_rates(c)
            if new_base not in rates:
                if len(rates) > 1:                 # stored rates are all "per old base": they cannot be re-expressed without this one
                    raise BookError(f"請先在匯率表設定 1 {new_base} 等於多少 {old}，再切換主要幣別")
                # no rates entered yet (a brand-new book): there is nothing to convert, just switch
                self.set_setting(c, "base_currency", new_base)
                return
            k = rates[new_base]
            for ccy, r in list(rates.items()):
                if ccy == new_base:
                    continue
                self._store_rate(c, ccy, r / k)
            c.execute("DELETE FROM rates WHERE currency=?", (new_base,))
            self.set_setting(c, "base_currency", new_base)

    # ------------------------------------------------------------- ledger
    def ledger(self, conn, snapshots=False, shared=False):
        """Replay all transactions in time order.
        Returns (rows, final_balances{id:minor}, accounts{id:Row}).
        While nothing has been written to the book (`_stamp`) and nothing through this connection (`total_changes`), the replay of the
        last read is handed out again instead of replaying thousands of rows once more: pages that are only read (reports, the list,
        the state call) share one replay. A writer, or a book that changed in between, replays afresh.
        Every caller gets its own copy of the rows, so one caller's extra keys never reach the next; a caller that only reads can pass
        `shared=True` and get the kept rows themselves (it must not change them: tests/test_perf_161.py checks that nobody does).
        Inside a session that has already written (the undo of a deletion, a recurring entry), the older per-connection memo below is used."""
        if not snapshots and not conn.total_changes:
            memo = self._ledger_cache
            if memo is None or memo[0] != self._stamp:
                rows, bal, accts = self._ledger_replay(conn)
                memo = self._ledger_cache = (self._stamp, rows, bal, accts)
            _, rows, bal, accts = memo
            if shared:
                return rows, bal, accts
            return [dict(r) for r in rows], dict(bal), dict(accts)
        if not getattr(conn, "share_ledger", False):               # most pages replay once: no memo, no copies
            return self._ledger_replay(conn, snapshots)
        memo = conn.ledger_memo
        stamp = (conn.total_changes, bool(snapshots))
        if memo is not None and memo[0] == stamp:
            _, rows, bal, accts = memo
            return [dict(r) for r in rows], dict(bal), dict(accts)
        rows, bal, accts = self._ledger_replay(conn, snapshots)
        conn.ledger_memo = (stamp, [dict(r) for r in rows], dict(bal), dict(accts))
        return rows, bal, accts

    def kept(self, conn, name, make, daily=True):
        """A read of the whole book that changes only when the book changes (or the day does, unless `daily=False`): made once, handed out
        again until the next write. Not used inside a session that has already written, and the value is shared, so callers must only read it."""
        if conn.total_changes:
            return make()
        key = (self._stamp, datetime.now().date().isoformat() if daily else None)
        hit = self._kept.get(name)
        if hit is not None and hit[0] == key:
            return hit[1]
        value = make()
        self._kept[name] = (key, value)
        return value

    @staticmethod
    def share_ledger(conn):
        """Keep the replayed ledger on this connection for the rest of the session."""
        if hasattr(conn, "ledger_memo"):
            conn.share_ledger = True
        return conn

    def _ledger_replay(self, conn, snapshots=False):
        accts = {r["id"]: r for r in conn.execute("SELECT * FROM accounts")}
        bal = {i: a["opening_minor"] for i, a in accts.items()}
        rows = []
        cur = conn.cursor()
        cur.row_factory = None                                   # plain tuples + one zip are about a quarter cheaper than dict(Row) over thousands of rows
        cur.execute("SELECT * FROM transactions ORDER BY time, id")
        cols = [d[0] for d in cur.description]
        for tup in cur:
            r = dict(zip(cols, tup))
            t = r
            a, amt = t["account_id"], t["amount_minor"]
            r["prev_minor"] = bal[a]
            if t["type"] == "transfer":
                bal[a] -= amt
                to = t["to_account_id"]
                r["to_prev_minor"] = bal[to]
                bal[to] += t["to_amount_minor"]
                r["to_new_minor"] = bal[to]
            elif t["type"] == "expense":
                bal[a] -= amt
            else:  # income, adjust (signed)
                bal[a] += amt
            r["new_minor"] = bal[a]
            if snapshots:
                r["snap"] = dict(bal)
            rows.append(r)
        return rows, bal, accts

    @staticmethod
    def repaid_map(rows):
        """{advance id: minor already paid back}, from the ledger rows."""
        out = {}
        for r in rows:
            if r.get("settle_of"):
                out[r["settle_of"]] = out.get(r["settle_of"], 0) + r["amount_minor"]
        return out

    @staticmethod
    def origin_map(rows, accts):
        """For every repayment: the name of the account the advance was paid from (shown as "paid-from → received-in")."""
        by = {r["id"]: r for r in rows}
        return {r["id"]: accts[by[r["settle_of"]]["account_id"]]["name"] for r in rows if r.get("settle_of") in by}

    def format_tx(self, r, accts, tags=None, receipts=None, repaid=None, origin=None):
        a = accts[r["account_id"]]
        ccy = a["currency"]
        out = {
            "id": r["id"], "time": r["time"], "type": r["type"], "category": r["category"],
            "note": r["note"], "account_id": r["account_id"], "account": a["name"],
            "currency": ccy, "amount": money.from_minor(r["amount_minor"], ccy),
            "to_account_id": None, "to_account": None, "to_currency": None, "to_amount": None,
            "prev_balance": None, "new_balance": None, "to_prev_balance": None, "to_new_balance": None,
            "tags": (tags or {}).get(r["id"], []), "receipts": (receipts or {}).get(r["id"], []),
            "advance": r.get("advance") or "", "counterparty": r.get("counterparty") or "", "no_budget": bool(r.get("no_budget")),
            "no_stats": bool(r.get("no_stats")), "settle_of": r.get("settle_of"), "written_off": bool(r.get("written_off")),
        }
        if r.get("advance"):
            got = (repaid or {}).get(r["id"], 0)
            out.update(repaid=money.from_minor(got, ccy), remaining=money.from_minor(max(r["amount_minor"] - got, 0), ccy),
                       state="off" if r.get("written_off") else "done" if got >= r["amount_minor"] else "partial" if got else "open")
        out["bill_id"] = r.get("bill_id")
        # where the advanced money first left from — shown as "from → to" on a repayment, but only when the two differ ("Cash → Cash" reads like a mistake)
        out["settle_from"] = (origin or {}).get(r["id"], "") if r.get("settle_of") else ""
        if out["settle_from"] == out["account"]: out["settle_from"] = ""
        auto = r.get("auto_account_id") if r.get("advance") and not r.get("settle_of") else None
        out["auto_account_id"] = auto
        out["auto_account"] = accts[auto]["name"] if auto in accts else ""
        due = r.get("due_date") or ""
        out["due"] = due if r.get("advance") else ""
        if out["due"] and out.get("state") in ("open", "partial"):
            out["due_in"] = (datetime.strptime(due, "%Y-%m-%d").date() - datetime.now().date()).days      # negative = days overdue
        if r["type"] == "transfer":
            ta = accts[r["to_account_id"]]
            out.update(to_account_id=ta["id"], to_account=ta["name"], to_currency=ta["currency"],
                       to_amount=money.from_minor(r["to_amount_minor"], ta["currency"]),
                       prev_balance=money.from_minor(r["prev_minor"], ccy),
                       new_balance=money.from_minor(r["new_minor"], ccy),
                       to_prev_balance=money.from_minor(r["to_prev_minor"], ta["currency"]),
                       to_new_balance=money.from_minor(r["to_new_minor"], ta["currency"]))
        else:
            out.update(prev_balance=money.from_minor(r["prev_minor"], ccy),
                       new_balance=money.from_minor(r["new_minor"], ccy))
        return out

    # ------------------------------------------------------------ accounts
    def list_accounts(self, conn, include_archived=True):
        rows, bal, accts = self.ledger(conn, shared=True)

        def count():
            n = {i: 0 for i in accts}
            for r in rows:
                n[r["account_id"]] += 1
                if r["to_account_id"]:
                    n[r["to_account_id"]] += 1
            return n
        counts = self.kept(conn, "acct_counts", count, daily=False)
        rates = self.get_rates(conn)
        stock = {r[0] for r in conn.execute("SELECT account_id FROM securities")}
        out = []
        for a in sorted(accts.values(), key=lambda a: (a["sort_order"], a["id"])):
            if a["archived"] and not include_archived:
                continue
            ccy = a["currency"]
            rate = rates.get(ccy)
            base_val = None
            if rate is not None:
                base = self.base_currency(conn)
                base_val = float((money.to_major(bal[a["id"]], ccy) * rate)
                                 .quantize(Decimal(1).scaleb(-money.exponent(base)), rounding=ROUND_HALF_UP))
            out.append({
                "id": a["id"], "name": a["name"], "currency": ccy,
                "opening": money.from_minor(a["opening_minor"], ccy),
                "balance": money.from_minor(bal[a["id"]], ccy),
                "base_value": base_val, "archived": bool(a["archived"]), "stock": a["id"] in stock,
                "icon": a["icon"], "color": a["color"],
                "tx_count": counts[a["id"]],
            })
        return out

    def _get_account(self, conn, account_id):
        a = conn.execute("SELECT * FROM accounts WHERE id=?", (account_id,)).fetchone()
        if not a:
            raise BookError("找不到這個帳戶", 404)
        return a

    @staticmethod
    def _clean_name(name):
        name = str(name or "").strip()
        if not name:
            raise BookError("請輸入帳戶名稱")
        if len(name) > 40:
            raise BookError("帳戶名稱最多 40 個字")
        if "->" in name:
            raise BookError("帳戶名稱不能包含「->」")
        return name

    @staticmethod
    def _clean_icon(icon, color):
        """Emoji (any short text the user typed or pasted) and '#RRGGBB'; empty means "choose for me"."""
        icon = str(icon or "").strip()
        color = str(color or "").strip()
        if icon.startswith("data:image/"):        # a picture the user uploaded (shrunk to a small PNG by the screen)
            if len(icon) > MAX_PICTURE_ICON or not re.fullmatch(r"data:image/png;base64,[A-Za-z0-9+/]+={0,2}", icon):
                raise BookError("圖片太大或格式不支援，請換一張圖片")
        elif len(icon) > 16 or any(ch.isspace() for ch in icon):
            raise BookError("圖示請選一個表情符號")
        if color and not re.fullmatch(r"#[0-9A-Fa-f]{6}", color):
            raise BookError("顏色格式不正確")
        return icon, color.upper()

    def create_account(self, name, currency=DEFAULT_BASE_CURRENCY, opening=0, icon="", color=""):
        name = self._clean_name(name)
        icon, color = self._clean_icon(icon, color)
        try:
            ccy = money.normalize_currency(currency)
            opening_minor = money.to_minor(opening or 0, ccy)
        except ValueError as e:
            raise BookError(str(e)) from None
        with self.session(notify=True) as c:
            nxt = c.execute("SELECT COALESCE(MAX(sort_order),-1)+1 FROM accounts").fetchone()[0]
            try:
                cur = c.execute(
                    "INSERT INTO accounts(name,currency,opening_minor,sort_order,created_at,icon,color) VALUES(?,?,?,?,?,?,?)",
                    (name, ccy, opening_minor, nxt, now_iso(), icon, color))
            except Exception as e:
                if "UNIQUE" in str(e):
                    raise BookError(f"已經有名為「{name}」的帳戶") from None
                raise
            self._remember_picture(c, icon)
            return cur.lastrowid

    def update_account(self, account_id, data):
        with self.session(notify=True) as c:
            a = self._get_account(c, account_id)
            name, ccy, opening, archived = a["name"], a["currency"], a["opening_minor"], a["archived"]
            used = c.execute("SELECT COUNT(*) FROM transactions WHERE account_id=? OR to_account_id=?",
                             (account_id, account_id)).fetchone()[0]
            if "currency" in data:
                try:
                    new_ccy = money.normalize_currency(data["currency"])
                except ValueError as e:
                    raise BookError(str(e)) from None
                if new_ccy != ccy:
                    if used:
                        raise BookError("這個帳戶已有交易，不能更改幣別。請先清除紀錄，或另建新帳戶。")
                    # re-express the opening balance in the new currency's minor unit
                    opening = money.to_minor(money.to_major(opening, ccy), new_ccy)
                    ccy = new_ccy
            if "name" in data:
                name = self._clean_name(data["name"])
            if "opening" in data:
                try:
                    opening = money.to_minor(data["opening"] or 0, ccy)
                except ValueError as e:
                    raise BookError(str(e)) from None
            if "archived" in data:
                archived = 1 if data["archived"] else 0
            icon, color = self._clean_icon(data.get("icon", a["icon"]), data.get("color", a["color"]))
            try:
                c.execute("UPDATE accounts SET name=?, currency=?, opening_minor=?, archived=?, icon=?, color=? WHERE id=?",
                          (name, ccy, opening, archived, icon, color, account_id))
            except Exception as e:
                if "UNIQUE" in str(e):
                    raise BookError(f"已經有名為「{name}」的帳戶") from None
                raise
            self._remember_picture(c, icon)

    def delete_account(self, account_id):
        with self.session(notify=True) as c:
            a = self._get_account(c, account_id)
            n = c.execute("SELECT COUNT(*) FROM transactions WHERE account_id=? OR to_account_id=?",
                          (account_id, account_id)).fetchone()[0]
            if n:
                raise BookError(f"「{a['name']}」已有 {n} 筆交易，無法刪除。"
                                "可以先「清除紀錄並歸零」再刪除，或改用「封存」把它從清單隱藏。")
            c.execute("DELETE FROM accounts WHERE id=?", (account_id,))

    def calibrate_account(self, account_id, actual, expected_current=None):
        """Bring an account's balance to what the bank really says (a forgotten entry somewhere).
        The gap is recorded as an ordinary income (balance was too low) or expense (too high) with the
        category "difference" and the note "誤差", so it shows up in totals and reports like any other entry."""
        with self.session(notify=True) as c:
            a = self._get_account(c, account_id)
            ccy = a["currency"]
            if a["archived"]:
                raise BookError(f"「{a['name']}」已封存，請先取消封存")
            if c.execute("SELECT 1 FROM securities WHERE account_id=?", (account_id,)).fetchone():
                raise BookError("股票帳戶的餘額由「投資」頁的買賣紀錄算出，不能用校正餘額。請到「投資」頁修改紀錄。")
            try:
                want = money.to_minor(actual, ccy)
                seen = None if expected_current in (None, "") else money.to_minor(expected_current, ccy)
            except ValueError as e:
                raise BookError(str(e)) from None
            _, bal, _ = self.ledger(c)
            cur = bal[account_id]
            if seen is not None and seen != cur:
                raise BookError(f"「{a['name']}」的餘額剛剛有變動（現在是 {money.to_major(cur, ccy)} {ccy}），請關掉這個視窗再重新開啟校正。", 409)
            diff = want - cur
            before = money.from_minor(cur, ccy)
            if diff == 0:
                return {"changed": False, "balance": before, "currency": ccy}
            now = now_iso()
            typ = "income" if diff > 0 else "expense"
            c.execute(
                "INSERT INTO transactions(time,type,category,note,amount_minor,account_id,created_at,updated_at)"
                " VALUES(?,?,?,?,?,?,?,?)",
                (now, typ, CALIBRATE_CATEGORY, CALIBRATE_NOTE, abs(diff), account_id, now, now))
            return {"changed": True, "type": typ, "amount": money.from_minor(abs(diff), ccy), "before": before,
                    "balance": money.from_minor(want, ccy), "currency": ccy}

    def reset_account(self, account_id, mode="adjust"):
        """Zero an account.
        adjust: keep history, add one adjustment so the balance becomes 0.
        wipe:   (after an automatic backup) delete every transaction touching the
                account and set its opening balance to 0."""
        if mode not in ("adjust", "wipe"):
            raise BookError("不支援的歸零方式")
        with self._lock:
            with self.session() as c:
                a = self._get_account(c, account_id)
            if mode == "wipe":
                self.make_backup_file("wipe")
            with self.session(notify=True) as c:
                a = self._get_account(c, account_id)
                ccy = a["currency"]
                _, bal, accts = self.ledger(c)
                if mode == "adjust":
                    cur = bal[account_id]
                    if cur == 0:
                        return {"mode": mode, "changed": False}
                    now = now_iso()
                    note = f"歸零前餘額 {money.to_major(cur, ccy)} {ccy}"
                    c.execute(
                        "INSERT INTO transactions(time,type,category,note,amount_minor,account_id,created_at,updated_at)"
                        " VALUES(?,?,?,?,?,?,?,?)",
                        (now, "adjust", ADJUST_CATEGORY, note, -cur, account_id, now, now))
                    return {"mode": mode, "changed": True, "removed_balance": money.from_minor(cur, ccy)}
                rows = c.execute(
                    "SELECT id,type,account_id,to_account_id FROM transactions WHERE account_id=? OR to_account_id=?",
                    (account_id, account_id)).fetchall()
                others = set()
                transfers = 0
                for r in rows:
                    if r["type"] == "transfer":
                        transfers += 1
                        others.add(r["to_account_id"] if r["account_id"] == account_id else r["account_id"])
                c.execute("DELETE FROM transactions WHERE account_id=? OR to_account_id=?", (account_id, account_id))
                c.execute("DELETE FROM stock_trades WHERE account_id=? OR pay_account_id=?", (account_id, account_id))
                c.execute("UPDATE accounts SET opening_minor=0 WHERE id=?", (account_id,))
                return {"mode": mode, "changed": True, "deleted": len(rows), "transfers": transfers,
                        "affected_accounts": sorted(accts[i]["name"] for i in others if i)}

    def wipe_preview(self, account_id):
        with self.session() as c:
            a = self._get_account(c, account_id)
            rows = c.execute("SELECT type,account_id,to_account_id FROM transactions "
                             "WHERE account_id=? OR to_account_id=?", (account_id, account_id)).fetchall()
            names = {r["id"]: r["name"] for r in c.execute("SELECT id,name FROM accounts")}
            others = {r["to_account_id"] if r["account_id"] == account_id else r["account_id"]
                      for r in rows if r["type"] == "transfer"}
            return {"name": a["name"], "count": len(rows),
                    "transfers": sum(1 for r in rows if r["type"] == "transfer"),
                    "affected_accounts": sorted(names[i] for i in others)}

    def clear_everything(self):
        """Port of the notebook's "clear all and reset" cell: no transactions, accounts back to their initial amounts."""
        with self._lock:
            self.make_backup_file("clearall")
            with self.session(notify=True) as c:
                n = c.execute("SELECT COUNT(*) FROM transactions").fetchone()[0]
                c.execute("DELETE FROM transactions")
                c.execute("DELETE FROM stock_trades")
                for a in c.execute("SELECT id,name,currency FROM accounts").fetchall():
                    c.execute("UPDATE accounts SET opening_minor=? WHERE id=?",
                              (initial_amount(a["name"], a["currency"]), a["id"]))
                return {"deleted": n}

    # -------------------------------------------------------- transactions
    def _normalize_tx(self, c, p, existing=None):
        typ = p.get("type") or (existing["type"] if existing else None)
        if existing and existing["type"] == "adjust":
            typ = "adjust"
        if typ == "adjust" and not existing:
            raise BookError("調整交易只能由「歸零」功能建立")
        if typ not in TX_TYPES + ("adjust",):
            raise BookError("交易類型必須是 收入、支出 或 轉帳")
        try:
            when = normalize_time(p.get("time") or now_iso())
        except ValueError as e:
            raise BookError(str(e)) from None

        def acct(key):
            try:
                aid = int(p.get(key))
            except (TypeError, ValueError):
                return None
            return c.execute("SELECT * FROM accounts WHERE id=?", (aid,)).fetchone()

        a = acct("account_id")
        if not a:
            raise BookError("請選擇帳戶" if typ != "transfer" else "請選擇轉出帳戶")
        if a["archived"] and not (existing and existing["account_id"] == a["id"]):
            raise BookError(f"「{a['name']}」已封存，請先取消封存")
        try:
            amount = money.parse_amount(p.get("amount"))
        except ValueError as e:
            raise BookError(str(e)) from None
        if typ == "adjust":
            if amount == 0:
                raise BookError("金額不可為 0")
        elif amount <= 0:
            raise BookError("金額必須大於 0")
        amount_minor = money.to_minor(amount, a["currency"])
        if amount_minor == 0:
            raise BookError("金額太小，四捨五入後為 0")

        category = str(p.get("category") or "").strip()[:60]
        note = str(p.get("note") or "").strip()[:500]
        out = dict(time=when, type=typ, category=category, note=note, amount_minor=amount_minor,
                   account_id=a["id"], to_account_id=None, to_amount_minor=None)
        if typ == "transfer":
            t = acct("to_account_id")
            if not t:
                raise BookError("請選擇轉入帳戶")
            if t["id"] == a["id"]:
                raise BookError("轉出與轉入不能是同一個帳戶")
            if t["archived"] and not (existing and existing["to_account_id"] == t["id"]):
                raise BookError(f"「{t['name']}」已封存，請先取消封存")
            raw = p.get("to_amount")
            if raw is None or str(raw).strip() == "":
                if t["currency"] == a["currency"]:
                    to_minor = amount_minor
                else:
                    rates = self.get_rates(c)
                    if a["currency"] not in rates or t["currency"] not in rates:
                        raise BookError(f"{a['currency']} → {t['currency']} 需要匯率：請輸入轉入金額，或先到設定頁填匯率")
                    to_minor = money.convert_minor(amount_minor, a["currency"], t["currency"],
                                                   rates[a["currency"]], rates[t["currency"]])
            else:
                try:
                    to_minor = money.to_minor(raw, t["currency"])
                except ValueError as e:
                    raise BookError(str(e)) from None
            if to_minor <= 0:
                raise BookError("轉入金額必須大於 0")
            out.update(to_account_id=t["id"], to_amount_minor=to_minor)
        elif not category:
            out["category"] = ADJUST_CATEGORY if typ == "adjust" else "未分類"
        out.update(self._advance_fields(p, existing, typ))
        return out

    @staticmethod
    def _advance_fields(p, existing, typ):
        """Advance / budget / statistics flags of an entry. A repayment (settle_of) keeps what it was made with."""
        keep = lambda k, d: (existing[k] if existing is not None else d)
        if existing is not None and existing["settle_of"]:
            return {k: existing[k] for k in ("advance", "counterparty", "no_budget", "no_stats", "settle_of", "written_off", "due_date")}
        if typ not in ("income", "expense"):
            return {"advance": "", "counterparty": "", "no_budget": 0, "no_stats": 0, "settle_of": None, "written_off": 0, "due_date": ""}
        adv = str(p["advance"] if "advance" in p else keep("advance", "") or "").strip()
        if adv not in ("", "friend", "claim"):
            raise BookError("代墊類型只能是 幫朋友付 或 先付待報帳")
        if typ != "expense":
            adv = ""
        who = " ".join(str(p["counterparty"] if "counterparty" in p else keep("counterparty", "") or "").split())[:40]
        if adv and not who:
            raise BookError("請填對象：幫誰付的，或要向誰報帳")
        flag = lambda k: 1 if (bool(p[k]) if k in p else bool(keep(k, 0))) else 0
        due = str(p["due"] if "due" in p else keep("due_date", "") or "").strip()
        if due:
            try:
                due = datetime.strptime(due[:10], "%Y-%m-%d").strftime("%Y-%m-%d")
            except ValueError:
                raise BookError("到期日的格式不對，請選一個日期") from None
        return {"advance": adv, "counterparty": who if adv else "", "no_budget": flag("no_budget"), "no_stats": flag("no_stats"),
                "settle_of": None, "written_off": keep("written_off", 0) if adv else 0, "due_date": due if adv else ""}

    # ----------------------------------------------------- tags, receipts
    MAX_TAGS = 10
    MAX_RECEIPTS = 4
    MAX_RECEIPT_BYTES = 400_000

    @staticmethod
    def clean_tags(raw):
        """'日本旅行, #出差  日本旅行' / ['a', 'b'] -> ['日本旅行', '出差'] (no #, no duplicates ignoring case, 30 characters each)."""
        if raw is None:
            return []
        parts = re.split(r"[,，、;；\s]+", raw) if isinstance(raw, str) else [str(x) for x in raw]
        out, seen = [], set()
        for t in parts:
            t = " ".join(t.replace("#", " ").split())[:30]
            if t and t.casefold() not in seen:
                seen.add(t.casefold())
                out.append(t)
        if len(out) > Book.MAX_TAGS:
            raise BookError(f"一筆交易最多 {Book.MAX_TAGS} 個標籤")
        return out

    def tags_map(self, conn):
        """{tx id: [tags]} — kept until the next write, shared: read it, never change it."""
        def make():
            res = {}
            for r in conn.execute("SELECT tx_id, tag FROM tx_tags ORDER BY tag COLLATE NOCASE"):
                res.setdefault(r["tx_id"], []).append(r["tag"])
            return res
        return self.kept(conn, "tags_map", make, daily=False)

    # 1.80.9 標籤預算: a budget for a whole tag (a trip, a renovation): how much it may cost in all, not per month
    def tag_budgets(self, conn):
        try:
            v = json.loads(self.get_setting(conn, "tag_budgets", "{}") or "{}")
        except ValueError:
            return {}
        return {str(k): float(a) for k, a in v.items() if isinstance(k, str) and isinstance(a, (int, float, str)) and self._num_ok(a)} if isinstance(v, dict) else {}

    @staticmethod
    def _num_ok(a):
        try:
            return float(a) > 0
        except (TypeError, ValueError):
            return False

    def set_tag_budget(self, tag, amount):
        tag = " ".join(str(tag or "").split()).lstrip("#")
        if not tag or len(tag) > 60:
            raise BookError("請指定標籤")
        raw = self.shorthand_amount(amount)
        try:
            value = Decimal(raw) if raw else Decimal(0)
        except InvalidOperation:
            raise BookError("預算請輸入數字，例如 30000、3萬 或 30k")
        if value < 0 or value > Decimal("1000000000"):
            raise BookError("預算要介於 0 到 10 億之間")
        with self.session(notify=True) as c:
            cur = self.tag_budgets(c)
            cur = {k: v for k, v in cur.items() if k.casefold() != tag.casefold()}
            if value > 0:
                if len(cur) >= 200:
                    raise BookError("標籤預算太多了")
                cur[tag] = float(value.quantize(Decimal("0.01")))
            self.set_setting(c, "tag_budgets", json.dumps(cur, ensure_ascii=False))
            return cur

    def tag_list(self, conn):
        return [{"tag": r["tag"], "count": r["n"]} for r in conn.execute(
            "SELECT tag, COUNT(*) n FROM tx_tags GROUP BY tag COLLATE NOCASE ORDER BY n DESC, tag COLLATE NOCASE")]

    @staticmethod
    def _set_tags(c, tx_id, tags):
        c.execute("DELETE FROM tx_tags WHERE tx_id=?", (tx_id,))
        c.executemany("INSERT INTO tx_tags(tx_id,tag) VALUES(?,?)", [(tx_id, t) for t in tags])

    def receipts_map(self, conn):
        """{tx id: [receipt ids]} — kept until the next write, shared: read it, never change it."""
        def make():
            res = {}
            for r in conn.execute("SELECT id, tx_id FROM receipts ORDER BY id"):
                res.setdefault(r["tx_id"], []).append(r["id"])
            return res
        return self.kept(conn, "receipts_map", make, daily=False)

    @staticmethod
    def _image_kind(data):
        if data[:3] == b"\xff\xd8\xff":
            return "image/jpeg"
        if data[:8] == b"\x89PNG\r\n\x1a\n":
            return "image/png"
        if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            return "image/webp"
        return None

    def add_receipt(self, tx_id, data):
        if not data:
            raise BookError("沒有收到圖片")
        if len(data) > self.MAX_RECEIPT_BYTES:
            raise BookError(f"圖片太大（上限 {self.MAX_RECEIPT_BYTES // 1000} KB）；畫面會先自動縮小，請重新選擇")
        mime = self._image_kind(data)
        if not mime:
            raise BookError("只能附 JPEG、PNG 或 WebP 圖片")
        with self.session(notify=True) as c:
            if not c.execute("SELECT 1 FROM transactions WHERE id=?", (tx_id,)).fetchone():
                raise BookError("找不到這筆交易", 404)
            if c.execute("SELECT COUNT(*) FROM receipts WHERE tx_id=?", (tx_id,)).fetchone()[0] >= self.MAX_RECEIPTS:
                raise BookError(f"一筆交易最多附 {self.MAX_RECEIPTS} 張照片")
            rid = c.execute("INSERT INTO receipts(tx_id,mime,data,created_at) VALUES(?,?,?,?)",
                            (tx_id, mime, data, now_iso())).lastrowid
        self._undo_note_photo(tx_id, {"rcpt_drop": rid})
        return rid

    def get_receipt(self, rid):
        with self.session() as c:
            r = c.execute("SELECT mime, data FROM receipts WHERE id=?", (rid,)).fetchone()
        if not r:
            raise BookError("找不到這張照片", 404)
        return r["mime"], bytes(r["data"])

    def delete_receipt(self, rid):
        with self.session(notify=True) as c:
            old = c.execute("SELECT tx_id, mime, data, created_at FROM receipts WHERE id=?", (rid,)).fetchone()
            if not c.execute("DELETE FROM receipts WHERE id=?", (rid,)).rowcount:
                raise BookError("找不到這張照片", 404)
        if old:
            self._undo_note_photo(old["tx_id"], {"rcpt_back": (old["tx_id"], old["mime"], bytes(old["data"]), old["created_at"])})

    def receipt_stats(self, conn):
        r = conn.execute("SELECT COUNT(*) n, COALESCE(SUM(LENGTH(data)),0) b FROM receipts").fetchone()
        return {"count": r["n"], "bytes": r["b"]}

    # ----------------------------------------------------- undo of deletes
    UNDO_SECONDS = 60
    _TX_COLS = ("id", "time", "type", "category", "note", "amount_minor", "account_id", "to_account_id",
                "to_amount_minor", "created_at", "updated_at", "advance", "counterparty", "no_budget", "no_stats",
                "settle_of", "written_off", "due_date", "bill_id", "auto_account_id")

    def _snapshot(self, c, tx_id):
        row = c.execute("SELECT * FROM transactions WHERE id=?", (tx_id,)).fetchone()
        return {"tx": {k: row[k] for k in self._TX_COLS},
                "tags": [r["tag"] for r in c.execute("SELECT tag FROM tx_tags WHERE tx_id=?", (tx_id,))],
                "receipts": [(r["mime"], bytes(r["data"]), r["created_at"]) for r in
                             c.execute("SELECT mime,data,created_at FROM receipts WHERE tx_id=? ORDER BY id", (tx_id,))]}

    @staticmethod
    def _edit_snap(c, row):
        return {"edit": {"id": row["id"], "category": row["category"], "updated_at": row["updated_at"],
                         "tags": [r["tag"] for r in c.execute("SELECT tag FROM tx_tags WHERE tx_id=?", (row["id"],))]}}

    def _edit_all_snap(self, c, tx_id):
        """1.81.5 編輯後可以復原: the entry as it was (every column and its tags) and the repayments that point at it, which an edit can change."""
        row = c.execute("SELECT * FROM transactions WHERE id=?", (tx_id,)).fetchone()
        return {"restore": {"tx": {k: row[k] for k in self._TX_COLS},
                            "tags": [r["tag"] for r in c.execute("SELECT tag FROM tx_tags WHERE tx_id=?", (tx_id,))],
                            "kids": [(r["id"], r["no_stats"], r["no_budget"]) for r in
                                     c.execute("SELECT id, no_stats, no_budget FROM transactions WHERE settle_of=?", (tx_id,))]}}

    def _remember_undo(self, snaps):
        import secrets
        import time as _t
        with self._lock:
            now = _t.time()
            store = self.__dict__.setdefault("_undo", {})
            for k in [k for k, (exp, _) in store.items() if exp < now]:
                del store[k]
            while len(store) >= 20:
                del store[next(iter(store))]
            token = secrets.token_hex(8)
            store[token] = (now + self.UNDO_SECONDS, snaps)
            return token

    EDIT_PHOTO_SECONDS = 15

    def _edit_undo_token(self, tx_id, token=None):
        """1.81.7: the 「復原」 of an edit also takes back the photo changes the same dialog makes right after saving (they are separate requests):
        the token of the entry's last edit stays open for photos for a few seconds."""
        import time as _t
        with self._lock:
            tokens = self.__dict__.setdefault("_edit_tokens", {})
            if token is not None:
                tokens[tx_id] = (_t.time() + self.EDIT_PHOTO_SECONDS, token)
                return token
            hit = tokens.get(tx_id)
            return hit[1] if hit and hit[0] >= _t.time() else None

    def _undo_note_photo(self, tx_id, snap):
        import time as _t
        token = self._edit_undo_token(tx_id)
        if not token:
            return
        with self._lock:
            hit = self.__dict__.setdefault("_undo", {}).get(token)
            if hit and hit[0] >= _t.time():
                hit[1].append(snap)

    def undo(self, token):
        """Put back what a delete (single or bulk) removed in the last minute - same ids, tags and photos - or undo a bulk category / tag change."""
        import time as _t
        with self._lock:
            store = self.__dict__.setdefault("_undo", {})
            hit = store.pop(str(token or ""), None)
        if not hit or hit[0] < _t.time():
            raise BookError("已經超過復原時間（刪除後 1 分鐘內才能復原）", 410)
        snaps = hit[1]
        try:
            with self.session(notify=True) as c:
                trade_accounts = set()
                for s in snaps:
                    if "trade" in s:                     # a deleted buy / sell: its transfer first, then the trade that points at it
                        if "txsnap" in s:
                            t = s["txsnap"]["tx"]
                            c.execute(f"INSERT INTO transactions({','.join(self._TX_COLS)}) VALUES({','.join('?' * len(self._TX_COLS))})",
                                      tuple(t[k] for k in self._TX_COLS))
                            self._set_tags(c, t["id"], s["txsnap"]["tags"])
                            for mime, data, created in s["txsnap"]["receipts"]:
                                c.execute("INSERT INTO receipts(tx_id,mime,data,created_at) VALUES(?,?,?,?)", (t["id"], mime, data, created))
                        tr = s["trade"]
                        c.execute(f"INSERT INTO stock_trades({','.join(self._TRADE_COLS)}) VALUES({','.join('?' * len(self._TRADE_COLS))})",
                                  tuple(tr[k] for k in self._TRADE_COLS))
                        trade_accounts.add(tr["account_id"])
                        continue
                    if "rcpt_drop" in s:                 # 1.81.7: a photo added while editing
                        c.execute("DELETE FROM receipts WHERE id=?", (s["rcpt_drop"],))
                        continue
                    if "rcpt_back" in s:                 # 1.81.7: a photo taken off while editing
                        tid, mime, data, created = s["rcpt_back"]
                        if c.execute("SELECT 1 FROM transactions WHERE id=?", (tid,)).fetchone():
                            c.execute("INSERT INTO receipts(tx_id,mime,data,created_at) VALUES(?,?,?,?)", (tid, mime, data, created))
                        continue
                    if "restore" in s:                   # 1.81.5: an edited entry: every column and its tags as they were
                        t = s["restore"]["tx"]
                        if c.execute("SELECT 1 FROM transactions WHERE id=?", (t["id"],)).fetchone():
                            cols = [k for k in self._TX_COLS if k != "id"]
                            c.execute(f"UPDATE transactions SET {','.join(k + '=?' for k in cols)} WHERE id=?", (*[t[k] for k in cols], t["id"]))
                            self._set_tags(c, t["id"], s["restore"]["tags"])
                            for kid, no_stats, no_budget in s["restore"]["kids"]:
                                c.execute("UPDATE transactions SET settle_of=?, no_stats=?, no_budget=? WHERE id=?", (t["id"], no_stats, no_budget, kid))
                        continue
                    if "edit" in s:                      # a bulk category / tag change: put the old values back
                        e = s["edit"]
                        if c.execute("SELECT 1 FROM transactions WHERE id=?", (e["id"],)).fetchone():
                            c.execute("UPDATE transactions SET category=?, updated_at=? WHERE id=?", (e["category"], e["updated_at"], e["id"]))
                            self._set_tags(c, e["id"], e["tags"])
                        continue
                    t = s["tx"]
                    c.execute(f"INSERT INTO transactions({','.join(self._TX_COLS)}) VALUES({','.join('?' * len(self._TX_COLS))})",
                              tuple(t[k] for k in self._TX_COLS))
                    self._set_tags(c, t["id"], s["tags"])
                    for mime, data, created in s["receipts"]:
                        c.execute("INSERT INTO receipts(tx_id,mime,data,created_at) VALUES(?,?,?,?)", (t["id"], mime, data, created))
                for aid in trade_accounts:
                    self._resync(c, aid)                 # the other sales get their cost basis back
        except Exception as e:
            import sqlite3
            if isinstance(e, sqlite3.IntegrityError):
                raise BookError("無法復原：相關的帳戶或交易已經改變") from None
            raise
        return len(snaps)

    # ----------------------------------------------------- bulk actions
    def bulk_transactions(self, ids, action, category=None, tag=None):
        """Change or delete many entries at once. Entries the action does not fit (a transfer cannot have a category,
        an investment trade is managed on the investment page) are skipped and counted."""
        try:
            ids = list(dict.fromkeys(int(i) for i in ids or []))
        except (TypeError, ValueError):
            raise BookError("請先勾選交易")
        if not ids or len(ids) > 1000:
            raise BookError("請先勾選交易（一次最多 1000 筆）")
        if action not in ("delete", "category", "tag_add", "tag_remove"):
            raise BookError("不明的批次動作")
        cat = str(category or "").strip()[:60]
        tags = []
        if action == "category":
            if not cat:
                raise BookError("請輸入新的類別")
            if cat in self.RESERVED_CATEGORIES:
                raise BookError(f"「{cat}」是系統保留的名稱，請換一個")
        if action in ("tag_add", "tag_remove"):
            tags = self.clean_tags(tag)
            if not tags:
                raise BookError("請輸入標籤")
        done = skipped = 0
        snaps, gone = [], set()
        with self.session(notify=True) as c:
            for tid in ids:
                row = c.execute("SELECT * FROM transactions WHERE id=?", (tid,)).fetchone()
                if not row:
                    if tid in gone and action == "delete":
                        done += 1                                          # a repayment already removed together with its advance
                    else:
                        skipped += 1
                    continue
                if action in ("delete", "category") and c.execute("SELECT 1 FROM stock_trades WHERE tx_id=?", (tid,)).fetchone():
                    skipped += 1
                    continue
                if action == "delete":
                    for pid in [r["id"] for r in c.execute("SELECT id FROM transactions WHERE settle_of=?", (tid,))]:
                        snaps.append(self._snapshot(c, pid))               # an advance takes the repayments recorded against it along
                        c.execute("DELETE FROM transactions WHERE id=?", (pid,))
                        gone.add(pid)
                    snaps.append(self._snapshot(c, tid))
                    c.execute("DELETE FROM transactions WHERE id=?", (tid,))
                    for m in self.withdraw_mates(c, row):                  # 1.81.18: a withdrawal and its fee go together
                        snaps.append(self._snapshot(c, m["id"]))
                        c.execute("DELETE FROM transactions WHERE id=?", (m["id"],))
                        gone.add(m["id"])
                elif action == "category":
                    if row["type"] not in ("income", "expense"):
                        skipped += 1
                        continue
                    snaps.append(self._edit_snap(c, row))
                    c.execute("UPDATE transactions SET category=?, updated_at=? WHERE id=?", (cat, now_iso(), tid))
                else:
                    have = [r["tag"] for r in c.execute("SELECT tag FROM tx_tags WHERE tx_id=?", (tid,))]
                    low = {t.casefold() for t in tags}
                    new = have + [t for t in tags if t.casefold() not in {h.casefold() for h in have}] if action == "tag_add" \
                        else [h for h in have if h.casefold() not in low]
                    if len(new) > self.MAX_TAGS:
                        skipped += 1
                        continue
                    snaps.append(self._edit_snap(c, row))
                    self._set_tags(c, tid, new)
                    c.execute("UPDATE transactions SET updated_at=? WHERE id=?", (now_iso(), tid))
                done += 1
        out = {"changed": done, "skipped": skipped}
        if snaps:
            out["undo"] = self._remember_undo(snaps)
        return out

    # -------------------------------------------------------- transactions
    def _insert_tx(self, c, p):
        """Validate and insert one entry inside the caller's session. -> its id."""
        p = self.fill_from_rules(c, p)                                   # 1.62.0: a category rule fills what the entry left blank
        v = self._normalize_tx(c, p)
        now = now_iso()
        cur = c.execute(
            "INSERT INTO transactions(time,type,category,note,amount_minor,account_id,to_account_id,"
            "to_amount_minor,created_at,updated_at,advance,counterparty,no_budget,no_stats,settle_of,written_off,due_date) "
            "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (v["time"], v["type"], v["category"], v["note"], v["amount_minor"], v["account_id"],
             v["to_account_id"], v["to_amount_minor"], now, now, v["advance"], v["counterparty"], v["no_budget"],
             v["no_stats"], v["settle_of"], v["written_off"], v["due_date"]))
        if "tags" in p:
            self._set_tags(c, cur.lastrowid, self.clean_tags(p["tags"]))
        if v["advance"] and not v["settle_of"]:
            self._set_auto_settle(c, cur.lastrowid, p)
        return cur.lastrowid

    def add_transaction(self, p):
        with self.session(notify=True) as c:
            return self._insert_tx(c, p)

    @staticmethod
    def _check_repayment(c, ex, v):
        """A friend's repayment may be moved to another account (1.66.0), but it stays what it is: money of the advance's currency coming back, never more than was lent."""
        adv = c.execute("SELECT * FROM transactions WHERE id=?", (ex["settle_of"],)).fetchone()
        if not adv:
            return
        if v["type"] != "income":
            raise BookError("代墊的收款只能是入帳，不能改成別的類型。")
        a = c.execute("SELECT * FROM accounts WHERE id=?", (v["account_id"],)).fetchone()
        orig = c.execute("SELECT currency FROM accounts WHERE id=?", (adv["account_id"],)).fetchone()
        if a and orig and a["currency"] != orig["currency"]:
            raise BookError(f"收款帳戶要和當初墊付的帳戶同幣別（{orig['currency']}）")
        other = c.execute("SELECT COALESCE(SUM(amount_minor),0) FROM transactions WHERE settle_of=? AND id<>?", (ex["settle_of"], ex["id"])).fetchone()[0]
        if v["amount_minor"] + other > adv["amount_minor"]:
            raise BookError("收款總額超過當初墊付的金額")

    @staticmethod
    def _guard_trade_tx(c, tx_id, what):
        if c.execute("SELECT 1 FROM stock_trades WHERE tx_id=?", (tx_id,)).fetchone():
            raise BookError(f"這筆轉帳是投資買賣產生的，不能在這裡{what}。請到「投資」頁刪除該筆買賣紀錄。")

    def update_transaction(self, tx_id, p):
        with self.session(notify=True) as c:
            self._guard_trade_tx(c, tx_id, "修改")
            ex = c.execute("SELECT * FROM transactions WHERE id=?", (tx_id,)).fetchone()
            if not ex:
                raise BookError("找不到這筆交易（可能已被刪除）", 404)
            v = self._normalize_tx(c, p, existing=ex)
            if ex["settle_of"]:
                self._check_repayment(c, ex, v)
            before = self._edit_all_snap(c, tx_id)             # 1.81.5: what it looked like, for 「復原」
            mates = self.withdraw_mates(c, ex)                  # 1.81.19: the other half of a withdrawal pair follows the day, time and card
            mate_snaps = [self._edit_all_snap(c, m["id"]) for m in mates]
            c.execute(
                "UPDATE transactions SET time=?,type=?,category=?,note=?,amount_minor=?,account_id=?,"
                "to_account_id=?,to_amount_minor=?,updated_at=?,advance=?,counterparty=?,no_budget=?,no_stats=?,written_off=?,due_date=? WHERE id=?",
                (v["time"], v["type"], v["category"], v["note"], v["amount_minor"], v["account_id"],
                 v["to_account_id"], v["to_amount_minor"], now_iso(), v["advance"], v["counterparty"], v["no_budget"],
                 v["no_stats"], v["written_off"], v["due_date"], tx_id))
            if mates and self.withdraw_still_pair(v):
                for m in mates:
                    c.execute("UPDATE transactions SET time=?, account_id=?, updated_at=? WHERE id=?", (v["time"], v["account_id"], now_iso(), m["id"]))
            self._set_auto_settle(c, tx_id, p, ex)
            if v["advance"] != (ex["advance"] or "") and not v["advance"]:      # no longer an advance: its repayments become ordinary income
                c.execute("UPDATE transactions SET settle_of=NULL, no_stats=0, no_budget=0 WHERE settle_of=?", (tx_id,))
            elif v["advance"] and not ex["settle_of"]:                           # the repayments of an advance count (or not) the way the advance does
                c.execute("UPDATE transactions SET no_stats=?, no_budget=? WHERE settle_of=?", (v["no_stats"], v["no_budget"], tx_id))
            if "tags" in p:
                self._set_tags(c, tx_id, self.clean_tags(p["tags"]))
        return self._edit_undo_token(tx_id, self._remember_undo([before] + mate_snaps))

    @staticmethod
    def _guard_repaid(c, tx_id):
        if c.execute("SELECT 1 FROM transactions WHERE settle_of=?", (tx_id,)).fetchone():
            raise BookError("這筆代墊已經有收款紀錄，請先刪除收款紀錄（到「代墊」頁展開這筆），再刪除代墊本身。")

    def delete_transaction(self, tx_id):
        with self.session(notify=True) as c:
            self._guard_trade_tx(c, tx_id, "刪除")
            self._guard_repaid(c, tx_id)
            if not c.execute("SELECT 1 FROM transactions WHERE id=?", (tx_id,)).fetchone():
                raise BookError("找不到這筆交易（可能已被刪除）", 404)
            row = c.execute("SELECT * FROM transactions WHERE id=?", (tx_id,)).fetchone()
            snaps = [self._snapshot(c, tx_id)]
            c.execute("DELETE FROM transactions WHERE id=?", (tx_id,))
            for m in self.withdraw_mates(c, row):                # 1.81.18: a withdrawal and its fee go together (and come back together)
                snaps.append(self._snapshot(c, m["id"]))
                c.execute("DELETE FROM transactions WHERE id=?", (m["id"],))
        return self._remember_undo(snaps)

    # ----------------------------------------------- advances (paid for a friend / paid first, reimbursed later)
    def advances(self, conn, state="open"):
        """Entries marked as an advance with how much has come back. state: open (still owed), done (all back or given up), all.
        `by_party` adds up what is still owed per person, per currency."""
        rows, _, accts = self.ledger(conn, shared=True)
        repaid = self.kept(conn, "repaid", lambda: self.repaid_map(rows), daily=False)
        tags, receipts = self.tags_map(conn), self.receipts_map(conn)
        pays, origin = {}, self.kept(conn, "origin", lambda: self.origin_map(rows, accts), daily=False)
        for r in rows:
            if r.get("settle_of"):
                pays.setdefault(r["settle_of"], []).append(self.format_tx(r, accts, tags, receipts, repaid, origin))
        items, owed = [], {}
        bills = self.bills_view(conn, rows, accts, lambda r: {**self.format_tx(r, accts, tags, receipts, repaid), "payments": pays.get(r["id"], [])}, receipts, state)
        for r in reversed(rows):
            if not r.get("advance"):
                continue
            f = self.format_tx(r, accts, tags, receipts, repaid)
            f["payments"] = pays.get(r["id"], [])
            is_open = f["state"] in ("open", "partial")
            if r.get("bill_id"):                                  # shown on its bill's card; still counted for who owes what
                if is_open and (state != "done"):
                    items.append({**f, "_bill": True})
                    key = (f["counterparty"], f["advance"], f["currency"])
                    owed[key] = owed.get(key, 0) + f["remaining"]
                continue
            if state == "open" and not is_open or state == "done" and is_open:
                continue
            items.append(f)
            if is_open:
                key = (f["counterparty"], f["advance"], f["currency"])
                owed[key] = owed.get(key, 0) + f["remaining"]
        if state == "open":
            items.sort(key=lambda f: f["due"] or "9999-99-99")                      # the ones due first on top (stable: no date keeps newest first)
        party = {}
        for (who, kind, ccy), amount in sorted(owed.items()):
            g = party.setdefault((who, kind), {"counterparty": who, "advance": kind, "remaining": [], "count": 0})
            g["remaining"].append({"currency": ccy, "amount": round(amount, 2)})
        late = soon = 0
        for f in items:
            if f["state"] in ("open", "partial"):
                g = party[(f["counterparty"], f["advance"])]
                g["count"] += 1
                if f.get("due_in") is not None and f["due_in"] < 0:
                    g["overdue"] = g.get("overdue", 0) + 1; late += 1
                elif f.get("due_in") is not None and f["due_in"] <= self.DUE_SOON_DAYS:
                    soon += 1
        return {"items": [f for f in items if not f.get("_bill")], "bills": bills, "by_party": list(party.values()),
                "alerts": {"overdue": late, "soon": soon, "soon_days": self.DUE_SOON_DAYS},
                "uncounted_friends": sum(1 for r in rows if r.get("advance") == "friend" and not r.get("settle_of") and not r.get("written_off") and (r.get("no_stats") or r.get("no_budget")))}

    def settle_advance(self, tx_id, p):
        """Record that (part of) an advance came back: an income line into one of your accounts, linked to the advance.
        It follows the advance (1.68.0): when the money paid out counts as an expense in the reports (the usual case for a friend), the money coming back counts
        as income there; an advance that was left out of the statistics (a claim, or one ticked so) has its repayments left out too. When everything is back the advance is closed."""
        with self.session(notify=True) as c:
            ex = c.execute("SELECT * FROM transactions WHERE id=?", (tx_id,)).fetchone()
            if not ex or not ex["advance"]:
                raise BookError("找不到這筆代墊", 404)
            if ex["written_off"]:
                raise BookError("這筆已經決定不收了")
            acc_id = p.get("account_id") or ex["account_id"]
            a = c.execute("SELECT * FROM accounts WHERE id=?", (int(acc_id),)).fetchone()
            orig = c.execute("SELECT currency FROM accounts WHERE id=?", (ex["account_id"],)).fetchone()
            if not a:
                raise BookError("請選擇收款的帳戶")
            if a["archived"]:
                raise BookError(f"「{a['name']}」已封存，請先取消封存")
            if a["currency"] != orig["currency"]:
                raise BookError(f"收款帳戶要和當初墊付的帳戶同幣別（{orig['currency']}）")
            got = c.execute("SELECT COALESCE(SUM(amount_minor),0) FROM transactions WHERE settle_of=?", (tx_id,)).fetchone()[0]
            left = ex["amount_minor"] - got
            if left <= 0:
                raise BookError("這筆已經收齊了")
            raw = p.get("amount")
            try:
                minor = left if raw is None or str(raw).strip() == "" else money.to_minor(money.parse_amount(raw), a["currency"])
            except ValueError as e:
                raise BookError(str(e)) from None
            if minor <= 0:
                raise BookError("金額必須大於 0")
            if minor > left:
                raise BookError(f"超過還沒收的金額（還剩 {money.from_minor(left, a['currency'])}）")
            try:
                when = normalize_time(p.get("time") or now_iso())
            except ValueError as e:
                raise BookError(str(e)) from None
            note = str(p.get("note") or "").strip()[:500] or f"{ex['counterparty']}{'還款' if ex['advance'] == 'friend' else '報帳入帳'}：{ex['note'] or ex['category']}"[:500]
            now = now_iso()
            cur = c.execute(
                "INSERT INTO transactions(time,type,category,note,amount_minor,account_id,created_at,updated_at,advance,counterparty,no_budget,no_stats,settle_of,written_off) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (when, "income", self.REPAY_CATEGORY, note, minor, a["id"], now, now, "", ex["counterparty"], ex["no_budget"], ex["no_stats"], tx_id, 0))
            return {"id": cur.lastrowid, "closed": minor == left}

    def write_off_advance(self, tx_id):
        """Give up collecting what is left: the advance now counts as an ordinary expense (statistics and budget)."""
        with self.session(notify=True) as c:
            ex = c.execute("SELECT * FROM transactions WHERE id=?", (tx_id,)).fetchone()
            if not ex or not ex["advance"]:
                raise BookError("找不到這筆代墊", 404)
            c.execute("UPDATE transactions SET written_off=1, no_stats=0, no_budget=0, updated_at=? WHERE id=?", (now_iso(), tx_id))
            c.execute("UPDATE transactions SET no_stats=0, no_budget=0 WHERE settle_of=?", (tx_id,))      # what already came back is income then, since the whole sum is an expense

    def reopen_advance(self, tx_id):
        with self.session(notify=True) as c:
            ex = c.execute("SELECT * FROM transactions WHERE id=?", (tx_id,)).fetchone()
            if not ex or not ex["advance"]:
                raise BookError("找不到這筆代墊", 404)
            hold = 0 if ex["advance"] == "friend" else 1                         # a friend's advance counts as spending by default (1.68.0), a claim does not
            c.execute("UPDATE transactions SET written_off=0, no_stats=?, no_budget=?, updated_at=? WHERE id=?", (hold, hold, now_iso(), tx_id))
            c.execute("UPDATE transactions SET no_stats=?, no_budget=? WHERE settle_of=?", (hold, hold, tx_id))

    def count_friend_advances(self, on=True):
        """1.68.0 — what was recorded before: make the advances paid for friends (and what came back) count as spending and income in the statistics and the budget
        (on) or leave them out of both again (off). Claims ("先付款，之後報帳") are not touched. Returns how many advances were changed."""
        flag = 0 if on else 1
        with self.session(notify=True) as c:
            ids = [r[0] for r in c.execute("SELECT id FROM transactions WHERE advance='friend' AND settle_of IS NULL AND written_off=0 AND (no_stats<>? OR no_budget<>?)", (flag, flag))]
            for tid in ids:
                c.execute("UPDATE transactions SET no_stats=?, no_budget=?, updated_at=? WHERE id=? OR settle_of=?", (flag, flag, now_iso(), tid, tid))
            return {"changed": len(ids)}

    # ------------------------------------------------------------- quick templates
    DUE_SOON_DAYS = 3
    MAX_TEMPLATES = 40

    def templates(self, conn):
        return [{"id": r["id"], "name": r["name"], "type": r["type"], "category": r["category"], "note": r["note"], "amount": r["amount"],
                 "account_id": r["account_id"], "to_account_id": r["to_account_id"], "tags": r["tags"], "advance": r["advance"],
                 "counterparty": r["counterparty"], "no_budget": bool(r["no_budget"]), "no_stats": bool(r["no_stats"]), "ask_amount": bool(r["ask_amount"])}
                for r in conn.execute("SELECT * FROM templates ORDER BY sort_order, id")]

    def _clean_template(self, c, p):
        name = " ".join(str(p.get("name") or "").split())[:30]
        if not name:
            raise BookError("請幫範本取個名字")
        typ = p.get("type")
        if typ not in TX_TYPES:
            raise BookError("範本的類型必須是 支出、收入 或 轉帳")
        amount = str(p.get("amount") or "").replace(",", "").strip()
        if amount:
            try:
                if money.parse_amount(amount) <= 0:
                    raise ValueError
            except ValueError:
                raise BookError("範本的金額請輸入大於 0 的數字，或留空") from None
        acct = lambda k: (lambda i: i if i and c.execute("SELECT 1 FROM accounts WHERE id=?", (i,)).fetchone() else None)(int(p[k]) if str(p.get(k) or "").isdigit() else None)
        adv = p.get("advance") if p.get("advance") in ("friend", "claim") and typ == "expense" else ""
        who = " ".join(str(p.get("counterparty") or "").split())[:40] if adv else ""
        return (name, typ, "" if typ == "transfer" else str(p.get("category") or "").strip()[:60], str(p.get("note") or "").strip()[:500], amount,
                acct("account_id"), acct("to_account_id") if typ == "transfer" else None, " ".join(self.clean_tags(p.get("tags") or "")), adv, who,
                1 if p.get("no_budget") else 0, 1 if p.get("no_stats") else 0, 1 if p.get("ask_amount") else 0)

    def save_template(self, p, tpl_id=None):
        with self.session(notify=True) as c:
            vals = self._clean_template(c, p)
            if tpl_id is None:
                if c.execute("SELECT COUNT(*) FROM templates").fetchone()[0] >= self.MAX_TEMPLATES:
                    raise BookError(f"範本最多 {self.MAX_TEMPLATES} 個，請先刪掉不用的")
                top = c.execute("SELECT COALESCE(MAX(sort_order),0)+1 FROM templates").fetchone()[0]
                return c.execute("INSERT INTO templates(name,type,category,note,amount,account_id,to_account_id,tags,advance,counterparty,no_budget,no_stats,ask_amount,sort_order) "
                                 "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (*vals, top)).lastrowid
            if not c.execute("SELECT 1 FROM templates WHERE id=?", (tpl_id,)).fetchone():
                raise BookError("找不到這個範本", 404)
            c.execute("UPDATE templates SET name=?,type=?,category=?,note=?,amount=?,account_id=?,to_account_id=?,tags=?,advance=?,counterparty=?,no_budget=?,no_stats=?,ask_amount=? WHERE id=?",
                      (*vals, tpl_id))
            return tpl_id

    @staticmethod
    def frequent_key(key):
        """Stable id of an entry kind: type | category | note | account | to-account."""
        return "|".join("" if x is None else str(x) for x in key)

    def hidden_frequent(self, conn):
        try:
            v = json.loads(self.get_setting(conn, "frequent_hidden", "[]"))
        except ValueError:
            v = []
        return [x for x in v if isinstance(x, str)] if isinstance(v, list) else []

    def hide_frequent(self, key):
        key = str(key or "").strip()[:700]
        if not key:
            raise BookError("沒有指定要隱藏哪一筆")
        with self.session() as c:
            cur = self.hidden_frequent(c)
            if key not in cur:
                self.set_setting(c, "frequent_hidden", json.dumps((cur + [key])[-500:], ensure_ascii=False))

    def restore_frequent(self):
        with self.session() as c:
            self.set_setting(c, "frequent_hidden", "[]")

    def frequent(self, conn, limit=8):
        """Entries the user has typed before, most repeated first: the same type / category / note / account.
        Each one carries the latest amount and settings, so it works as an automatic quick template."""
        saved = {(t["type"], t["category"], t["note"].strip(), t["account_id"]) for t in self.templates(conn)}
        hidden = set(self.hidden_frequent(conn))
        ccy = {r["id"]: r["currency"] for r in conn.execute("SELECT id, currency FROM accounts")}
        groups = {}
        for r in conn.execute("SELECT * FROM transactions WHERE type IN ('expense','income','transfer') AND settle_of IS NULL ORDER BY time DESC, id DESC LIMIT 3000"):
            if r["category"] in self.RESERVED_CATEGORIES or r["account_id"] not in ccy:
                continue
            key = (r["type"], r["category"], r["note"].strip(), r["account_id"], r["to_account_id"] if r["type"] == "transfer" else None)
            g = groups.get(key)
            if g is None:
                groups[key] = {"row": r, "count": 1}
            else:
                g["count"] += 1
        tags = self.tags_map(conn)
        out = []
        ranked = sorted(groups.items(), key=lambda kv: (kv[1]["count"], kv[1]["row"]["time"]), reverse=True)
        for key, g in ranked:
            r = g["row"]
            fkey = self.frequent_key(key)
            if key[:4] in saved or fkey in hidden:
                continue
            label = r["note"].strip() or r["category"] or {"expense": "支出", "income": "收入", "transfer": "轉帳"}[r["type"]]
            out.append({"name": label[:30], "type": r["type"], "category": r["category"], "note": r["note"], "amount": format(money.to_major(r["amount_minor"], ccy[r["account_id"]]).normalize(), "f"),
                        "account_id": r["account_id"], "to_account_id": r["to_account_id"] if r["type"] == "transfer" else None,
                        "tags": " ".join(tags.get(r["id"], [])), "advance": r["advance"], "counterparty": r["counterparty"],
                        "no_budget": bool(r["no_budget"]) and bool(r["advance"]), "no_stats": bool(r["no_stats"]) and bool(r["advance"]), "count": g["count"], "auto": True, "key": fkey})
            if len(out) >= limit:
                break
        return out

    def reorder_templates(self, ids):
        """Put the templates in the given order (ids not mentioned keep their relative order after them)."""
        if not isinstance(ids, list):
            raise BookError("排序資料不正確")
        with self.session() as c:
            have = [r["id"] for r in c.execute("SELECT id FROM templates ORDER BY sort_order, id")]
            first = [i for i in dict.fromkeys(int(x) for x in ids if str(x).lstrip("-").isdigit()) if i in have]
            for pos, tid in enumerate(first + [i for i in have if i not in first]):
                c.execute("UPDATE templates SET sort_order=? WHERE id=?", (pos, tid))

    def reorder_accounts(self, ids):
        """Put the accounts in the given order (ids not mentioned keep their relative order after them)."""
        if not isinstance(ids, list):
            raise BookError("排序資料不正確")
        with self.session() as c:
            have = [r["id"] for r in c.execute("SELECT id FROM accounts ORDER BY sort_order, id")]
            first = [i for i in dict.fromkeys(int(x) for x in ids if str(x).lstrip("-").isdigit()) if i in have]
            for pos, aid in enumerate(first + [i for i in have if i not in first]):
                c.execute("UPDATE accounts SET sort_order=? WHERE id=?", (pos, aid))

    def delete_template(self, tpl_id):
        with self.session(notify=True) as c:
            if not c.execute("DELETE FROM templates WHERE id=?", (tpl_id,)).rowcount:
                raise BookError("找不到這個範本", 404)





    REPAY_CATEGORY = "代墊收回"                    # the income line made when a friend / company pays an advance back
    RESERVED_CATEGORIES = ("未分類", "轉帳", REPAY_CATEGORY)

    def _category_usage(self, conn, with_last=False):
        """{name: {"income": n, "expense": n}} counted over income/expense transactions (empty and 未分類 left out)."""
        use = {}
        last = {}
        for r in conn.execute("SELECT category, type, COUNT(*) n, MAX(time) t FROM transactions "
                              "WHERE type IN ('income','expense') GROUP BY category, type"):
            name = (r["category"] or "").strip()
            if name and name != "未分類" and name != Book.REPAY_CATEGORY:
                use.setdefault(name, {"income": 0, "expense": 0})[r["type"]] += r["n"]
                t = (r["t"] or "")[:10]
                if t > last.get(name, ""):
                    last[name] = t
        return (use, last) if with_last else use

    def category_info(self, conn):
        """Everything the screens need about categories:
        `all`      – the unified A-Z list (every category ever used or added by hand),
        `income` / `expense` – the lists for one kind of entry (a category used both ways is in both),
        `usage`    – how many entries each one has, per kind,
        `defined`  – the ones added by hand: {name: kind}."""
        use, last = self._category_usage(conn, with_last=True)      # (1.80.9: and the day each was last used)
        defined = {r["name"]: r["kind"] for r in conn.execute("SELECT name, kind FROM categories")}
        inc, exp = set(), set()
        for name, u in use.items():
            if u["income"]:
                inc.add(name)
            if u["expense"]:
                exp.add(name)
        for name, kind in defined.items():
            if kind in ("income", "both"):
                inc.add(name)
            if kind in ("expense", "both"):
                exp.add(name)
        every = inc | exp
        if not every:                                   # nothing entered yet: the built-in suggestions
            inc = {c for c, k in DEFAULT_CATEGORY_KINDS.items() if k in ("income", "both")}
            exp = {c for c, k in DEFAULT_CATEGORY_KINDS.items() if k in ("expense", "both")}
            every = inc | exp
        key = lambda c: (c.casefold(), c)
        parents = {k: v for k, v in self.cat_parents(conn).items() if k in every and v in every}
        return {"all": sorted(every, key=key), "income": sorted(inc, key=key), "expense": sorted(exp, key=key),
                "usage": use, "defined": defined, "last_used": last, "parents": parents}

    # 1.80.9 子類別: one level only — a category may sit under another (早餐 under 餐飲); reports and budgets count it in its parent,
    # and the parent's slice opens to show its sub-categories. Kept by name, following renames, merges and deletes.
    def cat_parents(self, conn):
        try:
            v = json.loads(self.get_setting(conn, "cat_parents", "{}") or "{}")
        except ValueError:
            return {}
        return {str(k): str(p) for k, p in v.items() if isinstance(k, str) and isinstance(p, str) and k and p and k != p} if isinstance(v, dict) else {}

    def set_cat_parent(self, name, parent):
        """Put `name` under `parent` (None or "" takes it out). One level: a parent cannot sit under another, and a category with its own
        sub-categories cannot become one."""
        name = str(name or "").strip()
        parent = str(parent or "").strip() or None
        with self.session(notify=True) as c:
            every = set(self.category_info(c)["all"])
            if name not in every:
                raise BookError("找不到這個類別（可能已被刪除）", 404)
            cur = self.cat_parents(c)
            if parent is None:
                cur.pop(name, None)
            else:
                if parent not in every:
                    raise BookError("找不到上層類別", 404)
                if parent == name:
                    raise BookError("不能放在自己底下")
                if parent in cur:
                    raise BookError(f"「{parent}」本身是子類別，只能放一層")
                if name in cur.values():
                    raise BookError(f"「{name}」底下已經有子類別，不能再放到別的類別底下")
                if len(cur) >= 300 and name not in cur:
                    raise BookError("子類別太多了")
                cur[name] = parent
            self.set_setting(c, "cat_parents", json.dumps(cur, ensure_ascii=False))
            return cur

    def categories(self, conn):
        return self.category_info(conn)["all"]

    @staticmethod
    def _clean_category_name(name):
        name = " ".join(str(name or "").split())
        if not name:
            raise BookError("請輸入類別名稱")
        if len(name) > 60:
            raise BookError("類別名稱最多 60 個字")
        if name in Book.RESERVED_CATEGORIES:
            raise BookError(f"「{name}」是系統保留的名稱，請換一個")
        return name

    # ------------------------------------------------------------ budgets
    def budgets(self, conn):
        """{category: monthly limit (float, in the base currency)}"""
        return {r["category"]: float(r["amount"]) for r in conn.execute("SELECT category, amount FROM budgets")}

    @staticmethod
    def shorthand_amount(amount):
        """'2700' -> '2700'; '2.7k' / '2k7' -> '2700'; '1.5萬' -> '15000'; '3千' -> '3000'. Anything else is returned as typed (commas removed)."""
        raw = str(amount if amount is not None else "").replace(",", "").replace("，", "").replace(" ", "").strip()
        m = re.fullmatch(r"(\d+(?:\.\d+)?)(k|K|千|萬|万|w|W)", raw)
        if m:
            mult = {"k": 1000, "千": 1000, "萬": 10000, "万": 10000, "w": 10000}[m.group(2).lower() if m.group(2) in "kKwW" else m.group(2)]
            return format((Decimal(m.group(1)) * mult).normalize(), "f")
        m = re.fullmatch(r"(\d+)[kK](\d+)", raw)                    # 2k7 = 2.7k
        if m:
            return format((Decimal(f"{m.group(1)}.{m.group(2)}") * 1000).normalize(), "f")
        return raw

    def set_budget(self, category, amount):
        """Set (or, with an empty / zero amount, remove) the monthly spending limit of a category."""
        category = str(category or "").strip()
        raw = self.shorthand_amount(amount)
        try:
            value = Decimal(raw) if raw else Decimal(0)
        except InvalidOperation:
            raise BookError("預算請輸入數字，例如 2700、2.7k 或 2k7")
        if value < 0 or value > Decimal("1000000000"):
            raise BookError("預算要介於 0 到 10 億之間")
        with self.session(notify=True) as c:
            if value == 0:
                c.execute("DELETE FROM budgets WHERE category=?", (category,))
                return
            if category not in self.category_info(c)["all"]:
                raise BookError("找不到這個類別", 404)
            c.execute("INSERT INTO budgets(category,amount) VALUES(?,?) ON CONFLICT(category) DO UPDATE SET amount=excluded.amount",
                      (category, format(value.quantize(Decimal("0.01")).normalize(), "f")))

    def add_category(self, name, kind="both"):
        name = self._clean_category_name(name)
        if kind not in ("income", "expense", "both"):
            raise BookError("類型必須是收入、支出或兩者")
        with self.session(notify=True) as c:
            info = self.category_info(c)
            if name in info["all"] and name not in info["defined"] and name not in info["usage"]:
                pass                                    # only a built-in suggestion: becomes a real one now
            elif name in info["all"]:
                raise BookError(f"已經有「{name}」這個類別了")
            c.execute("INSERT INTO categories(name,kind) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET kind=excluded.kind", (name, kind))

    def rename_category(self, name, new_name, kind=None):
        """Rename a category everywhere. A name that already exists merges the two (all entries, the icon of the
        target is kept). `kind` (income/expense/both) only applies to a category no entry uses yet."""
        name = str(name or "").strip()
        new_name = self._clean_category_name(new_name)
        if kind not in (None, "income", "expense", "both"):
            raise BookError("類型必須是收入、支出或兩者")
        with self.session(notify=True) as c:
            info = self.category_info(c)
            if name not in info["all"]:
                raise BookError("找不到這個類別（可能已被刪除）", 404)
            merged = new_name != name and new_name in info["all"]
            moved = 0
            if new_name != name:
                moved = c.execute("UPDATE transactions SET category=?, updated_at=? WHERE category=? AND type IN ('income','expense')",
                                  (new_name, now_iso(), name)).rowcount
                self._follow_category(c, name, new_name)
                old_icon = c.execute("SELECT icon,color FROM category_icons WHERE category=?", (name,)).fetchone()
                if old_icon and not c.execute("SELECT 1 FROM category_icons WHERE category=?", (new_name,)).fetchone():
                    c.execute("INSERT INTO category_icons(category,icon,color) VALUES(?,?,?)", (new_name, old_icon["icon"], old_icon["color"]))
                c.execute("DELETE FROM category_icons WHERE category=?", (name,))
                mine = c.execute("SELECT amount FROM budgets WHERE category=?", (name,)).fetchone()
                if mine:                                    # the budget moves along; merging two budgets adds them up
                    theirs = c.execute("SELECT amount FROM budgets WHERE category=?", (new_name,)).fetchone()
                    total = Decimal(mine["amount"]) + (Decimal(theirs["amount"]) if theirs else 0)
                    c.execute("DELETE FROM budgets WHERE category IN (?,?)", (name, new_name))
                    c.execute("INSERT INTO budgets(category,amount) VALUES(?,?)", (new_name, format(total.normalize(), "f")))
                kinds = {info["defined"][n] for n in (name, new_name) if n in info["defined"]}
                c.execute("DELETE FROM categories WHERE name IN (?,?)", (name, new_name))
                if kinds:
                    c.execute("INSERT INTO categories(name,kind) VALUES(?,?)", (new_name, kinds.pop() if len(kinds) == 1 else "both"))
            if kind and name not in info["usage"] and not merged:
                c.execute("INSERT INTO categories(name,kind) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET kind=excluded.kind", (new_name, kind))
            return {"merged": merged, "moved": moved}

    def _follow_category(self, c, name, new_name):
        """Everything that remembers a category by name follows a rename (new_name) or a delete (None): the quick templates,
        the entries hidden from the 記過 list, and the order the overview tiles were dragged into."""
        c.execute("UPDATE templates SET category=? WHERE category=? AND type IN ('income','expense')", (new_name or "", name))
        c.execute("UPDATE recurring SET category=? WHERE category=? AND type IN ('income','expense')", (new_name or "", name))
        hid = []
        for key in self.hidden_frequent(c):
            for typ in ("expense", "income"):
                head = f"{typ}|{name}|"
                if key.startswith(head):
                    key = None if new_name is None else f"{typ}|{new_name}|" + key[len(head):]
                    break
            if key is not None and key not in hid:
                hid.append(key)
        self.set_setting(c, "frequent_hidden", json.dumps(hid, ensure_ascii=False))
        order = self.tile_order(c)
        for kind, names in order.items():
            mapped = [(new_name if n == name else n) for n in names]
            order[kind] = [n for i, n in enumerate(mapped) if n and n not in mapped[:i]]
        self.set_setting(c, "tile_order", json.dumps(order, ensure_ascii=False))
        par = self.cat_parents(c)                       # 1.80.9: 子類別 follow too (a merge into its own parent simply ends the link)
        if par:
            out = {}
            for k, p in par.items():
                k2 = new_name if k == name else k
                p2 = new_name if p == name else p
                if k2 and p2 and k2 != p2:
                    out[k2] = p2
            if out != par:
                self.set_setting(c, "cat_parents", json.dumps(out, ensure_ascii=False))

    def delete_category(self, name):
        """Remove a category. Entries that used it are kept and become 未分類."""
        name = str(name or "").strip()
        with self.session(notify=True) as c:
            n = c.execute("UPDATE transactions SET category='未分類', updated_at=? WHERE category=? AND type IN ('income','expense')",
                          (now_iso(), name)).rowcount
            gone = c.execute("DELETE FROM categories WHERE name=?", (name,)).rowcount
            c.execute("DELETE FROM category_icons WHERE category=?", (name,))
            c.execute("DELETE FROM budgets WHERE category=?", (name,))
            self._follow_category(c, name, None)
            if not n and not gone:
                raise BookError("找不到這個類別（可能已被刪除）", 404)
            return {"moved": n}

    def _remember_picture(self, c, icon):
        if icon.startswith("data:image/"):
            c.execute("INSERT OR IGNORE INTO icon_library(icon, added_at) VALUES(?,?)", (icon, now_iso()))
            c.execute("DELETE FROM icon_library WHERE icon NOT IN (SELECT icon FROM icon_library ORDER BY added_at DESC, rowid DESC LIMIT ?)", (MAX_LIBRARY,))

    def icon_library(self, conn):
        """Pictures the user has uploaded before, newest first."""
        return [r[0] for r in conn.execute("SELECT icon FROM icon_library ORDER BY added_at DESC, rowid DESC")]

    def add_library_icon(self, icon):
        icon, _ = self._clean_icon(icon, "")
        if not icon.startswith("data:image/"):
            raise BookError("只能保存上傳的圖片")
        with self.session(notify=True) as c:
            self._remember_picture(c, icon)

    def remove_library_icon(self, icon):
        with self.session(notify=True) as c:
            c.execute("DELETE FROM icon_library WHERE icon=?", (str(icon or ""),))

    def category_icons(self, conn):
        """Icons the user chose: {category: {"icon": emoji or "", "color": "#RRGGBB" or ""}}. Everything else is picked
        automatically by the screen from the category's name, so the same category always shares one icon."""
        return {r["category"]: {"icon": r["icon"], "color": r["color"]}
                for r in conn.execute("SELECT category, icon, color FROM category_icons")}

    def set_category_icon(self, category, icon="", color=""):
        category = str(category or "").strip()
        if not category or len(category) > 60:
            raise BookError("找不到這個類別")
        icon, color = self._clean_icon(icon, color)
        with self.session(notify=True) as c:
            if not icon and not color:
                c.execute("DELETE FROM category_icons WHERE category=?", (category,))
            else:
                c.execute("INSERT INTO category_icons(category,icon,color) VALUES(?,?,?) "
                          "ON CONFLICT(category) DO UPDATE SET icon=excluded.icon, color=excluded.color", (category, icon, color))
                self._remember_picture(c, icon)

    def years(self, conn):
        ys = {int(r[0]) for r in conn.execute("SELECT DISTINCT substr(time,1,4) FROM transactions")}
        ys.add(datetime.now().year)
        return sorted(ys, reverse=True)

    # ------------------------------------------------------------- summary
    def summary(self, conn):
        base = self.base_currency(conn)
        accounts = self.list_accounts(conn)
        active = [a for a in accounts if not a["archived"] or a["balance"]]
        total = Decimal(0)
        by_ccy = {}
        missing = set()
        for a in active:
            by_ccy[a["currency"]] = by_ccy.get(a["currency"], Decimal(0)) + Decimal(str(a["balance"]))
            if a["base_value"] is None:
                missing.add(a["currency"])
            else:
                total += Decimal(str(a["base_value"]))
        now = datetime.now()
        prefix = f"{now.year:04d}-{now.month:02d}"
        py, pm = (now.year, now.month - 1) if now.month > 1 else (now.year - 1, 12)
        prev_prefix = f"{py:04d}-{pm:02d}"
        prev_day = min(now.day, calendar.monthrange(py, pm)[1])      # last month "so far": the same number of days, so a half month is not set against a whole one
        rates = self.get_rates(conn)
        rows, _, accts = self.ledger(conn, shared=True)
        inc = exp = Decimal(0)
        p_inc = p_exp = p_inc_td = p_exp_td = Decimal(0)
        y_inc = y_exp = Decimal(0)                          # 1.78.6: this year so far (總覽 can switch 本月 / 今年)
        this_year = f"{now.year:04d}"
        with_tr = self.count_transfers(conn)
        n_transfer = 0
        spent = {}                                          # category -> this month's expense (budgets count real spending only)
        # 1.77.2: the categories left out of the reports, also out of this month's totals when the person asked for that
        skip = set(self.report_excluded(conn)) if self.get_setting(conn, "report_exclude_overview", "0") == "1" else set()
        for f in self.flows(rows, accts, with_tr):
            ym = f["time"][:7]
            out = bool(skip) and not f.get("transfer") and (f["category"] or "未分類") in skip
            if ym[:4] == this_year and not out and f["ccy"] in rates:
                yv = money.to_major(f["minor"], f["ccy"]) * rates[f["ccy"]]
                if f["type"] == "income":
                    y_inc += yv
                else:
                    y_exp += yv
            if out and ym == prev_prefix:
                continue
            if ym == prev_prefix:
                ccy = f["ccy"]
                if ccy in rates:
                    v = money.to_major(f["minor"], ccy) * rates[ccy]
                    early = int(f["time"][8:10] or 0) <= prev_day
                    if f["type"] == "income":
                        p_inc += v
                        p_inc_td += v if early else 0
                    else:
                        p_exp += v
                        p_exp_td += v if early else 0
                continue
            if ym != prefix:
                continue
            ccy = f["ccy"]
            if ccy not in rates:
                missing.add(ccy)
                continue
            v = money.to_major(f["minor"], ccy) * rates[ccy]
            if out:                                         # left out of the totals; a budget on that category still sees it
                if f["type"] == "expense" and not f.get("no_budget"):
                    spent[f["category"]] = spent.get(f["category"], Decimal(0)) + v
                continue
            if f["type"] == "income":
                inc += v
            else:
                exp += v
                if not f.get("transfer") and not f.get("no_budget"):
                    spent[f["category"]] = spent.get(f["category"], Decimal(0)) + v
            n_transfer += bool(f.get("transfer")) and f["type"] == "expense"
        budgets = []
        for cat, limit in self.budgets(conn).items():
            used = spent.get(cat, Decimal(0))
            budgets.append({"category": cat, "limit": limit, "spent": float(used), "ratio": float(used / Decimal(str(limit))) if limit else 0})
        budgets.sort(key=lambda b: (-b["ratio"], b["category"]))
        return {
            "base": base, "total": float(total),
            "by_currency": [{"currency": k, "balance": float(v)} for k, v in sorted(by_ccy.items())],
            "month": {"label": prefix, "income": float(inc), "expense": float(exp), "with_transfers": with_tr, "transfers": n_transfer, "excluded": sorted(skip)},
            "year": {"label": this_year, "income": float(y_inc), "expense": float(y_exp)},
            "prev_month": {"label": prev_prefix, "income": float(p_inc), "expense": float(p_exp), "income_so_far": float(p_inc_td), "expense_so_far": float(p_exp_td), "day": prev_day},
            "missing_rates": sorted(missing), "budgets": budgets,
        }

    # ------------------------------------------------------ export / sheets
    def balance_table(self, conn):
        """Same shape as the notebook's transactions_balances.csv, plus currency/to_amount.
        The balances after each row are carried along (only the one or two accounts a row touches are updated, and the running
        total in the base currency moves by the same amount), instead of being rebuilt from a snapshot of every account per row:
        the sheet push runs this behind the book's lock, so a book of thousands of rows must not hold everyone up."""
        rows, _, accts = self.ledger(conn, shared=True)
        base = self.base_currency(conn)
        rates = self.get_rates(conn)
        ordered = sorted(accts.values(), key=lambda a: a["id"])
        names = [a["name"] for a in ordered]
        headers = ["time", "type", "category", "amount", "note", "account", "prev_balance", "new_balance"] \
            + names + ["total_amount", "currency", "to_amount"]
        base_exp = money.exponent(base)
        quant = Decimal(1).scaleb(-base_exp)
        idx = {a["id"]: i for i, a in enumerate(ordered)}
        div = [10 ** money.exponent(a["currency"]) for a in ordered]                       # minor units per major unit
        fac = [rates[a["currency"]].scaleb(-money.exponent(a["currency"])) if a["currency"] in rates else None for a in ordered]   # base value of one minor unit
        cur = [a["opening_minor"] / d for a, d in zip(ordered, div)]                       # each account's balance as shown (before the first row: the opening one)
        tot = sum((a["opening_minor"] * f for a, f in zip(ordered, fac) if f is not None), Decimal(0))
        out = []
        for r in rows:
            ai = idx[r["account_id"]]
            a = ordered[ai]
            ccy = a["currency"]
            cur[ai] = r["new_minor"] / div[ai]
            if fac[ai] is not None:
                tot += (r["new_minor"] - r["prev_minor"]) * fac[ai]
            if r["type"] == "transfer":
                ti = idx[r["to_account_id"]]
                t = ordered[ti]
                account = f"{a['name']}->{t['name']}"
                prev = new = ""
                to_amt = r["to_amount_minor"] / div[ti]
                cur[ti] = r["to_new_minor"] / div[ti]
                if fac[ti] is not None:
                    tot += (r["to_new_minor"] - r["to_prev_minor"]) * fac[ti]
            else:
                account, to_amt = a["name"], ""
                prev, new = r["prev_minor"] / div[ai], r["new_minor"] / div[ai]
            out.append([r["time"], r["type"], r["category"], r["amount_minor"] / div[ai], r["note"], account, prev, new,
                        *cur, float(tot.quantize(quant, rounding=ROUND_HALF_UP)), ccy, to_amt])
        return headers, out

    # -------------------------------------------------------------- backup
    def backup(self, reason="manual", pictures=True):
        with self._lock:
            return self.make_backup_file(reason, slim=reason != "phonefile", pictures=pictures)     # 「下載備份檔」 is one file for another computer: pictures inside (1.81.20: unless asked not to)

    def list_backups(self):
        if not self.backup_dir.exists():
            return []
        items = []
        for p in sorted(self.backup_dir.iterdir(), reverse=True):
            if db.BACKUP_RE.match(p.name):
                st = p.stat()
                items.append({"name": p.name, "size": st.st_size,
                              "time": datetime.fromtimestamp(st.st_mtime).replace(microsecond=0).isoformat()})
        return items

    def client_op(self, cid):
        """The transaction a phone already sent under this id (an entry made offline is sent again until it is acknowledged)."""
        with self.session() as c:
            r = c.execute("SELECT tx_id FROM client_ops WHERE cid=?", (cid,)).fetchone()
            if r and c.execute("SELECT 1 FROM transactions WHERE id=?", (r["tx_id"],)).fetchone():
                return r["tx_id"]
            return None

    def remember_client_op(self, cid, tx_id):
        with self.session(quiet=True) as c:
            c.execute("INSERT OR REPLACE INTO client_ops(cid,tx_id,at) VALUES(?,?,?)", (cid, tx_id, now_iso()))
            c.execute("DELETE FROM client_ops WHERE at < ?", ((datetime.now() - timedelta(days=45)).replace(microsecond=0).isoformat(),))

    def onboarding_needed(self, conn):
        """A brand-new book that has not been through the first-start setup yet (nothing recorded, never dismissed)."""
        if self.get_setting(conn, "onboarded") is not None:
            return False
        return conn.execute("SELECT COUNT(*) FROM transactions").fetchone()[0] == 0

    def mark_onboarded(self):
        with self.session() as c:
            self.set_setting(c, "onboarded", "1")

    def last_import_backup(self):
        """The newest backup taken right before an import (list_backups is newest first), or None."""
        for b in self.list_backups():
            if "-beforeimport" in b["name"]:
                return b
        return None

    def delete_backups(self, names):
        """Delete backup files the user picked (by name). Only files that look like our own backups are ever touched."""
        if not isinstance(names, list) or not names or len(names) > 500:
            raise BookError("請選擇要刪除的備份")
        deleted = 0
        with self._lock:
            for name in dict.fromkeys(str(n or "") for n in names):
                if not db.BACKUP_RE.match(name):
                    raise BookError("備份檔名不正確")
                f = self.backup_dir / name
                if f.is_file():
                    f.unlink()
                    deleted += 1
        if not deleted:
            raise BookError("找不到這些備份（可能已被刪除）", 404)
        return deleted

    def restore_backup(self, name):
        if not db.BACKUP_RE.match(str(name or "")):
            raise BookError("備份檔名不正確")
        src = self.backup_dir / name
        if not src.exists():
            raise BookError("找不到這個備份", 404)
        if not db.is_valid_book(src):
            raise BookError("這個備份檔已損毀，無法還原")
        with self._lock:
            self.make_backup_file("beforerestore")
            db.replace_file(src, self.db_path)
            conn = db.connect(self.db_path)          # an older backup may predate newer tables
            try:
                db.init_db(conn)
                conn.commit()
            finally:
                conn.close()
            self._stamp += 1                         # the file was swapped under every kept read
        self._skin_files_into_book()                 # its pictures come back from backups/skin (1.78.4) or the old data/skin folder (before 1.78.2)
        self.skin_out_of_book()                      # 1.81.20: a file with its pictures inside (「下載備份檔」): out to the media folder
        self._notify()
