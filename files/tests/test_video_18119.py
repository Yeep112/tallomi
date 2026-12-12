"""1.81.19 (使用者 2026-12-13 01:47, a screen recording and a screenshot):
- 「影片長度我只有 2 秒，為什麼放到頭像變成 10 秒？」: a phone that does not say when a video ended (and cannot tell its length beforehand,
  so 10 s was asked for) recorded the 2 seconds into a 10-second file. The recording now ends when the video stops moving or goes back to its
  start, and a video already made too long loops at the length kept with it (dur) instead of standing still to the end of the file.
- 「有數個影片沒有顯示縮圖」: two videos made from the same file have the same still picture, and the picture box used one <img> for both,
  so the first tile was left empty. Each tile has its own now."""
import base64

from tests.shots import shot
from tests.test_skin_178 import _open_skin_settings
from tests.test_skin_1781 import page  # noqa: F401  (fixture: phone and computer)
from tests.test_video_1791 import FAKE_MP4, POSTER, _make_webm

NO_ENDED = """() => {                         // the video being made never says it ended (as on those phones)
  const v = document.querySelector('dialog[open] video.skv-crop-vid');
  const add = v.addEventListener.bind(v);
  v.addEventListener = (t, ...a) => { if (t === 'ended') return undefined; return add(t, ...a); };
  Object.defineProperty(v, 'ended', { get() { return false; } });
  Object.defineProperty(v, 'onended', { set() {}, get() { return null; } });
  v.addEventListener('ended', (e) => e.stopImmediatePropagation());
  add('ended', (e) => e.stopImmediatePropagation(), true);
  return !!v;
}"""


def test_two_videos_with_the_same_still_picture_both_show_it(page):
    pg = page
    c = pg.c
    a = c.post("/api/skin/images", json={"name": "同一支 A", "data": "data:video/mp4;base64," + base64.b64encode(FAKE_MP4).decode(), "poster": POSTER, "dur": 2}).get_json()["image"]
    b = c.post("/api/skin/images", json={"name": "同一支 B", "data": "data:video/mp4;base64," + base64.b64encode(FAKE_MP4 + b"x").decode(), "poster": POSTER, "dur": 2}).get_json()["image"]
    assert a["poster"] == b["poster"] and a["id"] != b["id"]
    _open_skin_settings(pg)
    pg.evaluate("document.querySelector('#skin-gallery .skin-thumb').scrollIntoView({ block: 'center' })")
    pg.wait_for_function("""(ids) => ids.every((id) => { const i = document.querySelector(`#skin-gallery .skin-thumb[data-id="${id}"] img`); return i && i.naturalWidth > 0; })""",
                         arg=[a["id"], b["id"]], timeout=20000)
    imgs = pg.evaluate("(ids) => ids.map((id) => document.querySelector(`#skin-gallery .skin-thumb[data-id=\"${id}\"] img`))", [a["id"], b["id"]])
    assert len(imgs) == 2
    assert pg.evaluate("(ids) => document.querySelector(`#skin-gallery .skin-thumb[data-id=\"${ids[0]}\"] img`) !== document.querySelector(`#skin-gallery .skin-thumb[data-id=\"${ids[1]}\"] img`)", [a["id"], b["id"]])
    pg.evaluate("() => renderRoute()")                                                  # drawn again: still both
    _open_skin_settings(pg)
    pg.wait_for_function("""(ids) => ids.every((id) => { const i = document.querySelector(`#skin-gallery .skin-thumb[data-id="${id}"] img`); return i && i.naturalWidth > 0; })""",
                         arg=[a["id"], b["id"]], timeout=20000)
    pg.locator(f"#skin-gallery .skin-thumb[data-id='{a['id']}']").screenshot(path=shot(f"video_same_poster_{'phone' if pg.phone else 'pc'}.png"))
    assert pg.errs == []


def test_a_short_video_on_a_phone_that_does_not_say_it_ended_is_not_made_ten_seconds_long(page):
    pg = page
    _open_skin_settings(pg)
    webm = _make_webm(pg, seconds=2.0)                    # (a browser-made WebM: its length is unknown until it has played, like those phones)
    pg.set_input_files("#skin-file", [{"name": "短片.webm", "mimeType": "video/webm", "buffer": webm}])
    dlg = pg.locator("dialog[open]").filter(has_text="頭像影片：短片.webm")
    dlg.wait_for()
    dlg.locator("text=拖曳影片把臉放在圈圈中間").wait_for(timeout=15000)
    assert pg.evaluate(NO_ENDED)
    t0 = pg.evaluate("performance.now()")
    dlg.get_by_role("button", name="轉成頭像影片").click()
    pg.wait_for_function("() => (S.st.prefs.skin.images || []).some((im) => im.kind === 'video')", timeout=30000)
    took = (pg.evaluate("performance.now()") - t0) / 1000
    im = next(x for x in pg.c.get("/api/state").get_json()["prefs"]["skin"]["images"] if x.get("kind") == "video")
    assert 1.2 <= im["dur"] <= 3.2, im                                                      # the length it really has, not 10
    assert took < 9, took                                                                   # (before: it waited for the 10 s it had asked for, and then 4 s more)
    # the recorded file itself is as long as the video, not 10 s
    length = pg.evaluate("""(id) => new Promise((ok) => { const v = document.createElement('video'); v.muted = true; v.preload = 'auto';
      v.onloadedmetadata = () => { if (Number.isFinite(v.duration)) return ok(v.duration); v.currentTime = 1e7; v.ondurationchange = () => Number.isFinite(v.duration) && ok(v.duration); };
      v.onerror = () => ok(-1); setTimeout(() => ok(Number.isFinite(v.duration) ? v.duration : -2), 8000); v.src = skinUrl(id); })""", im["id"])
    assert length == -1 or 0.8 <= length <= 4.5, length                                    # (-1: this browser cannot open the MP4 it made; the time above covers it)
    assert pg.errs == []


