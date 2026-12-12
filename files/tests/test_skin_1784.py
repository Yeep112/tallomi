"""1.78.4 — backups keep each picture once beside them (not inside every backup file); 輪播清單 for the background and the avatar;
the phone keeps a few pictures for when the computer is away."""
import io, os, sqlite3, zipfile
import pytest
from app.server import create_app
from app.book import Book
from app.autobackup import AutoBackup
from tests.test_skin_178 import url, _png
from tests.test_skin_1781 import page  # noqa: F401  (fixture)

H = {"X-Pennyworth": "1"}


def _noise(k, w=96):
    """A picture that does not compress: random pixels, ~37 KB as PNG."""
    rnd = __import__("random").Random(k)
    return _png(w, w, lambda x, y: (rnd.randrange(256), rnd.randrange(256), rnd.randrange(256), 255))


@pytest.fixture
def setup(tmp_path):
    app = create_app(tmp_path / "b")
    c = app.test_client()
    c.environ_base["HTTP_X_PENNYWORTH"] = "1"
    ids = [c.post("/api/skin/images", json={"name": f"p{k}", "data": url(_noise(k))}).get_json()["image"]["id"] for k in range(8)]
    return app, c, ids, tmp_path / "b"


def _backups(d):
    return sorted(p for p in (d / "backups").iterdir() if p.suffix == ".db")


def test_backups_stay_small_and_each_picture_is_kept_once(setup):
    app, c, ids, d = setup
    pics = sum(len(_noise(k)) for k in range(8))
    for _ in range(3):
        assert c.post("/api/backups").status_code in (200, 201)
    files = [f for f in _backups(d) if "phonefile" not in f.name]
    assert len(files) == 3
    full = len(c.get("/api/phone/backup").data)                                           # 「下載備份檔」: the same book with the pictures inside
    for f in files:
        assert f.stat().st_size < full - pics * 0.8, (f.name, f.stat().st_size, full, pics)   # the pictures are not inside
        con = sqlite3.connect(f); assert con.execute("SELECT COUNT(*) FROM skin_images").fetchone()[0] == 0; con.close()
    store = sorted(p.name for p in (d / "backups" / "skin").iterdir())
    assert store == sorted(ids)                                                           # once each, for all three backups
    # 「下載備份檔」 (for another computer) still has them inside
    data = c.get("/api/phone/backup").data
    p = d / "dl.db"; p.write_bytes(data)
    con = sqlite3.connect(p); assert con.execute("SELECT COUNT(*) FROM skin_images").fetchone()[0] == 8; con.close()


def test_restore_takes_the_pictures_from_beside_the_backups(setup):
    app, c, ids, d = setup
    c.put("/api/settings", json={"skin": {"style": "anime", "image": ids[3], "pages": {"reports": ids[5]}}})
    c.post("/api/backups")
    name = _backups(d)[-1].name
    for i in ids:
        c.delete(f"/api/skin/images/{i}")
    assert c.get("/api/state").get_json()["prefs"]["skin"]["images"] == []
    assert c.post("/api/backups/restore", json={"name": name}).status_code == 200
    sk = c.get("/api/state").get_json()["prefs"]["skin"]
    assert [im["id"] for im in sk["images"]] == ids and sk["image"] == ids[3] and sk["pages"] == {"reports": ids[5]}
    assert c.get(f"/api/skin/images/{ids[5]}").data == _noise(5)


def test_a_picture_no_backup_lists_any_more_is_removed_from_beside_them(setup):
    app, c, ids, d = setup
    c.post("/api/backups")
    c.delete(f"/api/skin/images/{ids[0]}")
    old = [f.name for f in _backups(d)]
    c.delete("/api/backups", json={"names": old})                                          # the backups that still listed it are gone
    c.post("/api/backups")
    store = {p.name for p in (d / "backups" / "skin").iterdir()}
    assert ids[0] not in store and set(ids[1:]) <= store


