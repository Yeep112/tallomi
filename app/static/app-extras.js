/* Tallomi: undo, tags, receipt photos and multi-select on the transactions page.
   Loaded after app.js; uses its globals (h, api, S, toast, fail, openDialog, confirmBox, afterChange, catField, num ...). */
'use strict';

const MAX_PHOTOS = 4;
const PHOTO_LIMIT = 300000;        // bytes after shrinking; the server refuses anything above 400 000

// ------------------------------------------------------------------------- undo
// A toast button that puts a deleted entry (or a whole batch) back. The server keeps it for about a minute.
function undoAction(token) {
  if (!token) return null;
  return { label: '復原', run: async () => { await api('POST', '/api/undo', { token }); await afterChange('已復原'); } };
}

// ------------------------------------------------------------------------- tags
const splitTags = (text) => String(text || '').split(/[\s,，、;；]+/).map((x) => x.replace(/^#+/, '')).filter(Boolean);

// Tag input: type them (space or comma between), or tap one of the tags used before.
function tagField(m, redraw) {
  const input = h('input', { name: 'tags', autocomplete: 'off', autocapitalize: 'off', maxlength: 160, placeholder: '例如 日本旅行', value: m.tags || '', 'aria-label': '標籤' });
  const pick = h('div', { class: 'tag-pick' });
  const paint = () => {
    const have = new Set(splitTags(input.value).map((x) => x.toLowerCase()));
    pick.replaceChildren(...(S.st.tag_list || []).slice(0, 8).map((t) => {
      const on = have.has(t.tag.toLowerCase());
      return h('button', { type: 'button', class: 'tag-chip' + (on ? ' on' : ''), 'aria-pressed': String(on), title: `${t.count} 筆`, onclick: () => {
        const cur = splitTags(input.value);
        const next = on ? cur.filter((x) => x.toLowerCase() !== t.tag.toLowerCase()) : [...cur, t.tag];
        input.value = next.join(' '); m.tags = input.value; paint();
      } }, '#' + t.tag);
    }));
  };
  input.addEventListener('input', () => { m.tags = input.value; paint(); });
  paint();
  // In the entry bar only: keep these tags on every new entry until ended (a trip, say).
  const pinBtn = redraw && !pinnedTags() ? h('button', { class: 'btn sm ghost tag-pin', type: 'button', title: '之後每一筆都自動帶上這些標籤，直到你按「結束」', onclick: () => {
    const t = splitTags(input.value).join(' ');
    if (!t) { toast('先輸入一個標籤，例如 日本旅行', true); input.focus(); return; }
    setPinnedTags(t); toast(`目前標籤：${splitTags(t).map((x) => '#' + x).join(' ')}，之後每一筆都會自動帶上`);
  } }, '📌 每筆都帶上') : null;
  return h('label', { class: 'field grow tag-field' }, h('span', null, '標籤'), input, pick, pinBtn);
}

// Little #tag buttons under a transaction's note; tapping one shows only that tag.
function showTag(tag) {
  S.txf.tag = tag;
  if (currentRoute() === 'transactions') renderRoute(); else location.hash = '#/transactions';
}
function tagChips(t) {
  if (!t.tags || !t.tags.length) return null;
  return h('span', { class: 'tx-tags' }, t.tags.map((g) => h('button', { type: 'button', class: 'tag-chip sm', title: `只看「${g}」`, onclick: () => showTag(g) }, '#' + g)));
}

// ------------------------------------------------------------------ receipt photos
// A photo is shrunk here, in the browser (longest side 1280 px, JPEG, under ~300 KB), so the book stays small.
async function shrinkImage(file, limit = PHOTO_LIMIT) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error('這張圖片打不開。若是 HEIC 格式，請改拍「最相容」的 JPG，或換一張 JPG／PNG'));
      i.src = url;
    });
    const nw = img.naturalWidth, nh = img.naturalHeight;
    if (!nw || !nh) throw new Error('這張圖片打不開');
    for (const side of [1280, 1024, 800, 640, 480]) {
      for (const q of [0.8, 0.65, 0.5]) {
        const k = Math.min(1, side / Math.max(nw, nh));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(nw * k)); c.height = Math.max(1, Math.round(nh * k));
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q));
        if (blob && blob.size <= limit) return blob;
      }
    }
    throw new Error('這張圖片太大，壓不到夠小，請換一張');
  } finally { URL.revokeObjectURL(url); }
}

