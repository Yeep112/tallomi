/* Tallomi 1.81.133 — 會拿回來的錢 (使用者 2026-12-31 09:43 選的第 5 項「押金、保證金」; the book's side is app/comeback.py): the lockers on the 代墊 page, and 「拿回來了」. Loaded when something lies with
   somebody. The question on its day stands on the overview (comebackBanner, app-tiles.js); it is put in with 記一筆 → 這筆是 → 會拿回來的錢 (advanceField, app-advance.js).
   d.kept of GET /api/advances: entries with remaining, due, due_in (days until it can be fetched; null: no day written); d.refunds: the same for purchases that were sent back (refund: true). */
'use strict';

const lkDay = (iso) => `${iso.slice(0, 4) === String(new Date().getFullYear()) ? '' : `${iso.slice(0, 4)}/`}${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`, lkSum = (v, c) => `${num(v, c)}${ccyTail(c)}`;
const lkName = (x) => x.what || x.note || x.category || x.counterparty || '寄放的錢';
const lkWhen = (x) => (x.due_in == null ? '' : x.due_in > 0 ? `${lkDay(x.due)} ${x.refund ? '會退' : '拿'}` : x.due_in === 0 ? (x.refund ? '今天會退' : '今天可以拿') : `${x.refund ? '等了' : '過了'} ${-x.due_in} 天`), lkOpen = (x) => (x.refund ? openRefundDialog(x) : openComeback(x));      // (1.81.133 等退款: a purchase that was sent back stands among them, app-refund.js)
const lkNew = () => openQuickAdd({ type: 'expense', title: '寄放一筆', seed: { type: 'expense', advance: 'back' } });

