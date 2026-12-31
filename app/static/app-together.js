/* Tallomi 1.81.134 — 一群人輪流付 (使用者 2026-12-31 09:43 選的第 4 項「一群人輪流付的旅行帳」; the book's side is app/together.py). Several people out together, now one pays, now another. A trip is a tag and its people:
   openTrip(id) shows them round a table with what each has to give or to get, the fewest payments that make it even, and what was paid; openTripPay writes one payment down (mine is a 分帳 of this book, a friend's is
   kept with the trip, my part of it is 朋友先付). Loaded when a trip is opened, or stands on the 代墊 page. Nothing here goes to anybody: 複製給大家 makes the words, he pastes them. '' stands for the owner of the book. */
'use strict';

const trpName = (w) => w || '我', trpFace = (w) => (w ? [...w][/^[小阿]/.test(w) && [...w].length > 1 ? 1 : 0] : '我'), trpM = (v, c) => `${num(v, c)}${ccyTail(c)}`, trpDay = (t) => `${+t.slice(5, 7)}/${+t.slice(8, 10)}`;
const trpAv = (w) => h('i', { class: w ? 'trp-av' : 'trp-av me', style: w ? `--av:${advFaceColor(w)}` : null, 'aria-hidden': 'true' }, trpFace(w));
const trpPeople = (l) => (l.length <= 4 ? l.map(trpName).join('、') : `${l.slice(0, 3).map(trpName).join('、')} 等 ${l.length} 人`);
const trpSay = (g) => (g.done ? `${trpDay(g.done)} 結清了` : g.plan.length ? `轉 ${g.plan.length} 次就結清` : g.items.length ? '現在誰都不欠誰' : '還沒有記');
const trpCid = () => 2 ** 40 + Math.floor(Math.random() * 2 ** 50);               // (a number of its own: the phone's copy of the book and the computer speak of the same payment, and one sent twice is one)
const trpRound = (v, c) => { const u = 10 ** splitDigits(c); return Math.round(v * u) / u; }, trpAccs = (ccy) => activeAccounts().filter((a) => a.currency === ccy && !a.stock);
// the account a sheet starts with: where this person's money went last time, what the trip was paid from, where any repayment went
const trpAcc = (g, list, who) => { const m = repayMemory(), of = (g.items.find((i) => i.k === 'bill') || {}).account_id; return ([who && m[who], of, m['\u0000last']].map((id) => list.find((a) => a.id === id)).find(Boolean) || list[0] || {}).id; };
const trpSel = (label, name, list, set, k = '') => h('label', { class: 'field' }, h('span', null, label), h('select', { name, onchange: (e) => set(e.target.value) }, list.map(([v, l]) => h('option', { value: v, selected: String(v) === String(k) }, l))));

// the trips that are open, on the 代墊 page: a card each. Tapped anywhere it opens
function tripSection(trips) {
  const base = S.st.base; return h('section', { class: 'section trp-sec' }, h('div', { class: 'section-head' }, h('h2', null, '輪流付'), h('span', { class: 'head-btns' }, h('button', { type: 'button', class: 'btn sm ghost', onclick: () => openTrips().catch(fail) }, '全部'), h('button', { type: 'button', class: 'btn sm ghost', onclick: () => openTripNew() }, '＋ 新的一趟'))), h('div', { class: 'trp-cards' }, trips.map((g) => trpCard(g, base))), trips.some((g) => g.plan.length) ? h('p', { class: 'hint trp-note' }, '一趟的錢在這裡一起結清，誰欠誰就跟著清掉。') : null);
}
function trpCard(g, base, on) {
  const me = g.each[0].net; return h('button', { type: 'button', class: 'trp-card', onclick: () => { if (on) on(); openTrip(g.id).catch(fail); } }, h('span', { class: 'trp-pile', 'aria-hidden': 'true' }, ['', ...g.who].slice(0, 4).map(trpAv)), h('span', { class: 'trp-main' }, h('b', null, g.tag), h('small', { class: 'muted' }, [g.who.length > 3 ? `${g.who.length + 1} 人` : '', g.items.length ? `${g.items.length} 筆` : '', trpSay(g)].filter(Boolean).join('・'))),
    g.done ? null : h('span', { class: 'trp-net' }, me ? h('small', null, me > 0 ? '你要收' : '你要給') : null, h('b', { class: `num${me > 0 ? ' pos' : me < 0 ? ' neg' : ''}` }, me ? trpM(Math.abs(me), base) : g.items.length ? '剛好' : '')));
}
// what of a trip is still to come, in the list of what is owed: one line, folded; 結清 goes to the round table
function tripFold(g, bills, ones, kids) {
  return h('details', { class: 'adv-sheet adv-trip', 'data-fold-key': `trip|${g.id}`, open: [...bills.flatMap((b) => b.shares), ...ones].some((x) => S.advSel && S.advSel.has(x.id)) },
    h('summary', null, h('span', { class: 'trp-pile', 'aria-hidden': 'true' }, g.who.slice(0, 3).map(trpAv)), h('span', { class: 'sh-main' }, h('b', null, g.tag), h('span', { class: 'hint sh-what' }, [...bills.map((b) => b.title), ...ones.map((x) => x.note || x.category)].filter(Boolean).join('、') || `${bills.length + ones.length} 筆`)),
      h('button', { class: 'btn sm primary sh-got', type: 'button', onclick: (e) => { e.preventDefault(); e.stopPropagation(); openTrip(g.id).catch(fail); } }, '一起結清')),
    h('div', { class: 'sh-body' }, kids));
}
// all of them, the settled ones below
async function openTrips() {
  const d = await api('GET', '/api/together'), open = d.groups.filter((g) => !g.done), gone = d.groups.filter((g) => g.done); if (!d.groups.length) { openTripNew(); return; }
  let dlg = null; const list = (l) => h('div', { class: 'trp-cards' }, l.map((g) => trpCard(g, d.base, () => dlg.close())));
  dlg = openDialog({ title: '一群人輪流付', body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, open.length ? list(open) : null, gone.length ? h('div', { class: 'trp-gone' }, h('b', { class: 'trp-ph' }, '結清的'), list(gone)) : null), cancelLabel: '關閉', primary: { label: '＋ 新的一趟', run: async () => { setTimeout(() => openTripNew(), 60); } } });
}