// m.photos = new photos waiting to be saved; m.receipts = ids already stored (edit dialog); m.dropped = stored ones to delete on save.
function photoField(m) {
  m.photos = m.photos || []; m.receipts = m.receipts || []; m.dropped = m.dropped || [];
  const box = h('div', { class: 'ph-row' });
  const add = h('button', { class: 'btn sm', type: 'button', onclick: () => input.click() }, '＋ 收據照片');
  const note = h('span', { class: 'hint' });
  const total = () => m.receipts.length + m.photos.length;
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, 'aria-label': '選擇收據照片', onchange: async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    for (const f of files) {
      if (total() >= MAX_PHOTOS) { toast(`每筆交易最多 ${MAX_PHOTOS} 張照片`, true); break; }
      try { const blob = await shrinkImage(f); m.photos.push({ blob, url: URL.createObjectURL(blob) }); paint(); } catch (err) { fail(err); }
    }
  } });
  const thumb = (src, label, remove) => h('div', { class: 'ph' }, h('img', { src, alt: label }),
    h('button', { class: 'ph-x', type: 'button', 'aria-label': `移除${label}`, title: '移除', onclick: remove }, '×'));
  function paint() {
    box.replaceChildren(
      ...m.receipts.map((id) => thumb(`/api/receipts/${id}`, '已存的收據', () => { m.receipts = m.receipts.filter((x) => x !== id); m.dropped.push(id); paint(); })),
      ...m.photos.map((p, i) => thumb(p.url, '新照片', () => { URL.revokeObjectURL(p.url); m.photos.splice(i, 1); paint(); })));
    add.disabled = total() >= MAX_PHOTOS;
    add.textContent = total() ? `＋ 再加一張（${total()}/${MAX_PHOTOS}）` : '＋ 收據照片';
    note.textContent = total() ? `${total()} / ${MAX_PHOTOS} 張，按「記下」或「儲存修改」後才會存進帳本` : `每張會自動縮小（約 300 KB 以內），最多 ${MAX_PHOTOS} 張`;
  }
  paint();
  return h('div', { class: 'field grow photo-field' }, h('span', null, '收據照片'), h('div', { class: 'ph-ctl' }, add, note), box, input);
}

// Upload what photoField collected. Returns how many failed so the caller can say so.
async function uploadPhotos(txId, m) {
  let failed = 0;
  for (const p of (m.photos || [])) {
    try { await api('POST', `/api/transactions/${txId}/receipts`, p.blob, true); } catch { failed += 1; }
    URL.revokeObjectURL(p.url);
  }
  m.photos = [];
  return failed;
}
async function dropReceipts(m) {
  for (const id of (m.dropped || [])) { try { await api('DELETE', `/api/receipts/${id}`); } catch { /* already gone */ } }
  m.dropped = [];
}
function forgetPhotos(m) { (m.photos || []).forEach((p) => URL.revokeObjectURL(p.url)); m.photos = []; m.receipts = []; m.dropped = []; }

function openReceiptViewer(t) {
  openDialog({
    title: `收據照片（${t.receipts.length}）`, wide: true,
    // 1.81.2: on the 用戶版 (the phone site) a new tab has no program to answer it — the picture opens full size right here instead
    body: h('div', { class: 'rc-view' }, t.receipts.map((id) => h('a', { href: `/api/receipts/${id}`, target: '_blank', rel: 'noopener', title: '用新分頁開啟原圖',
      onclick: (e) => { if (!window.__phoneReady) return; e.preventDefault(); const im = e.currentTarget.querySelector('img'); im.classList.toggle('rc-full'); } },
      h('img', { src: `/api/receipts/${id}`, alt: '收據' })))),
  });
}
function receiptMark(t) {
  if (!t.receipts || !t.receipts.length) return null;
  return h('button', { type: 'button', class: 'rc-mark', title: `${t.receipts.length} 張收據照片`, 'aria-label': `看 ${t.receipts.length} 張收據照片`, onclick: () => openReceiptViewer(t) }, `📎${t.receipts.length > 1 ? t.receipts.length : ''}`);
}

// ------------------------------------------------------------------ multi-select
function resetSelection() { S.sel = new Set(); }      // S.selMode / S.sel start out in app.js

async function bulkDo(action, extra, doneText, ids = [...S.sel]) {
  const r = await api('POST', '/api/transactions/bulk', { ids, action, ...extra });
  S.sel = new Set();
  const skip = r.skipped ? `；略過 ${r.skipped} 筆（股票交易、轉帳或不適用的類型）` : '';
  await afterChange(`${doneText(r.changed)}${skip}`, r.changed ? undoAction(r.undo) : null);
}

