"""1.81.19 (asked: 效能預算，之後每版比對): a book of 20 000 entries opens and answers each screen's read within the budget of tests/perf_budget.json
(a factor of 6 for a slower or busy computer, a test run's other work included), so a change that makes the reads clearly slower is caught."""
import json
import shutil
import sys
import tempfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))


def test_the_reads_of_a_20000_entry_book_stay_within_the_budget(tmp_path):
    import perf_budget as pb
    app, c = pb.build(20000, tmp_path / "b")
    m = pb.measure(c, date.today().year, repeat=2)
    budget = json.loads((ROOT / "tests" / "perf_budget.json").read_text(encoding="utf-8"))["seconds_20000"]
    assert set(budget) == set(pb.reads(2026)), "every read has a budget"
    over = {k: (v, budget[k] * 6) for k, v in m["cold"].items() if v > budget[k] * 6}
    assert not over, f"slower than 6x the budget (seconds, limit): {over} — see tools/perf_budget.py"
    again = {k: v for k, v in m["warm"].items() if v > 0.5}
    assert not again, again


def test_the_tool_reports_the_numbers_and_cleans_up(tmp_path, capsys):
    import perf_budget as pb
    before = set(Path(tempfile.gettempdir()).glob("tallomi-perf-*"))
    assert pb.main(["--rows", "500", "--factor", "100", "--json"]) == 0
    out = json.loads(capsys.readouterr().out)
    assert out["rows"] == 500 and set(out["seconds"]) == set(pb.reads(2026)) and out["over"] == {}
    assert set(Path(tempfile.gettempdir()).glob("tallomi-perf-*")) == before            # its temporary folder is gone
