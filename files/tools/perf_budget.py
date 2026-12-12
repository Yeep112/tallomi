"""1.81.19 (asked 2026-12-13: 設一個預算，之後每版比對): how long the screens' reads take on a big book, against a budget.

    python3 tools/perf_budget.py                 # 20 000 entries (what `tests/test_perf_budget.py` runs, in a few seconds)
    python3 tools/perf_budget.py --rows 200000   # a bigger book (the 用戶版 runs the same Python in Pyodide, a few times slower than this)
    python3 tools/perf_budget.py --json          # the numbers as JSON

It makes a book in a temporary folder (deleted at the end), puts N entries in with one bulk insert (several years, 8 categories, 4 accounts, some
transfers, notes and tags), then times each read the screens make, three times: the FIRST one (cold, what opening the app costs) is compared with the budget. The budget (seconds, for 20 000 entries on this
computer) is in `tests/perf_budget.json`; the test allows a factor for slower machines (Pyodide on a phone is roughly 3-6 times slower than CPython).
Exit code 1 when something is over its budget.
"""
import argparse
import json
import random
import shutil
import sys
import tempfile
import time
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

CATS = ["餐飲", "交通", "購物", "居住", "水電", "娛樂", "醫療", "教育"]
NOTES = ["午餐", "捷運", "全聯", "房租", "電費", "電影", "掛號", "書"]


def build(rows: int, folder: Path):
    from app.server import create_app
    app = create_app(folder)
    c = app.test_client()
    c.environ_base["HTTP_X_PENNYWORTH"] = "1"
    c.put("/api/settings", json={"onboarded": True, "tips_off": True})
    names = ["現金", "郵局", "富邦", "玉山"]
    ids = []
    for n in names:
        ids.append(c.post("/api/accounts", json={"name": n, "currency": "TWD", "opening": "10000"}).get_json()["id"])
    book = app.config["book"]
    rnd = random.Random(7)
    start = date.today() - timedelta(days=365 * 6)
    now = "2026-01-01T00:00:00"
    data = []
    for i in range(rows):
        day = start + timedelta(days=rnd.randrange(365 * 6))
        t = f"{day.isoformat()}T{rnd.randrange(8, 22):02d}:{rnd.randrange(60):02d}:00"
        k = rnd.random()
        a = rnd.choice(ids)
        amt = rnd.randrange(20, 3000) * 100
        if k < 0.9:
            ci = rnd.randrange(len(CATS))
            data.append((t, "expense", CATS[ci], NOTES[ci] + str(i % 50), amt, a, None, None, now, now, "", "", 0, 0, None, 0, "", None, None))
        elif k < 0.95:
            data.append((t, "income", "薪資", "薪水", amt * 10, a, None, None, now, now, "", "", 0, 0, None, 0, "", None, None))
        else:
            b = rnd.choice([x for x in ids if x != a])
            data.append((t, "transfer", "", "轉帳", amt, a, b, amt, now, now, "", "", 0, 0, None, 0, "", None, None))
    cols = "time,type,category,note,amount_minor,account_id,to_account_id,to_amount_minor,created_at,updated_at,advance,counterparty,no_budget,no_stats,settle_of,written_off,due_date,bill_id,auto_account_id"
    with book.session() as conn:
        conn.executemany(f"INSERT INTO transactions({cols}) VALUES({','.join('?' * 19)})", data)
    return app, c


def reads(year: int):
    return {
        "state": "/api/state",
        "list_page": "/api/transactions?limit=50",
        "list_search": "/api/transactions?q=%E5%8D%88%E9%A4%90&limit=50",
        "list_filter": f"/api/transactions?type=expense&date_from={year}-01-01&date_to={year}-12-31&limit=50",
        "report_month": "/api/reports/breakdown",
        "report_year": f"/api/reports/trend?year={year}",
        "report_compare": "/api/reports/compare",
        "withdraw_report": f"/api/withdraw-report?year={year}",
    }


def measure(client, year: int, repeat: int = 3) -> dict:
    """{name: seconds of the FIRST read (cold: nothing kept yet, which is what opening the app costs)}; the best of the repeats is in `warm`."""
    cold, warm = {}, {}
    for name, url in reads(year).items():
        times = []
        for _ in range(repeat):
            t0 = time.perf_counter()
            r = client.get(url)
            times.append(time.perf_counter() - t0)
            if r.status_code >= 500:
                raise RuntimeError(f"{url} -> {r.status_code}")
        cold[name], warm[name] = round(times[0], 4), round(min(times), 4)
    return {"cold": cold, "warm": warm}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--rows", type=int, default=20000)
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--factor", type=float, default=1.0, help="multiply the budget (a slower machine)")
    a = ap.parse_args(argv)
    folder = Path(tempfile.mkdtemp(prefix="tallomi-perf-"))
    try:
        t0 = time.perf_counter()
        app, c = build(a.rows, folder / "b")
        built = time.perf_counter() - t0
        m = measure(c, date.today().year)
        got = m["cold"]
        budget = json.loads((ROOT / "tests" / "perf_budget.json").read_text(encoding="utf-8"))["seconds_20000"]
        scale = a.rows / 20000
        over = {k: (v, round(budget[k] * a.factor * max(1, scale), 3)) for k, v in got.items() if k in budget and v > budget[k] * a.factor * max(1, scale)}
        if a.json:
            print(json.dumps({"rows": a.rows, "built": round(built, 2), "seconds": got, "warm": m["warm"], "over": over}, ensure_ascii=False, indent=1))
        else:
            print(f"{a.rows} entries (built in {built:.1f}s)")
            for k, v in got.items():
                b = budget.get(k)
                print(f"  {k:16s} {v * 1000:8.1f} ms (again: {m['warm'][k] * 1000:.1f})" + (f"   budget {b * a.factor * max(1, scale) * 1000:.0f} ms" if b else "") + ("   <-- OVER" if k in over else ""))
        return 1 if over else 0
    finally:
        shutil.rmtree(folder, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
