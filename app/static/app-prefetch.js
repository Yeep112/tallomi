/* 1.61.0 — 提早要資料 (ask ahead).
   A page is built after the program state has arrived, and most pages then ask the computer for their own data, one question after the other.
   Over the phone link (Tailscale: 100 ms and more per question) those waits add up to what feels like "the page is thinking".
   This file remembers which questions each page asked the last time and sends them all at once, together with the question for the state,
   so the page finds its answers waiting. It also starts the state question while the program files are still being read.
   Safety: an answer is used only if it is not older than the newest change this window knows of (the X-Rev of every reply), is used once,
   and is dropped after a few seconds; a question that fails is simply asked again the normal way (so the PIN lock and pairing still work).
   Only functions and constants here: S and the page builders live in app.js, which loads after this file. */
'use strict';

const PF_TTL = 8000;                                     // an answer nobody asked for is thrown away after this long (ms)
const PF_KEEP = 'pw_pf1';                                // what each page asked last time, kept in the browser for the first page after a restart
const PF_SKIP = /^\/api\/(rev|ping|sheets|state|update|lock|invest\/fetch|market\/refresh|bundle)(\?|\/|$)/;      // moving, polled or write-like questions are never sent ahead
const pfAsked = new Map();                               // path -> { at, p } : questions on their way
let pfSeen = null;                                       // route -> [paths]
let pfRecording = null;                                  // the list a page's questions go into while it is being built

// Not on the public phone copy (its "computer" is a worker in the page: asking ahead only queues work there) and not while offline.
// With offline mode on it still helps: offlineApi() asks the network through apiNet(), where the answers waiting here are picked up.
const pfOn = () => !window.PW_PHONE && navigator.onLine !== false;

