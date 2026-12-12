"""1.81.2 (asked: an iPhone 15 Plus on the 用戶版 — added to the home screen from the website, its book on the phone — showed no avatar).
The 用戶版 keeps its character pictures in its own book, inside the page's program; an <img>/<video> does not go through the page's fetch,
so the picture was asked of the website and never came. The service worker now hands such a request to the page and keeps the answer."""
import base64
import functools
import http.server
import struct
import socketserver
import sys
import threading
import zlib
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import build_phone_site  # noqa: E402

pytestmark = pytest.mark.skipif(not (ROOT / "phone_runtime" / "pyodide" / "pyodide.asm.wasm").exists(),
                                reason="the Pyodide runtime cache is not here (it is downloaded by the build tool)")


def _png(w=40, h=30):
    """A plain 40×30 PNG made with the standard library (the owner's computer may not have Pillow)."""
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    raw = b"".join(b"\x00" + bytes((200, 80, 120)) * w for _ in range(h))
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
    return "data:image/png;base64," + base64.b64encode(png).decode()


def test_the_page_answers_the_service_workers_picture_requests_and_texts_never_keep_pictures():
    sw = (ROOT / "phone" / "phone-sw.js").read_text(encoding="utf-8")
    boot = (ROOT / "phone" / "phone-boot.js").read_text(encoding="utf-8")
    assert "/\\/api\\/(skin\\/images|receipts)\\/[^/]+$/.test(url.pathname)) { e.respondWith(pic(e, url))" in sw      # receipt photos too (never kept)
    assert "'tallomi-phone-skin'" in sw and "k.startsWith('pennyworth-phone-')" in sw        # an update never throws the kept pictures away
    assert "e.data.type !== 'pw-pic'" in boot and "&& !isPic" in boot
    assert "dispatchEvent(new Event('pw-pics-ready'))" in boot
    assert "addEventListener('pw-pics-ready'" in (ROOT / "app" / "static" / "app-skin.js").read_text(encoding="utf-8")


class _Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


@pytest.fixture(scope="module")
def url(tmp_path_factory):
    out = tmp_path_factory.mktemp("psite1812") / "app"
    assert build_phone_site.build(out, scan_profile=False) == 0
    site = out.parent                                                   # served one folder up: the app sits under /app/, as on GitHub Pages

    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = _Server(("127.0.0.1", 0), functools.partial(Q, directory=str(site)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_port}/app/"
    srv.shutdown()
    srv.server_close()


def test_a_picture_uploaded_on_the_phone_shows_in_an_img_and_comes_from_the_kept_copy_next_time(url):
    pytest.importorskip("playwright.sync_api")
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg = ctx.new_page()
        pg.goto(url)
        pg.wait_for_selector(".tile", timeout=120000)
        pg.wait_for_function("() => navigator.serviceWorker.controller !== null", timeout=90000)
        made = pg.evaluate("""async (data) => {
            const r = await fetch('/api/skin/images', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Pennyworth': '1' },
                                                       body: JSON.stringify({ data, name: '頭像測試' }) });
            return { status: r.status, j: await r.json() };
        }""", _png())
        assert made["status"] == 201, made
        iid = made["j"]["image"]["id"]
        show = """(id) => new Promise((res) => { const im = new Image(); im.onload = () => res(im.naturalWidth + 'x' + im.naturalHeight);
                   im.onerror = () => res('error'); im.src = '/api/skin/images/' + encodeURIComponent(id) + '?v=2'; })"""
        assert pg.evaluate(show, iid) == "40x30"                        # 1.81.1 and before: 'error' (asked of the website)
        assert pg.evaluate("(id) => caches.open('tallomi-phone-skin').then((c) => c.match(location.origin + '/api/skin/images/' + id)).then((r) => !!r)", iid)
        # the next opening: shown from the kept copy, before (and without) the page's program
        pg.goto(url, wait_until="commit")
        pg.wait_for_function("() => navigator.serviceWorker.controller !== null", timeout=60000)
        assert pg.evaluate(show, iid) == "40x30"
        assert pg.evaluate(show, "0000000000000000.png") == "error"      # one that is not in the book: no picture, no hang
        # 1.81.20: on the phone too the picture is a file beside the book (its own entry in the phone's storage), not inside the book; it
        # is still there after the program starts again, and the book stays small
        pg.wait_for_selector(".tile", timeout=120000)
        u = pg.evaluate("() => fetch('/api/media-usage').then((r) => r.json())")
        assert u["count"] == 1 and u["photo"] > 0 and u["book"] < 600_000, u
        assert pg.evaluate("(id) => fetch('/api/skin/images/' + id + '?fresh=' + Date.now(), { cache: 'no-store' }).then((r) => r.status)", iid) == 200
        files = pg.evaluate("""() => new Promise((res) => { const q = indexedDB.open('/data'); q.onerror = () => res(['?']);
            q.onsuccess = () => { try { const t = q.result.transaction('FILE_DATA').objectStore('FILE_DATA').getAllKeys(); t.onsuccess = () => res(t.result.map(String)); t.onerror = () => res(['?']); } catch (e) { res(['!' + e]); } }; })""")
        assert any(f.endswith("/media/" + iid) for f in files), files[:20]
        b.close()


PAGES = ["overview", "calendar", "advances", "transactions", "exchange", "invest", "accounts", "reports", "categories", "tags", "settings"]


def test_every_page_and_the_new_answers_work_on_the_phone_version(url):
    """The owner (2026-12-11): every feature has to work on the 用戶版 too — 以後都要記得檢查. Every page opens on the real phone site
    (its own book, the program in the page) with no script error and no stray "null"/"undefined"; the answers added since 1.80.8 come back."""
    pytest.importorskip("playwright.sync_api")
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_context(viewport={"width": 430, "height": 932}, has_touch=True, is_mobile=True).new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(url)
        pg.wait_for_selector(".tile", timeout=120000)
        got = pg.evaluate("""async () => { const out = {}; for (const p of ['/api/upcoming', '/api/forecast/month-end', '/api/reports/week', '/api/reports/year',
            '/api/installments', '/api/cards', '/api/fx/cost', '/api/categories/month', '/api/categories/history?category=' + encodeURIComponent('餐飲'),
            '/api/recurring/suggest', '/api/withdraw-info?account_id=' + (await (await fetch('/api/state')).json()).accounts[0].id, '/api/withdraw-report?year=2036',
            '/api/card-recon?account_id=' + (await (await fetch('/api/state')).json()).accounts[0].id,
            '/api/media-usage', '/api/phone/backup-info']) {      // (1.81.4: 自動找固定扣款, 信用卡對帳; 1.81.18: 提領的手續費; 1.81.20: 圖片佔多少、上次下載備份)
            const r = await fetch(p); out[p] = r.status; } return out; }""")
        assert all(v == 200 for v in got.values()), got
        for r in PAGES:
            pg.goto(url + "#/" + r)
            pg.wait_for_function("(r) => typeof S !== 'undefined' && S.route === r && !!document.querySelector('#view .page-head')", arg=r, timeout=30000)
            pg.wait_for_timeout(600)
            t = pg.evaluate("document.querySelector('#view').innerText")
            assert "null" not in t and "undefined" not in t and "[object" not in t, (r, t[:300])
        assert not errs, errs
        b.close()
