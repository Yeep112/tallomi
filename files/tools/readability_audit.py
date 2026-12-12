"""1.79.0 — with a photo behind the whole page, can every word still be read? Opens every page with a deliberately busy test picture (made
here, no real photo) at phone and computer widths and checks each visible piece of text:
  - it sits on a surface (some element behind it with a mostly opaque background), not straight on the photo — except big titles with a
    soft halo;
  - against that surface, laid over the worst photo (black or white), it has enough contrast (4.5:1, or 3:1 for big or bold text).
python tools/readability_audit.py [--shots DIR]  ->  prints the problems; run() returns them."""
import argparse
import logging
import os
import struct
import sys
import tempfile
import threading
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
H = {"X-Pennyworth": "1"}
WIDTHS = ((390, 844, True), (1280, 860, False))


def busy_png(w=240, h=320):
    """A loud picture: black and white blocks with bright stripes, the hardest case for text on top."""
    rows = []
    for y in range(h):
        row = bytearray([0])
        for x in range(w):
            if ((x // 12) + (y // 12)) % 2:
                px = (255, 255, 255)
            elif (x + y) % 37 < 6:
                px = (240, 60, 120)
            else:
                px = (0, 0, 0)
            row += bytes(px)
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


PROBE = r"""() => {
  const out = [];
  const rgba = (s) => {
    let m = (s || '').match(/rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
    m = (s || '').match(/color\(srgb ([^)]+)\)/);                  // color-mix() comes back as color(srgb r g b / a), 0..1
    if (m) { const p = m[1].split(/[ \/]+/).filter(Boolean).map(Number); return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 }; }
    return null;
  };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const name = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : ''));
  const roots = [document.getElementById('view'), document.querySelector('.side'), document.querySelector('nav.nav, .nav')].filter(Boolean);
  const seen = new Set();
  for (const root of roots) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walk.nextNode())) {
      const t = n.textContent.trim();
      if (!t || t.length < 1) continue;
      const el = n.parentElement;
      if (!el || seen.has(el) || el.closest('dialog, svg, canvas, script, style, [hidden], .sr-only, .skin-avatar, option')) continue;
      seen.add(el);
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if (r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || +cs.opacity === 0 || r.bottom < 0 || r.top > innerHeight * 3) continue;
      let o = el, alpha = 0; const op = [];
      // the surfaces behind the text, nearest first, until the layers are opaque enough (or the page itself is reached)
      let stack = [];
      while (o && o !== document.documentElement) {
        const c = getComputedStyle(o);
        if (+c.opacity < 1) op.push(+c.opacity);
        const bg = rgba(c.backgroundColor);
        if (bg && bg.a > 0) stack.push(bg);
        // a gradient fill (the main buttons, chips) is a solid surface of its own; its text colour was chosen for it
        if (c.backgroundImage && c.backgroundImage.includes('gradient') && !o.matches('body, html')) { stack.push({ img: true, a: 1 }); break; }
        o = o.parentElement;
      }
      // how opaque the surfaces behind the text are together
      let clear = 1; for (const s of stack) clear *= (1 - s.a);
      const cover = 1 - clear;
      const fg = rgba(cs.color); if (!fg) continue;
      const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 600, big = size >= 18.6 || (bold && size >= 14);
      const halo = cs.textShadow && cs.textShadow !== 'none';
      const need = big ? 3 : 4.5;
      if (cover < 0.6) {
        if (!(halo && big)) out.push(['loose', name(el), `${t.slice(0, 18)} (surface ${cover.toFixed(2)}${halo ? ', halo' : ''})`]);
        continue;
      }
      // the surfaces laid over the worst photo: all black and all white
      if (stack.some((x) => x.img)) continue;                     // (on its own gradient: not measured here)
      let worst = 99;
      for (const base of [{ r: 0, g: 0, b: 0, a: 1 }, { r: 255, g: 255, b: 255, a: 1 }]) {
        let bgc = base;
        for (const s of stack.slice().reverse()) if (!s.img) bgc = over(s, bgc);
        worst = Math.min(worst, ratio({ ...fg, a: 1 }, bgc));
      }
      const fade = op.reduce((a, b) => a * b, 1) * fg.a;
      if (op.reduce((a, b) => a * b, 1) < 0.6) continue;            // faded on purpose (the days of the next month in 月曆): not body text
      if (fade < 0.95) worst = 1 + (worst - 1) * fade;
      if (worst < need) out.push(['contrast', name(el), `${t.slice(0, 18)} ${worst.toFixed(2)}<${need}`]);
    }
  }
  return out;
}"""


def run(shots=None, routes=None, log=print, style="anime"):
    os.environ["PENNYWORTH_DATA_DIR"] = tempfile.mkdtemp()
    os.environ["PENNYWORTH_NO_OWNER_PROFILE"] = "1"
    sys.path.insert(0, str(ROOT))
    import base64
    import mobile_audit
    from werkzeug.serving import make_server
    from app import server
    from playwright.sync_api import sync_playwright
    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    app = server.create_app()
    mobile_audit.seed(app)
    c = app.test_client()
    pic = "data:image/png;base64," + base64.b64encode(busy_png()).decode()
    iid = c.post("/api/skin/images", json={"name": "測試用花圖", "data": pic}, headers=H).get_json()["image"]["id"]
    c.put("/api/settings", json={"tips_off": True, "skin": {"style": style, "classic_cards": style == "classic", "image": iid, "place": "background", "phone": "background",
                                                              "petals": False, "opacity": 100, "rotate": "fixed"}}, headers=H)
    srv = make_server("127.0.0.1", 0, app, threaded=True)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_port}/"
    found = []
    if shots:
        Path(shots).mkdir(parents=True, exist_ok=True)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch()
            for w, hgt, phone in WIDTHS:
                ctx = b.new_context(viewport={"width": w, "height": hgt}, has_touch=phone, is_mobile=phone)
                ctx.add_init_script("try { localStorage.setItem('pw_tips_off', '1'); localStorage.setItem('pw_swipe_hint', '1'); } catch (e) {}")
                pg = ctx.new_page()
                for r in routes or mobile_audit.ROUTES:
                    pg.goto(url + "#/" + r)
                    pg.wait_for_function("() => typeof S !== 'undefined' && !!S.st && !!document.querySelector('#view > *') && !!document.querySelector('#skin-art img.main-img')", timeout=20000)
                    pg.wait_for_function("() => typeof skinReadNow === 'undefined' || skinReadNow.measured || !skinReadNow.auto", timeout=10000)
                    pg.wait_for_timeout(500)
                    # 1.81.18: a problem must still be there a moment later (1.81.18's full run, with two suites side by side, once caught
                    # 自訂首頁 while the page head was still being drawn: "surface 0.00", and alone it passed) — a real one stays
                    seen = [tuple(x) for x in pg.evaluate(PROBE)]
                    for _ in range(2):
                        if not seen:
                            break
                        pg.wait_for_timeout(900)
                        again = {(k, e) for k, e, _d in pg.evaluate(PROBE)}
                        seen = [x for x in seen if (x[0], x[1]) in again]
                    for kind, el, det in seen:
                        found.append((w, r, kind, el, det))
                    if shots:
                        pg.screenshot(path=str(Path(shots) / f"{r}-{w}.png"))
                ctx.close()
            b.close()
    finally:
        srv.shutdown()
        srv.server_close()
    return found


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots")
    ap.add_argument("--routes", nargs="*")
    ap.add_argument("--style", default="anime", choices=["anime", "classic"])
    a = ap.parse_args()
    f = run(a.shots, a.routes, style=a.style)
    for x in f:
        print(*x)
    print(len(f), "problems")


if __name__ == "__main__":
    main()