// `ids`: the entries to change (the ticked ones unless the keyboard asks for one particular line); `then` runs once the list is drawn again.
function bulkCategory(ids = [...S.sel], then = null) {
  const m = { type: 'all', category: '' };
  openDialog({
    title: ids.length === 1 ? '移到別的類別' : `改 ${ids.length} 筆的類別`, body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, catField(m),
      h('p', { class: 'hint' }, '只有收入與支出會改；轉帳、調整與股票交易會略過。輸入新名稱就會建立新類別。')),
    primary: { label: '改類別', run: async () => {
      const c = (m.category || '').trim();
      if (!c) throw new Error('請輸入或選擇一個類別');
      await bulkDo('category', { category: c }, (n) => `已把 ${n} 筆改成「${c}」，可以復原`, ids);
      if (then) then();
    } },
  });
}
function bulkTag(remove) {
  const m = { tags: '' };
  const f = tagField(m);
  openDialog({
    title: `${remove ? '移除' : '加上'}標籤（${S.sel.size} 筆）`, body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, f,
      h('p', { class: 'hint' }, remove ? '這些交易如果有這個標籤，就會拿掉。一次處理一個標籤。' : '原本的標籤會保留，只多加這一個。一次加一個標籤。')),
    primary: { label: remove ? '移除標籤' : '加上標籤', run: async () => {
      const tags = splitTags(m.tags);
      if (tags.length !== 1) throw new Error('請輸入一個標籤（要處理多個，請分次進行）');
      await bulkDo(remove ? 'tag_remove' : 'tag_add', { tag: tags[0] }, (n) => `已${remove ? '移除' : '加上'}「#${tags[0]}」：${n} 筆，可以復原`);
    } },
  });
}
async function bulkDelete() {
  const n = S.sel.size;
  const ok = await confirmBox({ title: `刪除 ${n} 筆交易？`, message: h('p', null, `帳戶餘額會立刻重新計算。如果其中有代墊，已記下的收款（朋友還的錢）會一起刪除。刪除後約一分鐘內可以按「復原」救回來。`), confirmLabel: `刪除 ${n} 筆`, danger: true });
  if (!ok) return;
  try { await bulkDo('delete', {}, (c) => `已刪除 ${c} 筆`); } catch (e) { fail(e); }
}

// A short transaction list (the calendar's day, the overview's recent entries) with tick boxes and the same "已勾選 N 筆" bar as the 交易 page.
function pickableList(items) {
  const here = new Set(items.map((t) => t.id));
  S.sel = new Set([...S.sel].filter((id) => here.has(id)));                    // anything ticked on another page or day is not part of this list
  const bar = h('div'), tbl = h('div'), box = h('div', null, bar, tbl);
  const paintBar = () => bar.replaceChildren(...(S.sel.size ? [selectionBar(items, (full) => { if (full) paintTable(); else paintBar(); })] : []));
  const paintTable = () => { tbl.replaceChildren(txTable(items, false, null, { changed: paintBar })); paintBar(); };
  paintTable();
  return box;
}

// The bar that appears above the list while selecting.
function selectionBar(items, repaint) {
  const n = S.sel.size;
  const allOn = items.length > 0 && items.every((t) => S.sel.has(t.id));
  const act = (label, fn, cls = '') => h('button', { class: 'btn sm ' + cls, type: 'button', disabled: !n, onclick: fn }, label);
  return h('div', { class: 'sel-bar', role: 'toolbar', 'aria-label': '多筆操作' },
    h('b', { class: 'sel-n' }, `已勾選 ${n} 筆`),
    h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { if (allOn) items.forEach((t) => S.sel.delete(t.id)); else items.forEach((t) => S.sel.add(t.id)); repaint(true); } }, allOn ? '取消全選' : `全選目前列出的 ${items.length} 筆`),
    act('改類別', () => bulkCategory()), act('加標籤', () => bulkTag(false)), act('移除標籤', () => bulkTag(true)),
    act('刪除', () => bulkDelete(), 'danger'),
    h('button', { class: 'btn sm ghost sel-end', type: 'button', onclick: () => { resetSelection(); repaint(true); } }, '取消勾選'));
}

// Settings: how much the receipt photos take up (they are inside every backup too).
function receiptNote() {
  const r = S.st.receipt_stats || { count: 0, bytes: 0 };
  if (!r.count) return '收據照片：還沒有。在記帳或編輯時按「＋ 收據照片」可以附上，每張會自動縮小到約 300 KB 以內。';
  return `收據照片：${r.count} 張，約 ${(r.bytes / 1048576).toFixed(1)} MB（照片存在帳本裡，備份也會包含）。`;
}

// Settings: start Tallomi by itself (quietly, tray icon only) when you sign in to Windows.
async function loadAutostart(box) {
  const st = await api('GET', '/api/autostart');
  if (!st.supported) { box.remove(); return; }
  const paint = (s) => {
    const cb = h('input', { type: 'checkbox', checked: s.enabled, onchange: async (e) => {
      const want = e.target.checked;
      try {
        const r = await api('PUT', '/api/autostart', { enabled: want });
        paint(r); toast(want ? '已設定：登入 Windows 時會自動在背景啟動' : '已取消開機自動啟動');
      } catch (err) { e.target.checked = !want; fail(err); }
    } });
    box.replaceChildren(...[
      h('label', { class: 'tally-toggle' }, cb, h('span', null, '登入 Windows 時自動在背景啟動 Tallomi（沒有視窗，只有右下角的圖示）')),
      h('p', { class: 'hint', style: 'margin:4px 0 0' }, '這樣手機同步、匯率與股價更新、每日自動備份不必先開程式也會運作。要看帳本時，點圖示或用桌面捷徑開啟視窗。'),
      s.enabled && s.disabled_by_windows ? h('p', { class: 'hint bad', style: 'margin:4px 0 0' }, 'Windows 的「工作管理員 → 啟動應用程式」把 Tallomi 設成已停用，所以實際上不會啟動。重新勾選一次這個選項，或到工作管理員改成「已啟用」。') : null,
      s.enabled ? h('p', { class: 'hint', style: 'margin:4px 0 0' }, s.last_start ? '上次在背景啟動：' + s.last_start + '（重新開機後，這裡的時間應該會更新成開機後不久。）' : '還沒有在背景啟動過。登出再登入（或重新開機）一次之後，這裡會顯示啟動時間；如果仍然沒有，請把 %APPDATA%\\Pennyworth\\pennyworth.log 與 launch.log 給我看。') : null,
      s.enabled && !s.up_to_date ? h('p', { class: 'hint', style: 'margin:4px 0 0' }, '登錄的啟動路徑和目前這份程式不同，下次啟動時會自動更新。') : null].filter(Boolean));
  };
  paint(st);
}

