/* Tallomi 1.81.136 — 月底先看下個月 (使用者 2026-12-31 19:46「1-21都做」的第 6 項; the book's side is app/nextmonth.py): what has to be paid, what is planned and what is left to spend, on one sheet.
   The line on the overview is nextBanner (app-tiles.js): from the 25th until it was looked at. Loaded when it is opened. */
'use strict';

const nxDay = (iso) => { const d = new Date(`${iso}T12:00`); return `${d.getMonth() + 1}/${d.getDate()}（${'日一二三四五六'[d.getDay()]}）`; };
// The month as a line of days: what goes out stands on it (the bigger the taller), what comes in is green, the plans lie under it
function nxStrip(d) {
  const N = 'http://www.w3.org/2000/svg', el = (t, a, k = []) => { const e = document.createElementNS(N, t); Object.entries(a).forEach(([x, v]) => e.setAttribute(x, v)); k.forEach((c) => e.append(c)); return e; };
  const days = +d.to.slice(8, 10), W = days * 10, sum = {}, add = (l, key) => l.forEach((p) => { const n = +p.day.slice(8, 10), o = sum[n] || (sum[n] = { out: 0, card: 0, in: 0 }); o[key(p)] += p.amount; });
  add(d.pays, (p) => (p.on_card ? 'card' : 'out')); add(d.comes, () => 'in');
  const top = Math.max(1, ...Object.values(sum).map((o) => Math.max(o.out + o.card, o.in))), tall = (v) => (isHidden() ? 26 : 5 + 39 * Math.sqrt(v / top)), kids = [];      // (amounts hidden: the picture does not tell them either)
  for (let n = 1; n <= days; n++) if ([0, 6].includes(new Date(`${d.month}-${String(n).padStart(2, '0')}T12:00`).getDay())) kids.push(el('rect', { x: (n - 1) * 10, y: 0, width: 10, height: 50, class: 'nx-we' }));
  Object.entries(sum).forEach(([n, o]) => {
    const x = (n - 1) * 10, out = o.out + o.card, both = out && o.in, w = both ? 4 : 7, at = (v, dx, c) => kids.push(el('rect', { x: x + dx, y: 50 - tall(v), width: w, height: tall(v), rx: 1.6, class: c }));
    if (out) at(out, both ? 1 : 1.5, o.out ? 'nx-out' : 'nx-card'); if (o.in) at(o.in, both ? 5 : 1.5, 'nx-in');
  });
  kids.push(el('line', { x1: 0, x2: W, y1: 50.5, y2: 50.5, class: 'nx-line' }));
  const ends = [0, 0];
  d.items.forEach((o) => {
    const a = o.occ < d.from ? 1 : +o.occ.slice(8, 10), b = o.end > d.to ? days : +o.end.slice(8, 10), row = ends[0] < a ? 0 : ends[1] < a ? 1 : -1; if (row < 0) return;
    ends[row] = b; kids.push(el('rect', { x: (a - 1) * 10 + 1, y: 54 + row * 6, width: (b - a + 1) * 10 - 2, height: 4, rx: 2, style: `fill:${o.color || EV_COLOR.other}` }));
  });
  [1, 8, 15, 22, 29].filter((n) => n <= days).forEach((n) => { const t = el('text', { x: (n - 1) * 10 + 5, y: 76, class: 'nx-n' }); t.textContent = n; kids.push(t); });
  return el('svg', { viewBox: `0 0 ${W} 79`, class: 'nx-strip', 'aria-hidden': 'true' }, kids);
}
async function openNextMonth(from) {
  let d;
  try { d = await api('GET', '/api/next-month'); if (typeof dkInto === 'function') d = await dkInto(d, d.from, d.to); } catch (e) { fail(e); return null; }
  const base = d.base, m = +d.month.slice(5), s = d.spend, money = (v) => `${num(v, base)}${ccyTail(base)}`, cards = d.pays.filter((p) => p.on_card), dlg = {};
  const go = (href) => () => { dlg.el.close(); location.hash = href; };
  const line = (p) => h('li', null, h('span', { class: 'nx-d' }, nxDay(p.day)), h('span', { class: 'nx-w' }, p.kind === 'card' ? `${p.name} 卡費` : p.name, p.so_far ? h('small', null, '還沒出帳，到現在刷的') : p.about ? h('small', null, '上次的金額，到那天再問你') : p.on_card ? h('small', null, `刷 ${p.account}`) : null),
    h('b', { class: 'num' + (p.on_card ? ' muted' : '') }, num(p.amount, base)));
  const part = (cls, title, value, ...kids) => h('section', { class: `nx-part ${cls}` }, h('div', { class: 'nx-h' }, h('h4', null, title), value), ...kids);
  const list = (l) => { const ul = h('ul', { class: 'nx-l' }, l.slice(0, 6).map(line)); if (l.length > 6) ul.append(h('li', { class: 'nx-more' }, h('button', { type: 'button', class: 'btn sm ghost', onclick: () => ul.replaceChildren(...l.map(line)) }, `還有 ${l.length - 6} 項`))); return ul; };
  const why = !s ? null : s.from === 'budget' ? `預算 ${num(s.all, base)}` : `平常進帳 ${num(s.all, base)}`, held = s ? [s.fixed ? `每月固定的 ${num(s.fixed, base)}（${s.names.slice(0, 3).join('、')}${s.names.length > 3 ? '等' : ''}）` : '', s.plans ? `行程的 ${num(s.plans, base)}` : ''].filter(Boolean) : [];
  const body = h('div', { class: 'nx' }, d.pays.length + d.comes.length + d.items.length ? nxStrip(d) : null,
    part('out', '要繳', h('b', { class: 'num' }, money(d.out)), d.pays.length ? list(d.pays) : h('p', { class: 'hint' }, '沒有排到要繳的。'), cards.length ? h('p', { class: 'hint' }, '刷卡的會在之後的卡費裡，沒有加進來。') : null,
      d.comes.length ? h('p', { class: 'nx-come' }, `會進帳 `, h('b', { class: 'num pos' }, money(d.in)), `：${d.comes.slice(0, 3).map((p) => p.name).join('、')}${d.comes.length > 3 ? ` 等 ${d.comes.length} 項` : ''}`) : null),
    part('plan', d.items.length ? `排了 ${d.items.length} 件事` : '還沒排行程', d.planned ? h('span', { class: 'hint' }, `預計花 ${num(d.planned, base)}`) : null,
      d.items.length ? h('div', { class: 'ev-list nx-ev' }, d.items.slice(0, 6).map((o) => evRow(o, { showDay: true, onChange: () => { dlg.el.close(); openNextMonth(); } }))) : null,
      d.items.length > 6 ? h('button', { type: 'button', class: 'btn sm ghost', onclick: go(`#/calendar/${d.from}`) }, `還有 ${d.items.length - 6} 件，到月曆看`) : null),
    s ? part('left' + (s.left < 0 ? ' over' : ''), s.left < 0 ? (s.from === 'budget' ? '預算會超過' : '比平常進帳多') : '還能花', h('b', { class: 'num' }, money(Math.abs(Math.round(s.left)))),
      h('p', { class: 'hint' }, why, held.length ? `，先留${held.join('和')}` : '', s.left > 0 ? `。一天大約 ${num(Math.floor(s.day), base)}。` : '。')) : null,
    d.missing_rates.length ? h('p', { class: 'hint' }, `缺 ${d.missing_rates.join('、')} 匯率的沒有算進去。`) : null);
  dlg.el = openDialog({ title: `先看 ${m} 月`, closeLabel: '看過了', body, extraFoot: h('button', { class: 'btn', type: 'button', style: 'margin-right:auto', onclick: go(`#/calendar/${d.from}`) }, `${m} 月的月曆`) });
  dlg.el.classList.add('nx-dlg');
  if (from === 'line') dlg.el.addEventListener('close', () => nextSeen(true), { once: true });
  return dlg.el;
}