def test_a_video_made_too_long_before_loops_at_its_real_length(page):
    pg = page
    _open_skin_settings(pg)
    webm = base64.b64encode(_make_webm(pg, seconds=3.0)).decode()
    top = pg.evaluate("""(b64) => new Promise((ok) => {
      const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; document.body.append(v);
      v.dataset.dur = '1'; skinDurGuard(v);                                      // kept with it: 1 s; the file plays 3 s
      let most = 0; v.addEventListener('timeupdate', () => { most = Math.max(most, v.currentTime); });
      v.src = URL.createObjectURL(new Blob([buf], { type: 'video/webm' }));
      v.onloadeddata = async () => {
        if (!Number.isFinite(v.duration)) { v.currentTime = 1e7; await new Promise((k) => { v.ondurationchange = () => Number.isFinite(v.duration) && k(); setTimeout(k, 3000); }); v.currentTime = 0; }
        v.play(); setTimeout(() => { v.pause(); const r = [most, v.duration]; v.remove(); ok(r); }, 3500); };
    })""", webm)
    most, full = top
    assert full > 2.5, full
    assert most < 1.7, top                                                                  # back to the start at about 1 s, every time
    assert pg.errs == []


def test_the_avatar_takes_the_videos_by_default_and_photos_only_when_ticked(page):
    """(使用者 01:55：頭像的功能預設只放所有的影片，沒有影片再選擇照片，當然要保留可以手動增加圖片)"""
    pg = page
    c = pg.c
    _open_skin_settings(pg)
    r = pg.evaluate("""() => {
      const P = (i) => ({ id: 'p' + i + '.png' }), V = (i) => ({ id: 'v' + i + '.mp4', kind: 'video', poster: 'v' + i + '.jpg' });
      const ids = (sk) => skinAvatarPool(sk).map((im) => im.id).join(',');
      return [ids({ images: [P(1), P(2)] }),                                        // no videos: every photo
              ids({ images: [P(1), V(1), P(2), V(2)] }),                            // videos: those only
              ids({ images: [P(1), V(1), P(2), V(2)], avatar_add: ['p2.png'] }),    // and a photo ticked by hand
              ids({ images: [P(1), V(1), V(2)], skip_avatar: ['v1.mp4'] }),         // a video unticked
              ids({ images: [P(1), V(1)], skip_avatar: ['v1.mp4'] }),               // nothing left: the videos again
              ids({ images: [P(1), P(2)], skip_avatar: ['p1.png'] })];
    }""")
    assert r == ["p1.png,p2.png", "v1.mp4,v2.mp4", "v1.mp4,p2.png,v2.mp4", "v2.mp4", "v1.mp4", "p2.png"], r
    v = c.post("/api/skin/images", json={"name": "影片一", "data": "data:video/mp4;base64," + base64.b64encode(FAKE_MP4).decode(), "poster": POSTER, "dur": 2}).get_json()["image"]
    c.put("/api/settings", json={"skin": {"avatar_too": True, "place": "background", "phone": "background", "rotate": "daily"}})
    pg.reload()
    _open_skin_settings(pg)
    box = lambda iid: pg.locator(f"#skin-gallery .skin-thumb[data-id='{iid}'] .skin-pool label", has_text="頭像").locator("input")
    box(v["id"]).wait_for(state="attached")
    assert box(v["id"]).is_checked() and not box(pg.ids[0]).is_checked() and not box(pg.ids[1]).is_checked()
    assert "影片和動圖 1、手動加的照片 0" in pg.locator(".skin-poolrow", has_text="頭像輪播").inner_text()
    box(pg.ids[1]).check()                                                            # a photo added by hand
    pg.wait_for_function("(id) => (S.st.prefs.skin.avatar_add || []).includes(id)", arg=pg.ids[1])
    pg.wait_for_timeout(300)
    sk = c.get("/api/state").get_json()["prefs"]["skin"]
    assert sk["avatar_add"] == [pg.ids[1]] and pg.ids[1] not in sk["skip_avatar"]
    assert sorted(pg.evaluate("() => skinAvatarPool(S.st.prefs.skin).map((im) => im.id)")) == sorted([v["id"], pg.ids[1]])
    pg.locator(".skin-poolrow", has_text="頭像輪播").get_by_role("button", name="只放影片").click()     # back to the videos only
    pg.wait_for_function("() => !(S.st.prefs.skin.avatar_add || []).length")
    assert not box(pg.ids[1]).is_checked()
    assert pg.errs == []
