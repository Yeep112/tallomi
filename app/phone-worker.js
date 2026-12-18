// Tallomi phone version: runs the program's Python (Pyodide) off the main thread. The book is a SQLite file kept in the
// browser's own storage (IndexedDB), and every request the page makes to /api/... is answered here by the real program.
import { loadPyodide } from './pyodide/pyodide.mjs';

let py, handle, ready = null, saving = Promise.resolve();
const say = (type, m, p) => postMessage(p == null ? { type, m } : { type, m, p });      // (p: how far a download is, 0–1, for the bar)

// 1.81.4 (asked: the first opening downloads about 19 MB and the screen only said 「載入程式…」): while the program is being fetched the
// splash says how far it is. Every file this worker asks its own site for is counted as it arrives (a copy of the answer is read beside
// the real one, which is handed on untouched); the whole is known from the build (bootBytes). Nothing is counted once the program runs.
const dl = { on: false, got: 0, sum: 0, expect: 0, said: 0 };
const realFetch = self.fetch.bind(self);
self.fetch = async (input, init) => {
  const r = await realFetch(input, init);
  try {
    const url = new URL(typeof input === 'string' ? input : input.url, self.location.href);
    if (!dl.on || !r.ok || !r.body || (init && init.method && init.method !== 'GET') || url.origin !== self.location.origin) return r;
    dl.sum += Number(r.headers.get('content-length')) || 0;
    const rd = r.clone().body.getReader();
    (async () => { try { for (;;) { const { done, value } = await rd.read(); if (done) break; dl.got += value.byteLength; dlTell(); } } catch { /* the real answer says what went wrong */ } })();
  } catch { /* counting never gets in the way of loading */ }
  return r;
};
function dlTell(force) {
  const now = Date.now();
  if (!dl.on || (!force && now - dl.said < 200)) return;
  dl.said = now;
  const all = Math.max(dl.expect, dl.sum, dl.got), mb = (n) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0);
  if (all > 0) say('stage', `載入程式… ${Math.min(99, Math.floor(dl.got / all * 100))}%（已下載 ${mb(dl.got)}／${mb(all)} MB）`, Math.min(0.99, dl.got / all));
}

async function fetchBytes(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('下載失敗：' + url);
  return new Uint8Array(await r.arrayBuffer());
}

// 1.81.55 (使用者 2026-12-18：先在診斷紀錄量每個階段花多久): when each step of the start was done, in ms since this worker started (cumulative);
// the page keeps it with the run (設定 → 關於 → 診斷紀錄 →「開啟時間」)
const T0 = performance.now(), TT = {};
const lap = (k) => { TT[k] = Math.round(performance.now() - T0); };