// 拿回來了: how much, into which account, on which day. Less than was left: the rest was kept (an expense of that day), or it is still to come
function openComeback(x) {
  const name = lkName(x), who = x.who || x.counterparty || '', left = Number(x.remaining != null ? x.remaining : x.amount), ccy = x.currency, same = activeAccounts().filter((a) => a.currency === ccy && !a.stock);
  if (!same.length) { toast(`要拿回來的是 ${ccy}，先新增一個 ${ccy} 的帳戶`, true); return null; }
  const m = { amount: String(left), account_id: (same.find((a) => a.id === x.account_id) || same[0]).id, day: ymd(new Date()), gone: null, category: x.category || '' }, val = () => Number(String(m.amount).replace(/,/g, '')) || 0;
  const cats = [...new Set([...(m.category ? [m.category] : []), ...((S.st.cat_info && S.st.cat_info.expense) || S.st.categories || [])])];
  const less = h('div', { class: 'lkr-less', hidden: true }), paint = () => {
    const miss = Math.round((left - val()) * 100) / 100; less.hidden = !(val() > 0 && miss > 0); if (less.hidden) { less.replaceChildren(); return; }
    less.replaceChildren(h('b', null, `少了 ${lkSum(miss, ccy)}`), h('div', { class: 'seg', role: 'group', 'aria-label': '少的那些' }, [[true, '被扣掉了'], [false, '之後還會拿']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(m.gone === k), onclick: () => { m.gone = k; paint(); } }, l))),
      m.gone ? h('label', { class: 'field' }, h('span', null, '扣掉的記成哪一類花費'), h('select', { name: 'lkr-cat', 'aria-label': '扣掉的記成哪一類花費', onchange: (e) => { m.category = e.target.value; } }, h('option', { value: '' }, '未分類'), cats.map((c) => h('option', { value: c, selected: c === m.category }, c)))) : null,
      m.gone === false ? h('p', { class: 'hint' }, '剩下的留在寄放的錢裡，哪天拿可以再改。') : null);
  };
  const back = (ids) => ({ label: '復原', run: async () => { try { for (const id of ids) await api('DELETE', `/api/transactions/${id}`); await afterChange('已復原'); } catch (e) { fail(e); } } });
  const dlg = openDialog({ title: `拿回來了：${name}`,
    body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('p', { class: 'hint', style: 'margin:0' }, `${who && who !== name ? `在${who}那裡，` : ''}還沒拿回來的是 ${lkSum(left, ccy)}。拿回來不算收入。`),
      h('div', { class: 'grid2' },
        h('label', { class: 'field' }, h('span', null, `拿回多少（${ccy}）`), h('input', { class: 'amt', name: 'lkr-amount', inputmode: 'decimal', autocomplete: 'off', value: m.amount, 'aria-label': '拿回多少', oninput: (e) => { m.amount = e.target.value; paint(); } })),
        h('label', { class: 'field' }, h('span', null, '進哪個帳戶'), h('select', { name: 'lkr-acct', 'aria-label': '進哪個帳戶', onchange: (e) => { m.account_id = +e.target.value; } }, same.map((a) => h('option', { value: a.id, selected: a.id === m.account_id }, a.name)))),
        h('label', { class: 'field' }, h('span', null, '哪一天'), h('input', { type: 'date', name: 'lkr-day', value: m.day, max: '2999-12-31', 'aria-label': '哪一天拿回來', oninput: (e) => { m.day = e.target.value; } }))), less),
    extraFoot: h('span', { class: 'row-inline', style: 'margin-right:auto' }, h('button', { class: 'btn', type: 'button', onclick: () => lkLost(x, name, left, ccy, () => dlg.close()) }, '拿不回來了'),
      x.time ? h('button', { class: 'btn ghost', type: 'button', onclick: () => { dlg.close(); openTxDialog(x); } }, '改這筆') : null),
    primary: { label: '記下', run: async () => {
      const miss = Math.round((left - val()) * 100) / 100;
      if (val() > 0 && miss > 0 && m.gone == null) throw new Error(`少了 ${lkSum(miss, ccy)}：選一下是被扣掉了，還是之後還會拿`);
      const r = await api('POST', `/api/advances/${x.id}/comeback`, { amount: m.amount, account_id: m.account_id, time: m.day ? `${m.day}T${nowLocal().slice(11, 16)}` : undefined, gone: miss > 0 && !!m.gone, category: m.gone ? m.category : '' });
      await afterChange(r.gone ? `拿回 ${lkSum(val(), ccy)}，被扣的 ${lkSum(r.gone, ccy)} 記成花費` : r.closed ? `「${name}」全部拿回來了` : `拿回 ${lkSum(val(), ccy)}，還有 ${lkSum(miss, ccy)} 沒拿`, back(r.ids));
    } } });
  paint(); return dlg;
}
async function lkLost(x, name, left, ccy, done) {
  const ok = await confirmBox({ title: '拿不回來了？', confirmLabel: '改成花費', danger: true, message: h('p', null, `「${name}」還有 ${lkSum(left, ccy)} 沒拿回來。改成花費以後，會算在當初付出去${x.time ? `的 ${lkDay(x.time.slice(0, 10))}` : '那天'}，不是今天。之後可以在代墊頁的「已結清」重新打開。`) });
  if (!ok) return;
  try { await api('POST', `/api/advances/${x.id}/write-off`); done(); await afterChange(`「${name}」改成花費了`, { label: '復原', run: async () => { try { await api('POST', `/api/advances/${x.id}/reopen`); await afterChange('已復原'); } catch (e) { fail(e); } } }); } catch (e) { fail(e); }
}