// ---- 第 8 項 年繳攤平 (app/spread.py): which payments the reports spread over the months they are for, and others that could be
async function openSpread() {
  let d; try { d = await api('GET', '/api/spread'); } catch (e) { fail(e); return null; }
  const box = h('div', { class: 'sprd' }), WHY = { rule: '定期交易', again: '每年都有' }, LONG = [[0, '不攤'], [3, '3 個月'], [6, '半年'], [12, '一年'], [24, '兩年']]; let changed = false;
  const row = (x) => h('li', null, h('span', { class: 'sprd-w' }, h('b', null, x.name), h('small', null, `${rfDay(x.day)}　${num(x.amount, x.currency)}${ccyTail(x.currency)}`, x.months ? `，一個月 ${num(x.each, x.currency)}` : '', x.months && WHY[x.why] ? `　${WHY[x.why]}` : '')),
    h('select', { 'aria-label': `${x.name} 攤多久`, onchange: async (e) => { const el = e.target; el.disabled = true; try { d = await api('PUT', '/api/spread', { id: x.id, months: Number(el.value) }); changed = true; paint(); } catch (err) { el.disabled = false; el.value = String(x.months); fail(err); } } }, LONG.map(([n, l]) => h('option', { value: String(n), selected: n === x.months }, l))));
  const paint = () => box.replaceChildren(h('p', { class: 'hint' }, '付一次用好幾個月的，分到每個月看：從付的那個月開始算，還沒到的月份不算。只有報表這樣看，帳、預算和總覽都照實際付的那天。'),
    h('label', { class: 'tally-toggle' }, h('input', { type: 'checkbox', checked: d.on, onchange: async (e) => { const el = e.target; try { d = await api('PUT', '/api/spread', { on: el.checked }); changed = true; paint(); } catch (err) { el.checked = !el.checked; fail(err); } } }), h('span', null, '報表用攤平的看')),
    h('h4', null, d.items.length ? `攤平的 ${d.items.length} 筆` : '還沒有要攤的'), d.items.length ? h('ul', { class: 'sprd-l' }, d.items.map(row)) : h('p', { class: 'hint' }, '定期交易裡每年、每半年、每季的，和備註寫了「年繳」「半年繳」的會自己放進來。'),
    ...(d.more.length ? [h('h4', null, '要不要也攤'), h('ul', { class: 'sprd-l' }, d.more.map(row))] : []));
  paint(); const dlg = openDialog({ title: '年繳攤到每個月', body: box }); dlg.classList.add('sprd-dlg');
  dlg.addEventListener('close', () => { if (changed) afterChange(''); }, { once: true }); return dlg;
}

