"""1.81.20 (使用者 2026-12-13 02:10–02:17: 影片照片以後會越來越多…怎麼減少負擔; A → B, D): the pictures and videos are kept as files in a media
folder beside the book (named by their content's hash), the book keeps only the list. A book that still holds them moves them out when it
opens (each file written and read back before its copy in the book is emptied). 「下載備份檔」 carries them inside the file, or not
(「只備份帳」); the time of the last download is kept in the book. 設定 → 角色圖片 says how much room they take."""
import base64
import hashlib
import sqlite3

from app.book import Book
from app.server import create_app
from tests.test_skin_178 import _png, url

H = {"X-Pennyworth": "1"}


def _pic(k):
    return url(_png(30, 20, lambda x, y, k=k: (10 + 30 * k, 90, 200, 255)))


def _raw(k):
    return base64.b64decode(_pic(k).split(",", 1)[1])


def _rows(db):
    con = sqlite3.connect(db)
    try:
        return {r[0]: r[1] for r in con.execute("SELECT id, LENGTH(data) FROM skin_images")}
    finally:
        con.close()


def test_a_new_picture_is_a_file_beside_the_book_and_the_book_keeps_only_the_list(tmp_path):
    c = create_app(tmp_path / "b").test_client()
    im = c.post("/api/skin/images", json={"name": "一", "data": _pic(1)}, headers=H).get_json()["image"]
    f = tmp_path / "b" / "media" / im["id"]
    assert f.is_file() and f.read_bytes() == _raw(1)
    assert _rows(tmp_path / "b" / "pennyworth.db") == {im["id"]: 0}
    r = c.get(f"/api/skin/images/{im['id']}")
    assert r.status_code == 200 and r.data == _raw(1)
    assert not list((tmp_path / "b" / "media").glob("*.part"))


def test_a_book_that_holds_its_pictures_moves_them_out_when_it_opens(tmp_path):
    d = tmp_path / "b"
    Book(d)                                                                      # an empty book, then pictures put inside it the old way
    db = d / "pennyworth.db"
    con = sqlite3.connect(db)
    ids = []
    for k in range(3):
        data = _raw(k) + bytes(200_000)                                          # (a large tail: the book must get smaller)
        iid = hashlib.sha256(data).hexdigest()[:16] + ".png"
        ids.append((iid, data))
        con.execute("INSERT INTO skin_images(id,data,created_at) VALUES(?,?,?)", (iid, data, "2026-01-01T00:00:00"))
    con.execute("INSERT OR REPLACE INTO settings(key,value) VALUES('ui_skin', ?)",
                ('{"images": [%s]}' % ",".join('{"id": "%s", "name": "%d"}' % (i, n) for n, (i, _) in enumerate(ids)),))
    con.commit(); con.close()
    before = db.stat().st_size
    b = Book(d)
    assert b.media_moved == 3
    assert all(v == 0 for v in _rows(db).values())
    for iid, data in ids:
        assert (d / "media" / iid).read_bytes() == data
        assert b.skin_image(iid)[1] == data
    assert db.stat().st_size < before - 400_000                                  # (VACUUM: the room is given back)
    assert Book(d).media_moved == 0                                              # opened again: nothing left to move
    c = create_app(d).test_client()
    assert [im["id"] for im in c.get("/api/state").get_json()["prefs"]["skin"]["images"]] == [i for i, _ in ids]


def test_a_picture_whose_file_cannot_be_written_stays_inside_the_book(tmp_path, monkeypatch):
    d = tmp_path / "b"
    Book(d)
    db = d / "pennyworth.db"
    data = _raw(4)
    iid = hashlib.sha256(data).hexdigest()[:16] + ".png"
    con = sqlite3.connect(db)
    con.execute("INSERT INTO skin_images(id,data,created_at) VALUES(?,?,?)", (iid, data, "2026-01-01T00:00:00"))
    con.commit(); con.close()
    def broken(self, i, dt):
        raise OSError("disk full")
    monkeypatch.setattr(Book, "_media_write", broken)
    b = Book(d)
    assert b.media_moved == 0 and _rows(db)[iid] == len(data)                     # nothing lost: still inside, moved next time
    assert b.skin_image(iid)[1] == data
    monkeypatch.undo()
    assert Book(d).media_moved == 1 and _rows(db)[iid] == 0


