import io, json
import pytest
from app import importer
from app.book import Book, BookError
from app.server import create_app
from app.sheets import SheetsSync, extract_sheet_key
from app.timeutil import parse_time
from conftest import balances

H = {"X-Pennyworth": "1"}

# ---- exactly what the notebook wrote ---------------------------------------------------------
LEGACY_CSV = """time,type,category,amount,note,account,prev_balance,new_balance
2026-10-01T08:00:00.123456,expense,food,190.0,好味,Cube Bank,20190.0,20000.0
2026-10-02T09:00:00.000001,transfer,None,10000.0,轉帳,Post->Sinopac Bank,,
2026-10-03T09:00:00,income,salary,5000.0,,Cash,1000.0,6000.0
"""
LEGACY_ACCOUNTS = {"Cash": 6000, "Cube Bank": 20000, "Post": 2000, "Sinopac Bank": 100000, "NVDA": 0.0}


def test_parse_time_variants():
    assert parse_time("2026-10-01T08:00:00.123456").isoformat() == "2026-10-01T08:00:00"
    assert parse_time("2026/10/5 下午 2:22:11").isoformat() == "2026-10-05T14:22:11"
    assert parse_time("2026/10/5 上午12:05:00").isoformat() == "2026-10-05T00:05:00"
    assert parse_time("2026-10-05 14:22").isoformat() == "2026-10-05T14:22:00"
    assert parse_time("2026-10-05").isoformat() == "2026-10-05T00:00:00"
    assert parse_time("2026/10/05 2:22:11 PM").isoformat() == "2026-10-05T14:22:11"
    with pytest.raises(ValueError):
        parse_time("yesterday")


def test_import_legacy_reproduces_final_balances(tmp_path):
    b = Book(tmp_path / "d")
    with b.session() as c:   # start from an empty book like a fresh install of someone with only these accounts
        for a in b.list_accounts(c):
            b.delete_account(a["id"])
    rows = importer.read_csv_rows(LEGACY_CSV.encode("utf-8"))
    rep = b_import(b, rows, LEGACY_ACCOUNTS)
    assert rep["imported"] == 3 and not rep["invalid"]
    bal = balances(b)
    for k, v in LEGACY_ACCOUNTS.items():
        assert bal[k] == v, k
    with b.session() as c:
        items = b.list_transactions(c)["items"]
    assert any(i["type"] == "transfer" and i["account"] == "Post" and i["to_account"] == "Sinopac Bank" for i in items)
    assert [i for i in items if i["note"] == "好味"][0]["category"] == "food"


def b_import(b, rows, final):
    return importer.import_legacy(b, rows, final)


def test_import_twice_is_idempotent(tmp_path):
    b = Book(tmp_path / "d")
    rows = importer.read_csv_rows(LEGACY_CSV)
    r1 = b_import(b, rows, {})
    r2 = b_import(b, rows, {})
    assert r1["imported"] == 3 and r2["imported"] == 0 and r2["duplicates"] == 3


def test_import_reports_bad_rows_and_keeps_good_ones(tmp_path):
    b = Book(tmp_path / "d")
    csv = "time,type,category,amount,note,account\n2026-10-01,expense,food,abc,x,Cash\n2026-10-01,loan,food,5,x,Cash\n2026-10-02,income,food,5,ok,Cash\n"
    rep = b_import(b, importer.read_csv_rows(csv), {})
    assert rep["imported"] == 1 and len(rep["invalid"]) == 2


def test_final_from_rows_picks_latest_per_account():
    rows = [{"time": "1", "Cash": "10", "UMC": ""}, {"time": "2", "Cash": "1,000", "UMC": "5"},
            {"time": "3", "Cash": "", "UMC": ""}]
    assert importer.final_from_rows(rows) == {"Cash": 1000.0, "UMC": 5.0}


def test_accounts_json_rejects_garbage():
    with pytest.raises(BookError):
        importer.read_accounts_json(b"{bad")
    with pytest.raises(BookError):
        importer.read_accounts_json(b'{"Cash": "lots"}')


# ---- Google Sheets (fake client) -------------------------------------------------------------
class WorksheetNotFound(Exception):
    pass


class FakeWS:
    def __init__(self, title):
        self.title, self.values, self.row_count, self.col_count = title, [], 1000, 26
        self.opts = []

    def clear(self): self.values = []
    def resize(self, rows, cols): self.row_count, self.col_count = rows, cols

    def update(self, values, range_name, value_input_option):
        start = int(range_name[1:]) - 1
        self.values[start:start + len(values)] = values
        self.opts.append(value_input_option)

    def get_all_values(self): return [[str(x) for x in r] for r in self.values]
    def row_values(self, n): return [str(x) for x in self.values[n - 1]] if len(self.values) >= n else []
    def col_values(self, n): return [str(r[n - 1]) if len(r) >= n else '' for r in self.values]
    id = 123


class FakeSH:
    title = "My Book"
    def __init__(self): self.ws = {"Sheet1": FakeWS("Sheet1")}
    def worksheets(self): return list(self.ws.values())
    def worksheet(self, t):
        if t not in self.ws: raise WorksheetNotFound(t)
        return self.ws[t]
    def add_worksheet(self, title, rows, cols):
        self.ws[title] = FakeWS(title); return self.ws[title]