// ---- a new entry is written down before it is sent (1.66.0)
// Tapping 記下 while the program is still waking up (a phone) or while the computer is slow to answer leaves the entry waiting for an answer for a few
// seconds. If the page is closed or thrown out of memory in that time the entry used to be gone. Now it waits in a short list in the browser until the answer
// has come, and a start-up that finds one left over sends it again. Every entry carries a client_id, so one that did arrive the first time is never recorded twice.
// A refusal (an amount of 0, a missing account...) or a computer that cannot be reached is answered to the person as before and the entry is not kept:
// they know it was not recorded, so nothing may appear later on its own.
const OUTBOX = 'pw_outbox', outboxLive = new Set();
const OUTBOX_BG = new Set();                                  // 1.79.3: entries saved without waiting (recordEntry): kept and sent again until they arrive
function outboxList() {
  try { const v = JSON.parse(localStorage.getItem(OUTBOX) || '[]'); return Array.isArray(v) ? v.filter((e) => e && e.body && e.body.client_id && Date.now() - (e.at || 0) < 7 * 86400000) : []; } catch { return []; }
}
function outboxSave(list) { try { if (list.length) localStorage.setItem(OUTBOX, JSON.stringify(list.slice(-50))); else localStorage.removeItem(OUTBOX); } catch { /* storage full or blocked: the entry is still sent, just not kept */ } outboxPaint(); }
// 1.79.3: "同步中 2 筆" at the bottom of the screen while entries saved without waiting are on their way (tap: send now)
function outboxPaint() {
  const waiting = outboxList().filter((e) => OUTBOX_BG.has(e.body.client_id) || !outboxLive.has(e.body.client_id)).length;
  let pill = document.getElementById('outbox-pill');
  if (!waiting) { if (pill) pill.remove(); return; }
  if (!pill) {
    pill = h('button', { type: 'button', id: 'outbox-pill', class: 'outbox-pill', onclick: () => { toast('這些記帳已存在手機，正在送到電腦；連上後會自動送出。'); outboxFlush().catch(() => {}); } });
    document.body.appendChild(pill);
  }
  pill.textContent = `⟳ 同步中 ${waiting} 筆`;
}
function outboxRetry() { if (document.visibilityState === 'visible' && navigator.onLine !== false && outboxList().some((e) => !outboxLive.has(e.body.client_id))) outboxFlush().catch(() => {}); }
window.addEventListener('online', () => setTimeout(outboxRetry, 1500));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(outboxRetry, 2000); });
setInterval(outboxRetry, 20000);
function outboxKeep(body) {
  if (!body.client_id) body.client_id = newClientId();
  if (!body.time) body.time = nowLocal().slice(0, 16);                           // the moment it was tapped, not the moment it arrives
  const e = { at: Date.now(), body };
  outboxLive.add(body.client_id);
  outboxSave(outboxList().concat([e]));
  return e;
}
function outboxDone(e) { outboxLive.delete(e.body.client_id); outboxSave(outboxList().filter((x) => x.body.client_id !== e.body.client_id)); }
async function outboxFlush() {
  const left = outboxList().filter((e) => !outboxLive.has(e.body.client_id));
  let n = 0;
  for (const e of left) {
    outboxLive.add(e.body.client_id);
    try { const r = await apiRoute('POST', '/api/transactions', e.body); if (!r || !r.duplicate) n += 1; OUTBOX_BG.delete(e.body.client_id); outboxDone(e); }
    catch (err) { outboxLive.delete(e.body.client_id); if (err && err.network) break; OUTBOX_BG.delete(e.body.client_id); outboxDone(e); toast(`有一筆同步中的記帳沒有記成：${(err && err.message) || err}`, true); }
  }
  outboxPaint();
  if (n) { toast(`同步完成：補記了 ${n} 筆還沒送到電腦的記帳`); try { await refresh(); } catch { /* the next action says what is wrong */ } }
}

