"""1.80.1 背景輪播：只勾這幾張 (the owner's recording, "沒作用的樣子"): a background is always a photo, so its list shows and counts the photos only
(with the videos in it, 「照片」 then 全選這裡的 looked like it did nothing); 只選這裡的 keeps exactly what is shown (影片／動圖 then 只選這裡的 = the
avatar plays only videos); what the background list said about videos is left as it was."""
from tests.shots import shot  # noqa: E402
import base64

from tests.test_skin_178 import _open_skin_settings
from tests.test_skin_1781 import page  # noqa: F401  (two photos: 一號, 二號)
from tests.test_video_1791 import FAKE_MP4, POSTER


def test_the_background_list_is_photos_only_and_only_shown_keeps_what_is_shown(page):
    pg = page
    vids = [pg.c.post("/api/skin/images", json={"name": f"影{k}", "data": "data:video/mp4;base64," + base64.b64encode(FAKE_MP4 + bytes([k]) * 50).decode(), "poster": POSTER,
                                                "dur": 2.0}).get_json()["image"]["id"] for k in range(2)]
    pg.c.put("/api/settings", json={"skin": {"avatar_too": True, "rotate": "daily", "skip_bg": [vids[0]]}})
    pg.goto(pg.base + "/#/overview"); pg.reload()
    _open_skin_settings(pg)
    bar = pg.locator("#skin-poolbar")
    assert "背景輪播：2 / 2 張" in bar.locator(".skin-poolrow").nth(0).inner_text()       # (photos only: the videos are not counted)
    assert "頭像輪播：2 / 4 張" in bar.locator(".skin-poolrow").nth(1).inner_text()      # (1.81.19: by default the avatar takes the videos only)
    # the background's list: two photos, no 照片／影片 tabs, says why
    bar.locator(".skin-poolrow").nth(0).get_by_role("button", name="只勾這幾張…").click()
    dlg = pg.locator("dialog.skin-pickdlg")
    assert dlg.locator(".skin-pick").count() == 2 and dlg.locator(".skin-kinds").count() == 0
    assert "已勾 2 / 2 張" in dlg.inner_text() and "背景只用照片" in dlg.inner_text()
    dlg.get_by_role("button", name="一號").click()
    dlg.get_by_role("button", name="套用").click()
    dlg.wait_for(state="detached")
    pg.wait_for_timeout(400)
    sk = pg.c.get("/api/state").get_json()["prefs"]["skin"]
    assert sorted(sk["skip_bg"]) == sorted([pg.ids[0], vids[0]])                         # 一號 out; the old word on 影0 kept
    # the avatar's list: 影片／動圖, then 只選這裡的
    bar.locator(".skin-poolrow").nth(1).get_by_role("button", name="只勾這幾張…").click()
    dlg = pg.locator("dialog.skin-pickdlg")
    assert "已勾 2 / 4 張" in dlg.inner_text()                                            # (1.81.19: the videos, as by default)
    dlg.get_by_role("button", name="全選這裡的").click()
    assert "已勾 4 / 4 張" in dlg.inner_text()
    dlg.locator(".skin-kind", has_text="影片／動圖").click()
    dlg.get_by_role("button", name="只選這裡的").click()
    assert "已勾 2 / 4 張" in dlg.inner_text()
    srcs = dlg.locator(".skin-pick img").evaluate_all("(l) => l.map((i) => i.getAttribute('src'))")
    assert srcs and not any(".mp4" in x for x in srcs), srcs                            # still pictures, not the video files
    assert dlg.locator(".skin-pick-play").count() == 2
    pg.screenshot(path=shot(f"pool_{'phone' if pg.phone else 'computer'}.png"))
    dlg.get_by_role("button", name="套用").click()
    dlg.wait_for(state="detached")
    pg.wait_for_timeout(400)
    sk = pg.c.get("/api/state").get_json()["prefs"]["skin"]
    assert sorted(sk["skip_avatar"]) == sorted(pg.ids)                                   # the avatar plays only the videos
    assert "頭像輪播：2 / 4 張" in bar.locator(".skin-poolrow").nth(1).inner_text()
    assert not pg.errs, pg.errs
