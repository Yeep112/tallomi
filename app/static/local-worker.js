// Tallomi on the owner's phone while the computer is not running (1.63.0): this program's own Python (Pyodide) runs here, on the phone's copy of the book.
// The page (app-local.js) hands over: where the runtime files are (the public phone site; the same files the phone version uses), this program's Python
// files (taken from the computer, so the version always matches the book) and, when needed, a fresh snapshot of the book to install.
// Every request the page would have sent to the computer is answered here instead. The book is a SQLite file in the browser's own storage (IndexedDB).
let py, handle, ready = null, saving = Promise.resolve();
const say = (type, m) => postMessage({ type, m });

async function fetchBytes(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('下載失敗：' + url);
  return new Uint8Array(await r.arrayBuffer());
}

// 1.81.55 開啟時間: when each step of the start was done (ms since this worker started, cumulative) — kept with the run in 診斷紀錄
const T0 = performance.now(), TT = {};
const lap = (k) => { TT[k] = Math.round(performance.now() - T0); };

const LOCK_WAIT = 10000;                                  // ms to wait for a book another (closing) window still holds
async function boot(d) {
  // one window at a time owns the copy: two windows saving into the same browser storage would overwrite each other
  if (!d.demo && self.navigator && navigator.locks) {      // (demo: 示範帳本, 1.81.137 — the program alone; the person's copy of the book is not opened)
    // 1.81.4: a reload (pull to refresh, 立即更新, the phone reopening the app) can start this worker before the old page's worker has
    // gone — while that one is still starting the program it holds the book for a moment longer, and the new page said "已經在另一個視窗
    // 開著" (seen in 3 of 8 quick reloads). So when the book is held, wait for it (up to LOCK_WAIT) before saying another window has it.
    const hold = (resolve) => (lock) => { if (!lock) { resolve(false); return undefined; } resolve(true); return new Promise(() => {}); };   // held until this window is closed
    let got = await new Promise((resolve) => { navigator.locks.request('tallomi-local-book', { ifAvailable: true }, hold(resolve)); });
    if (!got) {
      say('stage', '等上一個視窗關閉…');
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), LOCK_WAIT);
      got = await new Promise((resolve) => { navigator.locks.request('tallomi-local-book', { signal: ac.signal }, hold(resolve)).catch(() => resolve(false)); });
      clearTimeout(timer);
    }
    if (!got) throw new Error('BUSY');
  }
  lap('lock');
  say('stage', '載入程式…');
  const base = d.runtime.replace(/\/?$/, '/');
  const { loadPyodide } = await import(base + 'pyodide/pyodide.mjs');
  py = await loadPyodide({ indexURL: base + 'pyodide/' });
  lap('pyodide');
  await py.loadPackage(['sqlite3', 'ssl', 'jinja2', 'markupsafe', 'click', 'pyodide-http']);
  lap('pkgs');
  py.FS.mkdirTree('/tmp/w');
  for (const w of ['flask', 'werkzeug', 'blinker', 'itsdangerous']) {
    for (const n of d.wheels.filter((x) => x.startsWith(w + '-'))) py.FS.writeFile('/tmp/w/' + n, await fetchBytes(base + 'wheels/' + n));
  }
  py.FS.writeFile('/tmp/app.zip', d.engine);
  lap('files');
  say('stage', '讀取手機上的帳本…');
  py.FS.mkdirTree('/data');
  if (!d.demo) {
    py.FS.mount(py.FS.filesystems.IDBFS, {}, '/data');
    await new Promise((res, rej) => py.FS.syncfs(true, (e) => (e ? rej(e) : res())));
  }
  lap('book');
  if (d.install) {                                    // a fresh copy of the book replaces whatever was here (only when nothing is waiting to be sent)
    py.FS.writeFile('/tmp/snap.zip', d.install);
    py.runPython(`
import zipfile, os, shutil
for n in os.listdir('/data'):
    p = os.path.join('/data', n)
    shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
zipfile.ZipFile('/tmp/snap.zip').extractall('/data')
`);
    await new Promise((res, rej) => py.FS.syncfs(false, (e) => (e ? rej(e) : res())));
  }
  if (!d.demo && !py.FS.analyzePath('/data/pennyworth.db').exists) throw new Error('手機上還沒有帳本的副本');
  py.globals.set('tz_offset_min', new Date().getTimezoneOffset());
  py.globals.set('want_bio', !!d.bio);
  py.globals.set('want_recurring', !!d.recurring);
  say('stage', '啟動中…');
  py.runPython(`
import zipfile, glob, site, sys, os, time
sp = site.getsitepackages()[0]
for w in glob.glob('/tmp/w/*.whl'):
    zipfile.ZipFile(w).extractall(sp)
zipfile.ZipFile('/tmp/app.zip').extractall('/pw')
m = int(tz_offset_min); a = abs(m)
os.environ['TZ'] = 'UTC' + ('-' if m < 0 else '') + str(a // 60) + (':%02d' % (a % 60) if a % 60 else '')
try:
    time.tzset()
except Exception:
    pass
os.environ['PENNYWORTH_PHONE'] = '1'
os.environ['PENNYWORTH_LOCAL_COPY'] = '1'
os.environ['PENNYWORTH_LOCAL_RECURRING'] = '1' if want_recurring else '0'
os.environ['PENNYWORTH_NO_OWNER_PROFILE'] = '1'
os.environ['PENNYWORTH_DATA_DIR'] = '/data'
sys.path.insert(0, '/pw')
try:                                   # the program's own web lookups (rates, prices) go through the phone's own network
    import pyodide_http
    pyodide_http.patch_all()
except Exception:
    pass
import urllib.request, urllib.error
def _as_url_error(fn):
    def wrapped(*a, **k):
        try:
            return fn(*a, **k)
        except (urllib.error.URLError, TimeoutError, ValueError):
            raise
        except Exception as e:
            raise urllib.error.URLError('%s: %s' % (type(e).__name__, str(e)[:120]))
    return wrapped
urllib.request.urlopen = _as_url_error(urllib.request.urlopen)
urllib.request.OpenerDirector.open = _as_url_error(urllib.request.OpenerDirector.open)
if want_bio:                           # this phone unlocks its own copy with Face ID / fingerprint (the phone checks it; see app-local.js)
    import json
    _p = '/data/applock.json'
    if os.path.exists(_p):
        _d = json.load(open(_p))
        if _d.get('hash'):
            _d['bio'] = True
            json.dump(_d, open(_p, 'w'))
_tm = {}
_tm1 = time.perf_counter()
from app import server
_tm['import'] = round((time.perf_counter() - _tm1) * 1000)
_tm1 = time.perf_counter()
_app = server.create_app()
_tm['create'] = round((time.perf_counter() - _tm1) * 1000)
_client = _app.test_client()
def handle(method, path, headers, body):
    r = _client.open(path, method=method, headers=dict(headers), data=(body.to_bytes() if body is not None else None))
    return r.status_code, dict(r.headers), r.get_data()
`);
  handle = py.globals.get('handle');
  lap('app');
  try { const x = py.globals.get('_tm'); Object.assign(TT, x.toJs({ dict_converter: Object.fromEntries })); x.destroy(); } catch (e) { TT.err = String(e).slice(0, 120); }
}