class FakeClient:
    def __init__(self, sh): self.sh = sh
    def open_by_key(self, key):
        assert key == "K" * 30
        return self.sh


SA = json.dumps({"type": "service_account", "client_email": "bot@x.iam.gserviceaccount.com", "private_key": "k"}).encode()


@pytest.fixture
def synced(tmp_path):
    sh = FakeSH()
    b = Book(tmp_path / "d")
    s = SheetsSync(b, client_factory=lambda: FakeClient(sh), debounce=0.05)
    s.save_service_account(SA)
    s.save_config(key="https://docs.google.com/spreadsheets/d/" + "K" * 30 + "/edit#gid=0", worksheet="Pennyworth", auto=False)
    return b, s, sh


def test_extract_key():
    assert extract_sheet_key("https://docs.google.com/spreadsheets/d/abcDEF123_-xyz/edit") == "abcDEF123_-xyz"
    with pytest.raises(BookError):
        extract_sheet_key("hello world")


def test_push_mirrors_whole_ledger_and_leaves_other_sheets(synced):
    b, s, sh = synced
    with b.session() as c:
        cash = [a for a in b.list_accounts(c) if a["name"] == "Cash"][0]["id"]
    t = b.add_transaction(dict(type="expense", amount=100, account_id=cash, category="=HYPERLINK(1)", time="2026-11-01T10:00:00"))
    b.add_transaction(dict(type="income", amount=500, account_id=cash, time="2026-11-02T10:00:00"))
    sh.ws["Sheet1"].values = [["precious", "old", "data"]]
    out = s.push_all()
    ws = sh.ws["Pennyworth"]
    assert out["rows"] == 2 and len(ws.values) == 3 and ws.values[0][0] == "time"
    assert ws.opts == ["RAW"]                       # RAW => '=HYPERLINK' stays inert text
    assert sh.ws["Sheet1"].values == [["precious", "old", "data"]]
    # edit + delete must show up (mirror, not append)
    b.delete_transaction(t)
    s.push_all()
    assert len(ws.values) == 2 and ws.values[1][1] == "income"


def test_auto_sync_runs_in_background(synced):
    import time
    b, s, sh = synced
    s.save_config(auto=True)
    with b.session() as c:
        cash = b.list_accounts(c)[0]["id"]
    b.add_transaction(dict(type="income", amount=5, account_id=cash))
    for _ in range(60):
        if "Pennyworth" in sh.ws and len(sh.ws["Pennyworth"].values) == 2 and s.status["state"] == "ok":
            break
        time.sleep(0.05)
    s.stop()
    assert len(sh.ws["Pennyworth"].values) == 2 and s.status["state"] == "ok"


def test_sheet_roundtrip_through_import(synced, tmp_path):
    b, s, sh = synced
    usd = b.create_account("US Broker", "USD", 10)
    with b.session() as c:
        cash = [a for a in b.list_accounts(c) if a["name"] == "Cash"][0]["id"]
    b.update_account(cash, {"opening": 100})
    b.add_transaction(dict(type="expense", amount=30.5, account_id=cash, category="food", note="lunch", time="2026-11-01T12:00:00"))
    b.add_transaction(dict(type="transfer", amount=64, account_id=cash, to_account_id=usd, to_amount=2, time="2026-11-02T12:00:00"))
    s.push_all()
    rows = s.read_rows("Pennyworth")
    b2 = Book(tmp_path / "other")
    with b2.session() as c:
        for a in b2.list_accounts(c): b2.delete_account(a["id"])
    rep = importer.import_legacy(b2, rows, importer.final_from_rows(rows))
    assert rep["imported"] == 2 and not rep["invalid"]
    assert balances(b2)["Cash"] == balances(b)["Cash"] == 5.5
    assert balances(b2)["US Broker"] == 12


def test_push_errors_are_friendly(tmp_path):
    b = Book(tmp_path / "d")
    s = SheetsSync(b, client_factory=lambda: (_ for _ in ()).throw(RuntimeError("boom")))
    with pytest.raises(BookError, match="金鑰"):
        s.push_all()
    s.save_service_account(SA); s.save_config(key="K" * 30)
    with pytest.raises(BookError):
        s.push_all()
    assert s.status["state"] == "error"


def test_service_account_validation(tmp_path):
    s = SheetsSync(Book(tmp_path / "d"))
    with pytest.raises(BookError):
        s.save_service_account(b'{"type":"authorized_user"}')
    with pytest.raises(BookError):
        s.save_service_account(b"nope")


# ---- HTTP API ---------------------------------------------------------------------------------
@pytest.fixture
def client(tmp_path):
    app = create_app(tmp_path / "api")
    return app.test_client()


def test_api_requires_header_and_local_host(client):
    assert client.post("/api/accounts", json={"name": "x"}).status_code == 403
    assert client.get("/api/state", headers={"Host": "evil.example.com"}).status_code == 403
    assert client.get("/api/state", headers={"Origin": "https://evil.example.com"}).status_code == 403
    assert client.get("/api/state", headers={"Origin": "http://127.0.0.1:5000"}).status_code == 200
    assert client.get("/api/state").status_code == 200