// ---- 第 9 項 旅行比一比 (app/tripvs.py): two trips, each a trolley with its luggage — a case is what one day cost for one thing, so the taller pile is the dearer trip
const TVS = { stay: ['住', '🛏️', '#A9B8E8'], eat: ['吃', '🍜', '#F6C08E'], move: ['交通', '🚆', '#9ED3C4'], see: ['玩', '🎡', '#D9B3E0'], buy: ['買', '🛍️', '#F2A9A9'], else: ['其他', '📦', '#CFCFCF'] }, TVS_ORDER = ['stay', 'eat', 'move', 'see', 'buy', 'else'];
function tvsPicture(d) {
  const N = 'http://www.w3.org/2000/svg', el = (t, a, ...k) => { const e = document.createElementNS(N, t); Object.entries(a).forEach(([x, v]) => e.setAttribute(x, v)); e.append(...k); return e; }, hid = isHidden(), base = d.base, kids = [];
  const top = Math.max(1, d.a.day, d.b.day), ROOM = 138, FLOOR = 178;
  [d.a, d.b].forEach((t, i) => {
    const x = i ? 176 : 24, w = 120, have = TVS_ORDER.filter((k) => t.each[k] > 0); let y = FLOOR;
    have.forEach((k, n) => {
      const tall = hid ? ROOM / 6 : Math.max(7, t.each[k] / top * ROOM), inset = Math.min(14, n * 4), g = el('g', {}); y -= tall;
      g.append(el('rect', { x: x + inset, y: y + .8, width: w - inset * 2, height: tall - 1.6, rx: Math.min(6, tall / 3), fill: TVS[k][2], stroke: 'rgba(43,35,32,.35)', 'stroke-width': 1 }));
      if (tall >= 24) [26, w - inset * 2 - 30].forEach((sx) => g.append(el('rect', { x: x + inset + sx, y: y + .8, width: 4, height: tall - 1.6, fill: 'rgba(43,35,32,.13)' })));      // (its straps)
      if (tall >= 15) { const s = el('text', { x: x + w / 2, y: y + tall / 2 + 4.4, class: 'tvs-t' }); s.textContent = `${TVS[k][0]}${hid ? '' : ` ${num(Math.round(t.each[k]), base)}`}`; g.append(s); }
      kids.push(g);
    });
    const say = el('text', { x: x + w / 2, y: y - 9, class: 'tvs-d' }); say.textContent = num(Math.round(t.day), base); kids.push(say);
    kids.push(el('path', { d: i ? `M ${x + w + 6} ${FLOOR - 74} V ${FLOOR + 3} H ${x - 4}` : `M ${x - 6} ${FLOOR - 74} V ${FLOOR + 3} H ${x + w + 4}`, class: 'tvs-c' }), ...[x + 12, x + w - 12].map((cx) => el('circle', { cx, cy: FLOOR + 10, r: 5, class: 'tvs-w' })));
  });
  return el('svg', { viewBox: '0 0 320 196', class: 'tvs-pic', role: 'img', 'aria-label': hid ? '兩趟旅行一天的花費' : `一天的花費：${d.a.tag} ${num(Math.round(d.a.day), base)}，${d.b.tag} ${num(Math.round(d.b.day), base)}` }, ...kids);
}
async function openTripVs(tag) {
  const m = { a: tag || '', b: '', da: '', db: '' }, box = h('div', { class: 'tvs' }); let seq = 0;
  const load = async () => {
    const mine = ++seq; let d; try { d = await api('GET', `/api/trips/compare?${new URLSearchParams(Object.fromEntries(Object.entries(m).filter(([, v]) => v !== '')))}`); } catch (e) { fail(e); return; }
    if (mine !== seq) return; if (d.a) m.a = d.a.tag; if (d.b) m.b = d.b.tag; paint(d);
  };
  const paint = (d) => {
    if (!d.b) { box.replaceChildren(h('p', { class: 'hint' }, '要有兩個標籤才能比。下一趟記帳時加上標籤，就能和這一趟比。')); return; }
    const base = d.base, who = (k) => h('select', { name: `tvs-${k}`, 'aria-label': k === 'a' ? '第一趟' : '第二趟', onchange: (e) => { const o = k === 'a' ? 'b' : 'a'; if (m[o] === e.target.value) { m[o] = m[k]; m[`d${o}`] = m[`d${k}`]; } m[k] = e.target.value; m[`d${k}`] = ''; load(); } },
      [['旅行', true], ['其他標籤', false]].map(([l, trip]) => { const xs = d.choices.filter((x) => x.trip === trip); return xs.length ? h('optgroup', { label: l }, xs.map((x) => h('option', { value: x.tag, selected: x.tag === m[k] }, x.tag))) : null; }));
    const days = (k) => { const t = d[k], step = (n) => h('button', { type: 'button', class: 'tvs-s', 'aria-label': `${t.tag} ${n > 0 ? '多' : '少'}算一天`, disabled: t.days + n < 1, onclick: () => { m[`d${k}`] = String(t.days + n); load(); } }, n > 0 ? '＋' : '−'); return h('span', { class: 'tvs-days' }, step(-1), h('b', { class: 'num' }, `${t.days} 天`), step(1)); };
    const row = (l, a, b, cls = '') => h('div', { class: `tvs-r ${cls}` }, h('span', { class: 'num' + (a > b ? ' more' : '') }, a ? num(Math.round(a), base) : '—'), h('span', { class: 'tvs-k' }, l), h('span', { class: 'num' + (b > a ? ' more' : '') }, b ? num(Math.round(b), base) : '—'));
    const gap = Math.round(Math.abs(d.a.day - d.b.day)), [less, more] = d.a.day <= d.b.day ? [d.a, d.b] : [d.b, d.a], big = TVS_ORDER.map((k) => [k, more.each[k] - less.each[k]]).sort((x, y) => y[1] - x[1])[0];
    box.replaceChildren(h('div', { class: 'tvs-who' }, who('a'), h('span', { class: 'muted' }, '和'), who('b')), tvsPicture(d),
      h('p', { class: 'tvs-say' }, gap < 1 ? '兩趟一天花的差不多。' : [h('b', null, less.tag), '一天少花 ', h('b', { class: 'num' }, num(gap, base)), big[1] >= 1 ? `，差最多的是「${TVS[big[0]][0]}」。` : '。']),
      h('div', { class: 'tvs-tab' }, h('div', { class: 'tvs-r' }, days('a'), h('span', { class: 'tvs-k' }, '天數'), days('b')), row('一共', d.a.total, d.b.total), row('一天', d.a.day, d.b.day, 'sum'),
        TVS_ORDER.filter((k) => d.a.each[k] > 0 || d.b.each[k] > 0).map((k) => row([h('i', { style: `background:${TVS[k][2]}`, 'aria-hidden': 'true' }), TVS[k][0]], d.a.each[k], d.b.each[k]))),
      h('p', { class: 'hint' }, '每一項都是一天的錢，出發前買的機票、住宿也分到每天。天數是照記帳的日子猜的，不對就按 − ＋。'),
      [...new Set([...d.a.missing_rates, ...d.b.missing_rates])].length ? h('p', { class: 'hint' }, `缺 ${[...new Set([...d.a.missing_rates, ...d.b.missing_rates])].join('、')} 匯率的沒有算進去。`) : null);
  };
  await load(); const dlg = openDialog({ title: '旅行比一比', body: box }); dlg.classList.add('tvs-dlg'); return dlg;
}