// the saving of the book is kept in order and never overlaps
// 1.81.16 (整合規劃 ⚡): a failed save used to be swallowed — the change was on the screen but not in the phone's storage, and was lost on the next
// start. Now the page is told (type 'savefail', with the browser's reason; 'saveok' once a later save works again) and shows 「沒存進手機，請先下載備份」.
let saveBad = false;
function save() {
  saving = saving.then(() => new Promise((res) => py.FS.syncfs(false, (e) => {
    if (e) { saveBad = true; say('savefail', String((e && (e.message || e.name || e.errno)) || e)); res(false); return; }
    if (saveBad) { saveBad = false; say('saveok'); }
    res(true);
  })));
  return saving;
}

onmessage = async (ev) => {
  const d = ev.data;
  if (d.type === 'init') {
    ready = boot(d).then(() => { lap('done'); postMessage({ type: 'timing', t: TT }); say('ready'); }).catch((e) => say('error', String((e && e.message) || e)));
    return;
  }
  const { id, method, path, headers, body } = d;
  await ready;
  if (!handle) { postMessage({ id, status: 503, headers: {}, body: new TextEncoder().encode('{"error":"手機上的程式還沒啟動"}') }); return; }
  try {
    const p = path.startsWith('/api/rev') ? path.replace(/([?&])wait=\d+/, '$1wait=0') : path;
    const res = handle(method, p, Object.entries(headers || {}), body && body.length ? body : undefined).toJs({ create_proxies: false });
    const [status, hdrs, data] = res;
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    const kept = method !== 'GET' && method !== 'HEAD' && status < 400 && !/^\/api\/lock\/(unlock|lock|unlock-biometric)/.test(path) ? await save() : true;
    if (kept === false) (hdrs instanceof Map ? hdrs.set('X-Pw-Unsaved', '1') : (hdrs['X-Pw-Unsaved'] = '1'));      // (1.81.16: this change is not in the phone's storage)
    postMessage({ id, status, headers: hdrs instanceof Map ? Object.fromEntries(hdrs) : hdrs, body: bytes }, [bytes.buffer]);
  } catch (e) {
    postMessage({ id, status: 500, headers: { 'content-type': 'application/json' }, body: new TextEncoder().encode(JSON.stringify({ error: String(e) })) });
  }
};