def test_api_full_flow(client):
    st = client.get("/api/state").get_json()
    cash = next(a for a in st["accounts"] if a["name"] == "Cash")["id"]
    r = client.post("/api/accounts", json={"name": "Wise USD", "currency": "usd", "opening": 10}, headers=H)
    assert r.status_code == 201
    r = client.post("/api/transactions", json={"type": "income", "amount": "1,000", "account_id": cash, "category": "salary"}, headers=H)
    tid = r.get_json()["id"]
    assert client.put(f"/api/transactions/{tid}", json={"type": "income", "amount": 900, "account_id": cash, "category": "salary"}, headers=H).status_code == 200
    st = client.get("/api/state").get_json()
    assert next(a for a in st["accounts"] if a["id"] == cash)["balance"] == 900
    assert client.get("/api/transactions?q=salary").get_json()["total"] == 1
    assert client.post(f"/api/accounts/{cash}/reset", json={"mode": "adjust"}, headers=H).get_json()["changed"]
    bad = client.post("/api/transactions", json={"type": "income", "amount": "x", "account_id": cash}, headers=H)
    assert bad.status_code == 400 and "金額" in bad.get_json()["error"]
    assert client.delete(f"/api/transactions/{tid}", headers=H).status_code == 200
    assert client.delete(f"/api/transactions/{tid}", headers=H).status_code == 404
    for url in ("/api/reports/breakdown?year=2026&month=11", "/api/reports/trend?year=2026",
                "/api/reports/balances?accounts=total," + str(cash) + "&year=2026"):
        assert client.get(url).status_code == 200, url
    assert client.get("/api/reports/balances?accounts=1;drop").status_code == 400
    assert client.post("/api/clear-all", json={"confirm": "no"}, headers=H).status_code == 400


def test_api_import_files_and_export(client, tmp_path):
    data = {"files": [(io.BytesIO(LEGACY_CSV.encode()), "transactions.csv"),
                      (io.BytesIO(json.dumps(LEGACY_ACCOUNTS).encode()), "accounts.json")]}
    r = client.post("/api/import/files", data=data, headers=H, content_type="multipart/form-data")
    assert r.status_code == 200, r.get_json()
    assert r.get_json()["imported"] == 3
    bad = client.post("/api/import/files", data={"files": [(io.BytesIO(b"x"), "evil.exe")]}, headers=H, content_type="multipart/form-data")
    assert bad.status_code == 400
    ex = client.post("/api/export", json={}, headers=H).get_json()
    text = open(ex["path"], encoding="utf-8-sig").read()
    assert text.startswith("time,type,category,amount") and "Post->Sinopac Bank" in text


def test_report_breakdown_groups_and_other(client):
    st = client.get("/api/state").get_json()
    cash = st["accounts"][0]["id"]
    for i in range(10):
        client.post("/api/transactions", json={"type": "expense", "amount": 10 + i, "account_id": cash,
                                               "category": f"c{i}", "time": "2026-11-05T10:00:00"}, headers=H)
    r = client.get("/api/reports/breakdown?year=2026&month=11&max=5").get_json()
    labels = [g["label"] for g in r["expense"]["groups"]]
    assert len(labels) == 5 and labels[-1] == "其他"
    assert r["expense"]["total"] == sum(range(10, 20))


def test_http_errors_are_not_500(client):
    r = client.post("/api/state", headers=H)
    assert r.status_code == 405 and "error" in r.get_json()
    assert client.get("/api/nope").status_code == 404


def test_legacy_worksheet_is_not_overwritten_without_force(synced):
    b, s, sh = synced
    legacy = FakeWS("Sheet1")
    legacy.values = [["time", "type", "category", "amount", "note", "account", "prev_balance", "new_balance", "Cash", "total_amount"],
                     ["2026-10-01 08:00:00", "expense", "food", "190", "x", "Cash", "1", "2", "2", "2"]]
    sh.ws["Sheet1"] = legacy
    s.save_config(worksheet="Sheet1")
    with pytest.raises(BookError) as ei:
        s.push_all()
    assert ei.value.status == 409 and len(legacy.values) == 2          # untouched
    s.push_all(force=True)
    assert legacy.values[0][-1] == "to_amount"                         # now a Pennyworth sheet
    s.push_all()                                                       # later syncs need no force


def test_default_sheet_is_prefilled_and_auto_on(tmp_path):
    from app.config import DEFAULT_SHEET_KEY
    cfg = SheetsSync(Book(tmp_path / "d")).config()
    assert cfg["key"] == DEFAULT_SHEET_KEY and cfg["auto"] is True and cfg["configured"] is False


def test_sheet_url_points_at_the_tab(synced):
    b, s, sh = synced
    s.push_all()
    assert s.sheet_url().endswith("#gid=123")


def test_upgrade_turns_autosync_on_once(tmp_path):
    b = Book(tmp_path / "d")
    with b.session() as c:                        # state left behind by 1.0.0/1.0.1
        b.set_setting(c, "sheets_auto", "0")
        c.execute("DELETE FROM settings WHERE key='sheets_auto_default_on'")
    assert SheetsSync(b).config()["auto"] is True
    s = SheetsSync(b); s.save_config(auto=False)  # user switches it off ...
    assert SheetsSync(Book(tmp_path / "d")).config()["auto"] is False   # ... and it stays off


