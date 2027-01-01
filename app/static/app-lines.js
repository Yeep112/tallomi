'use strict';
/* 1.81.130 (使用者 2026-12-30 18:48 「12先不用 其他都做」), read when it is used (LAZY_JS):
   第 1 項 一句話好幾筆: 「早餐 45、午餐 120」 (parseEntries, app-entryhelp.js) → what was read, one line each, to look over and record together.
   Uses helpers of app.js / app-entryhelp.js / app-fxentry.js at run time. */

// ------------------------------------------------------------------ 一次記好幾筆
// ents: what parseEntries gave. Each becomes a line (類別, 備註, 金額); the day and the account above are everybody's until one line has its own.
// box (1.81.131, openInboxLines): they are items of 待確認 — a line without an amount, and one taken off with ×, stays there; what is recorded leaves it, and 復原 puts it back
function openEntryLines(ents, { onDone = null, title = '', box = null } = {}) {
  const base = { type: 'expense', account_id: S.entry.account_id || (activeAccounts()[0] || {}).id, tags: pinnedTags() }, today = nowLocal().slice(0, 10);
  if (typeof abroadEntry === 'function') abroadEntry(base);
  const rows = ents.map((e) => { if (e.type === 'transfer') { const f = moveFill(e); return { type: 'transfer', note: e.note, amount: e.amount, ccy: '', category: '', date: e.date || today, at: e.at || '', account_id: f.account_id, to_account_id: f.to_account_id, it: e.it || null }; }      // 1.81.135 「領錢 3000、午餐 120」
    const g = entryGuess(e.note, e.type || ''); return { type: e.type || g.type || 'expense', note: e.note, amount: e.amount, ccy: e.ccy || '', category: e.category || g.category || '', date: e.date || today, at: e.at || '', account_id: e.account_id || base.account_id, it: e.it || null }; });
  const paid = () => rows.filter((r) => r.type !== 'transfer'), one = (k) => { const l = k === 'account_id' ? paid() : rows; return new Set(l.map((r) => String(r[k]))).size === 1 ? l[0][k] : ''; }, list = h('div', { class: 'ln-rows' }), sum = h('p', { class: 'hint ln-sum', 'aria-live': 'polite' });
  const day = h('input', { type: 'date', name: 'ln-day', max: '2100-12-31', 'aria-label': '日期', onchange: () => { if (day.value) { rows.forEach((r) => { r.date = day.value; }); paint(); } } });
  const from = h('select', { name: 'ln-acct', 'aria-label': '帳戶', onchange: () => { if (from.value) { paid().forEach((r) => { r.account_id = Number(from.value); }); paint(); } } });
  const cats = (r) => { const opt = (kind, c) => h('option', { value: `${kind}:${c}`, selected: r.type === kind && r.category === c }, c);
    return [h('option', { value: '', selected: !r.category }, '類別'), h('optgroup', { label: '支出' }, catOptions(r.type === 'expense' ? r.category : '', 'expense').map((c) => opt('expense', c))), h('optgroup', { label: '收入' }, catOptions(r.type === 'income' ? r.category : '', 'income').map((c) => opt('income', c)))]; };
  const total = () => {
    const by = {}; paid().forEach((r) => { const c = r.ccy || (acct(r.account_id) || {}).currency || S.st.base, v = parseNum(r.amount) || 0; by[c] = (by[c] || 0) + (r.type === 'income' ? v : -v); });
    const moved = rows.length - paid().length; sum.textContent = !paid().length ? '都是自己帳戶之間的，不算收支。' : `合計 ${Object.entries(by).map(([c, v]) => `${num(v, c)}${ccyTail(c)}`).join('、')}${moved ? `（另有 ${moved} 筆轉帳，不算收支）` : ''}`;
    const n = box ? rows.filter((r) => parseNum(r.amount) > 0).length : rows.length, go = dlg && dlg.querySelector('button[type=submit]'); if (go) { go.textContent = `記下 ${n} 筆`; go.disabled = !n; }
  };
  const paint = () => {
    const d = one('date'), a = one('account_id'); day.value = d;
    from.closest('.field').hidden = !paid().length;
    from.replaceChildren(...(a ? [] : [h('option', { value: '', selected: true }, '各自的')]), ...activeAccounts().map((x) => h('option', { value: x.id, selected: String(x.id) === String(a) }, `${x.name}${ccyTail(x.currency)}`)));
    const ends = (r, i) => h('span', { class: 'ln-move' }, ['account_id', 'to_account_id'].flatMap((k, n) => [n ? h('i', { 'aria-hidden': 'true' }, '→') : null, h('select', { 'aria-label': `第 ${i + 1} 筆${n ? '轉到哪個帳戶' : '從哪個帳戶'}`, onchange: (e) => { r[k] = Number(e.target.value); } }, activeAccounts().filter((x) => !x.stock).map((x) => h('option', { value: x.id, selected: x.id === r[k] }, x.name)))]).filter(Boolean));
    list.replaceChildren(...rows.map((r, i) => h('div', { class: 'ln-row' + (r.type === 'transfer' ? ' moves' : ''), 'data-i': i },
      r.type === 'transfer' ? ends(r, i) : h('select', { class: `ln-cat${r.category ? '' : ' none'}`, 'aria-label': `第 ${i + 1} 筆的類別`, onchange: (e) => { const [k, ...c] = e.target.value.split(':'); const shop = r.it && r.it.merchant, was = r.category; if (c.length) r.type = k; r.category = c.join(':'); if (shop) rows.forEach((x) => { if (x !== r && x.it && x.it.merchant === shop && x.category === was) { x.type = r.type; x.category = r.category; } }); paint(); } }, cats(r)),      // (the other payments at that shop with it)
      h('input', { class: 'ln-note', value: r.note, maxlength: 80, placeholder: '備註', autocomplete: 'off', 'aria-label': `第 ${i + 1} 筆的備註`, oninput: (e) => { r.note = e.target.value; } }),
      h('input', { class: `ln-amt num ${r.type === 'income' ? 'pos' : ''}`, value: r.amount, inputmode: 'decimal', autocomplete: 'off', 'aria-label': `第 ${i + 1} 筆的金額`, oninput: (e) => { r.amount = e.target.value; total(); } }),
      h('button', { class: 'ln-x', type: 'button', 'aria-label': `第 ${i + 1} 筆不記`, onclick: () => { rows.splice(i, 1); if (!rows.length) { dlg.close(); return; } paint(); } }, '×'),
      (() => { const own = [r.type === 'income' ? '收入' : '', r.ccy, d ? '' : lineDay(r.date), r.at, a || r.type === 'transfer' ? '' : (acct(r.account_id) || {}).name].filter(Boolean).join('・'); return own ? h('small', { class: 'ln-own muted' }, own) : null; })())));
    total();
  };
  let dlg = null;
  dlg = openDialog({ title: title || `一次記 ${rows.length} 筆`, body: h('div', { class: 'rows ln-box', style: 'padding:0;max-width:none' }, h('div', { class: 'ln-top' }, h('label', { class: 'field' }, h('span', null, '日期'), day), h('label', { class: 'field' }, h('span', null, '帳戶'), from)), list, sum),
    primary: { label: `記下 ${rows.length} 筆`, run: async () => {
      if (box) { const r = await box(rows.filter((x) => parseNum(x.amount) > 0).map((x) => ({ ...x, amount: String(parseNum(x.amount)) })), base.tags); if (r && onDone) onDone(); return; }
      const bad = rows.find((r) => !(parseNum(r.amount) > 0)); if (bad) throw new Error(`「${bad.note || '沒有備註的那筆'}」的金額要大於 0`);
      const round = rows.find((r) => r.type === 'transfer' && r.account_id === r.to_account_id); if (round) throw new Error(`「${round.note}」的兩個帳戶是同一個`);
      const n = await recordLines(rows.map((r) => ({ ...r, amount: String(parseNum(r.amount)) })), base.tags); if (n && onDone) onDone();
    } } });
  dlg.classList.add('ln-dlg'); paint(); return dlg;
}
// recorded one after the other, each with its own client_id (sent again until it arrives, like any entry); one 「復原」 takes them all back. -> { n, words, waiting, back: () => … or null }
async function recordAll(rows, tags) {
  const made = [], now = nowLocal(), said = [], done = []; let waiting = 0;
  const all = [];
  for (const r of rows) {                                                     // (a rate that is not there is said before anything is recorded)
    const m = { type: r.type, account_id: r.account_id, ...(r.type === 'transfer' ? { to_account_id: r.to_account_id, to_amount: '' } : {}), amount: r.amount, category: r.category, note: r.note.trim(), tags: [tags, r.tags].filter(Boolean).join(' '), time: `${r.date || now.slice(0, 10)}T${r.at || now.slice(11, 16)}` };
    if (r.ccy && r.ccy !== (acct(r.account_id) || {}).currency) { await fxFill(m, r.ccy, r.amount); if (!m.fx || !(m.fx.r > 0)) throw new Error(`還沒有 ${r.ccy} 的匯率：「${r.note}」請單獨記，可以自己填`); }
    all.push([m, r]);
  }
  for (const [m, r] of all) {
    const body = { ...payload(m), client_id: newClientId() }; OUTBOX_BG.add(body.client_id);
    try { const x = await api('POST', '/api/transactions', body); if (x && x.queued) waiting += 1; else if (x && x.id != null) { made.push(x.id); done.push(r); } OUTBOX_BG.delete(body.client_id); }
    catch (e) { if (e && e.network) waiting += 1; else { OUTBOX_BG.delete(body.client_id); if (!made.length && !waiting) throw e; toast(`「${r.note}」沒有記成：${e.message || e}`, true); continue; } }
    said.push(`${r.note || r.category || '一筆'} ${r.ccy ? `${r.ccy} ` : ''}${r.amount}`);
  }
  return { n: said.length, words: said.join('、'), waiting, done, back: made.length ? async () => { for (const id of made) await api('DELETE', `/api/transactions/${id}`); } : null };
}
async function recordLines(rows, tags) {
  const r = await recordAll(rows, tags); outboxPaint(); entryRecorded(r.n);
  await afterChange(`已記下 ${r.n} 筆：${r.words}${r.waiting ? `（${r.waiting} 筆先存在手機，連上電腦後自動送出）` : ''}`, r.back ? { label: '復原', run: async () => { await r.back(); await afterChange('已復原'); } } : undefined);
  return r.n;
}

