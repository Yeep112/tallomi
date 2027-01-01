'use strict';
/* 1.81.130 (使用者 2026-12-30 18:48 選的第 10 項「電腦按快捷鍵就能記一筆」), read only in that window (LAZY_JS): the small window the keyboard shortcut opens (app/hotkey.py, ?mini=1). One line — 「午餐 120」
   「昨天 早餐 45、午餐 120 玉山」 — with what it will be recorded as under it; Enter records it and the window goes away by itself. Nothing else of the page is built. */
const MINI = { w: 480, h: 480, stay: 2400 };
async function miniStart() {
  document.title = 'Tallomi 記一筆'; document.documentElement.classList.add('mini');
  try { window.resizeTo(MINI.w, MINI.h); window.moveTo((screen.availLeft || 0) + Math.max(0, Math.round((screen.availWidth - MINI.w) / 2)), (screen.availTop || 0) + Math.max(0, Math.round((screen.availHeight - MINI.h) / 3))); } catch { /* a tab: it stays as large as it is */ }
  // the whole Tallomi in a window of its own (this one has the size of a card); where that cannot be, here
  const whole = async (to = '#/add') => { try { await api('POST', '/api/hotkey/full', { to }); window.close(); } catch { /* opened by hand in a tab */ } setTimeout(() => { location.href = location.pathname + to; }, 400); };
  refresh = async () => { S.st = await api('GET', '/api/state'); };                  // (there is no page to draw again)
  await refresh(); const st = S.st, accs = st && Array.isArray(st.accounts) && !st.onboarding ? activeAccounts() : []; if (!accs.length) { whole(); return; }
  PW_BASE = st.base || ''; if (!acct(S.entry.account_id)) S.entry.account_id = accs[0].id;
  if (st.prefs) { S.prefsApplied = true; applyPrefs(st.prefs); }
  const main = h('main', { class: 'mini-page' }); document.body.replaceChildren(main, h('div', { id: 'toasts', 'aria-live': 'polite' })); if (typeof skinApply === 'function') skinApply();
  await Promise.all([needScript('app-lines.js'), entryHintsLoad().catch(() => {})]);
  const today = () => (nightSaid() === 'y' ? nightYesterday() : nowLocal()).slice(0, 10), late = (e) => (!e.date && nightSaid() === 'y' ? '23:59' : '');        // (1.81.141: after midnight, app.js)
  const pick = { cat: '', acc: '', to: '', type: '', tags: '' }, name = (r) => (acct(r.account_id) || {}).name || '';
  const rows = () => {
    const l = parseEntries(input.value).map((e) => { if (e.move) { const f = moveFill(e); return { type: 'transfer', note: e.note, amount: e.amount, ccy: '', category: '', date: e.date || today(), at: e.at || late(e), account_id: f.account_id, to_account_id: f.to_account_id }; }      // 1.81.135
      const g = entryGuess(e.note, e.type || ''); return { type: e.type || g.type || 'expense', note: e.note, amount: e.amount, ccy: e.ccy || '', category: g.category || '', date: e.date || today(), at: e.at || late(e), account_id: e.account_id || g.account_id || S.entry.account_id }; });
    if (l.length === 1) { if (pick.type && l[0].type !== 'transfer') l[0].type = pick.type; if (pick.tags) l[0].tags = pick.tags; if (pick.cat && l[0].type !== 'transfer') l[0].category = pick.cat; if (pick.acc) l[0].account_id = Number(pick.acc); if (pick.to && l[0].type === 'transfer') l[0].to_account_id = Number(pick.to); }
    return l;
  };
  // 1.81.141 (使用者 2027-01-01 17:45, 建議 7「小視窗沒有範本」): the three used most, by a click or Alt+1, 2, 3 — put in the line (with its category and account) to be looked at; Enter records it. One that asks for its amount waits for it
  let tplOf = ''; const clear = (all) => { if (all) { pick.cat = pick.acc = pick.to = pick.type = pick.tags = ''; tplOf = ''; } };
  const plain = (t) => (t.type === 'expense' || t.type === 'income') && !t.advance && !t.fx && !t.no_budget && !t.no_stats, three = (S.st.templates || []).filter(plain).slice(0, 3);
  const use = (t) => { const a = acct(t.account_id), n = String(t.note || t.name).trim(); clear(true); tplOf = `${n} `; Object.assign(pick, { cat: t.category || '', acc: a && !a.archived ? String(a.id) : '', type: t.type, tags: t.tags || '' }); input.value = `${tplOf}${asksAmount(t) ? '' : t.amount}`; paint(); input.focus(); input.setSelectionRange(input.value.length, input.value.length); };
  const tpls = three.length ? h('div', { class: 'mini-tpls', role: 'group', 'aria-label': '範本' }, ...three.map((t, i) => h('button', { type: 'button', class: 'mini-tpl', title: `帶入（Alt+${i + 1}）`, onclick: () => use(t) }, catChip(t.category || '未分類', 'sm'), h('span', { class: 'mini-tpl-n' }, t.name), asksAmount(t) || (typeof isHidden === 'function' && isHidden()) ? null : h('small', { class: 'num' }, t.amount), h('kbd', { 'aria-hidden': 'true' }, `Alt ${i + 1}`)))) : null;
  const nightBox = h('div', { class: 'mini-night' }), nightPaint = () => { const ask = nightNow() && !nightSaid(); nightBox.replaceChildren(...(ask ? [h('span', null, '過了半夜，算哪一天？'), ...[['y', '昨天'], ['t', '今天']].map(([v, w]) => h('button', { type: 'button', class: 'day-btn', onclick: () => { lsSet(NIGHT, `${nightNow()}|${v}`); nightPaint(); paint(); input.focus(); } }, w))] : [])); };
  const input = h('input', { class: 'mini-in', name: 'mini', maxlength: 400, autocomplete: 'off', spellcheck: 'false', placeholder: '午餐 120', 'aria-label': '名稱和金額', oninput: () => { clear(!tplOf || !input.value.startsWith(tplOf)); paint(); } });
  const said = h('div', { class: 'mini-said', 'aria-live': 'polite' }), go = h('button', { class: 'btn primary', type: 'submit' }, '記下');
  const choose = (what, label, opts) => h('select', { name: `mini-${what}`, 'aria-label': label, onchange: (e) => { pick[what] = e.target.value; paint(); said.querySelector(`[name=mini-${what}]`).focus(); } }, opts);
  const paint = () => {
    const l = rows(), one = l.length === 1 ? l[0] : null; go.disabled = !l.length || l.some((r) => r.type === 'transfer' && r.account_id === r.to_account_id); go.textContent = l.length > 1 ? `記下 ${l.length} 筆` : '記下';
    if (!l.length) { said.replaceChildren(h('p', { class: 'hint' }, input.value.trim() ? '名稱和金額都要，例如「午餐 120」。' : `一次可以寫好幾筆：「昨天 早餐 45、午餐 120」。${three.length ? `按 Alt＋1${three.length > 1 ? `～${three.length}` : ''} 帶入上面的範本。` : ''}`)); return; }
    said.replaceChildren(...l.map((r) => h('div', { class: 'mini-row' }, h('b', null, r.note || r.category || '一筆'),
      h('span', { class: `num ${r.type === 'transfer' ? '' : r.type === 'income' ? 'pos' : 'neg'}` }, `${r.type === 'transfer' ? '' : r.type === 'income' ? '+' : '−'}${r.ccy ? `${r.ccy} ` : ''}${num(Number(r.amount), r.ccy || (acct(r.account_id) || {}).currency || S.st.base)}`),
      h('small', { class: 'muted' }, [lineDay(r.date), r.at, ...(r.type === 'transfer' ? [moveSay(r.account_id, r.to_account_id)] : one ? [] : [r.category || '未分類', name(r)])].filter(Boolean).join('・')))),
    ...(one && one.type === 'transfer' ? [h('div', { class: 'mini-pick' }, ...[['acc', '從哪個帳戶', one.account_id], ['to', '到哪個帳戶', one.to_account_id]].map(([k, label, id]) => choose(k, label, accs.filter((a) => !a.stock).map((a) => h('option', { value: a.id, selected: a.id === id }, `${k === 'to' ? '到 ' : '從 '}${a.name}`)))))] : one ? [h('div', { class: 'mini-pick' }, choose('cat', '類別', ['', ...catOptions('', one.type).filter((c) => c !== one.category)].map((c) => h('option', { value: c }, c || one.category || '未分類'))),
      choose('acc', '帳戶', accs.map((a) => h('option', { value: a.id, selected: a.id === one.account_id }, a.name))))] : []));
  };
  const shut = () => { window.close(); setTimeout(again, 400); };                    // (a window the browser will not close by itself is empty again)
  const again = () => { input.value = ''; clear(true); main.replaceChildren(form); nightPaint(); paint(); input.focus(); };
  const send = async (e) => {
    e.preventDefault(); const l = rows(); if (!l.length || go.disabled) return; go.disabled = true;
    try {
      const r = await recordAll(l, pinnedTags()), t = setTimeout(shut, MINI.stay), stop = (fn) => () => { clearTimeout(t); fn(); };
      const undo = r.back && h('button', { class: 'btn', type: 'button', onclick: stop(async () => { try { await r.back(); again(); toast('已復原'); } catch (x) { fail(x); } }) }, '復原');
      main.replaceChildren(h('div', { class: 'mini-ok', role: 'status' }, h('i', { 'aria-hidden': 'true' }, '✓'), h('b', null, `記下了：${r.words}`), h('div', { class: 'row-inline' }, undo, h('button', { class: 'btn ghost', type: 'button', onclick: stop(again) }, '再記一筆'))));
    } catch (x) { go.disabled = false; fail(x); }
  };
  const form = h('form', { class: 'mini-form', onsubmit: send }, h('h1', null, '記一筆'), input, nightBox, tpls, said, h('div', { class: 'mini-acts' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => {
    const [r] = rows(), q = new URLSearchParams(); if (r) for (const [k, v] of [['type', r.type], ['account', name(r)], ['to', r.type === 'transfer' ? (acct(r.to_account_id) || {}).name : ''], ['category', r.category], ['amount', r.ccy ? '' : r.amount], ['note', r.note], ['date', r.date]]) if (v) q.set(k, v);
    whole(`#/add${r ? `?${q}` : ''}`);
  } }, '完整的表單'), go));
  document.addEventListener('keydown', (e) => { const i = e.altKey && !e.ctrlKey && !e.shiftKey ? ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code) : -1; if (i >= 0 && three[i] && input.isConnected) { e.preventDefault(); use(three[i]); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) shut(); });
  main.append(form); nightPaint(); paint(); input.focus(); window.addEventListener('focus', () => { if (input.isConnected && document.activeElement === document.body) input.focus(); });
}