# ---- offline behaviour ------------------------------------------------------------------------
class Net:
    """Switchable network: a client factory that raises a requests-style ConnectionError while 'offline'."""
    def __init__(self, sh): self.sh, self.online = sh, False
    def __call__(self):
        if not self.online:
            raise type("ConnectionError", (Exception,), {})("HTTPSConnectionPool(host='sheets.googleapis.com'): Max retries exceeded")
        return FakeClient(self.sh)


def _offline_setup(tmp_path, auto):
    sh = FakeSH(); net = Net(sh)
    b = Book(tmp_path / "d")
    s = SheetsSync(b, client_factory=net, debounce=0.02)
    s.retry_min = s.retry_max = 0.05
    s.save_service_account(SA)
    s.save_config(key="K" * 30, worksheet="Pennyworth", auto=auto)
    return b, s, sh, net


def test_offline_error_classification():
    from app.sheets import is_offline_error, is_transient_error
    assert is_offline_error(ConnectionError("x")) and is_offline_error(TimeoutError())
    assert is_offline_error(RuntimeError("Unable to find the server at oauth2.googleapis.com"))
    wrapped = RuntimeError("refresh failed"); wrapped.__cause__ = OSError("getaddrinfo failed")
    assert is_offline_error(wrapped)
    assert not is_offline_error(ValueError("403 PERMISSION_DENIED"))
    e = Exception("boom"); e.response = type("R", (), {"status_code": 503})()
    assert is_transient_error(e) and not is_offline_error(e)


def test_manual_push_offline_reports_friendly_error_and_keeps_pending(tmp_path):
    b, s, sh, net = _offline_setup(tmp_path, auto=False)
    with pytest.raises(BookError) as ei:
        s.push_all()
    assert ei.value.status == 502 and "連不上網路" in str(ei.value) and "自動同步" in str(ei.value)
    assert s.status["state"] == "offline" and s.status["will_retry"] is True
    with b.session() as c:
        assert b.get_setting(c, "sheets_pending") == "1"


def test_entries_made_offline_are_uploaded_once_back_online(tmp_path):
    import time
    b, s, sh, net = _offline_setup(tmp_path, auto=True)
    with b.session() as c:
        cash = b.list_accounts(c)[0]["id"]
    for amt in (10, 20, 30):                                   # three entries while offline
        b.add_transaction(dict(type="income", amount=amt, account_id=cash))
    for _ in range(100):
        if s.status["state"] == "offline": break
        time.sleep(0.02)
    assert s.status["state"] in ("offline", "syncing") and s.status["pending"] and "Pennyworth" not in sh.ws
    net.online = True                                          # connection is back
    s.retry_now()
    for _ in range(200):
        if s.status["state"] == "ok": break
        time.sleep(0.02)
    s.stop()
    assert s.status["state"] == "ok" and s.status["pending"] is False
    assert len(sh.ws["Pennyworth"].values) == 4               # header + the 3 offline entries
    with b.session() as c:
        assert b.get_setting(c, "sheets_pending") == "0"


def test_pending_changes_survive_a_restart(tmp_path):
    import time
    b, s, sh, net = _offline_setup(tmp_path, auto=True)
    with b.session() as c:
        cash = b.list_accounts(c)[0]["id"]
    b.add_transaction(dict(type="expense", amount=77, account_id=cash))
    time.sleep(0.3); s.stop()                                  # app closed while still offline
    b2 = Book(tmp_path / "d")
    s2 = SheetsSync(b2, client_factory=lambda: FakeClient(sh), debounce=0.02)
    s2.resume_pending()                                        # next start, now online
    for _ in range(200):
        if s2.status["state"] == "ok": break
        time.sleep(0.02)
    s2.stop()
    assert s2.status["state"] == "ok" and len(sh.ws["Pennyworth"].values) == 2


def test_setup_errors_are_not_retried(tmp_path):
    import time
    sh = FakeSH(); calls = []
    def factory():
        calls.append(1); raise RuntimeError("403 PERMISSION_DENIED")
    b = Book(tmp_path / "d")
    s = SheetsSync(b, client_factory=factory, debounce=0.02); s.retry_min = 0.02
    s.save_service_account(SA); s.save_config(key="K" * 30, auto=True)
    time.sleep(0.4); s.stop()
    assert s.status["state"] == "error" and not s.status["will_retry"] and len(calls) == 1