// ------------------------------------------------------------------ 1.77.1 — a report slice's entries
// Opened from a row of the list under a pie / bar (or the slice itself): the item's total, share and count, a few numbers, the months
// (or years) before as small bars, the entries themselves (tap one to edit it), and: hide it on the chart, leave the category out of the
// reports, or see everything on the 交易 page.
const RD_GROUP = { category: '類別', note: '備註', tag: '標籤' };
const rdRound = (v) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 100) / 100);
function rdPeriod(ctx) { return ctx.from ? rSpanText({ from: ctx.from, to: ctx.to }) : ctx.month ? `${ctx.year}-${pad(ctx.month)}` : `${ctx.year}`; }
function rdRange(ctx) {
  if (ctx.from) return [ctx.from, ctx.to];
  if (ctx.month) return [`${ctx.year}-${pad(ctx.month)}-01`, `${ctx.year}-${pad(ctx.month)}-${pad(new Date(ctx.year, ctx.month, 0).getDate())}`];
  return [`${ctx.year}-01-01`, `${ctx.year}-12-31`];
}
function rdQuery(g, ctx, members) {
  const qs = new URLSearchParams({ year: ctx.year, group_by: ctx.group_by, kind: ctx.kind, label: g.label });
  if (ctx.month) qs.set('month', ctx.month);
  if (ctx.from) { qs.set('from', ctx.from); qs.set('to', ctx.to); }
  (members || g.members || []).forEach((m) => qs.append('member', m));
  return qs;
}
// 1.77.7: a redraw skips the parts that are not there (they used to show up as the word "null")
function rdFill(el, parts) { el.replaceChildren(...parts.filter((x) => x != null && x !== false)); }
async function openReportDetail(g, ctx, members = null) {
  let qs = rdQuery(g, ctx, members);
  let d;
  try { d = await api('GET', `/api/reports/detail?${qs}`); } catch (e) { fail(e); return; }
  // 1.77.6: 兩段比較 opens one card for both periods — a switch on top
  let cur = ctx, curG = g;
  // 1.77.7: the small bars stay as they were first drawn; tapping one shows that month (year, stretch) in the same card
  let bars = { series: d.series, at: null }, home = null;
  const opt = () => ({ series: bars.series, at: bars.at, pick });
  const sw = ctx.periods ? h('div', { class: 'seg rd-periods', role: 'group', 'aria-label': '看哪一段期間' }) : null;
  const body = h('div', { class: 'rd-body' }, ...rdParts(d, g, ctx, members, opt()));
  const box = h('div', { class: 'rd' }, sw, body);
  const paintSw = () => sw && sw.replaceChildren(...ctx.periods.map((p) => h('button', { type: 'button', 'data-period': p.key, 'aria-pressed': String(p.key === cur.period),
    onclick: () => { if (p.key !== cur.period) show(p.key); } }, h('span', null, p.name), h('small', { class: 'muted' }, rSpanText(p)))));
  let token = 0;
  async function show(key) {
    const p = ctx.periods.find((x) => x.key === key);
    const my = ++token;
    cur = { ...ctx, period: key, from: p.from, to: p.to, year: p.year, share: p.share, vs: p.other };
    curG = { label: g.label, total: 0, members: p.members };
    paintSw();
    await fetchShow(my, true);
  }
  async function fetchShow(my, fresh) {
    qs = rdQuery(curG, cur, members);
    body.classList.add('rd-loading');
    try {
      const nd = await api('GET', `/api/reports/detail?${qs}`);
      if (my === token && dlg.open) { if (fresh) { bars = { series: nd.series, at: null }; home = null; } rdFill(body, rdParts(nd, curG, cur, members, opt())); }
    } catch (e) { if (my === token) fail(e); }
    if (my === token) body.classList.remove('rd-loading');
  }
  function pick(k) {
    const my = ++token;
    if (!home) home = { ...cur };                                  // what the card showed before the first tap on a bar
    const last = bars.series[bars.series.length - 1].key;
    if (k === last) { cur = { ...home }; home = null; bars.at = null; }
    else {
      let span;
      if (k.includes('~')) { const [a, b] = k.split('~'); span = { from: a, to: b, year: Number(a.slice(0, 4)), month: 0 }; }
      else if (k.length === 7) span = { from: '', to: '', year: Number(k.slice(0, 4)), month: Number(k.slice(5)) };
      else span = { from: '', to: '', year: Number(k), month: 0 };
      cur = { ...home, ...span, share: null, vs: null, period: null };
      bars.at = k;
    }
    paintSw();
    fetchShow(my, false);
  }
  paintSw();
  const dlg = openDialog({ title: `${g.label}${ctx.group_by !== 'category' ? `（${RD_GROUP[ctx.group_by]}）` : ''}`, wide: true, body: box });
  // 1.77.2: after a change made from inside (edit one, change the category of the ticked ones, delete), the entries and numbers follow
  let busy = false;
  const again = async () => {
    if (busy || !dlg.open) return;
    busy = true;
    try { const nd = await api('GET', `/api/reports/detail?${qs}`); if (dlg.open) rdFill(body, rdParts(nd, curG, cur, members, opt())); } catch (e) { /* keeps what it showed */ }
    busy = false;
  };
  window.addEventListener('tallomi:refreshed', again);
  dlg.addEventListener('close', () => window.removeEventListener('tallomi:refreshed', again));
  return dlg;
}
// 1.77.7 — 收支趨勢: tap a day (or a month) to see what came in and went out then; ‹ › to the one before or after
const TR_WD = ['日', '一', '二', '三', '四', '五', '六'];
function trRange(label) {
  if (label.length === 10) return { from: label, to: label };
  const [y, m] = label.split('-').map(Number);
  return { from: `${label}-01`, to: `${label}-${pad(new Date(y, m, 0).getDate())}` };
}
function trTitle(label) {
  if (label.length === 7) return `${label.slice(0, 4)} 年 ${+label.slice(5)} 月`;
  const d = new Date(+label.slice(0, 4), +label.slice(5, 7) - 1, +label.slice(8));
  return `${label.slice(0, 4) === String(new Date().getFullYear()) ? '' : label.slice(0, 4) + '/'}${+label.slice(5, 7)}/${+label.slice(8)}（${TR_WD[d.getDay()]}）`;
}
function openTrendPoint(d, i) {
  let at = i, token = 0;
  const base = d.base, daily = d.labels[0].length === 10;
  const nav = h('div', { class: 'tr-nav' });
  const body = h('div', { class: 'rd-body' });
  const dlg = openDialog({ title: daily ? '這一天的收支' : '這個月的收支', wide: true, body: h('div', { class: 'rd tr' }, nav, body) });
  const go = (k) => { if (k >= 0 && k < d.labels.length) { at = k; show(); } };
  async function show() {
    const my = ++token, label = d.labels[at], rg = trRange(label);
    nav.replaceChildren(
      h('button', { class: 'btn sm', type: 'button', id: 'tr-prev', 'aria-label': daily ? '前一天' : '前一個月', disabled: at === 0, onclick: () => go(at - 1) }, '‹'),
      h('b', { class: 'tr-title' }, trTitle(label)),
      h('button', { class: 'btn sm', type: 'button', id: 'tr-next', 'aria-label': daily ? '後一天' : '後一個月', disabled: at === d.labels.length - 1, onclick: () => go(at + 1) }, '›'));
    body.classList.add('rd-loading');
    let tr, list;
    try {
      [tr, list] = await Promise.all([api('GET', `/api/reports/trend?from=${rg.from}&to=${rg.to}`),
        api('GET', `/api/transactions?from=${rg.from}&to=${rg.to}&limit=500&transfers=${d.with_transfers ? 1 : 0}`)]);
    } catch (e) { if (my === token) { body.classList.remove('rd-loading'); fail(e); } return; }
    if (my !== token || !dlg.open) return;
    const inc = tr.income.reduce((t, v) => t + v, 0), exp = tr.expense.reduce((t, v) => t + v, 0), net = inc - exp;
    const ex = new Set((S.st.prefs && S.st.prefs.report_exclude) || []);
    const counted = (t) => t.type === 'income' || t.type === 'expense' || (t.type === 'transfer' && d.with_transfers);
    const items = list.items.filter((t) => counted(t) && !ex.has(t.category));
    const left = list.items.length - items.length;
    body.replaceChildren(...[
      h('div', { class: 'rd-stats' },
        h('div', null, h('span', { class: 'muted' }, '收入'), h('b', { class: 'num pos' }, num(inc, base))),
        h('div', null, h('span', { class: 'muted' }, '支出'), h('b', { class: 'num neg' }, num(exp, base))),
        h('div', null, h('span', { class: 'muted' }, '淨額'), h('b', { class: 'num ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '') }, num(net, base, true)))),
      h('div', { class: 'rd-acts' }, h('button', { class: 'btn', type: 'button', id: 'tr-all', onclick: () => {
        S.txf = { ...S.txf, account_id: '', limit: TX_PAGE, back: null, type: '', q: '', tag: '', category: '', from: rg.from, to: rg.to };
        dlg.close(); location.hash = '#/transactions';
      } }, daily ? '到交易頁看這天' : '到交易頁看這個月')),
      h('h3', { class: 'rd-h' }, `${items.length} 筆`),
      items.length ? pickableList(items) : h('div', { class: 'empty' }, daily ? '這天沒有收支' : '這個月沒有收支'),
      left ? h('p', { class: 'hint' }, `另有 ${left} 筆不算進收支（${d.with_transfers ? '' : '轉帳、'}歸零調整或報表不算的類別），到交易頁可以看到。`) : null,
      list.total > list.items.length ? h('p', { class: 'hint' }, `只列出最近 ${list.items.length} 筆，其餘到交易頁看。`) : null].filter(Boolean));
    body.classList.remove('rd-loading');
  }
  const again = () => { if (dlg.open) show(); };
  window.addEventListener('tallomi:refreshed', again);
  dlg.addEventListener('close', () => window.removeEventListener('tallomi:refreshed', again));
  dlg.addEventListener('keydown', (e) => { if (e.target.closest('input, textarea, select')) return; if (e.key === 'ArrowLeft') go(at - 1); else if (e.key === 'ArrowRight') go(at + 1); });
  show();
  return dlg;
}
function rdParts(d, g, ctx, members, opt = null) {
  const base = d.base, word = ctx.kind === 'income' ? '收入' : '支出';
  const look = ctx.group_by === 'category' && g.label !== '其他' ? (g.label === '轉帳' ? typeChip('transfer') : catChip(g.label)) : null;
  // 1.77.6: from 兩段比較 the change is against the other period, not the stretch just before
  const ch = ctx.vs ? (ctx.vs.total ? (d.total - ctx.vs.total) / ctx.vs.total : null) : d.change;
  const prevTotal = ctx.vs ? ctx.vs.total : d.prev;
  const chTone = ch == null ? '' : (ctx.kind === 'expense' ? (ch > 0 ? 'neg' : 'pos') : (ch > 0 ? 'pos' : 'neg'));
  const prevName = ctx.vs ? ctx.vs.name : ctx.from ? '前一段' : ctx.month ? '上個月' : '去年';
  const stats = h('div', { class: 'rd-stats' },
    h('div', null, h('span', { class: 'muted' }, '平均每筆'), h('b', { class: 'num' }, num(rdRound(d.avg_item), base))),
    h('div', null, h('span', { class: 'muted' }, '平均每天'), h('b', { class: 'num' }, d.days ? num(rdRound(d.avg_day), base) : '—')),
    h('div', null, h('span', { class: 'muted' }, `比${prevName}`), h('b', { class: 'num ' + chTone }, ch == null ? (prevTotal ? '—' : d.total ? '新的' : '—') : `${ch > 0 ? '+' : ''}${Math.round(ch * 100)}%`),
      h('small', { class: 'muted' }, `${prevName} ${num(prevTotal, base)}`)));
  // 1.77.7: each bar is a button — that month (year, stretch) in this card; the bars stay as first drawn so you can go back
  const series = (opt && opt.series) || d.series;
  const selKey = (opt && opt.at) || series[series.length - 1].key;
  const kLabel = (k) => (k.includes('~') ? k.slice(5, 10).replace('-', '/') : k.length === 7 ? `${+k.slice(5)}月` : k);
  const peak = Math.max(1, ...series.map((x) => x.total));
  const bars = h('div', { class: 'rd-bars', role: 'group', 'aria-label': `${series[0].key.includes('~') ? '前面幾段同樣長的期間' : series[0].key.length === 7 ? '近 6 個月' : '近 5 年'}：點一條看那段的明細` },
    series.map((x) => { const on = x.key === selKey; return h('button', { type: 'button', class: 'rd-bar' + (on ? ' cur' : ''), 'data-key': x.key, 'aria-pressed': String(on),
      title: `${x.key.replace('~', '–')}：${num(x.total, base)} ${base}`, 'aria-label': `${kLabel(x.key)} ${num(x.total, base)}，看明細`, onclick: () => { if (!on && opt && opt.pick) opt.pick(x.key); } },
      h('span', { class: 'rd-bar-v' }, x.total ? num(x.total, base) : ''),
      h('i', { style: `height:${Math.max(2, Math.round(x.total / peak * 64))}px;${on ? `background:${ctx.color || 'var(--primary)'}` : ''}` }),
      h('span', { class: 'rd-bar-k' }, kLabel(x.key))); }));
  const parts = [
    h('div', { class: 'rd-head' }, look, h('div', null,
      h('div', null, h('b', { class: 'num rd-total' }, num(d.total, base)), h('span', { class: 'ccy' }, base)),
      h('div', { class: 'muted' }, `${rdPeriod(ctx)}${ctx.share == null ? '' : `・佔${word} ${(ctx.share * 100).toFixed(1)}%`}・${d.count} 筆`))),
    stats, bars];
  if (d.by_member && d.by_member.length) {
    parts.push(h('h3', { class: 'rd-h' }, g.subs ? `「${g.label}」和它的子類別（${d.by_member.length} 項）` : `「其他」包含 ${d.by_member.length} 項`),      // (1.80.9 子類別)
      h('div', { class: 'rd-members' }, d.by_member.map((m) => h('button', { type: 'button', class: 'rd-member', onclick: (e) => { e.target.closest('dialog').close();
        openReportDetail({ label: m.label, total: m.total }, { ...ctx, periods: null, vs: null, share: m.total / (d.total || 1) * ctx.share, hidden: null, toggle: null }, [m.label]); } },
        h('span', null, m.label), h('b', { class: 'num' }, num(m.total, base))))));
  }
  parts.push(h('h3', { class: 'rd-h' }, `${d.count} 筆明細`),
    d.items.length > 1 ? h('p', { class: 'hint rd-tick' }, '勾選幾筆後，上方會出現「改類別」：例如把 difference 裡其實是吃飯的錢一次改回 food。') : null,
    d.items.length ? pickableList(d.items) : h('div', { class: 'empty' }, '這段期間沒有紀錄'),
    d.more ? h('p', { class: 'hint' }, `只列出最近 ${d.items.length} 筆，其餘到交易頁看。`) : null);
  const acts = h('div', { class: 'rd-acts' });
  if (ctx.toggle) {
    const lbl = () => (ctx.hidden() ? '在圖上顯示' : '在圖上隱藏');
    const b = h('button', { class: 'btn', type: 'button', id: 'rd-hide', onclick: () => { ctx.toggle(); b.textContent = lbl(); } }, lbl());
    acts.append(b);
  }
  if (ctx.group_by === 'category' && g.label !== '其他') {
    acts.append(h('button', { class: 'btn', type: 'button', id: 'rd-exclude', onclick: async (e) => {
      const list = [...new Set([...(S.st.prefs.report_exclude || []), g.label])];
      if (!(await confirmBox({ title: `報表不算「${g.label}」？`, message: `圓餅圖、長條圖、收支趨勢、月比月和本月回顧都不會算「${g.label}」（例如餘額調整、不是真正花費的類別）。交易本身不受影響；總覽的本月收支要不要也不算，可以在報表上方勾選。隨時可以在報表上方恢復。`, confirmLabel: '不算這個類別' }))) return;
      try { await api('PUT', '/api/settings', { report_exclude: list }); e.target.closest('dialog').close(); await afterChange(`報表已不算「${g.label}」`); } catch (err) { fail(err); }
    } }, '報表不算這個類別'));
  }
  acts.append(h('button', { class: 'btn', type: 'button', id: 'rd-all', onclick: (e) => {
    const [from, to] = rdRange(ctx);
    const one = (members || g.members || [])[0] && (members || g.members).length === 1 ? (members || g.members)[0] : g.label;
    const patch = { type: ctx.kind, from, to, q: '', tag: '', category: '' };
    if (ctx.group_by === 'category' && one !== '其他') patch.category = one === '未分類' ? '' : one;
    else if (ctx.group_by === 'tag' && one !== '其他' && one !== '(沒有標籤)') patch.tag = one;
    else if (ctx.group_by === 'note' && one !== '其他' && one !== '(無備註)') patch.q = one;
    S.txf = { ...S.txf, account_id: '', limit: TX_PAGE, back: null, ...patch };
    e.target.closest('dialog').close();
    location.hash = '#/transactions';
  } }, '到交易頁看全部'));
  parts.splice(3, 0, acts);                                   // the actions right under the numbers: the list can be long
  return parts;
}

// Above the report: the categories left out of it, each with × to count it again; or a suggestion when one looks like a balance adjustment
function reportExcludeBar(d) {
  const ex = (S.st.prefs && S.st.prefs.report_exclude) || [];
  const set = async (list, msg) => { try { await api('PUT', '/api/settings', { report_exclude: list }); await afterChange(msg); } catch (e) { fail(e); } };
  if (ex.length) {
    const ov = !!S.st.prefs.report_exclude_overview;
    return h('div', { class: 'rd-exbar', role: 'group', 'aria-label': '報表不算的類別' }, h('span', { class: 'muted' }, '報表不算：'),
      ex.map((n) => h('button', { class: 'fchip', type: 'button', 'aria-label': `報表恢復計算「${n}」`, title: '點一下恢復計算', onclick: () => set(ex.filter((x) => x !== n), `報表恢復計算「${n}」`) },
        h('span', null, n), h('b', { 'aria-hidden': 'true' }, '×'))),
      // 1.77.2: the overview's month totals can leave them out too
      h('label', { class: 'row-inline rd-ov' }, h('input', { type: 'checkbox', id: 'rd-ov', checked: ov, onchange: async (e) => {
        try { await api('PUT', '/api/settings', { report_exclude_overview: e.target.checked }); await afterChange(e.target.checked ? '總覽的本月收支也不算這些類別了' : '總覽的本月收支恢復計算這些類別'); }
        catch (err) { e.target.checked = !e.target.checked; fail(err); } } }), h('span', null, '總覽的本月收支也不算')));
  }
  if (d.group_by !== 'category') return null;
  const like = [...(d.expense.groups || []), ...(d.income.groups || [])].find((g) => /difference|差額|差異|餘額調整|對帳|校正|adjust/i.test(g.label));
  if (!like) return null;
  return h('div', { class: 'rd-exbar' }, h('span', { class: 'muted' }, `「${like.label}」看起來像餘額調整，不是真的${d.expense.groups.includes(like) ? '花費' : '收入'}。`),
    h('button', { class: 'btn sm', type: 'button', id: 'rd-ex-suggest', onclick: () => set([like.label], `報表已不算「${like.label}」`) }, `報表不算「${like.label}」`));
}
