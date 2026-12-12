"""1.78.6 — interface fixes and polish: the phone's total parts in two rows, no −0, the exchange currency menu and swap button,
words over a background picture on a soft card, picture edges that fade, chart colours that follow the look, 今天 in the accent
colour, a light "more tabs" hint, empty pages with a button, the category ⋯ menu, a two-column overview on wide screens,
tips that stay closed (kept in the book), 本月 / 今年, a short fade between pages and one set of corner sizes."""
import logging, threading
from datetime import datetime
from pathlib import Path
import pytest
from app.server import create_app
from tests.test_local_163 import _policy
from tests.test_skin_1781 import page  # noqa: F401  (fixture)

STATIC = Path(__file__).resolve().parent.parent / "app" / "static"


def read(n):
    return (STATIC / n).read_text(encoding="utf-8")


@pytest.fixture
def client(tmp_path):
    app = create_app(tmp_path / "api")
    c = app.test_client()
    c.environ_base["HTTP_X_PENNYWORTH"] = "1"
    return c


def test_tips_closed_are_kept_in_the_book(client):
    assert client.get("/api/state").get_json()["prefs"]["hints_done"] == []
    client.put("/api/settings", json={"hints_done": ["swipe"]})
    client.put("/api/settings", json={"hints_done": ["swipe", "pull", "Bad Name!", 7, "x" * 41]})
    assert client.get("/api/state").get_json()["prefs"]["hints_done"] == ["swipe", "pull"]     # a union; odd names left out
    assert client.put("/api/settings", json={"hints_done": {"a": 1}}).status_code == 400


def test_tips_and_the_new_setting_work_offline():
    assert _policy("PUT", "/api/settings", {"hints_done": ["swipe"]}) == "log"
    assert "'hints_done'" in read("app-local.js")


def test_summary_has_this_year(client):
    st = client.get("/api/state").get_json()
    acc = st["accounts"][0]["id"]
    y = datetime.now().year
    client.post("/api/transactions", json={"type": "income", "amount": 1000, "account_id": acc, "category": "salary", "time": f"{y}-01-02T09:00"})
    client.post("/api/transactions", json={"type": "expense", "amount": 300, "account_id": acc, "category": "food", "time": f"{y}-01-03T09:00"})
    client.post("/api/transactions", json={"type": "expense", "amount": 50, "account_id": acc, "category": "food", "time": f"{y - 1}-12-30T09:00"})
    s = client.get("/api/state").get_json()["summary"]
    assert s["year"] == {"label": str(y), "income": 1000.0, "expense": 300.0}


def test_wiring():
    app, skin, css, scss = read("app.js"), read("app-skin.js"), read("style.css"), read("skin.css")
    assert "function emptyState(" in app and "function hintDone(" in app and "function viewEnter(" in app and "HOME_SIDE_BLOCKS" in read("app-home.js")
    assert "function skinPalette(" in skin and "function skinFadeEdges(" in skin and "skinPaletteNow" in app
    assert "cm-more" in read("app-categories.js") and "emptyState(" in read("app-tags.js") and "emptyState(" in read("app-invest.js") and "emptyState(" in read("app-advance.js")
    assert "--r-1: 6px; --r-2: 10px; --r-3: 14px;" in css and "--r-1: 10px; --r-2: 14px; --r-3: 20px;" in scss
    assert "prefers-reduced-motion: reduce) { #view.v-enter { animation: none; }" in css
    assert "toggleParts" not in app


def _until(pg, js, timeout=10000):
    pg.wait_for_function(js, timeout=timeout)


def test_no_minus_zero_and_phone_parts_fit(page):
    pg = page
    pg.goto(pg.base + "/#/overview")
    _until(pg, "() => document.querySelectorAll('.wp-cell').length === 4")
    assert pg.evaluate("[num(-0, 'TWD'), num(-0.004, 'USD'), num(-0.004, 'USD', true), num(-5, 'TWD')]") == ["0", "0.00", "0.00", "−5"]
    assert pg.evaluate("document.querySelectorAll('.wp-cell b')[2].textContent") == "0"           # 總負債 with no debts
    # every part is inside the box (on a phone a 2 × 2 grid; nothing slides out of sight)
    ok = pg.evaluate("""(() => { const box = document.querySelector('.wealth-parts').getBoundingClientRect();
      return [...document.querySelectorAll('.wp-cell')].every((c) => { const r = c.getBoundingClientRect(); return r.left >= box.left - 1 && r.right <= box.right + 1; }); })()""")
    assert ok
    if pg.phone:
        assert pg.evaluate("getComputedStyle(document.querySelector('.wealth-parts')).gridTemplateColumns.split(' ').length") == 2
    assert pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    assert not pg.errs


