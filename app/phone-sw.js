// Tallomi phone version: keeps every file of this version so it opens and works with no network.
// A new version is downloaded in the background (only the files that changed: the rest is copied from the version in use) and starts when the
// person taps "立即更新", when the app is put away, or when it is closed and reopened.
const VERSION = '1.81.3';
const CACHE = 'pennyworth-phone-' + VERSION;
const HASHES = {"./":"b393583bdcc294cb0f10","./app.zip":"f83905b06bb51d0991aa","./bundle.zip":"cf2ea9ac6878ff356603","./check-worker.js":"06b39eea0254aed63e72","./check.html":"c7e0f7315a8df2564d03","./check.js":"6deede2619ea8d47b7be","./index.html":"b393583bdcc294cb0f10","./manifest.webmanifest":"d04b3e9242ab48be6ab1","./phone-boot.js":"4cd193e83be08ed9d851","./phone-worker.js":"d224ec41df551f9ca5d9","./pyodide/click-8.3.1-py3-none-any.whl":"5ef60b3b53c73c07e4d6","./pyodide/jinja2-3.1.6-py3-none-any.whl":"8b25d9206c928a267f6b","./pyodide/libopenssl-1.1.1w.zip":"b45d7b987ff32bf43c40","./pyodide/markupsafe-3.0.2-cp313-cp313-pyemscripten_2025_0_wasm32.whl":"7f8172d16b54068024b7","./pyodide/pyodide-lock.json":"14d2c2dba101277999e1","./pyodide/pyodide.asm.js":"356c42f69e1695397e9d","./pyodide/pyodide.asm.wasm":"54309a5a2cfd757b1f0f","./pyodide/pyodide.mjs":"510ca14305230018f50c","./pyodide/pyodide_http-0.2.2-py3-none-any.whl":"386005067f118102bdbc","./pyodide/python_stdlib.zip":"831fd1e535084b972f87","./pyodide/sqlite3-1.0.0-cp313-cp313-pyemscripten_2025_0_wasm32.whl":"3d64fee45743c2d96621","./pyodide/ssl-1.0.0-cp313-cp313-pyemscripten_2025_0_wasm32.whl":"aebcda0b42e9409aa82c","./static/app-advance.js":"494d823fc0b287896ac3","./static/app-ai.js":"a5f6e7f738f248cde40d","./static/app-balance.js":"b00c19702984a76b9f5d","./static/app-bills.js":"ae9e9bee9b180729504b","./static/app-calendar.js":"582a41294dfb3f897667","./static/app-categories.js":"80914407bcdbaa2db7fa","./static/app-compare.js":"da8b63110551340fc5e7","./static/app-diag.js":"276f9e36f064b3bfe772","./static/app-dividend.js":"0c86ad2c54f1864f9d7d","./static/app-emoji.js":"24e20803f6948ebcaf89","./static/app-events.js":"91ba4eb2e622d67c7846","./static/app-exchange.js":"b20fa0d3c4380d9d01bd","./static/app-extras.js":"916370001e0d7bcd6c42","./static/app-goals.js":"434ee2daf417f5973b32","./static/app-guide.js":"a9e55bc3d6d05266f122","./static/app-home.js":"4d059465c963395be3bb","./static/app-icons.js":"0623afa20a21821220b6","./static/app-import.js":"3e1e045f080ea728c4d3","./static/app-invest.js":"35b08c9648421cb484f9","./static/app-list.js":"e1044ec86c78a9565f4c","./static/app-listkeys.js":"5fba7fb5a2e7c1b0eb14","./static/app-local.js":"dc52713597169b7d37b4","./static/app-lock.js":"08ad07fa0edc30230d9a","./static/app-market.js":"b48b36a5b7958a98ea1a","./static/app-mode.js":"cda47ba3aea3d0b343cc","./static/app-networth.js":"06d3469d1cbefc2a36b2","./static/app-offline.js":"8a710ba1e39bff48897b","./static/app-onboard.js":"525c94e8f1895b4c7397","./static/app-onphone.js":"b0abf01f0ffa43914d06","./static/app-palette.js":"3218130c049ca9044d5d","./static/app-periods.js":"a7e8ae1321591bd83a21","./static/app-phone.js":"1d133ec307a61639ad7a","./static/app-prefetch.js":"226bfbdb5e4cbe8a7ccc","./static/app-quick.js":"19fec5a539b680ab916a","./static/app-recurring.js":"9432863a575b41aee6de","./static/app-rules.js":"57f60a3b85c17cd915a4","./static/app-skin.js":"c4214529501d3c23a16b","./static/app-tags.js":"48496eabb8a7d4639658","./static/app-tiles.js":"073494e862c319889cbe","./static/app-update.js":"c6061c5cfbfad12dd47b","./static/app.js":"62f03e31a67b1036b0ed","./static/apple-touch-icon.png":"615a74abc1aafefa5aad","./static/emoji-pack.js":"ecfe128146221af0144d","./static/emoji/LICENSE.txt":"d3946a51f4baf91713b5","./static/favicon.ico":"6b4b38525633d10c566f","./static/icon-192.png":"6b428529a07f898efae4","./static/icon-256.png":"95c9ebbf35d2ae54c158","./static/icon-48.png":"0ee1a117b9babe0ab7a8","./static/icon-512.png":"febbc0aebfb132d481d7","./static/icon-maskable-512.png":"ebaf16d9794a52ad527c","./static/local-worker.js":"0a7258ef2194b52836f1","./static/manifest.webmanifest":"415e32165c4183e2cdb1","./static/skin.css":"7e702bf4b7e9936e5988","./static/style.css":"b8181d8e0a93dca29548","./static/theme.js":"fe4a3137f96a1b6c27d5","./static/vendor/chart.LICENSE.md":"41a84aa2caba645f966a","./static/vendor/chart.umd.js":"338399fb5bafe598d21c","./static/vendor/fonts/IBMPlexSans-OFL.txt":"d0283623ef57e722fd0e","./static/vendor/fonts/Newsreader-OFL.txt":"26028ec4e13b650065fa","./static/vendor/fonts/ibm-plex-sans-latin-400-normal.woff2":"3b646991d30055a93a4e","./static/vendor/fonts/ibm-plex-sans-latin-500-normal.woff2":"0717336fb31fcdcde4b8","./static/vendor/fonts/ibm-plex-sans-latin-600-normal.woff2":"8960851d691c054ed38e","./static/vendor/fonts/newsreader-latin-400-normal.woff2":"e66067814f1c672d33a4","./static/vendor/fonts/newsreader-latin-500-normal.woff2":"5613e2fc8377392c02e8","./static/vendor/fonts/tallomi-round.woff":"34f47bf53a377e600436","./static/vendor/qrcode.LICENSE.txt":"76b6aa33aecbc9574682","./static/vendor/qrcode.js":"79ec86f82856005b1c88","./wheels.json":"c675aa49c5dce001ae99","./wheels/blinker-1.9.0-py3-none-any.whl":"ba0efaa9080b619ff2f3","./wheels/flask-3.1.3-py3-none-any.whl":"f4bcbefc124291925f1a","./wheels/itsdangerous-2.2.0-py3-none-any.whl":"c6242fc49e35958c8b15","./wheels/werkzeug-3.1.9-py3-none-any.whl":"6392e50c78460ba618e5"};                                   // file -> fingerprint of what this build put there (phone-sw.js itself is not listed)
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
  if (hit) { const blob = await hit.clone().blob(); if (blob.size) return picPart(e.request, hit, blob); await c.delete(key); }
  let client = e.clientId ? await self.clients.get(e.clientId) : null;
  if (!client) client = (await self.clients.matchAll({ type: 'window' }))[0];
  const d = client ? await askPage(client, url.pathname.slice(url.pathname.indexOf('/api/')) + url.search) : null;
  if (!d || d.status !== 200 || !d.body) return new Response(null, { status: d && d.status && d.status !== 200 ? d.status : 504 });
  const type = d.type || 'application/octet-stream';
  const blob = new Blob([d.body], { type });
  const resp = new Response(blob, { headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes' } });
  if (keep && blob.size) { try { await c.put(key, resp.clone()); } catch { /* kept next time */ } }
  return picPart(e.request, resp, blob);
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
