"""1.81.19 (asked 2026-12-13 01:01–01:07): after 提領 — a fee for each bank, editing one half moves the other, templates remember 提領, the 提領統計,
the fee is a real category, and the new fields are brought into view on a phone."""
from tests.test_pages_1811 import _browser, _go, _ids
from tests.test_withdraw_18118 import DAY, H, _book, _open_sheet, _pair, _txs


def _put_cfg(c, cfg):
    assert c.put("/api/settings", json={"withdraw": cfg}, headers=H).status_code == 200
    return c.get("/api/state", headers=H).get_json()["prefs"]["withdraw"]


def test_each_bank_can_have_its_own_fee_and_the_default_is_for_the_others(tmp_path):
    app, c = _book(tmp_path)
    ids = _ids(c)
    got = _put_cfg(c, {"fee": 15, "banks": {"富邦": 5, " 玉  山 ": 10, "": 3, "長" * 30: 4, "負": -1, "字": "no"}, "free": {}})
    assert got == {"fee": 15, "banks": {"富邦": 5, "玉 山": 10, "長" * 20: 4}, "free": {}}          # tidy names, the rubbish is dropped
    info = lambda bank="", place="other": c.get(f"/api/withdraw-info?account_id={ids['郵局']}&place={place}&time={DAY}&bank={bank}", headers=H).get_json()
    assert info("富邦")["fee"] == 5 and info("富邦")["bank_fee"] == 5 and info("富邦")["default_fee"] == 15
    assert info("玉 山")["fee"] == 10
    assert info("永豐")["fee"] == 15 and info("永豐")["bank_fee"] is None                           # not listed: the default
    assert info()["fee"] == 15 and info("富邦", "own")["fee"] == 0
    _put_cfg(c, {"fee": 15, "banks": {"富邦": 5}, "free": {str(ids["郵局"]): 1}})
    assert info("富邦")["fee"] == 0 and info("富邦")["free_left"] == 1                              # a free one is free at any bank


def test_editing_one_half_of_a_withdrawal_moves_the_other_half_and_the_undo_puts_both_back(tmp_path):
    app, c = _book(tmp_path)
    ids = _ids(c)
    a, b = _pair(c, ids)
    row = lambda i: next(t for t in _txs(c) if t["id"] == i)
    body = {"type": "transfer", "account_id": ids["富邦"], "to_account_id": ids["現金"], "amount": "1500", "time": "2036-03-11T10:15", "note": "提領（他行・富邦）"}
    r = c.put(f"/api/transactions/{a}", json=body, headers=H).get_json()
    assert row(a)["time"] == "2036-03-11T10:15:00" and row(a)["account"] == "富邦" and row(a)["amount"] == 1500
    assert row(b)["time"] == "2036-03-11T10:15:00" and row(b)["account"] == "富邦" and row(b)["amount"] == 5.0       # follows the day and the card, keeps its own amount
    assert c.post("/api/undo", json={"token": r["undo"]}, headers=H).status_code == 200
    assert (row(a)["time"], row(a)["account"], row(a)["amount"]) == (DAY + ":00", "郵局", 1000) and (row(b)["time"], row(b)["account"]) == (DAY + ":00", "郵局")
    # from the fee side
    body = {"type": "expense", "account_id": ids["富邦"], "amount": "20", "category": "手續費", "note": "提領手續費", "time": "2036-03-12T08:00"}
    c.put(f"/api/transactions/{b}", json=body, headers=H)
    assert row(a)["time"] == "2036-03-12T08:00:00" and row(a)["account"] == "富邦" and row(a)["amount"] == 1000 and row(b)["amount"] == 20
    # still a pair afterwards: one delete takes both
    c.delete(f"/api/transactions/{a}", headers=H)
    assert {a, b}.isdisjoint({t["id"] for t in _txs(c)})


