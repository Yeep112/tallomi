"""1.81.18 (asked 2026-12-12 21:23: 提領): a withdrawal from a bank card to cash is a transfer plus the machine's fee as an expense, recorded together."""
from tests.test_pages_1811 import _browser, _go, _ids
from tests.test_release_1815 import _week_book

H = {"X-Pennyworth": "1"}
DAY = "2036-03-10T09:30"


def _book(tmp_path):
    app, c = _week_book(tmp_path)
    c.post("/api/accounts", json={"name": "郵局", "currency": "TWD", "opening": "100000"})
    c.post("/api/accounts", json={"name": "富邦", "currency": "TWD", "opening": "50000"})
    return app, c


def _txs(c):
    return c.get("/api/transactions?limit=1000", headers=H).get_json()["items"]


def _pair(c, ids, fee="5", note="提領（他行・富邦）", when=DAY, acct="郵局"):
    a = c.post("/api/transactions", json={"type": "transfer", "account_id": ids[acct], "to_account_id": ids["現金"], "amount": "1000", "time": when, "note": note}, headers=H).get_json()["id"]
    b = c.post("/api/transactions", json={"type": "expense", "account_id": ids[acct], "amount": fee, "category": "手續費", "note": "提領手續費", "time": when}, headers=H).get_json()["id"] if fee else None
    return a, b


def test_the_fee_is_the_default_for_another_bank_and_nothing_at_the_own_bank(tmp_path):
    app, c = _book(tmp_path)
    ids = _ids(c)
    other = c.get(f"/api/withdraw-info?account_id={ids['郵局']}&place=other&time={DAY}", headers=H).get_json()
    assert other["fee"] == 15 and other["quota"] == 0 and other["free_left"] == 0 and other["default_fee"] == 15
    assert c.get(f"/api/withdraw-info?account_id={ids['郵局']}&place=own", headers=H).get_json()["fee"] == 0
    assert c.get("/api/withdraw-info?account_id=99999", headers=H).status_code == 404


def test_the_free_withdrawals_of_a_month_are_counted_per_card_and_per_month(tmp_path):
    app, c = _book(tmp_path)
    ids = _ids(c)
    assert c.put("/api/settings", json={"withdraw": {"fee": 15, "free": {str(ids["郵局"]): 2, "x": 3, str(ids["富邦"]): 0}}}, headers=H).status_code == 200
    st = c.get("/api/state", headers=H).get_json()["prefs"]["withdraw"]
    assert st == {"fee": 15, "banks": {}, "free": {str(ids["郵局"]): 2}}                                  # the rubbish is dropped
    info = lambda when, acct="郵局": c.get(f"/api/withdraw-info?account_id={ids[acct]}&place=other&time={when}", headers=H).get_json()
    assert info(DAY)["fee"] == 0 and info(DAY)["free_left"] == 2
    _pair(c, ids, fee=None)                                                                   # 1st this month: free, so no fee entry
    assert info(DAY)["used"] == 1 and info(DAY)["free_left"] == 1 and info(DAY)["fee"] == 0
    _pair(c, ids, fee=None, when="2036-03-20T10:00")
    assert info(DAY)["free_left"] == 0 and info(DAY)["fee"] == 15
    assert info("2036-04-02T10:00")["used"] == 0 and info("2036-04-02T10:00")["fee"] == 0     # the next month starts again
    assert info(DAY, "富邦")["fee"] == 15                                                       # another card has no free ones
    _pair(c, ids, fee=None, note="提領（本行）", when="2036-03-25T10:00")                          # the own bank's machine is not counted
    assert info(DAY)["used"] == 2


def test_deleting_one_half_takes_the_other_and_the_undo_brings_both_back(tmp_path):
    app, c = _book(tmp_path)
    ids = _ids(c)
    a, b = _pair(c, ids)
    other = c.post("/api/transactions", json={"type": "expense", "account_id": ids["郵局"], "amount": "5", "category": "手續費", "note": "別的手續費", "time": DAY}, headers=H).get_json()["id"]
    r = c.delete(f"/api/transactions/{a}", headers=H).get_json()
    left = {t["id"] for t in _txs(c)}
    assert a not in left and b not in left and other in left                                # the same-time fee of another note is not touched
    assert c.post("/api/undo", json={"token": r["undo"]}, headers=H).status_code == 200
    assert {a, b} <= {t["id"] for t in _txs(c)}
    r = c.delete(f"/api/transactions/{b}", headers=H).get_json()                            # from the fee side too
    assert a not in {t["id"] for t in _txs(c)}
    c.post("/api/undo", json={"token": r["undo"]}, headers=H)
    r = c.post("/api/transactions/bulk", json={"ids": [a, b], "action": "delete"}, headers=H).get_json()
    assert {a, b}.isdisjoint({t["id"] for t in _txs(c)}) and other in {t["id"] for t in _txs(c)}
    assert c.post("/api/undo", json={"token": r["undo"]}, headers=H).status_code == 200
    assert {a, b} <= {t["id"] for t in _txs(c)}


def test_the_fee_counts_as_spending_and_the_transfer_does_not(tmp_path):
    app, c = _book(tmp_path)
    ids = _ids(c)
    _pair(c, ids)
    rows = [t for t in _txs(c) if t["time"].startswith("2036-03-10")]
    assert {(t["type"], t["amount"]) for t in rows} == {("transfer", 1000.0), ("expense", 5.0)}
    bal = {a["name"]: a for a in c.get("/api/state", headers=H).get_json()["accounts"]}
    assert bal["郵局"]["balance"] == 100000 - 1000 - 5 and bal["現金"]["balance"] == 5000 + 1000 - sum(r for r in (120, 80, 900, 45))