def test_month_or_year_with_one_tap(page):
    pg = page
    pg.goto(pg.base + "/#/overview")
    _until(pg, "() => !!document.querySelector('.w-month.w-span')")
    assert "月結餘" in pg.inner_text(".w-month")
    pg.click(".w-month")
    _until(pg, "() => document.querySelector('.w-month').textContent.includes('年結餘')")
    assert "今年收入" in pg.inner_text(".worth.top .month") and pg.evaluate("localStorage.getItem('pw_ov_span')") == "year"
    pg.reload()
    _until(pg, "() => !!document.querySelector('.w-month') && document.querySelector('.w-month').textContent.includes('年結餘')")   # remembered
    pg.focus(".w-month"); pg.keyboard.press("Enter")
    _until(pg, "() => document.querySelector('.w-month').textContent.includes('月結餘')")
    assert not pg.errs


def test_exchange_currency_menu_and_swap_button(page):
    pg = page
    pg.goto(pg.base + "/#/exchange")
    _until(pg, "() => !!document.querySelector('.ex-swap') && !!document.querySelector('.ex-ccy-pick')")
    w = pg.evaluate("document.querySelector('.ex-ccy-pick').getBoundingClientRect().width")
    assert w >= 60, w                                         # "USD ⌄", not one squeezed letter
    over = pg.evaluate("""(() => { const s = document.querySelector('.ex-swap').getBoundingClientRect();
      return [...document.querySelectorAll('.ex-box > .hint')].some((n) => { const r = n.getBoundingClientRect(); if (!r.height || !n.textContent) return false;
        return !(r.right < s.left || r.left > s.right || r.bottom <= s.top || r.top >= s.bottom); }); })()""")
    assert not over
    assert pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth")


def test_words_over_a_background_get_a_card_and_the_picture_fades_out(page):
    pg = page
    pg.c.put("/api/settings", json={"skin": {"place": "background", "phone": "background", "bg_fit": "contain"}})
    pg.goto(pg.base + "/#/overview"); pg.reload()
    _until(pg, "() => !!document.querySelector('.worth.top') && document.documentElement.dataset.art === 'background'")
    bg = pg.evaluate("getComputedStyle(document.querySelector('.worth.top')).backgroundColor")
    assert bg not in ("rgba(0, 0, 0, 0)", "transparent"), bg
    # a portrait picture on a wider screen: the mask fades its left and right edges (on a phone it may fill the width and fade top / bottom)
    _until(pg, "() => { const i = document.querySelector('#skin-art img.main-img'); return i && i.naturalWidth && (i.style.maskImage || i.style.webkitMaskImage); }")
    m = pg.evaluate("(() => { const i = document.querySelector('#skin-art img.main-img'); return i.style.maskImage || i.style.webkitMaskImage; })()")
    assert "transparent" in m
    pg.goto(pg.base + "/#/reports")
    _until(pg, "() => !!document.querySelector('.charts')")
    assert pg.evaluate("getComputedStyle(document.querySelector('.charts')).backgroundColor") not in ("rgba(0, 0, 0, 0)", "transparent")
    # 經典 keeps its paper veil and no extra cards
    pg.c.put("/api/settings", json={"skin": {"style": "classic"}})
    pg.goto(pg.base + "/#/overview"); pg.reload()
    _until(pg, "() => document.documentElement.dataset.skin === 'classic' && !!document.querySelector('.worth.top')")
    assert pg.evaluate("getComputedStyle(document.querySelector('.worth.top')).backgroundColor") in ("rgba(0, 0, 0, 0)", "transparent")
    assert not pg.errs


def test_chart_colours_follow_the_look(page):
    pg = page
    pg.goto(pg.base + "/#/reports")
    _until(pg, "() => typeof PALETTE !== 'undefined' && document.documentElement.dataset.skin === 'anime'")
    _until(pg, "() => PALETTE[0] !== '#2E6F95'")                    # 動漫風: soft colours (from the picture's hue once it is known)
    assert pg.evaluate("PALETTE.length") >= 8 and pg.evaluate("PALETTE.every((c) => /^#[0-9a-f]{6}$/i.test(c))")
    pg.c.put("/api/settings", json={"skin": {"style": "classic"}})
    pg.reload()
    _until(pg, "() => document.documentElement.dataset.skin === 'classic' && PALETTE[0] === '#2E6F95'")
    assert not pg.errs


