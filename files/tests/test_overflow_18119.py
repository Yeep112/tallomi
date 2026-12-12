"""1.81.19 (使用者 2026-12-13 01:38, a recording of 報表: 「有些許會被蓋住…檢查一下軟體中是否因為排版問題有這種被蓋住的功能，都用同樣的方式讓我
左右滑或上下滑就可以看到所有功能」): on a phone every page — and every view a page's segmented buttons switch to (報表's eight kinds and their
options, 帳戶餘額's ranges…) — keeps everything reachable:
  - nothing sticks out past the screen's edge unless it is inside a box that scrolls sideways (then it can be swiped into view),
  - nothing is cut off by a box that hides what does not fit,
  - scrolled to the end, nothing with text or a button is left under the round ＋ or 🖼 buttons (the page has room to scroll it clear),
  - a box that scrolls sideways fades at the side where more is hidden (sx-l / sx-r), so it reads as "swipe for more"."""
import sys
from pathlib import Path

import pytest

from tests.test_pages_1811 import _browser

ROOT = Path(__file__).resolve().parents[1]
ROUTES = ["overview", "calendar", "advances", "transactions", "exchange", "invest", "accounts", "reports", "categories", "tags", "settings"]
DANGER = ("刪除", "清除", "重置", "結束", "登出", "鎖定", "歸零", "還原", "關閉", "解除", "移除", "匯出", "下載")
EDGES = r"""()=>{const out=[];const vw=document.documentElement.clientWidth;
const sc=(e)=>{for(let p=e.parentElement;p;p=p.parentElement){const s=getComputedStyle(p);if(/(auto|scroll)/.test(s.overflowX)&&p.scrollWidth>p.clientWidth+1)return true}return false};
const lab=(e)=>e.tagName+'.'+(typeof e.className==='string'?e.className.split(' ').slice(0,2).join('.'):'')+' '+(e.innerText||'').slice(0,20).replace(/\s+/g,' ');
for(const e of document.querySelectorAll('#view *')){const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;if(e.closest('svg')&&e.tagName!=='svg')continue;
 const s=getComputedStyle(e);if(s.position==='fixed'||s.visibility==='hidden')continue;
 if((r.right>vw+1||r.left<-1)&&!sc(e)){out.push('OUT '+lab(e)+' '+Math.round(r.left)+'..'+Math.round(r.right));continue}
 for(let p=e.parentElement;p&&p.id!=='view';p=p.parentElement){const ps=getComputedStyle(p);if(/(hidden|clip)/.test(ps.overflowX)&&ps.textOverflow!=='ellipsis'){const pr=p.getBoundingClientRect();if((r.right>pr.right+2||r.left<pr.left-2)&&!sc(e)&&p.clientWidth>2)out.push('CLIP '+lab(e)+' in '+lab(p));break}}}
// bottom: can the last things scroll clear of the floating buttons?
const fl=[...document.querySelectorAll('body > .fab, .peek-btn, .bg-peek, [class*=peek]')].filter(b=>{const s=getComputedStyle(b);return s.position==='fixed'&&b.getBoundingClientRect().width>0});
return {out, fl: fl.map(b=>b.className)}}"""
UNDER = r"""()=>{const sc=document.scrollingElement;const out=[];
const fixed=[...document.querySelectorAll('body *')].filter(b=>{const s=getComputedStyle(b);const r=b.getBoundingClientRect();return s.position==='fixed'&&r.width>20&&r.width<120&&r.height<120&&r.bottom<innerHeight-60&&!b.closest('nav,.nav,.tabbar')&&s.visibility!=='hidden'&&s.display!=='none'&&s.opacity!=='0'});
const els=[...document.querySelectorAll('#view button, #view a, #view input, #view select, #view .num, #view td, #view li, #view .lg-row')];
const vr=(e)=>{let r=e.getBoundingClientRect();let L=r.left,T=r.top,R=r.right,B=r.bottom;for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);if(s.overflowX!=='visible'||s.overflowY!=='visible'){const q=p.getBoundingClientRect();L=Math.max(L,q.left);T=Math.max(T,q.top);R=Math.min(R,q.right);B=Math.min(B,q.bottom)}}return {left:L,top:T,right:R,bottom:B,width:R-L,height:B-T}};
for(const e of els){const r=vr(e);if(r.width<=1||r.height<=1)continue;if(!/^(BUTTON|A|INPUT|SELECT)$/.test(e.tagName)&&!(e.innerText||'').trim())continue;for(const f of fixed){const q=f.getBoundingClientRect();if(r.left<q.right&&r.right>q.left&&r.top<q.bottom&&r.bottom>q.top)out.push('UNDER '+(f.className||f.tagName)+': '+e.tagName+' '+(e.innerText||e.value||'').slice(0,18).replace(/\s+/g,' '))}}
return out}"""