def _open_sheet(pg, touch=True):
    """-> (the form, its save button): the 記一筆 sheet on a phone, the entry bar on a computer."""
    _go(pg, "overview" if touch else "transactions")
    if touch:
        pg.locator(".fab").first.click()
        form, save = pg.locator("dialog[open]"), pg.locator("dialog[open] .dlg-foot button.primary").last
    else:
        pg.wait_for_selector("form.entry", timeout=10000)
        form, save = pg.locator("form.entry"), pg.locator("form.entry button[type=submit]")
    form.locator(".type-seg button", has_text="轉帳").wait_for(timeout=10000)
    form.locator(".type-seg button", has_text="轉帳").click()
    return form, save


def test_the_withdraw_tick_in_the_transfer_form_records_the_pair_on_a_phone_and_a_computer(tmp_path):
    from tests.shots import shot
    for width, touch in ((390, True), (1280, False)):
        app, c = _book(tmp_path / str(width))
        ids = _ids(c)
        c.put("/api/settings", json={"onboarded": True}, headers=H)
        with _browser(app, width, touch=touch) as pg:
            dlg, save = _open_sheet(pg, touch)
            assert dlg.locator("input[name=withdraw]").count() == 1
            assert dlg.locator("select[name=w_place]").count() == 0                         # nothing more until it is ticked
            dlg.locator("select").first.select_option(label="郵局（TWD）")
            dlg.locator("input[name=withdraw]").check()
            dlg.locator("select[name=w_place]").wait_for()
            assert dlg.locator(".f-acct select").nth(1).evaluate("(s) => s.options[s.selectedIndex].text") == "現金（TWD）"      # to the cash account at once
            dlg.locator("input[name=w_bank]").fill("富邦")
            pg.wait_for_function("() => /15 元/.test(document.querySelector('.withdraw-field .wd-hint').textContent)")
            dlg.locator("input[name=amount]").fill("2000")
            pg.screenshot(path=shot(f"withdraw_form_{width}.png"))
            fits = pg.evaluate("() => { const d = document.querySelector('dialog[open] .dlg-body') || document.querySelector('form.entry'); return d.scrollWidth <= d.clientWidth + 1; }")
            assert fits
            save.click()
            pg.wait_for_timeout(1500)
        rows = [t for t in _txs(c) if (t["note"] or "").startswith("提領")]
        assert sorted((t["type"], t["amount"]) for t in rows) == [("expense", 15.0), ("transfer", 2000.0)], rows
        tr = next(t for t in rows if t["type"] == "transfer")
        fee = next(t for t in rows if t["type"] == "expense")
        assert tr["note"] == "提領（他行・富邦）" and tr["time"] == fee["time"] and fee["category"] == "手續費"
        assert tr["account"] == "郵局" and tr["to_account"] == "現金" and fee["account"] == "郵局"
        assert pg.errs == []


def test_a_withdrawal_at_the_own_bank_is_only_a_transfer_and_a_typed_fee_is_used(tmp_path):
    app, c = _book(tmp_path)
    ids = _ids(c)
    with _browser(app, 390, touch=True) as pg:
        dlg, save = _open_sheet(pg)
        dlg.locator("select").first.select_option(label="郵局（TWD）")
        dlg.locator("input[name=withdraw]").check()
        dlg.locator("select[name=w_place]").select_option("own")
        assert dlg.locator("input[name=w_bank]").count() == 0 and dlg.locator(".wd-free:not(.wd-stats)").count() == 0
        dlg.locator("input[name=amount]").fill("500")
        save.click()
        pg.wait_for_timeout(1500)
        rows = [t for t in _txs(c) if (t["note"] or "").startswith("提領")]
        assert [(t["type"], t["amount"], t["note"]) for t in rows] == [("transfer", 500.0, "提領（本行）")]
        dlg, save = _open_sheet(pg)
        dlg.locator("select").first.select_option(label="富邦（TWD）")
        dlg.locator("input[name=withdraw]").check()
        dlg.locator("input[name=w_fee]").fill("20")
        dlg.locator("input[name=amount]").fill("800")
        save.click()
        pg.wait_for_timeout(1500)
    fees = [t for t in _txs(c) if t["note"] == "提領手續費"]
    assert [(t["amount"], t["account"]) for t in fees] == [(20.0, "富邦")]
    assert pg.errs == []


def test_the_free_withdrawals_are_set_from_the_form_and_then_the_next_withdrawal_is_free(tmp_path):
    app, c = _book(tmp_path)
    ids = _ids(c)
    with _browser(app, 390, touch=True) as pg:
        dlg, save = _open_sheet(pg)
        dlg.locator("select").first.select_option(label="郵局（TWD）")
        dlg.locator("input[name=withdraw]").check()
        dlg.locator("button.wd-free", has_text="改手續費").click()
        box = pg.locator("dialog[open]").last
        box.locator("input[name=wd-free]").fill("3")
        box.locator("input[name=wd-fee]").fill("10")
        box.locator(".dlg-foot button.primary").last.click()
        pg.wait_for_function("() => !!(S.st.prefs.withdraw && S.st.prefs.withdraw.fee === 10)")
    assert c.get("/api/state", headers=H).get_json()["prefs"]["withdraw"] == {"fee": 10, "banks": {}, "free": {str(ids["郵局"]): 3}}
    info = c.get(f"/api/withdraw-info?account_id={ids['郵局']}&place=other&time={DAY}", headers=H).get_json()
    assert info["fee"] == 0 and info["free_left"] == 3 and info["default_fee"] == 10
    assert pg.errs == []