// everybody round a table, you at the near side; a trail of coins from whoever gives to whoever gets
function trpTable(g, base) {
  const who = ['', ...g.who], c = who.length, net = Object.fromEntries(g.each.map((x) => [x.who, x.net])), n = scN;
  const at = (i, W, H) => { const t = (i / c) * Math.PI * 2; return [W * (.5 - Math.sin(t) * Math.min(.375, 250 / W)), H * (.46 + Math.cos(t) * .345)]; };
  const seats = h('div', { class: 'tb-lay' }, who.map((w) => { const v = net[w] || 0; return h('span', { class: 'tb-seat trp-seat' }, h('i', { class: w ? null : 'me', style: w ? `--av:${advFaceColor(w)}` : null }, trpFace(w)), h('span', null, w ? h('small', null, w) : null, v ? h('b', { class: `num ${v > 0 ? 'pos' : 'neg'}` }, `${v > 0 ? '收' : '給'} ${num(Math.abs(v), base)}`) : g.items.length ? h('b', { class: 'pos' }, '✓') : w ? null : '我')); }));
  const el = scBox('pn-table trp-table', (box, W, H, P) => {
    const id = `trp${++scIds}`, old = box.querySelector(':scope > svg'), rx = Math.min(W * .33, 230), ry = H * .265, cx = W / 2, cy = H * .46;
    const line = (p) => {
      const a = at(who.indexOf(p.from), W, H), b = at(who.indexOf(p.to), W, H), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, q = [mx + (cx - mx) * .5 + (b[1] - a[1]) * .08, my + (cy - my) * .5 - (b[0] - a[0]) * .08];
      const cut = (f, t, r) => { const l = Math.hypot(t[0] - f[0], t[1] - f[1]) || 1; return [f[0] + (t[0] - f[0]) / l * r, f[1] + (t[1] - f[1]) / l * r]; }, s = cut(a, q, 36), e = cut(b, q, 44), mine = !p.from || !p.to, col = mine ? P.K : P.d ? '#C9CEDA' : '#7C8494', w = Math.atan2(e[1] - q[1], e[0] - q[0]), tip = (k, r) => `${n(e[0] + Math.cos(w + k) * r)} ${n(e[1] + Math.sin(w + k) * r)}`;
      return `<path class="trp-run" d="M${n(s[0])} ${n(s[1])}Q${n(q[0])} ${n(q[1])} ${n(e[0])} ${n(e[1])}" fill="none" stroke="${col}" stroke-width="${mine ? 6 : 4.5}" stroke-linecap="round" stroke-dasharray=".1 11"/><path d="M${tip(0, 11)}L${tip(2.3, 8)}L${tip(-2.3, 8)}z" fill="${col}"/>`;
    };
    const pic = scSvg(W, H, `<defs>${scGrad(id, P.d ? P.area(4) : scK(.955, scLim(P.n[1], .008, .03), P.n[0]), P.d ? P.area(3) : scK(.9, scLim(P.n[1], .012, .04), P.n[0]))}</defs><rect width="${W}" height="${H}" fill="url(#${id})"/><ellipse cx="${n(cx)}" cy="${n(cy + 11)}" rx="${n(rx)}" ry="${n(ry)}" fill="rgba(0,0,0,.14)"/><ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${P.own(60, P.d ? .4 : .72, .06)}"/><ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx * .925)}" ry="${n(ry * .9)}" fill="${P.own(68, P.d ? .46 : .8, .055)}"/>${g.plan.map(line).join('')}`);
    pic.removeAttribute('role'); pic.setAttribute('aria-hidden', 'true'); if (old) old.replaceWith(pic); else box.prepend(pic); box.style.setProperty('--tb-key', P.K);
    [...seats.children].forEach((e, i) => { const [x, y] = at(i, W, H); e.style.transform = `translate(${n(x)}px,${n(y)}px)`; });
  });
  el.append(seats); el.setAttribute('role', 'img'); el.setAttribute('aria-label', g.each.map((x) => `${trpName(x.who)}${x.net > 0 ? `要收 ${num(x.net, base)}` : x.net < 0 ? `要給 ${num(-x.net, base)}` : '剛好'}`).join('，')); return el;
}