function pfStore() {
  if (pfSeen) return pfSeen;
  try { const v = JSON.parse(localStorage.getItem(PF_KEEP) || '{}'); pfSeen = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { pfSeen = {}; }
  return pfSeen;
}

// A computer that does not answer at all (Tailscale drops the packets of a computer that is off) must not hold the first page for minutes. With the
// phone's own copy switched on a question gives up after the same while api() would have waited (app-local.js: locSlow) and the page goes over to the
// copy; without it there is nothing else to fall back on, so the question just waits. (localStorage is read directly: app-local.js loads later.)
function pfGuardMs() {
  try {
    if (localStorage.getItem('pw_local') !== '1') return 0;
    const t = Number(localStorage.getItem('pw_loc_down')) || 0;
    return t && Date.now() - t < 600000 ? 1800 : 7000;
  } catch { return 0; }
}

function pfGo(path) {
  const old = pfAsked.get(path), now = Date.now();
  if (old && now - old.at < PF_TTL) return old;
  for (const [k, e] of pfAsked) if (now - e.at >= PF_TTL) pfAsked.delete(k);
  if (pfAsked.size > 40) pfAsked.clear();
  const e = { at: now, p: null };
  const ms = pfGuardMs(), ac = ms && typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ac ? setTimeout(() => { try { ac.abort(); } catch { /* done already */ } if (typeof locNoteSilent === 'function') locNoteSilent(); }, ms) : 0;
  e.p = fetch(path, ac ? { headers: { 'X-Pennyworth': '1' }, signal: ac.signal } : { headers: { 'X-Pennyworth': '1' } }).then(async (r) => {
    clearTimeout(timer);
    if (!r.ok) return null;                              // locked, not paired, an old program, ...: the normal request deals with it
    return { data: await r.json(), rev: Number(r.headers.get('X-Rev')) || 0, rid: r.headers.get('X-Rev-Id') || '' };
  }).catch(() => { clearTimeout(timer); return null; });
  pfAsked.set(path, e);
  return e;
}

// The answer to `path` if one was asked ahead and is still good; otherwise null (and the caller asks the normal way).
async function pfTake(path) {
  const e = pfAsked.get(path);
  if (!e) return null;
  pfAsked.delete(path);
  if (Date.now() - e.at > PF_TTL) return null;
  const S_ = typeof S === 'object' && S ? S : null;             // 1.80.1: waiting for an answer asked ahead is waiting for the computer too
  if (S_) S_.netWaiting = (S_.netWaiting || 0) + 1;
  let got;
  try { got = await e.p; } finally { if (S_) S_.netWaiting -= 1; }
  const known = (typeof S === 'object' && S && S.rev) || 0;
  if (!got || got.rev < known) return null;              // something changed after this answer was made: ask again
  if (got.rev > known && typeof S === 'object' && S) { if (typeof revSeen === 'function') revSeen(got.rev, path.startsWith('/api/state')); else S.rev = got.rev; }      // (1.81.29: newer = news, see revSeen)
  if (typeof lsSeeRid === 'function') lsSeeRid(got.rid);
  return got;
}

// Send every question this page asked last time (called when moving to a page and after a refresh).
function pfRoute(route) {
  if (!pfOn()) return;
  const list = pfStore()[route];
  if (Array.isArray(list)) for (const p of list.slice(0, 8)) if (typeof p === 'string' && p.startsWith('/api/') && !PF_SKIP.test(p) && !lsFresh(p) && !pfWarmHas(p)) pfGo(p);      // (1.72.8: not what is kept and current; 1.80.8: nor what was asked in the background)
}

// 1.80.8 — pages opened for the first time in a visit (換匯 took 0.7 s over a slow link: several questions one after the other): a while
// after the first page is drawn, their questions are asked once in the background and the answers kept for a few minutes — used only while
// the book has not changed since (X-Rev), once each, like the answers asked ahead above.
const PF_WARM = new Map(), PF_WARM_TTL = 180000;
function pfWarm(route) { pfWarmMany([route]); }
// 1.81.61 (使用者 2026-12-18「全部都做」: 換頁先拿好資料，合併成一個請求): the questions of several pages go out as ONE question (/api/bundle) — over
// the phone link each question costs 100 ms or more. Each answer is kept like one asked by itself (used once, only while the book has not
// changed since, for a few minutes). A computer that has not got /api/bundle yet (an older program) answers 404: then one by one as before.
function pfWarmMany(routes) {
  if (!pfOn()) return;
  const all = pfStore(), want = [];
  for (const route of routes) {
    const list = all[route];
    if (!Array.isArray(list)) continue;
    for (const p of list.slice(0, 8)) {
      if (typeof p !== 'string' || !p.startsWith('/api/') || PF_SKIP.test(p) || pfWarmHas(p) || want.includes(p)) continue;
      want.push(p);
    }
  }
  if (!want.length) return;
  const one = (p) => fetch(p, { headers: { 'X-Pennyworth': '1' }, priority: 'low' }).then(async (r) => (r.ok ? { data: await r.json(), rev: Number(r.headers.get('X-Rev')) || 0, rid: r.headers.get('X-Rev-Id') || '' } : null)).catch(() => null);
  const batch = want.slice(0, 16);
  const all2 = fetch('/api/bundle?' + batch.map((p) => 'p=' + encodeURIComponent(p)).join('&'), { headers: { 'X-Pennyworth': '1' }, priority: 'low' })
    .then(async (r) => (r.ok ? (await r.json()).items || {} : r.status === 404 ? 'old' : {})).catch(() => ({}));
  const at = Date.now();
  for (const p of batch) {
    PF_WARM.set(p, { at, p: all2.then((items) => {
      if (items === 'old') return one(p);
      const x = items[p];
      return x && x.status === 200 && x.data != null ? { data: x.data, rev: x.rev || 0, rid: x.rid || '' } : null;
    }) });
  }
}
function pfWarmHas(path) { const e = PF_WARM.get(path); return !!e && Date.now() - e.at < PF_WARM_TTL; }
async function pfWarmTake(path) {
  const e = PF_WARM.get(path);
  if (!e) return null;
  PF_WARM.delete(path);
  if (Date.now() - e.at > PF_WARM_TTL) return null;
  const got = await e.p;
  const known = (typeof S === 'object' && S && S.rev) || 0;
  if (!got || got.rev < known) return null;
  if (typeof lsSeeRid === 'function') lsSeeRid(got.rid);
  return got;
}
function pfWarmSoon(routes) {
  const go = () => routes.forEach((r) => { if (!(typeof S === 'object' && S && S.route === r)) pfWarm(r); });
  setTimeout(() => { if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 3000 }); else go(); }, 4000);
}