def _book(tmp_path, monkeypatch):
    monkeypatch.setenv("PENNYWORTH_NO_OWNER_PROFILE", "1")
    sys.path.insert(0, str(ROOT / "tools"))
    import mobile_audit
    from app.server import create_app
    app = create_app(tmp_path / "b")
    mobile_audit.seed(app)
    return app


def _check(pg, where, found):
    d = pg.evaluate(EDGES)
    found += [f"{where}: {o}" for o in d["out"]]
    pg.evaluate("() => scrollTo(0, 1e7)"); pg.wait_for_timeout(350)
    pg.evaluate("() => scrollTo(0, 1e7)"); pg.wait_for_timeout(250)       # (sections drawn only once in sight: the end moves once they are)
    found += [f"{where}: {o}" for o in pg.evaluate(UNDER)]
    pg.evaluate("() => scrollTo(0, 0)")


def _segs(pg):
    return list(dict.fromkeys(t.strip() for t in pg.locator("#view .seg button").all_inner_texts()))


@pytest.mark.parametrize("width", [390, 360])
def test_every_page_and_view_keeps_everything_reachable_on_a_phone(tmp_path, monkeypatch, width):
    app = _book(tmp_path, monkeypatch)
    found = []
    routes = ROUTES if width == 390 else ["reports", "invest", "overview"]
    with _browser(app, width, touch=True) as pg:
        for rt in routes:
            pg.goto(pg.base + "/#/" + rt)
            pg.wait_for_function("(r) => S.route === r && !!document.querySelector('#view .page-head')", arg=rt, timeout=20000)
            pg.wait_for_timeout(600)
            _check(pg, rt, found)
            first = _segs(pg)
            for nm in first[:24]:
                if not nm or any(x in nm for x in DANGER):
                    continue
                b = pg.locator("#view .seg button", has_text=nm).first
                if not b.is_visible():
                    continue
                b.click(); pg.wait_for_timeout(500)
                _check(pg, f"{rt} > {nm}", found)
                for nm2 in _segs(pg)[:20]:
                    if nm2 in first or not nm2 or any(x in nm2 for x in DANGER):
                        continue
                    b2 = pg.locator("#view .seg button", has_text=nm2).first
                    if not b2.is_visible():
                        continue
                    b2.click(); pg.wait_for_timeout(350)
                    _check(pg, f"{rt} > {nm} > {nm2}", found)
        assert pg.errs == []
    assert not sorted(set(found)), "\n".join(sorted(set(found)))


def test_a_box_that_scrolls_sideways_shows_which_side_has_more(tmp_path, monkeypatch):
    app = _book(tmp_path, monkeypatch)
    with _browser(app, 390, touch=True) as pg:
        pg.goto(pg.base + "/#/reports")
        pg.wait_for_function("() => S.route === 'reports' && !!document.querySelector('#view .seg.rp-kinds')")
        strip = pg.locator("#view .seg.rp-kinds")
        pg.wait_for_function("() => document.querySelector('#view .seg.rp-kinds').classList.contains('sx-r')", timeout=5000)
        assert "sx-l" not in strip.get_attribute("class")                                  # at the start: more to the right only
        assert pg.evaluate("() => getComputedStyle(document.querySelector('#view .seg.rp-kinds')).maskImage") != "none"
        strip.evaluate("(e) => { e.scrollLeft = 60; }")
        pg.wait_for_function("() => document.querySelector('#view .seg.rp-kinds').classList.contains('sx-l')", timeout=3000)
        strip.evaluate("(e) => { e.scrollLeft = e.scrollWidth; }")
        pg.wait_for_function("() => { const c = document.querySelector('#view .seg.rp-kinds').classList; return c.contains('sx-l') && !c.contains('sx-r'); }", timeout=3000)
        pg.locator("#view .seg.rp-kinds button", has_text="投資占比").click()                # drawn again: still marked
        pg.wait_for_timeout(400)
        assert "sx-" in (pg.locator("#view .seg.rp-kinds").get_attribute("class") or "")
        # on a wide screen the strip has room: no fade
        pg.set_viewport_size({"width": 1400, "height": 900})
        pg.wait_for_function("() => { const c = document.querySelector('#view .seg.rp-kinds').classList; return !c.contains('sx-l') && !c.contains('sx-r'); }", timeout=3000)
        assert pg.errs == []
