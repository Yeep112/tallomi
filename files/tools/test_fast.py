"""1.81.19 (asked: 測試分層，每次改動先跑快速層): the fast tier of the tests — everything that needs no browser (API, database, files, scripts).

    python3 tools/test_fast.py            # the same as the whole test run, without Playwright: a few minutes (about 1 600 s -> about 100 s here)
    python3 tools/test_fast.py -k withdraw -x

How: the tests that open a browser skip themselves when `playwright` cannot be imported (that is also what the "no Playwright" run of the release flow
does), so this runs pytest with a folder in front of the path whose `playwright` only raises ModuleNotFoundError. The screen tests (the other, slower
tier) are the ordinary full run. During development: run this after every change, the screen tests only for the screens that changed
(`tools/test_changed.py`); the full run (all three kinds, cloud, 收更新) is still what a version needs before it is handed over.
Extra arguments go to pytest. The folder is made in the pytest temp area and removed at the end.
"""
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main(argv):
    stub = Path(tempfile.mkdtemp(prefix="tallomi-noplay-"))
    try:
        pkg = stub / "playwright"
        pkg.mkdir()
        (pkg / "__init__.py").write_text('raise ModuleNotFoundError("playwright is hidden on purpose by tools/test_fast.py")\n', encoding="utf-8")
        env = dict(os.environ)
        env["PYTHONPATH"] = os.pathsep.join([str(stub)] + ([env["PYTHONPATH"]] if env.get("PYTHONPATH") else []))
        base = Path(tempfile.mkdtemp(prefix="tallomi-fast-pt-"))
        try:
            cmd = [sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", f"--basetemp={base / 'pt'}", *argv]
            return subprocess.call(cmd, cwd=ROOT, env=env)
        finally:
            shutil.rmtree(base, ignore_errors=True)
    finally:
        shutil.rmtree(stub, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