def test_today_and_the_tab_bar_hint_in_the_anime_look(page):
    pg = page
    pg.goto(pg.base + "/#/calendar")
    _until(pg, "() => !!document.querySelector('.cal-cell.today')")
    assert pg.evaluate("getComputedStyle(document.querySelector('.cal-cell.today')).backgroundColor") != "rgb(247, 218, 110)"
    if pg.phone:
        after = pg.evaluate("getComputedStyle(document.querySelector('.side'), '::after').content")
        assert "›" in after
    pg.c.put("/api/settings", json={"skin": {"style": "classic"}})
    pg.reload()
    _until(pg, "() => document.documentElement.dataset.skin === 'classic' && !!document.querySelector('.cal-cell.today')")
    assert pg.evaluate("getComputedStyle(document.querySelector('.cal-cell.today')).backgroundColor") == "rgb(247, 218, 110)"


def test_empty_pages_have_a_picture_and_a_button(page):
    pg = page
    for route, label in (("tags", "到交易頁加標籤"), ("advances", "記一筆代墊")):
        pg.goto(pg.base + f"/#/{route}")
        try:
            _until(pg, f"() => location.hash === '#/{route}' && [...document.querySelectorAll('.empty-rich .empty-act')].some((b) => b.textContent.includes('{label}'))", 20000)
        except Exception:
            raise AssertionError(pg.evaluate("[location.hash, ...[...document.querySelectorAll('.empty')].map((e) => e.className + ':' + e.textContent.slice(0, 60))]"))
        assert label in pg.inner_text(".empty-rich .empty-act") and pg.evaluate("!!document.querySelector('.empty-rich .empty-ico img, .empty-rich .empty-ico .emo')")
    pg.click(".empty-rich .empty-act")                               # 代墊: opens 記一筆
    _until(pg, "() => !!document.querySelector('dialog[open]')")
    assert not pg.errs


def test_category_actions_fold_into_a_menu_on_a_phone(page):
    pg = page
    pg.goto(pg.base + "/#/categories")
    _until(pg, "() => document.querySelectorAll('.cm-row').length > 0")
    vis = lambda sel: pg.evaluate(f"(() => {{ const n = document.querySelector('{sel}'); return !!n && getComputedStyle(n).display !== 'none'; }})()")
    if not pg.phone:
        assert vis(".cm-row .cm-acts") and not vis(".cm-row .cm-more")
        return
    assert not vis(".cm-row .cm-acts") and vis(".cm-row .cm-more")
    h = pg.evaluate("document.querySelector('.cm-row').getBoundingClientRect().height")
    assert h < 80, h                                                  # one line per category
    pg.click(".cm-row .cm-more")
    assert vis(".cm-row.open .cm-acts") and pg.get_attribute(".cm-row .cm-more", "aria-expanded") == "true"
    pg.click(".cm-row.open .cm-acts .btn:has-text('改名')")
    _until(pg, "() => !!document.querySelector('dialog[open]') && !document.querySelector('.cm-row.open')")
    pg.keyboard.press("Escape")
    pg.click(".cm-row .cm-more"); pg.click("h1")                         # a tap elsewhere closes it
    _until(pg, "() => !document.querySelector('.cm-row.open')")
    assert not pg.errs


def test_swipe_tip_counts_the_book(page):
    pg = page
    pg.goto(pg.base + "/#/overview")
    _until(pg, "() => typeof hintDone === 'function' && !!S.st")
    assert pg.evaluate("hintDone('swipe', 'pw_swipe_hint')") is False
    pg.evaluate("markHintDone('swipe', 'pw_swipe_hint')")
    _until(pg, "() => true")
    pg.wait_for_timeout(300)
    assert "swipe" in pg.c.get("/api/state").get_json()["prefs"]["hints_done"]
    pg.evaluate("localStorage.removeItem('pw_swipe_hint')")                   # the browser forgot: the book still knows
    pg.reload()
    _until(pg, "() => typeof hintDone === 'function' && !!S.st")
    assert pg.evaluate("hintDone('swipe', 'pw_swipe_hint')") is True