// 1.62.0 — a head start. A tap takes 80–150 ms between the finger touching a tab and the page change; a slide takes longer. Those milliseconds are
// spent asking the page's questions already: the finger going down on a menu icon, or a page-slide that has started, sends them at once.
// If the person changes their mind the answers just wait their few seconds and are thrown away (they are only ever read, never written).
function pfHeadStart(route) { if (route && typeof ROUTES === 'object' && ROUTES[route] && route !== (typeof S === 'object' && S && S.route)) pfRoute(route); }
document.addEventListener('pointerdown', (e) => {
  const a = e.target && e.target.closest ? e.target.closest('.nav a[data-route], .side a[data-route]') : null;
  if (a && e.isPrimary !== false && (e.pointerType !== 'mouse' || e.button === 0)) pfHeadStart(a.dataset.route);
}, true);

// Learning: while a page is built, api() reports every GET it makes.
function pfBegin() { return (pfRecording = []); }
function pfNote(path) {
  if (pfRecording && path.length < 300 && !PF_SKIP.test(path) && !pfRecording.includes(path)) pfRecording.push(path);
}
function pfEnd(route, rec, ok) {
  if (pfRecording === rec) pfRecording = null;
  else return;                                           // another page started meanwhile: the two lists would be mixed up
  if (!ok) return;
  const mine = rec.slice(0, 8), all = pfStore();
  if (JSON.stringify(all[route] || []) === JSON.stringify(mine)) return;
  if (mine.length) all[route] = mine; else delete all[route];
  try { localStorage.setItem(PF_KEEP, JSON.stringify(all)); } catch { /* storage full or blocked: the list still works until the page closes */ }
}

// The state: asked for here, while the other program files are still loading; refresh() in app.js picks it up.
let pfStateRid = '';
async function pfState() {
  pfStateRid = '';
  const b = window.pfBoot; window.pfBoot = null;
  if (b && pfOn() && Date.now() - b.at < 20000) {
    const got = await b.p;
    if (got && got.data && got.data.version) {
      if (typeof S === 'object' && S && got.rev > (S.rev || 0)) S.rev = got.rev;
      lsSeeRid(got.rid);
      pfStateRid = got.rid;                              // 1.72.8: which version of the book this state shows (kept with it)
      return got.data;
    }
  }
  return null;
}