def test_the_second_copy_gets_its_own_pictures_and_a_restore_can_use_them(setup, tmp_path):
    app, c, ids, d = setup
    second = tmp_path / "second"
    c.put("/api/autobackup", json={"folder": str(second), "enabled": True})
    r = c.post("/api/autobackup/run")
    assert r.status_code == 200, r.get_json()
    dbs = [p for p in second.iterdir() if p.suffix == ".db"]
    assert len(dbs) == 1 and sorted(p.name for p in (second / "skin").iterdir()) == sorted(ids)
    # the pictures beside the main backups are lost; a restore still finds them in the second copy's folder
    for f in (d / "backups" / "skin").iterdir():
        f.unlink()
    name = [b["name"] for b in c.get("/api/backups").get_json()["items"] if "auto" in b["name"]][0]
    for i in ids:
        c.delete(f"/api/skin/images/{i}")
    assert c.post("/api/backups/restore", json={"name": name}).status_code == 200
    assert [im["id"] for im in c.get("/api/state").get_json()["prefs"]["skin"]["images"]] == ids


def test_rotation_lists_are_cleaned(setup):
    app, c, ids, d = setup
    c.put("/api/settings", json={"skin": {"skip_bg": [ids[0], ids[0], "nope", ids[1]], "skip_avatar": [ids[2]]}})
    sk = c.get("/api/state").get_json()["prefs"]["skin"]
    assert sk["skip_bg"] == [ids[0], ids[1]] and sk["skip_avatar"] == [ids[2]]
    c.delete(f"/api/skin/images/{ids[0]}")
    assert c.get("/api/state").get_json()["prefs"]["skin"]["skip_bg"] == [ids[1]]


def test_rotation_never_picks_an_unticked_picture(page):
    pg = page
    pg.goto(pg.base + "/#/overview")
    pg.wait_for_selector("#view h1")
    r = pg.evaluate("""() => {
        const imgs = [...Array(6).keys()].map((k) => ({ id: `i${k}` }));
        const sk = { rotate: 'daily', pages: {}, images: imgs, avatar_too: true, skip_bg: ['i0', 'i1', 'i2'], skip_avatar: ['i3', 'i4'] };
        const bg = new Set(), av = new Set(); let same = 0;
        for (const route of Object.keys(SKIN_PAGE_NAMES)) for (let d = 0; d < 40; d++) {
            const day = new Date(2026, 11, 1 + d, 12), b = skinImageFor(sk, route, day), a = skinAvatarFor(sk, route, b, day);
            bg.add(b); av.add(a); if (a === b) same++;
        }
        const page = { ...sk, rotate: 'page' };
        const pb = new Set(Object.keys(SKIN_PAGE_NAMES).map((r) => skinImageFor(page, r)));
        const allOff = skinImageFor({ ...sk, skip_bg: imgs.map((i) => i.id) }, 'overview', new Date(2026, 11, 3));
        return { bg: [...bg].sort(), av: [...av].sort(), same, pb: [...pb].sort(), allOff };
    }""")
    assert r["bg"] == ["i3", "i4", "i5"] and set(r["pb"]) <= {"i3", "i4", "i5"}
    assert set(r["av"]) <= {"i0", "i1", "i2", "i5"} and r["same"] == 0
    assert r["allOff"] in {f"i{k}" for k in range(6)}                                     # all unticked = all take part
    # the ticks under each thumbnail
    pg.c.put("/api/settings", json={"skin": {"avatar_too": True, "rotate": "daily"}})
    from tests.test_skin_178 import _open_skin_settings
    pg.reload()
    _open_skin_settings(pg)
    pg.get_by_role("checkbox", name="「一號」參與背景輪播").uncheck()
    pg.get_by_role("checkbox", name="「二號」參與頭像輪播").uncheck()
    pg.wait_for_timeout(500)
    sk = pg.c.get("/api/state").get_json()["prefs"]["skin"]
    assert sk["skip_bg"] == [pg.ids[0]] and sk["skip_avatar"] == [pg.ids[1]]
    assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    assert not pg.errs


def test_the_phone_keeps_a_few_pictures_for_when_the_computer_is_away(page):
    pg = page
    if not pg.phone:
        pytest.skip("phones only")
    pg.c.put("/api/settings", json={"skin": {"place": "background", "phone": "background", "rotate": "daily", "avatar_too": True}})
    pg.goto(pg.base + "/#/overview")
    pg.wait_for_selector("#skin-art img.main-img")
    pg.evaluate("localStorage.setItem('pw_local', '1')")                                  # 電腦沒開也能用
    pg.evaluate("skinKeep()")
    pg.wait_for_function("() => JSON.parse(localStorage.getItem('pw_skin_kept') || '[]').length > 0")
    r = pg.evaluate("""async () => { const c = await caches.open('tallomi-skin'), keys = await c.keys();
        return { kept: JSON.parse(localStorage.getItem('pw_skin_kept')), cached: keys.map((k) => decodeURIComponent(k.url.split('/').pop().split('?')[0])).sort(),
                 want: skinWanted(skinNow()) }; }""")
    assert sorted(r["kept"]) == r["cached"] == sorted(r["want"]) and set(r["kept"]) <= set(pg.ids)
    # away (the phone works from its own copy): only kept pictures are drawn
    pg.evaluate("localStorage.setItem('pw_skin_kept', JSON.stringify([skinNow().images[1].id])); LOC.mode = 'local'; skinApply();")
    pg.wait_for_function("(id) => (document.querySelector('#skin-art img.main-img')?.src || '').split('/').pop().split('?')[0] === id", arg=pg.ids[1], timeout=5000)
    pg.evaluate("LOC.mode = 'pc'")
    assert not pg.errs


