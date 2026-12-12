"""Daily automatic backup with a second copy, and the exchange parsers that survive renamed fields."""
import json
from datetime import datetime, timedelta

import pytest

from app import market as mk
from app.autobackup import AutoBackup, KEEP_AUTO
from app.server import create_app


def names(folder):
    return sorted(p.name for p in folder.iterdir() if p.suffix == ".db")


@pytest.fixture
def ab(book, tmp_path):
    a = AutoBackup(book)
    a.configure(folder=str(tmp_path / "second"))
    return a


def test_backup_goes_to_both_folders_and_keeps_the_newest_five(book, ab, tmp_path):
    for _ in range(KEEP_AUTO + 3):
        assert ab.run_once("daily")
    assert len(ab.auto_files()) == KEEP_AUTO
    second = tmp_path / "second"
    assert len(names(second)) == KEEP_AUTO
    assert set(names(second)) == {p.name for p in ab.auto_files()}
    i = ab.info()
    assert i["last_ok"] and i["last_second_ok"] and i["error"] is None and i["second_error"] is None


def test_hand_made_backups_are_not_counted_or_deleted(book, ab):
    mine = [book.backup("manual").name for _ in range(2)]
    for _ in range(KEEP_AUTO + 2):
        ab.run_once("daily")
    left = {b["name"] for b in book.list_backups()}
    assert set(mine) <= left


def test_due_once_a_day_and_after_a_failure_only_later(book, ab):
    assert ab.due()
    ab.run_once("daily")
    assert not ab.due()
    tomorrow = datetime.now() + timedelta(days=1)
    assert ab.due(tomorrow)
    ab.configure(enabled=False)
    assert not ab.due(tomorrow)


def test_second_folder_failure_is_reported_and_never_breaks_the_main_backup(book, tmp_path):
    ab = AutoBackup(book)
    blocker = tmp_path / "file"
    blocker.write_text("x", encoding="utf-8")                                           # a FILE where a folder is needed
    with book.session() as c:
        book.set_setting(c, "ab_dir", str(blocker / "sub"))
    assert ab.run_once("daily") is True
    assert len(ab.auto_files()) == 1
    assert ab.info()["second_error"] and ab.info()["last_second_ok"] is None


def test_folder_must_be_a_full_path_different_from_the_backup_folder(book, tmp_path):
    ab = AutoBackup(book)
    with pytest.raises(ValueError):
        ab.configure(folder="backups")
    with pytest.raises(ValueError):
        ab.configure(folder=str(book.backup_dir))
    ab.configure(folder="")                                           # empty = no second copy
    assert ab.run_once("daily") and ab.info()["last_second_ok"] is None


def test_backup_at_quit_only_when_something_changed(book, ab, ids):
    ab.run_once("daily")
    before = len(ab.auto_files())
    ab.on_quit()
    assert len(ab.auto_files()) == before                              # nothing new since the last one
    book.add_transaction({"type": "expense", "amount": 5, "account_id": ids["Cash"], "category": "x", "time": "2026-11-01T10:00:00"})
    ab.on_quit()
    assert len(ab.auto_files()) == before + 1 or len(ab.auto_files()) == KEEP_AUTO


def test_autobackup_api(tmp_path):
    cl = create_app(tmp_path / "api").test_client()
    h = {"X-Pennyworth": "1"}
    sec = tmp_path / "second"
    r = cl.put("/api/autobackup", json={"folder": str(sec), "enabled": True}, headers=h)
    assert r.status_code == 200 and r.get_json()["folder"] == str(sec)
    r = cl.post("/api/autobackup/run", headers=h).get_json()
    assert r["last_ok"] and r["last_second_ok"] and r["count"] == 1
    assert len(names(sec)) == 1
    assert cl.put("/api/autobackup", json={"folder": "relative/path"}, headers=h).status_code == 400
    assert cl.get("/api/autobackup", headers={**h, "Host": "evil.example.com"}).status_code == 403


# ---- exchange lists: renamed fields still parse, and a real change is explained ---------------------------------
def test_parsers_survive_renamed_fields():
    rows = [{"證券代號": "2330", "證券名稱": "台積電", "收盤價": "1,000.00", "漲跌價差": "+5.00", "開盤價": "995", "最高價": "1005", "最低價": "990", "成交股數": "1,234,000", "日期": "1141112"}]
    date, out = mk.parse_twse_all(json.dumps(rows))
    assert date == "2025-11-12" and out[0]["c"] == "2330" and out[0]["p"] == 1000 and out[0]["ch"] == 5 and out[0]["v"] == 1234000
    rows = [{"stockCode": "6488", "stockName": "環球晶", "ClosingPrice": "400", "PriceChange": "-2", "OpeningPrice": "401", "HighestPrice": "402", "LowestPrice": "399", "TradeVolume": "5000", "Date": "20251112"}]
    date, out = mk.parse_tpex_all(json.dumps(rows))
    assert out[0]["c"] == "6488" and out[0]["m"] == "TPEx" and out[0]["p"] == 400 and out[0]["ch"] == -2