// 1.72.6 — 上次的畫面 (last screen first), for a phone connected to the computer (Tailscale).
// Opening the app used to wait for the computer before anything was drawn (2–4 s over the phone link). Now the answers the page got the last time are kept
// on the phone; the next opening draws the page from them at once, a small "更新中…" label shows while the computer is asked in the background, and the page is
// redrawn with the fresh answers when they arrive. If the computer cannot be reached the kept page stays, labelled with the time it is from.
// Safety: nothing is kept for a book with a PIN lock (a locked book must not show its numbers before the PIN), only reads are kept, a kept page is only ever drawn
// by the same program build that made it, and every change (a tap that writes) still goes to the computer as before.
const LS_DB = 'tallomi-last', LS_KEY = 'v1', LS_MAX = 160, LS_MAX_ONE = 400000, LS_DAYS = 14;
const LS_SKIP = /^\/api\/(rev|ping|sheets|update|lock|invest\/fetch|market\/refresh|pair|remote|export|backup|owner-pending|phone|local)(\?|\/|$)|[?&]wait=/;
const lsBuild = () => ((document.querySelector('meta[name="pw-build"]') || {}).content || '');
const LS_HINT = 'pw_ls_has';                             // (1.72.8) the program build a kept page is there for, readable before IndexedDB answers
const lsAway = () => !window.PW_PHONE && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
let lsMap = null, lsDirty = 0, lsDbP = null;
function lsDb() {
  if (!lsDbP) lsDbP = new Promise((res) => {
    try { const q = indexedDB.open(LS_DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => res(q.result); q.onerror = () => res(null); q.onblocked = () => res(null); }
    catch { res(null); }
  });
  return lsDbP;
}
// The kept page of last time (or null). Started while the program files are still loading, so boot() finds it read.
// 1.73.3 — kept one answer per record. Before, every save wrote all the kept answers again as one record (several MB on a phone that has
// visited many pages); after a long standby the phone fetches every page ahead again, so that big write came back every 0.7 s and the page
// stuttered while it ran. Now only the answers that changed are written, and all of them together stay under LS_TOTAL.
const LS_META = 'v2', LS_OLD = 'v1', LS_TOTAL = 6000000;
const lsDirtyPaths = new Set(), lsGonePaths = new Set();
let lsWipe = false;
const lsReq = (r) => new Promise((res) => { r.onsuccess = () => res(r.result); r.onerror = () => res(null); });
// The kept page of last time (or null). Started while the program files are still loading, so boot() finds it read.
const lsLoaded = lsAway() ? (async () => {
  const db = await lsDb(); if (!db) return null;
  const os = db.transaction('kv').objectStore('kv');
  const [meta, old, rows] = await Promise.all([lsReq(os.get(LS_META)), lsReq(os.get(LS_OLD)), lsReq(os.getAll())]);
  let map = null, rec = meta;
  if (meta && meta.build !== lsBuild() && meta.lockOff === true) {
    // 1.80.1: kept by the program before an update. Thrown away until now, so after every update each page waited for the computer once
    // (換頁慢 報表 10.1 s, 換匯 1.5 s). The answers themselves do not depend on the program on the phone: pages are drawn from them at once
    // (never counted as current: no version), the fresh page follows. 1.80.2: the very first screen after an update too (asked): drawn from
    // them with 更新中…, then the computer's answer (as they never count as current, it is always asked); should last time's answers not
    // draw with the new program, the boot falls back to waiting for the computer as before.
    const prev = {};
    for (const e of rows || []) if (e && typeof e.p === 'string' && typeof e.b === 'string') prev[e.p] = { b: e.b, t: e.t, rid: '', d: e.d || '' };
    if (!prev['/api/state']) return null;
    lsMap = prev;
    return { build: meta.build, lockOff: true, at: prev['/api/state'].t, map: prev, older: true };
  }
  if (meta && meta.build === lsBuild() && meta.lockOff === true) {
    map = {};
    for (const e of rows || []) if (e && typeof e.p === 'string' && typeof e.b === 'string') map[e.p] = { b: e.b, t: e.t, rid: e.rid || '', d: e.d || '' };
  } else if (!meta && old && old.build === lsBuild() && old.lockOff === true && old.map) {      // kept by 1.72.6–1.73.2: moved over at the next save
    map = old.map; rec = old;
    Object.keys(map).forEach((k) => lsDirtyPaths.add(k));
  }
  if (!map || !map['/api/state']) return null;
  lsMap = map;
  return { build: rec.build, lockOff: true, at: map['/api/state'].t, map };
})().catch(() => null) : Promise.resolve(null);
function lsSave(now) {
  if (now && lsDirty) { clearTimeout(lsDirty); lsDirty = 0; }
  if (lsDirty) return;
  lsDirty = setTimeout(async () => {
    lsDirty = 0;
    const db = await lsDb(); if (!db) return;
    const t0 = performance.now();
    const map = lsMap || {}, old = Date.now() - LS_DAYS * 864e5;
    const drop = (k) => { delete map[k]; lsDirtyPaths.delete(k); lsGonePaths.add(k); };
    Object.keys(map).forEach((k) => { if (!(map[k].t > old)) drop(k); });
    const newest = Object.keys(map).sort((a, b) => map[b].t - map[a].t);
    let total = 0;
    newest.forEach((k, n) => { total += map[k].b.length; if (n >= LS_MAX || (total > LS_TOTAL && k !== '/api/state')) drop(k); });
    const keep = !!map['/api/state'] && !lsWipe;
    try {
      const os = db.transaction('kv', 'readwrite').objectStore('kv');
      if (!keep) { os.clear(); lsDirtyPaths.clear(); lsGonePaths.clear(); }
      else {
        os.put({ build: lsBuild(), lockOff: true, at: map['/api/state'].t }, LS_META);
        os.delete(LS_OLD);
        for (const k of lsGonePaths) os.delete('e|' + k);
        for (const k of lsDirtyPaths) if (map[k]) os.put({ p: k, ...map[k] }, 'e|' + k);
        lsDirtyPaths.clear(); lsGonePaths.clear();
      }
    } catch { /* full or closed: nothing kept this time */ }
    lsWipe = false;
    try { if (keep) localStorage.setItem(LS_HINT, lsBuild()); else localStorage.removeItem(LS_HINT); } catch { /* storage unavailable */ }
    const took = performance.now() - t0;
    if (took > 250 && window.pwDiag && pwDiag.note) pwDiag.note('jank', `存上次的畫面花了 ${Math.round(took)} 毫秒`);
  }, now ? 0 : 1500);
}
// Keep only what a phone on the computer read, with no PIN lock, outside offline mode (that keeps its own copy) and the phone's own copy, and never the kept
// answers themselves. The state is judged by itself (it may be the first one this page sees).
function lsKeepOn(st) {
  st = st || (typeof S === 'object' && S ? S.st : null);
  return lsAway() && !!st && !!st.remote && !st.phone && !(typeof S === 'object' && S && S.lsStale) && !!st.lock && st.lock.enabled === false
    && !(typeof offlineOn === 'function' && offlineOn()) && !(typeof locOn === 'function' && locOn() && typeof LOC === 'object' && LOC.mode !== 'pc');
}
const lsDay = () => new Date().toDateString();
// `rid`: the version of the book the answer shows (X-Rev-Id, 1.72.8), so it can later be known to be still current without asking again.
function lsKeep(path, data, rid) {
  try {
    const isState = path === '/api/state';
    if (isState && (!data || !data.lock || data.lock.enabled !== false)) { lsDrop(); return; }   // a PIN lock is on: nothing of this book stays on the phone
    if (!lsKeepOn(isState ? data : null) || data == null || LS_SKIP.test(path) || path.length > 300) return;
    const b = JSON.stringify(data);
    if (b.length > LS_MAX_ONE) return;
    if (!lsMap) lsMap = {};
    const was = lsMap[path];
    lsMap[path] = { b, t: Date.now(), rid: rid || '', d: lsDay() };
    if (was && was.b === b && was.rid === (rid || '') && was.d === lsDay()) return;      // the same answer again: nothing to write
    lsDirtyPaths.add(path);
    lsSave();
  } catch { /* not keepable: simply not kept */ }
}
// the same as lsKeep for an answer already in text form (lsWarm): stored as it is
function lsKeepText(path, b, rid) {
  try {
    if (path === '/api/state' || !lsKeepOn(null) || !b || LS_SKIP.test(path) || path.length > 300 || b.length > LS_MAX_ONE) return;
    if (!lsMap) lsMap = {};
    const was = lsMap[path];
    lsMap[path] = { b, t: Date.now(), rid: rid || '', d: lsDay() };
    if (was && was.b === b && was.rid === (rid || '') && was.d === lsDay()) return;
    lsDirtyPaths.add(path);
    lsSave();
  } catch { /* not keepable: simply not kept */ }
}
function lsDrop() { lsMap = null; lsWipe = true; if (lsAway()) lsSave(true); }      // a lock: gone from the phone at once
// The kept answer for `path` while a page is being drawn from what was kept (a fresh copy each time, pages may change what they get).
// The entries used are noted (S.lsUsed), so the page can tell afterwards whether all of it is still current.
function lsHit(path) {
  const map = typeof S === 'object' && S ? S.lsStale : null;
  const e = map && map[path];
  if (!e) return null;
  try { const v = JSON.parse(e.b); if (S.lsUsed) S.lsUsed.push({ path, rid: e.rid, d: e.d, t: e.t }); return v; } catch { return null; }
}

// 1.72.8 — 沒變就不用再拿 / 沒看過的分頁也秒開 (nothing changed: nothing to fetch; pages open at once).
// Over a weak phone connection the fresh answers took 7–8 s after the kept page was drawn. Every answer now carries the version of the book it shows
// ("<run of the program>.<change counter>", X-Rev-Id). A kept answer with the version the computer has now is exactly what it would send again, so:
// opening the app asks only for the version (a few bytes) and, if nothing was written since, the kept page is the fresh page; moving to a page drawn
// from kept answers that are current needs no question at all; and while the phone is idle the pages it has visited before are fetched ahead, one
// small question at a time. Answers that change without anything being written (rates, prices, backups, files, ...) are never treated as current,
// nor anything kept on another day (pages that show "today").
const LS_LIVE = /^\/api\/(fx|market|invest|inbox|backups|autobackup|autostart|import|receipts|remote|lock|update|local|phone)(\?|\/|$)/;
function lsRidNewer(a, b) {                              // is version `a` newer than `b`? (another run of the program counts as newer)
  if (!a) return false;
  if (!b) return true;
  const [ra, na] = a.split('.'), [rb, nb] = b.split('.');
  return ra !== rb || Number(na) > Number(nb);
}
function lsSeeRid(rid) {                                 // the newest version of the book this page has heard of
  if (rid && typeof S === 'object' && S && lsRidNewer(rid, S.rid)) S.rid = rid;
}
function lsFresh(path) {                                 // a kept answer that is what the computer would send now
  const e = lsMap && lsMap[path];
  return !!e && typeof S === 'object' && !!S && !!S.rid && e.rid === S.rid && e.d === lsDay() && !LS_LIVE.test(path) && lsKeepOn();
}
function lsCurrent(used) {
  const now = typeof S === 'object' && S ? S.rid : '';
  return !!now && !!used && used.length > 0 && used.every((e) => e.rid === now && e.d === lsDay() && !LS_LIVE.test(e.path));
}
// Can `route` be drawn from kept answers? Only when every question it asked last time has a kept answer.
function lsCanDraw(route) {
  if (!lsMap || !lsKeepOn()) return false;
  const list = pfStore()[route];
  return Array.isArray(list) && list.length > 0 && list.every((p) => !!lsMap[p]);
}
// The computer's current version, asked with the smallest question there is. null when it cannot be had quickly.
async function lsAskRid(ms = 8000) {
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ac ? setTimeout(() => ac.abort(), ms) : 0;
  try {
    const r = await fetch('/api/rev', { headers: { 'X-Pennyworth': '1' }, cache: 'no-store', signal: ac ? ac.signal : undefined });
    if (!r.ok) return null;
    const d = await r.json();
    lsSeeRid(d.rid);
    return d;
  } catch { return null; } finally { clearTimeout(timer); }
}
// While the phone is idle: the questions of the pages visited before that have no current answer yet, one at a time (a weak connection is not crowded),
// stopping when the page is hidden, the person moves to another page, the book changes or a question fails.
let lsWarmTimer = 0, lsWarmRun = 0;
// 1.73.3: the person comes first. Fetching ahead waits while a finger is on the screen or was a moment ago, while a dialog is open (typing an
// entry) and while a pull refreshes the page, so it never competes with what the person is doing right now.
let lsLastInput = 0;
['pointerdown', 'touchstart', 'keydown', 'wheel'].forEach((t) => document.addEventListener(t, () => { lsLastInput = Date.now(); }, { capture: true, passive: true }));
const lsBusyPerson = () => Date.now() - lsLastInput < 2500 || !!document.querySelector('dialog[open]') || (typeof S === 'object' && S && S.pullBusy);
async function lsWaitQuiet(maxMs = 60000) {
  const end = Date.now() + maxMs;
  while (lsBusyPerson()) {
    if (Date.now() > end || document.visibilityState !== 'visible') return false;
    await new Promise((ok) => setTimeout(ok, 500));
  }
  return true;
}
function lsWarmSoon(ms = 2500) {
  clearTimeout(lsWarmTimer);
  lsWarmTimer = setTimeout(() => { lsWarm().catch(() => {}); }, ms);
}
async function lsWarm() {
  if (!lsKeepOn() || (navigator.connection && navigator.connection.saveData)) return;
  const run = ++lsWarmRun, rid0 = S.rid, route0 = S.route;
  if (!rid0) return;
  S.warming = true;
  try { await lsWarmPages(run, rid0, route0); } finally { if (run === lsWarmRun) S.warming = false; }
}
async function lsWarmPages(run, rid0, route0) {
  const lists = pfStore(), order = [...document.querySelectorAll('.nav a[data-route]')].map((a) => a.dataset.route);
  // 1.81.61 (使用者 2026-12-18「全部都做」: 換頁先拿好資料): the four pages in sight on the phone's bar first, then the rest of the bar, then any other
  // page visited before; and asked in bundles (/api/bundle: up to 16 questions in one) instead of one question at a time
  const here = typeof lsGroupRoutes === 'function' ? lsGroupRoutes() : [];
  const routes = [...new Set([...here, ...order, ...Object.keys(lists)])].filter((r) => r !== route0 && Array.isArray(lists[r]));
  const todo = [];
  for (const route of routes) {
    for (const path of lists[route].slice(0, 8)) {
      if (typeof path !== 'string' || !path.startsWith('/api/') || PF_SKIP.test(path) || LS_SKIP.test(path) || LS_LIVE.test(path) || todo.includes(path)) continue;
      const e = lsMap && lsMap[path];
      if (e && e.rid === S.rid && e.d === lsDay()) continue;          // already current
      todo.push(path);
    }
  }
  const stop = () => run !== lsWarmRun || document.visibilityState !== 'visible' || S.route !== route0 || S.rid !== rid0 || !lsKeepOn() || S.refreshing;
  let asked = 0, bundles = lsBundleOk;
  while (todo.length && asked < 40) {
    if (!(await lsWaitQuiet())) return;
    // 1.79.4: never at the same time as the page's own refresh (a 1.5 s freeze on 帳戶 had both: 重新整理、先拿其他頁)
    for (let w = 0; S.refreshing && w < 60; w += 1) await new Promise((ok) => setTimeout(ok, 500));
    if (stop()) return;
    if (bundles) {
      const part = todo.splice(0, 16);
      asked += part.length;
      try {
        const r = await fetch('/api/bundle?' + part.map((p) => 'p=' + encodeURIComponent(p)).join('&'), { headers: { 'X-Pennyworth': '1' }, cache: 'no-store', priority: 'low' });
        if (r.status === 404) { lsBundleOk = bundles = false; todo.unshift(...part); continue; }      // an older computer: one by one
        if (!r.ok) return;
        const items = (await r.json()).items || {};
        for (const path of part) {
          const x = items[path];
          if (!x || x.status !== 200 || x.data == null) continue;
          lsSeeRid(x.rid);
          if (x.rid === rid0) lsKeepText(path, JSON.stringify(x.data), x.rid);
        }
      } catch { return; }                                  // the connection is weak right now: try again another time
    } else {
      const path = todo.shift();
      asked += 1;
      try {
        const r = await fetch(path, { headers: { 'X-Pennyworth': '1' }, cache: 'no-store', priority: 'low' });
        if (!r.ok) return;
        const rid = r.headers.get('X-Rev-Id') || '';
        const text = await r.text();                       // 1.79.4: kept as it came: not read into objects and written out again (that was the slow part)
        lsSeeRid(rid);
        if (rid === rid0) lsKeepText(path, text, rid);
      } catch { return; }
    }
    await new Promise((ok) => setTimeout(ok, 300));
  }
}
let lsBundleOk = true;

// The state and the first page's questions leave while the program files are still loading (1.61.0). Not when a kept page of this build is waiting
// (1.72.8): it is drawn at once, and over a weak connection the one tiny question "has anything changed?" goes first; only if something has are the
// state and the page asked for (refresh() sends them together then).
const lsLikely = (() => { try { return lsAway() && !!lsBuild() && localStorage.getItem(LS_HINT) === lsBuild(); } catch { return false; } })();
if (pfOn() && !lsLikely) {
  window.pfBoot = pfGo('/api/state');
  pfAsked.delete('/api/state');                          // kept apart: only pfState() takes it
  const first = (location.hash.match(/^#\/([a-z]+)/) || [])[1] || 'overview';
  pfRoute(first);
}