def test_pages_fade_in_and_corners_are_shared(page):
    pg = page
    pg.goto(pg.base + "/#/overview")
    _until(pg, "() => !!document.querySelector('.worth.top')")
    pg.evaluate("location.hash = '#/calendar'")
    _until(pg, "() => !!document.querySelector('.cal') && document.getElementById('view').classList.contains('v-enter')")
    assert pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--r-2').trim()") == "14px"     # 動漫風
    pg.c.put("/api/settings", json={"skin": {"style": "classic"}})
    pg.reload()
    _until(pg, "() => document.documentElement.dataset.skin === 'classic'")
    assert pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--r-2').trim()") == "10px"


@pytest.mark.parametrize("width,cols", [(1680, 2), (1200, 2), (1100, 1), (390, 1)])      # 1.80.7: two columns from 1180px
def test_overview_columns(tmp_path, width, cols):
    pytest.importorskip("playwright.sync_api")
    from playwright.sync_api import sync_playwright
    from werkzeug.serving import make_server
    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    app = create_app(tmp_path / "b")
    c = app.test_client()
    c.environ_base["HTTP_X_PENNYWORTH"] = "1"
    c.put("/api/settings", json={"onboarded": True, "tips_off": True})
    srv = make_server("127.0.0.1", 0, app, threaded=True)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_context(viewport={"width": width, "height": 900}).new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(f"http://127.0.0.1:{srv.server_port}/#/overview")
            pg.wait_for_function("() => !!document.querySelector('.ov-cols .worth.top')")
            got = pg.evaluate("""(() => { const l = document.querySelector('.ov-left'), r = document.querySelector('.ov-right');
              if (getComputedStyle(l).display === 'contents') return 1;
              return r.children.length && r.getBoundingClientRect().left > l.getBoundingClientRect().right ? 2 : 1; })()""")
            assert got == cols
            if cols == 1:                                             # one column: the blocks in the order chosen in 自訂首頁
                order = pg.evaluate("""[...document.querySelectorAll('.ov-col > *')].filter((n) => n.offsetParent || n.getClientRects().length)
                  .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((n) => +n.style.order)""")
                assert order == sorted(order)
            assert pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            assert not errs
            b.close()
    finally:
        srv.shutdown()
        srv.server_close()


def test_an_emptied_picture_is_not_found_and_never_kept(client, tmp_path):
    """The phone's working copy keeps the pictures' names only. 1.78.4–1.78.5 answered such a picture with an empty image the browser
    kept for a year (the broken-image signs in the user's video): now it is "not found", and nothing tells the browser to keep that."""
    from tests.test_skin_178 import _png, url
    iid = client.post("/api/skin/images", json={"name": "a", "data": url(_png(8, 8, lambda x, y: (200, 80, 120, 255)))}).get_json()["image"]["id"]
    r = client.get(f"/api/skin/images/{iid}")
    assert r.status_code == 200 and r.data and "immutable" in r.headers["Cache-Control"]
    import sqlite3
    db = next((tmp_path / "api").rglob("*.db"))
    con = sqlite3.connect(db); con.execute("UPDATE skin_images SET data = x''"); con.commit(); con.close()
    (db.parent / "media" / iid).unlink()                                     # (1.81.20: the working copy has no media folder either)
    r = client.get(f"/api/skin/images/{iid}")
    assert r.status_code == 404 and "immutable" not in r.headers.get("Cache-Control", "")


def test_new_picture_address_and_empty_copies_thrown_away():
    skin, sw = read("app-skin.js"), read("sw.js")
    assert "?v=2`" in skin and "ignoreSearch: true" in skin and "!blob.size" in skin
    assert "ignoreSearch: true" in sw and "await hit.clone().blob()" in sw and "if (blob.size)" in sw     # (1.79.1: the blob is kept for a video's parts)


def test_a_picture_that_cannot_load_shows_a_quiet_placeholder(page):
    pg = page
    pg.goto(pg.base + "/#/settings")
    _until(pg, "() => typeof skinUrl === 'function' && !!S.st")
    assert pg.evaluate("skinUrl('abc.png')").endswith("?v=2")
    pg.evaluate("""() => { const b = h('button', { class: 'pick', id: 'tst' }, h('img', { src: '/api/skin/images/0123456789abcdef.png?v=2', alt: '' }));
      const d = h('div', { class: 'skin-thumb' }, b); document.body.append(d); }""")
    _until(pg, "() => document.querySelector('#tst').classList.contains('skin-missing')")
    assert pg.evaluate("getComputedStyle(document.querySelector('#tst img')).visibility") == "hidden"
    assert "電腦連線後顯示" in pg.evaluate("getComputedStyle(document.querySelector('#tst'), '::after').content")