# ---- preferences, window-closing signal -------------------------------------------------------
def test_ui_prefs_default_validate_and_persist(client, monkeypatch):
    from app import config
    monkeypatch.setattr(config, "HAS_PROFILE", False)         # what every user (not the owner's own copy) gets
    st = client.get("/api/state").get_json()
    none = {"overview": False, "transactions": False, "accounts": False, "reports": False, "exchange": False, "invest": False, "tags": False, "calendar": False, "advances": False}
    home = {"order": ["summary", "review", "networth", "events", "reminders", "tiles", "budget", "goals", "accounts", "recent"], "hidden": ["networth"]}      # the overview's blocks, in the usual order
    assert st["prefs"] == {"color": "#ECEEF0", "hide": False, "count_transfers": False, "report_exclude": [], "report_exclude_overview": False, "report_view": None, "report_bookmarks": [], "view_state": {}, "hints_done": [], "skin": __import__("app.book", fromlist=["Book"]).Book.SKIN_DEFAULT, "tile_order": {"expense": [], "income": []}, "home": home, "look": {"auto_dark": False, "dark": "#1B2438", "updown": "tw", "nav": ["overview", "calendar", "transactions", "reports"]}, "tx_filters": [], "alloc_target": None, "card_cycles": {}, "withdraw": {"fee": 15, "banks": {}, "free": {}}, "fx_alerts": [], "fx_alert_hourly": False, "pretest_idle": True, "pages": none}
    assert client.put("/api/settings", json={"ui_color": "#12ab9f", "ui_hide": True}, headers=H).status_code == 200
    assert client.get("/api/state").get_json()["prefs"] == {"color": "#12AB9F", "hide": True, "count_transfers": False, "report_exclude": [], "report_exclude_overview": False, "report_view": None, "report_bookmarks": [], "view_state": {}, "hints_done": [], "skin": __import__("app.book", fromlist=["Book"]).Book.SKIN_DEFAULT, "tile_order": {"expense": [], "income": []}, "home": home, "look": {"auto_dark": False, "dark": "#1B2438", "updown": "tw", "nav": ["overview", "calendar", "transactions", "reports"]}, "tx_filters": [], "alloc_target": None, "card_cycles": {}, "withdraw": {"fee": 15, "banks": {}, "free": {}}, "fx_alerts": [], "fx_alert_hourly": False, "pretest_idle": True, "pages": none}
    assert client.put("/api/settings", json={"ui_color": "E6E6FA"}, headers=H).status_code == 200      # '#' optional
    assert client.get("/api/state").get_json()["prefs"]["color"] == "#E6E6FA"
    for bad in ("red", "#12", "#GGGGGG", "javascript:alert(1)", "#E6E6FA;x"):
        r = client.put("/api/settings", json={"ui_color": bad}, headers=H)
        assert r.status_code == 400 and "Hex" in r.get_json()["error"], bad
    assert client.get("/api/state").get_json()["prefs"]["color"] == "#E6E6FA"


def test_shutdown_needs_the_header_and_the_old_closing_beacon_is_gone(client):
    assert client.post("/api/shutdown").status_code == 403           # needs the custom header
    assert client.post("/api/closing", headers=H).status_code in (404, 405)   # closing a window no longer ends the program


def test_sheets_retry_endpoint(client):
    assert client.post("/api/sheets/retry", headers=H).status_code == 200


def test_each_page_hides_independently_and_master_is_separate(client):
    get = lambda: client.get("/api/state").get_json()["prefs"]
    put = lambda **kw: client.put("/api/settings", json=kw, headers=H)
    assert put(ui_hide_pages={"accounts": True}).status_code == 200
    assert get()["pages"] == {"overview": False, "transactions": False, "accounts": True, "reports": False, "exchange": False, "invest": False, "tags": False, "calendar": False, "advances": False} and get()["hide"] is False
    assert put(ui_hide_pages={"reports": True, "accounts": False}).status_code == 200      # partial updates merge
    assert get()["pages"] == {"overview": False, "transactions": False, "accounts": False, "reports": True, "exchange": False, "invest": False, "tags": False, "calendar": False, "advances": False}
    assert put(ui_hide=True).status_code == 200                                              # master switch leaves the pages alone
    assert get()["hide"] is True and get()["pages"]["reports"] is True
    assert put(ui_hide=False).status_code == 200 and get()["pages"]["reports"] is True
    assert put(ui_hide_pages={"settings": True}).status_code == 400
    assert put(ui_hide_pages=["overview"]).status_code == 400


def test_location_marker_and_launcher_files_exist():
    import pathlib
    root = pathlib.Path(__file__).resolve().parent.parent
    assert (root / ".pennyworth-home").exists()
    for f in ("tools/launch.cmd", "tools/launch.ps1", "start_pennyworth.bat", "create_shortcut.ps1"):
        assert (root / f).exists(), f
    # scripts that PowerShell 5.1 / cmd read must be pure ASCII, except launch.ps1 which carries a UTF-8 BOM
    for f in ("tools/launch.cmd", "start_pennyworth.bat", "create_shortcut.ps1", "create_shortcut.bat", "run_dev.bat",
              "install_pennyworth.bat", "uninstall_pennyworth.bat", "tools/install.ps1", "tools/uninstall.ps1", "tools/launch.vbs", "create_shortcut_classic.bat", "tools/schedule_rates.ps1",
              "schedule_daily_rates.bat", "unschedule_daily_rates.bat"):
        raw = (root / f).read_bytes()
        raw.decode("ascii")
        assert b"\r\n" in raw and b"\n" not in raw.replace(b"\r\n", b""), f
    assert (root / "tools/launch.ps1").read_bytes().startswith(b"\xef\xbb\xbf")


def test_remember_location_noop_off_windows(tmp_path, monkeypatch):
    import importlib, sys, pathlib
    if __import__("os").name == "nt":
        pytest.skip("about computers that are not Windows")
    root = pathlib.Path(__file__).resolve().parent.parent
    monkeypatch.syspath_prepend(str(root))
    monkeypatch.setenv("PENNYWORTH_DATA_DIR", str(tmp_path))
    run = importlib.import_module("run")
    run._remember_location()          # not Windows -> nothing written
    assert not (tmp_path / "program_location.txt").exists()
    run._remember_location(force=True)
    assert (tmp_path / "program_location.txt").read_text(encoding="utf-8").strip() == str(root)