// ------------------------------------------------------------------ 待確認 一次整理完 (1.81.131, 使用者 2026-12-30 23:17, 建議 2: twelve of them took at least 24 taps, and none had its category guessed from what was recorded before)
// The category each would get: the 分類規則 that fits, the last entry with this very note, the last one whose note has the shop in it
function inboxGuess(it) {
  const say = [it.merchant, it.note].filter(Boolean).join(' '), shop = String(it.merchant || it.note || '').trim(), type = inboxIn(it) ? 'income' : 'expense'; if (it.guess) return { category: it.guess, type };
  for (const n of [say, shop]) { const g = n ? entryGuess(n, type) : {}; if (g.category) return g; }
  const like = shop.length >= 2 ? (((entryHints() || {}).notes) || []).find((x) => x.category && x.type === type && x.note && (x.note.includes(shop) || x.note.split(/\s+/).some((w) => w.length >= 2 && !/^[\d.,]+$/.test(w) && shop.includes(w)))) : null; return like ? { category: like.category, type: like.type } : {};
}
const INBOX_LINES = 40;                                                       // (so many at a time: each line has the whole list of categories in it)
async function openInboxLines() {
  await entryHintsLoad().catch(() => null); const all = (S.st.inbox || []).filter((x) => !x.rec), items = all.slice(0, INBOX_LINES); if (!items.length) { openInbox(); return null; }
  const pool = activeAccounts(), ents = items.map((it) => { const mv = inboxMove(it); if (mv) return { ...mv, note: it.merchant, amount: it.amount, date: String(it.created_at).slice(0, 10), at: String(it.created_at).slice(11, 16), it };
    const g = inboxGuess(it), a = inboxAccount(it.card, pool), at = String(it.created_at);
    return { type: g.type || (inboxIn(it) ? 'income' : 'expense'), note: [it.merchant, it.note].filter(Boolean).join(' '), amount: it.amount || '', ccy: it.ccy || '', category: g.category || '', date: at.slice(0, 10), at: at.slice(11, 16), account_id: a ? a.id : g.account_id && pool.some((x) => x.id === g.account_id) ? g.account_id : null, it }; });
  const dlg = openEntryLines(ents, { title: `待確認：一次整理 ${items.length} 筆`, box: async (rows, tags) => {
    const r = await recordAll(rows, tags), kept = [];
    for (const x of r.done) { try { await api('POST', '/api/inbox/remove', { cid: x.it.cid }); inboxRemember(x.it.card, x.account_id); kept.push(x.it); } catch (e) { fail(e); } }
    outboxPaint(); entryRecorded(r.n); const left = all.length - kept.length;
    await afterChange(`已記下 ${r.n} 筆${left > 0 ? `，還有 ${left} 筆待確認` : ''}`, r.back ? { label: '復原', run: async () => { await r.back(); for (const it of kept) await api('POST', '/api/inbox', { cid: it.cid, amount: it.amount, ccy: it.ccy, merchant: it.merchant, card: it.card, note: it.note, source: it.source, at: it.created_at }); await afterChange('已復原，放回待確認'); } } : undefined);
    return r.n;
  } });
  dlg.querySelector('.ln-box').prepend(h('p', { class: 'hint ln-inbox' }, '類別照你以前記的先選好，不對的改一下。按 × 的、沒填金額的，會留在待確認。', all.length > items.length ? `一次整理 ${INBOX_LINES} 筆，記完再接著下一批。` : '', ' ', h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { dlg.close(); openInbox(); } }, '一筆一筆看')));
  return dlg;
}