// who is in it: the names the book knows, tapped, or a new one typed
function trpWho(m) {
  const known = knownParties(), chips = h('div', { class: 'trp-pick', role: 'group', 'aria-label': '除了你，還有誰' }), inp = h('input', { name: 'trip-who', autocomplete: 'off', maxlength: 40, placeholder: '打名字加進來', 'aria-label': '加一個人' });
  const paint = () => chips.replaceChildren(...[...new Set([...m.who, ...known.slice(0, 14)])].map((x) => h('button', { type: 'button', class: `chip-pick trp-who${m.who.includes(x) ? ' on' : ''}`, 'aria-pressed': String(m.who.includes(x)), onclick: () => { m.who = m.who.includes(x) ? m.who.filter((y) => y !== x) : [...m.who, x]; paint(); } }, trpAv(x), x)));
  const put = () => { inp.value.split(/[、,，]/).map((v) => v.trim()).filter(Boolean).forEach((v) => { if (!m.who.includes(v)) m.who.push(v); }); inp.value = ''; paint(); };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); put(); } }); paint(); m.put = put;
  return h('div', { class: 'trp-f' }, h('span', { class: 'trp-lab' }, '除了你，還有誰'), chips, h('div', { class: 'trp-add' }, inp, h('button', { type: 'button', class: 'btn', onclick: put }, '加')));
}
// a new one: what it is called and who is in it. What is already written down under that tag belongs to it
function openTripNew(seed) {
  // 1.81.135 (建議 13「行程寫了和誰，一鍵開輪流付」): begun from an event (seed.ev) its name and people are here already; seed.had: how many entries are written down in it
  const m = { tag: (seed && seed.tag) || '', who: [...((seed && seed.who) || [])], take: true }, cid = trpCid(), had = (seed && seed.had) || 0;
  return openDialog({ title: '一群人輪流付', body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('p', { class: 'hint', style: 'margin:0' }, '一起出去，這次你付、下次他付。記下每一筆是誰付的、誰要分，最後會算出最少轉幾次就結清。'),
    h('label', { class: 'field' }, h('span', null, '這一趟叫什麼（也是標籤）'), h('input', { name: 'trip-tag', autocomplete: 'off', maxlength: 30, value: m.tag, placeholder: '例如：花蓮三天', oninput: (e) => { m.tag = e.target.value; } })), trpWho(m),
    had ? h('label', { class: 'tally-toggle trp-take' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { m.take = e.target.checked; } }), h('span', null, `這個行程已經記的 ${had} 筆也加上這個標籤，其中的分帳、代墊會一起算`)) : null),
  primary: { label: '開始', run: async () => { m.put(); if (!m.tag.trim()) throw new Error('這一趟叫什麼？'); if (!m.who.length) throw new Error('點一下還有誰，或打名字加進來'); const r = await api('POST', '/api/together', { tag: m.tag, who: m.who, cid, ...(seed && seed.ev ? { ev: seed.ev, take: m.take && had > 0 } : {}) }); await afterChange(''); setTimeout(() => openTrip(r.id).catch(fail), 60); } } });
}

// equal parts to the smallest unit; what does not divide goes to whoever paid (or the first)
function trpSplit(total, on, payer, ccy) { const { each, first } = splitEqually(total, on.length, ccy), odd = on.includes(payer) ? payer : on[0]; return Object.fromEntries(on.map((w) => [w, w === odd ? first : each])); }