def test_icon_files_served(tmp_path, monkeypatch):
    monkeypatch.setenv("PENNYWORTH_DATA_DIR", str(tmp_path))
    from app.server import create_app
    c = create_app().test_client()
    for u in ("/static/favicon.ico", "/static/icon-256.png", "/static/manifest.webmanifest"):
        assert c.get(u, headers={"Host": "127.0.0.1:48765"}).status_code == 200, u


# ------------------------------------------------------------------ 換匯
def _jpy_account(client, name="Cube Bank JPY"):
    r = client.post("/api/accounts", json={"name": name, "currency": "JPY"}, headers=H)
    assert r.status_code == 201
    return r.get_json()["id"]


def _acct_id(client, name):
    return next(a["id"] for a in client.get("/api/state").get_json()["accounts"] if a["name"] == name)


def test_bank_rates_board_history_and_dedupe(client):
    put = lambda **kw: client.put("/api/fx/rates", json={"bank": "Cube Bank", "currency": "JPY", **kw}, headers=H)
    assert put(buy="0.2052", sell="0.2072").get_json()["saved"] == ["buy", "sell"]
    assert put(buy="0.2052", sell="0.2072").get_json()["saved"] == []            # same numbers, same day: not recorded twice
    assert put(sell="0.2080").get_json()["saved"] == ["sell"]
    b = client.get("/api/fx/board?currency=JPY").get_json()
    cube = next(x for x in b["banks"] if x["bank"] == "Cube Bank")
    assert cube["buy"]["rate"] == 0.2052 and cube["sell"]["rate"] == 0.2080
    assert [x["name"] for x in b["banks"]] == ["國泰世華", "富邦", "永豐", "中信"]
    assert next(x for x in b["banks"] if x["bank"] == "Fuban Bank")["sell"] is None
    h = client.get("/api/fx/history?bank=Cube%20Bank&currency=JPY&side=sell&days=7").get_json()
    assert h["points"][-1]["rate"] == 0.2080 and h["high"] == 0.2080
    for bad in ({"bank": "Nope Bank", "currency": "JPY", "sell": "1"}, {"bank": "Cube Bank", "currency": "TWD", "sell": "1"},
                {"bank": "Cube Bank", "currency": "JPY", "sell": "-1"}, {"bank": "Cube Bank", "currency": "JPY", "sell": "abc"}):
        assert client.put("/api/fx/rates", json=bad, headers=H).status_code == 400


def test_exchange_buy_and_sell_foreign_currency(client):
    jpy = _jpy_account(client)
    cube = _acct_id(client, "Cube Bank")
    before = {a["name"]: a["balance"] for a in client.get("/api/state").get_json()["accounts"]}
    r = client.post("/api/exchange", json={"bank": "cube bank", "account_id": cube, "to_account_id": jpy, "amount": "10000", "rate": "0.2072"}, headers=H)
    assert r.status_code == 201 and r.get_json()["side"] == "sell"
    accts = {a["name"]: a["balance"] for a in client.get("/api/state").get_json()["accounts"]}
    assert accts["Cube Bank"] == before["Cube Bank"] - 10000 and accts["Cube Bank JPY"] == 48263       # 10000 / 0.2072, rounded
    # the bank actually gave 48,260: the typed amount wins over the calculation
    client.post("/api/exchange", json={"bank": "Cube Bank", "account_id": cube, "to_account_id": jpy, "amount": "10000", "to_amount": "48260", "rate": "0.2072"}, headers=H)
    assert {a["name"]: a["balance"] for a in client.get("/api/state").get_json()["accounts"]}["Cube Bank JPY"] == 48263 + 48260
    # selling yen back: bank BUYS at 0.2052
    r = client.post("/api/exchange", json={"bank": "Cube Bank", "account_id": jpy, "to_account_id": cube, "amount": "50000", "rate": "0.2052"}, headers=H)
    assert r.get_json()["side"] == "buy"
    accts = {a["name"]: a["balance"] for a in client.get("/api/state").get_json()["accounts"]}
    assert accts["Cube Bank"] == before["Cube Bank"] - 20000 + 10260
    b = client.get("/api/fx/board?currency=JPY").get_json()["banks"][0]
    assert b["sell"]["rate"] == 0.2072 and b["buy"]["rate"] == 0.2052 and b["sell"]["source"] == "exchange"
    tx = client.get("/api/transactions?type=transfer&q=%E6%8F%9B%E5%8C%AF%20").get_json()["items"]
    assert len(tx) == 3 and tx[0]["note"].startswith("換匯 Cube Bank JPY @")


