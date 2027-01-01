// Tallomi phone version: keeps every file of this version so it opens and works with no network.
// A new version is downloaded in the background (only the files that changed: the rest is copied from the version in use) and starts when the
// person taps "立即更新", when the app is put away, or when it is closed and reopened.
const VERSION = '1.81.142';
const CACHE = 'pennyworth-phone-' + VERSION;
const HASHES = {"./":"f344d380abf439313ae7","./app.zip":"e69f464ad3237e82ba7a","./bundle.zip":"5446013968d064365115","./check-worker.js":"06b39eea0254aed63e72","./check.html":"c7e0f7315a8df2564d03","./check.js":"6deede2619ea8d47b7be","./index.html":"f344d380abf439313ae7","./manifest.webmanifest":"d04b3e9242ab48be6ab1","./phone-boot.js":"3c6351d6d8fd5b682709","./phone-worker.js":"1bd79cf263a19dcd25f2","./pyodide/click-8.3.1-py3-none-any.whl":"5ef60b3b53c73c07e4d6","./pyodide/jinja2-3.1.6-py3-none-any.whl":"8b25d9206c928a267f6b","./pyodide/libopenssl-1.1.1w.zip":"b45d7b987ff32bf43c40","./pyodide/markupsafe-3.0.2-cp313-cp313-pyemscripten_2025_0_wasm32.whl":"7f8172d16b54068024b7","./pyodide/pyodide-lock.json":"14d2c2dba101277999e1","./pyodide/pyodide.asm.js":"356c42f69e1695397e9d","./pyodide/pyodide.asm.wasm":"54309a5a2cfd757b1f0f","./pyodide/pyodide.mjs":"510ca14305230018f50c","./pyodide/pyodide_http-0.2.2-py3-none-any.whl":"386005067f118102bdbc","./pyodide/python_stdlib.zip":"831fd1e535084b972f87","./pyodide/sqlite3-1.0.0-cp313-cp313-pyemscripten_2025_0_wasm32.whl":"3d64fee45743c2d96621","./pyodide/ssl-1.0.0-cp313-cp313-pyemscripten_2025_0_wasm32.whl":"aebcda0b42e9409aa82c","./static/app-ahead.js":"3ffb853d9d0b37502f4c","./static/app-all.js":"9d4aa4b8bb50977c32b4","./static/app-candle.js":"542b93f92a46cc3017e4","./static/app-cells.js":"6b439cc89a9c711cb252","./static/app-checks.js":"4ac7160b6c9f6e8265db","./static/app-claim.js":"1e84672ea9dec96bea57","./static/app-connect.js":"4fcdd5aca71d5f423a53","./static/app-desk.js":"69d9b9fb9aeab3a79c9e","./static/app-diag.js":"f6032ba47bf4affdae84","./static/app-future.js":"04b942c8f78c4ad5e53a","./static/app-gifts.js":"73032314324f9eafd60a","./static/app-guess.js":"700f1c111f4abd57e90b","./static/app-insights.js":"341f2faa87cb1565bd33","./static/app-lines.js":"9740f16f409cd63b9a76","./static/app-locker.js":"467f06efa99454485d9e","./static/app-mini.js":"b5344b2fab6eaea393fd","./static/app-owe.js":"82b42aaf779eea08f321","./static/app-paysplit.js":"d7e186baa4285094e8d9","./static/app-photo.js":"e9870878919662d722e0","./static/app-plan.js":"d512931d61e0e086c763","./static/app-play.js":"33e28ed30931cdd50619","./static/app-prefetch.js":"295f94e5d642af8ac70c","./static/app-rooms.js":"e172b284e58cf958101d","./static/app-scan.js":"d75fa0079a0d405f50f9","./static/app-scenes.js":"1e1ee30693b631188b26","./static/app-sentence.js":"f2a24a9191342c6d3032","./static/app-shelf.js":"bc6bc0ee20d5c00ed712","./static/app-skin-edit.js":"0c7ecce48a73cef0f9df","./static/app-skin-ext.js":"5d1ceb83273b4b72a3ca","./static/app-tidy.js":"57fc16b1513ae44405eb","./static/app-together.js":"6cb2f330c5ea17c47e7b","./static/app-toys.js":"23b6ce3a5aa2dfb9ac68","./static/app-tripcash.js":"249e97d44451eea53884","./static/app-views.js":"740fc289816bf0b5ef96","./static/app-week.js":"0efba8e691e1efed10c0","./static/app-year.js":"0daf11fa1f4d37d2e6b4","./static/apple-touch-icon.png":"615a74abc1aafefa5aad","./static/demo.js":"a8c21cd26fe7f9c46136","./static/emoji-pack.js":"ecfe128146221af0144d","./static/emoji/LICENSE.txt":"d3946a51f4baf91713b5","./static/favicon.ico":"6b4b38525633d10c566f","./static/icon-192.png":"6b428529a07f898efae4","./static/icon-256.png":"95c9ebbf35d2ae54c158","./static/icon-48.png":"0ee1a117b9babe0ab7a8","./static/icon-512.png":"febbc0aebfb132d481d7","./static/icon-maskable-512.png":"ebaf16d9794a52ad527c","./static/local-worker.js":"07e55d233468ed595dad","./static/manifest.webmanifest":"415e32165c4183e2cdb1","./static/skin.css":"372c680c2761fef99354","./static/style.css":"43884b6ad09120957751","./static/theme.js":"01e29d862d6f2f35d62a","./static/vendor/chart.LICENSE.md":"41a84aa2caba645f966a","./static/vendor/chart.umd.js":"338399fb5bafe598d21c","./static/vendor/fonts/IBMPlexSans-OFL.txt":"d0283623ef57e722fd0e","./static/vendor/fonts/Newsreader-OFL.txt":"26028ec4e13b650065fa","./static/vendor/fonts/ibm-plex-sans-latin-400-normal.woff2":"3b646991d30055a93a4e","./static/vendor/fonts/ibm-plex-sans-latin-500-normal.woff2":"0717336fb31fcdcde4b8","./static/vendor/fonts/ibm-plex-sans-latin-600-normal.woff2":"8960851d691c054ed38e","./static/vendor/fonts/newsreader-latin-400-normal.woff2":"e66067814f1c672d33a4","./static/vendor/fonts/newsreader-latin-500-normal.woff2":"5613e2fc8377392c02e8","./static/vendor/fonts/tallomi-round.woff":"34f47bf53a377e600436","./static/vendor/jsqr.LICENSE.txt":"c6596eb7be8581c18be7","./static/vendor/jsqr.js":"84b4697dd265fb013900","./static/vendor/qrcode.LICENSE.txt":"76b6aa33aecbc9574682","./static/vendor/qrcode.js":"79ec86f82856005b1c88","./wheels.json":"c675aa49c5dce001ae99","./wheels/blinker-1.9.0-py3-none-any.whl":"ba0efaa9080b619ff2f3","./wheels/flask-3.1.3-py3-none-any.whl":"f4bcbefc124291925f1a","./wheels/itsdangerous-2.2.0-py3-none-any.whl":"c6242fc49e35958c8b15","./wheels/werkzeug-3.1.9-py3-none-any.whl":"6392e50c78460ba618e5"};                                   // file -> fingerprint of what this build put there (phone-sw.js itself is not listed)
const KEPT = new Request(new URL('__fingerprints.json', self.registration.scope).href);

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const list = await (await fetch('precache.json', { cache: 'no-store' })).json();
    const c = await caches.open(CACHE);
    // an earlier version that kept its fingerprints: whatever did not change is copied from it instead of being downloaded again
    let before = null, beforeHashes = {};
    for (const k of await caches.keys()) {
      if (!k.startsWith('pennyworth-phone-') || k === CACHE) continue;
      const oc = await caches.open(k), rec = await oc.match(KEPT);
      if (rec) { before = oc; try { beforeHashes = await rec.json(); } catch { beforeHashes = {}; } break; }
    }
    const todo = list.slice();
    const one = async () => {
      for (let u = todo.shift(); u !== undefined; u = todo.shift()) {
        const h = HASHES[u];
        if (before && h && beforeHashes[u] === h) {
          const hit = await before.match(new Request(u), { ignoreSearch: true });
          if (hit) { await c.put(new Request(u), hit); continue; }
        }
        await c.put(new Request(u), await fetchOk(u));
      }
    };
    await Promise.all([one(), one(), one(), one(), one(), one()]);
    await c.put(KEPT, new Response(JSON.stringify(HASHES), { headers: { 'Content-Type': 'application/json' } }));   // written last: a half-finished download claims nothing
  })());
});
async function fetchOk(u) {
  const r = await fetch(new Request(u, { cache: 'reload' }));
  if (!r.ok) throw new Error(u + ' ' + r.status);
  return r;
}
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pennyworth-phone-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
// 1.81.2 (asked: an iPhone 15 Plus on the 用戶版 showed no avatar): the phone version keeps its character pictures (and receipt photos) in its own book, inside the
// page's program. A picture shown by <img>/<video> does not go through the page's fetch, so it was asked of the website — which has none — and
// never came. Such a request is now handed to the page (which asks its program) and kept here afterwards (a picture's name is its own hash, it
// never changes: shown at once next time, also before the program is up); a video's parts (Range) are cut from the kept copy.
// A book with a PIN lock answers 401 until it is unlocked: nothing is kept then.
const PICS = 'tallomi-phone-skin';
function askPage(client, path) {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => resolve(null), 60000);                 // the program can take a while to start on a phone
    ch.port1.onmessage = (m) => { clearTimeout(t); resolve(m.data); };
    client.postMessage({ type: 'pw-pic', path }, [ch.port2]);
  });
}
function picPart(req, resp, blob) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (!m) return resp;
  const a = m[1] === '' ? Math.max(0, blob.size - Number(m[2])) : Number(m[1]);
  const b = m[1] === '' || m[2] === '' ? blob.size - 1 : Math.min(Number(m[2]), blob.size - 1);
  if (a > b || a >= blob.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } });
  return new Response(blob.slice(a, b + 1), { status: 206, headers: { 'Content-Type': resp.headers.get('Content-Type') || blob.type,
    'Content-Range': `bytes ${a}-${b}/${blob.size}`, 'Content-Length': String(b - a + 1), 'Accept-Ranges': 'bytes' } });
}
async function pic(e, url) {
  const key = new Request(url.origin + url.pathname);
  const keep = url.pathname.includes('/api/skin/images/');         // a receipt (a number, not a hash) is asked for each time, never kept
  const c = await caches.open(PICS);
  const hit = keep ? await c.match(key) : null;
  if (hit) {
    const blob = await hit.clone().blob();
    if (blob.size) {
      if (keep && !picFresh.has(key.url)) picFresh.add(key.url), e.waitUntil((async () => { try { await c.delete(key); await c.put(key, new Response(blob, { headers: { 'Content-Type': blob.type, 'Accept-Ranges': 'bytes' } })); } catch { /* fine */ } })());      // (to the newest end)
      return picPart(e.request, hit, blob);
    }
    await c.delete(key);
  }
  let client = e.clientId ? await self.clients.get(e.clientId) : null;
  if (!client) client = (await self.clients.matchAll({ type: 'window' }))[0];
  const d = client ? await askPage(client, url.pathname.slice(url.pathname.indexOf('/api/')) + url.search) : null;
  if (!d || d.status !== 200 || !d.body) return new Response(null, { status: d && d.status && d.status !== 200 ? d.status : 504 });
  const type = d.type || 'application/octet-stream';
  const blob = new Blob([d.body], { type });
  const resp = new Response(blob, { headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes' } });
  if (keep && blob.size) { try { await c.put(key, resp.clone()); picTrim(c); } catch { /* kept next time */ } }
  return picPart(e.request, resp, blob);
}
// 1.81.21 C: these are copies, for showing a picture before the page's program has started (the pictures themselves are in the book's
// media folder on this phone): the newest PICS_MAX are kept; one shown again moves to the newest end. Letting one go only means it is asked
// of the page's program next time.
const PICS_MAX = 80, picFresh = new Set();          // (moved to the newest end once per start of the worker: a video asks in many parts)
let picTrimming = null;
function picTrim(c) {
  if (picTrimming) return picTrimming;
  picTrimming = (async () => {
    try { const keys = await c.keys(); for (const k of keys.slice(0, Math.max(0, keys.length - PICS_MAX))) await c.delete(k); } catch { /* next time */ }
  })().finally(() => { picTrimming = null; });
  return picTrimming;
}
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method === 'GET' && url.origin === location.origin && /\/api\/(skin\/images|receipts)\/[^/]+$/.test(url.pathname)) { e.respondWith(pic(e, url)); return; }
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('./index.html') : null);
    if (hit) return hit;
    try { return await fetch(req); } catch { return new Response('離線中，而且這個檔案還沒有存下來。', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
  })());
});