// one payment: who paid, how much, who shares it. it: one of a friend's, changed (mine open in the form of 分帳). done(words, back): it is written down
function openTripPay(g, base, it, done) {
  const all = ['', ...g.who], last = g.items.find((i) => i.k !== 'give'), cid = trpCid(), given = it ? Object.fromEntries(it.parts.map((p) => [p.who, String(p.amount)])) : null;
  const m = it ? { payer: it.payer, amount: String(it.total), ccy: it.ccy, rate: it.rate, title: it.title, category: it.category, day: it.time.slice(0, 10), on: all.filter((w) => w in given), own: given }
    : { payer: '', amount: '', ccy: last ? last.ccy : typeof abroadTrip === 'function' && abroadTrip() && abroadTag().toLowerCase() === g.tag.toLowerCase() ? abroadTrip().currency : base, rate: '', title: '', category: '', day: ymd(new Date()), on: [...all], own: null, account_id: trpAcc(g, activeAccounts().filter((a) => !a.stock)) };
  if (it) { const even = trpSplit(it.total, m.on, m.payer, m.ccy); if (m.on.every((w) => Math.abs(even[w] - Number(given[w])) < 1e-6)) m.own = null; }
  const total = () => toAmount(m.amount), rateOf = () => (m.ccy === base ? 1 : Number(m.rate) || fxNow(m.ccy, base)), sumOf = (p) => trpRound(m.on.reduce((t, w) => t + p[w], 0), m.ccy);
  const parts = () => (m.own ? Object.fromEntries(m.on.map((w) => [w, toAmount(m.own[w])])) : m.on.length && total() > 0 ? trpSplit(total(), m.on, m.payer, m.ccy) : Object.fromEntries(m.on.map((w) => [w, 0])));
  const payers = h('div', { class: 'trp-pick', role: 'group', 'aria-label': '誰付的' }), sharers = h('div', { class: 'trp-share', role: 'group', 'aria-label': '誰要分' }), more = h('div', { class: 'grid2' }), sum = h('p', { class: 'hint trp-sum', role: 'status' });
  const amt = h('input', { class: 'amt', name: 'trip-amount', inputmode: 'decimal', autocomplete: 'off', value: m.amount, placeholder: '0', 'aria-label': '一共多少', oninput: (e) => { m.amount = e.target.value; paintSum(); } }), ccys = [...new Set([base, m.ccy, ...(S.st.used || []), ...Object.keys((S.st.rates || {}).rates || {})])];
  const paintPay = () => payers.replaceChildren(...all.map((w) => h('button', { type: 'button', class: `chip-pick trp-who${m.payer === w ? ' on' : ''}`, disabled: !!it && !w, 'aria-pressed': String(m.payer === w), onclick: () => { m.payer = w; paintPay(); paintMore(); paintSum(); } }, trpAv(w), trpName(w))));
  const paintShare = () => { sharers.replaceChildren(...all.map((w) => { const on = m.on.includes(w); return h('div', { class: `trp-one${on ? ' on' : ''}` }, h('button', { type: 'button', class: 'trp-tap', 'aria-pressed': String(on), 'aria-label': `${trpName(w)}${on ? '要分' : '不分'}`, onclick: () => { m.on = on ? m.on.filter((x) => x !== w) : all.filter((x) => x === w || m.on.includes(x)); if (m.own) m.own[w] = m.own[w] || ''; paintShare(); } }, trpAv(w), h('span', null, trpName(w))),
    !on ? h('small', { class: 'muted' }, '不分') : m.own ? h('input', { class: 'amt', inputmode: 'decimal', autocomplete: 'off', value: m.own[w] || '', placeholder: '0', 'aria-label': `${trpName(w)}的份`, oninput: (e) => { m.own[w] = e.target.value; paintSum(); } }) : h('b', { class: 'num', 'data-w': w })); })); paintSum(); };
  const paintSum = () => {
    const p = parts(), s = sumOf(p), off = m.own && total() > 0 ? trpRound(total() - s, m.ccy) : 0; if (!m.own) sharers.querySelectorAll('b[data-w]').forEach((e) => { e.textContent = p[e.dataset.w] ? num(p[e.dataset.w], m.ccy) : ''; });
    sum.textContent = !m.on.length ? '至少要有一個人分。' : m.own ? (off ? `加起來是 ${num(s, m.ccy)}，${off > 0 ? '還差' : '多了'} ${num(Math.abs(off), m.ccy)}` : '每個人的份自己填。') : total() > 0 && m.ccy !== base && rateOf() ? `一共約 ${trpM(trpRound(total() * rateOf(), base), base)}` : '不用分的人，點一下名字拿掉。'; sum.classList.toggle('neg', !!off);
  };
  const paintMore = () => {                                                // (an account only when it was you; a rate only for another currency)
    const mine = activeAccounts().filter((a) => !a.stock && (a.currency === m.ccy || a.currency === base)); if (!mine.some((a) => a.id === m.account_id)) m.account_id = (mine.find((a) => a.currency === m.ccy) || mine[0] || {}).id;
    const now = fxNow(m.ccy, base), cats = [...new Set([...(m.category ? [m.category] : []), ...((S.st.cat_info && S.st.cat_info.expense) || S.st.categories || [])])];
    more.replaceChildren(...[m.payer ? null : trpSel('從哪個帳戶付', 'trip-acct', mine.map((a) => [a.id, a.name]), (v) => { m.account_id = +v; }, m.account_id),
      m.ccy === base ? null : h('label', { class: 'field' }, h('span', null, `1 ${m.ccy} 算多少 ${base}`), h('input', { name: 'trip-rate', inputmode: 'decimal', autocomplete: 'off', value: m.rate || (now ? String(Number(now.toPrecision(6))) : ''), oninput: (e) => { m.rate = e.target.value; paintSum(); } })),
      trpSel('你那份算哪一類', 'trip-cat', [['', '未分類'], ...cats.map((c) => [c, c])], (v) => { m.category = v; m.picked = true; }, m.category),
      h('label', { class: 'field' }, h('span', null, '哪一天'), h('input', { type: 'date', name: 'trip-day', value: m.day, max: '2999-12-31', oninput: (e) => { m.day = e.target.value; } }))].filter(Boolean));
  };
  const even = h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { if (m.own) m.own = null; else { const p = parts(); m.own = Object.fromEntries(all.map((w) => [w, p[w] ? String(p[w]) : ''])); } even.textContent = m.own ? '改回平分' : '不是平分'; paintShare(); } }, m.own ? '改回平分' : '不是平分');
  const what = h('input', { name: 'trip-title', autocomplete: 'off', maxlength: 60, value: m.title, placeholder: '例如：民宿、租車、晚餐', oninput: (e) => { m.title = e.target.value; }, onchange: () => { if (m.picked || it || !m.title.trim() || typeof entryGuess !== 'function') return; const c = entryGuess(m.title, 'expense').category; if (c && c !== m.category) { m.category = c; paintMore(); } } });
  const drop = async () => { const r = await api('DELETE', `/api/together/${g.id}/pays/${it.id}`); dlg.close(); await afterChange(''); done('這一筆拿掉了', async () => { if (r.undo) await api('POST', '/api/undo', { token: r.undo }); await api('POST', `/api/together/${g.id}/pays`, { back: r.back }); }); };
  const dlg = openDialog({ title: it ? '改這一筆' : g.tag, body: h('div', { class: 'rows trp-form', style: 'padding:0;max-width:none' }, h('div', { class: 'trp-f' }, h('span', { class: 'trp-lab' }, '誰付的'), payers),
    h('div', { class: 'trp-amt' }, h('label', { class: 'field' }, h('span', null, '一共多少'), amt), trpSel('幣別', 'trip-ccy', ccys.map((c) => [c, c]), (v) => { m.ccy = v; m.rate = ''; paintMore(); paintSum(); }, m.ccy)), h('label', { class: 'field' }, h('span', null, '付什麼'), what),
    h('div', { class: 'trp-f' }, h('span', { class: 'trp-lab' }, '誰要分', even), sharers, sum), more),
  extraFoot: it ? h('button', { class: 'btn', type: 'button', style: 'margin-right:auto', onclick: () => drop().catch(fail) }, '刪掉') : null,
  primary: { label: it ? '儲存修改' : '記下', run: async () => {
    const p = parts(), v = total(), others = m.on.filter((w) => w !== m.payer && p[w] > 0), r = rateOf(), when = `${m.day || ymd(new Date())}T${nowLocal().slice(11, 16)}`;
    if (!(v > 0)) throw new Error('一共多少錢？'); if (!others.length) throw new Error('除了付錢的人，還有誰要分？點他的名字'); if (Math.abs(sumOf(p) - v) > .004) throw new Error('每個人的份加起來，和一共多少不一樣'); if (!(r > 0)) throw new Error(`還沒有 ${m.ccy} 的匯率，自己填一下`);
    if (m.payer) await api(it ? 'PUT' : 'POST', `/api/together/${g.id}/pays${it ? `/${it.id}` : ''}`, { cid: it ? undefined : cid, payer: m.payer, title: m.title, time: it && it.time.slice(0, 10) === m.day ? it.time : when, currency: m.ccy, rate: String(r), category: m.category, mine: String(p[''] || 0), shares: m.on.filter((w) => w && p[w] > 0).map((w) => ({ name: w, amount: String(p[w]) })) });
    else {
      const a = acct(m.account_id); if (!a) throw new Error('選從哪個帳戶付');
      const list = ['', ...others].map((w) => p[w] || 0), f = a.currency !== m.ccy ? fxParts({ amount: trpRound(v * r, a.currency), fx: { c: m.ccy, home: a.currency, r, fee: 0 } }, list) : list.map((x) => ({ amount: String(x) }));
      await api('POST', '/api/bills', { grp: g.id, title: m.title, account_id: a.id, time: when, mine: { ...(list[0] ? f[0] : { amount: '' }), category: m.category }, share_category: m.category, shares: others.map((w, i) => ({ name: w, ...f[i + 1] })) });
    }
    await afterChange(''); done(it ? '改好了' : `記下了：${trpName(m.payer)}付${m.title ? `${m.title} ` : ' '}${trpM(v, m.ccy)}`);
  } } });
  paintPay(); paintMore(); paintShare(); return dlg;
}
// from ＋ held on any page: straight to the sheet of a payment
async function openTripPayOf(id) {
  await needScript('app-views.js'); const d = await api('GET', `/api/together?id=${id}`), g = d.groups[0]; if (!g) { toast('找不到這一趟', true); return; }
  openTripPay(g, d.base, null, (words) => toast(words, false, { label: '誰欠誰', run: () => openTrip(id) }));
}