def test_exchange_rejects_bad_input(client):
    jpy = _jpy_account(client)
    cube, cash = _acct_id(client, "Cube Bank"), _acct_id(client, "Cash")
    ok = {"bank": "Cube Bank", "account_id": cube, "to_account_id": jpy, "amount": "100", "rate": "0.2"}
    for patch in ({"rate": "0"}, {"rate": ""}, {"amount": "0"}, {"amount": "x"}, {"bank": "Nope"},
                  {"to_account_id": cash},                                     # TWD -> TWD is not an exchange
                  {"to_account_id": None}):
        assert client.post("/api/exchange", json={**ok, **patch}, headers=H).status_code == 400, patch
    assert client.post("/api/exchange", json=ok).status_code == 403          # still needs the header
    assert client.get("/api/transactions?type=transfer&q=%E6%8F%9B%E5%8C%AF").get_json()["total"] == 0   # nothing half-saved


def test_restoring_an_old_backup_recreates_rate_table(client):
    import sqlite3
    book = client.application.config["book"]
    name = book.backup("old").name
    c = sqlite3.connect(str(book.backup_dir / name)); c.execute("DROP TABLE bank_rates"); c.commit(); c.close()
    client.post("/api/backups/restore", json={"name": name}, headers=H)
    assert client.get("/api/fx/board?currency=JPY").status_code == 200


# --------------------------------------------------- reading the banks' pages
def test_bankfetch_parses_rows_and_survives_failures():
    from app import bankfetch as bf
    html = ('<html><head><script>var 日圓=1</script></head><body><div>牌價時間 2026年11月12日 14:34:41</div>'
            '<select><option>日圓 (JPY)</option><option>美元 (USD)</option></select>'
            '<table><tr><td>美元 (USD)</td><td>31.12</td><td>31.32</td></tr>'
            '<tr><td>日圓 (JPY)</td><td>0.2085</td><td>0.2045</td><td>0.2032</td><td>0.2098</td></tr></table></body></html>')
    r = bf.parse_rate(html, "JPY")
    assert (r["buy"], r["sell"], r["quoted_at"]) == (0.2045, 0.2085, "2026-11-12T14:34:41")   # smaller = bank buys
    assert bf.parse_rate(html, "USD", reference=31.0)["sell"] == 31.32
    with pytest.raises(bf.FetchError):
        bf.parse_rate("<html><body>日圓 --</body></html>", "JPY")
    with pytest.raises(bf.FetchError):
        bf.parse_rate(html, "JPY", reference=5.0)                                               # numbers far from the market price are ignored
    boom = lambda u: (_ for _ in ()).throw(OSError("offline"))
    ok = bf.fetch_bank("Cube Bank", "JPY", getters=(lambda u: "", lambda u: html))
    assert ok["ok"] and ok["via"] == "browser"
    bad = bf.fetch_bank("Cube Bank", "JPY", getters=(boom, boom))
    assert not bad["ok"] and "連不上" in bad["error"]


def test_fetch_endpoint_saves_what_it_read_and_keeps_going_when_a_bank_fails(client):
    def fake(ccy, ref):
        return [{"bank": "Cube Bank", "ok": True, "buy": 0.2045, "sell": 0.2085, "quoted_at": None, "via": "http", "error": None, "url": "u"},
                {"bank": "Fuban Bank", "ok": False, "buy": None, "sell": None, "quoted_at": None, "via": None, "error": "頁面裡找不到", "url": "u"}]
    client.application.config["fx_fetcher"] = fake
    r = client.post("/api/fx/fetch", json={"currency": "JPY"}, headers=H).get_json()
    assert r["saved"] == ["Cube Bank"] and [x["ok"] for x in r["results"]] == [True, False]
    b = client.get("/api/fx/board?currency=JPY").get_json()["banks"]
    assert b[0]["sell"]["rate"] == 0.2085 and b[0]["sell"]["source"] == "web" and b[1]["sell"] is None
    # a typed correction wins afterwards
    client.put("/api/fx/rates", json={"bank": "Cube Bank", "currency": "JPY", "sell": "0.2072"}, headers=H)
    assert client.get("/api/fx/board?currency=JPY").get_json()["banks"][0]["sell"]["rate"] == 0.2072
    assert client.post("/api/fx/fetch", json={"currency": "TWD"}, headers=H).status_code == 400
    assert client.post("/api/fx/fetch", json={"currency": "JPY"}).status_code == 403


def _fake_banks(ok=True, err="頁面裡找不到"):
    def fake(ccy, ref):
        return [{"bank": b, "ok": ok, "buy": 0.2045 if ok else None, "sell": 0.2085 if ok else None, "quoted_at": None, "via": "http",
                 "error": None if ok else err, "url": "u"} for b in ("Cube Bank", "Fuban Bank", "Sinopac Bank", "CTBC Bank")]
    return fake


