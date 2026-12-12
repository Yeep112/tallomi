"""1.81.1 (the owner quoted the new list, second part): 到價提醒, the exchange rate against your average cost, 投資 against 0050 and one
line per holding on a phone, 信用卡額度, 報表存成圖片, a category's average month and last 12 months, a tag's spending in each foreign currency."""
import base64
import contextlib
import json
import time
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest

from app import fxalerts, reports
from app.fxauto import FxAuto
from app.server import create_app

H = {"X-Pennyworth": "1"}
ROOT = Path(__file__).resolve().parents[1]


def _ids(c):
    return {a["name"]: a["id"] for a in c.get("/api/state", headers=H).get_json()["accounts"]}


def test_rate_alerts(tmp_path):
    app = create_app(tmp_path / "b")
    book, c = app.config["book"], app.test_client()
    assert c.put("/api/settings", json={"fx_alerts": [{"ccy": "usd", "dir": "below", "rate": "31.5"}, {"ccy": "USD", "dir": "above", "rate": 33}]}, headers=H).status_code == 200
    assert c.put("/api/settings", json={"fx_alerts": [{"ccy": "USD", "dir": "sideways", "rate": 1}]}, headers=H).status_code == 400
    assert [a["dir"] for a in c.get("/api/state", headers=H).get_json()["prefs"]["fx_alerts"]] == ["below", "above"]
    # the banks' rates are read: the cheapest selling rate is below 31.5
    fake = lambda ccy, ref: [{"bank": "Cube Bank", "ok": True, "buy": "31.1", "sell": "31.40"}, {"bank": "Fuban Bank", "ok": True, "buy": "31.0", "sell": "31.60"}]
    app.config["fx_fetcher"] = fake
    assert c.post("/api/fx/fetch", json={"currency": "USD"}, headers=H).status_code == 200
    hits = c.get("/api/state", headers=H).get_json()["fx_alert_hits"]
    assert len(hits) == 1 and hits[0]["got"] == 31.4 and hits[0]["bank"] == "Cube Bank" and hits[0]["dir"] == "below"
    assert fxalerts.check(book) == []                                                   # once a day per alert
    told = []
    fx = FxAuto(book)
    fx.notify = lambda title, text: told.append((title, text))
    fx.tell_alerts()
    assert told and "USD" in told[0][0] and "31.4" in told[0][1] and "31.5" in told[0][1]
    fx.tell_alerts()
    assert len(told) == 1                                                               # shown once
    assert c.post("/api/fx/alert-hits/seen", headers=H).status_code == 200
    assert c.get("/api/state", headers=H).get_json()["fx_alert_hits"] == []
    # the next day (here: the hits of today forgotten) the same alert can fire again
    assert fxalerts.check(book) == []
    with book.session() as cn:
        book.set_setting(cn, "fx_alert_hits", "[]")
    assert len(fxalerts.check(book)) == 1


def test_card_limit(tmp_path):
    app = create_app(tmp_path / "b")
    book, c = app.config["book"], app.test_client()
    c.post("/api/accounts", json={"name": "玉山信用卡", "currency": "TWD", "opening": "0"}, headers=H)
    a = _ids(c)["玉山信用卡"]
    c.post("/api/transactions", json={"type": "expense", "account_id": a, "amount": "9000", "category": "購物"}, headers=H)
    c.put("/api/settings", json={"card_cycles": {str(a): {"close": 25, "due": 10, "limit": 10000}}}, headers=H)
    assert c.get("/api/state", headers=H).get_json()["prefs"]["card_cycles"][str(a)]["limit"] == 10000
    with book.session() as cn:
        [k] = book.cards(cn)
    assert k["owed_now"] == 9000 and k["limit"] == 10000 and k["used_pct"] == 90.0
    c.put("/api/settings", json={"card_cycles": {str(a): {"close": 25, "due": 10, "limit": -5}}}, headers=H)
    with book.session() as cn:
        [k] = book.cards(cn)
    assert k["limit"] is None and k["used_pct"] is None