def test_turning_a_withdrawal_into_something_else_leaves_the_other_half_alone(tmp_path):
    app, c = _book(tmp_path)
    ids = _ids(c)
    a, b = _pair(c, ids)
    body = {"type": "transfer", "account_id": ids["富邦"], "to_account_id": ids["現金"], "amount": "1000", "time": "2036-03-15T10:00", "note": "別的轉帳"}
    c.put(f"/api/transactions/{a}", json=body, headers=H)
    fee = next(t for t in _txs(c) if t["id"] == b)
    assert fee["time"] == DAY + ":00" and fee["account"] == "郵局"
    c.delete(f"/api/transactions/{a}", headers=H)                                                    # no longer a pair: the fee stays
    assert b in {t["id"] for t in _txs(c)}


def test_renaming_the_fee_category_does_not_break_the_pair(tmp_path):
    app, c = _book(tmp_path)
    ids = _ids(c)
    a, b = _pair(c, ids)
    assert c.post("/api/categories", json={"name": "手續費", "kind": "expense"}, headers=H).status_code in (200, 201, 400)
    r = c.put("/api/categories", json={"name": "手續費", "new_name": "銀行費用"}, headers=H)
    assert r.status_code == 200, r.get_data(as_text=True)
    assert next(t for t in _txs(c) if t["id"] == b)["category"] == "銀行費用"
    c.delete(f"/api/transactions/{a}", headers=H)
    assert {a, b}.isdisjoint({t["id"] for t in _txs(c)})


def test_the_statistics_add_up_per_month_card_and_bank(tmp_path):
    app, c = _book(tmp_path)
    ids = _ids(c)
    _put_cfg(c, {"fee": 15, "banks": {}, "free": {}})
    _pair(c, ids, fee="15", when="2036-03-10T09:30")
    _pair(c, ids, fee="5", note="提領（他行・玉山）", when="2036-03-20T09:30")
    _pair(c, ids, fee=None, note="提領（本行）", when="2036-04-02T09:30")
    _pair(c, ids, fee=None, when="2036-04-09T09:30", acct="富邦")                                   # another bank's machine, no fee entry: a free one
    _pair(c, ids, fee="15", when="2035-12-30T09:30")
    d = c.get("/api/withdraw-report?year=2036", headers=H).get_json()
    assert d["year"] == 2036 and d["years"] == [2035, 2036] and len(d["currencies"]) == 1
    g = d["currencies"][0]
    assert g["currency"] == "TWD"
    assert g["total"] == {"count": 4, "amount": 4000.0, "fee": 20.0, "free": 1, "other": 3, "own": 1}
    assert [(m["month"], m["count"], m["fee"]) for m in g["months"]] == [(3, 2, 20.0), (4, 2, 0.0)]
    assert {x["account"]: (x["count"], x["fee"]) for x in g["cards"]} == {"郵局": (3, 20.0), "富邦": (1, 0.0)}
    assert {x["bank"]: (x["count"], x["fee"]) for x in g["banks"]} == {"富邦": (2, 15.0), "玉山": (1, 5.0), "本行": (1, 0.0)}
    assert c.get("/api/withdraw-report?year=2030", headers=H).get_json()["currencies"] == []
    assert c.get("/api/withdraw-report", headers=H).status_code == 200


