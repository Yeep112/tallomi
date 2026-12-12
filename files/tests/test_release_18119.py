"""1.81.19 (asked 2026-12-13 01:05–01:07): the categories without a colour of their own take the colours in order (no repeats among the first 20),
and the phone version says so when its storage is 80% full and offers the backup."""
from tests.test_pages_1811 import _browser, _go, _ids
from tests.test_pages_1814 import _app

DAY = 864e5


def test_categories_without_a_colour_take_the_colours_in_order_and_do_not_repeat(tmp_path):
    app, c = _app(tmp_path)
    c.post("/api/accounts", json={"name": "現金", "currency": "TWD", "opening": "5000"})
    cash = _ids(c)["現金"]
    names = [f"類別{i:02d}" for i in range(14)]
    for n in names:
        assert c.post("/api/categories", json={"name": n, "kind": "expense"}).status_code in (200, 201)
    c.put("/api/category-icons", json={"category": "類別03", "icon": "🚌", "color": "#123456"})            # one has its own colour
    with _browser(app, 1280) as pg:
        _go(pg, "reports")
        got = pg.evaluate("(names) => ({ a: colorsFor(names.map((label) => ({ label }))), b: colorsFor(names.slice().reverse().map((label) => ({ label }))), t: colorsFor(names.map((label) => ({ label })), false) })", names)
        a, b, t = got["a"], got["b"], got["t"]
        assert a[3].lower() == "#123456"                                                                   # its own colour
        mine = [x.lower() for i, x in enumerate(a) if i != 3]
        assert len(set(mine)) == len(mine) == 13                                                           # 13 uncoloured ones, 13 different colours
        assert [x.lower() for x in reversed(b)] == [x.lower() for x in a]                                  # the same colour whatever the order of the chart
        assert len({x.lower() for x in t}) == 14                                                           # notes and tags: in the order of the chart
        assert pg.evaluate("() => PALETTE.length + PALETTE_MORE.length") >= 20
        assert pg.evaluate("() => groupColor('其他')") == pg.evaluate("() => OTHER_COLOR")
    assert pg.errs == []


def _storage(pg, used, quota, **keys):
    pg.evaluate("""([used, quota, keys, day]) => { window.PW_PHONE = true;
      Object.defineProperty(navigator, 'storage', { value: { estimate: async () => ({ usage: used, quota }), persist: async () => true, persisted: async () => true }, configurable: true });
      for (const k of ['pw_stor_ack', 'pw_stor_snooze', 'pw_backup_first', 'pw_backup_at', 'pw_backup_snooze']) localStorage.removeItem(k);
      localStorage.setItem('pw_backup_first', String(Date.now())); localStorage.setItem('pw_backup_at', String(Date.now()));          // (the old-backup reminder is not the one tested here)
      for (const [k, v] of Object.entries(keys)) localStorage.setItem(k, typeof v === 'number' && k.endsWith('snooze') ? String(Date.now() + v * day) : String(v));
      return renderRoute(); }""", [used, quota, keys, DAY])
    pg.wait_for_function("() => !document.querySelector('#view.loading')", timeout=10000)
    pg.wait_for_timeout(300)


def test_the_phone_version_asks_for_a_backup_when_the_storage_is_80_percent_full(tmp_path):
    app, c = _app(tmp_path)
    c.post("/api/accounts", json={"name": "現金", "currency": "TWD", "opening": "1000"})
    mb = 1048576
    with _browser(app, 390, touch=True) as pg:
        _go(pg, "overview")
        n = lambda: pg.locator("#view .storage-full").count()
        _storage(pg, 70 * mb, 100 * mb)
        assert n() == 0                                                                                    # 70%: nothing yet
        _storage(pg, 80 * mb, 100 * mb)
        assert n() == 1 and "用了 80%" in pg.locator("#view .storage-full").inner_text()                   # 80%: asked
        pg.locator("#view .storage-full button[name=storage-later]").click()                               # 晚點: three days
        assert n() == 0
        left = int(pg.evaluate("localStorage.getItem('pw_stor_snooze')")) - pg.evaluate("Date.now()")
        assert 2.9 * DAY < left <= 3 * DAY
        pg.evaluate("renderRoute()")
        pg.wait_for_timeout(500)
        assert n() == 0
        _storage(pg, 85 * mb, 100 * mb, pw_stor_snooze=-1)                                                 # the three days are over
        assert n() == 1
        with pg.expect_download(timeout=15000) as dl:
            pg.locator("#view .storage-full button[name=storage-backup-now]").click()
        assert dl.value.suggested_filename.endswith(".db")
        pg.wait_for_function("() => !document.querySelector('#view .storage-full')", timeout=10000)
        pg.evaluate("renderRoute()")
        pg.wait_for_timeout(500)
        assert n() == 0                                                                                    # backed up at 85%: quiet at 87%
        pg.evaluate("() => { navigator.storage.estimate = async () => ({ usage: 87 * 1048576, quota: 100 * 1048576 }); return renderRoute(); }")
        pg.wait_for_timeout(500)
        assert n() == 0
        pg.evaluate("() => { navigator.storage.estimate = async () => ({ usage: 91 * 1048576, quota: 100 * 1048576 }); return renderRoute(); }")
        pg.wait_for_timeout(500)
        assert n() == 1                                                                                    # five points higher: asked again
        pg.evaluate("() => { window.PW_PHONE = false; return renderRoute(); }")                            # not the phone version (the computer's own page): never
        pg.wait_for_timeout(500)
        assert n() == 0
    assert pg.errs == []


def test_the_search_box_on_a_computer_has_an_info_button_with_examples(tmp_path):
    from tests.shots import shot
    app, c = _app(tmp_path)
    c.post("/api/accounts", json={"name": "現金", "currency": "TWD", "opening": "1000"})
    with _browser(app, 1280) as pg:
        _go(pg, "transactions")
        btn = pg.locator(".filters .tx-q-info")
        btn.wait_for(timeout=10000)
        assert pg.locator(".filters .tx-q-ex").is_hidden()
        btn.click()
        pg.locator(".filters .tx-q-ex").wait_for(state="visible")
        assert ">500" in pg.locator(".filters .tx-q-ex").inner_text() and "100-300" in pg.locator(".filters .tx-q-ex").inner_text()
        assert btn.get_attribute("aria-expanded") == "true"
        pg.screenshot(path=shot("search_help_1280.png"))
        box = pg.locator(".filters .tx-q-ex").bounding_box()
        assert box["x"] >= 0 and box["x"] + box["width"] <= pg.viewport_size["width"]
        pg.locator(".filters .tx-q-ex").click()                                  # tapping anywhere on it closes it
        assert pg.locator(".filters .tx-q-ex").is_hidden() and btn.get_attribute("aria-expanded") == "false"
        btn.click()
        pg.evaluate("() => renderRoute()")                                        # it stays open while the page is drawn again
        pg.wait_for_selector(".filters .tx-q-ex", state="visible")
        pg.locator(".filters input[type=search]").fill("午餐")                     # typing in the box is not disturbed by it
        assert pg.locator(".filters input[type=search]").input_value() == "午餐"
    assert pg.errs == []