def test_backups_keep_the_pictures_beside_them_and_a_deleted_one_waits_there(tmp_path):
    d = tmp_path / "b"
    c = create_app(d).test_client()
    a = c.post("/api/skin/images", json={"name": "一", "data": _pic(1)}, headers=H).get_json()["image"]
    b = c.post("/api/skin/images", json={"name": "二", "data": _pic(2)}, headers=H).get_json()["image"]
    assert c.post("/api/backups", headers=H).status_code == 201
    store = d / "backups" / "skin"
    assert (store / a["id"]).read_bytes() == _raw(1) and (store / b["id"]).read_bytes() == _raw(2)
    assert all(v == 0 for v in _rows(next(p for p in (d / "backups").iterdir() if p.suffix == ".db")).values())
    c.delete(f"/api/skin/images/{b['id']}", headers=H)
    assert not (d / "media" / b["id"]).exists() and (store / b["id"]).is_file()      # the backup above still lists it
    name = c.get("/api/backups").get_json()["items"][0]["name"]
    assert c.post("/api/backups/restore", json={"name": name}, headers=H).status_code == 200
    assert (d / "media" / b["id"]).read_bytes() == _raw(2)                       # restored: back in the media folder
    assert c.get(f"/api/skin/images/{b['id']}").data == _raw(2)


def test_the_download_has_the_pictures_inside_or_not_and_is_remembered(tmp_path):
    d = tmp_path / "b"
    c = create_app(d).test_client()
    im = c.post("/api/skin/images", json={"name": "一", "data": _pic(3)}, headers=H).get_json()["image"]
    assert c.get("/api/phone/backup-info").get_json()["last"] is None
    full = c.get("/api/phone/backup", headers=H)
    slim = c.get("/api/phone/backup?pictures=0", headers=H)
    assert "nopics" in slim.headers["Content-Disposition"] and "nopics" not in full.headers["Content-Disposition"]
    (tmp_path / "full.db").write_bytes(full.data); (tmp_path / "slim.db").write_bytes(slim.data)
    assert _rows(tmp_path / "full.db") == {im["id"]: len(_raw(3))} and _rows(tmp_path / "slim.db") == {im["id"]: 0}
    assert not [p for p in (d / "backups").iterdir() if "phonefile" in p.name]     # (the download is the backup: no copy left behind)
    last = c.get("/api/phone/backup-info").get_json()["last"]
    assert last["pictures"] is False and last["at"][:4].isdigit()
    # on another phone: the full file brings its pictures; the small one keeps the list (the pictures say "not here" until a full one comes)
    for kind, has in (("full", True), ("slim", False)):
        c2 = create_app(tmp_path / f"new-{kind}").test_client()
        r = c2.post("/api/phone/restore", data={"file": (open(tmp_path / f"{kind}.db", "rb"), "x.db")}, headers=H, content_type="multipart/form-data")
        assert r.status_code == 200, r.get_json()
        assert [x["id"] for x in c2.get("/api/state").get_json()["prefs"]["skin"]["images"]] == [im["id"]]
        assert (c2.get(f"/api/skin/images/{im['id']}").status_code == 200) is has
        assert ((tmp_path / f"new-{kind}" / "media" / im["id"]).is_file()) is has
        assert all(v == 0 for v in _rows(tmp_path / f"new-{kind}" / "pennyworth.db").values())


def test_how_much_room_the_pictures_take(tmp_path):
    c = create_app(tmp_path / "b").test_client()
    for k in range(3):
        c.post("/api/skin/images", json={"name": f"圖{k}", "data": _pic(k)}, headers=H)
    u = c.get("/api/media-usage").get_json()
    assert u["count"] == 3 and u["bytes"] == sum(len(_raw(k)) for k in range(3)) == u["photo"] and u["motion"] == 0
    assert u["book"] > 0 and len(u["largest"]) == 3 and u["largest"][0]["bytes"] >= u["largest"][-1]["bytes"]


def test_the_settings_page_says_how_much_room_they_take(tmp_path):
    from tests.test_pages_1811 import _browser
    app = create_app(tmp_path / "b")
    c = app.test_client()
    c.put("/api/settings", json={"onboarded": True, "tips_off": True}, headers=H)
    for k in range(3):
        c.post("/api/skin/images", json={"name": f"圖{k}", "data": _pic(k)}, headers=H)
    for w in (390, 1280):
        with _browser(app, w, touch=w < 700) as pg:
            pg.goto(pg.base + "/#/settings/skin")
            pg.wait_for_selector("#skin-usage summary", state="attached", timeout=20000)
            pg.evaluate("document.querySelectorAll('#view .skin-part').forEach((d) => { d.open = true; })")
            pg.wait_for_function("() => /3 張圖片和影片共 \\d+ KB/.test(document.querySelector('#skin-usage summary').textContent)", timeout=10000)
            pg.locator("#skin-usage summary").click()                                     # the whole row opens it
            assert pg.locator("#skin-usage ol li").count() == 3
            pg.locator("#skin-usage ol li button").first.click()                         # a name opens that picture
            pg.wait_for_selector("dialog[open]", timeout=10000)
            assert pg.errs == []