// ---- 第 10 項 報稅季的清單 (app/taxlist.py): last year's doctors, insurance, donations, rent and tuition as folders; what has a tick is in the sums and in the CSV. A list, no tax is worked out
const TAX_LOOK = { med: ['🩺', '#8CC6BC'], ins: ['☂️', '#A9B8E8'], give: ['🤲', '#F2B8A0'], rent: ['🏠', '#E9CC84'], study: ['🎓', '#CDB3E2'] };
async function openTaxList(year) {
  let d; try { d = await api('GET', `/api/tax-list${year ? `?year=${year}` : ''}`); } catch (e) { fail(e); return null; }
  const box = h('div', { class: 'tax-box' }), open = new Set(); let dlg = null;
  const put = async (body, el) => { if (el) el.disabled = true; try { d = await api('PUT', '/api/tax-list', { year: d.year, ...body }); } catch (e) { fail(e); } paint(); };
  const paint = () => {
    const base = d.base, sum = (v) => `${num(v, base)}${ccyTail(base)}`;
    const line = (x) => h('li', null, h('label', null, h('input', { type: 'checkbox', checked: x.on, onchange: (e) => put({ id: x.id, on: e.target.checked }, e.target) }), h('span', { class: 'tax-w' }, h('b', null, x.what, x.photos ? h('span', { title: `有 ${x.photos} 張收據照片`, 'aria-label': '有收據照片' }, ' 📷') : null), h('small', null, `${+x.day.slice(5, 7)}/${+x.day.slice(8, 10)}`, x.category && x.category !== x.what ? `　${x.category}` : ''))),
      h('span', { class: 'num' + (x.on ? '' : ' muted') }, `${num(x.amount, x.currency)}${ccyTail(x.currency)}`));
    const folder = (k) => { const [icon, tone] = TAX_LOOK[k.key], all = k.n === k.items.length, el = h('details', { class: 'tax-f', style: `--t:${tone}`, open: open.has(k.key) },
      h('summary', null, h('span', { class: 'tax-i', 'aria-hidden': 'true' }, icon), h('b', null, k.label), h('small', null, all ? `${k.n} 筆` : `${k.items.length} 筆裡勾了 ${k.n} 筆`), h('b', { class: 'num' }, sum(k.total))),
      h('ul', null, k.items.map(line)), k.items.length > 1 ? h('button', { type: 'button', class: 'btn sm ghost', onclick: (e) => put({ kind: k.key, on: !all }, e.currentTarget) }, all ? '這一類都不要' : '這一類全部勾') : null);
      el.addEventListener('toggle', () => { if (el.open) open.add(k.key); else open.delete(k.key); }); return el; };
    box.replaceChildren(h('div', { class: 'tax-top' }, h('label', { class: 'field' }, h('span', null, '哪一年'), h('select', { name: 'tax-year', onchange: async (e) => { try { d = await api('GET', `/api/tax-list?year=${e.target.value}`); open.clear(); } catch (err) { fail(err); } paint(); } }, d.years.map((y) => h('option', { value: y, selected: y === d.year }, `${y} 年`)))),
      h('div', null, h('span', { class: 'muted' }, `勾起來的 ${d.n} 筆`), h('b', { class: 'num' }, sum(d.total)))),
      d.kinds.length ? h('div', { class: 'tax-l' }, d.kinds.map(folder)) : h('p', { class: 'hint' }, `${d.year} 年沒有找到醫藥、保險、捐贈、房租或學費。備註或類別寫了這些字的才會列進來。`),
      h('p', { class: 'hint' }, '從你記的帳列出來的，沒有算稅。能不能扣、扣多少，', h('b', null, '以國稅局的資料為準'), '。'), d.missing_rates.length ? h('p', { class: 'hint' }, `缺 ${d.missing_rates.join('、')} 匯率的沒有加進來。`) : null);
    if (dlg) dlg.querySelector('.dlg-foot .btn.primary').disabled = !d.n;
  };
  paint();
  dlg = openDialog({ title: '報稅季的清單', body: box, cancelLabel: '關閉', primary: { label: '存成 CSV', run: async () => { await exported(S.st.remote || S.st.phone ? await api('GET', `/api/tax-list?year=${d.year}&csv=1`) : await api('POST', '/api/export/tax-list', { year: d.year })); return false; } } });
  dlg.classList.add('tax-dlg'); dlg.querySelector('.dlg-foot .btn.primary').disabled = !d.n; return dlg;
}
