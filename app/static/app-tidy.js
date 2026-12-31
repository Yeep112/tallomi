'use strict';
/* 1.81.64 (使用者 2026-12-18 18:43「全部都做，軟體盡量輕一點」) — 交易頁「整理」: the entries of the last 4 months that may need a look, in four
   parts (沒分類、沒備註、可能重複、金額特別大), each handled from here. Read only when 「整理」 is tapped (needScript in app.js); the list
   comes from GET /api/tidy (app/tidy.py), changes go through the usual bulk route, 「沒問題」 through POST /api/tidy/ok (kept with the book).
   Uses helpers from app.js at run time. */

async function tidyDialog() {
  let d = null, changed = false;
  const body = h('div', { class: 'tidy-box' }, h('p', { class: 'hint' }, '讀取中…'));
  const open = new Set(JSON.parse(lsGet('pw_tidy_open') || '["uncat"]'));
  const keepOpen = () => lsSet('pw_tidy_open', JSON.stringify([...open]));
  const day = (t) => `${+t.time.slice(5, 7)}/${+t.time.slice(8, 10)}`;
  const line = (t, extra) => h('span', { class: 'tidy-line' },
    h('span', { class: 'muted' }, day(t)), h('span', { class: 'tidy-what' }, t.note || t.category || '（沒有備註）'),
    h('small', { class: 'muted' }, t.account), extra || null,
    h('b', { class: 'num ' + (t.type === 'income' ? 'pos' : '') }, num(t.amount, t.currency)));
  const reload = async () => { try { d = await api('GET', '/api/tidy'); paint(); } catch (e) { body.replaceChildren(h('p', { class: 'neg' }, e.message)); } };
  const act = async (fn, msg) => { try { const r = await fn(); changed = true; if (msg) toast(msg, false, r && r.undo ? undoAction(r.undo) : undefined); await reload(); } catch (e) { fail(e); } };
  const bulk = (ids, action, extra) => api('POST', '/api/transactions/bulk', { ids, action, ...extra });
  const ok = (keys) => api('POST', '/api/tidy/ok', { keys });
  const part = (key, title, n, hint, kids) => {
    const det = h('details', { class: 'tidy-part', open: open.has(key) },
      h('summary', null, h('b', null, title), h('span', { class: 'tidy-n' + (n ? ' some' : '') }, String(n))),
      hint ? h('p', { class: 'hint' }, hint) : null, ...(n ? kids() : [h('p', { class: 'hint' }, '沒有，很好。')]));
    det.addEventListener('toggle', () => { if (det.open) open.add(key); else open.delete(key); keepOpen(); });
    return det;
  };
  const paint = () => {
    const cats = (S.st.cat_info && S.st.cat_info.expense) || S.st.categories || [];
    body.replaceChildren(
      h('p', { class: 'hint', style: 'margin:0 0 6px' }, `最近 ${Math.round(d.days / 30)} 個月（${d.since.slice(5).replace('-', '/')} 起）`),
      part('uncat', '沒分類', d.uncat_n, '勾選的一次改成同一個類別；點一筆打開來改。', () => {
        const pick = h('select', { name: 'tidy-cat', 'aria-label': '改成哪個類別' }, h('option', { value: '' }, '選類別…'), cats.map((c) => h('option', { value: c }, c)));
        const list = h('ul', { class: 'tidy-list' }, d.uncat.map((t) => h('li', null, h('label', { class: 'row-inline' },
          h('input', { type: 'checkbox', checked: true, 'data-id': t.id }), line(t)))));
        const go = h('button', { class: 'btn sm primary', type: 'button', onclick: () => {
          const ids = [...list.querySelectorAll('input:checked')].map((x) => +x.dataset.id);
          if (!pick.value) { toast('先選一個類別', true); pick.focus(); return; }
          if (!ids.length) { toast('先勾選要改的', true); return; }
          act(() => bulk(ids, 'category', { category: pick.value }), `已把 ${ids.length} 筆改成「${pick.value}」`);
        } }, '套用到勾選的');
        return [h('div', { class: 'row-inline tidy-do' }, pick, go), list];
      }),
      part('note', '沒備註', d.no_note_n, '寫一句之後找得到；不需要的按「不用」，之後不再列出。', () => [h('ul', { class: 'tidy-list' }, d.no_note.map((t) => {
        const inp = h('input', { name: 'tidy-note', maxlength: 200, placeholder: '寫備註', 'aria-label': `${day(t)} ${num(t.amount, t.currency)} 的備註` });
        const save = () => { const v = inp.value.trim(); if (v) act(() => bulk([t.id], 'note', { note: v })); };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
        return h('li', { class: 'tidy-note-row' }, line(t), h('span', { class: 'row-inline' }, inp,
          h('button', { class: 'btn sm', type: 'button', onclick: save }, '存'),
          h('button', { class: 'btn sm ghost', type: 'button', onclick: () => act(() => ok([`note:${t.id}`])) }, '不用')));
      }))]),
      part('dup', '可能重複', d.dupes_n, '同一天、同一個帳戶、同樣金額的兩筆。', () => [h('ul', { class: 'tidy-list' }, d.dupes.map((g) => h('li', { class: 'tidy-dup' },
        g.items.map((t) => h('button', { class: 'tidy-row', type: 'button', onclick: () => openTxDialog(t) }, line(t))),
        h('span', { class: 'row-inline' },
          h('button', { class: 'btn sm danger', type: 'button', onclick: () => act(() => bulk(g.items.slice(1).map((t) => t.id), 'delete'), '已刪掉重複的那筆') }, g.items.length > 2 ? `刪掉後面 ${g.items.length - 1} 筆` : '刪掉第二筆'),
          h('button', { class: 'btn sm ghost', type: 'button', onclick: () => act(() => ok([g.key])) }, '不是重複')))))]),
      part('big', '金額特別大', d.big_n, '比平常一筆支出大 5 倍以上的；確認沒記錯就按「沒問題」。', () => [h('ul', { class: 'tidy-list' }, d.big.map((t) => h('li', { class: 'tidy-big' },
        h('button', { class: 'tidy-row', type: 'button', onclick: () => openTxDialog(t) }, line(t, h('small', { class: 'tidy-times' }, `平常的 ${t.times} 倍`))),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => act(() => ok([`big:${t.id}`])) }, '沒問題'))))]));
  };
  const dlg = openDialog({ title: '整理交易', body, wide: true, headAct: lotteryButton('btn sm ghost') });
  dlg.addEventListener('close', () => { if (changed && typeof refresh === 'function') refresh(); });
  await reload();
  return dlg;
}