// one payment of the plan was made: between friends it is only noted; yours goes into (or out of) an account
function openTripMove(g, base, p, done) {
  const same = trpAccs(base), m = { account_id: trpAcc(g, same, p.from), day: ymd(new Date()), amount: String(p.amount) }, mine = !p.from || !p.to, cid = trpCid();
  const send = async () => { const v = toAmount(m.amount); if (!(v > 0)) throw new Error('多少錢？'); const r = await api('POST', `/api/together/${g.id}/move`, { cid, from: p.from, to: p.to, amount: String(v), account_id: mine ? m.account_id : null, time: `${m.day}T${nowLocal().slice(11, 16)}` }); if (mine && p.from) rememberRepay(p.from, m.account_id); await afterChange(''); done(r.done ? '全部結清了' : `記下了：${trpName(p.from)}給${trpName(p.to)} ${trpM(v, base)}`, trpBack(g, [r.id])); };
  if (!mine) { send().catch(fail); return null; }
  return openDialog({ title: p.to ? `給${p.to}` : `${p.from}給你`, body: h('div', { class: 'grid2' }, h('label', { class: 'field' }, h('span', null, `多少（${base}）`), h('input', { class: 'amt', name: 'trip-move', inputmode: 'decimal', autocomplete: 'off', value: m.amount, oninput: (e) => { m.amount = e.target.value; } })), trpSel(p.to ? '從哪個帳戶給' : '進哪個帳戶', 'trip-acct', same.map((a) => [a.id, a.name]), (v) => { m.account_id = +v; }, m.account_id),
    h('label', { class: 'field' }, h('span', null, '哪一天'), h('input', { type: 'date', name: 'trip-day', value: m.day, max: '2999-12-31', oninput: (e) => { m.day = e.target.value; } }))), primary: { label: p.to ? '給了' : '收到了', run: send } });
}
const trpBack = (g, moves) => () => api('POST', `/api/together/${g.id}/undo`, { moves });