def test_category_history_and_tag_foreign_money(tmp_path):
    app = create_app(tmp_path / "b")
    book, c = app.config["book"], app.test_client()
    c.post("/api/accounts", json={"name": "台幣", "currency": "TWD", "opening": "100000"}, headers=H)
    c.post("/api/accounts", json={"name": "日圓", "currency": "JPY", "opening": "100000"}, headers=H)
    ids = _ids(c)
    t = date(2026, 12, 10)
    for m, amt in ((10, 300), (11, 500), (12, 100)):
        c.post("/api/transactions", json={"type": "expense", "account_id": ids["台幣"], "amount": str(amt), "category": "餐飲", "time": f"2026-{m:02d}-05T12:00"}, headers=H)
    c.post("/api/transactions", json={"type": "expense", "account_id": ids["台幣"], "amount": "200", "category": "早餐", "time": "2026-11-06T08:00"}, headers=H)
    c.put("/api/categories/parent", json={"name": "早餐", "parent": "餐飲"}, headers=H)
    with book.session() as cn:
        d = reports.category_history(book, cn, "餐飲", today=t)
    assert [m["total"] for m in d["months"][-3:]] == [300, 700, 100] and len(d["months"]) == 12
    assert d["avg"] == 500 and d["avg_months"] == 2 and d["this_month"] == 100 and d["subs"] == ["早餐"]   # the month going on is left out of the average
    assert c.get("/api/categories/history?name=餐飲", headers=H).status_code == 200
    c.put("/api/rates", json={"rates": {"JPY": "0.21"}}, headers=H)
    for amt in ("50000", "35000"):
        c.post("/api/transactions", json={"type": "expense", "account_id": ids["日圓"], "amount": amt, "category": "旅遊", "tags": "日本旅行"}, headers=H)
    c.post("/api/transactions", json={"type": "expense", "account_id": ids["台幣"], "amount": "3000", "category": "交通", "tags": "日本旅行"}, headers=H)
    s = c.get("/api/reports/tag?tag=日本旅行", headers=H).get_json()
    assert s["foreign"] == [{"currency": "JPY", "amount": 85000, "base": 17850, "count": 2}]


def test_report_image_is_saved_on_the_computer(tmp_path):
    app = create_app(tmp_path / "b")
    book, c = app.config["book"], app.test_client()
    png = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\0" * 64).decode()
    r = c.post("/api/export/image", json={"name": "圓餅圖 2026年12月.png", "data": "data:image/png;base64," + png}, headers=H)
    assert r.status_code == 200
    p = Path(r.get_json()["path"])
    assert p.parent == book.export_dir and p.suffix == ".png" and p.read_bytes().startswith(b"\x89PNG")
    assert c.post("/api/export/image", json={"name": "x", "data": "data:image/png;base64," + base64.b64encode(b"GIF89a").decode()}, headers=H).status_code == 400


def test_wiring():
    inv = (ROOT / "app/static/app-invest.js").read_text(encoding="utf-8")
    assert "function invBenchBox(" in inv and "INV_BENCH = '0050'" in inv and "inv-oneline" in inv
    assert "function fxAlertBox(" in (ROOT / "app/static/app-exchange.js").read_text(encoding="utf-8")
    assert "async function reportImage(" in (ROOT / "app/static/app-compare.js").read_text(encoding="utf-8")
    local = (ROOT / "app/static/app-local.js").read_text(encoding="utf-8")
    assert "'fx_alerts'" in local and "alert-hits" in local                              # changeable on the phone's own copy


def _yahoo(start, n, p0, step):
    ts = [int((datetime.combine(start + timedelta(days=i), datetime.min.time())).timestamp()) + 5 * 3600 for i in range(n)]
    closes = [round(p0 + step * i, 2) for i in range(n)]
    return json.dumps({"chart": {"result": [{"timestamp": ts, "indicators": {"quote": [{"close": closes}]}, "meta": {"regularMarketPrice": closes[-1]}}]}})


