/* Tallomi 1.81.131 — 朋友先付 (使用者 2026-12-30 23:17, 建議 1): whom you owe, on the 代墊 page (loaded when there is somebody). The entry itself is made in 記一筆 (oweField, app-advance.js); the
   book's side is app/owe.py. d.owe of GET /api/advances: {account_id, currency, people: [{who, left, items: [an entry + owe_left, what of it is not paid back]}]}. */
'use strict';

const oweName = (who) => who || '沒寫是誰', oweMoney = (v, c) => `${num(v, c)}${ccyTail(c)}`;
// what he owes you in the currency you owe him in: that much can be set off
function oweHis(d, who) {
  return [...d.items, ...(d.bills || []).flatMap((b) => b.shares.map((x) => ({ currency: b.currency, ...x })))].filter((x) => who && x.advance === 'friend' && x.counterparty === who && x.currency === d.owe.currency && (x.state === 'open' || x.state === 'partial')).reduce((s, x) => s + (Number(x.remaining) || 0), 0);
}
const oweBack = (ids) => ({ label: '復原', run: async () => { try { for (const id of ids) await api('DELETE', `/api/transactions/${id}`); await afterChange('已復原'); } catch (e) { fail(e); } } });
// 還他: which account it goes from, how much (all of it to begin with). Only written down: the money is his to be given by hand
function openOwePay(who, left, ccy, amount = left, his = 0) {
  const same = activeAccounts().filter((a) => a.currency === ccy && !a.stock), start = [Number(lsGet('pw_owe_from')), S.entry.account_id].find((id) => same.some((a) => a.id === id));
  if (!same.length) { toast(`要還的是 ${ccy}，先新增一個 ${ccy} 的帳戶`, true); return null; }
  const m = { amount: String(amount), account_id: start || same[0].id, time: nowLocal().slice(0, 16) };
  return openDialog({ title: `還錢給${oweName(who)}`,
    body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('p', { class: 'hint', style: 'margin:0' }, `你還欠 ${oweMoney(left, ccy)}。這裡只是記帳，錢要你自己拿給他或轉給他；花費在他付的那天已經算過，不會再算一次。${his > 0 ? `他也欠你 ${oweMoney(his, ccy)}：先按「互相抵」，${his < left ? `就只要還 ${oweMoney(left - his, ccy)}` : '就不用還了'}。` : ''}`),
      h('div', { class: 'grid2' },
        h('label', { class: 'field' }, h('span', null, `還多少（${ccy}）`), h('input', { class: 'amt', name: 'owe-amount', inputmode: 'decimal', autocomplete: 'off', value: m.amount, 'aria-label': '還多少', oninput: (e) => { m.amount = e.target.value; } })),
        h('label', { class: 'field' }, h('span', null, '從哪個帳戶'), h('select', { name: 'owe-from', 'aria-label': '從哪個帳戶還', onchange: (e) => { m.account_id = +e.target.value; } }, same.map((a) => h('option', { value: a.id, selected: a.id === m.account_id }, a.name)))),
        h('label', { class: 'field' }, h('span', null, '時間'), h('input', { type: 'datetime-local', value: m.time, 'aria-label': '時間', oninput: (e) => { m.time = e.target.value; } })))),
    primary: { label: '記下還錢', run: async () => {
      const r = await api('POST', '/api/owe/pay', { who, amount: m.amount, account_id: m.account_id, time: m.time || undefined });
      lsSet('pw_owe_from', String(m.account_id)); S.scalePaid = Date.now();
      await afterChange(r.left > 0 ? `記下了，還欠${oweName(who)} ${oweMoney(r.left, ccy)}` : `還清了，和${oweName(who)}平了`, oweBack(r.ids));
    } } });
}
// 互相抵: no money changes hands; as much as both sides have
async function oweOffset(who, ccy) {
  try { const r = await api('POST', '/api/owe/offset', { who }); S.scalePaid = Date.now(); await afterChange(`互相抵掉 ${oweMoney(r.amount, ccy)}${r.left > 0 ? `，還欠${who} ${oweMoney(r.left, ccy)}` : ''}`, oweBack(r.ids)); } catch (e) { fail(e); }
}
const oweOffBtn = (d, p) => { const v = Math.min(oweHis(d, p.who), p.left); return v > 0 ? h('button', { type: 'button', class: 'btn sm owe-off', title: `他也欠你 ${oweMoney(oweHis(d, p.who), d.owe.currency)}：各自少還這麼多，不用真的拿錢`, onclick: () => oweOffset(p.who, d.owe.currency) }, `互相抵 ${num(v, d.owe.currency)}`) : null; };

const owePayBtn = (d, p) => h('button', { type: 'button', class: 'btn sm primary owe-pay', onclick: () => openOwePay(p.who, p.left, d.owe.currency, p.left, oweHis(d, p.who)) }, '還他');

function oweSection(d, who, scales) {
  const c = d.owe.currency, list = d.owe.people.filter((p) => (!who || p.who === who) && !(scales && p.who && p.left > 0)), open = S.oweOpen || (S.oweOpen = new Set()); if (!list.length) return null;
  const one = (p) => {
    const less = p.left < 0, items = h('ul', { class: 'owe-items' }, p.items.map((t) => h('li', null, h('button', { type: 'button', class: 'owe-it', title: '點一下編輯這筆', onclick: () => openTxDialog(t) }, t.type === 'expense' ? catChip(t.category, 'sm') : typeChip(t.type),
      h('span', null, t.note || t.category || '沒有備註', h('small', { class: 'muted' }, sayTime(t.time).split(' ')[0])), h('b', { class: 'num' }, oweMoney(Math.abs(t.owe_left), c), Math.abs(t.owe_left) < Math.abs(t.amount) - 1e-6 && t.type === 'expense' ? h('small', { class: 'muted' }, `原本 ${num(t.amount, c)}`) : null)))));
    const last = p.items[0], row = h('div', { class: 'owe-row', 'data-who': p.who }), main = h('button', { type: 'button', class: 'owe-main', onclick: () => turn() },
      h('i', { class: 'adv-av', style: `--av:${advFaceColor(p.who)}`, 'aria-hidden': 'true' }, [...oweName(p.who)][0]), h('span', { class: 'owe-who' }, h('b', null, oweName(p.who)), h('small', { class: 'muted' }, less ? '還的比他付的多，看一下是不是記錯了' : `${p.items.length} 筆${last ? `・${last.note || last.category || sayTime(last.time).split(' ')[0]}` : ''}`)),
      h('b', { class: `num owe-sum${less ? '' : ' neg'}` }, less ? `多還 ${oweMoney(-p.left, c)}` : oweMoney(p.left, c)), h('span', { class: 'set-chev', 'aria-hidden': 'true' }, '›'));
    const turn = (keep) => { if (!keep) { if (open.has(p.who)) open.delete(p.who); else open.add(p.who); } const on = open.has(p.who); items.hidden = !on; row.classList.toggle('open', on); main.setAttribute('aria-expanded', String(on)); };
    row.append(main, h('div', { class: 'owe-acts' }, less ? null : [oweOffBtn(d, p), owePayBtn(d, p)]), items); turn(true); return row;
  };
  const sum = list.reduce((s, p) => s + Math.max(0, p.left), 0);
  return h('section', { class: 'section owe-sec' }, h('div', { class: 'section-head' }, h('h2', null, '你欠朋友的'), list.length > 1 ? h('b', { class: 'num neg' }, `共 ${oweMoney(sum, c)}`) : null), h('div', { class: 'owe-list' }, list.map(one)));
}