def test_a_template_remembers_the_withdrawal_and_the_fee_comes_from_the_bank(tmp_path):
    from tests.shots import shot
    app, c = _book(tmp_path)
    ids = _ids(c)
    _put_cfg(c, {"fee": 15, "banks": {"富邦": 5}, "free": {}})
    c.post("/api/settings", json={"onboarded": True}, headers=H)
    with _browser(app, 390, touch=True) as pg:
        dlg, save = _open_sheet(pg, True)
        dlg.locator("select").first.select_option(label="郵局（TWD）")
        dlg.locator("input[name=withdraw]").check()
        dlg.locator("input[name=w_bank]").fill("富邦")
        pg.wait_for_function("() => /富邦 的提款機每次 5 元/.test(document.querySelector('.withdraw-field .wd-hint').textContent)")
        # (the fields are brought into view: not under the top edge, not below the bottom edge)
        top = dlg.locator(".withdraw-field").evaluate("(e) => e.getBoundingClientRect().top")
        assert 0 <= top < pg.viewport_size["height"]
        dlg.locator("input[name=amount]").fill("2000")
        dlg.locator("input[name=note]").fill("週末")
        dlg.locator(".tpl-more summary").click()
        dlg.locator(".tpl-save input[type=checkbox]").first.check()
        save.click()
        pg.wait_for_timeout(1800)
        pg.screenshot(path=shot("withdraw_template_390.png"))
    rows = [t for t in _txs(c) if (t["note"] or "").startswith("提領")]
    assert sorted((t["type"], t["amount"]) for t in rows) == [("expense", 5.0), ("transfer", 2000.0)], rows
    assert next(t for t in rows if t["type"] == "transfer")["note"] == "提領（他行・富邦） 週末"
    tpl = c.get("/api/templates", headers=H).get_json()["items"]
    assert [(t["type"], t["note"], t["name"]) for t in tpl] == [("transfer", "提領（他行・富邦） 週末", "提領富邦")]
    assert "手續費" in c.get("/api/state", headers=H).get_json()["categories"]                    # a real category now
    with _browser(app, 390, touch=True) as pg2:
        dlg, save = _open_sheet(pg2, True)
        dlg.locator(".tpl-chip", has_text="提領富邦").first.click()
        pg2.wait_for_selector("dialog[open] input[name=withdraw]:checked")
        assert dlg.locator("input[name=w_bank]").input_value() == "富邦" and dlg.locator("input[name=note]").input_value() == "週末"
        assert dlg.locator("input[name=amount]").input_value() in ("", "2000")
        assert pg2.errs == []


def test_the_statistics_open_from_the_form_and_the_fee_dialog_lists_the_banks(tmp_path):
    app, c = _book(tmp_path)
    ids = _ids(c)
    _pair(c, ids, fee="15", when="2036-03-10T09:30")
    with _browser(app, 1280, touch=False) as pg:
        _go(pg, "transactions")
        form, save = _open_sheet(pg, False)
        form.locator("select").first.select_option(label="郵局（TWD）")
        form.locator("input[name=withdraw]").check()
        form.locator("button.wd-stats", has_text="看提領統計").click()
        box = pg.locator("dialog[open]").last
        box.locator("select[name=wd-year]").wait_for()
        box.locator("select[name=wd-year]").select_option("2036")
        pg.wait_for_function("() => /共 1 次，領出 1,000/.test(((document.querySelector('dialog[open] .wd-sum') || {}).textContent) || '')")
        assert "富邦" in box.inner_text() and "郵局" in box.inner_text()
        from tests.shots import shot
        pg.screenshot(path=shot("withdraw_report_1280.png"))
        pg.keyboard.press("Escape")
        form.locator("input[name=w_bank]").fill("玉山")
        form.locator("button.wd-free", has_text="改手續費").click()
        box = pg.locator("dialog[open]").last
        assert box.locator("input[name=wd-bank-name]").first.input_value() == "玉山"                # the bank typed in the form is offered at once
        box.locator("input[name=wd-bank-fee]").first.fill("10")
        box.locator("button", has_text="新增一家銀行").click()
        box.locator("input[name=wd-bank-name]").nth(1).fill("富邦")
        box.locator("input[name=wd-bank-fee]").nth(1).fill("5")
        pg.screenshot(path=shot("withdraw_fees_1280.png"))
        box.locator(".dlg-foot button.primary").last.click()
        pg.wait_for_function("() => !!(S.st.prefs.withdraw && S.st.prefs.withdraw.banks && S.st.prefs.withdraw.banks['富邦'] === 5)")
    assert c.get("/api/state", headers=H).get_json()["prefs"]["withdraw"]["banks"] == {"玉山": 10, "富邦": 5}
    assert pg.errs == []