@contextlib.contextmanager
def _browser(app, width, touch=False):
    pytest.importorskip("playwright.sync_api")
    import logging, re, threading
    from playwright.sync_api import sync_playwright
    from werkzeug.serving import make_server
    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    srv = make_server("127.0.0.1", 0, app, threaded=True)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch()
            ctx = b.new_context(viewport={"width": width, "height": 860}, has_touch=touch)
            # 1.81.12: a test browser never reaches the internet (a PC that can reach TWSE / Yahoo redrew the investment page when prices came back, a sandbox that cannot did not)
            ctx.route(re.compile(r"^(?!https?://(127\.0\.0\.1|localhost)[:/])https?://.*"), lambda r: r.abort())
            pg = ctx.new_page()
            pg.add_init_script("try { localStorage.setItem('pw_tips_off', '1'); localStorage.setItem('pw_week_off', '1'); } catch (e) {}")
            pg.errs = []
            pg.on("pageerror", lambda e: pg.errs.append(str(e)))
            pg.base = f"http://127.0.0.1:{srv.server_port}"
            yield pg
            b.close()
    finally:
        srv.shutdown(); srv.server_close()


def _go(pg, r):
    pg.goto(pg.base + "/#/" + r)
    pg.wait_for_function("(r) => S.route === r && !!document.querySelector('#view .page-head') && !document.querySelector('#view.loading')", arg=r, timeout=20000)


@pytest.mark.parametrize("width", [390, 1280], ids=["phone", "computer"])
def test_invest_against_0050_and_one_line_holdings(tmp_path, width):
    app = create_app(tmp_path / "b")
    app.config["price_fetcher"] = lambda secs, refs: {}
    c = app.test_client()
    c.environ_base["HTTP_X_PENNYWORTH"] = "1"
    c.put("/api/settings", json={"onboarded": True, "tips_off": True})
    c.post("/api/accounts", json={"name": "銀行", "currency": "TWD", "opening": "500000"})
    first = date.today() - timedelta(days=100)
    c.post("/api/invest/securities", json={"symbol": "2330", "name": "台積電", "market": "TW", "account_name": "2330"})
    ids = _ids(c)
    r = c.post("/api/invest/trades", json={"account_id": ids["2330"], "side": "buy", "shares": "100", "price": "1000", "fee": "0", "pay_account_id": ids["銀行"], "time": f"{first.isoformat()}T10:00"})
    assert r.status_code in (200, 201), r.get_json()
    c.put("/api/invest/price", json={"symbol": "2330", "price": "1200"})
    app.config["market_getter"] = lambda url: _yahoo(first - timedelta(days=5), 120, 100.0, 0.1)
    with _browser(app, width) as pg:
        _go(pg, "invest")
        pg.wait_for_selector("#view .inv-bench .inv-bench-row", timeout=15000)
        txt = pg.locator("#view .inv-bench").inner_text()
        assert "0050" in txt and "100,000" in txt                                         # put in 100,000 on the first day
        if width < 700:
            row = pg.locator("#view tr.inv-pos").first
            assert row.locator(".inv-oneline").is_visible()
            hidden = pg.evaluate("[...document.querySelectorAll('#view tr.inv-pos')[0].children].filter((td) => getComputedStyle(td).display === 'none').length")
            assert hidden >= 5
            row.locator(".inv-more").click()
            pg.wait_for_function("() => document.querySelector('#view tr.inv-pos').classList.contains('inv-wide')")
            assert str(ids["2330"]) in pg.evaluate("vsGet('inv').wide").split(",")                  # 1.81.9: kept in the book (it was this phone's storage before)
        assert not pg.errs, pg.errs