def test_change_percent_is_never_mistaken_for_the_price_change():
    rows = [{"Code": "1101", "Name": "台泥", "Close": "30", "ChangePercent": "9.99", "Change": "-0.5"}]
    _, out = mk.parse_twse_all(json.dumps(rows))
    assert out[0]["ch"] == -0.5


def test_unreadable_list_names_the_fields_it_received():
    with pytest.raises(mk.MarketError) as e:
        mk.parse_tpex_all(json.dumps([{"foo": 1, "bar": 2}]))
    assert "foo" in str(e.value) and "bar" in str(e.value)
    with pytest.raises(mk.MarketError) as e:
        mk.parse_twse_all("[]")
    assert "沒有任何一筆" in str(e.value)


# ------------------------------------------------------------------ 1.81.19: kept by days, weeks and months; checked after writing
def _fake(tmp_path, days_ago_list):
    """Files named like automatic backups whose modification time is `n` days before the fixed 'today' (noon)."""
    import os
    from datetime import date, time as dtime
    today = date(2036, 6, 15)
    out = []
    for i, n in enumerate(days_ago_list):
        p = tmp_path / f"pennyworth-20360101-{i:06d}-auto.db"
        p.write_bytes(b"x")
        ts = datetime.combine(today - timedelta(days=n), dtime(12, 0)).timestamp() + i      # (+i: two on one day differ)
        os.utime(p, (ts, ts))
        out.append(p)
    return today, sorted(out, key=lambda p: (p.stat().st_mtime_ns, p.name))


def test_the_backups_kept_are_the_newest_five_a_day_for_a_week_a_week_for_a_month_and_a_month_for_a_year(tmp_path):
    from app.autobackup import keep_set
    ages = [0, 0, 0, 1, 1, 2, 3, 4, 5, 6, 8, 9, 12, 15, 16, 20, 30, 33, 40, 41, 70, 100, 200, 300, 399, 450, 600]
    today, files = _fake(tmp_path, ages)
    keep = keep_set(files, today)
    age_of = {p: ages[int(p.name.split("-")[2])] for p in files}
    kept_ages = sorted(age_of[p] for p in keep)
    assert {0, 1, 2, 3, 4, 5, 6} <= set(kept_ages)                                   # a day each for the last seven days
    assert sum(1 for a in kept_ages if a == 0) >= 1 and kept_ages.count(1) <= 2     # (the newest five may hold two of one day)
    assert 450 not in kept_ages and 600 not in kept_ages                             # more than a year old: gone
    weekly = [a for a in kept_ages if 7 <= a < 35]
    assert 1 <= len(weekly) <= 5 and len(weekly) < len([a for a in ages if 7 <= a < 35])     # fewer than there were: one a week
    monthly = [a for a in kept_ages if a >= 35]
    assert 1 <= len(monthly) < len([a for a in ages if a >= 35])
    assert len(keep) < len(files)
    for p in files[-5:]:
        assert p in keep                                                              # the newest five are always kept


def test_a_week_old_mistake_is_still_there_with_the_new_rule(tmp_path):
    from app.autobackup import keep_set
    today, files = _fake(tmp_path, list(range(0, 20)))
    keep = keep_set(files, today)
    ages = sorted(int(p.name.split("-")[2]) for p in keep)
    assert len(keep) >= 7 + 2                                                          # a week of days and a few weeks beyond
    assert any(10 <= a <= 20 for a in ages) and any(a < 7 for a in ages)


def test_a_backup_that_does_not_pass_the_check_is_reported_and_nothing_old_is_thrown_away(book, ab, tmp_path, monkeypatch):
    from app import autobackup
    for _ in range(3):
        assert ab.run_once("daily")
    before = {p.name for p in ab.auto_files()}
    second_before = set(names(tmp_path / "second"))
    monkeypatch.setattr(autobackup.db, "is_valid_book", lambda p: False)
    assert ab.run_once("daily") is False
    i = ab.info()
    assert i["state"] == "error" and "檢查沒過" in i["error"]
    assert before <= {p.name for p in ab.auto_files()}                                 # the old ones stay
    assert set(names(tmp_path / "second")) == second_before                            # the bad one is not copied
    monkeypatch.undo()
    assert ab.run_once("daily") and ab.info()["last_verified"]


def test_the_second_folder_on_the_same_disk_as_the_book_is_flagged(book, ab, tmp_path):
    i = ab.info()
    assert i["keep_days"] == 7 and i["keep_weeks"] == 4 and i["keep_months"] == 12
    assert isinstance(i["same_drive"], bool)
    assert i["same_drive"] is True                                                     # (the test's folders are all under one temp disk)
    assert AutoBackup(book)._same_drive("") is False