def test_pictures_are_listed_by_name(page):
    """The user's gallery showed 073 … 078 and then 022 (upload order): now by name, numbers counted as numbers."""
    pg = page
    from tests.test_skin_178 import _png, url
    for k, n in enumerate(("022", "10", "073", "2", "001")):
        pg.c.post("/api/skin/images", json={"name": n, "data": url(_png(6, 6, lambda x, y, k=k: (k * 40, 30, 90, 255)))})
    pg.goto(pg.base + "/#/settings"); pg.reload()
    _until(pg, "() => typeof skinByName === 'function' && !!S.st")
    assert pg.evaluate("skinByName(S.st.prefs.skin.images).map((im) => im.name)") == ["001", "2", "10", "022", "073", "一號", "二號"]
    from tests.test_skin_178 import _open_skin_settings
    _open_skin_settings(pg)
    _until(pg, "() => document.querySelectorAll('#skin-gallery .skin-thumb').length === 7")
    names = pg.evaluate("[...document.querySelectorAll('#skin-gallery .skin-thumb > span')].map((s) => s.textContent)")
    assert names == ["001", "2", "10", "022", "073", "一號", "二號"]


def test_several_photos_from_a_phone_without_webp(page):
    """Safari on the iPhone cannot make WebP: a photo is sent as JPEG (it was a PNG of several MB), a picture with see-through parts stays PNG;
    several at once go one after another with progress on the button and one message at the end. (The photos are made by the browser
    itself: no imaging library is needed, the user's computer and CI have none.)"""
    pg = page
    import base64
    from tests.test_skin_178 import _png
    pg.goto(pg.base + "/#/overview")
    pg.wait_for_selector("#view h1")
    jpgs = pg.evaluate("""() => [0, 1, 2].map((k) => { const c = document.createElement('canvas'); c.width = 2400; c.height = 3200;
      const g = c.getContext('2d'); g.fillStyle = `rgb(${30 + k * 60}, 90, 160)`; g.fillRect(0, 0, 2400, 3200);
      for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${(i * 37) % 360} 60% 60%)`; g.fillRect((i * 97) % 2400, (i * 53) % 3200, 120, 80); }
      return c.toDataURL('image/jpeg', 0.92).split(',')[1]; })""")
    files = [{"name": f"IMG_66{31 + k}.jpeg", "mimeType": "image/jpeg", "buffer": base64.b64decode(b)} for k, b in enumerate(jpgs)]
    files.append({"name": "sticker.png", "mimeType": "image/png", "buffer": _png(60, 60, lambda x, y: (200, 30, 90, 255 if (x - 30) ** 2 + (y - 30) ** 2 < 400 else 0))})
    pg.add_init_script("""(() => { const o = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function (t, q) { return t === 'image/webp' ? o.call(this, 'image/png') : o.call(this, t, q); }; })()""")
    from tests.test_skin_178 import _open_skin_settings
    pg.reload()                                                          # (the stand-in for Safari's canvas applies from here)
    _open_skin_settings(pg)
    assert pg.evaluate("document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/png')")
    pg.set_input_files("#skin-file", files)
    _until(pg, "() => !!(S.st && S.st.prefs && S.st.prefs.skin) && S.st.prefs.skin.images.length === 6", 30000)
    sk = pg.c.get("/api/state").get_json()["prefs"]["skin"]
    new = [im for im in sk["images"] if im["name"] not in ("一號", "二號")]
    exts = sorted(im["id"].rsplit(".", 1)[1] for im in new)
    assert exts == ["jpg", "jpg", "jpg", "png"], exts
    for im in new:
        if im["id"].endswith(".jpg"):
            assert len(pg.c.get(f"/api/skin/images/{im['id']}").data) < 1_500_000
    _until(pg, "() => document.getElementById('skin-add') && document.getElementById('skin-add').textContent.includes('上傳圖片') && !document.getElementById('skin-add').disabled")
    assert not pg.errs
