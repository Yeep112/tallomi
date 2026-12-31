'use strict';
/* 1.81.130 (使用者 2026-12-30 18:48 選的第 5 項), read when it is opened (LAZY_JS; with app-scenes.js for the colours): 紅包、禮金簿 — who was given an envelope and who gave one, read from the notes the
   entries have anyway (app/gifts.py). An envelope for each person; the one that is picked says when and how much, both ways. Nothing about 白包 is red or festive. */
const GF_KIND = { red: '紅包', wed: '喜事', baby: '彌月', white: '白包', gift: '禮金' }, gfDay = (iso) => `${iso.slice(0, 4)}/${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
const gfSum = (x) => `${num(x.amount, x.currency)}${ccyTail(x.currency)}`;
function gfPack(P, white) {
  const red = (l, c) => scK(P.d ? l - .1 : l, c, 27), gold = scK(P.d ? .78 : .84, .115, 86), id = `gf${++scIds}`;
  if (white) { const q = (l) => scK(P.d ? l - .32 : l, .008, 90); return scSvg(84, 104, `<defs>${scGrad(id, q(.975), q(.93))}</defs><rect x="8" y="4" width="68" height="96" rx="4" fill="url(#${id})" stroke="${q(.8)}"/><path d="M8 26h68" stroke="${q(.82)}"/><rect x="33" y="38" width="18" height="50" rx="1.5" fill="none" stroke="${q(.72)}" stroke-width="1.4"/>`, ''); }
  return scSvg(84, 104, `<defs>${scGrad(id, red(.6, .19), red(.51, .185))}</defs><rect x="8" y="4" width="68" height="96" rx="6" fill="url(#${id})"/><path d="M8 24q34 24 68 0v-14a6 6 0 0 0-6-6H14a6 6 0 0 0-6 6z" fill="${red(.54, .18)}"/><path d="M8 24q34 24 68 0" fill="none" stroke="${gold}" stroke-width="1.6"/>
    <circle cx="42" cy="37" r="11" fill="${red(.5, .17)}" stroke="${gold}" stroke-width="2"/><rect x="38" y="33" width="8" height="8" fill="none" stroke="${gold}" stroke-width="1.8"/><path d="M20 84q11-13 22 0 11-13 22 0" fill="none" stroke="${gold}" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>`, '');
}
async function openGiftBook(who = '') {
  const box = h('div', { class: 'gf-box' }, h('p', { class: 'hint' }, '讀取中…')), dlg = openDialog({ title: '紅包、禮金簿', wide: true, body: box, cancelLabel: '關閉',
    extraFoot: h('button', { class: 'btn', type: 'button', style: 'margin-right:auto', onclick: () => { dlg.close(); openQuickAdd({ type: 'expense', seed: { note: '紅包 ' } }); } }, '＋ 記一筆') });
  let d; try { [d] = await Promise.all([api('GET', '/api/gifts'), needScript('app-scenes.js')]); } catch (e) { box.replaceChildren(h('p', { class: 'neg' }, e.message || String(e))); return dlg; }
  if (!d.people.length) { box.replaceChildren(h('p', null, '還沒有紅包或禮金的紀錄。'), h('p', { class: 'hint' }, '記帳時備註寫「紅包 外婆」「小明結婚禮金」這樣，這裡就會照人排好；下次再包給同一個人，旁邊會寫上次包多少。')); return dlg; }
  const base = d.base, P = scPal(), m = (v) => `${num(v, base)}${ccyTail(base)}`, card = h('div', { class: 'gf-card', role: 'group' }), grid = h('div', { class: 'gf-grid', role: 'group', 'aria-label': '每個人' }), s = d.season, again = d.again;
  let pick = who || S.gfWho || d.people[0].name; if (!d.people.some((p) => p.name === pick)) pick = d.people[0].name;
  const tell = () => {
    const p = d.people.find((x) => x.name === pick), last = p.items.find((x) => x.out && x.kind !== 'white'), more = p.items.length > 8 && !p.all;
    card.replaceChildren(h('div', { class: 'gf-head' }, h('b', null, p.name || '沒寫是誰'), h('span', { class: 'num' }, [p.given ? `包過 ${m(p.given)}` : '', p.got ? `收過 ${m(p.got)}` : ''].filter(Boolean).join('，'))),
      h('ul', { class: 'gf-list' }, (more ? p.items.slice(0, 8) : p.items).map((x) => h('li', null, h('span', { class: 'num' }, gfDay(x.date)), h('span', { class: 'gf-kind' }, x.ny ? '過年' : GF_KIND[x.kind]), h('span', { class: 'gf-note' }, x.note), h('span', { class: `num ${x.out ? '' : 'pos'}` }, `${x.out ? '包' : '收'} ${gfSum(x)}`)))),
      h('div', { class: 'row-inline' }, more ? h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { p.all = true; tell(); } }, `還有 ${p.items.length - 8} 筆`) : null,
        p.name && last ? h('button', { class: 'btn sm', type: 'button', onclick: () => { dlg.close(); openQuickAdd({ type: 'expense', seed: { note: last.note, amount: last.currency === ((acct(last.account_id) || {}).currency || base) ? String(last.amount) : '', category: last.category, account_id: last.account_id } }); } }, '再包一次') : null,
        p.name ? h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { document.querySelectorAll('dialog[open]').forEach((x) => x.close()); goTransactions({ q: p.name }); } }, '看交易') : null));
  };
  const paint = () => {
    grid.replaceChildren(...d.people.map((p) => h('button', { type: 'button', class: `gf-one${p.white ? ' plain' : ''}`, 'aria-pressed': String(p.name === pick), onclick: () => { pick = S.gfWho = p.name; paint(); tell(); if (isPhone()) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } },
      h('span', { class: 'gf-pic', 'aria-hidden': 'true' }, gfPack(P, p.white)), h('b', null, p.name || '沒寫是誰'), p.given ? h('span', { class: 'num' }, `包 ${num(p.given, base)}`) : null, p.got ? h('span', { class: 'num pos' }, `收 ${num(p.got, base)}`) : null)));
  };
  // the New Year: what it came to last time (from 45 days before), and from New Year's Eve all of them at once — looked over first
  const days = s ? Math.round((new Date(`${s.eve}T00:00`) - new Date(`${ymd(new Date())}T00:00`)) / 864e5) : 0, names = again ? again.items.map((x) => `${x.name || '沒寫是誰'} ${gfSum(x)}`) : [];
  const plan = again ? h('div', { class: 'gf-plan' }, h('b', null, days > 0 ? `離除夕還有 ${days} 天` : '過年'), h('span', null, `去年過年包給 ${again.items.length} 個人，共 `, h('b', { class: 'num' }, m(again.sum)), days > 0 ? '；先準備這麼多就差不多。' : '，今年還沒記。'), h('small', { class: 'hint' }, names.join('、')),
    days <= 0 ? h('button', { class: 'btn sm primary', type: 'button', onclick: () => needScript('app-lines.js').then(() => { dlg.close(); openEntryLines(again.items.map((x) => ({ type: 'expense', note: x.note.replace(/20\d\d年?/g, '').replace(/去年/g, '').trim() || `紅包 ${x.name}`, amount: String(x.amount), ccy: x.currency === ((acct(x.account_id) || {}).currency || base) ? '' : x.currency, category: x.category, account_id: x.account_id })), { title: '照去年的記' }); }, fail) }, '照去年的記，先看過') : null) : null;
  const y = d.years[0], year = y ? h('p', { class: 'gf-year' }, `${y[0]} 年包出去 `, h('b', { class: 'num' }, m(y[1])), y[2] ? ['，收到 ', h('b', { class: 'num pos' }, m(y[2]))] : null, d.years.length > 1 ? h('span', { class: 'hint gf-years' }, d.years.slice(1, 4).map((x) => h('span', null, `${x[0]} 年 ${num(x[1], base)}`))) : null) : null;
  paint(); tell(); box.replaceChildren(...[plan, year, grid, card, h('p', { class: 'hint' }, '照備註裡的名字排的：寫「紅包 外婆」「小明結婚禮金」就會自己歸到那個人。只在你的帳本裡看得到。')].filter(Boolean));
  return dlg;
}