@pytest.mark.parametrize("width", [390, 1280], ids=["phone", "computer"])
def test_exchange_alerts_cost_and_the_overview_banner(tmp_path, width):
    app = create_app(tmp_path / "b")
    book, c = app.config["book"], app.test_client()
    c.environ_base["HTTP_X_PENNYWORTH"] = "1"
    c.put("/api/settings", json={"onboarded": True, "tips_off": True})
    c.post("/api/accounts", json={"name": "台幣帳", "currency": "TWD", "opening": "100000"})
    c.post("/api/accounts", json={"name": "美元帳", "currency": "USD", "opening": "0"})
    ids = _ids(c)
    c.post("/api/transactions", json={"type": "transfer", "account_id": ids["台幣帳"], "to_account_id": ids["美元帳"], "amount": "3150", "to_amount": "100", "note": "換匯"})
    c.put("/api/rates", json={"rates": {"USD": "32"}})
    with _browser(app, width) as pg:
        _go(pg, "exchange")
        pg.evaluate("S.ex.ccy = 'USD'; renderRoute()")
        pg.wait_for_selector("#view .ex-alerts")
        assert "null" not in pg.locator("#view .ex-alerts").inner_text()                   # (no alerts yet: nothing, not the word null)
        pg.locator("#view .ex-alerts input[name=fx-alert-rate]").fill("31.2")
        pg.locator("#view .ex-alerts button", has_text="新增提醒").click()
        for _ in range(40):
            if c.get("/api/state").get_json()["prefs"]["fx_alerts"]:
                break
            time.sleep(0.15)
        assert c.get("/api/state").get_json()["prefs"]["fx_alerts"] == [{"id": "USD-below-31.2", "ccy": "USD", "dir": "below", "rate": 31.2}]
        pg.wait_for_selector("#view .ex-alert-list li")
        for tries in range(5):       # 1.81.18: the page may be drawn once more after the alert was added (a slow computer: while the box is being filled), which empties the box; fill it again
            pg.locator("#view input[name=rate]").fill("31.3")
            try:
                pg.wait_for_function("() => (document.querySelector('#view .ex-costcmp') || {}).textContent.includes('便宜')", timeout=6000)
                break
            except Exception:
                if tries == 4:
                    raise
        assert "31.5" in pg.locator("#view .ex-costcmp").inner_text()
        # a hit shows on the overview until 知道了
        book.set_bank_rates("Cube Bank", "USD", buy="30.9", sell="31.1", source="web")
        fxalerts.check(book)
        pg.goto(pg.base + "/#/overview")                                                  # (a fresh open: the page from the exchange visit is not reused)
        pg.reload()
        _go(pg, "overview")
        pg.wait_for_selector("#view .banner.fx-hit")
        assert "31.1" in pg.locator("#view .banner.fx-hit").inner_text()
        pg.locator("#view .banner.fx-hit button", has_text="知道了").click()
        pg.wait_for_function("() => !document.querySelector('#view .banner.fx-hit')")
        assert c.get("/api/state").get_json()["fx_alert_hits"] == []
        assert not pg.errs, pg.errs


def test_category_history_dialog(tmp_path):
    app = create_app(tmp_path / "b")
    c = app.test_client()
    c.environ_base["HTTP_X_PENNYWORTH"] = "1"
    c.put("/api/settings", json={"onboarded": True, "tips_off": True})
    c.post("/api/accounts", json={"name": "錢包", "currency": "TWD", "opening": "100000"})
    a = _ids(c)["錢包"]
    t = date.today()
    for k in range(4):
        y, m = (t.year, t.month - k) if t.month - k > 0 else (t.year - 1, t.month - k + 12)
        c.post("/api/transactions", json={"type": "expense", "account_id": a, "amount": str(1234 + k * 1000), "category": "餐飲", "time": f"{y:04d}-{m:02d}-01T12:00"})
    with _browser(app, 390) as pg:
        _go(pg, "categories")
        pg.locator("#view .cm-row[data-cat='餐飲'] .cm-main").click()
        pg.wait_for_selector("dialog[open] .cat-hist-top")
        txt = pg.locator("dialog[open] .cat-hist").inner_text()
        assert "null" not in txt and "平均每月支出" in txt and "." not in pg.locator("dialog[open] .cat-hist-top b").first.inner_text()
        assert pg.locator("dialog[open] .cat-hist-bars .rd-bar").count() == 12
        assert pg.evaluate("[...document.querySelectorAll('dialog[open] .rd-bar-v')].every((e) => e.scrollWidth <= e.clientWidth + 1)")      # the amounts fit
        assert not pg.errs, pg.errs