// what the others can be told: who paid how much, who gives whom how much; nothing else of the book. It is copied, he pastes it where he wants it (nothing is sent from here)
function tripText(g, base, me) {
  const w = (x) => x || me || '我'; return [`${g.tag}　一共 ${trpM(g.total, base)}，${g.who.length + 1} 個人`, ...g.each.map((x) => `${w(x.who)}：付了 ${num(x.paid, base)}，自己的份 ${num(x.share, base)}`), '', ...(g.plan.length ? ['這樣轉就結清', ...g.plan.map((p) => `${w(p.from)} → ${w(p.to)}　${trpM(p.amount, base)}`)] : ['已經結清了'])].join('\n');
}
function openTripText(g, base) {
  const m = { me: lsGet('pw_trip_me') || '' }, ta = h('textarea', { class: 'trp-text', rows: Math.min(14, tripText(g, base, '').split('\n').length + 1), 'aria-label': '給大家看的結算（可以先改再複製）' }), fill = () => { ta.value = tripText(g, base, m.me.trim()); }; fill();
  return openDialog({ title: '給大家看的結算', body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('label', { class: 'field' }, h('span', null, '你的名字（只記在這台裝置）'), h('input', { name: 'trip-me', autocomplete: 'off', maxlength: 20, value: m.me, placeholder: '我', oninput: (e) => { m.me = e.target.value; lsSet('pw_trip_me', m.me.trim()); fill(); } })), ta, h('p', { class: 'hint', style: 'margin:0' }, '可以先改字再複製，貼到你們的群組；Tallomi 不會幫你送出。')),
    primary: { label: '複製', run: async () => { const ok = await quickCopy(ta.value); toast(ok ? '複製好了，貼到你們的群組' : '複製失敗：請長按文字自己複製', !ok); return ok; } } });
}