// What lies somewhere, on the 代墊 page: a wall of lockers (with the balance), or a line each (原本). A door that can be opened today stands ajar
function lockerSection(d, picture) {
  const kept = [...(d.kept || []), ...(d.refunds || [])].sort((a, b) => ((a.due || '9') < (b.due || '9') ? -1 : 1)); if (!kept.length) return null;
  const by = {}; kept.forEach((x) => { by[x.currency] = (by[x.currency] || 0) + Number(x.remaining); });
  const head = h('div', { class: 'section-head' }, h('h2', null, '會拿回來的錢'), h('span', { class: 'head-btns' }, h('b', { class: 'num' }, Object.entries(by).map(([c, v]) => lkSum(v, c)).join('、')), h('button', { type: 'button', class: 'btn sm ghost', onclick: lkNew }, '＋ 寄放一筆')));
  const now = (x) => x.due_in != null && x.due_in <= 0, sub = (x) => [x.counterparty && x.counterparty !== lkName(x) ? x.counterparty : '', lkWhen(x) || (x.refund ? '等退款' : `${lkDay(x.time.slice(0, 10))} 放的`)].filter(Boolean);
  const note = h('p', { class: 'hint lkr-note' }, [(d.kept || []).length ? '押金、保證金這些不算花費，也不算進預算。' : '', (d.refunds || []).length ? '等退款的先照舊算花費，退回來那天才扣掉。' : ''].join(''));
  if (!picture) return h('section', { class: 'section lkr-sec' }, head, h('div', { class: 'lkr-rows' }, kept.map((x) => h('div', { class: 'lkr-row' + (now(x) ? ' now' : '') },
    h('button', { type: 'button', class: 'lkr-main', title: '點一下編輯這筆', onclick: () => openTxDialog(x) }, h('b', null, lkName(x)), h('small', { class: 'muted' }, sub(x).join('・'))), h('b', { class: 'num' }, lkSum(x.remaining, x.currency)),
    h('button', { type: 'button', class: 'btn sm primary', onclick: () => lkOpen(x) }, x.refund ? '進來了' : '拿回來了')))), note);
  const P = scPal(), cols = Math.max(3, Math.min(6, isPhone() ? 3 : kept.length + 1)), empty = (cols - (kept.length % cols)) % cols;
  const wall = h('div', { class: 'lkr-wall' + (P.d ? ' night' : ''), style: `--n:${cols};--w1:${P.area(2)};--w2:${P.area(3)};--d1:${P.d ? P.key(.5) : P.key(.86)};--d2:${P.d ? P.key(.42) : P.key(.78)};--e:${P.key(P.d ? .3 : .62)}` },
    kept.map((x, i) => h('button', { type: 'button', class: 'lkr' + (now(x) ? ' ajar' : '') + (x.refund ? ' rf' : ''), 'data-id': String(x.id), 'aria-label': `${lkName(x)} ${x.refund ? '的退款 ' : ''}${lkSum(x.remaining, x.currency)}，${sub(x).join('，')}。點一下記${x.refund ? '退款' : '拿回來'}`,
      onclick: (e) => { const el = e.currentTarget; if (el.classList.contains('open')) return; el.classList.add('open'); setTimeout(() => { const dlg = lkOpen(x); if (dlg) dlg.addEventListener('close', () => el.classList.remove('open')); else el.classList.remove('open'); }, typeof skinCalm === 'function' && skinCalm() ? 0 : 170); } },
      h('span', { class: 'lkr-in', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('span', { class: 'lkr-door' }, h('i', { class: 'lkr-vent', 'aria-hidden': 'true' }), h('span', { class: 'lkr-no', 'aria-hidden': 'true' }, String(i + 1)),
        h('span', { class: 'lkr-tag' }, h('b', null, lkName(x)), h('span', { class: 'num' }, lkSum(x.remaining, x.currency)), h('small', null, lkWhen(x) || (x.refund ? '等退款' : lkDay(x.time.slice(0, 10))))), h('i', { class: 'lkr-knob', 'aria-hidden': 'true' })))),
    Array.from({ length: empty }, (_, i) => h('span', { class: 'lkr off', 'aria-hidden': 'true' }, h('span', { class: 'lkr-door' }, h('i', { class: 'lkr-vent' }), h('span', { class: 'lkr-no' }, String(kept.length + i + 1)), h('i', { class: 'lkr-knob' })))));
  return h('section', { class: 'section lkr-sec' }, head, wall, note);
}