def test_daily_auto_update_runs_once_a_day_and_respects_the_switch(client):
    app = client.application
    fx = app.config["fxauto"]
    assert fx.info()["enabled"] and fx.currencies() == []                 # no foreign account yet: nothing to do
    assert not fx.due()
    _jpy_account(client)
    assert fx.currencies() == ["JPY"] and fx.due()
    app.config["fx_fetcher"] = _fake_banks()
    assert fx.run_if_due() is True
    info = client.get("/api/fx/auto").get_json()
    assert info["done_today"] and info["state"] == "ok" and info["results"]["JPY"][0]["sell"] == 0.2085
    assert client.get("/api/fx/board?currency=JPY").get_json()["banks"][0]["sell"]["source"] == "web"
    assert not fx.due()                                                   # this half of the day is done: no second run
    # the other half of the day gets its own update (twice a day)
    from app import fxauto as fa
    from datetime import datetime
    other = datetime.now().replace(hour=15 if datetime.now().hour < 13 else 9)
    monkey_slot = fa.current_slot
    fa.current_slot = lambda now=None: monkey_slot(other)
    try:
        assert fx.due() and fx.run_if_due() and fx.info()["done_count"] == 2
        assert not fx.due()
    finally:
        fa.current_slot = monkey_slot
    client.put("/api/fx/auto", json={"enabled": False}, headers=H)
    book = app.config["book"]
    with book.session() as c:
        book.set_setting(c, "fx_auto_done", "")                           # pretend nothing was done yet today
    assert not fx.due()                                                   # ... but the switch is off
    client.put("/api/fx/auto", json={"enabled": True}, headers=H)
    assert fx.due()


def test_daily_auto_update_offline_and_failures_retry_later_but_never_raise(client):
    app = client.application
    fx = app.config["fxauto"]
    _jpy_account(client)
    app.config["fx_fetcher"] = _fake_banks(False, "連不上網站（請確認有網路）")
    assert fx.run_once() is False and fx.status["state"] == "offline"
    assert not fx.due()                                                   # waits before the next try
    assert not fx.done_today()                                            # still counts as not done, so it will retry
    fx.status["last_try"] = "2000-01-01T00:00:00"
    app.config["fx_fetcher"] = _fake_banks(False, "頁面裡找不到")
    assert fx.run_once() is False and fx.status["state"] == "error"
    app.config["fx_fetcher"] = lambda c, r: (_ for _ in ()).throw(RuntimeError("boom"))
    assert fx.run_once() is False                                         # a crash inside a fetch is contained
    assert client.get("/api/state").status_code == 200


def test_default_colour_is_grey_for_everyone_but_the_owner(monkeypatch):
    from app import config
    monkeypatch.setattr(config, "HAS_PROFILE", False)
    assert config.default_ui_color() == "#ECEEF0"
    monkeypatch.setattr(config, "HAS_PROFILE", True)
    monkeypatch.setattr(config, "MODE", "owner")
    assert config.default_ui_color() == "#E6E6FA"          # the owner's own book keeps lavender
    monkeypatch.setattr(config, "MODE", "public")          # the "as others see it" preview shows what users get
    assert config.default_ui_color() == "#ECEEF0"


def test_reset_to_lavender_button_is_gone_but_custom_colour_stays():
    from pathlib import Path
    js = (Path(__file__).resolve().parent.parent / "app" / "static" / "app.js").read_text(encoding="utf-8")
    assert "重設為薰衣草紫" not in js
    assert "自訂 Hex 色碼" in js and "swatches" in js


def test_feedback_link_is_exposed_only_when_configured(client, monkeypatch):
    from app import config
    monkeypatch.setattr(config, "FEEDBACK_URL", "")
    assert client.get("/api/state").get_json()["feedback_url"] == ""
    monkeypatch.setattr(config, "FEEDBACK_URL", "https://docs.google.com/forms/d/e/abc/viewform")
    assert client.get("/api/state").get_json()["feedback_url"].endswith("/viewform")


def test_shipped_feedback_form_is_a_public_fill_in_link():
    from app import config
    assert config.FEEDBACK_URL.startswith("https://docs.google.com/forms/d/e/") and config.FEEDBACK_URL.endswith("/viewform")
    assert "/edit" not in config.FEEDBACK_URL            # never ship the owner's editing link


def test_connection_test_reports_where_a_sync_would_land(synced):
    b, s, sh = synced
    with b.session() as c:
        cash = b.list_accounts(c)[0]["id"]
    b.add_transaction(dict(type="income", amount=5, account_id=cash))
    b.add_transaction(dict(type="income", amount=6, account_id=cash))
    # the tab was renamed in Google Sheets after Tallomi wrote it: the setting still says "Pennyworth"
    s.push_all()
    sh.ws["Tallomi"] = sh.ws.pop("Pennyworth"); sh.ws["Tallomi"].title = "Tallomi"
    r = s.test()
    assert r["exists"] is False and r["worksheet"] == "Pennyworth" and r["suggest"] == ["Tallomi"] and r["local_rows"] == 2
    s.save_config(worksheet="Tallomi")
    r = s.test()
    assert r["exists"] and r["format"] == "tallomi" and r["sheet_rows"] == 2 == r["local_rows"] and "suggest" not in r
    b.add_transaction(dict(type="income", amount=7, account_id=cash))              # not synced yet: the report shows the gap
    r = s.test()
    assert r["sheet_rows"] == 2 and r["local_rows"] == 3
    s.push_all()
    assert s.test()["sheet_rows"] == 3 and len(sh.ws["Tallomi"].values) == 4 and "Pennyworth" not in sh.ws     # synced into the renamed tab, no new tab
    sh.ws["Notes"] = type(sh.ws["Tallomi"])("Notes"); sh.ws["Notes"].values = [["my", "notes"]]
    s.save_config(worksheet="Notes")
    assert s.test()["format"] == "other"                                              # someone else's data: shown before anything is overwritten
    with pytest.raises(BookError):
        s.push_all()