async function openTrip(id) {
  const box = h('div', { class: 'rows trp-page', style: 'padding:0;max-width:none' }); let g = null, base = S.st.base, dlg = null, said = null;
  await Promise.all([needScript('app-views.js'), needScript('app-scenes.js')]);
  const load = async () => { const d = await api('GET', `/api/together?id=${id}`); g = d.groups[0] || null; base = d.base; };
  // (「復原」 stands in the sheet: a message of the page cannot be tapped while a sheet is open)
  const again = async (words, back) => { said = words ? { words, back } : null; try { await load(); paint(); } catch (e) { fail(e); } }, act = (f) => async () => { try { await f(); } catch (e) { fail(e); } };
  const undo = act(async () => { const b = said.back; said = null; await b(); await afterChange(''); await again('已復原'); });
  const add = (it) => openTripPay(g, base, it, again);
  const openItem = (i) => act(async () => {
    if (i.k === 'pay') { add(i); return; }
    // (another sheet, the ordinary one of that entry: when it is closed the trip says what is there now)
    const after = () => { const x = [...document.querySelectorAll('dialog[open]')].pop(); if (x && x !== dlg) x.addEventListener('close', () => again()); };
    if (i.k === 'bill') { await openBillOf(i.id); after(); return; }
    if (i.k === 'one') { const t = (await api('GET', '/api/advances?state=all')).items.find((x) => x.id === i.id); if (t) { openTxDialog(t); after(); } return; }
    if (!(await confirmBox({ title: '刪掉這一筆？', confirmLabel: '刪掉', danger: true, message: h('p', null, `${trpName(i.payer)}先給${trpName(i.give)} ${trpM(i.total, base)}`) }))) return;
    const r = await api('DELETE', `/api/together/${g.id}/pays/${i.id}`); await afterChange(''); again('拿掉了', () => api('POST', `/api/together/${g.id}/pays`, { back: r.back }));
  });
  const row = (p) => h('div', { class: 'trp-line' }, h('span', { class: 'trp-to' }, trpAv(p.from), h('b', null, trpName(p.from)), h('i', { 'aria-label': '給' }, '→'), trpAv(p.to), h('b', null, trpName(p.to))), h('b', { class: 'num' }, num(p.amount, base)), h('button', { type: 'button', class: `btn sm${!p.from || !p.to ? ' primary' : ''}`, onclick: () => openTripMove(g, base, p, again) }, !p.to ? '收到了' : !p.from ? '給了' : '他給了'));
  const item = (i) => h('button', { type: 'button', class: 'trp-item', onclick: openItem(i) }, h('small', { class: 'muted num' }, trpDay(i.time)), trpAv(i.payer), h('span', { class: 'trp-main' }, h('b', null, i.k === 'give' ? `${trpName(i.payer)}先給${trpName(i.give)}` : i.title || '沒有寫是什麼'), i.k === 'give' ? null : h('small', { class: 'muted' }, `${trpName(i.payer)}付・${trpPeople(i.parts.map((x) => x.who))}分${i.gone ? '・你那份刪掉了' : ''}`)), h('b', { class: 'num' }, i.ccy === base ? num(i.total, base) : `${i.ccy} ${num(i.total, i.ccy)}`));
  const moved = (x) => h('div', { class: 'trp-line' }, h('small', { class: 'muted num' }, trpDay(x.time)), h('span', { class: 'trp-to' }, x.from === x.to ? '互相抵掉' : `${trpName(x.from)} → ${trpName(x.to)}`), h('b', { class: 'num' }, x.amount ? num(x.amount, base) : ''), h('button', { type: 'button', class: 'btn sm ghost', onclick: act(async () => { await trpBack(g, [x.id])(); await afterChange(''); again('拿掉了，算還沒轉'); }) }, '拿掉'));
  const paint = () => {
    if (!g) { dlg.close(); return; }
    box.replaceChildren(...[trpTable(g, base), said ? h('p', { class: 'trp-said', role: 'status' }, said.words, said.back ? h('button', { type: 'button', class: 'btn sm', onclick: undo }, '復原') : null) : null,
      h('p', { class: 'trp-lead' }, g.items.length ? [h('span', null, '一共 ', h('b', { class: 'num' }, trpM(g.total, base))), h('span', null, '你的份 ', h('b', { class: 'num' }, num(g.each[0].share, base))), h('span', null, '你付了 ', h('b', { class: 'num' }, num(g.each[0].paid, base)))] : '記第一筆：誰付的、多少、誰要分。'),
      g.missing.length ? h('p', { class: 'hint trp-note' }, `還沒有 ${g.missing.join('、')} 的匯率，這些先沒有算進去。到「換匯」更新匯率就會補上。`) : null,
      g.plan.length ? h('section', { class: 'trp-plan' }, h('div', { class: 'trp-ph' }, h('b', null, g.plan.length > 1 ? `最少轉 ${g.plan.length} 次就結清` : '轉一次就結清'), h('span', { class: 'row-inline' }, h('button', { type: 'button', class: 'btn sm ghost', onclick: () => openTripText(g, base) }, '複製給大家'), g.plan.length > 1 ? h('button', { type: 'button', class: 'btn sm', onclick: () => settleAll() }, '都轉好了') : null)), g.plan.map(row)) : null,
      g.done ? h('div', { class: 'trp-ph' }, h('b', null, `${trpDay(g.done)} 結清了`), h('button', { type: 'button', class: 'btn sm ghost', onclick: act(async () => { await api('PUT', `/api/together/${g.id}`, { done: false }); await afterChange(''); again(); }) }, '還有要記的')) : null,
      g.items.length ? h('section', { class: 'trp-items' }, h('b', { class: 'trp-ph' }, `付過的 ${g.items.length} 筆`), g.items.map(item)) : null,
      g.moves.length ? h('details', { class: 'trp-moves' }, h('summary', null, `轉過的 ${g.moves.length} 筆`), g.moves.map(moved)) : null,
      h('div', { class: 'trp-more' }, g.done ? null : h('button', { type: 'button', class: 'btn sm ghost', onclick: () => give() }, '有人先給錢了'), h('button', { type: 'button', class: 'btn sm ghost', onclick: () => edit() }, '改名、加人'), h('button', { type: 'button', class: 'btn sm ghost', onclick: act(() => drop()) }, '刪掉這一趟'))].filter(Boolean));
    dlg.querySelector('.dlg-head h3').textContent = g.tag; const b = dlg.querySelector('.dlg-foot .btn.primary'); if (b) b.hidden = !!g.done;
  };
  const settleAll = () => { const same = trpAccs(base), m = { account_id: trpAcc(g, same) }, mine = g.plan.some((p) => !p.from || !p.to), cid = trpCid();
    openDialog({ title: '都轉好了？', body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('p', { class: 'hint', style: 'margin:0' }, '會把這幾筆一次記好。這裡只是記帳，錢要自己轉。'), h('ul', { class: 'trp-ul' }, g.plan.map((p) => h('li', null, `${trpName(p.from)}給${trpName(p.to)} ${trpM(p.amount, base)}`))),
      mine ? trpSel(g.each[0].net > 0 ? '你收到的進哪個帳戶' : '你給的從哪個帳戶出', 'trip-acct', same.map((a) => [a.id, a.name]), (v) => { m.account_id = +v; }, m.account_id) : null),
    primary: { label: '全部結清', run: async () => { const r = await api('POST', `/api/together/${g.id}/settle`, { cid, account_id: m.account_id }); await afterChange(''); again('全部結清了', trpBack(g, r.moves)); } } }); };
  const give = () => { const people = ['', ...g.who].map((w) => [w, trpName(w)]), m = { from: g.who[0], to: g.who[1] || '', amount: '' }, cid = trpCid();
    openDialog({ title: '有人先給錢了', body: h('div', { class: 'grid2' }, trpSel('誰給的', 'trip-from', people, (v) => { m.from = v; }, m.from), trpSel('給誰', 'trip-to', people, (v) => { m.to = v; }, m.to), h('label', { class: 'field' }, h('span', null, `多少（${base}）`), h('input', { class: 'amt', name: 'trip-give', inputmode: 'decimal', autocomplete: 'off', oninput: (e) => { m.amount = e.target.value; } }))),
      primary: { label: '記下', run: async () => { const v = toAmount(m.amount); if (m.from === m.to) throw new Error('給的人和收的人是同一個'); if (!(v > 0)) throw new Error('給了多少？'); if (!m.from || !m.to) { setTimeout(() => openTripMove(g, base, { from: m.from, to: m.to, amount: v }, again), 60); return; }
        const r = await api('POST', `/api/together/${g.id}/pays`, { cid, payer: m.from, give: m.to, amount: m.amount }); await afterChange(''); again(`記下了：${m.from}先給${m.to} ${trpM(v, base)}`, () => api('DELETE', `/api/together/${g.id}/pays/${r.id}`)); } } }); };
  const edit = () => { const m = { tag: g.tag, who: [...g.who] }; openDialog({ title: '改名、加人', body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('label', { class: 'field' }, h('span', null, '這一趟叫什麼'), h('input', { name: 'trip-tag', autocomplete: 'off', maxlength: 30, value: m.tag, oninput: (e) => { m.tag = e.target.value; } })), trpWho(m), h('p', { class: 'hint', style: 'margin:0' }, '付過或分過的人拿不掉。改了名字，以後記的才用新的標籤。')),
    primary: { label: '儲存', run: async () => { m.put(); await api('PUT', `/api/together/${g.id}`, { tag: m.tag, who: m.who }); await afterChange(''); again('改好了'); } } }); };
  const drop = async () => { if (!(await confirmBox({ title: `刪掉「${g.tag}」？`, confirmLabel: '刪掉', danger: true, message: h('p', null, '只刪掉這張「誰付了什麼」的單子。你自己的花費、別人欠你和你欠別人的，都留在帳本裡。') }))) return;
    const r = await api('DELETE', `/api/together/${g.id}`); dlg.close(); await afterChange(`「${g.tag}」刪掉了`, { label: '復原', run: async () => { await api('POST', '/api/together', { back: r.back }); await afterChange('已復原'); } }); };
  await load(); if (!g) { toast('找不到這一趟', true); return null; }
  dlg = openDialog({ title: g.tag, wide: true, body: box, cancelLabel: '關閉', primary: { label: '＋ 記一筆', run: async () => { add(); return false; } } });
  paint(); return dlg;
}
