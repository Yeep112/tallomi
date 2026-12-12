'use strict';
/* Tallomi UI. No framework; every user-supplied string goes through textContent. */

// ------------------------------------------------------------------ helpers
const $ = (s, el = document) => el.querySelector(s);
const TYPE_LABEL = { income: '收入', expense: '支出', transfer: '轉帳', adjust: '調整' };
const PALETTE = ['#2E6F95', '#B08D3C', '#3E8E7E', '#8E5572', '#C0623F', '#5B7DB1', '#7A8B3C', '#A4506A', '#4C5C68', '#9C7A97'];
const OTHER_COLOR = '#9AA5B1';
// 1.81.16: the transaction search also takes amounts (app/book.py parse_tx_query — the phone version and the copy run the same code)
const TX_Q_PH = '備註、類別、帳戶、標籤、金額';
const TX_Q_HINT = '金額：1280、>500、<100、100-300；多個字用空白隔開（都要符合）；-字 排除';

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') value = v;
    else if (k === 'checked' || k === 'selected' || k === 'disabled') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  const add = (k) => {
    if (k == null || k === false) return;
    if (Array.isArray(k)) k.forEach(add);
    else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  };
  kids.forEach(add);
  if (value !== undefined) el.value = value;
  return el;
}
// 1.81.2: the page's own replaceChildren/append/prepend/before/after/replaceWith take the same kids as h(): null, undefined and false
// are left out and arrays are spread (the browser writes "null" or "[object HTMLElement]" on the page — 設定 → 外觀 showed a "null"
// under 跟著系統的深色模式). Once here, for every page, instead of being remembered at every call.
(() => {
  const flat = (kids) => { const out = []; const add = (k) => { if (k == null || k === false) return; if (Array.isArray(k)) k.forEach(add); else out.push(k); }; kids.forEach(add); return out; };
  const needs = (kids) => kids.some((k) => k == null || k === false || Array.isArray(k));
  for (const P of [Element.prototype, DocumentFragment.prototype, CharacterData.prototype]) {
    for (const m of ['replaceChildren', 'append', 'prepend', 'before', 'after', 'replaceWith']) {
      const own = Object.getOwnPropertyDescriptor(P, m);
      if (!own || typeof own.value !== 'function') continue;
      const real = own.value;
      Object.defineProperty(P, m, { ...own, value: function (...kids) { return real.apply(this, needs(kids) ? flat(kids) : kids); } });
    }
  }
})();

// (1.81.4: the usual currencies are known ahead — building the first currency formatter cost 10–20 ms on a phone, on the first page that shows an amount)
const digitsCache = { TWD: 2, USD: 2, EUR: 2, JPY: 0, KRW: 0, CNY: 2, HKD: 2, GBP: 2, AUD: 2, CAD: 2, SGD: 2, CHF: 2, THB: 2, MYR: 2, NZD: 2, VND: 0, PHP: 2 };
function digits(ccy) {
  if (!(ccy in digitsCache)) {
    try { digitsCache[ccy] = new Intl.NumberFormat('en', { style: 'currency', currency: ccy }).resolvedOptions().maximumFractionDigits; }
    catch { digitsCache[ccy] = 2; }
  }
  return digitsCache[ccy];
}
const NO_CENTS = new Set(['TWD']);   // TWD has a minor unit on paper, but nobody uses it: show cents only when present
const HIDDEN = '***';
function num(v, ccy, sign, force) {
  if (v == null) return '—';
  if (isHidden() && !force) return HIDDEN;
  const d = digits(ccy || 'TWD');
  // 1.78.6: −0 (e.g. 總負債 with no debts, or −0.004 rounded away) shows as plain 0
  if (Math.round(Math.abs(v) * 10 ** d) === 0) v = 0;
  const min = NO_CENTS.has(ccy) && Number.isInteger(v) ? 0 : d;
  return numFmt(min, d, sign).format(v).replace('-', '−');
}
// Building an Intl.NumberFormat is slow (tens of microseconds, several times that on a phone) and a page shows hundreds of amounts: one formatter per (digits, sign) is kept.
const numFmts = new Map();
function numFmt(min, max, sign, locale = 'zh-TW') {
  const k = `${locale}|${min}|${max}|${sign ? 1 : 0}`;
  let f = numFmts.get(k);
  if (!f) { f = new Intl.NumberFormat(locale, { minimumFractionDigits: min, maximumFractionDigits: max, ...(sign ? { signDisplay: 'exceptZero' } : {}) }); numFmts.set(k, f); }
  return f;
}
// 1.78.6: an empty page shows a small picture, one line on what goes here and a button to add the first one (instead of a line of grey text).
// The picture is a bundled emoji file, so it shows offline too.
function emptyState(icon, title, text, action) {
  return h('div', { class: 'empty empty-rich' },
    icon ? h('div', { class: 'empty-ico', 'aria-hidden': 'true' }, typeof emojiImg === 'function' ? emojiImg(icon) : icon) : null,
    h('b', null, title), text ? h('p', { class: 'empty-txt' }, text) : null,
    action ? (action.href ? h('a', { class: 'btn primary sm empty-act', href: action.href }, action.label)
      : h('button', { class: 'btn primary sm empty-act', type: 'button', onclick: action.onclick }, action.label)) : null);
}
function money(v, ccy, { sign = false, tone = false, tag = true } = {}) {
  const cls = 'num' + (tone ? (v > 0 ? ' pos' : v < 0 ? ' neg' : '') : '');
  return h('span', { class: cls }, num(v, ccy, sign), tag ? h('span', { class: 'ccy' }, ccy) : null);
}
const pad = (n) => String(n).padStart(2, '0');
function nowLocal() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; }
const shortTime = (t) => t.replace('T', ' ').slice(0, 16);
// A phone: a narrow screen, or an iPhone held sideways (short, wide, touch). Everything that is "phone layout" in style.css uses the same test.
const PHONE_Q = '(max-width: 720px), (max-height: 500px) and (orientation: landscape) and (pointer: coarse)';
const TX_PAGE = window.matchMedia(PHONE_Q).matches ? 40 : 100;      // a phone draws fewer rows at a time ("載入更多" adds the rest)
const onTouch = () => window.matchMedia('(pointer: coarse)').matches;      // finger instead of a mouse
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };
// 1.78.6: a tip closed with 「知道了」 stays closed — on this device at once, and in the book so other devices (and a browser that
// cleared its storage) know too. Works offline: the setting is queued with the other look-and-feel settings.
function hintDone(key, lsKey) {
  if (lsGet(lsKey || 'pw_hint_' + key) === '1') return true;
  const list = (typeof S !== 'undefined' && S.st && S.st.prefs && S.st.prefs.hints_done) || [];
  return list.includes(key);
}
function markHintDone(key, lsKey) {
  lsSet(lsKey || 'pw_hint_' + key, '1');
  if (typeof S === 'undefined' || !S.st || !S.st.prefs) return;
  const list = S.st.prefs.hints_done || (S.st.prefs.hints_done = []);
  if (!list.includes(key)) { list.push(key); api('PUT', '/api/settings', { hints_done: [key] }).catch(() => { /* kept on this device anyway */ }); }
}
const SVG_NS = 'http://www.w3.org/2000/svg';
function svg(...shapes) {
  const el = document.createElementNS(SVG_NS, 'svg');
  el.setAttribute('viewBox', '0 0 24 24'); el.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of shapes) {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    el.appendChild(n);
  }
  return el;
}
// A colour of the current theme (charts ask for several on every draw). The answer is kept until the theme's own inline style
// (see theme.js) or the page's classes change, so drawing a chart no longer forces a style lookup per colour.
const cssMemo = { key: null, vals: new Map() };
const CSS_MEMO_SKIP = /\b(is-scrolling|fab-away|skin-dragging|stale|kb-open)\b/g;
const css = (name) => {
  // (1.80.9: classes that come and go while using the page — scrolling, the keyboard, the + button sliding away — do not change a colour:
  // they no longer throw the kept colours away; scrolling to the top of a new page did, so every chart page looked them all up again)
  const el = document.documentElement, key = (el.getAttribute('style') || '') + '|' + el.className.replace(CSS_MEMO_SKIP, '') + '|' + (el.dataset.updown || '') + '|' + (el.dataset.dark || '') + '|' + (el.dataset.skin || '');
  if (cssMemo.key !== key) { cssMemo.key = key; cssMemo.vals.clear(); }
  let v = cssMemo.vals.get(name);
  if (v === undefined) { v = getComputedStyle(el).getPropertyValue(name).trim(); if (v) cssMemo.vals.set(name, v); }
  return v;
};

// With offline mode on (paired phone only) reads fall back to the copy kept on the phone and new entries wait in a queue; see app-offline.js.
async function api(method, path, body, isForm) {
  if (method === 'POST' && path === '/api/transactions' && !isForm && body && typeof body === 'object' && typeof outboxKeep === 'function' && !(typeof offlineOn === 'function' && offlineOn())) {
    const entry = outboxKeep({ ...body });                                // written down first (app-extras.js): an entry that was tapped survives the page being closed before the answer comes (a copy: the caller's own object stays as it was, so a second entry made from it is a new one)
    try { const r = await apiRoute(method, path, entry.body, isForm); outboxDone(entry); return r; }
    catch (e) {
      // 1.79.3 記帳不用等: an entry saved without waiting stays in the list when the computer cannot be reached, and is sent again by itself
      if (e && e.network && typeof OUTBOX_BG !== 'undefined' && OUTBOX_BG.has(entry.body.client_id)) outboxLive.delete(entry.body.client_id);
      else outboxDone(entry);
      throw e;
    }
  }
  return apiRoute(method, path, body, isForm);
}
async function apiRoute(method, path, body, isForm) {
  if (method === 'GET' && S.lsStale) { const kept = lsHit(path); if (kept != null) return kept; }      // 1.72.6: the page is being drawn from last time (app-prefetch.js)
  if (typeof offlineOn === 'function' && offlineOn()) return offlineApi(method, path, body, isForm);
  return typeof locGuard === 'function' ? locGuard(method, path, body, isForm) : apiNet(method, path, body, isForm);     // 1.63.0: with 電腦沒開也能用 on, a computer that does not answer is replaced by the phone's own copy (app-local.js)
}
// 1.62.0 — the same question asked twice at the same moment (the Settings page's status panel and its backup list both ask for the backups)
// is sent once; the second asker gets its own copy of the answer. Any change that starts clears the list, so nothing read before a change is reused after it.
const inflightGets = new Map();
async function apiNet(method, path, body, isForm) {
  if (method !== 'GET') { inflightGets.clear(); return apiNetGo(method, path, body, isForm); }
  const f = inflightGets.get(path);
  if (f) { pfNote(path); return f.then((d) => (d && typeof d === 'object' ? JSON.parse(JSON.stringify(d)) : d)); }
  const p = apiNetGo(method, path, body, isForm); inflightGets.set(path, p);
  const done = () => { if (inflightGets.get(path) === p) inflightGets.delete(path); };
  p.then(done, done);
  return p;
}
async function apiNetGo(method, path, body, isForm, again) {
  if (!again && window.pwTrail) pwTrail(`${method === 'GET' ? '讀' : '送'} ${path.split('?')[0].replace(/\d+/g, '#')}`);          // (1.81.5: the last things done are kept for the diagnostics)
  if (method === 'GET') {                              // an answer asked ahead (app-prefetch.js) is used if it is still good; the question is also noted so the page's next visit can ask ahead
    pfNote(path);
    const ahead = (await pfTake(path)) || (typeof pfWarmTake === 'function' ? await pfWarmTake(path) : null);      // (1.80.8: or asked in the background after the start)
    if (ahead) { lsKeep(path, ahead.data, ahead.rid); return ahead.data; }
  } else if (pfAsked.size) pfAsked.clear();            // a change is on its way: nothing asked before it may be used
  const opt = { method, headers: { 'X-Pennyworth': '1' } };
  if (body !== undefined && !isForm) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  if (isForm) opt.body = body;
  let r;
  const remote = (S.st && S.st.remote) || (typeof offlineOn === 'function' && offlineOn());
  const gone = () => { const err = new Error(remote || S.awayHost ? '連不上你的電腦：請確認電腦開機、Tallomi 正在執行、手機的 Tailscale 已開啟。' : '無法連線到 Tallomi 本機服務，程式可能已關閉。'); err.network = true; S.netFails = (S.netFails || 0) + 1; return err; };
  let guard = null;
  if (typeof locOn === 'function' && locOn() && LOC.mode === 'pc' && !LOC.bypass) {      // the computer may not answer at all: give up after a while and let the phone's copy take over
    const ac = new AbortController(); opt.signal = ac.signal;
    guard = setTimeout(() => ac.abort(), method === 'GET' ? locSlow() : 15000);
  }
  S.netWaiting = (S.netWaiting || 0) + 1;
  try { r = await fetch(path, opt); } catch { throw gone(); } finally { if (guard) clearTimeout(guard); S.netWaiting -= 1; }
  let data = null, whole = true;
  try { data = await r.json(); } catch { whole = false; /* not json — or the answer was cut off on its way (a phone's link dropping after the first bytes) */ }
  // Tailscale (or any gateway in front of the computer) answers 502 / 503 / 504 with a page of its own when Tallomi is not running. Tallomi's own answers always carry a JSON "error".
  // The page does not know yet that it is on a phone while it starts up (the state has not arrived), so a host that is not this computer counts too.
  const away = remote || !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (away && (r.status === 502 || r.status === 503 || r.status === 504) && !(data && data.error)) { remote || (S.awayHost = true); throw gone(); }
  const rev = Number(r.headers.get('X-Rev'));
  if (rev > (S.rev || 0)) S.rev = rev;                 // our own change: do not treat it as news from another window
  const rid = r.headers.get('X-Rev-Id') || '';
  lsSeeRid(rid);
  if (r.status === 401 && data && data.locked) {                                  // PIN lock: ask, then try again
    lsDrop();                                                                    // 1.72.6: a book that is locked now keeps nothing on the phone, and a page drawn from last time is taken off first
    if (document.documentElement.classList.contains('stale') && !S.lsStale) $('#view').replaceChildren();
    await showLock(); return apiNetGo(method, path, body, isForm, again);
  }
  if (r.status === 401 && data && data.pair) { location.replace('/pair' + (typeof isQuickHash === 'function' && isQuickHash(location.hash) ? location.hash : '')); throw new Error('這支手機需要重新配對'); }      // a quick-entry link survives the pairing page
  if ((r.status === 404 || r.status === 405) && path.startsWith('/api/') && (!data || data.error === '找不到' || !data.error))
    { const err = new Error('目前執行的 Tallomi 程式是舊版，缺少這個功能。請把 Tallomi 完全結束（設定 → 關於 → 結束 Tallomi），再重新開啟。'); err.status = r.status; throw err; }
  if (!r.ok) { const err = new Error((data && data.error) || `請求失敗（${r.status}）`); err.status = r.status; throw err; }
  // 1.81.4 (the owner's phone, 2026-12-11 14:30: 「null is not an object (evaluating 'S.st.cat_icons')」): an answer that says OK but did not arrive
  // whole was passed on as "nothing" — as the state it emptied the book behind the page on screen, and every scroll and tap failed until the app
  // was opened again. It is a connection that failed: a question (and an entry, which the computer never records twice) is simply asked
  // again later; any other change says it is not known whether it went through, and the page is read again to show what the computer has.
  // 1.81.5 (asked: 回答沒收完整時先自動再問一次，才顯示「連不上」): a question, and an entry with its client_id, is first asked once more by itself (half a second later,
  // when a link that dropped has usually come back); only when that fails too does it count as not reachable
  // (a page that is being left — reloaded, closed, gone to another address — cuts every answer on its way: that is not a connection that failed,
  // and it must leave no line in the 診斷紀錄 and ask nothing again; found 2026-12-11 on the owner's PC by test_diag_166)
  if (!whole && r.status !== 204 && pwLeaving) throw gone();
  if (!whole && r.status !== 204) {
    const safe = method === 'GET' || (method === 'POST' && path === '/api/transactions' && body && body.client_id);
    if (window.pwDiag && pwDiag.note) pwDiag.note('cut-answer', `${method} ${path.split('?')[0]} 的回答沒有收完整（${safe ? (again ? '再問一次也一樣，當成連不上' : '自動再問一次') : '不確定有沒有成功'}）`);
    if (safe && !again) { await new Promise((ok) => setTimeout(ok, 500)); return apiNetGo(method, path, body, isForm, true); }
    if (safe) throw gone();
    const err = new Error('已經送出，但電腦的回答沒有收完整。請看一下有沒有成功，再決定要不要重做。'); err.unsure = true;
    setTimeout(() => { refresh().catch(() => {}); }, 400);
    throw err;
  }
  if (method === 'GET') lsKeep(path, data, rid);         // 1.72.6: kept for the next opening (only on a phone connected to the computer, with no PIN lock)
  return data;
}

let pwLeaving = false;
for (const ev of ['beforeunload', 'pagehide']) window.addEventListener(ev, () => { pwLeaving = true; });
window.addEventListener('pageshow', () => { pwLeaving = false; });           // (back from the cache: the page is in use again)

// 1.81.7 (asked: 所有收起／展開都要整條都能點): a tap on the padding around a fold's heading (above it, or beside the text) opens or closes the fold too;
// the heading itself is already a whole-row tap (<summary>). Only the heading's height counts — a tap in the opened body or below it does nothing.
document.addEventListener('click', (e) => {
  const d = e.target;
  if (!d || d.tagName !== 'DETAILS') return;
  const s = d.querySelector(':scope > summary');
  if (!s || e.clientY > s.getBoundingClientRect().bottom) return;
  e.preventDefault(); d.open = !d.open;
});

function toast(msg, err, action) {
  const t = h('div', { class: 'toast' + (err ? ' err' : '') + (action ? ' has-act' : '') }, h('span', { class: 'toast-msg' }, msg));
  if (action) t.appendChild(h('button', { class: 'toast-act', type: 'button', onclick: async () => {
    t.remove();
    try { await action.run(); } catch (e) { fail(e); }
  } }, action.label));
  const box = $('#toasts');
  box.querySelectorAll('.toast').forEach((o) => { if (err || !o.classList.contains('err')) o.remove(); });     // one message at a time: a newer one replaces the older (a failure is not wiped by a success)
  box.appendChild(t);
  setTimeout(() => t.remove(), err ? 7000 : action ? 10000 : 3500);
}
const fail = (e) => toast(e.message || String(e), true);

// ------------------------------------------------------------------- dialogs
// While a dialog is open the page behind it must not scroll. On a phone the body is pinned in place (iOS ignores overflow:hidden),
// on a computer the page just stops scrolling and keeps its width. The place in the page is put back when the last dialog closes.
let scrollLocks = 0, lockedY = 0;
function lockScroll() {
  if (scrollLocks++) return;
  const root = document.documentElement;
  lockedY = window.scrollY;
  if (window.matchMedia(PHONE_Q).matches) { root.classList.add('modal-open', 'modal-pinned'); document.body.style.top = `-${lockedY}px`; }
  else { const gap = window.innerWidth - root.clientWidth; root.classList.add('modal-open'); if (gap > 0) document.body.style.paddingRight = `${gap}px`; }
}
function unlockScroll() {
  if (!scrollLocks || --scrollLocks) return;
  const root = document.documentElement, pinned = root.classList.contains('modal-pinned');
  root.classList.remove('modal-open', 'modal-pinned'); document.body.style.top = ''; document.body.style.paddingRight = '';
  if (pinned) window.scrollTo(0, lockedY);
}
// 1.53.0 — on a phone a sheet can be pulled down with a finger to leave it: start on the title strip, or on the content while it is scrolled to the top.
// Past SWIPE_DOWN px (or a quick flick) it closes like the cancel button; otherwise it springs back. Boxes, menus and scrolled content are left alone.
const SWIPE_DOWN = 110;
function swipeDownClose(dlg, canClose) {
  let y0 = 0, x0 = 0, t0 = 0, dy = 0, mode = '';           // mode: '' idle, 'track' finger down, 'drag' pulling, 'no' not ours
  const sheetNow = () => window.matchMedia(PHONE_Q).matches;
  dlg.addEventListener('touchstart', (e) => {
    mode = '';
    if (!sheetNow() || e.touches.length !== 1 || !canClose()) { mode = 'no'; return; }
    const t = e.target;
    if (t.closest && t.closest('input,select,textarea,button,a,[contenteditable],.no-sheet-swipe')) { mode = 'no'; return; }
    const body = t.closest && t.closest('.dlg-body');
    if (body) {
      // anything inside that scrolls (the content itself, or a wide table) must be at its top-left edge, else the finger is scrolling
      for (let n = t; n && n !== dlg; n = n.parentElement) if (n.scrollTop > 0 || n.scrollLeft > 0) { mode = 'no'; return; }
    }
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = Date.now(); dy = 0; mode = 'track';
  }, { passive: true });
  dlg.addEventListener('touchmove', (e) => {
    if (mode === 'no' || mode === '') return;
    const dyNow = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
    if (mode === 'track') {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dyNow)) { mode = 'no'; return; }        // sideways: a scrolling table or a swipe row, not ours
      if (dyNow < -6) { mode = 'no'; return; }                                                // upwards: normal scrolling
      if (dyNow < 8) return;
      mode = 'drag'; dlg.style.transition = 'none';
    }
    dy = Math.max(0, dyNow);
    e.preventDefault();                                                                       // we own this gesture now: no scroll, no pull-to-refresh
    dlg.style.transform = `translateY(${dy}px)`;
  }, { passive: false });
  const end = () => {
    if (mode !== 'drag') { mode = ''; return; }
    mode = '';
    const fast = dy > 40 && (Date.now() - t0) < 260;
    dlg.style.transition = 'transform .18s ease-out';
    if ((dy > SWIPE_DOWN || fast) && canClose()) {
      dlg.style.transform = 'translateY(100%)';
      setTimeout(() => dlg.close(), 150);
    } else {
      dlg.style.transform = '';
      setTimeout(() => { dlg.style.transition = ''; }, 200);
    }
  };
  dlg.addEventListener('touchend', end);
  dlg.addEventListener('touchcancel', end);
}

// (1.81.4 noFoot / headAct: a box that has its own buttons — the first-start setup — gets no second row of them at the bottom; what closes it
// sits small beside the title.)
function openDialog({ title, body, primary, wide, extraFoot, cancelLabel = '取消', noFoot = false, headAct = null }) {
  const dlg = h('dialog', { class: wide ? 'wide' : '', 'aria-label': title });
  const errBox = h('div', { class: 'neg', role: 'alert' });
  const submit = h('button', { class: 'btn primary' + (primary && primary.danger ? ' danger solid' : ''), type: 'submit' }, primary ? primary.label : '好');
  const form = h('form', { method: 'dialog' },
    // (with no row of buttons the title takes the browser's first focus on a phone — not 之後再說, and not a text box, which would bring the keyboard up)
    h('div', { class: 'dlg-head' + (headAct ? ' with-act' : ''), ...(noFoot && onTouch() ? { tabindex: '-1', autofocus: '' } : {}) }, h('h3', null, title), headAct),
    h('div', { class: 'dlg-body' }, body, errBox),
    noFoot ? null : h('div', { class: 'dlg-foot' }, extraFoot || null,
      h('button', { class: 'btn', type: 'button', autofocus: onTouch() ? '' : null, onclick: () => dlg.close() }, primary ? cancelLabel : '關閉'),     // on a phone the browser's own first-focus lands on this button, not on a text box (no keyboard without a tap)
      primary ? submit : null));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!primary) return dlg.close();
    submit.disabled = true; errBox.textContent = '';
    try { const keep = await primary.run(dlg); if (keep !== false) dlg.close(); }
    catch (err) { errBox.textContent = err.message || String(err); try { errBox.scrollIntoView({ block: 'nearest' }); } catch { /* old browser */ } }   // 1.79.2: a long box hid the message below the screen
    finally { submit.disabled = false; }
  });
  dlg.appendChild(form);
  dlg.addEventListener('close', () => { dlg.remove(); unlockScroll(); });
  // A tap or click on the dimmed area outside the box is the same as pressing the cancel button. It must start AND end outside, so selecting
  // text inside a field and letting go over the backdrop does not close it, and nothing happens while the form is being saved.
  const outside = (e) => { const r = dlg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  let downOutside = false;
  dlg.addEventListener('pointerdown', (e) => { downOutside = e.target === dlg && outside(e); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg && downOutside && outside(e) && !submit.disabled) dlg.close(); downOutside = false; });
  swipeDownClose(dlg, () => !submit.disabled);
  lockScroll();                      // (1.81.4: before the box is in the page — reading where the page is scrolled to then costs nothing; after it, the browser had to lay the whole page out twice for every box that opens)
  document.body.appendChild(dlg);
  dlg.showModal();
  const first = dlg.querySelector('input:not([type=hidden]):not([disabled]), select:not([disabled])');
  if (first && !onTouch()) first.focus();       // on a phone a focus the finger did not make leaves iOS with a focused box and no keyboard
  return dlg;
}

function confirmBox({ title, message, confirmLabel = '確定', danger = false, typed = null, cancelLabel = '取消' }) {
  return new Promise((resolve) => {
    let ok = false;
    const input = typed ? h('input', { type: 'text', autocomplete: 'off', 'aria-label': `輸入 ${typed} 確認` }) : null;
    const body = h('div', { class: 'rows', style: 'padding:0;max-width:none' }, message,
      typed ? h('label', { class: 'field' }, h('span', null, `請輸入「${typed}」以確認`), input) : null);
    const dlg = openDialog({
      title, body, cancelLabel, primary: {
        label: confirmLabel, danger,
        run: async () => {
          if (typed && input.value.trim() !== typed) throw new Error(`輸入的內容不是「${typed}」`);
          ok = true;
        }
      }
    });
    dlg.addEventListener('close', () => resolve(ok));
  });
}

// --------------------------------------------------------------------- state
const S = {
  st: null,
  entry: { type: 'expense', account_id: null, to_account_id: null, amount: '', to_amount: '', category: '', note: '', tags: lsGet('pw_pin_tags') || '', time: '', advance: '', counterparty: '', due: '', no_budget: false, no_stats: false },
  txf: { q: '', type: '', account_id: '', from: '', to: '', tag: '', category: '', limit: TX_PAGE, transfers: true, group: 'day', back: null, folded: new Set() },
  vsHere: {},
  rp: { year: new Date().getFullYear(), month: new Date().getMonth() + 1, span: '', from: '', to: '', vsA: { span: 'mtd' }, vsB: { span: 'ly' }, group: 'category', cmpKind: 'expense', cmpMode: 'auto', months: [], years: [], kind: 'pie', accounts: ['total'], range: 'ym', bview: 'lines', shareKind: 'pie', shareBy: 'value' },
  charts: [],
  selMode: true, sel: new Set(),                       // transactions page: multi-select
  hideAll: lsGet('pw_hide') === '1',                 // Settings: hide every page
  hidePages: (() => { try { return JSON.parse(lsGet('pw_hide_pages') || '{}') || {}; } catch { return {}; } })(),   // the eye on each page
  route: 'overview',
  prefsApplied: false,
  lastRefresh: 0,
};
// opened from the tray icon's 記一筆: land on the transactions page with the cursor in the amount box
if (new URLSearchParams(location.search).get('add')) { S.focusAdd = true; history.replaceState(null, '', location.pathname + '#/transactions'); }

const PAGE_NAMES = { overview: '總覽', transactions: '交易', exchange: '換匯', invest: '投資', accounts: '帳戶', reports: '報表' };
const isHidden = () => !!(S.hideAll || S.hidePages[S.route]);
document.documentElement.classList.toggle('amounts-hidden', isHidden());
// 1.72.1: safe before the book has loaded (a tap during a slow start, a Shortcut link while the computer is off): no accounts yet, never a script error
const acct = (id) => ((S.st && S.st.accounts) || []).find((a) => a.id == id);
const activeAccounts = () => ((S.st && S.st.accounts) || []).filter((a) => !a.archived);
const stWaiters = [];
const whenState = () => (S.st ? Promise.resolve(S.st) : new Promise((res) => stWaiters.push(res)));   // something that needs the book waits for it instead of failing

// Look-and-feel choices live in the book (so they survive a changed port or a restored backup);
// localStorage is only a cache so the right colour is on screen before the first request returns.
function applyPrefs(p) {
  lsSet('pw_color', p.color); lsSet('pw_hide', p.hide ? '1' : '0'); lsSet('pw_hide_pages', JSON.stringify(p.pages || {}));
  lsSet('pw_look', JSON.stringify(p.look || {}));
  Theme.applyLook(p.color, p.look || {}); applyNav(p.look || {});                     // 1.80.7: 跟系統變暗、漲跌顏色、手機下方選單
  S.hideAll = !!p.hide; S.hidePages = { ...(p.pages || {}) }; markHidden();
}
// While amounts are hidden, green / red would still reveal income vs expense: show them in plain ink.
function markHidden() { document.documentElement.classList.toggle('amounts-hidden', isHidden()); }
// Every page has its own eye. The master switch in Settings hides all of them at once and leaves the per-page choices alone.
function setHidePage(page, v) {
  S.hidePages[page] = v; lsSet('pw_hide_pages', JSON.stringify(S.hidePages)); markHidden();
  if (S.st) S.st.prefs.pages[page] = v;
  api('PUT', '/api/settings', { ui_hide_pages: { [page]: v } }).catch(() => {});
  renderRoute();
}
function setHideAll(v) {
  S.hideAll = v; lsSet('pw_hide', v ? '1' : '0'); markHidden();
  if (S.st) S.st.prefs.hide = v;
  api('PUT', '/api/settings', { ui_hide: v }).catch(() => {});
  renderRoute();
}
function eyeButton(page) {
  const locked = S.hideAll;
  const hidden = isHidden();
  const label = locked ? '已在「設定」隱藏所有金額' : hidden ? '顯示這一頁的金額' : '隱藏這一頁的金額';
  const btn = h('button', { class: 'eye' + (locked ? ' locked' : ''), type: 'button', 'aria-pressed': String(hidden), 'aria-label': label, title: label,
    onclick: () => { if (locked) toast('已在「設定」打開「隱藏所有金額」。要單獨顯示這一頁，請先到設定頁關閉它。'); else setHidePage(page, !S.hidePages[page]); } });
  btn.replaceChildren(hidden
    ? svg(['path', { d: 'M3 10c2.2 3.2 5.4 5 9 5s6.8-1.8 9-5' }], ['path', { d: 'M12 15v3' }], ['path', { d: 'M7 13.6l-1.4 2.4' }], ['path', { d: 'M17 13.6l1.4 2.4' }])
    : svg(['path', { d: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z' }], ['circle', { cx: '12', cy: '12', r: '3' }]));
  return btn;
}

// The short explanation under a page title. On the phone it waits behind a small "ⓘ" next to the title (the paragraph pushed the page down by 100-150px); on a computer it stays visible.
// 1.81.4 (asked: 換匯、投資 had 400–500 characters of explanation lying on the page): a long explanation folds behind one small row — ⓘ and
// a few words — that opens it (the whole row takes the click)
// 1.81.19 (asked: 電腦版搜尋提示看得到): the way to write a search (amounts, several words, leaving one out) behind a small ⓘ next to 搜尋; tapping the box (or ⓘ again) closes it
function txQHelp() {
  const rows = [['午餐 全聯', '兩個字都要有'], ['>500　<100　>=500　=1280', '金額大於、小於、至少、剛好'], ['100-300', '金額從 100 到 300'], ['-公司', '不要含「公司」的'], ['"兩 個字"', '含空白的詞用引號包起來'], ['全聯 >200 -公司', '可以全部合在一起']];
  const box = h('span', { class: 'tx-q-ex', role: 'note', hidden: !S.txQHelp, onclick: (e) => { e.preventDefault(); e.stopPropagation(); close(); } },
    h('b', null, '搜尋怎麼寫'), rows.map(([q, t]) => h('span', { class: 'tx-q-row' }, h('code', null, q), t)));
  const btn = h('button', { class: 'info-btn tx-q-info', type: 'button', 'aria-label': '搜尋怎麼寫', 'aria-expanded': String(!!S.txQHelp), title: '搜尋怎麼寫', onclick: (e) => { e.preventDefault(); e.stopPropagation(); S.txQHelp ? close() : open(); } }, 'ⓘ');
  const open = () => { S.txQHelp = true; box.hidden = false; btn.setAttribute('aria-expanded', 'true'); btn.classList.add('on'); };
  const close = () => { S.txQHelp = false; box.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.classList.remove('on'); };
  if (S.txQHelp) btn.classList.add('on');
  return h('span', { class: 'tx-q-help' }, btn, box);
}
function hintFold(label, ...kids) {
  return h('details', { class: 'hint-fold' }, h('summary', null, h('span', { 'aria-hidden': 'true' }, 'ⓘ'), label || '說明'), h('p', { class: 'hint' }, ...kids));
}
function pageIntro(text, { fold = false } = {}) {                     // 1.80.8 fold: folded behind ⓘ on a computer too (long explanations)
  if (!isPhone() && !fold) return { btn: null, p: h('p', { class: 'sub' }, text) };
  const p = h('p', { class: 'sub intro-note', hidden: true }, text);
  const btn = h('button', { class: 'info-btn', type: 'button', 'aria-label': '這一頁的說明', 'aria-expanded': 'false', title: '說明', onclick: () => {
    const open = p.hidden; p.hidden = !open; btn.setAttribute('aria-expanded', String(open)); btn.classList.toggle('on', open);
  } }, 'ⓘ');
  return { btn, p };
}

async function refresh() {
  S.refreshing = (S.refreshing || 0) + 1;
  try { return await refreshNow(); } finally {
    S.refreshing -= 1;
    try { window.dispatchEvent(new Event('tallomi:refreshed')); } catch { /* old browsers */ }     // 1.77.2: an open report detail redraws itself
  }
}
// 1.73.3: what the page was doing when it got stuck or a tap waited (診斷紀錄 notes it with the freeze)
window.pwBusy = () => [S.refreshing ? '重新整理' : '', S.warming ? '先拿其他頁' : '', S.netWaiting ? `等電腦回 ${S.netWaiting} 個問題` : '',
  document.querySelector('dialog[open]') ? '開著對話框' : ''].filter(Boolean).join('、') || '沒有在做別的';
async function refreshNow() {
  const kept = S.lsStale ? lsHit('/api/state') : null;  // 1.72.6: drawn from last time first (boot); the real answers follow at once
  if (!kept) pfRoute(currentRoute());                  // the page's own questions leave now, together with the one for the state (not one after the other)
  const st = kept || (await pfState()) || await api('GET', '/api/state');
  // (1.81.4: only a whole state ever takes the place of the one in use — see the note on cut-off answers in apiNetGo)
  if (!st || typeof st !== 'object' || !st.version || !Array.isArray(st.accounts)) { const err = new Error('電腦的回答不完整，稍後會再試一次'); err.network = true; throw err; }
  S.st = st;
  if (!kept && pfStateRid) lsKeep('/api/state', S.st, pfStateRid);     // (when it came the normal way apiNetGo kept it already)
  S.lastRefresh = Date.now(); S.day = nowLocal().slice(0, 10);
  if (S.st) while (stWaiters.length) stWaiters.shift()(S.st);
  if (!kept && typeof offlineSync === 'function') await offlineSync();
  if (!kept && typeof locAfterRefresh === 'function') locAfterRefresh().catch(() => {});
  if (!S.prefsApplied && S.st.prefs) { S.prefsApplied = true; applyPrefs(S.st.prefs); }
  if (typeof skinPaletteNow === 'function') { try { skinPaletteNow(); } catch { /* colours stay as they were */ } }     // 1.78.6: chart colours of the look
  $('#ver').textContent = `版本 ${S.st.version}`;
  updateAdvBadge();
  updateModeTag();
  updateUpdateBar();
  updateSyncLine(S.st.sheets);
  const first = activeAccounts()[0];
  if (!acct(S.entry.account_id) || acct(S.entry.account_id).archived) S.entry.account_id = first ? first.id : null;
  if (S.entry.to_account_id && !acct(S.entry.to_account_id)) S.entry.to_account_id = null;
  await renderRoute();
  if (!kept) lsWarmSoon();                             // 1.72.8: the pages visited before, fetched ahead while the phone is idle
}
async function afterChange(msg, action) { if (msg) toast(msg, false, action); watchSync(); try { await refresh(); } catch (e) { fail(e); } }

function updateSyncLine(sh) {
  const line = $('#sync-line');
  const dot = h('span', { class: 'dot' });
  let text = 'Google 試算表：未設定';
  if (sh && !sh.has_credentials) text = 'Google 試算表：未上傳金鑰';
  else if (sh && !sh.key) text = 'Google 試算表：未設定試算表';
  if (sh && sh.configured) {
    const s = sh.status || {};
    if (!navigator.onLine) { dot.classList.add('off'); text = '離線中，連線後自動同步'; line.title = '記帳資料都存在這台電腦裡，網路恢復後會自動上傳到 Google 試算表。'; return line.replaceChildren(dot, h('span', null, text)); }
    if (s.state === 'syncing') { dot.classList.add('busy'); text = '同步中…'; }
    else if (s.state === 'offline') { dot.classList.add('off'); text = '離線中，連線後自動同步'; line.title = s.error || ''; }
    else if (s.state === 'error') { dot.classList.add('err'); text = '同步失敗'; line.title = s.error || ''; }
    else if (s.state === 'ok') { dot.classList.add('ok'); const lo = String(s.last_ok || ''), nd = new Date(), today = lo.slice(0, 10) === `${nd.getFullYear()}-${String(nd.getMonth() + 1).padStart(2, '0')}-${String(nd.getDate()).padStart(2, '0')}`; text = `已同步 ${today ? '' : lo.slice(5, 10).replace('-', '/') + ' '}${lo.slice(11, 16)}`; }
    else text = sh.auto ? 'Google 試算表：自動同步已開啟' : 'Google 試算表：自動同步已關閉';
  }
  if (!(sh && sh.status && ['error', 'offline'].includes(sh.status.state))) line.title = '';
  line.replaceChildren(dot, h('span', null, text));
}

// After a change, tell the user whether the Google Sheet caught up (the push runs ~2s later in the background).
let syncWatch = 0;
async function watchSync() {
  const sh = S.st && S.st.sheets;
  if (!sh || !sh.configured || !sh.auto) return;
  const me = ++syncWatch, t0 = Date.now(), prevOk = sh.status.last_ok;
  await new Promise((r) => setTimeout(r, 2600));
  while (me === syncWatch && Date.now() - t0 < 25000) {
    let cur;
    try { cur = await api('GET', '/api/sheets'); } catch { return; }
    updateSyncLine(cur);
    if (cur.status.state === 'offline') { toast('目前離線：已先存在這台電腦，連線後會自動同步'); return; }
    if (cur.status.state === 'error') { toast(`Google 試算表同步失敗：${cur.status.error}`, true); return; }
    if (cur.status.state === 'ok' && cur.status.last_ok !== prevOk) { toast('已同步到 Google 試算表'); return; }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

// -------------------------------------------------------------------- router
// Phone tab bar: shows 6 tabs, the rest by swiping. Keep the current tab in view and show a soft edge where more tabs are hidden.
function navEdges() {
  const nav = document.querySelector('.nav'), side = document.querySelector('.side');
  if (!nav || !side) return;
  const more = nav.scrollWidth - nav.clientWidth > 2;
  side.toggleAttribute('data-more-left', more && nav.scrollLeft > 2);
  side.toggleAttribute('data-more-right', more && nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 2);
}
function navReveal() {
  const nav = document.querySelector('.nav'), cur = nav && nav.querySelector('a[aria-current]');
  if (cur && nav.scrollWidth > nav.clientWidth + 2) {
    // (1.81.2: 更多 stays at the right end over the sliding pages: the room for them is the bar less 更多)
    // (1.81.16: 總覽 stays at the left end too: the room for the sliding pages is between the two)
    const more = nav.querySelector('.nav-more'), pin = nav.querySelector('a.nav-pin');
    const wide = (e) => (e && e.getClientRects().length && getComputedStyle(e).position === 'sticky' ? e.offsetWidth : 0);
    const left = cur === pin ? 0 : wide(pin), room = nav.clientWidth - wide(more) - left;
    const l = cur.offsetLeft, r = l + cur.offsetWidth;
    if (cur !== pin && (l < nav.scrollLeft + left - 1 || r > nav.scrollLeft + left + room + 1)) nav.scrollTo({ left: Math.max(0, l - left - (room - cur.offsetWidth) / 2) });
  }
  navEdges();
}
{ const n = document.querySelector('.nav'); if (n) n.addEventListener('scroll', navEdges, { passive: true }); }
// 1.80.7: on a phone the tab bar holds the four pages chosen in 設定 → 外觀 (look.nav) and 更多, which lists every page.
// 1.81.2 (asked: 下面介面僅顯示5個外 左右滑要能看到全部的介面): the other pages follow the four in the bar, reached by swiping it sideways
// (CSS `order`; the swipe between pages keeps the whole order); on a computer the side menu lists them all, in their own order.
const NAV_DEFAULT = ['overview', 'calendar', 'transactions', 'reports'];
function navChosen(look) { const v = (look || (S.st && S.st.prefs && S.st.prefs.look) || {}).nav; return Array.isArray(v) && v.length ? v : NAV_DEFAULT; }
function applyNav(look) {
  const nav = document.querySelector('.nav'); if (!nav) return;
  const chosen = navChosen(look), keep = new Set(chosen);
  // 1.81.16 (整合規劃 ⚡): when 總覽 is one of the four, it is pinned at the left end of the phone's bar (like 更多 at the right end): the other
  // pages slide between the two, so 總覽 is one tap away whichever way the bar was swiped (style.css `.nav a.nav-pin`)
  const pinned = keep.has('overview');
  nav.querySelectorAll('a[data-route]').forEach((a, i) => {
    a.classList.toggle('nav-off', !keep.has(a.dataset.route));
    a.classList.toggle('nav-pin', pinned && a.dataset.route === 'overview');
    a.style.setProperty('--nav-order', a.dataset.route === 'overview' && pinned ? -1 : keep.has(a.dataset.route) ? chosen.indexOf(a.dataset.route) : 10 + i);
  });
  const side = nav.closest('.side'); if (side) side.toggleAttribute('data-pin', pinned);
  let more = nav.querySelector('.nav-more');
  if (!more) {
    more = h('button', { type: 'button', class: 'nav-more', 'aria-haspopup': 'dialog', onclick: () => openNavMore() });
    more.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
    more.append('更多');
    nav.append(more);
  }
  navMoreMark();
  nav.scrollLeft = 0;
  navReveal();
}
try { applyNav(JSON.parse(lsGet('pw_look') || '{}') || {}); } catch { /* no bar yet */ }
window.onThemeFlip = () => { if (S.st && typeof renderRoute === 'function') renderRoute(); };      // 1.80.7: the system went dark (or light): charts take the new colours       // (the tab bar is right before the first answer)
function navMoreMark() {
  const more = document.querySelector('.nav .nav-more'); if (!more) return;
  const off = !navChosen().includes(S.route);
  more.classList.remove('on');                         // (1.81.2: the page's own tab is in the bar now — it is the one lit, scrolled into view)
  const a = document.querySelector(`.nav a[data-route="${S.route}"]`);
  more.setAttribute('aria-label', off && a ? `更多頁面（目前在${a.textContent.trim()}）` : '更多頁面');
}
function openNavMore() {
  const links = [...document.querySelectorAll('.nav a[data-route]')].filter((a) => !a.hidden);
  const dlg = openDialog({ title: '所有頁面', body: h('div', { class: 'nav-sheet' },
    h('div', { class: 'nav-sheet-grid' }, links.map((a) => {
      const b = h('a', { class: 'nav-sheet-item' + (a.dataset.route === S.route ? ' on' : ''), href: a.getAttribute('href'), onclick: () => dlg.close() });
      b.innerHTML = a.querySelector('svg') ? a.querySelector('svg').outerHTML : '';
      b.append(a.textContent.trim());
      return b;
    })),
    h('p', { class: 'hint', style: 'margin:0' }, '下方選單前 4 頁可以在', setJump('設定 → 外觀', 'look', '外觀'), '換；其他頁面接在後面，把下方選單左右滑就看得到。左右滑頁面也會依序經過每一頁。')) });
}
window.addEventListener('resize', navEdges);

// 1.80.8: while the page scrolls, moving decorations (the petals) hold still, so the frames go to the scrolling (a photo behind the page made it stutter)
let scrollingT = 0;
function scrollingMark() { const r = document.documentElement; if (!r.classList.contains('is-scrolling')) r.classList.add('is-scrolling'); clearTimeout(scrollingT); scrollingT = setTimeout(() => r.classList.remove('is-scrolling'), 180); }
// The round "記一筆" button steps out of the way while the page scrolls down (it sat on top of the 編輯 button at the end of a row) and comes back as soon as the page scrolls up or reaches the top.
{
  let lastY = window.scrollY, run = 0;
  window.addEventListener('scroll', () => {
    const y = window.scrollY, d = y - lastY; lastY = y;
    scrollingMark();
    if (y < 80) { run = 0; document.documentElement.classList.remove('fab-away'); return; }
    run = (run > 0) === (d > 0) ? run + d : d;
    if (run > 14) document.documentElement.classList.add('fab-away');
    else if (run < -10) document.documentElement.classList.remove('fab-away');
  }, { passive: true });
}
// 1.81.19 (使用者 2026-12-13 01:38：被蓋住的功能要能左右滑看到): every box on the page that scrolls sideways and has more than fits gets
// sx-r (more to the right) / sx-l (more to the left), which fade that edge (style.css), so it reads as "swipe for more"; kept up to date when
// the page is drawn again, the window changes size or the box is scrolled
function scrollHintOne(el) {
  const more = el.scrollWidth - el.clientWidth > 2, x = Math.abs(el.scrollLeft);
  el.classList.toggle('sx-l', more && x > 2);
  el.classList.toggle('sx-r', more && x < el.scrollWidth - el.clientWidth - 2);
}
function scrollHints(root = document) {
  for (const el of root.querySelectorAll('#view *, dialog[open] *')) {
    if (el.scrollWidth <= el.clientWidth + 2 && !el.classList.contains('sx-l') && !el.classList.contains('sx-r')) continue;
    if (el.closest('svg')) continue;
    const ox = getComputedStyle(el).overflowX;
    if (ox === 'auto' || ox === 'scroll') scrollHintOne(el);
    else if (el.classList.contains('sx-l') || el.classList.contains('sx-r')) el.classList.remove('sx-l', 'sx-r');
  }
}
{
  let t = 0;
  const later = () => { clearTimeout(t); t = setTimeout(() => scrollHints(), 150); };
  document.addEventListener('scroll', (e) => { const el = e.target; if (el && el.nodeType === 1 && el.scrollWidth > el.clientWidth + 2) scrollHintOne(el); }, { capture: true, passive: true });
  window.addEventListener('resize', later);
  window.addEventListener('load', () => { const v = document.getElementById('view'); if (v) new MutationObserver(later).observe(v, { childList: true, subtree: true }); new MutationObserver(later).observe(document.body, { childList: true }); later(); });
}
const ROUTES = { overview: viewOverview, calendar: viewCalendar, advances: viewAdvances, transactions: viewTransactions, exchange: viewExchange, invest: viewInvest, accounts: viewAccounts, reports: viewReports, categories: viewCategories, tags: viewTags, settings: viewSettings };
function currentRoute() { const r = (location.hash || '').replace('#/', '').split('/')[0]; return ROUTES[r] ? r : 'overview'; }
// 1.80.4: what follows the page in the address (#/settings/<group>); '' when nothing
function currentSub() { const p = (location.hash || '').replace('#/', '').split('/'); return p.length > 1 ? decodeURIComponent(p.slice(1).join('/')) : ''; }
// 1.71.0: opening the program with no page named in the address returns to the page that was open last time (this device only; Settings → 外觀 can switch it off).
const LAST_ROUTE = 'pw_last_route', RESTORE_LAST = 'pw_restore_last';
const restoreLastOn = () => lsGet(RESTORE_LAST) !== '0';
(function restoreLastPage() {
  if (!restoreLastOn() || (location.hash && location.hash !== '#' && location.hash !== '#/')) return;      // a link or the tray's 記一筆 already says where to go
  const last = lsGet(LAST_ROUTE);
  if (last && last !== 'overview' && last !== 'settings' && ROUTES[last]) history.replaceState(null, '', location.pathname + location.search + '#/' + last);
})();
// Leaving a page keeps its finished picture for a few minutes; coming back shows it at once while the fresh data loads behind it
// (the same swap used for a live change), so switching pages never starts from a blank screen.
const routeSnaps = {};
const SNAP_MAX_AGE = 10 * 60 * 1000;
// 1.80.9: a page with charts is kept too (報表, 標籤, 帳戶…): each chart is copied into a plain picture first, since the charts themselves are
// taken down when the page is left. Coming back shows the pictures at once; the fresh page with live charts is swapped in when it is ready.
function snapCanvases(view) {
  for (const cv of view.querySelectorAll('canvas')) {
    if (cv.classList.contains('snap-pic')) continue;
    const w = cv.clientWidth, ht = cv.clientHeight;
    const pic = document.createElement('canvas');
    pic.className = 'snap-pic'; pic.setAttribute('aria-hidden', 'true');
    pic.width = cv.width || 1; pic.height = cv.height || 1;
    pic.style.cssText = `display:block;width:${w ? w + 'px' : '100%'};height:${ht ? ht + 'px' : 'auto'};max-width:100%`;
    try { if (cv.width && cv.height) pic.getContext('2d').drawImage(cv, 0, 0); } catch { /* a picture that cannot be copied is left blank */ }
    cv.replaceWith(pic);
  }
}
// 1.53.0 — on a phone, slide a finger left/right over the page to go to the next/previous page of the main menu (總覽 ⇄ 月曆 ⇄ 交易 …).
// Not started on things that already use a sideways move: swipeable rows, the calendar grid, anything that scrolls sideways, charts, fields, sheets.
const PAGE_SWIPE_AT = 70;
const CAL_EDGE = 64;                                                   // on the calendar grid only a slide that starts this close to a side of the screen changes page; elsewhere on it, it changes month
const calEdge = (x) => x < CAL_EDGE || x > document.documentElement.clientWidth - CAL_EDGE;
function pageSwipeSkip(t, x) {
  if (!t || !t.closest) return true;
  if (t.closest('.cal') && !calEdge(x)) return true;
  if (t.closest('.swipeable') && !calEdge(x)) return true;           // 1.60.1: a row with swipe actions keeps its own slide, except near the two sides of the screen, where a slide changes page
  if (t.closest('dialog, input, select, textarea, canvas, .nav, .no-page-swipe, [draggable=true], .tile.lifted, .tpl-row, .kb, summary')) return true;
  for (let n = t; n && n !== document.body; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 2) { const ox = getComputedStyle(n).overflowX; if (ox === 'auto' || ox === 'scroll') return true; }
  }
  return false;
}
// The main menu's visible pages in order, with their names. Read once per gesture (it cannot change while a finger is down):
// looking it up on every finger move forced the page to be laid out again each frame.
function pageSwipeNav() {
  const order = [], name = {};
  for (const a of document.querySelectorAll('.nav a[data-route]')) {
    if (a.hidden || (a.offsetParent === null && !a.getClientRects().length && !a.classList.contains('nav-off'))) continue;     // (1.80.7: a page moved under 更多 still swipes in order)
    order.push(a.dataset.route); name[a.dataset.route] = a.textContent.trim();
  }
  return { order, name };
}
function pageSwipeTarget(dir, nav) {
  const order = (nav || pageSwipeNav()).order, i = order.indexOf(S.route);
  return i < 0 ? null : order[i + dir] || null;
}
{
  let st = null;
  const view = () => $('#view');
  const spring = (v) => { v.style.transition = 'transform .22s cubic-bezier(.2,.8,.3,1)'; v.style.transform = ''; setTimeout(() => { v.style.transition = ''; }, 200); };
  document.addEventListener('pointerdown', (e) => {
    st = null;
    if (e.pointerType !== 'touch' || !e.isPrimary || !isPhone() || document.querySelector('dialog[open]')) return;
    const W = document.documentElement.clientWidth;
    if (e.clientX < 22 || e.clientX > W - 22 || pageSwipeSkip(e.target, e.clientX)) return;      // the screen's edges belong to the system's own swipe-back
    st = { x: e.clientX, y: e.clientY, on: false, dx: 0, t: performance.now(), nav: null };
  });
  // the page follows the finger while it is down; a hint at the top names the page it will open and says when letting go will do it.
  // Letting go past a third of the width (or after a quick flick) slides the page away and opens the neighbour, otherwise it springs back.
  const atAt = () => Math.min(130, Math.max(PAGE_SWIPE_AT, document.documentElement.clientWidth * 0.28));
  let raf = 0, hint = null, peek = null;
  // the neighbouring page's place-holder, parked beside the page and carried along with it, so the next page really comes in from the side
  const peekFor = (dx, to, label) => {
    const W = document.documentElement.clientWidth;
    if (!to) { if (peek) { peek.remove(); peek = null; } return; }
    if (!peek) { document.querySelectorAll('.page-peek').forEach((n) => n.remove()); peek = h('div', { class: 'page-peek', 'aria-hidden': 'true' }); document.body.appendChild(peek); }
    if (peek.dataset.r !== to) {                                   // the same grey outline the page shows while it loads, with its name where the title will be
      peek.dataset.r = to; const sk = skeletonFor(to); sk.querySelector('.sk-title').replaceWith(h('h2', { class: 'pk-name' }, label)); peek.replaceChildren(sk);
    }
    peek.style.transform = `translate3d(${dx + (dx < 0 ? W : -W)}px,0,0)`;
  };
  const hintFor = (dx, to, armed, label) => {
    if (!to) { if (hint) { hint.remove(); hint = null; } return; }
    if (!hint) { document.querySelectorAll('.page-pill').forEach((n) => n.remove()); hint = h('div', { class: 'page-pill hint', role: 'status' }); document.body.appendChild(hint); }
    if (hint.classList.contains('armed') !== armed) hint.classList.toggle('armed', armed);
    const text = (dx < 0 ? '' : '‹ ') + label + (dx < 0 ? ' ›' : '');
    if (hint.textContent !== text) hint.textContent = text;          // only when it changes: rewriting the same words every frame made the page lay out again
  };
  document.addEventListener('pointermove', (e) => {
    if (!st) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.on) {
      if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx) / 1.5) { st = null; return; }    // scrolling, not swiping
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 2) return;
      st.on = true; st.nav = pageSwipeNav(); view().style.transition = 'none'; view().style.willChange = 'transform';
    }
    const to = pageSwipeTarget(dx < 0 ? 1 : -1, st.nav);
    if (to && Math.abs(dx) > 24 && st.pf !== to) { st.pf = to; pfHeadStart(to); }                    // 1.62.0: the neighbour's questions leave while the finger is still moving
    st.real = !!to; st.dx = to ? dx : dx * 0.25;                                                         // nothing on that side: only a little rubber band
    const armed = !!to && Math.abs(dx) >= atAt();
    if (armed !== st.armed) { st.armed = armed; if (armed && navigator.vibrate) { try { navigator.vibrate(8); } catch { /* not supported */ } } }
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (st && st.on) { view().style.transform = `translate3d(${st.dx}px,0,0)`; const t2 = pageSwipeTarget(st.dx < 0 ? 1 : -1, st.nav), label = t2 && st.nav.name[t2]; hintFor(st.dx, t2, !!st.armed, label); peekFor(st.dx, st.real ? t2 : null, label); } });
  });
  document.addEventListener('pointerup', (e) => {
    if (!st) return; const { on, t, nav } = st; const dx = e.clientX - st.x, dy = e.clientY - st.y; st = null;
    if (!on) return;
    S.pageSwiped = Date.now();
    const vw = view(); vw.style.willChange = '';
    if (hint) { hint.remove(); hint = null; }
    const dir = dx < 0 ? 1 : -1;
    const flick = Math.abs(dx) > 40 && Math.abs(dx) / Math.max(1, performance.now() - t) > 0.3;      // a quick short flick also counts (over 0.3 px per ms on the whole way)
    const to = (Math.abs(dx) >= atAt() || flick) && Math.abs(dx) >= Math.abs(dy) * 1.5 ? pageSwipeTarget(dir, nav) : null;
    if (!to) { peekFor(0, null); spring(vw); return; }
    const W = document.documentElement.clientWidth;
    const out = dx < 0 ? -W : W, left = Math.max(0.12, Math.min(0.26, (W - Math.abs(dx)) / W * 0.3));     // finish the slide from where the finger let go
    vw.style.transition = `transform ${left}s cubic-bezier(.3,.7,.3,1)`; vw.style.transform = `translate3d(${out}px,0,0)`;
    if (peek) { peek.style.transition = `transform ${left}s cubic-bezier(.3,.7,.3,1)`; peek.style.transform = 'translate3d(0,0,0)'; }
    setTimeout(() => {
      vw.style.transition = 'none'; vw.style.transform = '';
      location.hash = '#/' + to;
      pageNameToast(to);
      const pk = peek; peek = null;
      if (pk) setTimeout(() => { pk.style.transition = 'opacity .16s'; pk.style.opacity = '0'; setTimeout(() => pk.remove(), 200); }, 150);   // the real page has been built by now: let the place-holder fade off
      vw.style.transition = '';
    }, left * 1000 + 10);
  });
  document.addEventListener('pointercancel', () => { if (st && st.on) { const v = view(); v.style.opacity = ''; v.style.willChange = ''; if (hint) { hint.remove(); hint = null; } peekFor(0, null); spring(v); } st = null; });
  document.addEventListener('click', (e) => { if (Date.now() - (S.pageSwiped || 0) < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
}
// 1.73.0 — 下拉更新 (pull to refresh), on every page. 1.74.0: the way iPhone apps do it. With the page at its top, pulling down with a finger moves
// the whole page down with the finger (heavier the further it goes); in the gap above it the iPhone's spinner grows spoke by spoke. As soon as the
// pull is far enough the refresh starts — the finger does not have to let go first — and the spinner turns; on letting go the page waits a little
// lower until the fresh page is on screen, then slides back up. Not from inside a dialog, a field, a list that scrolls by itself or anything that has
// its own drag; a slide to the side stays a page change. (Touch events, not pointer events: the browser keeps them while it does not scroll.)
const PTR = { AT: 64, HOLD: 52, MAX: 150, top: 0, finger: false, d: 0, moved: 0 };     // pull distance (px of page movement) that refreshes / where the page waits / furthest
function ptrSpinner() {
  let m = document.querySelector('.ptr');
  if (!m) { m = h('div', { class: 'ptr', 'aria-hidden': 'true' }, h('span', { class: 'ptr-wheel' }, ...Array.from({ length: 12 }, (_, i) => h('i', { style: `--i:${i}` })))); document.body.appendChild(m); }
  return m;
}
// Page and spinner at a distance d below the page's own place; `slide` animates the move (letting go, the refresh ending).
function ptrPlace(d, slide) {
  const v = $('#view'), m = ptrSpinner();
  PTR.d = d;
  const ease = slide ? 'transform .3s cubic-bezier(.2,.8,.3,1), opacity .25s' : 'none';
  m.style.transition = ease;
  v.style.setProperty('--ptr-ease', ease);                          // the page's own parts move (style.css), not #view: the round 記一筆 button stays put
  v.style.setProperty('--ptr-y', `${Math.round(d)}px`);
  if (d > 0) v.classList.add('ptr-on');
  const grown = m.classList.contains('busy') ? 12 : Math.max(0, Math.min(12, Math.floor((d / PTR.AT) * 12)));
  m.style.setProperty('--grown', grown);
  m.querySelectorAll('i').forEach((n, i) => n.classList.toggle('on', i < grown));
  m.style.transform = `translate3d(-50%, ${Math.round(PTR.top + Math.max(0, d / 2 - 14))}px, 0)`;
  m.style.opacity = d > 4 || m.classList.contains('busy') ? String(Math.min(1, d / 30)) : '0';
}
// Back to rest: the page in its place, the spinner gone (once nothing is refreshing and the finger is off the screen).
function ptrRest() {
  const m = document.querySelector('.ptr');
  ptrPlace(0, true);
  setTimeout(() => {
    if (S.pullBusy || PTR.finger) return;
    if (!PTR.d) $('#view').classList.remove('ptr-on');
    if (m && !m.classList.contains('busy') && !PTR.d) m.remove();
  }, 320);
}
{
  let p = null;
  const ownScroll = (t) => {
    for (let n = t; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (n.scrollTop > 0) { const oy = getComputedStyle(n).overflowY; if (oy === 'auto' || oy === 'scroll') return true; }
    }
    return false;
  };
  const skip = (t) => !t || !t.closest || !!t.closest('dialog, input, select, textarea, [contenteditable=true], .lockscreen, .cat-menu, .emoji-grid, [draggable=true], .tile.lifted, .tpl-row, .kb, .no-pull') || ownScroll(t);
  const heavy = (pull) => PTR.MAX * (1 - Math.exp((-pull * 0.6) / PTR.MAX));       // follows the finger at first, then less and less (rubber band)
  // The refresh starts while the finger is still down and redraws the page, so the element under the finger can leave the page; the browser
  // then sends the rest of the touch only to that element (it no longer reaches the document). So the element gets the listeners as well.
  let seen = null;
  const once = (f) => (e) => { if (e === seen) return; seen = e; f(e); };
  const move = once((e) => {
    if (!p) return;
    if (e.touches.length !== 1) { if (p.on) { PTR.finger = false; if (S.pullBusy) ptrPlace(PTR.HOLD, true); else ptrRest(); } drop(); return; }
    const t = e.touches[0], dy = t.clientY - p.y, dx = t.clientX - p.x;
    if (!p.on) {
      if (dy < 10) { if (dy < -4 || Math.abs(dx) > 12) drop(); return; }          // up (scrolling) or sideways (a page change): not ours
      if (Math.abs(dx) > dy * 0.7 || window.scrollY > 0) { drop(); return; }
      p.on = true; p.y = t.clientY; PTR.finger = true;                              // counted from here, so the page does not jump
      if (!S.pullBusy) PTR.top = Math.max(0, $('#view').getBoundingClientRect().top);
    }
    PTR.moved = Date.now();
    if (e.cancelable) e.preventDefault();                                           // no bounce of the page meanwhile
    const d = Math.min(PTR.MAX, p.base + heavy(Math.max(0, t.clientY - p.y)));
    ptrPlace(d, false);
    if (d >= PTR.AT && !S.pullBusy) pullRefresh();                                 // far enough: refresh now, like iPhone apps (no need to let go first)
  });
  const end = once(() => {
    const g = p; drop();
    if (!g || !g.on) return;
    PTR.finger = false;
    if (S.pullBusy) ptrPlace(PTR.HOLD, true);                                       // the page waits a little lower while the fresh one comes
    else ptrRest();
  });
  const drop = () => {
    if (p && p.tg) { p.tg.removeEventListener('touchmove', move); p.tg.removeEventListener('touchend', end); p.tg.removeEventListener('touchcancel', end); }
    p = null;
  };
  document.addEventListener('touchstart', (e) => {
    drop();
    PTR.finger = false;                                                             // a new touch: whatever the last one left is over
    if (e.touches.length !== 1 || !S.st || window.scrollY > 0 || document.querySelector('dialog[open], .lockscreen') || skip(e.target)) return;
    const t = e.touches[0];
    p = { x: t.clientX, y: t.clientY, on: false, base: S.pullBusy ? PTR.d : 0, tg: e.target };   // while refreshing the page can be held again from where it waits
    e.target.addEventListener('touchmove', move, { passive: false });
    e.target.addEventListener('touchend', end, { passive: true });
    e.target.addEventListener('touchcancel', end, { passive: true });
  }, { passive: true });
  document.addEventListener('touchmove', move, { passive: false });
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', end, { passive: true });
}
// 1.73.1 — what a pull also does on some pages, before the page is asked for again. 投資: the latest share prices (asked for now, not the
// "a minute ago is fresh enough" of the page's own timer) and exchange rates, both at once. A source that does not answer is said on the page
// itself (prices) or in a short note (rates); the page is refreshed anyway.
const PULL_EXTRA = {
  invest: async () => {
    const rates = api('POST', '/api/rates/refresh').then((r) => r, (e) => ({ error: e.message }));
    await Promise.all([typeof invFetch === 'function' ? invFetch(true) : null, rates]);
    const r = await rates;
    if (r && r.error) toast(`匯率沒有更新：${r.error}`, true);
  },
};
// The refresh itself (also used by the tests and by a pull far enough): the spinner turns until the fresh page is on screen, at least a moment so
// it is seen; then, unless the finger still holds the page, the page slides back up.
async function pullRefresh() {
  if (S.pullBusy) return;
  S.pullBusy = true;
  const m = ptrSpinner();
  m.classList.add('busy');
  if (!PTR.finger) { if (!PTR.d) PTR.top = Math.max(0, $('#view').getBoundingClientRect().top); ptrPlace(PTR.HOLD, true); }
  else ptrPlace(PTR.d, false);
  const t0 = performance.now();
  try {
    delete routeSnaps[S.route];
    const extra = PULL_EXTRA[S.route];
    if (extra) await extra();
    await refresh();
  } catch (e) { fail(e); }
  const left = 600 - (performance.now() - t0);
  if (left > 0) await sleep(left);
  S.pullBusy = false;
  m.classList.remove('busy');
  if (!PTR.finger) ptrRest();
  else {                                                                            // still held: the spinner stops; letting go brings the page back
    ptrPlace(PTR.d, false);
    const watch = setInterval(() => {                                               // (and if the end of the touch never arrives, back up anyway)
      if (!PTR.finger || S.pullBusy) { clearInterval(watch); return; }
      if (Date.now() - (PTR.moved || 0) > 4000) { clearInterval(watch); PTR.finger = false; ptrRest(); }
    }, 500);
  }
}
// 1.60.1 — tapping the menu icon of the page you are already on (a second tap on the same icon) takes it back to the top.
let iconTopUntil = 0;
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest ? e.target.closest('.nav a[data-route], .side a[data-route]') : null;
  if (!a || a.dataset.route !== S.route || document.querySelector('dialog[open]')) return;
  e.preventDefault();
  if (window.scrollY < 2) return;
  iconTopUntil = Date.now() + 900;
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
});
// The new page's name, shown at the top for a moment, so a quick run of swipes never loses the way.
function pageNameToast(route) {
  const a = document.querySelector(`.nav a[data-route="${route}"]`); if (!a) return;
  document.querySelectorAll('.page-pill').forEach((n) => n.remove());
  const pill = h('div', { class: 'page-pill', role: 'status' }, a.textContent.trim());
  document.body.appendChild(pill);
  setTimeout(() => pill.classList.add('out'), 900);
  setTimeout(() => pill.remove(), 1250);
}
// 1.78.6: a new page fades in over 140 ms (opacity only, which the graphics chip does by itself: no extra layout work on an old phone)
function viewEnter(view) {
  // restart the fade when pages follow each other quickly: 1.80.9 swaps between two identical animations instead of reading offsetWidth,
  // which made the browser lay out the whole new page at once in the middle of showing it (about 40 ms on a slow phone)
  view.classList.add('v-enter');
  view.classList.toggle('v-alt');
}
async function renderRoute() {
  if (!S.st) return;
  const my = (S.renderSeq = (S.renderSeq || 0) + 1);
  S.afterShow = S.goAfter || null; S.goAfter = null;          // goThen(): something a shortcut asked for once the next page is on screen
  const route = currentRoute();
  const view = $('#view');
  const prev = S.route;
  let same = S.route === route && view.childNodes.length > 0;
  let keptFrom = 0;                                    // 1.72.8: the page on screen was drawn from kept answers of this time (ms)
  if (route !== 'reports') S.rpHere = false;                  // 1.77.4: left the report: next time it may take what the other device chose
  if (S.route === 'transactions' && route !== 'transactions') S.txfLeft = JSON.stringify(txfPick());     // 1.77.5: what the filters were when leaving
  Object.entries(VS_PAGES).forEach(([k, page]) => { if (route !== page) S.vsHere[k] = false; });
  S.route = route; markHidden();
  if (location.hash === '#/' + route && route !== 'settings') lsSet(LAST_ROUTE, route);          // only real pages count as "last page"
  document.querySelectorAll('.nav a').forEach((a) => {
    if (a.dataset.route === route) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  navMoreMark();
  navReveal();
  ensureFab();
  if (typeof ensurePeek === 'function') ensurePeek();
  if (!same) {                                         // another page
    if (prev && prev !== route && view.childNodes.length && !view.querySelector(':scope > .empty, :scope > .skeleton')) { snapCanvases(view); routeSnaps[prev] = { nodes: [...view.childNodes], at: Date.now(), y: window.scrollY }; }
    S.charts.forEach((c) => c.destroy()); S.charts = [];
    for (const k of Object.keys(routeSnaps)) if (Date.now() - routeSnaps[k].at >= SNAP_MAX_AGE) delete routeSnaps[k];     // old pages are not kept around
    const snap = routeSnaps[route]; delete routeSnaps[route];
    if (snap && Date.now() - snap.at < SNAP_MAX_AGE) {
      view.replaceChildren(...snap.nodes); viewEnter(view); window.scrollTo(0, 0); same = true; virtualRefresh();
      // 1.81.4: the kept page goes on screen first. Building the fresh one (below) started in the same breath and, with every answer already
      // at hand, ran to the end before the browser could draw anything: coming back to 月曆 took 0.18 s where a kept page takes 0.05.
      await painted();
      if (my !== S.renderSeq) return;
    }     // 1.80.1: every page opens at its top (asked), also one kept from a moment ago
    else {
      if (lsCanDraw(route)) {                          // 1.72.8: a phone on the computer draws the page at once from the answers kept for it ...
        const used = [];
        S.lsStale = lsMap; S.lsUsed = used;
        let early = null;
        try { early = await buildStage(route, my, true); } finally { if (S.lsUsed === used) { S.lsStale = null; S.lsUsed = null; } }
        if (!early) return;
        if (!early.failed) {
          view.classList.remove('loading'); view.replaceChildren(...early.childNodes); early.remove(); viewEnter(view); window.scrollTo(0, 0); afterShown(); stageAfter(early, my);
          if (lsCurrent(used)) return;                 // ... nothing was written since they were kept: this is the fresh page
          keptFrom = Math.min(...used.map((u) => u.t || Date.now()));
          same = true;                                 // ... otherwise the fresh one is built below and swapped in ("更新中…" meanwhile)
        } else early.remove();
      }
      if (!keptFrom) {                                 // never seen (or too old): grey placeholder blocks shaped like the page + a thin progress line while it is built out of sight
        view.replaceChildren(skeletonFor(route)); view.classList.add('loading'); window.scrollTo(0, 0);
        const fresh = await buildStage(route, my, true);
        if (my === S.renderSeq) view.classList.remove('loading');
        if (fresh) { view.replaceChildren(...fresh.childNodes); fresh.remove(); viewEnter(view); window.scrollTo(0, 0); afterShown(); stageAfter(fresh, my); }
        return;
      }
    }
  }
  // The same page again (a change came in, e.g. the automatic price update): build the new page out of sight and swap it in
  // in one step, so the visible page never goes blank or jumps.
  const oldCharts = S.charts; S.charts = [];
  if (keptFrom) { S.noteBy = my; staleNote('更新中…'); }
  const fails0 = S.netFails || 0;
  const stage = await buildStage(route, my, false);
  if (keptFrom && S.noteBy === my) { S.noteBy = 0; staleNote(null); }
  if (!stage) return;                                          // the person moved on to another page meanwhile
  const netFailed = (S.netFails || 0) > fails0;                // (a page may show "連不上" inside itself instead of failing)
  if (keptFrom && (stage.failed || netFailed)) {               // 1.72.8: the computer did not answer: the kept page stays, saying when it is from (tap: try again)
    stage.remove(); S.charts.forEach((c) => c.destroy()); S.charts = oldCharts;
    if (netFailed || stage.failed.network) staleNote(`連不上電腦・顯示 ${lsWhen(keptFrom)} 的資料`, () => { staleNote(null); renderRoute(); });
    return;
  }
  const y = Date.now() < iconTopUntil ? 0 : window.scrollY;   // a tap on the page's own icon is taking it to the top: a refresh landing meanwhile must not undo that
  oldCharts.forEach((c) => c.destroy());
  if (stage.failed) view.replaceChildren(h('div', { class: 'empty' }, h('b', null, '畫面載入失敗'), stage.failed.message));
  else view.replaceChildren(...stage.childNodes);
  stage.remove();
  view.classList.remove('loading');                     // (1.81.4: a redraw asked for while the page was still being made for the first time left the page marked as loading)
  window.scrollTo(0, y);
  afterShown();
}
// 1.81.4: a page being built for the first time (out of sight, see buildStage) may leave a piece of work — its charts — for the moment it is
// on screen. Drawing a chart measures the page, and measuring the hidden copy made the browser lay the whole page out twice (標籤: 0.08 s of
// 0.25 on a slow phone). A page that is only drawn again (the one on screen, after a change) does the work at once, so its charts never blink.
function onceShown(el, fn) {
  const stage = el && el.closest ? el.closest('.stage-build[data-first]') : null;
  if (!stage) return void fn();
  (stage._after = stage._after || []).push(fn);
}
function stageAfter(stage, my) {
  const jobs = stage && stage._after;
  if (!jobs || !jobs.length) return;
  stage._after = null;
  painted().then(() => { if (my !== S.renderSeq) return; for (const f of jobs) { try { f(); } catch (e) { console.error(e); } } });
}
// One frame for the browser to put on screen what was just attached, before the next long piece of work (never waits long: a hidden tab has no frames).
function painted() {
  return new Promise((res) => {
    let done = false; const go = () => { if (!done) { done = true; res(); } };
    if (typeof requestAnimationFrame === 'function' && !document.hidden) requestAnimationFrame(() => setTimeout(go, 0));
    setTimeout(go, 150);
  });
}
// Build a page in a hidden box next to the real one (same width, so charts and rows measure right). Returns the box, or null when the
// person has already gone elsewhere. A page that fails to build shows its error in the box instead.
async function buildStage(route, my, first) {
  const view = $('#view');
  const stage = h('div', { class: (view.className.replace('loading', '').trim() + ' stage-build').trim(), 'aria-hidden': 'true' });      // (.stage-build: a list in it does not measure itself yet — see app-list.js)
  stage.style.cssText = `position:absolute;left:0;top:0;width:${view.clientWidth}px;visibility:hidden;pointer-events:none`;
  if (first) stage.dataset.first = '1';                 // (a first drawing of this page, not a redraw of the one on screen: see onceShown)
  view.parentNode.appendChild(stage);
  let failed = null;
  const learning = pfBegin();                          // which questions this page asks the computer (app-prefetch.js asks them ahead next time)
  try { await ROUTES[route](stage); } catch (e) { failed = e; }
  if (!failed && typeof guideButton === 'function') { try { guideButton(stage, route); } catch { /* the help button never breaks a page */ } }      // 1.74.0: 「這頁可以做什麼」
  pfEnd(route, learning, !failed && my === S.renderSeq);
  if (my !== S.renderSeq) { stage.remove(); return null; }
  if (failed) { stage.failed = failed; if (first) { stage.replaceChildren(h('div', { class: 'empty' }, h('b', null, '畫面載入失敗'), failed.message)); } }
  return stage;
}
// 1.81.4 (asked: 手機每一頁都有右下角的「＋」記一筆; it was on 交易 only): one + button for the whole app on a phone, outside the page (it
// stays put while pages change or slide). On 月曆 it records on the day that is chosen there. A computer has none (its pages have their own).
function ensureFab() {
  let fab = document.querySelector('body > .fab');
  if (!isPhone() || !S.st) { if (fab) fab.remove(); return; }
  if (fab) return;
  fab = h('button', { class: 'fab', type: 'button', 'aria-label': '記一筆', title: '記一筆',
    onclick: () => { const day = S.route === 'calendar' && S.cal && S.cal.sel ? S.cal.sel : ''; openQuickAdd(day ? { date: day } : {}); } }, h('span', { 'aria-hidden': 'true' }, '+'));
  document.body.append(fab);
}
window.addEventListener('resize', () => { if (typeof S !== 'undefined' && S.st) ensureFab(); });
// 1.81.4: a page is built for a phone or for a computer. When the window crosses from one to the other (a browser window pulled wider, a
// tablet turned) the page on screen is drawn again — 設定 opened narrow and then widened kept its list on the left with nothing on the right.
// Not while a box is open or something is being typed (a keyboard coming up can change the size too).
try {
  const mq = window.matchMedia(PHONE_Q);
  const onFlip = () => {
    if (typeof S === 'undefined' || !S.st) return;
    const a = document.activeElement;
    if (document.querySelector('dialog[open]') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    ensureFab(); renderRoute();
  };
  if (mq.addEventListener) mq.addEventListener('change', onFlip); else if (mq.addListener) mq.addListener(onFlip);
} catch { /* an old browser: the page is right again after the next change of page */ }

// 1.81.4 (asked: 收入 0 是綠的、支出 0 是紅的): an amount that is exactly zero is never green or red. Amounts are coloured in dozens of places;
// instead of a test at each one, whatever is coloured .pos / .neg and reads as nothing but a zero gets .zero (grey) as it is drawn or changed.
const ZERO_RE = /^[+−-]?0+(?:\.0+)?\s*%?(?:\s*[A-Z]{3})?$/;
const zeroMark = (x) => { const t = x.textContent.trim(); const z = t.length <= 12 && ZERO_RE.test(t); if (z !== x.classList.contains('zero')) x.classList.toggle('zero', z); };
function zeroUp(el) { const up = el && el.nodeType === 1 ? el.closest('.pos, .neg') : null; if (up) zeroMark(up); }      // the coloured amount this is (or is in)
function zeroTone(el) {
  if (!el || el.nodeType !== 1) return;
  if (el.matches('.pos, .neg')) zeroMark(el);
  zeroUp(el.parentElement);
  if (el.firstElementChild) el.querySelectorAll('.pos, .neg').forEach(zeroMark);
}
// 1.81.16 (整合規劃 ⚡): only what was added is looked through. Before, every change also searched the whole element it happened in (a redrawn page
// searched all of #view twice); now the element changed is only checked for being, or being inside, a coloured amount.
try {
  new MutationObserver((list) => {
    const done = new Set();
    for (const r of list) {
      if (r.type === 'characterData') { zeroUp(r.target.parentElement); continue; }
      zeroUp(r.target);
      r.addedNodes.forEach((n) => {
        if (n.nodeType === 1) { if (!done.has(n)) { done.add(n); zeroTone(n); } }
        else if (n.nodeType === 3) zeroUp(n.parentElement);
      });
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true });
} catch { /* an old browser: zeros keep their colour */ }

// 1.81.4 (asked: 操作說明一直顯示，用久了只是佔位子): a line that says how a part of a page is used shows the first few times the app is opened
// (HINT_TIMES), and never when 使用提示 is turned off in 設定 → 外觀. Counted once per opening of the app, per line, on this device.
const HINT_TIMES = 5, HINT_SEEN = 'pw_hint_seen';
const hintCounted = new Set();
function usageHint(key, text, cls = 'hint tile-hint') {
  if (typeof tipsOff === 'function' && tipsOff()) return null;
  let seen = {};
  try { seen = JSON.parse(lsGet(HINT_SEEN) || '{}') || {}; } catch { seen = {}; }
  const n = Number(seen[key]) || 0;
  if (n >= HINT_TIMES && !hintCounted.has(key)) return null;
  if (!hintCounted.has(key)) { hintCounted.add(key); seen[key] = n + 1; lsSet(HINT_SEEN, JSON.stringify(seen)); }
  return h('p', { class: cls, 'data-hint': key }, text);
}
// What a page asked to do once it is really on screen (the stage cannot take focus): e.g. open the record dialog after the 記一筆 shortcut.
function afterShown() {
  virtualRefresh();
  if (S.route !== S.tipRoute && typeof tipCheck === 'function') { S.tipRoute = S.route; tipCheck('page', { route: S.route }); }      // 1.74.0: a tip for this page, once
  lsWarmSoon();                                        // 1.72.8: once the person has stayed on a page for a moment, fetch the others ahead
  if (S.afterShow) { const f = S.afterShow; S.afterShow = null; setTimeout(f, 30); }
}
window.addEventListener('hashchange', () => { if (S.route === 'settings' && currentRoute() === 'settings' && settingsSub()) return; pfRoute(currentRoute()); renderRoute(); });     // (1.80.4: from one group of 設定 to another: only shown)     // moving to another page: its questions leave before the skeleton is even drawn
// Moving between pages does not pile up "previous pages": the overview stays as the one page Back returns to, and going from one page to
// another replaces the current history entry instead of adding one. (Ctrl/⌘-click, middle click and links that open elsewhere behave as usual.)
let homeBelow = false;                                   // the overview is the entry just below this one
function goRoute(hash) {
  const to = hash.replace('#/', ''), from = currentRoute();
  if (to === from && location.hash === hash) return;
  if (from === 'overview') { homeBelow = true; location.hash = hash; return; }
  if (to === 'overview' && homeBelow) {
    homeBelow = false; history.back();
    setTimeout(() => { if (currentRoute() !== 'overview') location.replace('#/overview'); }, 250);
    return;
  }
  location.replace(hash);
}
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest('a[href^="#/"]');
  if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
  const hash = a.getAttribute('href');
  if (!ROUTES[hash.slice(2).split('?')[0]]) return;      // not a page of ours: leave it alone
  e.preventDefault(); goRoute(hash);
});

// ----------------------------------------------------- transaction form pieces
// Shared by the quick-entry bar and the edit dialog.
function txFields(m, redraw, { editing = false } = {}) {
  const A = (id) => acct(id);
  const pick = activeAccounts().filter((a) => true);
  const keep = (id) => (id && A(id) && A(id).archived ? [A(id)] : []);
  const repay = editing && !!m.settle_of;                       // a friend's repayment: where it landed may be changed (same currency), nothing else about its kind
  const choices = (selectedId) => [...(repay ? pick.filter((a) => !A(selectedId) || a.currency === A(selectedId).currency) : pick), ...keep(selectedId)];
  const from = A(m.account_id), to = A(m.to_account_id);
  const isT = m.type === 'transfer';
  const cross = isT && from && to && from.currency !== to.currency;
  let hintEl = null, hintFn = null;
  const sel = (id, cur, onchange, label) => h('label', { class: 'field half f-acct' }, h('span', null, label),
    h('select', { onchange }, choices(cur).map((a) => h('option', { value: a.id, selected: a.id == cur }, `${a.name}（${a.currency}）`))));
  const out = [];
  if (repay) {
    out.push(h('p', { class: 'hint field grow', style: 'margin:0' }, `${m.counterparty ? m.counterparty + '　' : ''}${m.settle_from ? m.settle_from + ' → ' : ''}還到哪個帳戶：這筆收款跟著原來的代墊算（${m.no_stats ? '不算收入' : '算成收入'}）。要改入帳帳戶，從下面選。`));
  } else if (!editing || m.type !== 'adjust') {
    out.push(h('div', { class: 'seg type-seg', role: 'group', 'aria-label': '交易類型' },
      ['expense', 'income', 'transfer'].map((t) => h('button', {
        type: 'button', 'aria-pressed': String(m.type === t),
        onclick: () => { m.type = t; if (t === 'transfer' && (!m.to_account_id || m.to_account_id == m.account_id)) { const o = activeAccounts().find((a) => a.id != m.account_id); m.to_account_id = o ? o.id : null; } redraw(); },
      }, TYPE_LABEL[t]))));
  }
  out.push(h('label', { class: 'field' }, h('span', null, m.type === 'adjust' ? '金額（正數為增加、負數為減少）' : '金額'),
    h('input', { class: 'amt', name: 'amount', inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: m.amount, 'aria-label': '金額', oninput: (e) => { m.amount = e.target.value; if (hintFn) hintFn(); } })));
  if (from) out.push(h('span', { class: 'ccy-tag' }, from.currency));
  if (!editing && m.type !== 'adjust') out.push(dayPick(m));
  out.push(sel(m.account_id, m.account_id, (e) => { m.account_id = +e.target.value; redraw(); }, repay ? '還到哪個帳戶' : isT ? '轉出帳戶' : '帳戶'));
  if (isT) {
    out.push(sel(m.to_account_id, m.to_account_id, (e) => { m.to_account_id = +e.target.value; redraw(); }, '轉入帳戶'));
    if (!editing && !cross && from && to && typeof withdrawField === 'function') out.push(withdrawField(m, redraw));          // 1.81.18 提領
    if (cross) {
      const rates = rateTable();
      const hintText = () => {
        if (!(rates[from.currency] && rates[to.currency])) return '尚未設定匯率，請直接輸入實際轉入金額';
        const amt = Number(String(m.amount).replace(/,/g, ''));
        if (amt > 0) return `依目前匯率約 ${num(amt * rates[from.currency] / rates[to.currency], to.currency)} ${to.currency}，可依實際成交修改`;
        return '留空會依匯率換算';
      };
      hintEl = h('span', { class: 'hint' }, hintText());
      hintFn = () => { hintEl.textContent = hintText(); };
      out.push(h('label', { class: 'field' }, h('span', null, `轉入金額（${to.currency}）`),
        h('input', { name: 'to_amount', inputmode: 'decimal', autocomplete: 'off', value: m.to_amount, 'aria-label': '轉入金額', oninput: (e) => { m.to_amount = e.target.value; } }),
        hintEl));
    }
  } else if (!repay) {
    out.push(catField(m));
  }
  out.push(h('label', { class: 'field grow f-note' }, h('span', null, '備註'),
    h('input', { name: 'note', autocomplete: 'off', value: m.note, maxlength: 500, placeholder: isPhone() ? '備註' : null, oninput: (e) => { m.note = e.target.value; } })));
  const adv = editing && m.settle_of ? null : advanceField(m, redraw);
  if (adv) out.push(adv);
  // Rarely changed fields (tags, receipt photos, time) sit under one fold so the form is short on a phone. It starts open when any of them
  // already holds something (an edit, a tag, a photo, a chosen date), and stays as the person left it while the form redraws.
  const more = [];
  if (m.type !== 'adjust') { more.push(tagField(m, editing ? null : redraw)); more.push(photoField(m)); }
  more.push(h('label', { class: 'field' }, h('span', null, '時間'),
    h('input', { type: 'datetime-local', name: 'time', step: editing ? '1' : '60', value: (m.time || nowLocal()).slice(0, editing ? 19 : 16), 'aria-label': '時間', oninput: (e) => { m.time = e.target.value; if (m.dayPaint) m.dayPaint(); } })));
  if (m.moreOpen == null) m.moreOpen = !!(editing || m.time || String(m.tags || '').trim() || (m.photos && m.photos.length) || (m.receipts && m.receipts.length));
  const fold = h('details', { class: 'more-fields', ontoggle: () => { m.moreOpen = fold.open; } },
    h('summary', null, m.type === 'adjust' ? '更多選項（時間）' : '更多選項（標籤、收據照片、時間）'), h('div', { class: 'more-body' }, more));
  fold.open = !!m.moreOpen;
  out.push(fold);
  return out;
}
// 1.81.4 (asked: 日期藏在「更多選項」裡，補記昨天要多點一層): 今天／昨天／選日期 right under the amount. The time of day stays what it is (now,
// or what the 時間 box says); the 時間 box in 更多選項 and these three always say the same day.
function dayPick(m) {
  const dayOf = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return ymd(d); };
  const cur = () => (m.time ? String(m.time).slice(0, 10) : dayOf(0));
  const setDay = (day) => {
    const hm = (m.time ? String(m.time) : nowLocal()).slice(11, 16) || nowLocal().slice(11, 16);
    m.time = day === dayOf(0) && !m.time ? '' : `${day}T${hm}`;
    const box = wrap.closest('.dlg-body, .entry, form') || document;
    const t = box.querySelector('input[name=time]'); if (t) t.value = (m.time || nowLocal()).slice(0, t.step === '1' ? 19 : 16);
    paint();
  };
  const picker = h('input', { type: 'date', class: 'day-date', name: 'day', tabindex: '-1', 'aria-label': '選日期', max: '2999-12-31', onchange: (e) => { if (e.target.value) setDay(e.target.value); } });
  const btn = (label, key, run) => h('button', { type: 'button', class: 'day-btn', 'data-day': key, 'aria-pressed': 'false', onclick: run }, label);
  const other = btn('選日期', 'pick', () => { picker.value = cur(); try { if (picker.showPicker) picker.showPicker(); else picker.focus(); } catch { picker.focus(); } });
  const wrap = h('div', { class: 'day-pick', role: 'group', 'aria-label': '哪一天' }, btn('今天', 'today', () => setDay(dayOf(0))), btn('昨天', 'yesterday', () => setDay(dayOf(1))), h('span', { class: 'day-other' }, other, picker));
  const paint = () => {
    const c = cur(), which = c === dayOf(0) ? 'today' : c === dayOf(1) ? 'yesterday' : 'pick';
    wrap.querySelectorAll('.day-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.day === which)));
    other.textContent = which === 'pick' ? `${+c.slice(5, 7)}/${+c.slice(8, 10)}${c.slice(0, 4) !== dayOf(0).slice(0, 4) ? `（${c.slice(0, 4)}）` : ''} ▾` : '選日期';
  };
  m.dayPaint = paint;
  paint();
  return wrap;
}
// Category field: type it with the keyboard, or open the A-Z list of every category used before (the ▾ button, or just start
// typing and the matching ones appear). A name that is not in the list simply becomes a new category.
const catCmp = (a, b) => { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0; };
function catOptions(current, type, all) {
  const info = S.st.cat_info;
  const kind = type === 'income' || type === 'expense';
  const src = !all && kind && info ? info[type] : (S.st.categories || []);
  const list = src.filter((c) => c && c !== '未分類');
  if (current && current !== '未分類' && !list.includes(current)) list.push(current);   // keep an old transaction's own category in the list
  return list.sort(catCmp);
}
function catField(m) {
  const initial = m.category;                                   // an old transaction's own category stays in the list
  let open = false, hi = -1, shown = [];
  const input = h('input', { name: 'category', role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', autocomplete: 'off', autocapitalize: 'off',
    enterkeyhint: 'done', maxlength: 60, value: m.category, placeholder: '未分類', 'aria-label': '類別' });
  const menu = h('ul', { class: 'cat-menu', role: 'listbox', hidden: true });
  const toggle = h('button', { class: 'cat-btn', type: 'button', tabindex: '-1', 'aria-label': '顯示所有類別', title: '顯示所有類別' }, '▾');
  const paint = (all) => {
    const q = input.value.trim().toLowerCase();
    shown = catOptions(initial, m.type, S.catAll).filter((c) => all || !q || c.toLowerCase().includes(q));
    const info = S.st.cat_info, kind = m.type === 'income' || m.type === 'expense';
    const more = kind && info && info[m.type].length < (S.st.categories || []).length;       // the kind's list is shorter than the unified one
    const foot = (more || S.catAll) && kind ? [h('li', { class: 'cat-more', role: 'button', 'data-more': '1' },
      S.catAll ? `只顯示${TYPE_LABEL[m.type]}類別` : `顯示全部類別（${(S.st.categories || []).length}）`)] : [];
    menu.replaceChildren(...shown.map((c, i) => h('li', { role: 'option', class: i === hi ? 'on' : '', 'aria-selected': String(i === hi), 'data-v': c }, catChip(c, 'sm'), h('span', null, c))), ...foot);
    open = shown.length > 0 || foot.length > 0;
    menu.hidden = !open; input.setAttribute('aria-expanded', String(open));
  };
  const close = () => { open = false; hi = -1; menu.hidden = true; input.setAttribute('aria-expanded', 'false'); };
  const pick = (v) => { input.value = v; m.category = v; close(); };
  input.addEventListener('input', () => { m.category = input.value; hi = -1; if (input.value.trim()) paint(false); else close(); });
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!open) paint(true);
      if (shown.length) { hi = (hi + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length; paint(menu.dataset.all === '1'); }
    } else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Enter' && open && hi >= 0) { e.preventDefault(); pick(shown[hi]); }
  });
  // mousedown is stopped so the field keeps its focus (and the phone keeps its keyboard) while a choice is made
  const keep = (e) => e.preventDefault();
  menu.addEventListener('mousedown', keep); toggle.addEventListener('mousedown', keep);
  menu.addEventListener('click', (e) => {
    const li = e.target.closest('li'); if (!li) return;
    if (li.dataset.more) { S.catAll = !S.catAll; paint(menu.dataset.all === '1'); return; }       // unified list <-> this kind's list
    pick(li.dataset.v);
  });
  toggle.addEventListener('click', () => { if (open) close(); else { hi = -1; menu.dataset.all = '1'; paint(true); } });
  input.addEventListener('input', () => { menu.dataset.all = ''; });
  return h('label', { class: 'field grow half cat-field' }, h('span', null, '類別'), h('div', { class: 'cat-row' }, input, toggle, menu));
}
function rateTable() {
  const r = { [S.st.base]: 1 };
  S.st.rates.rates.forEach((x) => { if (x.rate) r[x.currency] = x.rate; });
  return r;
}
function payload(m) {
  return { type: m.type, time: m.time || undefined, account_id: m.account_id, to_account_id: m.type === 'transfer' ? m.to_account_id : undefined,
    amount: m.amount, to_amount: m.type === 'transfer' ? m.to_amount : undefined, category: m.type === 'transfer' ? '' : m.category, note: m.note,
    tags: m.type === 'adjust' ? undefined : (m.tags || ''),
    advance: m.type === 'expense' ? (m.advance || '') : '', counterparty: m.type === 'expense' && m.advance ? (m.counterparty || '') : '', due: m.type === 'expense' && m.advance ? (m.due || '') : '',
    no_budget: m.type === 'expense' ? !!m.no_budget : false, no_stats: m.type === 'expense' ? !!m.no_stats : false,
    auto_settle: m.type === 'expense' && m.advance && m.due && m.auto_settle ? m.auto_settle : (m.type === 'expense' && m.advance ? '' : undefined) };
}

function entryBar() {
  const wrap = h('form', { class: 'entry', 'aria-label': '記一筆' });
  const m = S.entry;
  const redraw = () => { const n = entryBar(); wrap.replaceWith(n); const a = $('input[name=amount]', n); if (a && m.amount === '' && !onTouch()) a.focus(); };
  const pin = pinBar();
  if (pin) wrap.appendChild(pin);
  wrap.appendChild(templateBar(m, redraw));
  txFields(m, redraw).forEach((f) => wrap.appendChild(f));
  wrap.appendChild(h('button', { class: 'btn primary', type: 'submit' }, '記下'));
  wrap.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const made = await recordEntry(m, { bg: true });
      if (made.pending) { redraw(); return; }                // 1.79.3: on its way in the background; the form is ready for the next one
      await refresh();
      const f = $('input[name=amount]'); if (f && !onTouch()) f.focus();
    } catch (err) { fail(err); }
  });
  return wrap;
}
// Save the entry in `m` as a new transaction (shared by the quick-entry bar and the "add" dialogs), then clear what should not carry over.
// 1.79.3 記帳不用等: a plain entry (no photos, no template, no repeat) does not keep the form open while a slow or absent connection answers.
// After 1.2 s, or at once when the computer cannot be reached, the form closes with "同步中": the entry is written down on the phone and sent
// in the background (again by itself until it arrives: when the connection comes back, when the app is back in front, every 20 s); the
// entry carries its client_id, so one that did arrive is never recorded twice. A refusal (rare: the form checks first) is said in a message.
async function recordEntry(m, { bg = false } = {}) {
  const a = acct(m.account_id);
  if (m.type === 'transfer' && m.withdraw && typeof recordWithdrawal === 'function') return recordWithdrawal(m);             // 1.81.18 提領: the transfer and its fee
  const plain = bg && !(m.photos && m.photos.length) && !m.save_tpl && !m.repeat && typeof OUTBOX_BG !== 'undefined' && !(typeof offlineOn === 'function' && offlineOn());
  if (plain) {
    const body = { ...payload(m), client_id: newClientId() }, what = `${TYPE_LABEL[m.type]}　${num(Number(String(m.amount).replace(/,/g, '')), a ? a.currency : 'TWD')} ${a ? a.currency : ''}`;
    OUTBOX_BG.add(body.client_id);
    const sent = api('POST', '/api/transactions', body);
    const quick = await Promise.race([sent.then((r) => ({ r }), (err) => ({ err })), new Promise((ok) => setTimeout(() => ok(null), 1200))]);
    if (quick && quick.r) { OUTBOX_BG.delete(body.client_id); return recordDone(m, a, quick.r); }
    if (quick && quick.err && !quick.err.network) { OUTBOX_BG.delete(body.client_id); throw quick.err; }
    // slow, or the computer cannot be reached: closed now, sent in the background
    outboxPaint();
    toast(`已記下${what}：同步中，送到電腦後會更新畫面${quick ? '（現在連不上電腦，連上後自動送出）' : ''}`);
    Object.assign(m, { amount: '', to_amount: '', note: '', category: '', tags: pinnedTags(), time: '', advance: '', counterparty: '', due: '', auto_settle: '', no_budget: false, no_stats: false, save_tpl: false, tpl_ask: false, repeat: false });
    if (m.dayPaint) m.dayPaint();
    if (!quick) sent.then((r) => { OUTBOX_BG.delete(body.client_id); outboxPaint(); if (!r || !r.queued) toast(`已送到電腦：${what}`); refresh().catch(() => {}); },
      (err) => { if (!err || !err.network) { OUTBOX_BG.delete(body.client_id); outboxPaint(); toast(`這筆沒有記成（${what}）：${(err && err.message) || err}`, true); } else outboxPaint(); });
    return { pending: true };
  }
  const made = await api('POST', '/api/transactions', payload(m));
  return recordDone(m, a, made);
}
async function recordDone(m, a, made) {
  let lost = 0;
  if (made.queued) { toast('電腦連不上：這筆已先存在手機，電腦回來後自動補送'); if (m.photos && m.photos.length) toast('照片離線時存不了；補送後到編輯再加', true); }
  else if (m.photos && m.photos.length) lost = await uploadPhotos(made.id, m);
  let tplMsg = '';
  if (m.save_tpl) { try { tplMsg = `，已${await saveEntryAsTemplate(m)}範本`; } catch (e) { toast(`交易已記下，但範本沒存成功：${e.message || e}`, true); } }
  let repMsg = '';
  if (m.repeat && !made.queued) { try { repMsg = `，之後每月 ${Number(((m.time ? String(m.time) : nowLocal()).slice(8, 10)))} 日自動記（下一次 ${await createRepeatRule(m)}）`; } catch (e) { toast(`交易已記下，但定期交易沒建成功：${e.message || e}`, true); } }
  else if (m.repeat) toast('離線時沒辦法設定定期交易；電腦連上後再到「設定 → 帳務 → 定期交易」新增', true);
  // 1.81.4 (asked: 刪除有「復原」，記下一筆的提示沒有): the message that says it was recorded takes it back in one tap (for about ten seconds)
  const undo = made.id == null ? null : { label: '復原', run: async () => { await api('DELETE', `/api/transactions/${made.id}`); await afterChange('已收回剛剛記的那一筆'); } };
  if (!made.queued) toast(`已記下${m.advance ? ADV_LABEL[m.advance] + '的' : ''}${TYPE_LABEL[m.type]}　${num(Number(String(m.amount).replace(/,/g, '')), a ? a.currency : 'TWD')} ${a ? a.currency : ''}　${a ? a.name : ''}${tplMsg}${repMsg}`, false, undo);
  if (lost) toast(`有 ${lost} 張照片沒存成功，交易本身已記下；可以到編輯再加一次`, true);
  if (!made.queued && typeof tipCheck === 'function') tipCheck('saved', { type: m.type, category: m.category, note: m.note, amount: m.amount, save_tpl: !!m.save_tpl, repeat: !!m.repeat, advance: m.advance, account_id: m.account_id, to_account_id: m.to_account_id });
  Object.assign(m, { amount: '', to_amount: '', note: '', category: '', tags: pinnedTags(), time: '', advance: '', counterparty: '', due: '', auto_settle: '', no_budget: false, no_stats: false, save_tpl: false, tpl_ask: false, repeat: false });
  if (m.dayPaint) m.dayPaint();
  watchSync();
  return made;                                             // 1.77.0: the event card links the new entry to the event
  return made;
}

function openTxDialog(tx) {
  const m = { type: tx.type, account_id: tx.account_id, to_account_id: tx.to_account_id, amount: String(tx.amount), to_amount: tx.to_amount == null ? '' : String(tx.to_amount), category: tx.category, note: tx.note, tags: (tx.tags || []).join(' '), advance: tx.advance || '', counterparty: tx.counterparty || '', due: tx.due || '', auto_settle: tx.auto_account_id || '', no_budget: !!tx.no_budget, no_stats: !!tx.no_stats, settle_of: tx.settle_of || null, settle_from: tx.settle_from || '', receipts: [...(tx.receipts || [])], photos: [], dropped: [], time: tx.time };
  const holder = h('div', { class: 'rows', style: 'padding:0;max-width:none' });
  const draw = () => {
    const form = h('div', { class: 'grid2 tx-form' }, txFields(m, draw, { editing: true }).map((f) => (f.classList && f.classList.contains('ccy-tag')) ? null : f));
    if (typeof txFormPairs === 'function') txFormPairs(form);
    holder.replaceChildren(form);
    if (typeof amountPad === 'function') amountPad(holder, m, { open: !!m.padOpen });      // 1.81.4: the number pad comes when the amount is tapped
  };
  draw();
  const editDlg = openDialog({
    title: '編輯交易', body: holder,
    extraFoot: h('span', { class: 'row-inline', style: 'margin-right:auto;gap:8px' },
      (tx.type === 'expense' || tx.type === 'income') && !tx.advance && !tx.settle_of && !tx.bill_id
        ? h('button', { class: 'btn', type: 'button', onclick: () => openSplitDialog(tx) }, '拆成多個類別') : null,
      h('button', { class: 'btn danger', type: 'button', onclick: async (e) => {
      const ok = await confirmBox({ title: '刪除這筆交易？', message: h('p', null, `${shortTime(tx.time)}　${TYPE_LABEL[tx.type]}　${num(tx.amount, tx.currency)} ${tx.currency}　${tx.account}。帳戶餘額會立刻重新計算。`), confirmLabel: '刪除', danger: true });
      if (!ok) return;
      try { const r = await api('DELETE', `/api/transactions/${tx.id}`); e.target.closest('dialog').close(); await afterChange('已刪除', undoAction(r.undo)); } catch (err) { fail(err); }
    } }, '刪除')),
    primary: { label: '儲存修改', run: async () => {
      const saved = await api('PUT', `/api/transactions/${tx.id}`, payload(m));
      await dropReceipts(m);
      const lost = await uploadPhotos(tx.id, m);
      await afterChange(lost ? `已儲存，但有 ${lost} 張照片沒存成功` : '已儲存修改', undoAction(saved && saved.undo));        // 1.81.5: 「復原」 puts the entry back as it was
    } },
  });
  editDlg.addEventListener('close', () => forgetPhotos(m));
}

// ------------------------------------------------------------------ overview
// One setting for the monthly totals on the overview and for the reports: do transfers count as income / expense?
function transfersSwitch(note) {
  return h('div', { class: 'tr-switch' },
    h('label', { class: 'tally-toggle' }, h('input', { type: 'checkbox', checked: !!S.st.prefs.count_transfers, onchange: async (e) => {
      try { await api('PUT', '/api/settings', { count_transfers: e.target.checked }); await afterChange(); } catch (err) { e.target.checked = !e.target.checked; fail(err); }
    } }), h('span', null, '轉帳也算收支')),
    note ? h('span', { class: 'hint' }, note) : null);
}
// Monthly budgets: one bar per category with a limit, most-used first. Green until 80 %, amber up to the limit, red beyond it.
function budDays() { const n = new Date(), mo = (S.st.summary && S.st.summary.month) || {}; if (mo.key && mo.key !== `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`) return 0; return new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate() - n.getDate() + 1; }
function budgetCard() {
  const list = S.st.summary.budgets || [], base = S.st.base;
  if (!list.length) return null;
  const tone = (r) => (r > 1 ? 'over' : r >= 0.8 ? 'warn' : 'ok');
  const row = (b) => h('div', { class: `bud-row ${tone(b.ratio)}` },
    h('div', { class: 'bud-top' }, catChip(b.category, 'sm'), h('b', null, b.category),
      h('span', { class: 'bud-nums' }, `${num(b.spent, base)} / ${num(b.limit, base)}`)),
    h('div', { class: 'bud-bar', role: 'progressbar', 'aria-label': `${b.category} 預算`, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(b.ratio * 100)) },
      h('i', { style: `width:${Math.min(100, b.ratio * 100).toFixed(1)}%` })),
    h('div', { class: 'bud-note' }, b.ratio > 1 ? `超出 ${num(b.spent - b.limit, base)}（${Math.round(b.ratio * 100)}%）` : `還可以花 ${num(b.limit - b.spent, base)}（已用 ${Math.round(b.ratio * 100)}%）${budDays() ? `，每天約 ${num(Math.floor((b.limit - b.spent) / budDays()), base)}` : ''}`));
  const shown = S.budAll ? list : list.slice(0, 5);
  // 1.80.7 每天還能花: what is left of this month's budgets, spread over the days still to come (today included)
  const now = new Date(), mo = S.st.summary.month || {};
  const thisMonth = !mo.key || mo.key === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  const limit = list.reduce((a, b) => a + b.limit, 0), spent = list.reduce((a, b) => a + b.spent, 0), left = limit - spent;
  const perDay = thisMonth && daysLeft > 0 ? left / daysLeft : null;
  const daily = perDay == null ? null : h('div', { class: 'bud-daily ' + (left < 0 ? 'over' : perDay < limit / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() * 0.6 ? 'warn' : 'ok') },
    left < 0 ? h('span', null, `這個月的預算已經超過 `, h('b', { class: 'num' }, num(-left, base)), `，還有 ${daysLeft} 天`)
      : h('span', null, `還有 ${daysLeft} 天，每天還能花 `, h('b', { class: 'num' }, num(Math.floor(perDay), base)), h('small', { class: 'muted' }, `（有預算的 ${list.length} 類合計，剩 ${num(left, base)}）`)));
  return h('section', { class: 'section bud-card' },
    h('div', { class: 'section-head' }, h('h2', null, `${S.st.summary.month.label} 預算`), h('a', { class: 'btn sm ghost', href: '#/categories' }, '調整預算')),
    daily,
    h('div', { class: 'rows' }, shown.map(row),
      list.length > 5 ? h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { S.budAll = !S.budAll; renderRoute(); } }, S.budAll ? '只顯示最接近上限的 5 個' : `顯示全部 ${list.length} 個`) : null));
}
// The top of the overview: total assets, this month's balance and how it compares with last month's first days.
// How the total is made up. 資產 = the stock accounts (valued at what was paid for them); 現金流 = cash, bank and post-office accounts;
// 總資產 = both together; 總負債 = every account that is below zero; 淨資產 = 總資產 − 總負債 (this is what the book's "total" has always been).
function wealthParts() {
  let stocks = 0, cash = 0, debts = 0;
  for (const a of S.st.accounts) {
    if (a.archived && !a.balance) continue;
    const v = a.base_value; if (v == null) continue;
    if (v < 0) debts += -v; else if (a.stock) stocks += v; else cash += v;
  }
  const gross = stocks + cash;
  return { stocks, cash, debts, gross, net: gross - debts };
}
function wealthRow(w, base, cls) {
  const cell = (label, val, tone, tip) => h('div', { class: 'wp-cell', title: tip || null }, h('span', { class: 'label muted' }, label), h('b', { class: 'num ' + (tone || '') }, num(val, base)));
  return h('div', { class: 'wealth-parts ' + (cls || ''), role: 'group', 'aria-label': '總資產的組成' },
    cell('資產（股票）', w.stocks, '', '所有股票帳戶，依付出成本計算'),
    cell('現金與銀行', w.cash, '', '現金、銀行、郵局等非股票帳戶的餘額'),
    cell('總負債', -w.debts, w.debts ? 'neg' : '', '餘額低於 0 的帳戶（例如信用卡）'),
    cell('淨資產', w.net, w.net < 0 ? 'neg' : 'pos', '淨資產 ＝ 總資產 － 總負債'));
}
function overviewTop(s, base) {
  const net = s.month.income - s.month.expense, p = s.prev_month;
  const hasPrev = p && (p.income_so_far || p.expense_so_far || p.income || p.expense);
  let delta = null;
  if (hasPrev) {
    const d = Math.round((net - (p.income_so_far - p.expense_so_far)) * 100) / 100;
    delta = d === 0 ? h('span', { class: 'w-delta' }, '和上月同期一樣')
      : h('span', { class: 'w-delta ' + (d > 0 ? 'pos' : 'neg'), title: `上月 1–${p.day} 日的結餘和這個月到今天相比` }, `比上月同期${d > 0 ? '多' : '少'} `, h('b', { class: 'num' }, num(Math.abs(d), base)));
  }
  const parts = wealthRow(wealthParts(), base);
  // 1.78.6: on a phone the four parts are always a 2 × 2 grid (the old sideways-sliding line cut 淨資產 off and few people found the tap to open it)
  // 1.78.6: 結餘 / 收入 / 支出 switch between 本月 and 今年 with one tap (remembered on this device) instead of taking another row
  const spanBits = (yr) => {
    const m = yr ? s.year : s.month, n = m.income - m.expense;
    const flip = () => {
      const to = !yr, had = wm.contains(document.activeElement); lsSet('pw_ov_span', to ? 'year' : 'month');
      const [a, b] = spanBits(to); wm.replaceWith(a); mo.replaceWith(b); wm = a; mo = b;
      if (had) a.focus({ preventScroll: true });
    };
    const key = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
    const tip = yr ? '點一下看本月' : '點一下看今年';
    return [h('div', { class: 'w-month w-span', role: 'button', tabindex: '0', title: tip, 'aria-label': `${yr ? `${m.label} 年` : `${Number(m.label.slice(5))} 月`}結餘 ${num(n, base, true)}，${tip}`, onclick: flip, onkeydown: key },
        h('span', { class: 'label muted' }, yr ? `${m.label} 年結餘` : `${Number(m.label.slice(5))} 月結餘`, h('span', { class: 'w-swap', 'aria-hidden': 'true' }, yr ? '今年' : '本月', ' ⇄')),
        h('b', { class: 'w-net ' + (n >= 0 ? 'pos' : 'neg') }, num(n, base, true)), yr ? null : delta),
      h('div', { class: 'month w-span', title: tip, onclick: flip },
        h('div', null, h('span', { class: 'label muted' }, yr ? '今年收入' : '收入'), h('b', { class: 'pos' }, num(m.income, base))),
        h('div', null, h('span', { class: 'label muted' }, yr ? '今年支出' : '支出'), h('b', { class: 'neg' }, num(m.expense, base))))];
  };
  let [wm, mo] = spanBits(lsGet('pw_ov_span') === 'year' && !!s.year);
  return h('div', { class: 'worth top' },
    h('div', { class: 'w-total' },
      h('div', { class: 'label' }, `總資產（${base}）`), h('div', { class: 'big' }, num(wealthParts().gross, base), h('small', null, base))),
    parts,
    wm, mo,
    (s.month.excluded || []).length ? h('div', { class: 'w-excl hint', title: '在「報表」上方可以改' }, `不算：${s.month.excluded.join('、')}`) : null);
}
// The overview is put together from blocks (see app-home.js): the person chooses which ones show and in what order ("自訂首頁").
// Blocks that are hidden are not even asked for their data. Warnings about the numbers themselves stay on top whatever the layout is.
async function viewOverview(view) {
  const s = S.st.summary, base = S.st.base;
  const lay = homeLayout(), shown = lay.order.filter((id) => !lay.hidden.has(id));
  const ov = S.ov || (S.ov = { y: new Date().getFullYear(), m: new Date().getMonth() + 1, edit: false, shut: {} });
  view.append(h('div', { class: 'page-head' }, h('h1', null, '總覽', eyeButton('overview')),
    h('div', { class: 'head-btns' }, h('button', { class: 'btn sm ghost home-edit-btn', type: 'button', title: '選擇總覽要顯示哪些區塊、先後順序', onclick: () => openHomeLayoutDialog() }, '自訂首頁'))));
  if (S.st.notice) view.append(h('div', { class: 'banner' }, h('span', null, S.st.notice)));
  if (s.missing_rates.length) {
    view.append(h('div', { class: 'banner' }, h('span', null, `缺少 ${s.missing_rates.join('、')} 的匯率，這些帳戶還沒有算進總資產與報表。`),
      h('a', { class: 'btn sm', href: '#/settings/money' }, '去填匯率')));
  }
  const make = {
    summary: async () => [overviewTop(s, base), await monthEndCard(base)],              // (1.81.0: 月底預估 under the numbers)
    review: () => (typeof reviewBlock === 'function' ? reviewBlock() : null),
    goals: () => (typeof goalsBlock === 'function' ? goalsBlock() : null),
    networth: () => (typeof netWorthTrend === 'function' ? netWorthTrend({ compact: true }) : null),
    reminders: async () => todoBox([['定期交易', recurringBanner()], ['代墊', owedBanner()], ['待確認', inboxBanner()], ['信用卡', await cardsBanner()], ['到價', fxAlertBanner()], ['固定扣款', recurSuggestBanner()], ['定期交易金額', recurAlertBanner()], ['備份', typeof phoneBackupBanner === 'function' ? phoneBackupBanner() : null], ['儲存空間', typeof phoneStorageBanner === 'function' ? await phoneStorageBanner() : null]]),      // (1.80.8: a card's payment due soon; 1.81.0: two or more fold into 待處理 N 件)
    events: () => (typeof eventsBlock === 'function' ? eventsBlock() : null),
    tiles: () => overviewTiles(),
    budget: () => budgetCard(),
    accounts: () => homeAccounts(ov, base),
    recent: () => homeRecent(),
  };
  const weekP = weekCardWanted() ? weekCard(base) : null;                     // 1.81.0 每週摘要 (asked side by side with the blocks)
  const built = await Promise.all(shown.map((id) => make[id]()));              // the blocks that need data ask for it side by side
  { const wk = weekP && await weekP; if (wk) view.append(wk); }
  const switchAfter = shown.includes('tiles') ? 'tiles' : shown.includes('summary') ? 'summary' : null;     // the 轉帳也算收支 switch sits under the numbers it changes
  // 1.78.6: on a wide computer screen the overview is two columns — the numbers, tiles, accounts and recent entries on the left, the
  // smaller cards (行程, 提醒, 預算, 目標, 走勢) on the right. Narrower, the columns dissolve (display: contents) and every block keeps
  // the order chosen in 自訂首頁 (the `order` below), so nothing moves on a phone.
  const left = h('div', { class: 'ov-col ov-left' }), right = h('div', { class: 'ov-col ov-right' }), side = typeof homeSide === 'function' ? homeSide() : HOME_SIDE_BLOCKS;
  shown.forEach((id, i) => {
    const nodes = [].concat(built[i]).filter((n) => n instanceof Node);        // a block gives one element, a few of them, or nothing
    if (id === switchAfter) nodes.push(transfersSwitch(s.month.with_transfers ? `本月含 ${s.month.transfers} 筆轉帳：轉出算支出、轉入算收入（換匯與買賣股票也是轉帳）` : ''));
    nodes.forEach((n, k) => { if (n.style) n.style.order = String(i * 10 + k); });
    (side.has(id) ? right : left).append(...nodes);
  });
  if (shown.length) view.append(h('div', { class: 'ov-cols' }, left, right));
  if (!shown.length) view.append(h('div', { class: 'empty' }, h('b', null, '首頁的區塊都隱藏了'), '按右上角的「自訂首頁」，選擇要顯示哪些區塊。'));
}
// 1.81.1 到價提醒 that came true (the last two days, not put away yet)
function fxAlertBanner() {
  const hits = S.st.fx_alert_hits || [];
  if (!hits.length) return null;
  const t = hits.slice(0, 3).map((x) => `${x.ccy} ${x.bank} 牌告${x.dir === 'below' ? '賣出' : '買入'} ${x.got}，${x.dir === 'below' ? '低於' : '高於'}你設的 ${x.rate}`).join('；');
  return h('div', { class: 'banner fx-hit' }, h('span', null, h('b', null, '到價了：'), t),
    h('a', { class: 'btn sm', href: '#/exchange', onclick: () => { if (S.ex) S.ex.ccy = hits[0].ccy; } }, '去換匯'),
    h('button', { class: 'btn sm ghost', type: 'button', onclick: async (e) => { try { await api('POST', '/api/fx/alert-hits/seen'); S.st.fx_alert_hits = []; e.target.closest('.banner').remove(); } catch (err) { fail(err); } } }, '知道了'));
}
// 1.81.0: two or more reminders become one line 「待處理 N 件」 that opens to show them (one stays as it is). A late one marks the line.
function todoBox(pairs) {
  const got = pairs.filter(([, b]) => b instanceof Node);
  if (got.length < 2) return got.map(([, b]) => b);
  const late = got.some(([, b]) => b.classList.contains('late'));
  const d = h('details', { class: 'todo-box' + (late ? ' late' : '') },
    h('summary', null, h('b', null, `待處理 ${got.length} 件`), h('span', { class: 'todo-kinds' }, got.map(([k]) => k).join('・')), h('span', { class: 'set-chev', 'aria-hidden': 'true' }, '›')),
    h('div', { class: 'todo-list' }, got.map(([, b]) => b)));
  return d;
}
// 1.81.0 每週摘要: from Monday, a card at the top of the overview about last week — what was spent against the usual week (the four before it)
// and where it went up. 「知道了」 puts it away until next Monday (this device). Nothing spent last week, or nothing known before it: no card.
const WEEK_SEEN = 'pw_week_seen';
function weekKey(d = new Date()) { const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)); return ymd(m); }
const weekCardWanted = () => lsGet(WEEK_SEEN) !== weekKey() && (lsGet('pw_week_off') !== '1');
async function weekCard(base) {
  let w; try { w = await api('GET', '/api/reports/week'); } catch { return null; }
  if (!w || !(w.total > 0)) return null;
  const md = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
  const pct = w.pct == null || !w.weeks_known ? null : Math.round(w.pct * 100);
  const close = (off) => { lsSet(WEEK_SEEN, weekKey()); if (off) lsSet('pw_week_off', '1'); card.remove(); if (off) toast('不再顯示每週摘要（設定 → 外觀 可以再打開）'); };
  const card = h('section', { class: 'section week-card', role: 'status' },
    h('div', { class: 'section-head' }, h('h2', null, `上週摘要（${md(w.start)}–${md(w.end)}）`),
      h('button', { class: 'btn sm ghost', type: 'button', onclick: () => close(false) }, '知道了')),
    h('p', { class: 'week-line' }, '上週花了 ', h('b', { class: 'num' }, `${num(w.total, base)} ${base}`),
      pct == null ? '' : pct === 0 ? '，和平常差不多' : [`，比平常一週（${num(Math.round(w.usual), base)}）`, h('b', { class: pct > 0 ? 'neg' : 'pos' }, `${pct > 0 ? '多' : '少'} ${Math.abs(pct)}%`)],
      `；${w.spend_days} 天有花錢、記了 ${w.count} 筆。`),
    w.more.length ? h('p', { class: 'week-more' }, '多在：', w.more.map((m, i) => [i ? '、' : '', h('b', null, m.category), m.new ? `（平常沒有，這週 ${num(m.total, base)}）` : `（多 ${num(m.more, base)}）`])) : null,
    !w.more.length && w.top.length ? h('p', { class: 'week-more muted' }, '花最多：', w.top.map((t) => `${t.category} ${num(t.total, base)}`).join('、')) : null,
    h('div', { class: 'week-acts' },
      h('a', { class: 'btn sm', href: '#/reports', onclick: () => { Object.assign(S.rp, { kind: 'pie', group: 'category', span: 'custom', from: w.start, to: w.end }); } }, '看上週的圓餅圖'),
      h('button', { class: 'btn sm ghost', type: 'button', onclick: () => close(true) }, '不要再顯示')));
  return card;
}
// 1.81.0 月底預估: the cash and bank accounts now, less what the recurring entries and the card payments still take this month (plus what
// comes in). Recurring spending paid by card is left out: it leaves the bank with the card's statement. Nothing coming: no card.
async function monthEndCard(base) {
  let f; try { f = await api('GET', '/api/forecast/month-end'); } catch { return null; }
  if (!f || !f.items || !f.items.length) return null;
  const cash = wealthParts().cash, left = cash - f.out + f.in, md = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
  const shown = f.items.slice(0, 4);
  return h('section', { class: 'section me-card' },
    h('div', { class: 'section-head' }, h('h2', null, '月底預估')),
    h('p', { class: 'me-line' }, '現金與銀行現在 ', h('b', { class: 'num' }, num(cash, base)), `，到 ${md(f.until)} 還要扣 `, h('b', { class: 'num neg' }, num(f.out, base)),
      f.in ? [`、會進帳 `, h('b', { class: 'num pos' }, num(f.in, base))] : null, '，大約剩 ', h('b', { class: 'num me-left ' + (left < 0 ? 'neg' : '') }, `${num(left, base)} ${base}`)),
    h('ul', { class: 'me-items' }, shown.map((u) => h('li', null, h('span', { class: 'muted' }, md(u.date)), h('span', { class: 'me-name' }, u.kind === 'card' ? `${u.name}（繳卡費）` : u.name),
      h('b', { class: 'num ' + (u.type === 'income' ? 'pos' : 'neg') }, `${u.type === 'income' ? '+' : '−'}${num(u.base_amount, base)}`))),
      f.items.length > shown.length ? h('li', { class: 'muted' }, `還有 ${f.items.length - shown.length} 筆`) : null),
    h('p', { class: 'hint' }, '依定期交易和信用卡繳款日估計；刷卡付的定期支出，要等繳卡費時才從銀行扣。', f.missing_rates.length ? `缺 ${f.missing_rates.join('、')} 匯率的沒有算進去。` : ''));
}
function homeAccounts(ov, base) {
  const rows = S.st.accounts.filter((a) => !a.archived || a.balance !== 0);
  return h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', null, '帳戶'), h('span', { class: 'head-btns' },
      h('button', { class: 'btn sm' + (ov.editAcc ? ' primary' : ' ghost'), type: 'button', 'aria-pressed': String(!!ov.editAcc), onclick: () => { ov.editAcc = !ov.editAcc; renderRoute(); } }, ov.editAcc ? '完成' : '編輯帳戶'),
      h('button', { class: 'btn sm ghost', onclick: () => openCalibrateDialog(null) }, '校正餘額'), h('a', { class: 'btn sm ghost', href: '#/accounts' }, '管理帳戶'))),
    ov.editAcc ? h('p', { class: 'hint tile-hint' }, '點一個帳戶來換圖示、改名、校正餘額；也可以直接拖曳磚塊換位置。') : usageHint('acc-tiles', '點一下看這個帳戶的交易；連點兩下編輯帳戶與圖示；拖曳磚塊換位置（手機先按住一下再拖）。'),
    accountTiles(rows, base));
}
async function homeRecent() {
  const recent = await api('GET', '/api/transactions?limit=8');
  return h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', null, '最近的紀錄'), h('a', { class: 'btn sm ghost', href: '#/transactions' }, '全部交易')),
    recent.items.length ? recentList(recent.items) : txTable(recent.items, false));
}
// 1.81.5 (asked: 最近的紀錄 還是完整日期時間＋類型欄＋勾選框，像交易頁一樣精簡): the date without its year, no 類型 column (the sign and colour of the amount say it),
// no tick boxes and no 編輯 button — a tap anywhere on the line opens it. (Many at once is done on the 交易 page.)
function recentList(items) {
  const t = txTable(items, false);
  t.classList.add('recent-tx');
  return t;
}

// -------------------------------------------------------------- transactions
// `viewer` = the account the list is filtered to. A transfer is then shown from that account's side:
// money going out is a negative amount (like spending), money coming in is positive (like income).
function amountCell(t, viewer) {
  if (t.type === 'transfer' && viewer && S.txf.transfers) {
    if (t.account_id == viewer) return money(-t.amount, t.currency, { sign: true, tone: true });
    if (t.to_account_id == viewer) return money(t.to_amount, t.to_currency, { sign: true, tone: true });
  }
  if (t.type === 'transfer') {
    const cross = t.currency !== t.to_currency;
    return h('span', { class: 'num' }, `${num(t.amount, t.currency)} ${t.currency}`, cross ? h('span', { class: 'muted' }, ` → ${num(t.to_amount, t.to_currency)} ${t.to_currency}`) : null);
  }
  if (t.settle_of && t.no_stats) return h('span', { class: 'num', title: '報帳入帳：不算收入' }, `${num(t.amount, t.currency)} ${t.currency}`);
  const signed = t.type === 'expense' ? -t.amount : t.amount;
  return money(signed, t.currency, { sign: true, tone: true });
}
// Balance after the transaction. For a transfer seen from the receiving account, show that account's balance.
function balanceCell(t, viewer) {
  if (t.type === 'transfer' && viewer && S.txf.transfers && t.to_account_id == viewer)
    return h('td', { class: 'r muted c-bal', title: `${t.account} 轉出後：${num(t.new_balance, t.currency)} ${t.currency}` }, num(t.to_new_balance, t.to_currency));
  return h('td', { class: 'r muted c-bal', title: t.type === 'transfer' ? `${t.to_account} 轉入後：${num(t.to_new_balance, t.to_currency)} ${t.to_currency}` : '' }, num(t.new_balance, t.currency));
}
// A tap or click anywhere on a transaction row opens its editor. Things inside the row that do their own job (tick box, category icon,
// tags, receipt marks, the 編輯 button) keep doing it, and so does selecting text with the mouse.
const ROW_OWN = 'button, a, input, select, textarea, label, summary, [role=button], .chip-btn, .tag-chip, .receipt-mark, .inv-pricebox';
function rowOpen(t) { return rowTap(() => openTxDialog(t)); }
// 1.81.4 (asked: 手機每筆都有勾選框，太佔位子；改成長按才出現): on a phone the tick boxes stay away until a line is pressed and held. While lines
// are being chosen a tap ticks or unticks (it does not open the entry); the bar above the list (已勾選 N 筆 … 取消勾選) ends it.
const holdSelect = () => isPhone() && onTouch();
function selModePaint() { document.querySelectorAll('table.ledger.tx.hold-sel').forEach((tb) => tb.classList.toggle('selecting', S.sel.size > 0)); }
function rowHold(t, sel) {
  let timer = 0, held = false, at = null;
  const pick = (tr) => {
    const on = !S.sel.has(t.id);
    if (on) S.sel.add(t.id); else S.sel.delete(t.id);
    tr.classList.toggle('picked', on);
    const cb = tr.querySelector('.c-sel input'); if (cb) cb.checked = on;
    selModePaint();
    if (sel.changed) sel.changed();
  };
  return {
    onpointerdown: (e) => {
      held = false; at = [e.clientX, e.clientY]; clearTimeout(timer);
      if (e.target.closest(ROW_OWN) || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const tr = e.currentTarget;
      timer = setTimeout(() => { if (tr.classList.contains('swiping')) return; held = true; pick(tr); if (navigator.vibrate) try { navigator.vibrate(15); } catch { /* not allowed */ } }, 500);
    },
    onpointermove: (e) => { if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 10) clearTimeout(timer); },
    onpointerup: () => clearTimeout(timer),
    onpointercancel: () => clearTimeout(timer),
    onpointerleave: () => clearTimeout(timer),
    oncontextmenu: (e) => { if (held || S.sel.size) e.preventDefault(); },
    onclick: (e) => {
      clearTimeout(timer);
      if (held) { held = false; return; }                                   // the press that started choosing is not also a tap
      if (e.target.closest(ROW_OWN)) return;
      if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 6) return;
      if (S.sel.size) pick(e.currentTarget); else openTxDialog(t);
    },
    onkeydown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); openTxDialog(t); } },
  };
}
function rowTap(open) {
  let down = null;
  return {
    onpointerdown: (e) => { down = [e.clientX, e.clientY]; },
    onclick: (e) => {
      if (e.target.closest(ROW_OWN)) return;
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;       // a drag is not a tap
      const sel = window.getSelection && window.getSelection();
      if (sel && String(sel).length && e.pointerType !== 'touch') return;
      open();
    },
    onkeydown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); open(); } },
  };
}
// One tap and two quick taps on the same row do different things (the single tap waits a moment to see whether a second one follows).
function rowTapDouble(single, dbl) {
  let timer = 0;
  return rowTap(() => { if (timer) { clearTimeout(timer); timer = 0; dbl(); } else timer = setTimeout(() => { timer = 0; single(); }, 280); });
}
const isPhone = () => window.matchMedia(PHONE_Q).matches;
const VIRTUAL_MIN = 30;                  // a day-grouped list with this many lines is drawn a window at a time (virtualBody in app-list.js)

// Record a past transaction again: the quick-add dialog opens with its fields filled in (time = now, no photos, no receipts).
function entryFromTx(tx) {
  return { type: tx.type, account_id: tx.account_id, to_account_id: tx.to_account_id, amount: String(tx.amount), to_amount: tx.to_amount == null ? '' : String(tx.to_amount),
    category: tx.category, note: tx.note, tags: (tx.tags || []).join(' '), advance: tx.advance || '', counterparty: tx.counterparty || '', due: tx.due || '',
    auto_settle: tx.auto_account_id || '', no_budget: !!tx.no_budget, no_stats: !!tx.no_stats };
}
async function swipeDelete(t) {
  S.sel.delete(t.id);
  try { const r = await api('DELETE', `/api/transactions/${t.id}`); await afterChange('已刪除（可以按「復原」）', undoAction(r.undo)); } catch (e) { fail(e); }
}
// One transaction line. On a phone it also slides sideways: left deletes (with 復原), right records the same thing again.
// 1.77.1: an entry recorded from an event (「記這次花費」, a split bill) says which one
function eventMark(t) {
  if (!t.events || !t.events.length) return null;
  const e = t.events[0];
  return h('span', { class: 'ev-mark', style: `--ev:${e.color || '#7d8590'}`, title: `從行程記的：${e.title}（${e.occ}）` }, '📅 ', e.title, t.events.length > 1 ? ` 等 ${t.events.length} 個` : '');
}
function txRowEl(t, withBalance, viewer, sel, days) {
  const tr = h('tr', { class: (sel && S.sel.has(t.id) ? 'picked ' : '') + 'tx-row', tabindex: '0', title: '點一下編輯這筆', ...(sel && holdSelect() ? rowHold(t, sel) : rowOpen(t)),
    ...(days ? { 'data-of': t.time.slice(0, 10), hidden: days.folded.has(t.time.slice(0, 10)) } : {}) },
    // (1.81.4: the tick box sits in a label that fills its cell — the whole cell takes the tap, not a 22 px square)
    sel ? h('td', { class: 'c-sel' }, h('label', { class: 'sel-hit' }, h('input', { type: 'checkbox', checked: S.sel.has(t.id), 'aria-label': `選取 ${shortTime(t.time)} ${t.note || t.category || ''}`, onchange: (e) => { if (e.target.checked) S.sel.add(t.id); else S.sel.delete(t.id); e.target.closest('tr').classList.toggle('picked', e.target.checked); selModePaint(); sel.changed(); } }))) : null,
    // (1.81.4: year / month-day / time apart — under a day's heading only the time shows; see table.by-day in style.css)
    h('td', { class: 'when', title: shortTime(t.time) }, h('span', { class: 'yr' }, t.time.slice(0, 5)), h('span', { class: 'md' }, shortTime(t.time).slice(5, 11)), h('span', { class: 'hm' }, shortTime(t.time).slice(11))),
    h('td', { class: 'c-kind' }, t.settle_of && t.no_stats ? h('span', { class: 'kind transfer', title: '公司還你的報帳款：視為轉帳，不是收入，也不算進收支統計' }, '轉帳') : h('span', { class: `kind ${t.type}`, title: t.settle_of ? '朋友還你的錢：算成收入' : '' }, TYPE_LABEL[t.type])),
    h('td', { class: 'c-cat' }, t.type === 'transfer' || t.type === 'adjust' || (t.settle_of && t.no_stats) ? typeChip(t.settle_of ? 'transfer' : t.type)
      : h('button', { class: 'chip-btn', type: 'button', title: `更換「${t.category || '未分類'}」的圖示`, 'aria-label': `更換「${t.category || '未分類'}」的圖示`, onclick: () => editCategoryIcon(t.category || '未分類') }, catChip(t.category || '未分類')),
      h('span', { class: 'cat-name' }, t.category || '')),
    h('td', { class: 'note', title: t.note }, t.note, advBadge(t), receiptMark(t), tagChips(t), eventMark(t)),
    (() => { const acct = t.type === 'transfer' ? `${t.account} → ${t.to_account}` : t.settle_of && t.settle_from ? `${t.settle_from} → ${t.account}` : t.account; return h('td', { class: 'c-acct', title: acct }, acct); })(),      // (1.80.8: one line; the whole name on hover)
    h('td', { class: 'r c-amt' }, amountCell(t, viewer)),
    withBalance ? balanceCell(t, viewer) : null,
    h('td', { class: 'act' }, h('button', { class: 'btn sm ghost', onclick: () => openTxDialog(t) }, '編輯')));
  tr._tx = t;                                                                      // the keyboard on the list (app-listkeys.js) needs the entry behind a line
  if (isPhone() && onTouch() && typeof enableSwipe === 'function') enableSwipe(tr, { onLeft: () => swipeDelete(t), onRight: t.settle_of ? null : () => openQuickAdd({ seed: entryFromTx(t), title: '再記一筆' }) });
  return tr;
}
// 1.80.7→1.80.8 精簡列表 (phone): one line an entry — category, note, amount — so a screen shows three times as many (kept on this device)
// 1.80.8: a line of small facts (time・category・note・account) that breaks between the facts, never in the middle of one
function metaLine(parts) {
  return h('div', { class: 'hint meta-line' }, parts.filter(Boolean).map((p) => h('span', { class: 'meta-part' + (String(p).length > 14 ? ' long' : '') }, p)));
}
const txCompactCls = () => (isPhone() && lsGet('pw_tx_compact') === '1' ? ' compact' : '');
function txTable(items, withBalance = true, viewer = null, sel = null, days = null) {
  if (!items.length) return h('div', { class: 'empty' }, h('b', null, '還沒有符合的交易'), '用上方的「記一筆」開始記帳。');
  const cols = (sel ? 1 : 0) + 7 + (withBalance ? 1 : 0);
  const head = h('thead', null, h('tr', null, sel ? h('th', { class: 'c-sel' }, '') : null, h('th', null, '時間'), h('th', null, '類型'), h('th', null, '類別'), h('th', null, '備註'), h('th', null, '帳戶'), h('th', { class: 'r' }, '金額'), withBalance ? h('th', { class: 'r c-bal' }, '餘額') : null, h('th', { class: 'c-act' }, '')));
  const dayOf = (t) => t.time.slice(0, 10);
  const swipeCls = isPhone() && onTouch() ? ' swipe' : '';
  const holdCls = sel && holdSelect() ? ' hold-sel' + (S.sel.size ? ' selecting' : '') : '';        // (1.81.4: tick boxes after a long press)
  if (days && typeof virtualBody === 'function' && items.length >= VIRTUAL_MIN) {         // thousands of lines: only the ones near the screen exist
    const entries = () => { const out = []; let last = ''; for (const t of items) { const d = dayOf(t); if (d !== last) { out.push({ key: 'd' + d, kind: 'day', day: d, folded: days.folded.has(d) }); last = d; } if (!days.folded.has(d)) out.push({ key: 't' + t.id, kind: 'tx', t }); } return out; };
    const tbody = h('tbody'); let v;
    const flip = (key) => { if (days.folded.has(key)) days.folded.delete(key); else days.folded.add(key); v.setEntries(entries()); const b = tbody.querySelector(`tr[data-day="${key}"] .day-toggle`); if (b) b.focus({ preventScroll: true }); };
    const table = h('table', { class: 'ledger tx virt by-day' + swipeCls + txCompactCls() + holdCls }, head, tbody);
    v = virtualBody(tbody, entries(), (e) => e.kind === 'day' ? dayHeadRow(days.map[e.day], e.day, days.base, cols, days.folded.has(e.day), flip) : txRowEl(e.t, withBalance, viewer, sel, null),
      { cols, estimate: isPhone() ? { day: 46, tx: txCompactCls() ? 50 : 70 } : { day: 40, tx: 44 } });
    table._virt = v;
    table._update = (nextItems, nextDays) => { items = nextItems; days = nextDays; v.setEntries(entries()); };      // more lines arrived or days were folded: the lines already drawn stay
    return table;
  }
  return h('table', { class: 'ledger tx' + (days ? ' by-day' : '') + swipeCls + txCompactCls() + holdCls }, head,
    h('tbody', null, items.flatMap((t, i) => [days && (i === 0 || dayOf(items[i - 1]) !== dayOf(t))
      ? dayHeadRow(days.map[dayOf(t)], dayOf(t), days.base, cols, days.folded.has(dayOf(t)),
        (key, row) => { const now = !days.folded.has(key); if (now) days.folded.add(key); else days.folded.delete(key); toggleDay(row.closest('table'), row, key, now); }) : null,
    txRowEl(t, withBalance, viewer, sel, days)].filter(Boolean))));
}

// The row under the search bar: income / expense over EVERY transaction that matches (not just the rows loaded below).
function tallyBar(r, filtered, onToggle) {
  const t = r.totals, base = t.base, c = t.count;
  const cell = (label, value, cls) => h('div', { class: 'tally-cell' }, h('span', { class: 'tally-label' }, label), h('b', { class: `tally-val ${cls}` }, value, h('span', { class: 'ccy' }, base)));
  const side = [];
  if (c.transfer) {
    if (t.transfers_counted) side.push(`含 ${c.transfer} 筆轉帳：轉出的帳戶算支出，轉入的帳戶算收入${t.both_sides ? '（沒有指定帳戶，所以兩邊都算，淨額不變）' : ''}`);
    else side.push(`另有 ${c.transfer} 筆轉帳沒有算進去`);
  }
  if (c.adjust) side.push(`${c.adjust} 筆歸零調整不算收入或支出`);
  const foreign = t.by_currency.filter((x) => x.currency !== base);
  if (foreign.length) side.push(`含 ${foreign.map((x) => x.currency).join('、')}，已依目前匯率換算成 ${base}`);
  if (t.missing_rates.length) side.push(`缺少 ${t.missing_rates.join('、')} 的匯率，這些金額沒有算進去`);
  return h('div', { class: 'tally', role: 'status', 'aria-label': '符合條件的統計' },
    h('div', { class: 'tally-cell' }, h('span', { class: 'tally-label' }, filtered ? '符合條件' : '全部交易'), h('b', { class: 'tally-val' }, `${r.total} 筆`)),
    cell('總收入', num(t.income, base), 'pos'),
    cell('總支出', num(t.expense, base), 'neg'),
    (() => { const c2 = cell(isPhone() ? '淨額（收入 − 支出）' : '淨額', num(t.net, base, true), t.net >= 0 ? 'pos' : 'neg'); c2.title = '淨額 = 收入 − 支出'; return c2; })(),
    ...(() => {
      const toggle = h('label', { class: 'tally-toggle' }, h('input', { type: 'checkbox', checked: S.txf.transfers, onchange: (e) => onToggle(e.target.checked) }), h('span', null, '顯示轉帳'), h('small', { class: 'muted', title: '只影響這一頁的清單與合計，不會改動總覽、月曆、報表的「轉帳也算收支」設定' }, '（只影響這頁）'));
      const note = side.length ? h('div', { class: 'tally-note hint' }, side.join('；')) : null;
      if (isPhone()) return [h('details', { class: 'tally-more' }, h('summary', null, '轉帳與換算說明'), toggle, note)];     // a phone keeps the list near the top: the small print folds away
      // 1.81.4 (asked: a 1366×768 laptop showed one entry and a half on the first screen): on a computer the totals are one line and the
      // small print is one click away, beside the 顯示轉帳 box
      return [toggle, note ? h('details', { class: 'tally-more tally-info' }, h('summary', { title: '轉帳與換算說明' }, 'ⓘ 說明'), note) : null];
    })());
}

const TX_TYPE_NAME = { income: '收入', expense: '支出', transfer: '轉帳', adjust: '調整' };
// The filters in force, as small tags (phone): tap one to take it off.
function filterChips(f) {
  const day = (v) => (v ? (v.slice(0, 4) === String(new Date().getFullYear()) ? v.slice(5).replace('-', '/') : v) : '…');
  const out = [], add = (label, clear) => out.push(h('button', { class: 'fchip', type: 'button', 'aria-label': `移除篩選：${label}`, onclick: () => { clear(); f.limit = TX_PAGE; f.back = null; renderRoute(); } }, h('span', null, label), h('b', { 'aria-hidden': 'true' }, '×')));
  if (f.q) add(`搜尋：${f.q}`, () => { f.q = ''; });
  if (f.type) add(TX_TYPE_NAME[f.type] || f.type, () => { f.type = ''; });
  if (f.account_id) add(acct(f.account_id) ? acct(f.account_id).name : '帳戶', () => { f.account_id = ''; });
  if (f.tag) add(`#${f.tag}`, () => { f.tag = ''; });
  if (f.category) add(`類別：${f.category}`, () => { f.category = ''; });
  if (f.from || f.to) add(`${day(f.from)} ~ ${day(f.to)}`, () => { f.from = ''; f.to = ''; });
  out.push(h('button', { class: 'fchip clear', type: 'button', onclick: () => { Object.assign(f, { q: '', type: '', account_id: '', from: '', to: '', tag: '', category: '', limit: TX_PAGE, back: null }); renderRoute(); } }, '全部清除'));
  return h('div', { class: 'fchips', role: 'group', 'aria-label': '目前的篩選' }, out);
}
// Phone: all the filters in one dialog.
function openTxFilterDialog(f) {
  const d = { q: f.q, type: f.type, account_id: f.account_id, tag: f.tag, from: f.from, to: f.to };
  const tags = [...new Set([...(S.st.tag_list || []).map((x) => x.tag), ...(f.tag ? [f.tag] : [])])];
  const body = h('div', { class: 'rows', style: 'padding:0;max-width:none' },
    h('label', { class: 'field' }, h('span', null, '搜尋'), h('input', { type: 'search', value: d.q, placeholder: TX_Q_PH, 'aria-description': TX_Q_HINT, autocomplete: 'off', oninput: (e) => { d.q = e.target.value; } }),
      h('small', { class: 'hint tx-q-hint' }, TX_Q_HINT)),
    h('label', { class: 'field' }, h('span', null, '類型'), h('select', { onchange: (e) => { d.type = e.target.value; } },
      [['', '全部'], ['income', '收入'], ['expense', '支出'], ['transfer', '轉帳'], ['adjust', '調整']].map(([v, l]) => h('option', { value: v, selected: d.type === v }, l)))),
    h('label', { class: 'field' }, h('span', null, '帳戶'), h('select', { onchange: (e) => { d.account_id = e.target.value; } },
      h('option', { value: '' }, '全部'), S.st.accounts.map((a) => h('option', { value: a.id, selected: String(a.id) === String(d.account_id) }, a.name)))),
    tags.length ? h('label', { class: 'field' }, h('span', null, '標籤'), h('select', { onchange: (e) => { d.tag = e.target.value; } },
      h('option', { value: '' }, '全部'), tags.map((t) => h('option', { value: t, selected: t === d.tag }, `#${t}`)))) : null,
    h('label', { class: 'field' }, h('span', null, '從'), h('input', { type: 'date', value: d.from, onchange: (e) => { d.from = e.target.value; } })),
    h('label', { class: 'field' }, h('span', null, '到'), h('input', { type: 'date', value: d.to, onchange: (e) => { d.to = e.target.value; } })));
  openDialog({
    title: '篩選交易', body,
    extraFoot: h('button', { class: 'btn', type: 'button', style: 'margin-right:auto', onclick: (e) => { Object.assign(f, { q: '', type: '', account_id: '', from: '', to: '', tag: '', category: '', limit: TX_PAGE, back: null }); e.target.closest('dialog').close(); renderRoute(); } }, '清除'),
    primary: { label: '套用', run: async () => { Object.assign(f, d, { limit: TX_PAGE, back: null }); renderRoute(); } },
  });
}
// 1.80.8 常用篩選: the filters in force saved under a name (kept with the book, so the phone and the computer share them; changeable offline)
const TXF_SAVE_KEYS = ['q', 'type', 'account_id', 'tag', 'category', 'from', 'to'];
function savedFilterBar(f, nFilters) {
  const list = (S.st.prefs && S.st.prefs.tx_filters) || [];
  if (!list.length && !nFilters) return h('div', { class: 'saved-filters', hidden: true });
  const save = async (next) => {
    S.st.prefs.tx_filters = next;
    try { await api('PUT', '/api/settings', { tx_filters: next }); } catch (e) { fail(e); }
    renderRoute();
  };
  const same = (x) => TXF_SAVE_KEYS.every((k) => String(x.f[k] || '') === String(f[k] || ''));
  const moveTo = (i, j) => { if (i === j || j < 0 || j >= list.length) return; const next = [...list]; const [x] = next.splice(i, 1); next.splice(j, 0, x); save(next); };
  const bar = h('div', { class: 'saved-filters no-page-swipe', role: 'group', 'aria-label': '常用篩選（左右拖曳可以換順序）' },
    h('span', { class: 'muted sf-label' }, '常用篩選'),
    ...list.map((x, i) => h('span', { class: 'sf-chip' + (same(x) ? ' on' : ''), 'data-i': String(i), onpointerdown: (e) => sfDrag(e, bar, list.length, moveTo) },
      h('button', { type: 'button', class: 'sf-go', title: '點一下套用；左右拖曳換順序（鍵盤：Alt＋左右鍵）',
        onkeydown: (e) => { if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); moveTo(i, i + (e.key === 'ArrowLeft' ? -1 : 1)); } },
        onclick: (e) => { if (bar._dragged) { e.preventDefault(); return; } Object.assign(f, TXF_DEFAULT, { group: f.group, transfers: f.transfers }, x.f, { limit: TX_PAGE, back: null }); renderRoute(); } }, x.name),
      h('button', { type: 'button', class: 'sf-x', 'aria-label': `刪除常用篩選「${x.name}」`, title: '刪除', onclick: async () => {
        if (await confirmBox({ title: `刪除常用篩選「${x.name}」？`, message: '只刪掉這個捷徑，交易不受影響。', confirmLabel: '刪除' })) save(list.filter((_, k) => k !== i));
      } }, '×'))),
    nFilters && !list.some(same) ? h('button', { type: 'button', class: 'btn sm', onclick: async () => {
      const name = await promptBox({ title: '存成常用篩選', label: '名稱', value: f.category || (f.tag ? '#' + f.tag : '') || f.q || '常用篩選', max: 20 });
      if (!name) return;
      const pick = {}; TXF_SAVE_KEYS.forEach((k) => { if (f[k]) pick[k] = String(f[k]); });
      save([...list, { name: name.trim().slice(0, 20), f: pick }].slice(-12));
    } }, '＋ 存成常用篩選') : null);
  return bar;
}
// 1.81.0 金額算式: an amount box takes a small sum — 120+35, 1500/3, (80+45)*2 — and shows the result as soon as the box is left (or Enter
// is pressed), before the page's own handlers read it; the computer works it out the same way if a sum reaches it anyway (money.eval_amount).
const AMT_TR = { '＋': '+', '－': '-', '−': '-', '＊': '*', '×': '*', 'x': '*', 'X': '*', '／': '/', '÷': '/', '（': '(', '）': ')', '．': '.', '，': ',' };
function amountExpr(text) {
  let s = String(text == null ? '' : text).replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[＋－−＊×xX／÷（）．，]/g, (c) => AMT_TR[c]).replace(/,/g, '').trim();
  if (!s || s.length > 120 || !/^[\d.+\-*/() ]+$/.test(s) || !/\d\s*[+\-*/]\s*[\d(.]|\)\s*[+\-*/]/.test(s)) return null;
  const toks = s.replace(/ /g, '').match(/\d+(?:\.\d*)?|\.\d+|[+\-*/()]/g) || [];
  if (toks.join('') !== s.replace(/ /g, '')) return null;
  let i = 0;
  const atom = () => { const t = toks[i]; if (t === '+' || t === '-') { i++; const v = atom(); return t === '-' ? -v : v; }
    if (t === '(') { i++; const v = sum(); if (toks[i++] !== ')') throw new Error('('); return v; }
    if (t == null || /[)*/]/.test(t)) throw new Error('x'); i++; return Number(t); };
  const term = () => { let v = atom(); while (toks[i] === '*' || toks[i] === '/') { const op = toks[i++], r = atom(); if (op === '/' && r === 0) throw new Error('0'); v = op === '*' ? v * r : v / r; } return v; };
  const sum = () => { let v = term(); while (toks[i] === '+' || toks[i] === '-') { const op = toks[i++], r = term(); v = op === '+' ? v + r : v - r; } return v; };
  try { const v = sum(); if (i !== toks.length || !Number.isFinite(v)) return null; return Math.round(v * 1e6) / 1e6; } catch { return null; }
}
const isAmountBox = (el) => el && el.tagName === 'INPUT' && !el.readOnly && (el.inputMode === 'decimal' || /(^|[-_])amount$|^amt/i.test(el.name || ''));
function amountExprApply(el) {
  if (!isAmountBox(el)) return;
  const v = amountExpr(el.value);
  if (v == null) return;
  const was = el.value.trim();
  el.value = String(v);
  el.title = `${was} = ${v}`;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  if (typeof toast === 'function') toast(`${was} = ${v.toLocaleString('zh-TW', { maximumFractionDigits: 6 })}`);
}
// a phone's number pad has no + − × ÷: while an amount box has the focus on a touch screen, a thin row of those keys sits above the keyboard
let calcBar = null;
function calcKeys(el) {
  if (!calcBar) {
    calcBar = h('div', { class: 'calc-keys', role: 'toolbar', 'aria-label': '算式按鍵', hidden: true }, [['+', '+'], ['−', '-'], ['×', '*'], ['÷', '/'], ['(', '('], [')', ')'], ['＝', '=']].map(([l, k]) =>
      h('button', { type: 'button', 'data-k': k, 'aria-label': k === '=' ? '算出結果' : `輸入 ${l}`, onpointerdown: (e) => { e.preventDefault(); const box = calcBar._for; if (!box) return;
        if (k === '=') { amountExprApply(box); return; }
        const a = box.selectionStart ?? box.value.length, b = box.selectionEnd ?? a;
        box.value = box.value.slice(0, a) + k + box.value.slice(b); try { box.setSelectionRange(a + 1, a + 1); } catch { /* some boxes cannot */ }
        box.dispatchEvent(new Event('input', { bubbles: true })); } }, l)));
    document.body.append(calcBar);
    // shown only while the on-screen keyboard is up (an amount box focused by itself, or a hardware keyboard, needs no extra keys)
    const place = () => { const vv = window.visualViewport; if (!vv || !calcBar) return;
      const kb = vv.height < window.innerHeight * 0.85;
      calcBar.hidden = !(kb && calcBar._for && document.activeElement === calcBar._for);
      if (calcBar.hidden) return;
      // inside a dialog the phone's sheet animation makes the dialog the box the row is placed in: measured from the dialog then
      const host = calcBar.parentNode, r = host && host !== document.body ? host.getBoundingClientRect() : { top: 0, left: 0 };
      calcBar.style.width = `${window.innerWidth}px`; calcBar.style.left = `${-r.left}px`; calcBar.style.right = 'auto';
      calcBar.style.top = `${vv.offsetTop + vv.height - calcBar.offsetHeight - r.top}px`; };
    if (window.visualViewport) { visualViewport.addEventListener('resize', place); visualViewport.addEventListener('scroll', place); }
    calcBar._place = place;
  }
  const host = el.closest('dialog[open]') || document.body;          // a dialog sits above the page: the row goes inside it to be seen
  if (calcBar.parentNode !== host) host.append(calcBar);
  calcBar._for = el; calcBar._place(); setTimeout(() => calcBar && calcBar._place(), 350);       // (the keyboard slides up a moment later)
}
document.addEventListener('focusin', (e) => { if (isAmountBox(e.target) && onTouch()) calcKeys(e.target); });
document.addEventListener('focusout', (e) => { if (calcBar && calcBar._for === e.target) setTimeout(() => { if (calcBar && document.activeElement !== calcBar._for) { calcBar.hidden = true; calcBar._for = null; } }, 60); });
document.addEventListener('change', (e) => amountExprApply(e.target), true);       // capture: runs before the box's own change handlers
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) amountExprApply(e.target); }, true);
// 1.80.9: drag a saved filter sideways to change the order. A press that moves less than 8 px is a tap (the filter is used); a drag moves the
// chip among the others as it goes and saves the new order when let go. Up-and-down keeps scrolling the page (touch-action: pan-y).
function sfDrag(e, bar, n, moveTo) {
  if (n < 2 || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('.sf-x')) return;
  const chip = e.currentTarget, pid = e.pointerId, x0 = e.clientX, y0 = e.clientY, from = Number(chip.dataset.i);
  let on = false;
  bar._dragged = false;
  const chips = () => [...bar.querySelectorAll('.sf-chip')];
  const move = (ev) => {
    if (ev.pointerId !== pid) return;
    if (!on) { if (Math.abs(ev.clientX - x0) < 8 || Math.abs(ev.clientY - y0) > Math.abs(ev.clientX - x0)) return; on = true; bar._dragged = true; chip.classList.add('dragging'); }
    ev.preventDefault();
    for (const o of chips()) {
      if (o === chip) continue;
      const r = o.getBoundingClientRect();
      if (ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top - 6 && ev.clientY < r.bottom + 6) {
        const all = chips(); if (all.indexOf(chip) < all.indexOf(o)) o.after(chip); else o.before(chip);
        break;
      }
    }
  };
  const up = (ev) => {
    if (ev && ev.pointerId !== pid) return;
    document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
    if (!on) return;
    chip.classList.remove('dragging');
    setTimeout(() => { bar._dragged = false; }, 0);                    // (the click that follows the drop is not a tap)
    moveTo(from, chips().indexOf(chip));
  };
  document.addEventListener('pointermove', move, { passive: false }); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
}
// a small box asking for one line of text; resolves to the text, or '' when closed
function promptBox({ title, label, value = '', max = 40 }) {
  return new Promise((resolve) => {
    const inp = h('input', { value, maxlength: max, autocomplete: 'off' });
    let done = false;
    const dlg = openDialog({ title, body: h('label', { class: 'field' }, h('span', null, label), inp),
      primary: { label: '儲存', run: async () => { done = true; resolve(inp.value.trim()); } } });
    dlg.addEventListener('close', () => { if (!done) resolve(''); });
    setTimeout(() => { inp.focus(); inp.select(); }, 50);
  });
}
// 1.80.8 拆成多個類別: one entry (全聯: 菜 + 日用品) becomes several of the same day, account and note, one per category; the amounts must add up
function openSplitDialog(tx) {
  const ccy = tx.currency, rows = [{ category: tx.category || '', amount: String(tx.amount) }, { category: '', amount: '' }];
  const box = h('div', { class: 'split-rows' }), left = h('p', { class: 'hint split-left' });
  const opts = h('datalist', { id: 'split-cats' }, catOptions(tx.category, tx.type).map((c) => h('option', { value: c })));
  const total = Number(tx.amount);
  const sum = () => rows.reduce((a, r) => a + (parseNum(r.amount) || 0), 0);
  const paintLeft = () => { const d = Math.round((total - sum()) * 100) / 100; left.textContent = d === 0 ? `加起來剛好 ${num(total, ccy)} ${ccy}` : `還差 ${num(d, ccy, true)} ${ccy}（要加起來等於 ${num(total, ccy)}）`; left.classList.toggle('bad', d !== 0); };
  const paint = () => {
    box.replaceChildren(...rows.map((r, i) => h('div', { class: 'split-row' },
      h('input', { list: 'split-cats', value: r.category, placeholder: '類別', 'aria-label': `第 ${i + 1} 份的類別`, oninput: (e) => { r.category = e.target.value; } }),
      h('input', { inputmode: 'decimal', value: r.amount, placeholder: '金額', 'aria-label': `第 ${i + 1} 份的金額`, oninput: (e) => { r.amount = e.target.value; paintLeft(); } }),
      rows.length > 2 ? h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': `拿掉第 ${i + 1} 份`, onclick: () => { rows.splice(i, 1); paint(); } }, '×') : h('span'))),
      h('button', { type: 'button', class: 'btn sm', onclick: () => { rows.push({ category: '', amount: '' }); paint(); } }, '＋ 再一份'));
    paintLeft();
  };
  paint();
  openDialog({ title: '拆成多個類別', body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
    h('p', { class: 'hint', style: 'margin:0' }, `${shortTime(tx.time)}　${tx.note || ''}　${num(total, ccy)} ${ccy}：拆成幾筆同一天、同帳戶、同備註的交易，每筆一個類別。`), box, left, opts),
    primary: { label: '拆開', run: async () => {
      const parts = rows.filter((r) => parseNum(r.amount) > 0);
      if (parts.length < 2) throw new Error('至少要兩份才能拆');
      if (parts.some((r) => !r.category.trim())) throw new Error('每一份都要填類別');
      if (Math.round((total - parts.reduce((a, r) => a + parseNum(r.amount), 0)) * 100) !== 0) throw new Error('金額加起來要等於原本的金額');
      const base = { type: tx.type, time: tx.time, account_id: tx.account_id, note: tx.note, tags: (tx.tags || []).join(' ') };
      await api('PUT', `/api/transactions/${tx.id}`, { ...base, amount: parts[0].amount, category: parts[0].category.trim() });
      for (const r of parts.slice(1)) await api('POST', '/api/transactions', { ...base, amount: r.amount, category: r.category.trim(), client_id: newClientId() });
      document.querySelectorAll('dialog[open]').forEach((d) => d.close());
      await afterChange(`已拆成 ${parts.length} 筆`);
    } } });
}
async function viewTransactions(view) {
  if (!S.vsHere.tx) {                                    // 1.77.5: arriving: the filters the other device (or last time) left, unless something sent us here with its own
    S.vsHere.tx = true;
    if (JSON.stringify(txfPick()) === (S.txfLeft || JSON.stringify(TXF_DEFAULT))) { const v = vsGet('tx'); if (v) Object.assign(S.txf, TXF_DEFAULT, v, { limit: TX_PAGE, back: null }); }
  }
  const f = S.txf;
  const phone = isPhone();
  const nFilters = [f.q, f.type, f.account_id, f.tag, f.category, f.from || f.to].filter(Boolean).length;
  if (phone) {                                  // the list comes first: a filter button, the filters in force as small tags, and a + button for a new entry
    view.append(h('div', { class: 'page-head tx-head' }, h('h1', null, '交易', eyeButton('transactions')),
      h('span', { class: 'head-btns' },
        h('button', { class: 'btn' + (lsGet('pw_tx_compact') === '1' ? ' primary' : ''), type: 'button', 'aria-pressed': String(lsGet('pw_tx_compact') === '1'), title: '一筆一行，一個畫面看更多筆',
          onclick: () => { lsSet('pw_tx_compact', lsGet('pw_tx_compact') === '1' ? '0' : '1'); renderRoute(); } }, '精簡'),
        h('button', { class: 'btn' + (nFilters ? ' primary' : ''), type: 'button', 'aria-haspopup': 'dialog', onclick: () => openTxFilterDialog(f) }, nFilters ? `篩選（${nFilters}）` : '篩選'))));
    if (nFilters) view.append(filterChips(f));
  } else view.append(h('div', { class: 'page-head' }, h('h1', null, '交易', eyeButton('transactions'))), entryBar());
  view.append(savedFilterBar(f, nFilters));                                // 1.80.8 常用篩選
  const listBox = h('div');
  const tallyBox = h('div');
  let clearBtn = null;                                 // 清除篩選 on a computer (made with the filters further down)
  const selBox = h('div', { class: 'sel-slot' });          // (1.81.4: no box of its own, so the bar in it stays at the top of the screen while the list scrolls)
  let timer, shown = [];
  const paintBar = () => { selBox.replaceChildren(...(S.sel.size ? [selectionBar(shown, (full) => { if (full) paintList(); else paintBar(); })] : [])); };
  const paintList = (r, keep) => {                                     // keep: the same list got longer or days were folded, so the table already drawn is updated instead of made again
    if (r) listBox._r = r;
    r = listBox._r; if (!r) return;
    const base = r.totals.base;
    if (f.group === 'month' || f.group === 'year') {                     // one line per month / year; a click goes one level down
      shown = [];
      listBox.replaceChildren(periodTable(r.groups || [], f.group, base, (key) => {
        const [from, to] = periodRange(f.group, key);
        f.back = { group: f.group, from: f.from, to: f.to };
        Object.assign(f, { from, to, group: f.group === 'year' ? 'month' : 'day', limit: TX_PAGE });
        renderRoute();
      }), h('div', { class: 'hint', style: 'padding:10px' }, `共 ${r.total} 筆，${(r.groups || []).length} 個${f.group === 'year' ? '年' : '月'}　點一列看${f.group === 'year' ? '每月' : '每日'}明細`));
      paintBar();
      return;
    }
    shown = r.items;
    const live = new Set(shown.map((t) => t.id));
    S.sel.forEach((id) => { if (!live.has(id)) S.sel.delete(id); });       // a filter hid it: it is no longer selected
    const days = { base, folded: f.folded, map: Object.fromEntries((r.groups || []).map((g) => [g.key, g])) };
    const drawn = keep && listBox.children.length === 2 ? listBox.children[0] : null;
    if (drawn && drawn._update && r.items.length >= VIRTUAL_MIN) {
      drawn._update(r.items, days);
      listBox.children[1].replaceWith(moreBox(r));
      paintBar();
      return;
    }
    const table = txTable(r.items, true, f.account_id, { changed: paintBar }, days);
    listBox.replaceChildren(table, moreBox(r));
    if (table._virt) table._virt.refresh();
    paintBar();
  };
  // Under the list: how many are shown, and the rest arrives by itself as the end comes near (or press the button)
  let loadingMore = false;
  const more = async () => {
    const r0 = listBox._r;
    if (!r0 || loadingMore || r0.items.length >= r0.total) return;
    loadingMore = true;
    try {
      const qs = txQuery(); qs.set('limit', '300'); qs.set('offset', String(r0.items.length));
      const r = await api('GET', '/api/transactions?' + qs);
      if (listBox._r !== r0) return;                                    // the filters changed meanwhile
      const have = new Set(r0.items.map((x) => x.id)), keys = new Set((r0.groups || []).map((g) => g.key));
      const fresh = r.items.filter((x) => !have.has(x.id));
      if (!fresh.length) r0.exhausted = true;                           // nothing new came: stop asking by itself (the button still works)
      r0.items = r0.items.concat(fresh);
      r0.groups = (r0.groups || []).concat((r.groups || []).filter((g) => !keys.has(g.key)));
      paintList(r0, true);
    } catch (e) { fail(e); } finally { loadingMore = false; }
  };
  const moreBox = (r) => {
    if (r.total <= r.items.length) return h('div', { class: 'hint', style: 'padding:10px' }, `共 ${r.total} 筆`);
    const box = h('div', { class: 'more-box', style: 'padding:14px 0;text-align:center' }, h('span', { class: 'muted' }, `顯示 ${r.items.length} / ${r.total} 筆　`), h('button', { class: 'btn sm', type: 'button', onclick: more }, '載入更多'));
    if ('IntersectionObserver' in window && !r.exhausted) {
      const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); more(); } }, { rootMargin: '900px 0px' });
      setTimeout(() => io.observe(box), 0);
    }
    return box;
  };
  const txQuery = () => {
    const qs = new URLSearchParams({ limit: f.limit, group: f.group });
    if (f.tag) qs.set('tag', f.tag);
    if (!f.transfers) qs.set('transfers', '0');
    if (f.q) qs.set('q', f.q); if (f.type) qs.set('type', f.type); if (f.account_id) qs.set('account_id', f.account_id);
    if (f.from) qs.set('from', f.from); if (f.to) qs.set('to', f.to);
    if (f.category) qs.set('category', f.category);
    return qs;
  };
  const load = async () => {
    vsSave('tx', txfPick());
    try {
      const r = await api('GET', '/api/transactions?' + txQuery());
      tallyBox.replaceChildren(tallyBar(r, !!(f.q || f.type || f.account_id || f.from || f.to || f.tag || f.category), (on) => { f.transfers = on; f.limit = TX_PAGE; load(); }));
      if (clearBtn) clearBtn.hidden = !(f.q || f.type || f.account_id || f.from || f.to || f.tag || f.category);
      paintList(r);
    } catch (e) { tallyBox.replaceChildren(); selBox.replaceChildren(); listBox._r = null; listBox.replaceChildren(h('div', { class: 'empty' }, e.message)); }
  };
  view.append(h('div', { class: 'period-bar' },
    periodSwitch(f.group, (k) => { f.group = k; f.back = null; f.limit = TX_PAGE; renderRoute(); }),
    f.group === 'day' ? h('span', { class: 'fold-btns' },
      h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { const r = listBox._r; if (r) { (r.groups || []).forEach((g) => f.folded.add(g.key)); paintList(undefined, true); } } }, '全部收合'),
      h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { f.folded.clear(); paintList(undefined, true); } }, '全部展開')) : null,
    f.back ? h('button', { class: 'btn ghost', type: 'button', onclick: () => {
      const b = f.back; Object.assign(f, { group: b.group, from: b.from, to: b.to, back: null, limit: TX_PAGE }); renderRoute();
    } }, `‹ 返回按${f.back.group === 'year' ? '年' : '月'}`) : null));
  if (!phone) view.append(h('div', { class: 'filters' },
    h('label', { class: 'field tx-q-wrap' }, h('span', null, '搜尋', txQHelp()), h('input', { type: 'search', value: f.q, placeholder: TX_Q_PH, 'aria-description': TX_Q_HINT, oninput: (e) => { f.q = e.target.value; clearTimeout(timer); timer = setTimeout(() => { f.limit = 100; load(); }, 250); } })),
    h('label', { class: 'field' }, h('span', null, '類型'), h('select', { onchange: (e) => { f.type = e.target.value; load(); } },
      [['', '全部'], ['income', '收入'], ['expense', '支出'], ['transfer', '轉帳'], ['adjust', '調整']].map(([v, l]) => h('option', { value: v, selected: f.type === v }, l)))),
    h('label', { class: 'field' }, h('span', null, '帳戶'), h('select', { onchange: (e) => { f.account_id = e.target.value; load(); } },
      h('option', { value: '' }, '全部'), S.st.accounts.map((a) => h('option', { value: a.id, selected: String(a.id) === String(f.account_id) }, a.name)))),
    (S.st.tag_list && S.st.tag_list.length) || f.tag ? h('label', { class: 'field' }, h('span', null, '標籤'), h('select', { onchange: (e) => { f.tag = e.target.value; f.limit = 100; load(); } },
      h('option', { value: '' }, '全部'), ...[...new Set([...(S.st.tag_list || []).map((x) => x.tag), ...(f.tag ? [f.tag] : [])])].map((t) => h('option', { value: t, selected: t === f.tag }, `#${t}`)))) : null,
    h('label', { class: 'field' }, h('span', null, '從'), h('input', { type: 'date', value: f.from, onchange: (e) => { f.from = e.target.value; load(); } })),
    h('label', { class: 'field' }, h('span', null, '到'), h('input', { type: 'date', value: f.to, onchange: (e) => { f.to = e.target.value; load(); } })),
    f.category ? h('button', { class: 'fchip', type: 'button', 'aria-label': `移除篩選：類別 ${f.category}`, onclick: () => { f.category = ''; f.limit = TX_PAGE; renderRoute(); } }, h('span', null, `類別：${f.category}`), h('b', { 'aria-hidden': 'true' }, '×')) : null,
    // (1.81.4: shown only while a filter is on — it is there from the start and comes and goes as the filters change, which do not draw the page again)
    (clearBtn = h('button', { class: 'btn ghost tx-clear', hidden: !nFilters, onclick: () => { Object.assign(f, { q: '', type: '', account_id: '', from: '', to: '', tag: '', category: '', limit: TX_PAGE, back: null }); renderRoute(); } }, '清除篩選'))));
  if (phone && onTouch() && !hintDone('swipe', 'pw_swipe_hint')) view.append(h('div', { class: 'swipe-hint', role: 'note' }, h('span', null, '小提示：交易往左滑是刪除（可以復原），往右滑是「再記一筆」。'),
    h('button', { class: 'btn sm ghost', type: 'button', onclick: (e) => { markHintDone('swipe', 'pw_swipe_hint'); e.target.closest('.swipe-hint').remove(); } }, '知道了')));
  // (1.81.4: on a phone the tick boxes come with a long press — said here the first few times)
  view.append(tallyBox, holdSelect() ? usageHint('tx-hold', '長按一筆可以多選（改類別、加標籤、刪除）；往左滑刪除、往右滑再記一筆。', 'hint tx-hold-hint') : null, selBox, listBox);
  if (S.focusAdd) {
    S.focusAdd = false;
    S.afterShow = phone ? () => openQuickAdd({}) : () => { const a = $('input[name=amount]'); if (a) { a.scrollIntoView({ block: 'center' }); if (!onTouch()) a.focus(); } };
  }
  await load();
}

// ------------------------------------------------------------------ accounts
function currencyInput(value, disabled) {
  return h('label', { class: 'field' }, h('span', null, '幣別'),
    h('input', { name: 'currency', list: 'ccy-list', value, maxlength: 3, disabled, autocomplete: 'off', style: 'text-transform:uppercase' }),
    h('datalist', { id: 'ccy-list' }, S.st.currencies.map((c) => h('option', { value: c }))));
}
function openAccountDialog(a) {
  const isNew = !a;
  const name = h('input', { name: 'name', value: a ? a.name : '', maxlength: 40, autocomplete: 'off', placeholder: '例如 Wise USD、玉山銀行' });
  const cur = currencyInput(a ? a.currency : S.st.base, a && a.tx_count > 0);
  const opening = h('input', { name: 'opening', inputmode: 'decimal', value: a ? String(a.opening) : '0', autocomplete: 'off' });
  // icon: '' / '' = chosen automatically (bank, stock, cash...) until the user picks one
  const pick = { icon: a ? a.icon : '', color: a ? a.color : '' };
  const iconBtn = h('button', { class: 'btn ghost icon-pick', type: 'button' });
  const paintIcon = () => {
    const l = accLook({ name: name.value, stock: a && a.stock, icon: pick.icon, color: pick.color });
    iconBtn.replaceChildren(chipEl(l.icon, l.color), h('span', null, pick.icon || pick.color ? '更換圖示' : '圖示：自動（點一下更換）'));
  };
  iconBtn.addEventListener('click', () => {
    const l = accLook({ name: name.value, stock: a && a.stock, icon: pick.icon, color: pick.color });
    openIconPicker({ title: '帳戶圖示', sub: '這個帳戶會用這個圖示', name: name.value || '帳戶', icon: l.icon, color: l.color,
      onSave: async (icon, color) => { pick.icon = icon; pick.color = color; paintIcon(); },
      onReset: (pick.icon || pick.color) ? async () => { pick.icon = ''; pick.color = ''; paintIcon(); } : null });
  });
  name.addEventListener('input', paintIcon); paintIcon();
  const body = h('div', { class: 'rows', style: 'padding:0;max-width:none' },
    h('label', { class: 'field' }, h('span', null, '帳戶名稱'), name),
    h('div', { class: 'field' }, h('span', null, '圖示'), iconBtn),
    h('div', { class: 'grid2' }, cur,
      h('label', { class: 'field' }, h('span', null, '期初餘額'), opening, h('span', { class: 'hint' }, '開始記帳前，這個帳戶裡原本有的金額'))),
    a && a.tx_count > 0 ? h('p', { class: 'hint' }, '這個帳戶已有交易，幣別無法更改。') : null);
  const foot = a ? h('div', { style: 'margin-right:auto;display:flex;gap:8px' },
    h('button', { class: 'btn', type: 'button', onclick: async (e) => { try { await api('PUT', `/api/accounts/${a.id}`, { archived: !a.archived }); e.target.closest('dialog').close(); await afterChange(a.archived ? '已取消封存' : '已封存，帳戶清單不再顯示'); } catch (err) { fail(err); } } }, a.archived ? '取消封存' : '封存'),
    h('button', { class: 'btn danger', type: 'button', disabled: a.tx_count > 0, title: a.tx_count > 0 ? '有交易的帳戶不能刪除；請先「歸零」並選擇清除紀錄' : '', onclick: async (e) => {
      const dlg = e.target.closest('dialog');
      if (!(await confirmBox({ title: `刪除帳戶「${a.name}」？`, message: h('p', null, '這個帳戶沒有任何交易，刪除後無法復原。'), confirmLabel: '刪除', danger: true }))) return;
      try { await api('DELETE', `/api/accounts/${a.id}`); dlg.close(); await afterChange('已刪除帳戶'); } catch (err) { fail(err); }
    } }, '刪除帳戶')) : null;
  openDialog({
    title: isNew ? '新增帳戶' : `編輯帳戶：${a.name}`, body, extraFoot: foot,
    primary: {
      label: isNew ? '新增帳戶' : '儲存',
      run: async () => {
        const data = { name: name.value, opening: opening.value, icon: pick.icon, color: pick.color };
        const ccy = cur.querySelector('input').value.trim().toUpperCase();
        if (isNew || !cur.querySelector('input').disabled) data.currency = ccy;
        if (isNew) await api('POST', '/api/accounts', data); else await api('PUT', `/api/accounts/${a.id}`, data);
        const needRate = ccy && ccy !== S.st.base && !S.st.rates.rates.some((r) => r.currency === ccy && r.rate);
        await afterChange(isNew ? `已新增帳戶「${data.name}」` : '已儲存');
        if (needRate) toast(`${ccy} 還沒有匯率，填了才會算進總資產。`, false, { label: '去填匯率', run: () => settingsGo('money', '幣別與匯率') });
      },
    },
  });
}

// Balance calibration: pick an account, see what the book says, type what the bank really shows; the gap is
// recorded as an ordinary income/expense (category "difference", note "誤差").
function openCalibrateDialog(first) {
  const pool = S.st.accounts.filter((a) => !a.archived && !a.stock);
  if (!pool.length) return toast('沒有可以校正的帳戶');
  const byId = (id) => pool.find((a) => String(a.id) === String(id)) || pool[0];
  let acct = byId(first && first.id);
  const sel = h('select', { name: 'account', 'aria-label': '帳戶', onchange: (e) => { acct = byId(e.target.value); paint(); } },
    pool.map((a) => h('option', { value: a.id, selected: a.id === acct.id }, `${a.name}（${a.currency}）`)));
  const nowBox = h('div', { class: 'cal-now' });
  const actual = h('input', { name: 'actual', autocomplete: 'off', autocapitalize: 'off', placeholder: '帳戶實際顯示的餘額', 'aria-label': '實際餘額', oninput: () => paint() });
  const preview = h('div', { class: 'cal-preview', role: 'status' });
  const read = () => {
    const t = actual.value.replace(/[,\s]/g, '').replace('−', '-');
    if (t === '' || !/^-?\d*\.?\d+$/.test(t)) return null;
    return Number(t);
  };
  function paint() {
    nowBox.replaceChildren(h('span', { class: 'muted' }, '目前餘額（帳上）'), h('b', { class: 'num' + (acct.balance < 0 ? ' neg' : '') }, num(acct.balance, acct.currency, false, true), h('span', { class: 'ccy' }, acct.currency)));
    const v = read(), d = digits(acct.currency), k = 10 ** d;
    if (actual.value.trim() === '') { preview.className = 'cal-preview'; preview.textContent = '輸入實際餘額，這裡會顯示差額與會記下的內容。'; return; }
    if (v == null) { preview.className = 'cal-preview bad'; preview.textContent = '請輸入數字，例如 12345.6'; return; }
    const diff = Math.round(v * k - acct.balance * k) / k;
    if (diff === 0) { preview.className = 'cal-preview'; preview.textContent = '和帳上餘額一樣，不需要校正。'; return; }
    preview.className = 'cal-preview ' + (diff > 0 ? 'pos' : 'neg');
    preview.replaceChildren(
      h('div', null, `差額 `, h('b', { class: 'num' }, num(diff, acct.currency, true, true)), ` ${acct.currency}　→　記一筆`, h('b', null, diff > 0 ? '收入' : '支出'), `，`, h('b', { class: 'num' }, num(Math.abs(diff), acct.currency, false, true)), ` ${acct.currency}`),
      h('div', { class: 'muted' }, '類別 difference、備註「誤差」；校正後帳上餘額 = ', h('b', { class: 'num' }, num(v, acct.currency, false, true)), ` ${acct.currency}`));
  }
  const body = h('div', { class: 'rows', style: 'padding:0;max-width:none' },
    h('label', { class: 'field' }, h('span', null, '帳戶'), sel), nowBox,
    h('label', { class: 'field' }, h('span', null, '實際餘額'), actual), preview,
    h('p', { class: 'hint', style: 'margin:0' }, '漏記帳時用：差額會記成一筆收入（帳上比實際少）或支出（帳上比實際多），之後可以在「交易」頁看到或刪除。'));
  paint();
  openDialog({
    title: '校正帳戶餘額', body,
    primary: {
      label: '校正',
      run: async () => {
        if (read() == null) throw new Error('請輸入實際餘額（數字）');
        const r = await api('POST', `/api/accounts/${acct.id}/calibrate`, { actual: actual.value.replace(/[,\s]/g, '').replace('−', '-'), current: acct.balance });
        if (!r.changed) throw new Error('和帳上餘額一樣，不需要校正');
        await afterChange(`「${acct.name}」已校正：記了一筆${r.type === 'income' ? '收入' : '支出'} ${num(r.amount, r.currency, false, true)} ${r.currency}`);
      },
    },
  });
}

async function openResetDialog(a) {
  let prev;
  try { prev = await api('GET', `/api/accounts/${a.id}/wipe-preview`); } catch (e) { return fail(e); }
  let mode = 'adjust';
  const radios = [
    ['adjust', '保留紀錄，餘額調為 0', `新增一筆「歸零調整」交易（${num(-a.balance, a.currency, true)} ${a.currency}），之前的紀錄都留著，也不會算進收入或支出。`],
    ['wipe', '清除這個帳戶的所有紀錄，從零開始', `刪除 ${prev.count} 筆交易並把期初餘額設為 0。適合輸入錯誤太多、想重來的帳戶。執行前會自動備份。`],
  ];
  const warn = h('div', { class: 'banner', hidden: true });
  const typed = h('input', { type: 'text', autocomplete: 'off', 'aria-label': '輸入帳戶名稱確認' });
  const typedBox = h('label', { class: 'field', hidden: true }, h('span', null, `請輸入帳戶名稱「${a.name}」以確認`), typed);
  const sync = () => {
    warn.hidden = !(mode === 'wipe' && prev.transfers > 0);
    typedBox.hidden = mode !== 'wipe';
    const go = document.querySelector('dialog[open] button[type=submit]');
    if (go) { go.classList.toggle('danger', mode === 'wipe'); go.classList.toggle('solid', mode === 'wipe'); go.textContent = mode === 'wipe' ? '清除紀錄並歸零' : '歸零'; }
    if (!warn.hidden) warn.replaceChildren(`其中 ${prev.transfers} 筆是轉帳，刪除後「${prev.affected_accounts.join('、')}」的餘額也會跟著改變。`);
  };
  const body = h('div', { class: 'rows', style: 'padding:0;max-width:none' },
    h('p', { style: 'margin:0' }, `目前餘額：`, money(a.balance, a.currency, { tone: true })),
    radios.map(([v, t, d]) => h('label', { class: 'choice' }, h('input', { type: 'radio', name: 'mode', checked: v === 'adjust', onchange: () => { mode = v; sync(); } }), h('span', null, h('b', null, t), h('br'), h('span', { class: 'muted' }, d)))),
    warn, typedBox);
  openDialog({
    title: `歸零：${a.name}`, body,
    primary: {
      label: '歸零', danger: false,
      run: async () => {
        if (mode === 'wipe' && typed.value.trim() !== a.name) throw new Error('帳戶名稱不相符');
        const r = await api('POST', `/api/accounts/${a.id}/reset`, { mode });
        await afterChange(!r.changed ? '這個帳戶的餘額本來就是 0' : mode === 'adjust' ? `「${a.name}」已歸零` : `已清除 ${r.deleted} 筆交易，「${a.name}」已歸零（備份在 backups 資料夾）`);
      },
    },
  });
}

// Phone: one line per account (picture, name, balance); a tap opens the rest of it (opening balance, worth in the main currency, actions).
function accountList(rows, base) {
  return h('div', { class: 'acc-list' }, rows.map((a) => h('details', { class: 'acc-item' + (a.archived ? ' archived' : '') },
    h('summary', null, accChip(a, 'sm'), h('span', { class: 'acc-name' }, h('span', { class: 'acc-title' }, a.name), h('span', { class: 'badge' }, a.currency)),
      h('span', { class: 'acc-bal' }, money(a.balance, a.currency, { tone: true, tag: false })), h('span', { class: 'acc-chev', 'aria-hidden': 'true' }, '›')),
    h('div', { class: 'acc-more' },
      h('dl', null,
        h('div', null, h('dt', null, '期初餘額'), h('dd', null, num(a.opening, a.currency))),
        h('div', null, h('dt', null, `約合 ${base}`), h('dd', null, a.currency === base ? '—' : (a.base_value == null ? '需要匯率' : num(a.base_value, base)))),
        h('div', null, h('dt', null, '交易數'), h('dd', null, String(a.tx_count)))),
      h('div', { class: 'acc-acts' },
        h('button', { class: 'btn sm', type: 'button', onclick: () => openAccountDialog(a) }, '編輯'),
        a.archived || a.stock ? null : h('button', { class: 'btn sm', type: 'button', onclick: () => openCalibrateDialog(a) }, '校正'),
        h('button', { class: 'btn sm', type: 'button', onclick: () => openResetDialog(a) }, '歸零'),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { S.txf.account_id = String(a.id); S.txf.back = null; S.txf.limit = TX_PAGE; location.hash = '#/transactions'; } }, '看交易'))))));
}
// The net worth at the top: what you own, what you owe, and the total, in the main currency.
function netWorthCard(accounts, base) {
  const w = wealthParts(), missing = S.st.summary.missing_rates || [];
  return h('div', { class: 'net-card' },
    h('div', { class: 'net-main' }, h('span', { class: 'label muted' }, `總資產（${base}）`, rateMiss(missing)), h('b', { class: 'big num' }, num(w.gross, base), h('small', null, base))),
    wealthRow(w, base, 'in-card'));
}
// The accounts page in the same three parts as the total on the overview: stock accounts, cash / bank accounts and debts (below zero, or a credit card).
function accountGroups(rows) {
  const isCard = (a) => /信用卡|credit|visa|master|jcb/i.test(a.name || '');
  const kind = (a) => ((a.base_value != null && a.base_value < 0) || (isCard(a) && !a.stock && !(a.base_value > 0)) ? 'debt' : a.stock ? 'stock' : 'cash');
  const defs = [['stock', '資產（股票）'], ['cash', '現金與銀行'], ['debt', '負債']];
  return defs.map(([k, title]) => {
    const r = rows.filter((a) => kind(a) === k);
    const sum = r.reduce((t, a) => t + (a.base_value == null ? 0 : k === 'debt' ? Math.min(0, a.base_value) : a.base_value), 0);
    return { kind: k, title, rows: r, sum };
  }).filter((g) => g.rows.length);
}
// 1.80.8 信用卡結帳日／繳款日: for each card, this statement's amount, what was paid since, what is left and when it is due; three days before
// (and on the day) the overview says so. The days are kept with the book (changeable on the phone's own copy too).
const CARD_RE = /信用卡|credit|visa|master|jcb/i;
async function cardsBanner() {
  const cfg = (S.st.prefs && S.st.prefs.card_cycles) || {};
  if (!Object.keys(cfg).length) return null;
  let r; try { r = await api('GET', '/api/cards'); } catch { return null; }
  const soon = (r.items || []).filter((c) => c.left > 0 && c.days_left >= 0 && c.days_left <= 3);
  const full = (r.items || []).filter((c) => c.used_pct != null && c.used_pct >= 90);          // 1.81.1: 額度快用滿
  if (!soon.length && !full.length) return null;
  return h('div', { class: 'banner card-due' + (soon.some((c) => c.days_left <= 1) || full.some((c) => c.used_pct >= 100) ? ' late' : '') },
    h('span', null, [...soon.map((c) => `${c.name} 還要繳 ${num(c.left, c.currency)} ${c.currency}，${c.due_date.slice(5).replace('-', '/')} 到期（${c.days_left === 0 ? '今天' : c.days_left === 1 ? '明天' : `還有 ${c.days_left} 天`}）`),
      ...full.map((c) => `${c.name} 額度已用 ${c.used_pct}%${c.used_pct >= 100 ? '（滿了）' : '，快用滿了'}`)].join('；')),
    h('a', { class: 'btn sm', href: '#/accounts' }, '查看'));
}
function cardsSection(active) {
  const cfg = (S.st.prefs && S.st.prefs.card_cycles) || {};
  const cards = active.filter((a) => !a.stock && (cfg[String(a.id)] || CARD_RE.test(a.name || '')));
  if (!cards.length) return null;
  const box = h('div', { class: 'rows card-rows' }, h('p', { class: 'hint', style: 'margin:0' }, '讀取中…'));
  const sec = h('section', { class: 'section cards-sec' }, h('div', { class: 'section-head' }, h('h2', null, '信用卡繳款')), box);
  const edit = (a) => {
    const c = cfg[String(a.id)] || { close: 1, due: 15 };
    const close = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, min: '1', max: '31', value: c.close, 'aria-label': '每月幾號結帳' });
    const due = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, min: '1', max: '31', value: c.due, 'aria-label': '每月幾號繳款' });
    const lim = h('input', { name: 'card-limit', inputmode: 'decimal', autocomplete: 'off', value: c.limit ? String(c.limit) : '', placeholder: '例如 100000（可不填）', 'aria-label': '信用額度' });
    const save = async (next) => { S.st.prefs.card_cycles = next; await api('PUT', '/api/settings', { card_cycles: next }); renderRoute(); };
    openDialog({ title: `${a.name}：結帳日與繳款日`, body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
      h('div', { class: 'grid2' }, h('label', { class: 'field' }, h('span', null, '每月幾號結帳'), close), h('label', { class: 'field' }, h('span', null, '每月幾號繳款'), due)),
      h('label', { class: 'field' }, h('span', null, `信用額度（${a.currency || S.st.base}，可不填）`), lim),
      h('p', { class: 'hint', style: 'margin:0' }, '看信用卡帳單上的「結帳日」和「繳款截止日」。繳款日比結帳日小（例如 25 號結帳、隔月 10 號繳）也可以。')),
      extraFoot: cfg[String(a.id)] ? h('button', { class: 'btn', type: 'button', style: 'margin-right:auto', onclick: async (e) => { e.target.closest('dialog').close(); const n = { ...cfg }; delete n[String(a.id)]; await save(n); } }, '不追蹤這張卡') : null,
      primary: { label: '儲存', run: async () => {
        const v = { close: Math.round(Number(close.value)), due: Math.round(Number(due.value)) };
        if (!(v.close >= 1 && v.close <= 31 && v.due >= 1 && v.due <= 31)) throw new Error('請填 1～31');
        const lv = lim.value.trim() ? Number(lim.value.replace(/,/g, '')) : null;           // 1.81.1 信用額度
        if (lv != null && !(lv > 0)) throw new Error('信用額度要填大於 0 的數字，或留空');
        if (lv) v.limit = lv;
        await save({ ...cfg, [String(a.id)]: v });
      } } });
  };
  // 1.80.8: no layout jump — cards with no dates are drawn at once; tracked ones keep about their height while /api/cards answers
  const draw = (items, plans = []) => {
    box.style.minHeight = '';
    box.replaceChildren(...cards.map((a) => {
      const c = items.find((x) => x.account_id === a.id);
      // 1.81.2 分期付款: the plans still running on this card, and a button to add one
      const mine = plans.filter((x) => x.account_id === a.id);
      const instLine = mine.length ? h('span', { class: 'hint card-inst' }, '分期中：', mine.map((x, i) => [i ? '；' : '', h('b', null, x.label), ` 還有 ${x.left_parts} 期 ${num(x.left_amount, a.currency)}（下次 ${x.next_due.slice(5).replace('-', '/')}）`])) : null;
      const instBtn = h('button', { class: 'btn sm ghost', type: 'button', onclick: () => openInstallment(a) }, '＋ 分期');
      // 1.81.4 信用卡對帳: tick the statement's entries off against the bill (the button says how far the latest statement is)
      const rc = c && c.recon;
      const reconBtn = h('button', { class: 'btn sm ghost card-recon' + (rc && rc.done ? ' done' : ''), type: 'button', onclick: () => openCardRecon(a) }, reconButtonLabel(rc));
      if (!c) return h('div', { class: 'card-row' }, h('b', null, a.name), h('span', { class: 'hint' }, '還沒設定結帳日'), instLine, h('span', { class: 'row-inline' }, h('button', { class: 'btn sm', type: 'button', onclick: () => edit(a) }, '設定結帳日／繳款日'), instBtn, reconBtn));
      const md = (iso) => iso.slice(5).replace('-', '/');
      const state = c.left <= 0 ? (c.owed > 0 ? '這期已繳清' : '這期沒有要繳的') : c.days_left < 0 ? `已過繳款日 ${-c.days_left} 天` : c.days_left === 0 ? '今天到期' : `還有 ${c.days_left} 天`;
      return h('div', { class: 'card-row' + (c.left > 0 && c.days_left <= 3 ? ' soon' : '') },
        h('b', null, a.name),
        h('span', null, `${md(c.last_close)} 結帳：要繳 `, h('b', { class: 'num' }, `${num(c.owed, c.currency)} ${c.currency}`),
          c.paid > 0 ? `，已繳 ${num(c.paid, c.currency)}` : '', c.left > 0 ? `，還差 ${num(c.left, c.currency)}` : ''),
        h('span', { class: 'card-due-at' }, `${md(c.due_date)} 繳款　${state}`),
        h('span', { class: 'hint' }, `那一期刷了 ${num(c.spent, c.currency)}；結帳後又刷了 ${num(c.since, c.currency)}（下一期）`),
        c.limit ? h('span', { class: `card-lim tile-bud ${c.used_pct >= 100 ? 'over' : c.used_pct >= 80 ? 'warn' : 'ok'}` },        // 1.81.1 額度
          h('span', { class: 'tile-bar-track', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.min(100, c.used_pct)}%` })),
          h('small', { class: 'num' }, `額度 ${num(c.limit, c.currency)}・已用 ${c.used_pct}%${c.installments_left ? `（含還沒入帳的分期 ${num(c.installments_left, c.currency)}）` : ''}`,
            h('em', null, ` · 還能刷 ${num(Math.max(0, c.limit - c.owed_now - (c.installments_left || 0)), c.currency)}`))) : null,
        instLine,
        h('span', { class: 'row-inline' }, h('button', { class: 'btn sm ghost', type: 'button', onclick: () => edit(a) }, '改日期'), instBtn, reconBtn));
    }));
  };
  const plansP = api('GET', '/api/installments').then((r) => r.items || []).catch(() => []);
  if (!Object.keys(cfg).length) { draw([]); plansP.then((pl) => { if (pl.length) draw([], pl); }); }
  else {
    box.style.minHeight = `${cards.reduce((n, a) => n + (cfg[String(a.id)] ? 120 : 64), 0)}px`;
    (async () => { let items = []; try { items = (await api('GET', '/api/cards')).items || []; } catch { items = []; } draw(items, await plansP); })();
  }
  return sec;
}
// 1.81.2 分期付款: the whole price, how many months, what it was; every part is recorded on its day by itself (a recurring entry on the card)
function openInstallment(a) {
  const amt = h('input', { name: 'amount', inputmode: 'decimal', autocomplete: 'off', placeholder: '整筆的金額，例如 36000', 'aria-label': '整筆金額' });
  const parts = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, name: 'inst-parts', min: '2', max: '60', value: '12', 'aria-label': '期數' });
  const cat = h('input', { name: 'inst-cat', list: 'inst-cats', autocomplete: 'off', placeholder: '例如 3C', 'aria-label': '類別' });
  const note = h('input', { name: 'inst-note', maxlength: 200, autocomplete: 'off', placeholder: '例如 手機', 'aria-label': '買了什麼' });
  const first = h('input', { type: 'date', name: 'inst-first', value: ymd(new Date()), 'aria-label': '第一期的日期' });
  const each = h('p', { class: 'hint inst-each', 'aria-live': 'polite' });
  const paintEach = () => { const t = Number(String(amt.value).replace(/,/g, '')), n = Math.round(Number(parts.value)); each.textContent = t > 0 && n >= 2 ? `每期約 ${num(Math.floor(t / n * 100) / 100, a.currency)} ${a.currency}，共 ${n} 期，每月 ${first.value ? +first.value.slice(8) : ''} 號自動記一期` : ''; };
  [amt, parts, first].forEach((x) => x.addEventListener('input', paintEach));
  openDialog({ title: `${a.name}：分期付款`,
    body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
      h('label', { class: 'field' }, h('span', null, `整筆金額（${a.currency}）`), amt),
      h('div', { class: 'grid2' }, h('label', { class: 'field' }, h('span', null, '期數'), parts), h('label', { class: 'field' }, h('span', null, '第一期'), first)),
      h('div', { class: 'grid2' }, h('label', { class: 'field' }, h('span', null, '類別'), cat), h('label', { class: 'field' }, h('span', null, '買了什麼（選填）'), note)),
      h('datalist', { id: 'inst-cats' }, (S.st.cat_info ? S.st.cat_info.expense : []).map((c) => h('option', { value: c }))),
      each,
      h('p', { class: 'hint', style: 'margin:0' }, '每個月同一天會自動在這張卡記一期（設定 → 帳務 → 定期交易 看得到）；除不盡的零頭算在第一期。還沒入帳的期數會算進信用額度的已用金額。')),
    primary: { label: '建立分期', run: async () => {
      const r = await api('POST', '/api/installments', { account_id: a.id, amount: amt.value, parts: parts.value, category: cat.value, note: note.value, first_date: first.value });
      await afterChange(`已建立分期：每期 ${num(r.per, a.currency)} ${a.currency}`);
    } } });
}
async function viewAccounts(view) {
  const base = S.st.base, phone = isPhone();
  const active = S.st.accounts.filter((a) => !a.archived), archived = S.st.accounts.filter((a) => a.archived);
  const table = (rows) => h('table', { class: 'ledger' },
    h('thead', null, h('tr', null, h('th', null, '帳戶'), h('th', { class: 'r' }, '期初餘額'), h('th', { class: 'r' }, '目前餘額'), h('th', { class: 'r' }, `約合 ${base}`), h('th', { class: 'r' }, '交易數'), h('th', null, ''))),
    h('tbody', null, rows.map((a) => h('tr', { class: (a.archived ? 'archived ' : '') + 'tx-row', tabindex: '0', title: '點一下編輯這個帳戶', ...rowTap(() => openAccountDialog(a)) },
      h('td', { class: 'name' }, accChip(a, 'sm'), a.name, h('span', { class: 'badge' }, a.currency)),
      h('td', { class: 'r muted' }, num(a.opening, a.currency)),
      h('td', { class: 'r' }, money(a.balance, a.currency, { tone: true, tag: false })),
      h('td', { class: 'r muted' }, a.currency === base ? '' : (a.base_value == null ? '需要匯率' : num(a.base_value, base))),
      h('td', { class: 'r muted' }, a.tx_count),
      h('td', { class: 'act' },
        h('button', { class: 'btn sm ghost', onclick: () => openAccountDialog(a) }, '編輯'),
        a.archived || a.stock ? null : h('button', { class: 'btn sm ghost', onclick: () => openCalibrateDialog(a) }, '校正'),
        h('button', { class: 'btn sm ghost', onclick: () => openResetDialog(a) }, '歸零'))))));
  const list = (rows) => (phone ? accountList(rows, base) : table(rows));
  const about = '每個帳戶有自己的幣別。餘額由期初餘額加上所有交易算出，所以修改或刪除舊交易時，餘額會自動跟著對。';
  view.append(
    h('div', { class: 'page-head' }, h('div', null, h('h1', null, '帳戶', eyeButton('accounts')), phone ? null : h('p', { class: 'sub' }, about)),
      h('div', { class: 'head-btns' }, h('button', { class: 'btn', onclick: () => openCalibrateDialog(null) }, '校正餘額'), h('button', { class: 'btn primary', onclick: () => openAccountDialog(null) }, '新增帳戶'))),
    active.length ? netWorthCard(S.st.accounts, base) : null,
    active.length ? netWorthTrend({ compact: phone }) : null,
    cardsSection(active),
    ...(active.length ? accountGroups(active).map((g) => h('section', { class: 'section acc-group', 'data-kind': g.kind },
      h('div', { class: 'section-head' }, h('h2', null, g.title), h('span', { class: 'acc-sub num' + (g.sum < 0 ? ' neg' : '') }, num(g.sum, base), h('small', { class: 'ccy' }, base))), list(g.rows)))
      : [h('section', { class: 'section' }, h('div', { class: 'empty' }, h('b', null, '還沒有帳戶'), '按右上角「新增帳戶」開始。'))]));
  if (archived.length) view.append(h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', null, '已封存')), list(archived)));
  if (phone) view.append(h('p', { class: 'hint' }, about));
}

// ------------------------------------------------------------------- reports
function chartDefaults() {
  Chart.defaults.color = css('--ink-2'); Chart.defaults.borderColor = css('--line-2');
  if (!chartDefaults.font) chartDefaults.font = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.family = chartDefaults.font;
  // Every frame of a chart's opening animation is a full redraw on the main thread, which is what a phone is busy building the page with:
  // none there, a quick one on the computer. And a 3x screen gets a 2x picture (9 pixels per dot become 4; nobody can tell on a chart).
  const stock = chartDefaults.stock || (chartDefaults.stock = Chart.defaults.animation);       // the library's own settings object, kept so the computer's setting can come back
  stock.duration = 240; Chart.defaults.animation = isPhone() ? false : stock;
  Chart.defaults.devicePixelRatio = Math.min(window.devicePixelRatio || 1, 2);
}
// 1.80.7: axis numbers read like money: 400000 → 40萬, 3500 → 3,500 (they had no thousands separators)
function axisNum(v) {
  if (isHidden()) return '';
  const n = Number(v); if (!Number.isFinite(n)) return v;
  const a = Math.abs(n), sg = n < 0 ? '−' : '';
  if (a >= 1e8) return `${sg}${+(a / 1e8).toFixed(a % 1e8 ? 1 : 0)}億`;
  if (a >= 1e4) return `${sg}${+(a / 1e4).toFixed(a % 1e4 ? 1 : 0)}萬`;
  return sg + a.toLocaleString('en-US', { maximumFractionDigits: 2 });
}
const yAxis = () => ({ beginAtZero: true, ticks: { callback: (v) => axisNum(v) } });
function mkChart(canvas, cfg) { chartDefaults(); const c = new Chart(canvas, cfg); S.charts.push(c); return c; }
function groupTooltip(groups, base, total) {
  return {
    callbacks: {
      label: (ctx) => { const v = ctx.parsed.y ?? ctx.parsed, t = typeof total === 'function' ? total() : total; return ` ${num(v, base)} ${base}（${t ? (v / t * 100).toFixed(1) : 0}%）`; },
      afterLabel: (ctx) => { const g = groups[ctx.dataIndex]; return [`筆數：${g.count}`, g.accounts.length ? `帳戶：${g.accounts.join('、')}` : '', g.notes.length ? `備註：${g.notes.join('、')}` : ''].filter(Boolean); },
    },
  };
}
// 1.81.16 (整合規劃 ⚡): a category keeps one colour in every chart — the colour picked for it (設定 → 類別 → 圖示) when there is one, otherwise one
// worked out from its name (the same name, the same colour, whatever its rank this month). Notes and tags go by their name too.
// 1.81.19 (asked: 沒選顏色的類別只有 10 色，可能撞色，改成依序分配): the categories without a colour of their own take the colours in order — the first one the
// first colour, the next one the next — over the A-Z list of the book's categories, so no two of the first 20 share a colour (the ten of the palette,
// then ten more). A note or tag takes them in the order of the chart it is in. A name the list does not know falls back to the colour worked out from it.
const PALETTE_MORE = ['#873DB8', '#36A136', '#775E40', '#C44FA5', '#4F5FC4', '#36A168', '#87569F', '#B83D45', '#AD7067', '#447740'];   // 1.81.19: picked so each is at least ΔE 20 (CIELAB) from the first ten and has 3:1 contrast on the light paper and 2.5:1 on the dark one
const ownCatColor = (n) => { const o = S.st && S.st.cat_icons && S.st.cat_icons[n]; return o && o.color && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : null; };
function catSlot(label) { return ((S.st && S.st.categories) || []).filter((c) => c && c !== '其他' && c !== '未分類' && !ownCatColor(c)).sort(catCmp).indexOf(label); }
function groupColor(label, byCategory = true, slot = -1) {
  if (label === '其他') return OTHER_COLOR;
  const own = byCategory && ownCatColor(label);
  if (own) return own;
  const pal = PALETTE.concat(PALETTE_MORE), i = byCategory ? catSlot(label) : slot;
  if (i >= 0) return pal[i % pal.length];
  let x = 7; for (const c of String(label)) x = (x * 31 + c.codePointAt(0)) >>> 0;
  return pal[x % PALETTE.length];
}
function colorsFor(groups, byCategory = true) { let n = 0; return groups.map((g) => (g.label === '其他' ? groupColor(g.label, byCategory) : groupColor(g.label, byCategory, n++))); }

// The list next to / under each chart: colour dot, the category's own picture, name, amount and share.
// 1.72.5: hiding rows also takes them out of the total and the shares (onToggle gets what is left and which rows are shown).
// 1.77.1: tapping a row opens its entries (openReportDetail); the colour dot in front hides / shows its slice (a long press on the row too).
// Without `ctx` (a list that has no detail to show) a tap on the row hides / shows, as before.
function legendList(part, colors, byCategory, base, chart, onToggle, ctx = null) {
  const total = part.total;
  const pcts = [];
  const pctText = (v, of) => (of ? ` ${(v / of * 100).toFixed(1)}%` : '');
  const repaint = () => {
    const shown = part.groups.map((g, i) => chart.getDataVisibility(i));
    const left = part.groups.reduce((s, g, i) => s + (shown[i] ? g.total : 0), 0);
    part.groups.forEach((g, i) => { pcts[i].textContent = pctText(g.total, shown[i] ? left : total); });      // a hidden row keeps its share of everything
    if (onToggle) onToggle(left, shown);
  };
  const canHide = !!(chart && chart.config.type === 'doughnut');
  const rowEls = [];
  const toggle = (i) => {
    chart.toggleDataVisibility(i); chart.update();
    const on = chart.getDataVisibility(i);
    rowEls[i].classList.toggle('off', !on);
    const eye = rowEls[i].querySelector('.lg-eye');
    if (eye) { eye.setAttribute('aria-pressed', String(on)); eye.setAttribute('aria-label', `${on ? '隱藏' : '顯示'}「${part.groups[i].label}」`); }
    repaint();
  };
  const rows = part.groups.map((g, i) => {
    const look = !byCategory || g.label === '其他' ? null : g.label === '轉帳' ? typeChip('transfer') : catChip(g.label, 'sm');
    const pct = h('em', null, pctText(g.total, total));
    pcts.push(pct);
    const body = [look, h('span', { class: 'lg-name' }, g.label), h('span', { class: 'lg-val' }, num(g.total, base), pct)];
    if (!ctx) {                                          // no detail here: the whole row hides / shows (the tag report)
      const row = h('button', { class: 'lg-row', type: 'button', disabled: !canHide, title: canHide ? '點一下隱藏／顯示這一塊（總額會扣掉隱藏的）' : '' },
        h('i', { class: 'lg-dot', style: `background:${colors[i]}` }), ...body);
      if (canHide) row.addEventListener('click', () => toggle(i));
      rowEls.push(row);
      return row;
    }
    const eye = canHide ? h('button', { class: 'lg-eye', type: 'button', 'aria-pressed': 'true', 'aria-label': `隱藏「${g.label}」`, title: '點色點隱藏／顯示這一塊（總額會扣掉隱藏的）', onclick: () => toggle(i) },
      h('i', { class: 'lg-dot', style: `--dot:${colors[i]};background:${colors[i]}` })) : h('span', { class: 'lg-eye static', 'aria-hidden': 'true' }, h('i', { class: 'lg-dot', style: `background:${colors[i]}` }));
    let held = false, timer = null;
    const open = h('button', { class: 'lg-open', type: 'button', 'aria-label': `看「${g.label}」的明細`, title: canHide ? '點一下看明細；長按隱藏／顯示' : '點一下看明細',
      onclick: () => { if (held) { held = false; return; }
        const left = canHide ? part.groups.reduce((s, x, k) => s + (chart.getDataVisibility(k) ? x.total : 0), 0) : total;
        openReportDetail(g, { ...ctx, color: colors[i], share: g.total / ((canHide && !chart.getDataVisibility(i) ? total : left) || 1),
        hidden: canHide ? () => !chart.getDataVisibility(i) : null, toggle: canHide ? () => toggle(i) : null }); } }, ...body);
    if (canHide) {
      open.addEventListener('pointerdown', (e) => { held = false; clearTimeout(timer); const x = e.clientX, y = e.clientY;
        timer = setTimeout(() => { held = true; toggle(i); if (navigator.vibrate) try { navigator.vibrate(15); } catch { /* not allowed */ } }, 550);
        const stop = (ev) => { if (ev.type !== 'pointermove' || Math.hypot(ev.clientX - x, ev.clientY - y) > 10) { clearTimeout(timer); open.removeEventListener('pointermove', stop); } };
        open.addEventListener('pointermove', stop); open.addEventListener('pointerup', stop, { once: true }); open.addEventListener('pointercancel', stop, { once: true }); });
      open.addEventListener('contextmenu', (e) => { if (held) e.preventDefault(); });
    }
    const row = h('div', { class: 'lg-row lg-split', role: 'listitem' }, eye, open);
    rowEls.push(row);
    return row;
  });
  return h('div', { class: 'legend', role: 'list', 'aria-label': '圖例' }, rows);
}
function drawBreakdown(box, data, kind, byCategory = true) {
  const base = data.base;
  const canDetail = data.year != null && !!data.group_by;          // the report page (the tag report draws its own data)
  for (const [key, title, tone] of [['income', '收入', 'pos'], ['expense', '支出', 'neg']]) {
    const part = data[key];
    const cv = h('canvas', { role: 'img', 'aria-label': `${title}${kind === 'pie' ? '圓餅圖' : '長條圖'}` });
    const holder = h('div', { class: 'legend-slot' });
    const totalEl = h('span', { class: `total ${tone}` }, num(part.total, base), h('span', { class: 'ccy' }, base));
    const note = h('p', { class: 'hidden-note', hidden: true });
    let shownTotal = part.total;
    // 1.72.5: rows hidden in the legend are taken out of the total; the note says how much was taken out and what everything comes to
    const onToggle = (left, shown) => {
      shownTotal = left;
      const off = shown.filter((x) => !x).length;
      totalEl.replaceChildren(num(left, base), h('span', { class: 'ccy' }, base));
      totalEl.title = off ? `全部 ${num(part.total, base)} ${base}` : '';
      note.hidden = !off;
      note.textContent = off ? `已扣除隱藏的 ${off} 項（${num(part.total - left, base)}）・全部 ${num(part.total, base)} ${base}` : '';
    };
    // 1.80.9: one item only: a whole ring (or one bar) says nothing — one line with the item and 100% instead
    const one = part.groups.length === 1;
    box.append(h('div', { class: 'chart-box' + (one ? ' one-group' : '') },
      h('h2', null, title, totalEl), note,
      one ? h('p', { class: 'one-line' }, `這段期間的${title}都在「${part.groups[0].label}」（100%，${part.groups[0].count} 筆）`)
        : part.groups.length ? h('div', { class: 'chart-wrap' }, cv) : h('div', { class: 'empty' }, `這段期間沒有${title}紀錄`), holder));
    if (!part.groups.length) continue;
    const labels = part.groups.map((g) => g.label), vals = part.groups.map((g) => g.total), colors = colorsFor(part.groups, byCategory);
    let chart;
    const ctx = canDetail ? { kind: key, title, year: data.year, month: data.month, from: data.start || '', to: data.end || '', group_by: data.group_by, base } : null;
    if (one) { holder.append(legendList(part, colors, byCategory, base, null, onToggle, ctx)); continue; }
    // 1.77.1: a tap on a slice / bar opens that item's entries, like its row in the list
    const onClick = ctx ? (evt, els) => { const el = els && els[0]; if (!el) return; const lg = holder.querySelectorAll('.lg-open')[el.index]; if (lg) lg.click(); } : undefined;
    if (kind === 'pie') {
      chart = mkChart(cv, { type: 'doughnut', data: { labels, datasets: [{ data: vals, backgroundColor: colors, borderColor: css('--surface'), borderWidth: 2 }] },
        options: { maintainAspectRatio: false, cutout: '55%', onClick, plugins: { legend: { display: false }, tooltip: groupTooltip(part.groups, base, () => shownTotal) } } });
    } else {
      chart = mkChart(cv, { type: 'bar', data: { labels, datasets: [{ data: vals, backgroundColor: colors, borderRadius: 3 }] },
        options: { maintainAspectRatio: false, onClick, plugins: { legend: { display: false }, tooltip: groupTooltip(part.groups, base, part.total) }, scales: { y: yAxis() } } });
    }
    holder.append(legendList(part, colors, byCategory, base, chart, onToggle, ctx));
  }
}

// The four numbers above the report charts: total spent, daily average, the biggest group and the change against the period before it.
// A month still going is compared with the same number of days of the month before; a year still going, with the whole months of the year before.
async function keyFigures(d, r) {
  const base = d.base, spent = Number(d.expense.total) || 0, now = new Date(), nowY = now.getFullYear(), nowM = now.getMonth() + 1;
  const sum = (a) => a.reduce((x, y) => x + (Number(y) || 0), 0);
  const sp = rSpan(r);
  let days;
  if (sp) {
    const a = new Date(`${sp.from}T00:00:00`), b = new Date(`${sp.to}T00:00:00`), t = new Date(nowY, now.getMonth(), now.getDate());
    days = a > t ? 0 : Math.round(((b < t ? b : t) - a) / 86400000) + 1;
  } else if (r.month) {
    days = r.year > nowY || (r.year === nowY && r.month > nowM) ? 0 : (r.year === nowY && r.month === nowM) ? now.getDate() : new Date(r.year, r.month, 0).getDate();
  } else {
    const start = new Date(r.year, 0, 1), end = new Date(r.year + 1, 0, 1);
    days = r.year > nowY ? 0 : r.year === nowY ? Math.round((new Date(nowY, now.getMonth(), now.getDate()) - start) / 86400000) + 1 : Math.round((end - start) / 86400000);
  }
  const top = d.expense.groups[0], topName = { category: '最大類別', note: '最大備註', tag: '最大標籤' }[d.group_by] || '最大項目';
  const cell = (label, value, sub, cls) => h('div', { class: 'kpi' }, h('span', { class: 'kpi-label' }, label), h('b', { class: 'kpi-val num ' + (cls || '') }, value), h('small', { class: 'kpi-sub' }, sub));
  const cmp = h('div', { class: 'kpi' }, h('span', { class: 'kpi-label' }, sp ? '比前一段' : r.month ? '比上月' : '比去年'), h('b', { class: 'kpi-val num' }, '…'), h('small', { class: 'kpi-sub' }, ' '));
  const box = h('div', { class: 'kpis', role: 'group', 'aria-label': '重點數字' },
    cell('總支出', [num(spent, base), h('span', { class: 'ccy' }, base)], `收入 ${num(d.income.total, base)} ${base}`, 'neg'),
    cell('日均支出', days ? num(spent / days >= 100 ? Math.round(spent / days) : roundTo(spent / days, digits(base)), base) : '—', days ? `${days} 天` : '還沒到這段期間'),
    cell(topName, top && top.total ? top.label : '—', top && top.total && spent ? `${num(top.total, base)} · 占 ${Math.round(top.total / spent * 100)}%` : ' '),
    cmp);
  const fill = (v, sub, cls) => { cmp.querySelector('.kpi-val').textContent = v; cmp.querySelector('.kpi-val').className = 'kpi-val num ' + (cls || ''); cmp.querySelector('.kpi-sub').textContent = sub; };
  (async () => {
    try {
      let now_v, prev_v, note;
      if (sp) {                                                                   // the same number of days just before it
        const n = Math.round((new Date(`${sp.to}T00:00:00`) - new Date(`${sp.from}T00:00:00`)) / 86400000) + 1;
        const pe = rAdd(sp.from, -1), ps = rAdd(sp.from, -n);
        const t = await api('GET', `/api/reports/trend?from=${ps}&to=${pe}`);
        now_v = spent; prev_v = sum(t.expense);
        note = `前 ${n} 天 ${num(prev_v, base)}`;
      } else if (r.month) {
        const pm = r.month === 1 ? [r.year - 1, 12] : [r.year, r.month - 1];
        const t = await api('GET', `/api/reports/trend?year=${pm[0]}&month=${pm[1]}`);
        const live = r.year === nowY && r.month === nowM;
        now_v = spent; prev_v = sum(live ? t.expense.slice(0, now.getDate()) : t.expense);
        note = live ? `上月前 ${now.getDate()} 天 ${num(prev_v, base)}` : `上月 ${num(prev_v, base)}`;
      } else {
        const m = r.year === nowY ? nowM - 1 : 12;
        if (m < 1 || r.year > nowY) return fill('—', '要滿一個月才能比', '');
        const [a, b] = await Promise.all([api('GET', `/api/reports/trend?year=${r.year}`), api('GET', `/api/reports/trend?year=${r.year - 1}`)]);
        now_v = sum(a.expense.slice(0, m)); prev_v = sum(b.expense.slice(0, m));
        note = `去年 1–${m} 月 ${num(prev_v, base)}`;
      }
      if (!(prev_v > 0)) return fill('—', now_v > 0 ? '之前沒有支出可比' : '沒有支出', '');
      const pct = (now_v - prev_v) / prev_v * 100, r1 = Math.round(Math.abs(pct) * 10) / 10;
      fill(`${pct > 0 ? '▲' : pct < 0 ? '▼' : ''} ${r1}%`, note, pct > 0 ? 'neg' : pct < 0 ? 'pos' : '');
    } catch (e) { fill('—', '讀不到比較資料', ''); }
  })();
  return box;
}

// 1.80.9: the chosen chart kind is slid into view in the sideways row (a phone); after the page is on screen, since a box out of the page has no scroll
function rpKindInView(seg) {
  const go = () => { if (!seg.isConnected) return; const b = seg.querySelector('[aria-pressed="true"]'); if (b && seg.scrollWidth > seg.clientWidth) seg.scrollLeft = Math.max(0, b.offsetLeft - (seg.clientWidth - b.offsetWidth) / 2); };
  setTimeout(go, 0); setTimeout(go, 120);
}
async function viewReports(view) {
  if (!S.rpLoaded || !S.rpHere) { S.rpLoaded = true; rpLoad(); }        // 1.77.3/1.77.4: last time's choices, as the book has them (or this device) — on
  S.rpHere = true;                                                       // arriving at the report, not on every redraw while choosing
  const r = S.rp;
  const intro = pageIntro(`金額都換算成 ${S.st.base}（使用目前的匯率）。${S.st.prefs.count_transfers ? '轉帳也算收支：轉出算支出、轉入算收入，類別顯示為「轉帳」；歸零調整不算。' : '轉帳與歸零調整不算收入或支出。'}`);
  // 1.77.4: lost among the choices? one tap back to this month's pie by category
  // 1.81.5: the button and the image's title follow the choices as they are NOW (switching between the pie and the bars does not build the page again)
  const nowD = new Date();
  const isHome = () => r.kind === 'pie' && r.group === 'category' && !r.span && r.year === nowD.getFullYear() && r.month === nowD.getMonth() + 1;
  const out = h('div');
  const kindName = () => ({ pie: '圓餅圖', bar: '長條圖', trend: '收支趨勢', balance: '帳戶餘額', invest: '投資占比', compare: '月比月', vs: '兩段比較', year: '年度回顧' }[r.kind] || '報表');
  const when = () => r.kind === 'year' ? `${r.year} 年` : rSpanOk(r) && r.span ? rSpanText(rSpan(r)) : r.month ? `${r.year} 年 ${r.month} 月` : `${r.year} 年`;
  const imgBtn = h('button', { class: 'btn sm ghost rp-img', type: 'button', title: '把目前的圖表存成一張圖片（手機可以直接分享）',          // 1.81.1 報表存成圖片
    onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await reportImage(out, `${kindName()}　${when()}`); } catch (err) { fail(err); } finally { b.disabled = false; } } }, '存成圖片');
  const headBtns = h('div', { class: 'head-btns' }, imgBtn);
  let home = null;
  const syncHome = () => {
    if (isHome()) { if (home) { home.remove(); home = null; } return; }
    if (home) return;
    home = h('button', { class: 'btn sm ghost rp-home', type: 'button', id: 'rp-home', title: '回到本月、圓餅圖、依類別',
      onclick: () => { Object.assign(r, { kind: 'pie', group: 'category', span: '', from: '', to: '', year: nowD.getFullYear(), month: nowD.getMonth() + 1 }); renderRoute(); } }, '↺ 回到本月圓餅圖');
    headBtns.append(home);
  };
  syncHome();
  view.append(h('div', { class: 'page-head' }, h('div', null, h('h1', null, '報表', eyeButton('reports'), intro.btn), intro.p), headBtns));
  const draw = async () => {
    rpSave(); syncHome();
    S.charts.forEach((c) => c.destroy()); S.charts = [];
    out.replaceChildren();
    try {
      if (r.kind === 'pie' || r.kind === 'bar') {
        const d = await api('GET', `/api/reports/breakdown?${rQuery(r)}&group_by=${r.group}&max=8`);
        const box = h('div', { class: 'charts' }); out.append(box); drawBreakdown(box, d, r.kind, r.group === 'category'); box.before(await keyFigures(d, r)); notice(d.missing_rates);
        { const ex = reportExcludeBar(d); if (ex) out.prepend(ex); }                 // 1.77.1: categories left out of the reports (difference…)
        if (r.group === 'tag') out.prepend(h('p', { class: 'hint', style: 'margin:10px 0 0' }, '一筆交易有好幾個標籤時，每個標籤各算一次；圖上方的總額每筆只算一次，所以各標籤加起來可能比總額大。沒有標籤的交易歸在「(沒有標籤)」。'));
      } else if (r.kind === 'compare') {
        await drawCompare(out, r);
      } else if (r.kind === 'vs') {
        await drawVs(out, r);
      } else if (r.kind === 'invest') {
        await drawInvestShare(out, r);
      } else if (r.kind === 'year') {
        notice(await drawYearReview(out, r));                            // 1.80.9 年度回顧 (app-compare.js)
      } else if (r.kind === 'trend') {
        const d = await api('GET', `/api/reports/trend?${rQuery(r)}`);
        const cv = h('canvas', { role: 'img', 'aria-label': '收支趨勢折線圖' });
        const sp = rSpan(r), daily = d.labels.length && d.labels[0].length === 10;
        out.append(h('div', { class: 'chart-box', style: 'margin-top:14px' }, h('h2', null, sp ? `${rSpanText(sp)} ${daily ? '每日' : '每月'}收支` : r.month ? `${r.year}-${pad(r.month)} 每日收支` : `${r.year} 每月收支`),
          h('p', { class: 'hint tr-hint' }, `點圖上的${daily ? '一天' : '一個月'}，看那${daily ? '天' : '個月'}的每一筆收支`), h('div', { class: 'chart-wrap tall' }, cv)));
        mkChart(cv, { type: 'line', data: { labels: d.labels.map((l) => (sp ? (daily ? l.slice(5).replace('-', '/') : l) : l.slice(r.month ? 8 : 5))), datasets: [
          { label: '收入', data: d.income, borderColor: css('--income'), backgroundColor: css('--income'), tension: .25, pointRadius: 2.5 },
          { label: '支出', data: d.expense, borderColor: css('--expense'), backgroundColor: css('--expense'), tension: .25, pointRadius: 2.5 }] },
          options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: yAxis() },
            // 1.77.7: a day (or a month) opens what came in and went out then
            onClick: (e, els, chart) => { const at = chart.getElementsAtEventForMode(e, 'index', { intersect: false }, false); if (at.length) openTrendPoint(d, at[0].index); },
            onHover: (e, els) => { const t = e && e.native && e.native.target; if (t) t.style.cursor = els && els.length ? 'pointer' : ''; },
            plugins: { tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}：${num(c.parsed.y, d.base)} ${d.base}` } } } } });
        notice(d.missing_rates);
      } else {
        await drawBalanceChart(out, r, notice);
      }
    } catch (e) { out.append(h('div', { class: 'empty' }, e.message)); }
  };
  const notice = (missing) => {                                    // 1.80.7: a small ⓘ beside the first figures (the overview says it in full)
    const m = rateMiss(missing, '這些帳戶沒有算進圖表'); if (!m) return;
    const at = out.querySelector('.kpis .kpi-label, .chart-box h2');
    if (at) at.append(' ', m); else out.prepend(h('div', { class: 'rate-miss-row' }, m));
  };
  const years = S.st.years;
  // 1.80.9: in three groups (this period / comparing / assets), one row that slides sideways on a phone instead of two rows of four
  const kinds = [['pie', '圓餅圖', 1], ['bar', '長條圖', 1], ['trend', '收支趨勢', 1], ['compare', '月比月', 2], ['vs', '兩段比較', 2], ['year', '年度回顧', 2], ['balance', '帳戶餘額', 3], ['invest', '投資占比', 3]];
  const kindSeg = h('div', { class: 'seg rp-kinds', role: 'group', 'aria-label': '圖表種類' }, kinds.map(([k, l, g], i) => h('button', { type: 'button', class: i && kinds[i - 1][2] !== g ? 'rp-gap' : null,
    'aria-pressed': String(r.kind === k), onclick: () => {
      // 1.81.5 (asked: 報表換圖表種類只重畫圖表區): between the pie and the bars every field above the chart stays the same, so only the chart is drawn again
      if ((r.kind === 'pie' || r.kind === 'bar') && (k === 'pie' || k === 'bar') && r.kind !== k) {
        r.kind = k; kindSeg.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(kinds[i][0] === k))); draw(); return;
      }
      r.kind = k; renderRoute(); } }, l)));
  rpKindInView(kindSeg);
  const yearOnly = r.kind === 'year';
  // 1.81.4 (asked: on a phone the chart only began at the bottom of the first screen): the year, the period and 依 sit in ONE row on a phone
  // (.rp-when; a computer lays them out as before — display: contents), and 轉帳也算收支 + 存成常用報表 fold under 更多選項 there
  const whenRow = h('div', { class: 'rp-when' });
  const controls = h('div', { class: 'controls' },
    kindSeg,
    r.kind === 'compare' ? h('div', { class: 'seg', role: 'group', 'aria-label': '比較方式' }, [['auto', '上月與去年同月'], ['custom', '自選月份'], ['years', '按年比較']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(r.cmpMode === k), onclick: () => { r.cmpMode = k; renderRoute(); } }, l))) : null,
    r.kind === 'invest' || r.kind === 'vs' || (r.kind === 'balance' && r.range !== 'ym') || (r.kind === 'compare' && r.cmpMode !== 'auto') || (rSpanOk(r) && r.span) ? null : h('label', { class: 'field rp-f' }, h('span', null, '年'), h('select', { onchange: (e) => { r.year = +e.target.value; draw(); } }, years.map((y) => h('option', { value: y, selected: y === r.year }, y)))),
    yearOnly || r.kind === 'invest' || r.kind === 'vs' || (r.kind === 'balance' && r.range !== 'ym') || (r.kind === 'compare' && r.cmpMode !== 'auto') ? null : h('label', { class: 'field rp-f rp-f-grow' }, h('span', null, rSpanOk(r) ? '期間' : '月'), h('select', { name: 'rp-month', onchange: (e) => {
      const v = e.target.value;                                                   // 1.77.2: besides a month or the whole year, the last 30 / 90 days or any days
      if (/^\d+$/.test(v)) { r.month = +v; r.span = ''; } else { r.span = v; if (v === 'custom' && !(r.from && r.to)) Object.assign(r, rSpanDays(30)); }
      renderRoute(); } },
      h('option', { value: 0, selected: !r.month && !(rSpanOk(r) && r.span) }, '整年'), Array.from({ length: 12 }, (_, i) => h('option', { value: i + 1, selected: r.month === i + 1 && !(rSpanOk(r) && r.span) }, `${i + 1} 月`)),
      rSpanOk(r) ? h('optgroup', { label: '常用範圍' }, R_SPANS.map(([v, l]) => h('option', { value: v, selected: r.span === v }, typeof l === 'function' ? l() : l))) : null)),
    rSpanOk(r) && r.span === 'custom' ? h('label', { class: 'field' }, h('span', null, '從'), h('input', { type: 'date', name: 'rp-from', value: r.from, max: r.to || undefined, onchange: (e) => { if (e.target.value) { r.from = e.target.value; if (r.to < r.from) r.to = r.from; draw(); } } })) : null,
    rSpanOk(r) && r.span === 'custom' ? h('label', { class: 'field' }, h('span', null, '到'), h('input', { type: 'date', name: 'rp-to', value: r.to, min: r.from || undefined, onchange: (e) => { if (e.target.value) { r.to = e.target.value; if (r.from > r.to) r.from = r.to; draw(); } } })) : null,
    ...(r.kind === 'vs' ? vsControls(r) : []),
    r.kind === 'compare' || r.kind === 'vs' ? h('div', { class: 'seg', role: 'group', 'aria-label': '比較收入或支出' }, [['expense', '支出'], ['income', '收入']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(r.cmpKind === k), onclick: () => { r.cmpKind = k; renderRoute(); } }, l))) : null,
    r.kind === 'invest' ? h('div', { class: 'seg', role: 'group', 'aria-label': '占比圖種類' }, [['pie', '圓餅'], ['bar', '長條']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(r.shareKind === k), onclick: () => { r.shareKind = k; renderRoute(); } }, l))) : null,
    r.kind === 'invest' ? h('label', { class: 'field' }, h('span', null, '占比依'), h('select', { onchange: (e) => { r.shareBy = e.target.value; draw(); } }, [['value', '庫存市值（預估）'], ['cost', '付出成本']].map(([v, l]) => h('option', { value: v, selected: r.shareBy === v }, l)))) : null,
    (r.kind === 'pie' || r.kind === 'bar' || r.kind === 'vs') ? h('label', { class: 'field rp-f' }, h('span', null, '依'), h('select', { onchange: (e) => { r.group = e.target.value; draw(); } }, [['category', '類別'], ['note', '備註'], ['tag', '標籤']].map(([v, l]) => h('option', { value: v, selected: r.group === v }, l)))) : null);
  {                                                                        // the plain year / period / 依 fields, in the order they were made
    const plain = [...controls.children].filter((el) => el.classList.contains('rp-f'));
    if (plain.length) { plain[0].before(whenRow); whenRow.append(...plain); }
  }
  const bmBar = rpBookmarksBar(r);                                         // 1.77.5: 常用報表
  const trSw = (r.kind === 'pie' || r.kind === 'bar' || r.kind === 'trend' || r.kind === 'compare' || r.kind === 'vs') ? transfersSwitch('') : null;
  if (isPhone()) {
    const add = bmBar.querySelector('.bm-add');
    const more = h('details', { class: 'rp-more' },
      h('summary', null, h('span', null, '更多選項'), S.st.prefs.count_transfers && trSw ? h('small', { class: 'muted' }, '轉帳也算收支：開') : null),
      h('div', { class: 'rp-more-body' }, trSw, add));
    if (S.rpMoreOpen) more.open = true;
    more.addEventListener('toggle', () => { S.rpMoreOpen = more.open; });
    if (bmBar.children.length) view.append(bmBar);                         // the saved ones stay in sight; only 「＋ 存…」 moved
    view.append(controls, more);
  } else {
    view.append(bmBar);
    view.append(controls);
    if (trSw) view.append(trSw);
  }
  if (r.kind === 'balance') {
    view.append(h('div', { class: 'controls' }, ...balanceControls(r, draw, () => renderRoute())));
    view.append(balanceChips(r, draw));
  }
  view.append(out);
  await draw();
}

// ------------------------------------------------------------------ settings
// Put the book back the way it was before an import (the backup is taken automatically right before every import).
async function undoImport(backup, done) {
  if (!(await confirmBox({ title: '還原到匯入前？', confirmLabel: '還原', danger: true,
    message: h('p', null, `帳本會退回${backup.time ? ' ' + shortTime(backup.time) : ''}匯入前的樣子，匯入之後新增或修改的紀錄也會一起退回。還原前會先自動再備份一次目前的資料，需要時還能從備份清單救回來。`) }))) return;
  try { await api('POST', '/api/backups/restore', { name: backup.name }); if (done) done(); await afterChange('已還原到匯入前'); } catch (e) { fail(e); }
}

function importReportDialog(rep, title = '匯入完成') {
  const list = (arr, max = 8) => arr.length ? h('ul', { class: 'report-list' }, arr.slice(0, max).map((x) => h('li', null, x)), arr.length > max ? h('li', null, `…還有 ${arr.length - max} 項`) : null) : null;
  let dlg = null;
  const undo = rep.backup ? h('button', { class: 'btn', type: 'button',
    onclick: () => undoImport({ name: rep.backup }, () => dlg && dlg.close()) }, '還原到匯入前') : null;
  dlg = openDialog({ title, wide: true, extraFoot: undo, body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
    h('p', { style: 'margin:0' }, `匯入 ${rep.imported} 筆交易；略過 ${rep.duplicates} 筆已存在的重複紀錄；`, rep.accounts_created.length ? `新增 ${rep.accounts_created.length} 個帳戶（${rep.accounts_created.join('、')}）。` : '沒有新增帳戶。'),
    rep.invalid.length ? h('div', null, h('b', null, `${rep.invalid.length} 列無法匯入`), list(rep.invalid)) : null,
    rep.warnings.length ? h('div', null, h('b', null, '提醒'), list(rep.warnings)) : null,
    rep.backup ? h('p', { class: 'hint', style: 'margin:0' }, '匯入前已自動備份。如果匯入的結果不對，可以按下面的「還原到匯入前」退回。') : null) });
}

// 1.80.4 設定 in pages (asked: settings had grown long; the owner chose pages). The first page lists the groups (with the search box and the
// backup state); each group is a page of its own (#/settings/<key>): on a phone one at a time with ‹ 設定 to go back, on a computer the
// list on the left and the group on the right. 角色圖片 (the styles and pictures, by far the biggest) has its own page and is built only
// when opened. Moving between groups only shows another group (nothing is built again). The sections themselves are built as before
// (settingsBody) and sorted into groups here by their heading; a new section lands in 「關於」 until it is listed.
const SETTINGS_GROUPS = [
  ['look', '外觀', ['外觀'], '主題 顏色 配色 隱藏 金額 眼睛 上次 記住 頁面 開啟 啟動 提示 說明 教學'],
  ['skin', '角色圖片', ['角色圖片'], '角色 圖片 照片 背景 頭像 影片 動圖 gif 動漫 風格 輪播 每天 隨機 分類 立牌 橫幅 花瓣 省電'],
  ['money', '帳務', ['類別', '分類規則', '幣別與匯率', '定期交易'], '類別 分類規則 自動 規則 匯率 幣別 主要幣別 固定 訂閱 房租'],
  ['sync', '同步', ['手機連線', '這支手機', 'Google 試算表', '行事曆', '離線模式', '電腦沒開也能用', 'AI 連線'], 'sheets google 同步 金鑰 試算表 手機 tailscale 離線 ai claude chatgpt mcp 人工智慧 助理 連接器 行事曆 日曆 訂閱 iphone google calendar 提醒 通知'],
  ['quick', '快速記帳', ['快速記帳', '自動記帳（待確認）'], '快速記帳 網址 連結 捷徑 shortcut 主畫面 iphone android qr code 書籤 待確認 自動記帳 背面輕點 apple pay 交易 自動化 收件匣'],
  ['data', '資料', ['匯入資料', '匯出與備份', '備份與匯出', 'PIN 鎖', '暫存資料', '危險區'], '匯入 匯出 csv 備份 還原 pin 密碼 鎖 清除 刪除 暫存 清理 空間'],
  ['about', '關於', ['分享給其他人', '這版有哪些新功能', '軟體更新', '發佈新版本', '意見回饋', '程式位置', '診斷紀錄', '關於這個版本', '切換版本'], '程式位置 資料夾 捷徑 路徑 分享 朋友 其他人 下載 用戶版 qr code 網址 版本 更新 回饋 意見 診斷 紀錄 錯誤 閃退 當機 卡頓 記憶體 開機 自動啟動 結束 關閉'],
];
const SET_LAST = 'pw_set_last';
const setKeyOf = (x) => { const g = SETTINGS_GROUPS.find(([k, name]) => k === x || name === x); return g ? g[0] : ''; };
// the group in the address (#/settings/<key>); on a computer with none named, the one looked at last
function settingsWant() {
  const k = setKeyOf(currentSub());
  if (k || isPhone()) return k;
  return setKeyOf(lsGet(SET_LAST)) || SETTINGS_GROUPS[0][0];
}
// go to a group (and to one section in it); from anywhere
// 1.80.6: words like 「設定 → 同步 → Google 試算表」 in a hint are a link straight to that group (closing the box it is in)
function setJump(label, group, find) {
  return h('a', { class: 'set-jump', href: `#/settings/${setKeyOf(group) || group}`, onclick: (e) => {
    e.preventDefault();
    const d = e.currentTarget.closest('dialog'); if (d) d.close();
    settingsGo(group, find);
  } }, `「${label}」`);
}
// 1.80.7: 缺少匯率 is said once, on the overview; elsewhere a small ⓘ beside the amounts says it and leads to 帳務 → 幣別與匯率
function rateMiss(list, what = '這些帳戶沒有算進去') {
  if (!list || !list.length) return null;
  const msg = `缺少 ${list.join('、')} 的匯率，${what}。`;
  return h('button', { type: 'button', class: 'rate-miss', title: msg, 'aria-label': msg,
    onclick: () => toast(msg, false, { label: '去填匯率', run: () => settingsGo('money', '幣別與匯率') }) }, 'ⓘ 缺匯率');
}
function settingsGo(group, find, spot, then) {
  const k = setKeyOf(group) || 'about';
  const at = () => {
    const d = document.querySelector(`.set-group[data-key="${k}"]`);
    const t = d && find ? [...d.querySelectorAll('.section-head h2')].find((x) => x.textContent.includes(find)) : null;
    const sec = t ? t.closest('section') : null;
    const c = sec && spot ? setControls(sec).find((x) => setControlName(x) === spot) : null;      // 1.80.5: 最近改過 points at the control itself
    if (c) { const el = c.closest('label, .field, .seg, .swatches') || c; if (typeof guideShow === 'function') guideShow(el); else el.scrollIntoView({ block: 'center' }); }
    else if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' });
    if (then) then(c);                                                                              // (1.80.6: 改回去)
  };
  if (typeof goThen === 'function') goThen(`settings/${k}`, at); else { location.hash = `#/settings/${k}`; setTimeout(at, 600); }
}
// 1.80.5 最近改過: the settings changed last, newest first; a tap goes back to that control. A change is a field committed (change event)
// or a pressed choice (a colour, a 風格 button). 1.80.6: each one made here keeps the value it had before, so 改回去 can put it back (only
// on this device: the values never leave it); and the phone and the computer see each other's (which setting and when, not the values):
// each device sends its own to the computer (POST /api/set-recent) and gets back everyone's. With no connection they wait here (sent:
// false) and go when the computer answers again; what came from the computer last time is kept too, so the list is there offline.
const SET_RECENT = 'pw_set_recent', SET_RECENT_FAR = 'pw_set_recent_far', SET_DEV_ID = 'pw_dev_id';
const setControls = (sec) => [...sec.querySelectorAll('input:not([type=search]), select, textarea, button[aria-pressed]')];
function setControlName(el) {
  const grp = el.matches('button[aria-pressed]') ? el.closest('[role=group]') : null;
  const field = el.closest('.field'), fieldName = field && field.firstElementChild && field.firstElementChild !== el ? field.firstElementChild.textContent : '';
  const lab = grp ? grp.getAttribute('aria-label') : (el.closest('label') || {}).textContent || el.getAttribute('aria-label') || fieldName || '';
  return String(lab || '').replace(/\s+/g, ' ').trim().slice(0, 24);
}
const setDevKind = () => (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && !window.PW_PHONE ? 'computer' : 'phone');
function setDevId() {
  let v = lsGet(SET_DEV_ID);
  if (!v) { v = 'd' + Math.random().toString(36).slice(2, 10); lsSet(SET_DEV_ID, v); }
  return v;
}
const setListRead = (key) => {
  try { const v = JSON.parse(lsGet(key) || '[]'); return Array.isArray(v) ? v.filter((x) => x && x.k && x.t && x.at).map((x) => (x.id ? x : { ...x, id: `old.${x.at}`, dev: setDevKind(), sent: false })) : []; }   // (1.80.5's had no id)
  catch { return []; }
};
function setRecentRead() { return setListRead(SET_RECENT); }
// what the list shows: this device's own and the others' from the computer, the newest of each setting, 6 at most
function setRecentShown() {
  const mine = setRecentRead(), ids = new Set(mine.map((x) => x.id));
  const all = [...mine.map((x) => ({ ...x, own: true })), ...setListRead(SET_RECENT_FAR).filter((x) => !ids.has(x.id))].sort((p, q) => q.at - p.at);
  const out = [], seen = new Set();
  for (const x of all) { const key = `${x.k}|${x.t}|${x.w || ''}`; if (seen.has(key) || !setKeyOf(x.k)) continue; seen.add(key); out.push(x); if (out.length >= 6) break; }
  return out;
}
const setSnap = new WeakMap();                                      // a field's value when it got the focus (what 改回去 puts back)
const setValueOf = (el) => (el.type === 'checkbox' || el.type === 'radio' ? { kind: 'check', v: !!el.checked } : { kind: 'value', v: String(el.value) });
function setPrevOf(el) {
  if (el.matches('button[aria-pressed]')) {
    const on = el.closest('[role=group]') && el.closest('[role=group]').querySelector('button[aria-pressed="true"]');
    return on && on !== el ? { kind: 'press', v: on.textContent.trim().slice(0, 40) } : null;
  }
  if (/^(file|password|hidden)$/.test(el.type || '')) return null;
  if (el.type === 'checkbox') return { kind: 'check', v: !el.checked };                // (the change has happened: it was the other way)
  const was = setSnap.get(el);
  return was && was.kind === 'value' && was.v.length <= 200 && was.v !== String(el.value) ? was : null;
}
function setRecentNote(el) {
  const g = el && el.closest ? el.closest('.set-group') : null, sec = el.closest('section'), h2 = sec && sec.querySelector('.section-head h2');
  if (!g || !h2 || el.closest('dialog')) return;
  const it = { id: `${setDevId()}.${Date.now().toString(36)}`, k: g.dataset.key, t: h2.textContent.trim(), w: setControlName(el), at: Date.now(), dev: setDevKind(), sent: false };
  const prev = setPrevOf(el);
  if (prev) it.prev = prev;
  const same = (x) => x.k === it.k && x.t === it.t && (x.w || '') === it.w;
  const old = setRecentRead().find(same);
  const nowV = el.matches('button[aria-pressed]') ? el.textContent.trim().slice(0, 40) : el.type === 'checkbox' ? !!el.checked : String(el.value);
  if (old && old.prev && Date.now() - old.at < 60000 && it.prev && old.prev.v !== nowV) it.prev = old.prev;   // (changed again within a minute: 改回去 still goes back to before — unless it is back there now)
  lsSet(SET_RECENT, JSON.stringify([it, ...setRecentRead().filter((x) => !same(x))].slice(0, 12)));
  setRecentPaint();
  setRecentSoon();
}
function setRecentPaint() { const box = document.querySelector('#view .set-recent'); if (box && box.paint) box.paint(); }
let setSyncTimer = 0, setSyncBusy = false;
const setRecentSoon = () => { clearTimeout(setSyncTimer); setSyncTimer = setTimeout(setRecentSync, 1500); };
// send this device's waiting ones and take everyone's (quietly: no message when the computer is away; they are sent next time)
async function setRecentSync() {
  if (setSyncBusy || window.PW_PHONE || navigator.onLine === false) return;
  if (typeof LOC === 'object' && LOC && LOC.mode && LOC.mode !== 'pc') return;                // working from the phone's copy: the computer is away
  if (typeof offlineOn === 'function' && offlineOn()) return;
  setSyncBusy = true;
  try {
    const waiting = setRecentRead().filter((x) => !x.sent);
    const r = await fetch('/api/set-recent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Pennyworth': '1' },
      body: JSON.stringify({ items: waiting.map(({ id, k, t, w, at, dev }) => ({ id, k, t, w, at, dev })) }) });
    if (!r.ok) return;
    const j = await r.json();
    const sent = new Set(waiting.map((x) => x.id));
    lsSet(SET_RECENT, JSON.stringify(setRecentRead().map((x) => (sent.has(x.id) ? { ...x, sent: true } : x))));
    if (Array.isArray(j.items)) lsSet(SET_RECENT_FAR, JSON.stringify(j.items.slice(0, 30)));
    setRecentPaint();
  } catch { /* next time */ } finally { setSyncBusy = false; }
}
window.addEventListener('online', () => setTimeout(setRecentSync, 3000));
const setPrevText = (p) => (p.kind === 'check' ? (p.v ? '勾選' : '不勾選') : p.v === '' ? '空白' : p.v);
// put a setting back as it was: the control is found again and changed the way a tap would (its own handler saves it)
function setRecentUndo(x) {
  settingsGo(x.k, x.t, x.w, (c) => {
    if (!c) { toast('找不到這個設定了，沒有改回去', true); return; }
    const p = x.prev;
    if (p.kind === 'press') {
      const grp = c.closest('[role=group]'), b = grp && [...grp.querySelectorAll('button[aria-pressed]')].find((y) => y.textContent.trim() === p.v);
      if (!b) { toast('找不到原本的選項，沒有改回去', true); return; }
      b.click();
    } else if (p.kind === 'check') {
      if (!!c.checked !== p.v) c.click();
    } else {
      setSnap.set(c, setValueOf(c));
      c.value = p.v;
      c.dispatchEvent(new Event('input', { bubbles: true }));
      c.dispatchEvent(new Event('change', { bubbles: true }));
    }
    toast(`已改回去：${x.w || x.t} → ${setPrevText(p)}`);
  });
}
function setRecentBox() {
  const box = h('div', { class: 'set-recent' });
  const ago = (t) => { const m = (Date.now() - t) / 60000; return m < 1 ? '剛剛' : m < 60 ? `${Math.floor(m)} 分鐘前` : m < 1440 ? `${Math.floor(m / 60)} 小時前` : `${Math.floor(m / 1440)} 天前`; };
  const here = setDevKind();
  let painted = null;
  box.paint = () => {
    const v = setRecentShown();
    // 1.80.9: nothing new (the usual case when the computer answers a moment after the page opened): leave the box alone, no redraw
    const key = JSON.stringify(v.map((x) => [x.id, x.k, x.t, x.w, x.dev, x.own, x.sent, !!x.prev, Math.floor((Date.now() - x.at) / 60000)]));
    if (key === painted) return;
    painted = key;
    if (box.hidden !== !v.length) box.hidden = !v.length;
    box.replaceChildren(...(v.length ? [h('h3', { class: 'set-recent-h' }, '最近改過'),
      h('ul', null, v.map((x) => h('li', { class: 'set-recent-li' },
        h('button', { type: 'button', class: 'set-recent-item', onclick: () => settingsGo(x.k, x.t, x.w) },
          h('span', { class: 'set-recent-t' }, [SETTINGS_GROUPS.find(([k]) => k === x.k)[1], x.t, x.w].filter((y, i, a) => y && a.indexOf(y) === i).join(' › ')),
          h('span', { class: 'set-recent-ago' }, (!x.own || x.dev !== here ? (x.dev === 'phone' ? '手機・' : '電腦・') : '') + ago(x.at) + (x.own && !x.sent && here === 'phone' ? '・還沒送到電腦' : ''))),
        x.own && x.prev ? h('button', { type: 'button', class: 'btn sm ghost set-undo', title: `改回：${setPrevText(x.prev)}`, onclick: () => setRecentUndo(x) }, '改回去') : null)))] : []));
  };
  box.paint();
  return box;
}
function groupSettings(nodes) {
  const titleOf = (n) => { const h2 = n.querySelector && n.querySelector('.section-head h2'); return h2 ? h2.textContent.trim() : ''; };
  const buckets = SETTINGS_GROUPS.map(() => []);
  for (const n of nodes) {
    let i = SETTINGS_GROUPS.findIndex(([, , titles]) => titles.includes(titleOf(n)));
    if (i < 0) i = SETTINGS_GROUPS.length - 1;
    buckets[i].push(n);
  }
  const groups = [], links = [];
  SETTINGS_GROUPS.forEach(([key, name, , words], i) => {
    if (!buckets[i].length) return;
    buckets[i].forEach((n) => { if (titleOf(n) === name) n.classList.add('dup-title'); });
    const titles = buckets[i].map(titleOf).filter((t) => t && t !== name);
    const d = h('details', { class: 'set-group', 'data-group': name, 'data-key': key, 'data-words': words, open: '' },
      h('summary', null, h('h2', null, name), h('span', { class: 'set-n' }, `${titles.length || 1} 項`), h('span', { class: 'set-chev', 'aria-hidden': 'true' }, '›')),
      h('div', { class: 'set-body' }, buckets[i]));
    groups.push(d);
    links.push(h('a', { class: 'set-link', href: `#/settings/${key}`, 'data-key': key },
      h('b', null, name), h('span', { class: 'set-sub-t' }, (key === 'skin' ? ['風格', '背景與頭像', '影片', '輪播'] : key === 'look' ? ['介面顏色', '隱藏金額', '開啟的頁面', '使用提示'] : titles).slice(0, 4).join('・') || name),
      h('span', { class: 'set-chev', 'aria-hidden': 'true' }, '›')));
  });
  const none = h('div', { class: 'empty', hidden: true }, h('b', null, '找不到符合的設定'), '換個關鍵字試試，例如「備份」「匯率」「顏色」。');
  const back = h('a', { class: 'btn sm ghost set-back', href: '#/settings' }, '‹ 設定');
  const subTitle = h('h2', { class: 'set-sub-title' });
  const main = h('div', { class: 'set-main' }, h('div', { class: 'set-subhead' }, back, subTitle), ...groups, none);
  const nav = h('nav', { class: 'set-nav', 'aria-label': '設定的分類' }, ...links, setRecentBox());
  const layout = h('div', { class: 'set-layout' }, nav, main);
  main.addEventListener('focusin', (e) => { const el = e.target; if (el && el.matches && el.matches('input, select, textarea')) setSnap.set(el, setValueOf(el)); }, true);
  main.addEventListener('change', (e) => setRecentNote(e.target), true);          // (before the control's own handler, which may draw the page again)
  main.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button[aria-pressed]'); if (b) setRecentNote(b); }, true);
  let q = '';
  // which group is on screen (or, while searching, every group with what matches)
  const show = () => {
    const k = settingsWant();
    layout.classList.toggle('is-searching', !!q);
    layout.classList.toggle('is-home', !q && !k);
    let any = false;
    for (const d of groups) {
      const secs = [...d.querySelectorAll(':scope > .set-body > section')];
      if (q) {
        let hit = 0;
        for (const x of secs) {
          const ok = (x.textContent + ' ' + d.dataset.words + ' ' + d.dataset.group).toLowerCase().includes(q);
          x.hidden = !ok; if (ok) { hit++; if (x.onShown) x.onShown(); }
        }
        d.hidden = !hit; d.open = true; if (hit) { any = true; if (d.onShown) d.onShown(); }
      } else {
        secs.forEach((x) => { x.hidden = false; });
        d.hidden = d.dataset.key !== k; d.open = true;
        if (!d.hidden) secs.forEach((x) => { if (x.onShown) x.onShown(); });          // (1.80.5: a section that reads something fresh each time it is shown)
        if (!d.hidden && d.onShown) d.onShown();
      }
    }
    none.hidden = !q || any;
    links.forEach((a) => { if (a.dataset.key === k && !q) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const g = SETTINGS_GROUPS.find(([key]) => key === k);
    subTitle.textContent = g ? g[1] : '';
    if (k) lsSet(SET_LAST, k);
  };
  layout.settingsShow = show;
  setTimeout(setRecentSync, 400);                                           // (1.80.6: the other device's changes, and this one's that waited)
  const box = h('input', { type: 'search', placeholder: '搜尋設定（例如：備份、匯率、顏色）', 'aria-label': '搜尋設定', autocomplete: 'off',
    // 1.80.9: waits 0.2 s after the last key (each search shows and hides every settings section: once per word, not once per letter);
    // emptying the box shows everything again at once
    oninput: (e) => { const v = e.target.value.trim().toLowerCase(); clearTimeout(box._t); if (!v) { q = v; show(); return; } box._t = setTimeout(() => { q = v; show(); }, 200); } });
  show();
  return [h('div', { class: 'set-search' }, box), layout];
}
// the address moved to another group of 設定: only show it (nothing is built again), at its top
function settingsSub() {
  const layout = document.querySelector('#view .set-layout');
  if (!layout || !layout.settingsShow) return false;
  layout.settingsShow();
  window.scrollTo(0, 0);
  const f = S.goAfter || null; S.goAfter = null;                   // (goThen() to a group: what it asked for, once the group shows)
  if (f) setTimeout(f, 50);
  return true;
}
// One place that says whether the data is safe: the last backup (and the second copy) and the Google sheet's state, each with a colour and a way to the setting.
function statusPanel() {
  const box = h('section', { class: 'section status-panel' }, h('div', { class: 'section-head' }, h('h2', null, '備份與同步狀態')), h('div', { class: 'sp-rows' }, h('div', { class: 'hint' }, '讀取中…')));
  const ago = (t) => { const d = (Date.now() - new Date(t).getTime()) / 86400000; return d < 1 / 24 ? '剛剛' : d < 1 ? `${Math.floor(d * 24)} 小時前` : `${Math.floor(d)} 天前`; };
  const row = (tone, title, text, ...acts) => h('div', { class: 'sp-row ' + tone }, h('span', { class: 'dot ' + (tone === 'ok' ? 'ok' : tone === 'bad' ? 'err' : tone === 'warn' ? 'off' : '') }, ''),
    h('div', { class: 'sp-main' }, h('b', null, title), h('span', null, text)), h('div', { class: 'sp-acts' }, ...acts));
  const openGroup = (name, find) => settingsGo(name, find);          // 1.80.4: the group's own page
  (async () => {
    const rows = [];
    try {
      const [ab, bl] = await Promise.all([api('GET', '/api/autobackup').catch(() => null), api('GET', '/api/backups').catch(() => ({ items: [] }))]);
      const newest = (bl.items || [])[0], times = [ab && ab.last_ok, newest && newest.time].filter(Boolean).sort();
      const last = times[times.length - 1];
      const old = last && (Date.now() - new Date(last).getTime()) > 3 * 86400000;
      rows.push(row(!last ? 'warn' : old || (ab && ab.error) ? 'warn' : 'ok', '本機備份', last ? `最近一份在 ${shortTime(last)}（${ago(last)}）${ab && ab.error ? `；自動備份失敗：${ab.error}` : ''}` : '還沒有任何備份',
        h('button', { class: 'btn sm', type: 'button', onclick: async () => { try { await api('POST', '/api/backups'); toast('已建立備份'); S.settingsStatus && S.settingsStatus(); renderRoute(); } catch (e) { fail(e); } } }, '立即備份')));
      if (ab) rows.push(!ab.folder ? row('', '第二份存放處', '沒有設定（備份只在這台電腦上）', h('button', { class: 'btn sm ghost', type: 'button', onclick: () => openGroup('資料', '匯出與備份') }, '去設定'))
        : ab.second_error ? row('bad', '第二份存放處', `失敗：${ab.second_error}`, h('button', { class: 'btn sm ghost', type: 'button', onclick: () => openGroup('資料', '匯出與備份') }, '去看看'))
        : row(ab.last_second_ok ? 'ok' : 'warn', '第二份存放處', ab.last_second_ok ? `最近一次成功：${shortTime(ab.last_second_ok)}（${ago(ab.last_second_ok)}）` : '已設定，還沒有成功複製過'));
    } catch (e) { rows.push(row('warn', '本機備份', '讀不到備份資料')); }
    const sh = S.st.sheets;
    if (sh && !S.st.remote && !S.st.phone) {
      const go = h('button', { class: 'btn sm ghost', type: 'button', onclick: () => openGroup('同步', 'Google') }, sh.has_credentials && sh.key ? '測試／同步' : '去設定');
      const st = sh.status || {};
      if (!sh.has_credentials || !sh.key) rows.push(row('', 'Google 試算表', `${sh.has_credentials ? '' : '尚未上傳金鑰'}${!sh.has_credentials && !sh.key ? '、' : ''}${sh.key ? '' : '尚未設定試算表'}（不使用也沒關係）`, go));
      else if (st.state === 'error') rows.push(row('bad', 'Google 試算表', `同步失敗：${st.error || '原因不明'}${st.will_retry ? '（會自動重試）' : ''}`, go));
      else if (st.state === 'offline') rows.push(row('warn', 'Google 試算表', '目前離線，連線後會自動補上', go));
      else if (st.pending) rows.push(row('warn', 'Google 試算表', '有變動還沒上傳，會自動處理' + (sh.auto ? '' : '（自動同步是關閉的，要按「立即同步全部」）'), go));
      else if (!sh.auto) rows.push(row('warn', 'Google 試算表', `自動同步是關閉的${st.last_ok ? `；上次同步 ${shortTime(st.last_ok)}` : ''}`, go));
      else rows.push(row(st.last_ok ? 'ok' : 'warn', 'Google 試算表', st.last_ok ? `上次同步 ${shortTime(st.last_ok)}（${ago(st.last_ok)}），${st.rows} 筆` : '已設定，這次開啟後還沒同步過（有變動時會自動同步）', go));
    }
    const worst = rows.some((r) => r.classList.contains('bad')) ? 'bad' : rows.some((r) => r.classList.contains('warn')) ? 'warn' : 'ok';
    box.querySelector('h2').after(h('span', { class: 'sp-badge ' + worst }, { ok: '一切正常', warn: '有地方要留意', bad: '需要處理' }[worst]));
    box.querySelector('.sp-rows').replaceChildren(...rows);
  })();
  return box;
}

async function viewSettings(view) {
  const tmp = h('div');
  await settingsBody(tmp);
  const nodes = [...tmp.childNodes], head = nodes.shift();
  const [search, layout] = groupSettings(nodes);
  const panel = statusPanel();
  layout.querySelector('.set-nav').prepend(search);                  // (the search box heads the list of groups)
  layout.querySelector('.set-nav').after(panel);
  const sg = layout.querySelector('.set-group[data-key="skin"]');
  if (sg) sg.onShown = () => { const ph = sg.querySelector('.set-lazy'); if (ph && typeof skinSettings === 'function') ph.replaceWith(skinSettings({ chooseColor: S.setChoose })); };
  layout.settingsShow();                                             // (again: 角色圖片 may be the one asked for)
  view.append(head, layout);
}

async function settingsBody(view) {
  const st = S.st, sh = st.sheets;
  view.append(h('div', { class: 'page-head' }, h('h1', null, '設定')));

  // --- appearance
  const colorNow = () => S.st.prefs.color;
  const hexIn = h('input', { class: 'hex', value: colorNow(), maxlength: 7, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Hex 色碼' });
  const picker = h('input', { type: 'color', value: colorNow().toLowerCase(), 'aria-label': '用色盤選顏色' });
  const hexHint = h('span', { class: 'hint' }, '');
  const swatches = h('div', { class: 'swatches', role: 'group', 'aria-label': '常用顏色' });
  const paintSwatches = () => swatches.replaceChildren(...Theme.PRESETS.map(([hex, name]) => h('button', {
    type: 'button', class: 'swatch', 'aria-pressed': String(colorNow() === hex), title: `${name}　${hex}`, onclick: () => choose(hex),
  }, h('i', { style: `background:${hex}` }), name)));
  const preview = (hex) => { Theme.applyLook(hex, S.st.prefs.look || {}); };
  // 1.80.7 跟系統變暗 / 漲跌顏色 / 手機下方選單 (kept with the book: look)
  const lookNow = () => ({ ...(S.st.prefs.look || {}) });
  const saveLook = async (patch) => {
    S.st.prefs.look = { ...lookNow(), ...patch }; lsSet('pw_look', JSON.stringify(S.st.prefs.look));
    Theme.applyLook(colorNow(), S.st.prefs.look); applyNav(S.st.prefs.look); paintLook();
    try { const r = await api('PUT', '/api/settings', { ui_look: patch }); if (r && r.prefs && r.prefs.look) S.st.prefs.look = r.prefs.look; } catch (e) { fail(e); }
  };
  const segBtns = (name, list, cur, pick) => h('div', { class: 'seg', role: 'group', 'aria-label': name },
    list.map(([v, label]) => h('button', { type: 'button', 'aria-pressed': String(cur === v), onclick: () => pick(v) }, label)));
  const lookBox = h('div', { class: 'rows look-rows' });
  const paintLook = () => {
    const lk = lookNow(), nav = navChosen(lk), darkNow = !!(lk.auto_dark && Theme.sysDark());
    lookBox.replaceChildren(
      h('label', { class: 'row-inline' }, h('input', { type: 'checkbox', checked: !!lk.auto_dark, onchange: (e) => saveLook({ auto_dark: e.target.checked }) }),
        h('span', null, h('b', null, '跟著系統的深色模式'), '（手機或電腦切到深色時自動變暗，白天恢復上面的顏色）')),
      lk.auto_dark ? h('div', { class: 'field' }, h('span', null, '變暗時用的顏色'),
        segBtns('變暗時用的顏色', Theme.DARK_PRESETS.map(([hx, nm]) => [hx, nm]), lk.dark || Theme.DEFAULT_DARK, (hx) => saveLook({ dark: hx })),
        darkNow ? h('span', { class: 'hint' }, '現在系統是深色，所以畫面是暗的；上面選的顏色在系統變回淺色時才會出現。') : null) : null,
      h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '漲跌顏色'),
        segBtns('漲跌顏色', [['tw', '台股：紅漲綠跌'], ['intl', '國際：綠漲紅跌']], lk.updown === 'intl' ? 'intl' : 'tw', (v) => saveLook({ updown: v })),
        h('span', { class: 'hint' }, '股價、投資損益和淨資產的漲跌都用這個；收入綠、支出紅不受影響。')),
      h('div', { class: 'field nav-pick' }, h('span', { style: 'font-weight:500' }, '手機下方選單（選 4 頁）'),
        h('div', { class: 'nav-pick-list' }, [...document.querySelectorAll('.nav a[data-route]')].filter((a) => !a.hidden).map((a) => {
          const r = a.dataset.route, on = nav.includes(r);
          return h('label', { class: 'nav-pick-item' + (on ? ' on' : '') }, h('input', { type: 'checkbox', checked: on, 'aria-label': `下方選單放「${a.textContent.trim()}」`, onchange: (e) => {
            const next = e.target.checked ? [...nav, r] : nav.filter((x) => x !== r);
            if (next.length > 4) { e.target.checked = false; toast('最多放 4 頁：先取消一頁再選'); return; }
            if (!next.length) { e.target.checked = true; toast('至少要放 1 頁'); return; }
            const order = [...document.querySelectorAll('.nav a[data-route]')].map((x) => x.dataset.route);
            saveLook({ nav: order.filter((x) => next.includes(x)) });
          } }), h('span', null, a.textContent.trim()));
        })),
        h('span', { class: 'hint' }, '其他頁接在這 4 頁後面，把下方選單左右滑就看得到，「更多」裡也列出全部；左右滑頁面仍會依序經過每一頁。電腦的左邊選單一律列出全部。')));
  };
  paintLook();
  const choose = async (hex, { save = true } = {}) => {
    hex = Theme.normalize(hex);
    preview(hex); S.st.prefs.color = hex; lsSet('pw_color', hex);
    hexIn.value = hex; picker.value = hex.toLowerCase(); hexHint.textContent = ''; paintSwatches();
    if (save) { try { await api('PUT', '/api/settings', { ui_color: hex }); } catch (e) { fail(e); } }
  };
  hexIn.addEventListener('input', () => {
    const t = hexIn.value.trim();
    if (Theme.isHex(t)) { hexHint.textContent = ''; preview(Theme.normalize(t)); picker.value = Theme.normalize(t).toLowerCase(); }
    else hexHint.textContent = '請輸入 6 碼，例如 #E6E6FA';
  });
  hexIn.addEventListener('change', () => { if (Theme.isHex(hexIn.value)) choose(hexIn.value); else { hexHint.textContent = '請輸入 6 碼，例如 #E6E6FA'; preview(colorNow()); } });
  hexIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') hexIn.dispatchEvent(new Event('change')); });
  picker.addEventListener('input', () => { hexIn.value = picker.value.toUpperCase(); preview(picker.value); });
  picker.addEventListener('change', () => choose(picker.value));
  paintSwatches();
  const hideAllCb = h('input', { type: 'checkbox', checked: S.hideAll, onchange: (e) => setHideAll(e.target.checked) });
  const restoreCb = h('input', { type: 'checkbox', checked: restoreLastOn(), onchange: (e) => { lsSet(RESTORE_LAST, e.target.checked ? '1' : '0'); toast(e.target.checked ? '下次開啟會回到你最後看的頁面' : '下次開啟會從總覽開始'); } });
  const pageChecks = Object.entries(PAGE_NAMES).map(([k, name]) => h('label', { class: 'row-inline' },
    h('input', { type: 'checkbox', checked: !!S.hidePages[k], disabled: S.hideAll, onchange: (e) => setHidePage(k, e.target.checked) }), h('span', null, name)));
  view.append(h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', null, '外觀')),
    h('div', { class: 'rows' },
      h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '介面顏色'), swatches),
      h('div', { class: 'row-inline hexrow' }, h('label', { class: 'field' }, h('span', null, '自訂 Hex 色碼'), h('div', { class: 'row-inline' }, picker, hexIn)),
        hexHint),
      h('p', { class: 'hint', style: 'margin:0' }, '淺色（例如薰衣草紫）會直接當作背景；較深或較飽和的顏色會當作重點色；很深的顏色會自動切成深色版面。文字對比會自動調整，換成什麼顏色都看得清楚。'),
      lookBox,
      h('label', { class: 'row-inline' }, hideAllCb, h('span', null, h('b', null, '隱藏所有金額'), '（所有頁面都顯示成 ***）')),
      h('label', { class: 'row-inline' }, restoreCb, h('span', null, h('b', null, '開啟時回到上次的頁面'), '（只影響這台裝置；關掉就一律從總覽開始）')),
      // 1.81.4: the built-in number pad of 記一筆 (a touch screen; kept on this device)
      h('label', { class: 'row-inline' }, h('input', { type: 'checkbox', name: 'keypad', checked: lsGet('pw_keypad') !== '0', onchange: (e) => { lsSet('pw_keypad', e.target.checked ? '1' : '0'); toast(e.target.checked ? '記一筆會用內建的數字鍵盤' : '記一筆改用手機自己的鍵盤'); } }),
        h('span', null, h('b', null, '記一筆用內建數字鍵盤'), '（手機、平板：金額用畫面上的大數字鍵輸入，不用等手機的鍵盤；只影響這台裝置）')),
      h('label', { class: 'row-inline' }, h('input', { type: 'checkbox', name: 'week-card', checked: lsGet('pw_week_off') !== '1', onchange: (e) => { lsSet('pw_week_off', e.target.checked ? '0' : '1'); if (e.target.checked) lsSet(WEEK_SEEN, ''); toast(e.target.checked ? '每週一總覽會顯示上週摘要' : '不再顯示每週摘要'); } }),
        h('span', null, h('b', null, '每週摘要'), '（每週一起在總覽最上面顯示上週花了多少、比平常多在哪；只影響這台裝置）')),
      typeof tipSettingsRow === 'function' ? tipSettingsRow() : null,      // 1.74.0: 使用提示
      h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '各頁個別隱藏'),
        h('div', { class: 'row-inline', style: 'gap:18px' }, pageChecks),
        h('span', { class: 'hint' }, '每一頁標題旁的眼睛圖示可以單獨隱藏那一頁，彼此獨立，這裡也能設定。打開「隱藏所有金額」時，所有頁面都會隱藏，各頁的個別設定先保留；關閉後就恢復。')))));
  // 1.78.0 風格（動漫風）與角色圖片 — 1.80.4: a page of its own, built when it is opened (viewSettings)
  S.setChoose = (hex) => choose(hex);
  if (typeof skinSettings === 'function') {
    view.append(h('section', { class: 'section', id: 'set-skin-sec' }, h('div', { class: 'section-head' }, h('h2', null, '角色圖片')),
      h('div', { class: 'set-lazy hint' }, '載入中…')));
  }

  // --- categories live on their own page now
  view.append(h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', null, '類別')),
    h('div', { class: 'rows' },
      h('p', { class: 'hint', style: 'margin:0' }, '新增、改名、合併、刪除類別，以及更換每個類別的圖示與顏色，都在「類別」頁。'),
      h('div', null, h('a', { class: 'btn', href: '#/categories' }, '前往類別頁')))));

  // --- currency & rates
  const rateInputs = {};
  const baseSel = h('select', { 'aria-label': '主要幣別' }, st.currencies.map((c) => h('option', { value: c, selected: c === st.base }, c)));
  const rateRows = st.rates.rates.length ? st.rates.rates.map((r) => {
    const inp = h('input', { inputmode: 'decimal', value: r.rate == null ? '' : String(r.rate), placeholder: '尚未設定', 'aria-label': `1 ${r.currency} 等於多少 ${st.base}` });
    rateInputs[r.currency] = inp;
    return [h('span', null, `1 ${r.currency} =`), h('div', { class: 'row-inline' }, inp, h('span', { class: 'muted' }, st.base)), h('span', { class: 'hint' }, r.updated_at ? `更新於 ${shortTime(r.updated_at)}` : '')];
  }) : null;
  view.append(h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', null, '幣別與匯率')),
    h('div', { class: 'rows' },
      h('div', { class: 'row-inline' }, h('label', { class: 'field' }, h('span', null, '主要幣別（總資產與報表使用）'), baseSel),
        h('button', { class: 'btn', onclick: async () => { try { await api('PUT', '/api/settings', { base_currency: baseSel.value }); await afterChange('已切換主要幣別，匯率已重新換算'); } catch (e) { fail(e); } } }, '切換')),
      rateRows ? h('div', { class: 'kv' }, rateRows) : h('p', { class: 'hint', style: 'margin:0' }, '目前所有帳戶都是主要幣別，不需要匯率。新增其他幣別的帳戶後，這裡會出現匯率欄位。'),
      rateRows ? h('div', { class: 'row-inline' },
        h('button', { class: 'btn primary', onclick: async () => {
          const rates = {}; for (const [c, i] of Object.entries(rateInputs)) if (i.value.trim()) rates[c] = i.value.trim();
          try { await api('PUT', '/api/rates', { rates }); await afterChange('匯率已儲存'); } catch (e) { fail(e); } } }, '儲存匯率'),
        h('button', { class: 'btn', onclick: async (e) => { e.target.disabled = true; try { const r = await api('POST', '/api/rates/refresh'); await afterChange(`已更新 ${r.updated.join('、') || '無'}${r.missing.length ? `；查不到 ${r.missing.join('、')}` : ''}`); } catch (er) { fail(er); e.target.disabled = false; } } }, '從網路更新匯率')) : null,
      h('p', { class: 'hint', style: 'margin:0' }, '報表使用「目前」匯率換算，之後改匯率，過去月份的換算金額也會跟著變。帳戶自己的餘額不受影響。'))));

  view.append(catRulesSection());
  view.append(recurringSection());                           // the owner PC, a paired phone and the phone version all have it
  if (st.remote) {         // a paired phone: appearance + currency only. Files, backups and the Google connection stay on the computer.
    view.append(h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', null, '這支手機')),
      h('div', { class: 'rows' }, h('p', { class: 'hint', style: 'margin:0' }, '你正在用手機連到家裡電腦上的 Tallomi。Google 試算表、匯入匯出、備份與手機管理只能在電腦上操作。'),
        h('p', { class: 'hint', style: 'margin:0' }, '鍵盤打不出來？', h('a', { href: '/static/kb-a.html' }, '測試頁 A（完全沒有樣式）'), '　', h('a', { href: '/static/kb-b.html' }, '測試頁 B（套用 Tallomi 樣式）'), '　', h('a', { href: '/static/kb-c.html' }, '測試頁 C（對話框）'))))); 
    view.append(quickLinkSection(), inboxSection());
    { const sh = shareSection(); if (sh) view.append(sh); }
    view.append(locSection());
    if (LOC.mode === 'pc') view.append(offlineSection());
    view.append(diagSection());
    return;
  }
  if (st.phone) { await phoneSettings(view); view.append(quickLinkSection(), inboxSection()); { const sh = shareSection(); if (sh) view.append(sh); } view.append(diagSection()); return; }       // the phone version: no folders, Google connection, tray or shutdown
  await settingsPhone(view);
  view.append(quickLinkSection(), inboxSection());
  { const sh = shareSection(); if (sh) view.append(sh); }

  // --- google sheets
  const keyIn = h('input', { value: sh.key, placeholder: '貼上試算表網址或 ID', style: 'min-width:min(340px,100%)', 'aria-label': '試算表網址或 ID' });
  const wsIn = h('input', { value: sh.worksheet, 'aria-label': '工作表名稱' });
  const auto = h('input', { type: 'checkbox', checked: sh.auto });
  const fileIn = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': '服務帳戶金鑰', onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const fd = new FormData(); fd.append('file', f);
    try { const r = await api('POST', '/api/sheets/service-account', fd, true); await afterChange(`已載入服務帳戶：${r.email}`); } catch (er) { fail(er); }
  } });
  const saveSheets = async () => { const r = await api('PUT', '/api/sheets/config', { key: keyIn.value, worksheet: wsIn.value, auto: auto.checked }); S.st.sheets = r; updateSyncLine(r); return r; };
  // "測試連線": not just "connected" but where a sync would land - is the chosen tab there, did Tallomi write it, do both sides hold the same number of entries
  function sheetsReport(r) {
    const line = (ok, text) => h('div', { class: 'sr-line' }, h('b', { class: ok === true ? 'pos' : ok === false ? 'neg' : '' }, ok === true ? '✓' : ok === false ? '✗' : '•'), h('span', null, text));
    const use = (name) => async () => { wsIn.value = name; try { await saveSheets(); dlg.close(); await afterChange(`之後會寫入分頁「${name}」`); } catch (e) { fail(e); } };
    const rows = [line(true, `已連上「${r.title}」，分頁：${r.worksheets.join('、') || '（沒有）'}`)];
    if (!r.exists) {
      rows.push(line(false, `找不到名為「${r.worksheet}」的分頁。現在按「立即同步全部」會新增一個叫「${r.worksheet}」的新分頁，而不是寫進你改過名的那一個。`));
      if ((r.suggest || []).length) rows.push(h('div', { class: 'sr-pick' }, h('span', null, '看起來是 Tallomi 寫的分頁：'), ...r.suggest.map((n) => h('button', { class: 'btn primary sm', type: 'button', onclick: use(n) }, `改用「${n}」`))));
      else rows.push(h('div', { class: 'sr-pick' }, h('span', null, '或改成其中一個現有分頁：'), ...r.worksheets.map((n) => h('button', { class: 'btn sm', type: 'button', onclick: use(n) }, n))));
    } else {
      rows.push(line(true, `會寫入的分頁「${r.worksheet}」找到了`));
      if (r.format === 'tallomi') rows.push(line(true, '分頁裡是 Tallomi 寫入的格式'));
      else if (r.format === 'other') rows.push(line(false, '分頁裡有不是 Tallomi 寫入的資料（可能是舊記帳表）。同步時會先問你要不要覆蓋，不會直接蓋掉。'));
      else if (r.format === 'empty') rows.push(line(null, '分頁是空的，第一次同步會把整份帳本寫進去'));
      if (r.format === 'tallomi' && r.sheet_rows != null && r.local_rows != null) {
        const gap = r.local_rows - r.sheet_rows;
        rows.push(gap === 0 ? line(true, `試算表 ${r.sheet_rows} 筆、這台電腦 ${r.local_rows} 筆，一致`)
          : line(false, `試算表 ${r.sheet_rows} 筆、這台電腦 ${r.local_rows} 筆（${gap > 0 ? `少 ${gap}` : `多 ${-gap}`} 筆），按「立即同步全部」就會補齊`));
      }
    }
    const dlg = openDialog({ title: '試算表連線檢查', body: h('div', { class: 'sr' }, ...rows) });
  }
  const autosave = (msg) => async () => { try { await saveSheets(); if (msg) toast(msg(auto.checked)); await refresh(); } catch (e) { fail(e); } };
  keyIn.addEventListener('change', autosave(() => '已儲存試算表設定'));
  wsIn.addEventListener('change', autosave(() => '已儲存工作表名稱'));
  auto.addEventListener('change', autosave((on) => (on ? '已開啟自動同步' : '已關閉自動同步，之後要按「立即同步全部」才會更新')));
  view.append(h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', null, 'Google 試算表')),
    h('div', { class: 'rows' },
      h('div', { class: 'status-line' }, h('span', { class: 'dot ' + (sh.status.state === 'ok' ? 'ok' : sh.status.state === 'error' ? 'err' : sh.status.state === 'offline' ? 'off' : '') }, ''),
        h('span', null, [`金鑰：${sh.has_credentials ? '已載入' : '尚未上傳'}`, `試算表：${sh.key ? '已設定' : '尚未設定'}`, `自動同步：${sh.auto ? '開啟' : '關閉'}`].join('　｜　'))),
      h('div', { class: 'hint', style: 'margin-top:-6px' }, sh.status.state === 'offline' ? '目前離線：記帳照常使用，資料都存在這台電腦。連線後會自動重試並補上離線期間的所有紀錄。' : sh.status.state === 'error' ? `上次同步失敗：${sh.status.error}` : sh.status.last_ok ? `上次同步 ${shortTime(sh.status.last_ok)}，${sh.status.rows} 筆` : (sh.configured ? '已就緒，下一次記帳就會同步，也可以按「立即同步全部」。' : '')),
      h('label', { class: 'field' }, h('span', null, '試算表'), keyIn),
      h('label', { class: 'field' }, h('span', null, '寫入的工作表名稱'), wsIn,
        h('span', { class: 'hint' }, '每次有變動，Tallomi 會把整份帳本重新寫進這個工作表（原本的內容會被覆蓋）。其他工作表不會被動到；找不到時會自動建立。')),
      h('label', { class: 'field' }, h('span', null, '服務帳戶金鑰（service_account.json）'), fileIn,
        h('span', { class: 'hint' }, sh.has_credentials ? `已載入：${sh.email}` : '尚未上傳')),
      h('label', { class: 'row-inline' }, auto, h('span', null, '有變動時自動同步到試算表')),
      h('div', { class: 'row-inline' },
        h('button', { class: 'btn primary', onclick: async () => { try { await saveSheets(); await afterChange('已儲存 Google 試算表設定'); } catch (e) { fail(e); } } }, '儲存設定'),
        h('button', { class: 'btn', onclick: async (e) => { e.target.disabled = true; try { await saveSheets(); const r = await api('POST', '/api/sheets/test'); sheetsReport(r); } catch (er) { fail(er); } e.target.disabled = false; } }, '測試連線'),
        h('button', { class: 'btn', onclick: async (e) => {
          e.target.disabled = true;
          try {
            await saveSheets();
            let r;
            try { r = await api('POST', '/api/sheets/push', {}); }
            catch (er) {
              if (er.status !== 409) throw er;
              const ok = await confirmBox({ title: '覆蓋這個工作表？', message: h('p', null, er.message), confirmLabel: '覆蓋並同步', danger: true });
              if (!ok) { e.target.disabled = false; return; }
              r = await api('POST', '/api/sheets/push', { force: true });
            }
            await afterChange(`已同步 ${r.rows} 筆到「${r.worksheet}」`);
          } catch (er) { fail(er); await refresh().catch(() => {}); }
          e.target.disabled = false;
        } }, '立即同步全部'),
        sh.key ? h('button', { class: 'btn', onclick: () => api('POST', '/api/sheets/open').catch(fail) }, '開啟試算表') : null,
        h('button', { class: 'btn', onclick: async () => {
          try {
            await saveSheets(); const info = await api('POST', '/api/sheets/test');
            const pickWs = h('select', null, info.worksheets.map((w) => h('option', { value: w }, w)));
            openDialog({ title: '從試算表匯入', body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
              h('p', { style: 'margin:0' }, '選擇舊版記帳表所在的工作表（需有 time、type、amount、account 等欄位）。已經在 Tallomi 裡的紀錄會自動略過，不會重複。'),
              h('label', { class: 'field' }, h('span', null, '工作表'), pickWs)),
              primary: { label: '匯入', run: async (dlg) => { const rep = await api('POST', '/api/sheets/import', { worksheet: pickWs.value }); dlg.close(); await refresh(); importReportDialog(rep); return false; } } });
          } catch (e) { fail(e); }
        } }, '從試算表匯入…')),
      h('details', null, h('summary', { class: 'hint', style: 'cursor:pointer' }, '第一次設定怎麼做？'),
        h('ol', { class: 'steps' },
          h('li', null, '到 Google Cloud Console 建立專案，啟用「Google Sheets API」。'),
          h('li', null, '建立「服務帳戶」，新增 JSON 金鑰並下載（就是你原本使用的 service_account.json）。'),
          h('li', null, '打開你的 Google 試算表，按「共用」，把服務帳戶的 email 加為「編輯者」。'),
          h('li', null, '回到這裡上傳金鑰、貼上試算表網址，按「測試連線」。'))))));

  // --- import
  view.append(importSection());

  // --- export & backup
  const backupBox = h('div');
  let picked = new Set();
  const delBackups = async (names, what) => {
    if (!names.length) return;
    if (!(await confirmBox({ title: `刪除 ${what}？`, confirmLabel: '刪除', danger: true,
      message: h('p', null, '刪除後無法復原（不會進資源回收筒）。目前正在使用的帳本不受影響。') }))) return;
    try { const r = await api('DELETE', '/api/backups', { names }); toast(`已刪除 ${r.deleted} 份備份`); picked = new Set(); await loadBackups(); } catch (e) { fail(e); }
  };
  const loadBackups = async () => {
    const r = await api('GET', '/api/backups');
    const items = r.items, names = new Set(items.map((b) => b.name));
    picked = new Set([...picked].filter((n) => names.has(n)));
    if (!items.length) { backupBox.replaceChildren(h('p', { class: 'hint', style: 'margin:0' }, '還沒有備份。')); return; }
    const delSel = h('button', { class: 'btn sm danger', type: 'button', disabled: !picked.size, onclick: () => delBackups([...picked], `選取的 ${picked.size} 份備份`) }, `刪除選取的（${picked.size}）`);
    const sync = () => { delSel.disabled = !picked.size; delSel.textContent = `刪除選取的（${picked.size}）`; all.checked = picked.size === items.length; };
    const all = h('input', { type: 'checkbox', 'aria-label': '全選', checked: picked.size === items.length, onchange: (e) => {
      picked = e.target.checked ? new Set(items.map((b) => b.name)) : new Set();
      backupBox.querySelectorAll('input.bk').forEach((c) => { c.checked = e.target.checked; }); sync();
    } });
    const keep = h('select', { 'aria-label': '只保留最近幾份', onchange: async (e) => {
      const n = +e.target.value; e.target.value = ''; if (!n) return;
      const old = items.slice(n).map((b) => b.name);                      // items are newest first
      if (!old.length) { toast(`目前只有 ${items.length} 份，不需要刪`); return; }
      await delBackups(old, `${old.length} 份較舊的備份（只保留最新 ${n} 份）`);
    } }, h('option', { value: '' }, '只保留最近…'), [3, 5, 10].map((n) => h('option', { value: n }, `最近 ${n} 份`)));
    backupBox.replaceChildren(
      h('div', { class: 'row-inline bk-bar' }, h('label', { class: 'row-inline' }, all, h('span', null, `全選（共 ${items.length} 份）`)), delSel, keep),
      h('div', { class: 'bk-list' }, h('table', { class: 'ledger' }, h('tbody', null, items.map((b) => h('tr', null,
        h('td', { class: 'bk-pick' }, h('input', { class: 'bk', type: 'checkbox', 'aria-label': `選取 ${b.name}`, checked: picked.has(b.name), onchange: (e) => { e.target.checked ? picked.add(b.name) : picked.delete(b.name); sync(); } })),
        h('td', { class: 'when' }, shortTime(b.time)), h('td', { class: 'note' }, b.name, /-auto/.test(b.name) ? h('span', { class: 'bk-tag' }, '自動') : null), h('td', { class: 'r muted' }, `${Math.max(1, Math.round(b.size / 1024))} KB`),
        h('td', { class: 'act' },
          h('button', { class: 'btn sm ghost', onclick: async () => {
            if (!(await confirmBox({ title: '還原這個備份？', message: h('p', null, `目前的資料會被 ${shortTime(b.time)} 的備份取代。還原前會先自動再備份一次目前的資料。`), confirmLabel: '還原', danger: true }))) return;
            try { await api('POST', '/api/backups/restore', { name: b.name }); await afterChange('已還原備份'); } catch (e) { fail(e); }
          } }, '還原'),
          h('button', { class: 'btn sm ghost', onclick: () => delBackups([b.name], `這份備份（${shortTime(b.time)}）`) }, '刪除'))))))));
  };
  // --- automatic daily backup + second folder
  const abBox = h('div', { class: 'ab-box' });
  const loadAuto = async () => {
    const i = await api('GET', '/api/autobackup');
    const folder = h('input', { name: 'abfolder', value: i.folder, placeholder: i.default_folder || 'D:\\pennyworth\\備份', autocomplete: 'off', spellcheck: 'false', 'aria-label': '第二份存放處' });
    const when = (t) => (t ? shortTime(t) : '尚未');
    abBox.replaceChildren(
      h('label', { class: 'tally-toggle' }, h('input', { type: 'checkbox', checked: i.enabled, onchange: async (e) => {
        try { await api('PUT', '/api/autobackup', { enabled: e.target.checked }); await loadAuto(); } catch (err) { e.target.checked = !e.target.checked; fail(err); } } }),
        h('span', null, `每天自動備份一次（保留最近 ${i.keep} 份，再加上最近 ${i.keep_days} 天每天一份、再 ${i.keep_weeks} 週每週一份、再 ${i.keep_months} 個月每月一份；按「結束 Tallomi」時若有變動，也會再備份一次）`)),
      h('div', { class: 'ab-folder' }, h('label', { class: 'field' }, h('span', null, '第二份存放處（每次自動備份都會複製一份到這裡；留空就不複製）'), folder),
        h('button', { class: 'btn', type: 'button', onclick: async () => { try { await api('PUT', '/api/autobackup', { folder: folder.value }); toast(folder.value.trim() ? '已儲存第二份存放處' : '已關閉第二份存放'); await loadAuto(); } catch (err) { fail(err); } } }, '儲存資料夾'),
        h('button', { class: 'btn', type: 'button', onclick: async () => { try { await api('POST', '/api/autobackup/run'); toast('已完成一次自動備份'); await loadAuto(); await loadBackups(); } catch (err) { fail(err); } } }, '現在就備份一次')),
      h('div', { class: 'ab-status' },
        h('span', null, `上次自動備份：${when(i.last_ok)}`),
        i.folder ? h('span', { class: i.second_error ? 'bad' : '' }, i.second_error ? `第二份存放處失敗：${i.second_error}` : `第二份存放處最近一次成功：${when(i.last_second_ok)}`) : h('span', null, '第二份存放處：未設定'),
        i.last_verified && !i.error ? h('span', null, `備份檔檢查：${when(i.last_verified)} 通過`) : null,
        i.folder && i.same_drive ? h('span', { class: 'bad' }, '⚠ 第二份存放處和帳本在同一顆硬碟，硬碟壞掉時兩份會一起不見；建議換成另一顆硬碟或隨身碟') : null,
        i.error ? h('span', { class: 'bad' }, `備份失敗：${i.error}`) : null));
  };
  view.append(h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', null, '匯出與備份')),
    h('div', { class: 'rows' },
      h('div', { class: 'row-inline' },
        h('button', { class: 'btn', onclick: async () => { try { await exported(await api('POST', '/api/export')); } catch (e) { fail(e); } } }, '匯出 CSV（Excel 可開）'),
        h('button', { class: 'btn', onclick: async () => { try { await api('POST', '/api/backups'); toast('已建立備份'); await loadBackups(); } catch (e) { fail(e); } } }, '立即備份'),
        h('button', { class: 'btn', onclick: () => api('POST', '/api/open-folder', { which: 'data' }).then((r) => toast(`資料夾：${r.path}`)).catch(fail) }, '開啟資料夾')),
      abBox,
      h('p', { class: 'hint', style: 'margin:0' }, receiptNote()),
      h('p', { class: 'hint', style: 'margin:0' }, '歸零（清除紀錄）、清除全部、還原備份之前，都會自動備份。手動備份最多保留 30 份；不想留的舊備份可以勾選後刪除，或用「只保留最近…」一次清掉舊的。'),
      backupBox)));
  loadAuto().catch(fail);
  loadBackups().catch(fail);

  view.append(lockSection());
  { const wn = typeof whatsNewSection === 'function' ? whatsNewSection() : null; if (wn) view.append(wn); }
  { const us = updateSection(); if (us) view.append(us); }
  { const op = typeof ownerPublishSection === 'function' ? ownerPublishSection() : null; if (op) view.append(op); }      // 1.72.2: owner's copy
  { const ms = modeSection(); if (ms) view.append(ms); }
  { const cs = typeof calendarSection === 'function' ? calendarSection() : null; if (cs) view.append(cs); }     // 1.77.0 — 行事曆 (app-events.js)
  { const ai = typeof aiSection === 'function' ? aiSection() : null; if (ai) view.append(ai); }     // 1.75.0 — AI 連線 (app-ai.js)
  { const fs = feedbackSection(); if (fs) view.append(fs); }
  { const ps = typeof programSection === 'function' ? programSection() : null; if (ps) view.append(ps); }     // 1.76.3 — 程式位置 (app-mode.js)

  view.append(diagSection());
  if (typeof tempSection === 'function') view.append(tempSection());       // 1.80.4 暫存資料（清理暫存）
  // --- danger
  view.append(h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', null, '危險區')),
    h('div', { class: 'rows' }, h('div', { class: 'danger-zone' },
      h('p', { style: 'margin-top:0' }, h('b', null, '清除所有交易，帳戶回到初始金額'), h('br'), h('span', { class: 'muted' }, '帳戶本身會保留，交易紀錄全部刪除。原有帳戶（Cash、Cube Bank …）回到舊版的初始金額，其他帳戶為 0。相當於舊版的「Clear and Reset Account」。執行前會自動備份。')),
      h('button', { class: 'btn danger', onclick: async () => {
        if (!(await confirmBox({ title: '清除所有交易？', message: h('p', null, '所有交易會被刪除，帳戶餘額回到初始金額。'), confirmLabel: '清除全部', danger: true, typed: '清除全部' }))) return;
        try { const r = await api('POST', '/api/clear-all', { confirm: '清除全部' }); await afterChange(`已清除 ${r.deleted} 筆交易`); } catch (e) { fail(e); }
      } }, '清除所有交易…')))));

  {
    const autoBox = h('div', { class: 'auto-start' });
    view.append(h('section', { class: 'section' }, h('div', { class: 'rows' }, autoBox, h('p', { class: 'hint', style: 'margin:0' }, '關掉 Tallomi 的視窗後，程式仍會留在背景執行（照常更新外幣和股票的價格，手機也連得上）。Windows 右下角的通知區域（可能收在「^」裡）會有 Tallomi 圖示：點一下開啟，按右鍵可以開啟或結束。要完全關閉，請按下面的按鈕，或用那個圖示的「結束 Tallomi」。'), h('button', { class: 'btn', onclick: async () => {
      try { await api('POST', '/api/shutdown'); document.body.replaceChildren(h('p', { style: 'padding:40px' }, 'Tallomi 已關閉，可以關掉這個分頁。')); } catch (e) { fail(e); } } }, '結束 Tallomi'))));
    loadAutostart(autoBox).catch(() => {});
  }
}

// On a phone a wide table turns into a stack of cards (see style.css). Each cell gets its column name as a label.
// Tables are marked once when they appear; `.keep` tables stay tables, `.tx` has its own card layout.
function stackTable(t) {
  if (t.classList.contains('stack')) return;
  t.classList.add('stack');
  const labels = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
  t.querySelectorAll(':scope > tbody > tr').forEach((tr) => {          // only this table's own rows: a table nested inside a row has its own labels
    const cells = [...tr.children];
    if (cells.some((td) => td.colSpan > 1)) return;
    cells.forEach((td, i) => { if (labels[i]) td.dataset.label = labels[i]; });
  });
}
function watchTables() {
  const view = $('#view');
  const scan = () => view.querySelectorAll('table.ledger:not(.stack):not(.tx):not(.keep):not(.inv-lot-table)').forEach(stackTable);
  new MutationObserver(scan).observe(view, { childList: true, subtree: true });
  scan();
}

// ------------------------------------------------------- live refresh
// Everything that is written (from this computer's window, a phone, or a background update) raises a counter on the
// computer. This loop waits on it, so a change made anywhere shows up here within a moment.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function busyTyping() {
  const el = document.activeElement;
  return !!(el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && el.closest('#view')) || !!document.querySelector('dialog[open]');
}
async function applyRemoteChange() {
  for (let i = 0; i < 400 && S.pendingChange; i++) {                   // never pull the page out from under a half-typed entry
    if (document.visibilityState === 'visible' && !busyTyping()) {
      S.pendingChange = false;
      const y = window.scrollY;
      try { await refresh(); window.scrollTo(0, y); } catch { /* computer unreachable: the next poll will say so */ }
      return;
    }
    await sleep(1500);
  }
}
// An update copied onto the computer changes the program's files; every open window and phone notices (the fingerprint in
// the page no longer matches) and reloads itself as soon as nothing is being typed.
const PW_BUILD = (document.querySelector('meta[name="pw-build"]') || {}).content || '';
async function reloadForUpdate() {
  let last = 0; try { last = Number(sessionStorage.getItem('pw_reloaded') || 0); } catch { /* ignore */ }
  if (Date.now() - last < 30000) return;                     // never loop
  for (let i = 0; i < 400; i++) {
    if (document.visibilityState === 'visible' && !busyTyping()) break;
    await sleep(1500);
  }
  try { sessionStorage.setItem('pw_reloaded', String(Date.now())); } catch { /* ignore */ }
  toast('Tallomi 有新版本，正在更新…');
  try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch { /* no service worker */ }
  try { const c = navigator.serviceWorker && navigator.serviceWorker.controller; if (c) c.postMessage({ type: 'forget-page' }); } catch { /* no service worker */ }   // 1.72.7: the phone's kept page is the old one:
  try { for (const k of await caches.keys()) await (await caches.open(k)).delete('/__page'); } catch { /* no caches */ }                                     // open the computer's
  await sleep(600);
  location.reload();
}
let updating = false;
let revRunning = false;
const visibleAgain = () => new Promise((resolve) => {
  const f = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', f); resolve(); } };
  document.addEventListener('visibilitychange', f);
});
const stopRevWait = () => { if (S.revAbort) { try { S.revAbort.abort(); } catch { /* done */ } } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') stopRevWait(); });
window.addEventListener('pagehide', stopRevWait);
// While the screen is off or another app is in front the phone must be quiet: no waiting request is left hanging, and the
// first thing after coming back is one quick look at whether anything changed.
async function revWatch() {
  if (revRunning) return;
  revRunning = true;
  let fails = 0;
  for (;;) {
    if (document.visibilityState !== 'visible') { await visibleAgain(); fails = 0; continue; }
    const ac = new AbortController(); S.revAbort = ac;
    const guard = setTimeout(() => ac.abort(), 35000);       // a request iOS froze while we were away never answers
    try {
      const since = S.rev == null ? -1 : S.rev;
      const r = await fetch(`/api/rev?since=${since}&wait=20`, { headers: { 'X-Pennyworth': '1' }, cache: 'no-store', signal: ac.signal });
      if (r.status === 401) {
        const j = await r.json().catch(() => ({}));
        if (j.locked) { await showLock(); continue; }
        location.replace('/pair'); return;
      }
      if (!r.ok) throw new Error(String(r.status));
      const d = await r.json();
      fails = 0;
      lsSeeRid(d.rid);
      if (d.build && PW_BUILD && !PW_BUILD.startsWith('__') && d.build !== PW_BUILD && !updating) { updating = true; reloadForUpdate().finally(() => { updating = false; }); }
      if (S.rev == null) S.rev = d.rev;
      else if (d.rev !== S.rev) { S.rev = d.rev; S.pendingChange = true; applyRemoteChange(); }
      if (!d.waited) await sleep(4000);
    } catch (e) {
      if (e && e.name === 'AbortError') continue;           // we stopped it ourselves (screen off) or it hung: just start again
      fails += 1;
      if (typeof locOn === 'function' && locOn() && LOC.mode === 'pc' && !LOC.bypass) locEnter().catch(() => {});      // the computer stopped answering while the page is just open: switch to the phone's copy now, not at the next tap
      await sleep(Math.min(30000, 3000 * fails));
    } finally { clearTimeout(guard); if (S.revAbort === ac) S.revAbort = null; }
  }
}

// "14:05", or "11/29 14:05" for another day: when a kept page is from.
function lsWhen(t) { const d = new Date(t); const p2 = (n) => String(n).padStart(2, '0'); return (d.toDateString() === new Date().toDateString() ? '' : `${d.getMonth() + 1}/${d.getDate()} `) + `${p2(d.getHours())}:${p2(d.getMinutes())}`; }
// 1.72.6 — the small label in the top corner while a page drawn from last time is being refreshed. `retry` turns it into a button (the computer did not answer).
function staleNote(text, retry) {
  let el = document.getElementById('stale-note');
  if (!text) { if (el) el.remove(); return; }
  if (!el) { el = h('button', { id: 'stale-note', type: 'button', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(el); }
  el.textContent = text; el.disabled = !retry; el.classList.toggle('warn', !!retry);
  el.onclick = retry || null;
  el.title = retry ? '再試一次連到電腦' : '正在跟電腦拿最新資料';
}
// After the page was drawn from last time: ask the computer now and redraw with what it says. A box with something typed in it gets a few seconds to be
// finished first. If the computer does not answer, the kept page stays (labelled with its time) and the question is asked again a little later, at once when tapped.
async function freshenRemote(at) {
  const root = document.documentElement;
  const hhmm = lsWhen;
  const t0 = performance.now();
  // 1.72.8: first only ask which version of the book the computer has now (a few bytes). Nothing written since the kept answers: they are the fresh ones.
  const d = await lsAskRid();
  if (d && (!d.build || !PW_BUILD || PW_BUILD.startsWith('__') || d.build === PW_BUILD) && lsCurrent(S.lsBootUsed)) {
    if (S.rev == null) S.rev = d.rev;
    S.lastRefresh = Date.now();
    root.classList.remove('stale'); staleNote(null);
    if (typeof locAfterRefresh === 'function') locAfterRefresh().catch(() => {});
    if (window.pwDiag && performance.now() - t0 > 3500) pwDiag.note('remote-late', `先用上次的畫面；問電腦「有沒有變」花了 ${((performance.now() - t0) / 1000).toFixed(1)} 秒（沒有變，不用重拿）`);
    lsWarmSoon();
    return;
  }
  for (let tries = 0; ; tries++) {
    for (let i = 0; i < 16; i++) {
      const a = document.activeElement;
      if (!(a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.value)) break;
      await sleep(500);
    }
    try {
      await refresh();
      root.classList.remove('stale'); staleNote(null);
      if (tries && window.pwDiag) pwDiag.note('remote-late', `電腦之前沒回應，第 ${tries + 1} 次才拿到最新資料`);
      else if (window.pwDiag && performance.now() - t0 > 3500) pwDiag.note('remote-late', `先用上次的畫面，最新資料 ${((performance.now() - t0) / 1000).toFixed(1)} 秒後才到`);
      return;
    } catch (e) {
      root.classList.remove('stale');
      if (!e || !e.network) { staleNote(null); fail(e); return; }
      let go;
      const wake = new Promise((r) => { go = r; });
      staleNote(`連不上電腦・顯示 ${hhmm(at)} 的資料`, () => { staleNote('更新中…'); root.classList.add('stale'); go(); });
      const timer = setTimeout(go, Math.min(30000, 3000 * (tries + 1)));
      const back = () => { if (document.visibilityState === 'visible') go(); };
      window.addEventListener('online', go, { once: true }); document.addEventListener('visibilitychange', back);
      await wake;
      clearTimeout(timer); window.removeEventListener('online', go); document.removeEventListener('visibilitychange', back);
      while (document.visibilityState !== 'visible') await sleep(1000);
    }
  }
}

// --------------------------------------------------------------------- boot
(async function boot() {
  const tRefresh0 = performance.now();
  let tEngine = 0;
  if (window.__phoneReady) window.__phoneReady.then(() => { tEngine = performance.now(); }).catch(() => {});
  const last = (typeof offlineOn === 'function' && offlineOn()) ? null : await lsLoaded;      // 1.72.6: a phone on the computer draws last time's page first
  if (last) {
    S.lsStale = lsMap; S.lsUsed = S.lsBootUsed = []; document.documentElement.classList.add('stale'); staleNote('更新中…');
    try { await refresh(); S.lsShown = last.at; }
    catch (e) { S.lsShown = 0; if (window.pwDiag && pwDiag.note) pwDiag.note('error', `上次的畫面畫不出來，改成等電腦：${String((e && e.message) || e).slice(0, 140)}`); }
    S.lsStale = null; S.lsUsed = null;
    if (!S.lsShown) {
      document.documentElement.classList.remove('stale'); staleNote(null); S.st = null;
      // (1.81.4: nothing of the page that could not be drawn stays behind with no book under it — a list still on screen draws more lines as it scrolls)
      if (typeof activeVirtual !== 'undefined' && activeVirtual) activeVirtual.dispose();
      S.charts.forEach((c) => { try { c.destroy(); } catch { /* gone already */ } }); S.charts = [];
      $('#view').replaceChildren();
    }
  }
  if (S.lsShown) freshenRemote(S.lsShown);
  else try { await refresh(); } catch (e) {
    $('#view').replaceChildren(h('div', { class: 'empty' }, h('b', null, e.network ? '暫時連不上電腦' : '無法啟動'), h('p', null, e.message),
      e.network ? h('p', { class: 'hint' }, '電腦開機並執行 Tallomi 後就能連上。想在電腦沒開時也能用，請在連得上電腦時到「設定 → 同步 → 電腦沒開也能用」開啟，手機就會存一份帳本。') : null,
      h('button', { class: 'btn primary', type: 'button', onclick: () => location.reload() }, '重試')));
    if (e.network && !S.st) {                                  // 1.72.7: the page opened from the phone's copy but the computer is away: open it again by itself once the computer answers
      const back = setInterval(() => { fetch('/api/ping', { cache: 'no-store' }).then((r) => { if (r.status < 500) { clearInterval(back); location.reload(); } }).catch(() => {}); }, 4000);
    }
  }
  if (typeof pfWarmSoon === 'function') pfWarmSoon(['exchange', 'invest']);          // 1.80.8: the two slowest first opens, asked a little later in the background
  if (window.pwDiag) {                                                       // the first page is drawn: a slow start is noted (設定 → 診斷紀錄)
    const now = performance.now(), sec = (ms) => `${(Math.max(0, ms) / 1000).toFixed(1)} 秒`;
    const parts = [S.st ? (S.st.phone ? '手機本機' : S.st.remote ? '連到電腦' : '電腦') : '沒有啟動成功'];        // 1.72.1: where the time went, so a slow start can be fixed
    parts.push(`載入網頁 ${sec(tRefresh0)}${document.querySelector('meta[name="pw-kept"]') ? '（用手機存的網頁）' : ''}`);
    if (window.__phoneStale || S.lsShown) parts.push('先用上次的畫面');
    else if (tEngine) parts.push(`等程式啟動 ${sec(tEngine - tRefresh0)}`, `讀帳本 ${sec(now - tEngine)}`);
    else parts.push(`讀帳本 ${sec(now - tRefresh0)}`);
    if (S.st && S.st.phone && !window.__phoneStale && S.st.lock && S.st.lock.enabled) parts.push('PIN 鎖開著，不先顯示上次的畫面');
    pwDiag.start(Math.round(now), parts.join('・'));
  }
  const remote = !!(S.st && S.st.remote);
  const phone = !!(S.st && S.st.phone);
  if (typeof outboxFlush === 'function') outboxFlush().catch(() => {});       // an entry that was tapped but never answered last time is sent now
  if (phone) phoneStartup({ later: !!(S.st && S.st.onboarding) });      // (1.81.4: the 加到主畫面 bar waits until the first-start setup is closed)
  if (typeof ownerPendingCheck === 'function') { ownerPendingCheck(); setInterval(() => ownerPendingCheck(), 30 * 60 * 1000); }      // 1.72.2: Claude's update waiting (owner's copy)
  if (window.__phoneStale && typeof freshenAfterStale === 'function') freshenAfterStale();        // drawn from last time's answers: refresh as soon as the program is up
  if (S.st && S.st.onboarding && typeof onboardingWizard === 'function') onboardingWizard();
  if (typeof quickLinkStart === 'function') quickLinkStart();            // opened from a quick-entry link: show the filled-in form (never saves by itself); without a book it is kept for 重試
  const ping = () => { if (!remote && !phone) fetch('/api/ping').catch(() => {}); };
  setInterval(ping, 5000);
  if ((remote || offlineOn() || locOn()) && 'serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
    navigator.serviceWorker.register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => { if (reg.active) reg.active.postMessage({ type: 'remote-page', on: remote && !phone && !offlineOn() }); })      // 1.72.7: keep the page itself on a phone on the computer (sw.js); 1.79.4: with 電腦沒開也能用 too (it waited up to 3 s for the computer: 開啟 5 秒、載入網頁 4.4 秒)
      .catch(() => {});
  }
  watchTables();
  // Phone keyboard (iPhone): the page does not shrink when the keyboard slides up, only the visible part does. Measure the gap,
  // lift bottom sheets above the keyboard, hide the tab bar while typing, and put the page back where it was once the keyboard is gone.
  (function keyboardGuard() {
    const vv = window.visualViewport; if (!vv) return;
    const root = document.documentElement;
    let was = false, y0 = 0;
    const update = () => {
      const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      const a = document.activeElement;
      const typing = !!a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range|file|color)$/.test(a.type)));
      const open = kb > 90 && typing;                                        // a gap without a focused text box is scrolling / bounce, not a keyboard
      if (open && !was) y0 = window.scrollY;
      root.style.setProperty('--kb', open ? `${kb}px` : '0px');
      root.classList.toggle('kb-open', open);
      if (was && !open) setTimeout(() => {                                   // iOS can leave the page scrolled / shifted after the keyboard closes
        const a = document.activeElement;
        if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
        if (!document.querySelector('dialog[open]')) window.scrollTo(0, y0);
        if (vv.offsetTop) window.scrollTo(0, window.scrollY);
      }, 80);
      was = open;
    };
    vv.addEventListener('resize', update); vv.addEventListener('scroll', update);
    document.addEventListener('focusout', () => setTimeout(update, 120));
  })();
  // Phone keyboard: once it has slid up, keep the box being typed in on screen.
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!(el.tagName === 'INPUT' && /^(text|search|tel|url|email|number|password)$/.test(el.type)) && el.tagName !== 'TEXTAREA') return;
    if (window.matchMedia(PHONE_Q).matches) setTimeout(() => {
      if (document.activeElement !== el) return;
      if (el.closest('dialog')) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }       // a sheet is lifted above the keyboard; its own body scrolls
      const vv = window.visualViewport, seen = vv ? vv.height : window.innerHeight;                         // the part of the screen the keyboard leaves
      const r = el.getBoundingClientRect(), want = r.top + r.height / 2 - seen / 2;
      if (r.bottom > seen - 8 || r.top < 8) window.scrollBy({ top: want, behavior: 'smooth' });
    }, 350);
  });
  if (!phone) revWatch();
  // Screen locked / another app in front: remember when we left. Coming back, only a long absence or a new day reloads the
  // whole book; anything newer from the computer is picked up by the (restarted) change watcher.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') { S.hiddenAt = Date.now(); return; }
    ping();
    const away = S.hiddenAt ? Date.now() - S.hiddenAt : 0;
    if (away > 30 * 60 * 1000 || (S.day && S.day !== nowLocal().slice(0, 10))) {
      // 1.73.3: not under the finger. Back from a long standby the person often taps at once (記一筆); the whole page being rebuilt in that moment
      // made the taps wait. The refresh waits until the screen has been left alone for a moment (at most 15 s), and never runs under a dialog.
      (async () => { await lsWaitQuiet(15000); if (!document.querySelector('dialog[open]') && document.visibilityState === 'visible') refresh().catch(() => {}); })();
    }
  });
  window.addEventListener('offline', () => { toast(remote ? '手機目前沒有網路，連不上你的電腦' : '目前沒有網路：記帳照常使用，資料先存在這台電腦，連線後自動同步'); if (S.st) updateSyncLine(S.st.sheets); });
  window.addEventListener('online', async () => {
    toast('網路已恢復');
    try { await api('POST', '/api/sheets/retry'); } catch { /* not configured */ }
    watchSync(); try { updateSyncLine(await api('GET', '/api/sheets')); } catch { /* ignore */ }
  });
  setInterval(async () => {
    if (document.visibilityState !== 'visible' || remote || phone) return;        // only the computer's own window shows this line
    try { updateSyncLine(await api('GET', '/api/sheets')); } catch { /* server closed */ }
  }, 8000);
})();

// 1.77.2 — a report over any days: 近 30 天, 近 90 天 or 自訂 (pie, bar and trend; the other charts keep their month / year)
const rSpanOk = (r) => ['pie', 'bar', 'trend'].includes(r.kind);
const rYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const rAdd = (iso, n) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() + n); return rYmd(d); };
function rSpanDays(n) { const to = rYmd(new Date()); return { from: rAdd(to, -(n - 1)), to }; }
function rSpanNamed(k, today = new Date()) {
  const y = today.getFullYear(), m = today.getMonth() + 1, d = today.getDate(), t = rYmd(today);
  const ago = (n) => { const x = new Date(y, m - 1, d); x.setDate(x.getDate() - n); return rYmd(x); };
  if (k === 'mtd') return { from: `${y}-${pad(m)}-01`, to: t };                                                                  // 本月到今天
  if (k === 'tm') return { from: `${y}-${pad(m)}-01`, to: rYmd(new Date(y, m, 0)) };                                            // 本月（整月）
  if (k === 'lmtd') { const a = new Date(y, m - 2, 1), last = new Date(y, m - 1, 0).getDate(); return { from: rYmd(a), to: rYmd(new Date(y, m - 2, Math.min(d, last))) }; }   // 上個月同期
  if (k === 'p30') return { from: ago(59), to: ago(30) };                                                                        // 再前 30 天
  if (k === 'lytd') { const last = new Date(y - 1, m, 0).getDate(); return { from: `${y - 1}-01-01`, to: `${y - 1}-${pad(m)}-${pad(Math.min(d, last))}` }; }   // 去年的今年到現在
  if (k === 'l7') return rSpanDays(7);
  if (k === 'l30') return rSpanDays(30);
  if (k === 'l90') return rSpanDays(90);
  if (k === 'lm') { const a = new Date(y, m - 2, 1), b = new Date(y, m - 1, 0); return { from: rYmd(a), to: rYmd(b) }; }       // 上個月
  if (k === 'ytd') return { from: `${y}-01-01`, to: t };                                                                         // 今年到現在
  if (k === 'ly') { const last = new Date(y - 1, m, 0).getDate(); return { from: `${y - 1}-${pad(m)}-01`, to: `${y - 1}-${pad(m)}-${pad(Math.min(d, last))}` }; }   // 去年同期: last year, this month up to the same day
  return null;
}
// 1.77.3: the quick ranges (names that show their dates where that helps)
const R_SPANS = [['l7', '近 7 天'], ['l30', '近 30 天'], ['l90', '近 90 天'], ['lm', () => { const s = rSpanNamed('lm'); return `上個月（${+s.from.slice(5, 7)} 月）`; }],
  ['ytd', '今年到現在'], ['ly', () => { const s = rSpanNamed('ly'); return `去年同期（${s.from.slice(0, 4)} ${+s.from.slice(5, 7)}/1–${+s.to.slice(8)}）`; }], ['custom', '自訂日期…']];
function rSpan(r) {
  if (!rSpanOk(r) || !r.span) return null;
  if (r.span !== 'custom') return rSpanNamed(r.span) || rSpanDays(30);
  return r.from && r.to ? { from: r.from, to: r.to } : rSpanDays(30);
}
// 1.77.3 — the report remembers its choices on this device (chart kind, grouping, period). "This month" / "this year" stay relative:
// opened next month it shows that month, not the one picked back then; a month picked on purpose stays that month.
const RP_KEEP = ['kind', 'group', 'span', 'from', 'to', 'cmpKind', 'cmpMode', 'shareKind', 'shareBy', 'bview', 'range', 'vsA', 'vsB'];
// 1.77.4: kept in the book too, so the computer and the phone open the report the same way (this device's copy is used when the book has none)
function rpSnap() {
  const r = S.rp, now = new Date(), o = {};
  RP_KEEP.forEach((k) => { if (r[k] !== undefined) o[k] = r[k]; });
  o.when = r.year === now.getFullYear() ? (r.month === now.getMonth() + 1 ? 'month' : !r.month ? 'year' : 'fixed') : 'fixed';
  if (o.when === 'fixed') { o.year = r.year; o.month = r.month; }
  return o;
}
let rpTimer = null;
function rpSave() {
  if (/[?&]shot=1/.test(location.search)) return;                     // an AI's picture (view_page) does not change what the person sees next time
  const o = rpSnap(), text = JSON.stringify(o);
  lsSet('pw_rp', text);
  const kept = S.st && S.st.prefs ? S.st.prefs.report_view : null;
  if (kept && JSON.stringify(kept) === text) return;                 // the book has it already
  clearTimeout(rpTimer);
  if (S.st && S.st.prefs) S.st.prefs.report_view = o;
  rpTimer = setTimeout(() => {
    api('PUT', '/api/settings', { report_view: o }).catch(() => {});    // best effort: a failed save only means the other device does not follow this time
  }, 600);
}
function rpLoad() {
  let o = S.st && S.st.prefs && S.st.prefs.report_view && typeof S.st.prefs.report_view === 'object' ? S.st.prefs.report_view : null;
  if (!o) { try { o = JSON.parse(lsGet('pw_rp') || 'null'); } catch { o = null; } }
  rpApply(o);
}
function rpApply(o) {
  if (!o || typeof o !== 'object') return;
  const r = S.rp, now = new Date();
  RP_KEEP.forEach((k) => { if (o[k] !== undefined && typeof o[k] === typeof (r[k] === undefined ? o[k] : r[k])) r[k] = o[k]; });
  if (o.when === 'year') { r.year = now.getFullYear(); r.month = 0; }
  else if (o.when === 'fixed' && Number.isInteger(o.year)) { r.year = o.year; r.month = Number.isInteger(o.month) ? o.month : 0; }
  if (r.span && !R_SPANS.some(([k]) => k === r.span)) r.span = '';
  if (S.st && S.st.years && S.st.years.length && !S.st.years.includes(r.year) && o.when === 'fixed') { r.year = now.getFullYear(); r.month = now.getMonth() + 1; }
}
function rSpanText(sp) {
  const y = String(new Date().getFullYear()), f = (v) => (v.slice(0, 4) === y ? v.slice(5) : v).replace(/-/g, '/');
  return `${f(sp.from)}–${f(sp.to)}`;
}
function rQuery(r) {
  const sp = rSpan(r);
  return sp ? `from=${sp.from}&to=${sp.to}` : `year=${r.year}${r.month ? '&month=' + r.month : ''}`;
}

// 1.77.5 — other pages remember their place for every device (kept in the book like the report): the 交易 filters and the 月曆's month.
// Taken on arriving at the page (not while you use it); saved quietly a moment after a change.
const VS_PAGES = { tx: 'transactions', cal: 'calendar' };
const TXF_DEFAULT = { q: '', type: '', account_id: '', tag: '', category: '', from: '', to: '', group: 'day', transfers: true };
function txfPick() { const o = {}; Object.keys(TXF_DEFAULT).forEach((k) => { o[k] = S.txf[k] == null ? TXF_DEFAULT[k] : (typeof TXF_DEFAULT[k] === 'string' ? String(S.txf[k]) : S.txf[k]); }); return o; }
const vsTimers = {};
function vsGet(page) { const v = S.st && S.st.prefs && S.st.prefs.view_state; return v && typeof v === 'object' && v[page] && typeof v[page] === 'object' ? v[page] : null; }
const viewOnly = () => /[?&]shot=1/.test(location.search);           // a picture an AI asked for (view_page) only looks: it never saves a place
function vsSave(page, v) {
  if (!S.st || !S.st.prefs || viewOnly()) return;
  const text = JSON.stringify(v), cur = vsGet(page);
  if (cur && JSON.stringify(cur) === text) return;
  if (!cur && page === 'tx' && text === JSON.stringify(TXF_DEFAULT)) return;          // nothing chosen yet: nothing to keep
  S.st.prefs.view_state = { ...(S.st.prefs.view_state || {}), [page]: v };
  clearTimeout(vsTimers[page]);
  vsTimers[page] = setTimeout(() => { api('PUT', '/api/settings', { view_state: { [page]: v } }).catch(() => {}); }, 600);
}

// 1.77.5 — 常用報表: a chart, a grouping and a period saved under a name (in the book: the computer and the phone share them), one tap away.
function rpName(r) {
  const kind = { pie: '圓餅圖', bar: '長條圖', trend: '收支趨勢', balance: '帳戶餘額', invest: '投資占比', compare: '月比月', vs: '兩段比較' }[r.kind] || r.kind;
  const grp = { category: '依類別', note: '依備註', tag: '依標籤' }[r.group] || '';
  let period = '';
  if (r.kind === 'vs') period = `${vsLabel(r.vsA)} vs ${vsLabel(r.vsB)}`;
  else if (rSpanOk(r) && r.span) { const f = R_SPANS.find(([k]) => k === r.span); period = r.span === 'custom' ? rSpanText(rSpan(r)) : f ? (typeof f[1] === 'function' ? f[1]().replace(/（.*$/, '') : f[1]) : ''; }
  else if (!['invest', 'balance'].includes(r.kind)) { const n = new Date(); period = r.year === n.getFullYear() ? (r.month === n.getMonth() + 1 ? '本月' : !r.month ? '今年' : `${r.month} 月`) : `${r.year}${r.month ? `-${pad(r.month)}` : ''}`; }
  return [kind, period, ['pie', 'bar', 'vs'].includes(r.kind) ? grp : ''].filter(Boolean).join('・').slice(0, 30);
}
function rpBookmarksBar(r) {
  const list = (S.st.prefs && S.st.prefs.report_bookmarks) || [];
  const cur = JSON.stringify(rpSnap());
  const put = async (items, msg) => {
    try { await api('PUT', '/api/settings', { report_bookmarks: items }); S.st.prefs.report_bookmarks = items; toast(msg); renderRoute(); } catch (e) { fail(e); }
  };
  const add = async () => {
    if (list.length >= 12) { toast('常用報表最多 12 個，先刪掉一個', true); return; }
    const m = { name: rpName(r) };
    openDialog({ title: '存成常用報表', body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
      h('label', { class: 'field' }, h('span', null, '名稱'), h('input', { name: 'bm-name', maxlength: 30, value: m.name, autocomplete: 'off', oninput: (e) => { m.name = e.target.value; } })),
      h('p', { class: 'hint' }, '會記住現在的圖表種類、分組和期間（「本月」「近 30 天」這類會跟著日期走）。電腦和手機都看得到。')),
      primary: { label: '儲存', run: async () => {
        const name = (m.name || '').trim();
        if (!name) throw new Error('請輸入名稱');
        await put([...list.filter((b) => b.name !== name), { name, view: rpSnap() }], `已存成常用報表：${name}`);
      } } });
  };
  const chips = list.map((b) => {
    const on = JSON.stringify(b.view) === cur;
    return h('span', { class: 'bm-chip' + (on ? ' on' : '') },
      h('button', { class: 'bm-go', type: 'button', 'aria-pressed': String(on), title: '切換到這個報表', onclick: () => { rpApply(b.view); renderRoute(); } }, b.name),
      h('button', { class: 'bm-x', type: 'button', 'aria-label': `刪除常用報表「${b.name}」`, title: '刪除', onclick: async () => {
        if (await confirmBox({ title: `刪除「${b.name}」？`, message: '只刪掉這個捷徑，資料不受影響。', confirmLabel: '刪除', danger: true })) put(list.filter((x) => x !== b), `已刪除「${b.name}」`);
      } }, '×'));
  });
  return h('div', { class: 'bm-bar', role: 'group', 'aria-label': '常用報表' },
    list.length ? h('span', { class: 'muted bm-label' }, '常用：') : null, ...chips,
    h('button', { class: 'btn sm ghost bm-add', type: 'button', id: 'bm-add', onclick: add }, list.length ? '＋ 存目前的' : '＋ 存成常用報表'));
}

// 1.77.5 — 兩段比較: two periods side by side (default 本月到今天 vs 去年同期), a pie each in the same colours, and a table of what each item
// took in both and the difference. A row (or a slice) opens that item's entries in the first period.
const VS_SPANS = [['mtd', '本月到今天'], ['lmtd', '上個月同期'], ['ly', '去年同期'], ['tm', '本月（整月）'], ['lm', '上個月'], ['l30', '近 30 天'], ['p30', '再前 30 天'],
  ['ytd', '今年到現在'], ['lytd', '去年的今年到現在'], ['month', '選月份…'], ['year', '選年份…'], ['custom', '自訂日期…']];
const vsYm = (sd) => (/^\d{4}-\d{2}$/.test((sd || {}).ym || '') ? sd.ym.split('-').map(Number) : null);
const vsY = (sd) => (/^\d{4}$/.test(String((sd || {}).y || '')) ? Number(sd.y) : null);
function vsRange(side) {
  const sd = side || {};
  if (sd.span === 'custom' && sd.from && sd.to) return { from: sd.from <= sd.to ? sd.from : sd.to, to: sd.from <= sd.to ? sd.to : sd.from };
  if (sd.span === 'month' && vsYm(sd)) { const [y, m] = vsYm(sd); return { from: `${y}-${pad(m)}-01`, to: rYmd(new Date(y, m, 0)) }; }     // 1.77.6: a whole month you pick
  if (sd.span === 'year' && vsY(sd)) return { from: `${vsY(sd)}-01-01`, to: `${vsY(sd)}-12-31` };                                         // 1.77.6: a whole year
  return rSpanNamed(sd.span && !['custom', 'month', 'year'].includes(sd.span) ? sd.span : 'mtd') || rSpanNamed('mtd');
}
function vsLabel(side) {
  const sd = side || {};
  if (sd.span === 'month' && vsYm(sd)) return `${vsYm(sd)[0]}年${vsYm(sd)[1]}月`;
  if (sd.span === 'year' && vsY(sd)) return `${vsY(sd)}年`;
  const f = VS_SPANS.find(([k]) => k === sd.span); return sd.span === 'custom' ? rSpanText(vsRange(sd)) : f && !['month', 'year'].includes(sd.span) ? f[1] : '本月到今天';
}
// 1.77.6: what a newly picked month or year starts at — 比較 this month (this year); 對照 the same month a year before the other side
function vsDefault(r, key, span) {
  const now = new Date(), other = r[key === 'vsA' ? 'vsB' : 'vsA'] || {};
  if (span === 'month') {
    const o = other.span === 'month' && vsYm(other);
    if (key === 'vsA') return { ym: `${now.getFullYear()}-${pad(now.getMonth() + 1)}` };
    return { ym: o ? `${o[0] - 1}-${pad(o[1])}` : `${now.getFullYear() - 1}-${pad(now.getMonth() + 1)}` };
  }
  const o = other.span === 'year' && vsY(other);
  return { y: String(key === 'vsA' ? now.getFullYear() : (o ? o - 1 : now.getFullYear() - 1)) };
}
function vsYears(extra) {
  const ys = new Set([...(S.st.years || []), new Date().getFullYear(), new Date().getFullYear() - 1, ...extra.filter(Boolean)]);
  return [...ys].sort((a, b) => b - a);
}
function vsControls(r) {
  const one = (key, title) => {
    const sd = r[key] || (r[key] = { span: key === 'vsA' ? 'mtd' : 'ly' });
    const rg = vsRange(sd);
    let pick;
    if (sd.span === 'month') {
      const [y, m] = vsYm(sd) || [new Date().getFullYear(), new Date().getMonth() + 1];
      const go = (yy, mm) => { const d = new Date(yy, mm - 1, 1); sd.ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; renderRoute(); };
      pick = h('div', { class: 'vs-month' },
        h('button', { class: 'btn sm vs-step', type: 'button', 'aria-label': '前一個月', title: '前一個月', onclick: () => go(y, m - 1) }, '‹'),
        h('select', { name: `${key}-y`, 'aria-label': `${title}的年`, onchange: (e) => go(+e.target.value, m) }, vsYears([y]).map((v) => h('option', { value: v, selected: v === y }, `${v} 年`))),
        h('select', { name: `${key}-m`, 'aria-label': `${title}的月`, onchange: (e) => go(y, +e.target.value) }, Array.from({ length: 12 }, (_, i) => h('option', { value: i + 1, selected: i + 1 === m }, `${i + 1} 月`))),
        h('button', { class: 'btn sm vs-step', type: 'button', 'aria-label': '下一個月', title: '下一個月', onclick: () => go(y, m + 1) }, '›'));
    } else if (sd.span === 'year') {
      const y = vsY(sd) || new Date().getFullYear();
      const go = (yy) => { sd.y = String(yy); renderRoute(); };
      pick = h('div', { class: 'vs-month' },
        h('button', { class: 'btn sm vs-step', type: 'button', 'aria-label': '前一年', title: '前一年', onclick: () => go(y - 1) }, '‹'),
        h('select', { name: `${key}-y`, 'aria-label': `${title}的年`, onchange: (e) => go(+e.target.value) }, vsYears([y]).map((v) => h('option', { value: v, selected: v === y }, `${v} 年`))),
        h('button', { class: 'btn sm vs-step', type: 'button', 'aria-label': '下一年', title: '下一年', onclick: () => go(y + 1) }, '›'));
    }
    return h('div', { class: 'vs-side' },
      h('label', { class: 'field' }, h('span', null, title), h('select', { name: `${key}-span`, onchange: (e) => {
        sd.span = e.target.value;
        if (sd.span === 'custom' && !(sd.from && sd.to)) Object.assign(sd, vsRange({ span: key === 'vsA' ? 'mtd' : 'ly' }));
        if (sd.span === 'month' && !vsYm(sd)) Object.assign(sd, vsDefault(r, key, 'month'));
        if (sd.span === 'year' && !vsY(sd)) Object.assign(sd, vsDefault(r, key, 'year'));
        renderRoute(); } }, VS_SPANS.map(([k, l]) => h('option', { value: k, selected: sd.span === k }, l)))),
      pick ? [pick, h('span', { class: 'hint vs-dates' }, rSpanText(rg))] : sd.span === 'custom' ? [
        h('label', { class: 'field' }, h('span', null, '從'), h('input', { type: 'date', name: `${key}-from`, value: sd.from, onchange: (e) => { if (e.target.value) { sd.from = e.target.value; renderRoute(); } } })),
        h('label', { class: 'field' }, h('span', null, '到'), h('input', { type: 'date', name: `${key}-to`, value: sd.to, onchange: (e) => { if (e.target.value) { sd.to = e.target.value; renderRoute(); } } }))]
        : h('span', { class: 'hint vs-dates' }, rSpanText(rg)));
  };
  return [h('div', { class: 'vs-pick' }, one('vsA', '比較'), h('span', { class: 'vs-vs', 'aria-hidden': 'true' }, 'vs'), one('vsB', '對照'))];
}
async function drawVs(out, r) {
  const A = vsRange(r.vsA), B = vsRange(r.vsB), kind = r.cmpKind === 'income' ? 'income' : 'expense', word = kind === 'income' ? '收入' : '支出';
  const q = (x) => api('GET', `/api/reports/breakdown?from=${x.from}&to=${x.to}&group_by=${r.group}&max=30`);
  const [da, db] = await Promise.all([q(A), q(B)]);
  const base = da.base, pa = da[kind], pb = db[kind];
  const rows = {};
  pa.groups.forEach((g) => { rows[g.label] = { label: g.label, a: g.total, b: 0, ga: g }; });
  pb.groups.forEach((g) => { (rows[g.label] = rows[g.label] || { label: g.label, a: 0, b: 0, ga: null }).b = g.total; });
  const list = Object.values(rows).sort((x, y) => Math.max(y.a, y.b) - Math.max(x.a, x.b));
  const color = {};
  list.forEach((x, i) => { color[x.label] = groupColor(x.label, r.group === 'category', i); });
  const diff = pa.total - pb.total, pct = pb.total ? diff / pb.total * 100 : null;
  const bad = kind === 'expense' ? diff > 0 : diff < 0;
  out.append(h('p', { class: 'vs-sum' }, h('b', null, vsLabel(r.vsA)), `比${vsLabel(r.vsB)}`,
    diff === 0 ? '一樣' : [`${kind === 'expense' ? (diff > 0 ? '多花' : '少花') : (diff > 0 ? '多收' : '少收')} `, h('b', { class: 'num ' + (bad ? 'neg' : 'pos') }, num(Math.abs(diff), base)),
      pct == null ? '' : `（${diff > 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%）`]));
  const pieBox = (title, rg, part, side) => {
    const cv = h('canvas', { role: 'img', 'aria-label': `${title}${word}圓餅圖` });
    const box = h('div', { class: 'chart-box vs-box' }, h('h2', null, h('span', null, title),
      h('span', { class: 'total ' + (kind === 'expense' ? 'neg' : 'pos') }, num(part.total, base), h('span', { class: 'ccy' }, base))),
      h('p', { class: 'hint vs-when' }, rSpanText(rg)),
      part.groups.length ? h('div', { class: 'chart-wrap vs-wrap' }, cv) : h('div', { class: 'empty' }, `這段期間沒有${word}紀錄`));
    return { box, cv, part, side };
  };
  const left = pieBox(vsLabel(r.vsA), A, pa, 'A'), right = pieBox(vsLabel(r.vsB), B, pb, 'B');
  out.append(h('div', { class: 'vs-grid' }, left.box, right.box));
  // 1.77.6: one card with both periods — a switch on top, starting on the side tapped; 「比…」 is against the other period
  const open = (label, side) => {
    const x = rows[label] || { label, a: 0, b: 0 }, ga = pa.groups.find((g) => g.label === label), gb = pb.groups.find((g) => g.label === label);
    const per = (k) => {
      const isA = k === 'A', rg = isA ? A : B, part = isA ? pa : pb, g = (isA ? ga : gb) || { label, total: 0 };
      return { key: k, name: vsLabel(isA ? r.vsA : r.vsB), from: rg.from, to: rg.to, year: Number(rg.from.slice(0, 4)), members: g.members || null,
        share: g.total / (part.total || 1), other: { name: vsLabel(isA ? r.vsB : r.vsA), total: isA ? x.b : x.a } };
    };
    const first = side || (x.a || !x.b ? 'A' : 'B');
    const p0 = per(first);
    openReportDetail({ label, total: first === 'A' ? x.a : x.b, members: p0.members }, { kind, title: word, year: p0.year, month: 0, from: p0.from, to: p0.to, group_by: r.group, base,
      color: color[label], share: p0.share, hidden: null, toggle: null, periods: [per('A'), per('B')], period: first, vs: p0.other });
  };
  for (const s of [left, right]) {
    if (!s.part.groups.length) continue;
    mkChart(s.cv, { type: 'doughnut', data: { labels: s.part.groups.map((g) => g.label), datasets: [{ data: s.part.groups.map((g) => g.total), backgroundColor: s.part.groups.map((g) => color[g.label]), borderColor: css('--surface'), borderWidth: 2 }] },
      options: { maintainAspectRatio: false, cutout: '55%', onClick: (evt, els) => { if (els && els[0]) open(s.part.groups[els[0].index].label, s.side); },
        plugins: { legend: { display: false }, tooltip: groupTooltip(s.part.groups, base, s.part.total) } } });
  }
  const sign = (v) => (v > 0 ? '▲ ' : v < 0 ? '▼ ' : '');
  const tone = (v) => (v === 0 ? '' : (kind === 'expense' ? (v > 0 ? 'neg' : 'pos') : (v > 0 ? 'pos' : 'neg')));
  const look = (label) => (r.group === 'category' && label !== '其他' ? (label === '轉帳' ? typeChip('transfer') : catChip(label, 'sm')) : null);
  out.append(h('div', { class: 'chart-box vs-table-box' }, h('h2', null, `每一項的${word}`),
    h('div', { class: 'vs-table', role: 'table', 'aria-label': `兩段${word}比較` },
      h('div', { class: 'vs-row vs-head', role: 'row' }, h('span', { role: 'columnheader' }, RD_GROUP[r.group] || '項目'), h('span', { role: 'columnheader', class: 'num' }, vsLabel(r.vsA)),
        h('span', { role: 'columnheader', class: 'num' }, vsLabel(r.vsB)), h('span', { role: 'columnheader', class: 'num' }, '差額')),
      ...list.map((x) => {
        const d = x.a - x.b, p = x.b ? d / x.b * 100 : null;
        return h('button', { class: 'vs-row', type: 'button', role: 'row', title: `看「${x.label}」兩段期間的明細`, onclick: () => open(x.label) },
          h('span', { class: 'vs-name', role: 'cell' }, h('i', { class: 'lg-dot', style: `background:${color[x.label]}` }), look(x.label), h('span', null, x.label)),
          h('span', { class: 'num', role: 'cell' }, num(x.a, base)), h('span', { class: 'num muted', role: 'cell' }, num(x.b, base)),
          h('span', { class: 'num vs-d ' + tone(d), role: 'cell' }, `${sign(d)}${num(Math.abs(d), base)}`, h('small', null, p == null ? (x.a ? ' 新的' : '') : ` ${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(Math.round(p))}%`)));
      }),
      h('div', { class: 'vs-row vs-foot', role: 'row' }, h('span', { role: 'cell' }, '合計'), h('span', { class: 'num', role: 'cell' }, num(pa.total, base)), h('span', { class: 'num muted', role: 'cell' }, num(pb.total, base)),
        h('span', { class: 'num vs-d ' + tone(diff), role: 'cell' }, `${sign(diff)}${num(Math.abs(diff), base)}`)))));
  const miss = [...new Set([...(da.missing_rates || []), ...(db.missing_rates || [])])];
  if (miss.length) out.prepend(h('div', { class: 'banner' }, `缺少 ${miss.join('、')} 的匯率，這些帳戶沒有算進圖表。`));
}
