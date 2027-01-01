/* Tallomi 1.81.137 — 示範帳本 (app/demo.py; 使用者 2026-12-31 19:46「1-21都做」的第 21 項). The first script of the page, and nothing at all unless the address says ?demo.
   Then this page is about a made-up book, and it keeps nothing: what it writes down for itself (localStorage, sessionStorage, IndexedDB, the kept files) is held in memory and gone when it is left, so the person's own page
   finds nothing of it afterwards, and it finds nothing of theirs — no photos, no colours, no entries waiting to be sent. Every question it asks carries X-Tallomi-Demo and is answered from the made-up book only.
   With the computer away, a phone that keeps its own copy of the program (app-local.js) starts that program once more, for the made-up book alone: without the person's book in it. */
(() => {
  'use strict';
  // 1.81.138 (使用者 2027-01-01, 第 3 項「備份先打開看，再決定要不要還原」): ?look=<the backup's name> is the same page about one of the book's own backups, only to be read (X-Tallomi-Look; on the computer only)
  let on = false, look = ''; try { const q = new URLSearchParams(location.search); on = q.has('demo'); look = q.get('look') || ''; } catch { /* an address that cannot be read is no demonstration */ }
  if (!on && !look) return;
  const SRC = (document.currentScript && document.currentScript.src) || '', LOOK = { pw_tips_off: '1', pw_intro: 'calendar,exchange,accounts,reports,categories,tags', pw_demo: '1' };
  const MARK = look ? { 'X-Tallomi-Look': look } : { 'X-Tallomi-Demo': '1' };
  // (a backup is looked at in this device's own dress: how the pages look, what is hidden — none of what was kept of the book itself)
  if (look) { delete LOOK.pw_demo; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^pw_(view_.+|color|look|skin|text|hide|hide_pages|room|cat|river_dir)$/.test(k)) LOOK[k] = localStorage.getItem(k); } } catch { /* the ordinary dress */ } }
  const back = () => { history.replaceState(null, '', location.pathname + (look ? '#/settings/data' : '')); location.reload(); };      // (the person's own page takes this one's place: 上一頁 does not lead in here again)
  const memory = (seed) => {
    const m = new Map(Object.entries(seed)), own = { getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null), setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: (k) => { m.delete(String(k)); }, clear: () => { m.clear(); }, key: (i) => { const k = [...m.keys()][i]; return k === undefined ? null : k; } };
    return new Proxy(own, {
      get: (t, k) => (k === 'length' ? m.size : k in t ? t[k] : m.get(String(k))), set: (t, k, v) => { m.set(String(k), String(v)); return true; }, has: (t, k) => k in t || m.has(String(k)), deleteProperty: (t, k) => { m.delete(String(k)); return true; },
      ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: (t, k) => (m.has(String(k)) ? { value: m.get(String(k)), enumerable: true, configurable: true, writable: true } : undefined),
    });
  };
  const put = (o, k, value) => { Object.defineProperty(o, k, { value, configurable: true }); if (o[k] !== value) throw new Error(k); };
  const idb = window.indexedDB, later = (q, ev) => setTimeout(() => { if (q[ev]) q[ev]({ target: q }); }, 0), nothing = new Promise(() => {});
  try {
    put(window, 'localStorage', memory(LOOK)); put(window, 'sessionStorage', memory({}));
    put(window, 'indexedDB', { open: () => { const q = { error: new Error('demo') }; later(q, 'onerror'); return q; }, deleteDatabase: () => { const q = {}; later(q, 'onsuccess'); return q; }, databases: () => Promise.resolve([]) });
    if ('caches' in window) put(window, 'caches', { has: () => Promise.resolve(false), open: () => Promise.reject(new Error('demo')), match: () => Promise.resolve(undefined), keys: () => Promise.resolve([]), delete: () => Promise.resolve(false) });
    if ('serviceWorker' in navigator) put(navigator, 'serviceWorker', { controller: null, ready: nothing, register: () => Promise.reject(new Error('demo')), getRegistration: () => Promise.resolve(undefined), getRegistrations: () => Promise.resolve([]), addEventListener: () => {}, removeEventListener: () => {} });
  } catch (e) { back(); return; }              // (a browser that will not have it: rather no demonstration than one that writes into the person's own things)
  window.PW_DEMO = true; document.documentElement.classList.add('demo'); document.title = '示範 – Tallomi'; if (look) { window.PW_LOOK = look; document.documentElement.classList.add('look'); document.title = '看備份 – Tallomi'; }

  // ---- the questions
  const net = window.fetch.bind(window); let own = null, starting = null;
  window.fetch = async (u, o) => {
    const url = new URL(typeof u === 'string' ? u : u.url, location.href); if (window.PW_PHONE || url.origin !== location.origin || !url.pathname.startsWith('/api/')) return net(u, o);      // (the phone's own site hands its questions over itself: phone-boot.js)
    const opt = { ...o, headers: { ...((o && o.headers) || {}), ...MARK } }; if (own) return own(url, opt); if (look) return net(u, opt);
    try { const r = await net(u, opt); if (r.status < 502 || r.status > 504) return r; throw new TypeError('Failed to fetch'); }
    catch (e) { if (e.name === 'AbortError') throw e; const f = await (starting = starting || copy().catch(() => null)); if (!f) { starting = null; throw e; } own = f; return own(url, opt); }
  };
  // the program kept on this phone (cfg, engine: app-local.js), started for the made-up book alone. The store is only looked at: one that is not there is not made
  const copy = async () => {
    const db = await new Promise((ok, no) => { if (!idb) { no(new Error('none')); return; } const q = idb.open('tallomi-local', 1); q.onupgradeneeded = () => q.transaction.abort(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    const get = (k) => new Promise((ok, no) => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result ? r.result.v : null); r.onerror = () => no(r.error); }), cfg = await get('cfg'), engine = await get('engine'); db.close(); if (!cfg || !engine) return null;
    const say = document.createElement('p'); say.className = 'demo-wait'; say.setAttribute('role', 'status'); say.textContent = '電腦沒開，用這支手機準備示範，要等幾秒…'; const show = () => document.body && document.body.append(say); show();
    const w = new Worker('static/local-worker.js' + (SRC.includes('?') ? SRC.slice(SRC.indexOf('?')) : ''), { type: 'module' }), waiting = new Map(); let n = 0;
    try {
      await new Promise((ok, no) => {
        const late = setTimeout(() => no(new Error('late')), 90000); w.addEventListener('error', () => no(new Error('worker')));
        w.addEventListener('message', (ev) => { const d = ev.data; if (d.type === 'ready') { clearTimeout(late); ok(); } else if (d.type === 'error') no(new Error(d.m)); else if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); } });
        w.postMessage({ type: 'init', demo: true, runtime: cfg.runtime, wheels: cfg.wheels, engine: engine.bytes });
      });
    } catch (e) { w.terminate(); throw e; } finally { say.remove(); }
    return async (url, opt) => {
      const id = ++n, reply = new Promise((ok) => waiting.set(id, ok)), body = opt.body == null ? null : new Uint8Array(await new Response(opt.body).arrayBuffer());
      w.postMessage({ id, method: opt.method || 'GET', path: url.pathname + url.search, headers: opt.headers, body }); const d = await reply; return new Response([101, 204, 205, 304].includes(d.status) ? null : d.body, { status: d.status, headers: d.headers });
    };
  };

  // ---- 「示範」 stands on every page, and the way back
  window.pwDemoEnd = async () => { try { await Promise.race([window.fetch(look ? '/api/look/end' : '/api/demo/end', { method: 'POST', headers: { 'X-Pennyworth': '1' } }), new Promise((ok) => setTimeout(ok, 1500))]); } catch { /* it is put away by itself later */ } back(); };
  const bar = () => {
    const b = document.createElement('div'), s = document.createElement('span'), x = document.createElement('button'); b.className = 'demo-bar'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', look ? '備份' : '示範帳本'); const at = /^pennyworth-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)/.exec(look);
    const t = document.createElement('b'); t.textContent = look ? `${at ? `${at[1]}/${+at[2]}/${+at[3]} ${at[4]}:${at[5]} 的` : ''}備份` : '示範帳本'; s.append(t, look ? '　只能看，不能改' : '　人和數字都是編的'); x.type = 'button'; x.textContent = look ? '回到現在的帳本' : '離開示範'; x.addEventListener('click', () => { x.disabled = true; window.pwDemoEnd(); }); b.append(s, x); document.body.prepend(b);
    // a file of the person's own is never fetched from here by its address
    document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a && new URL(a.href, location.href).pathname.startsWith('/api/')) { e.preventDefault(); e.stopPropagation(); } }, true);
  };
  if (document.body) bar(); else document.addEventListener('DOMContentLoaded', bar);
})();