def test_the_phone_copy_keeps_the_list_but_not_the_pictures(setup):
    app, c, ids, d = setup
    r = c.get("/api/local/snapshot")
    if r.status_code != 200:
        pytest.skip("no phone working copy here")
    p = d / "copy.db"; p.write_bytes(zipfile.ZipFile(io.BytesIO(r.data)).read("pennyworth.db"))
    copy = Book(d / "copy")
    os.replace(p, d / "copy" / "pennyworth.db")
    copy = Book(d / "copy")
    with copy.session() as conn:
        sk = copy.skin(conn)
    assert [im["id"] for im in sk["images"]] == ids                                        # the list survives in the copy
    con = sqlite3.connect(d / "copy" / "pennyworth.db")
    assert con.execute("SELECT COALESCE(SUM(LENGTH(data)), 0) FROM skin_images").fetchone()[0] == 0
    con.close()


def test_older_backups_that_hold_their_pictures_are_slimmed_by_the_next_backup(setup):
    """Backups made by 1.78.2–1.78.3 have the pictures inside; the next backup moves them beside the backups too."""
    app, c, ids, d = setup
    from app import db as dbm
    fat = dbm.make_backup(d / "pennyworth.db", d / "backups", "old")                       # as 1.78.2 made it
    app.config["book"]._pictures_into(fat)                                                 # (1.81.20: the book itself no longer holds them)
    con = sqlite3.connect(fat); assert con.execute("SELECT COUNT(*) FROM skin_images").fetchone()[0] == 8; con.close()
    before = fat.stat().st_size
    c.post("/api/backups")
    con = sqlite3.connect(fat); assert con.execute("SELECT COUNT(*) FROM skin_images").fetchone()[0] == 0; con.close()
    assert fat.stat().st_size < before / 2 and sorted(p.name for p in (d / "backups" / "skin").iterdir()) == sorted(ids)


# ---- 1.78.4: the look and the character pictures can be changed while the computer is away (sent to the computer later) ------------
@pytest.mark.parametrize("method,path,data,want", [
    ("PUT", "/api/settings", {"skin": {"rotate": "daily"}}, "log"),
    ("PUT", "/api/settings", {"skin": {"avatar_image": None}, "ui_color": "#E6E6FA"}, "log"),
    ("POST", "/api/skin/images", {"name": "a", "data": "data:image/png;base64,AA=="}, "log"),
    ("PUT", "/api/skin/images/0123456789abcdef.webp", {"name": "b"}, "log"),
    ("DELETE", "/api/skin/images/0123456789abcdef.png", None, "log"),
    ("DELETE", "/api/skin/images/../x", None, "block"),
])
def test_the_look_and_the_pictures_can_be_changed_while_away(method, path, data, want):
    from tests.test_local_163 import _policy
    assert _policy(method, path, data) == want


def test_a_picture_added_while_away_shows_at_once_and_is_read_from_the_phone(page):
    pg = page
    pg.goto(pg.base + "/#/overview")
    pg.wait_for_selector("#view h1")
    r = pg.evaluate("""async () => {
        const id = 'abcdefabcdefabcd.png', png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
        LOC.mode = 'local';
        await skinKeepNow(id, png);
        const kept = JSON.parse(localStorage.getItem('pw_skin_kept'));
        const blob = await skinBlob(id);                                   // the editor and the soft background read it from the phone
        LOC.mode = 'pc';
        return { kept: kept.includes(id), size: blob.size, type: blob.type };
    }""")
    assert r == {"kept": True, "size": 70, "type": "image/png"}
    assert not pg.errs