const LOCK_WAIT = 10000;                                  // ms to wait for a book another (closing) window still holds
async function boot() {
  // Only one window may own the book at a time: two copies saving into the same browser storage would overwrite each other.
  if (self.navigator && navigator.locks) {
    // 1.81.4: a reload (pull to refresh, 立即更新, the phone reopening the app) can start this worker before the old page's worker has
    // gone — while that one is still starting the program it holds the book for a moment longer, and the new page said "已經在另一個視窗
    // 開著" (seen in 3 of 8 quick reloads). So when the book is held, wait for it (up to LOCK_WAIT) before saying another window has it.
    const hold = (resolve) => (lock) => { if (!lock) { resolve(false); return undefined; } resolve(true); return new Promise(() => {}); };   // held until this window is closed
    let got = await new Promise((resolve) => { navigator.locks.request('pennyworth-book', { ifAvailable: true }, hold(resolve)); });
    if (!got) {
      say('stage', '等上一個視窗關閉…');
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), LOCK_WAIT);
      got = await new Promise((resolve) => { navigator.locks.request('pennyworth-book', { signal: ac.signal }, hold(resolve)).catch(() => resolve(false)); });
      clearTimeout(timer);
    }
    if (!got) throw new Error('BUSY');
  }
  lap('lock');
  say('stage', '載入程式…');
  dl.on = true;
  // Everything the program is made of is asked for right away, while Pyodide itself is still starting: the downloads and the
  // start-up do not wait for each other. A site built with a compiled copy (bundle.zip) hands over ready-made .pyc files, so the
  // phone does not have to compile the program on every start; without one, the plain wheels and app.zip are used.
  const wheelNames = ['flask', 'werkzeug', 'blinker', 'itsdangerous'].flatMap((w) => self.__wheels.filter((n) => n.startsWith(w + '-')));
  const files = (async () => {
    try { const r = await fetch('./bundle.zip'); if (r.ok) return { bundle: new Uint8Array(await r.arrayBuffer()) }; } catch { /* no bundle: the plain files */ }
    return { wheels: await Promise.all(wheelNames.map((n) => fetchBytes('./wheels/' + n))), app: await fetchBytes('./app.zip') };
  })();
  files.catch(() => {});                                // a failure is reported where the files are used; no "unhandled" noise before that
  py = await loadPyodide({ indexURL: new URL('./pyodide/', import.meta.url).href });
  lap('pyodide');
  py.FS.mkdirTree('/data');
  py.FS.mount(py.FS.filesystems.IDBFS, {}, '/data');
  // the packages and the reading of the book (browser storage) are independent of each other
  await Promise.all([
    py.loadPackage(['sqlite3', 'ssl', 'jinja2', 'markupsafe', 'click', 'pyodide-http']),
    new Promise((res, rej) => py.FS.syncfs(true, (e) => (e ? rej(e) : res()))),
  ]);
  lap('pkgs');
  const got = await files;
  lap('files'); TT.bundle = !!got.bundle; TT.mb = Math.round(dl.got / 104857.6) / 10;
  dl.on = false;                                        // everything has arrived
  say('stage', '讀取你的帳本…');
  if (got.bundle) {
    py.FS.writeFile('/tmp/bundle.zip', got.bundle);
  } else {
    py.FS.mkdirTree('/tmp/w');
    got.wheels.forEach((bytes, i) => py.FS.writeFile('/tmp/w/' + wheelNames[i], bytes));
    py.FS.writeFile('/tmp/app.zip', got.app);
  }
  py.globals.set('tz_offset_min', new Date().getTimezoneOffset());
  say('stage', '啟動中…');
  py.runPython(`
import zipfile, glob, site, sys, os, time
_tm0 = time.perf_counter(); _tm = {}
sp = site.getsitepackages()[0]
if os.path.exists('/tmp/bundle.zip'):               # compiled: sp/... goes next to the other packages, pw/... is the program
    z = zipfile.ZipFile('/tmp/bundle.zip')
    for info in z.infolist():
        if info.is_dir():
            continue
        top, _, rel = info.filename.partition('/')
        dest = os.path.join(sp if top == 'sp' else '/pw', rel)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        with open(dest, 'wb') as f:
            f.write(z.read(info))
else:
    for w in glob.glob('/tmp/w/*.whl'):
        zipfile.ZipFile(w).extractall(sp)
    zipfile.ZipFile('/tmp/app.zip').extractall('/pw')
_tm['unzip'] = round((time.perf_counter() - _tm0) * 1000)
# The browser's time zone (a fixed offset is enough for a bookkeeping day boundary)
m = int(tz_offset_min); a = abs(m)
os.environ['TZ'] = 'UTC' + ('-' if m < 0 else '') + str(a // 60) + (':%02d' % (a % 60) if a % 60 else '')
try:
    time.tzset()
except Exception:
    pass
os.environ['PENNYWORTH_PHONE'] = '1'
os.environ['PENNYWORTH_NO_OWNER_PROFILE'] = '1'
os.environ['PENNYWORTH_DATA_DIR'] = '/data'
sys.path.insert(0, '/pw')
try:                                   # let the program's own web lookups (rates) go through the browser's fetch
    import pyodide_http
    pyodide_http.patch_all()
except Exception:
    pass
# The browser reports a blocked or failed request (CORS, no network) as its own kind of error. The program only knows "could not connect":
# turn every such failure into that one, so rates and prices say "no connection, enter by hand" instead of failing.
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
  // 1.81.20: a book that still held its pictures moved them to the media folder while starting: kept in the phone's storage now (otherwise
  // the move is done again on every start until something is written)
  try { if (py.runPython("int(getattr(_app.config['book'], 'media_moved', 0) or 0)") > 0) { say('stage', '整理圖片…'); await save(); } } catch { /* next write saves it */ }
}

// keep the saving of the book in order and never overlap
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
    self.__wheels = d.wheels;
    dl.expect = Number(d.bootBytes) || 0;
    ready = boot().then(() => { lap('done'); postMessage({ type: 'timing', t: TT }); say('ready'); }).catch((e) => say('error', String((e && e.message) || e)));
    return;
  }
  const { id, method, path, headers, body } = d;
  await ready;
  if (!handle) { postMessage({ id, status: 503, headers: {}, body: new TextEncoder().encode('{"error":"尚未啟動"}') }); return; }
  try {
    const p = path.startsWith('/api/rev') ? path.replace(/([?&])wait=\d+/, '$1wait=0') : path;      // no long waiting: one request at a time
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
