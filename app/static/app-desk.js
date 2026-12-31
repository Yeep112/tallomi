// 1.81.118 四張表單的另一種樣子（使用者 2026-12-28 09:31「都先做出來試試看吧」；試玩頁「還沒變好玩的四個地方」）：定期交易「迴轉壽司」、分帳「圍一桌」、每月結帳「蓋章」、校正餘額的「數錢」.
// Read only when one of them is chosen (needScript, LAZY_JS). Each stands on top of the box it belongs to and works that box's own fields and buttons: what is recorded, and how, is as it was.
// Colours and drawing are app-scenes.js's (scPal, scSvg). What moves are parts of the page that only move; nothing is drawn anew at every step of a finger.

const dkMd = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`, dkDays = (iso) => Math.round((new Date(`${iso.slice(0, 10)}T00:00`) - new Date(`${ymd(new Date())}T00:00`)) / 864e5), dkIn = (n) => (n <= 0 ? '今天' : n === 1 ? '明天' : `${n} 天後`);
const dkCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (typeof skinCalm === 'function' && skinCalm());
// a row that a finger slides by itself is pulled along with a mouse, too; a pull is not a click
function dkPull(row) {
  let q = null; row.addEventListener('pointerdown', (e) => { row.dkFar = 0; if (e.pointerType === 'mouse' && !e.button) q = { x: e.clientX, at: row.scrollLeft, far: 0 }; });
  const move = (e) => { if (!q) return; if (!row.isConnected || !e.buttons) { q = null; return; } const d = e.clientX - q.x; q.far = Math.max(q.far, Math.abs(d)); if (q.far > 4) { row.scrollLeft = q.at - d; row.dkFar = Date.now(); } };
  row.addEventListener('pointermove', move); row.addEventListener('pointerleave', () => { q = null; }); row.addEventListener('pointerup', () => { q = null; });
  row.addEventListener('click', (e) => { if (Date.now() - (row.dkFar || 0) < 250) { e.stopPropagation(); e.preventDefault(); } }, true);
}
const dkBtn = (words, run, main) => h('button', { type: 'button', class: `btn sm${main ? ' primary' : ''}`, onclick: run }, words);

// ------------------------------------------------------------------ 定期交易：迴轉壽司
// Everything that is due in the next 45 days as plates on a belt, by day; more money, more plates under it. The one in front of you is told below: the day, how much, and what the account it
// comes from will have left then. The cook holds up what looks like a monthly charge and is not on the belt yet. The list under it is the one there always was.
// k = { items: the rules, soon: /api/upcoming's items, found: the suggestions, reload(), edit(rule | null, seed) }
function sceneBelt(k) {
  const base = S.st.base, hid = isHidden(), n = scN, card = h('div', { class: 'pn-card bl-card' }), 
    // (1.81.130: a rule whose amount is asked, its day gone by: it stands first, until somebody says how much it was)
    old = k.items.filter((r) => r.waiting && r.next_due < ymd(new Date())).map((r) => ({ date: r.next_due, kind: 'recurring', id: r.id, name: r.name, type: r.type, category: r.category, amount: fxNum(r.amount) || null, base_amount: null, currency: r.currency, account: r.account, to_account: r.to_account, account_id: r.account_id, estimated: true, over: -dkDays(r.next_due) })),
    list = [...old, ...(k.soon || [])].filter((x) => x.date).slice(0, 40).map((x) => ({ ...x, d: Math.max(0, dkDays(x.date)), inc: x.type === 'income', card: x.kind === 'card', rule: x.kind === 'recurring' ? k.items.find((r) => r.id === x.id) : null }));
  const worth = (x) => (x.base_amount != null ? x.base_amount : x.amount) || 0, high = (x) => { const v = worth(x); return hid ? 2 : v < 1000 ? 1 : v < 3000 ? 2 : v < 10000 ? 3 : v < 30000 ? 4 : 5; };
  let sel = Math.max(0, list.findIndex((x) => `${x.kind}${x.id}${x.date}` === S.blAt)), ask = 0; const SEAT = isPhone() ? 78 : 130, W0 = 104;
  let at = -1e9; list.forEach((x) => { at = Math.max(at + W0 + 6, x.d * 19); x.x = at; }); if (list.length) { const x0 = list[0].x; list.forEach((x) => { x.x -= x0; }); }
  const plate = (x, P) => { const c = high(x), own = x.inc ? scK(P.d ? .72 : .6, .1, 155) : P.own(scLch(catLook(x.card ? '信用卡' : x.category || x.name).color)[2], P.d ? .68 : .66, .11), rim = x.inc ? scK(P.d ? .56 : .46, .09, 155) : P.own(scLch(catLook(x.card ? '信用卡' : x.category || x.name).color)[2], P.d ? .5 : .5, .1), y = 92 - (c - 1) * 8;
    return scSvg(104, 108, `<ellipse cx="52" cy="99" rx="47" ry="8" fill="rgba(0,0,0,.16)"/>${Array.from({ length: c }, (_, q) => { const v = 92 - q * 8; return `<path d="M8 ${v}a44 11 0 0 0 88 0l-9 5a38 9 0 0 1-70 0z" fill="${rim}"/><ellipse cx="52" cy="${v}" rx="44" ry="11" fill="${q === c - 1 ? scK(.985, .008, 85) : own}" stroke="${rim}" stroke-width="2"/>`; }).join('')}<rect x="26" y="${y - 17}" width="52" height="21" rx="10" fill="${scK(.985, .01, 90)}" stroke="rgba(0,0,0,.08)"/><path d="M23 ${y - 12}q2-17 29-17t29 17q-6 7-13 4t-16 0-16 0-13-4z" fill="${own}"/>`, ''); };
  const seats = list.map((x, i) => h('button', { type: 'button', class: `bl-plate${x.inc ? ' in' : ''}`, 'data-i': i, style: `left:${SEAT + Math.round(x.x)}px`, 'aria-label': `${dkMd(x.date)} ${x.name} ${x.inc ? '收入' : '支出'} ${x.amount == null ? '' : num(x.amount, x.currency)}`, onclick: () => go(i) },
    h('span', { class: 'bl-pic', 'aria-hidden': 'true' }), h('span', { class: 'bl-ico', 'aria-hidden': 'true', style: `top:${61 - (high(x) - 1) * 8}px` }, catChip(x.card ? '信用卡' : x.category || x.name, 'sm')), h('b', null, x.name), h('span', { class: 'num' }, x.amount == null ? (x.rule ? '到時再填' : '還不知道') : `${x.estimated && !hid ? '約 ' : hid ? '' : x.inc ? '+' : '−'}${num(x.amount, x.currency)}${ccyTail(x.currency)}`), h('small', { class: x.over ? 'neg' : null }, x.over ? `過 ${x.over} 天` : x.d <= 0 ? '今天' : dkMd(x.date))));
  const road = h('div', { class: 'bl-road', style: `width:calc(100% + ${Math.round(list.length ? list[list.length - 1].x : 0)}px)` }, h('i', { class: 'bl-belt' }), seats), row = h('div', { class: 'bl-row', role: 'group', 'aria-label': '接下來 45 天的固定收支' }, road), cook = h('span', { class: 'bl-cook', 'aria-hidden': 'true' }), say = h('button', { type: 'button', class: 'bl-say', hidden: true, onclick: () => { tell(k.found[ask]); } });
  const el = scBox('pn-belt', (box, W, H, P) => {
    const id = `bl${++scIds}`, wood = P.own(60, P.d ? .38 : .66, .06), woodD = P.own(55, P.d ? .29 : .53, .06), cloth = P.key(P.d ? .55 : .62, .9), old = box.querySelector(':scope > svg'), w = W / Math.max(4, Math.round(W / 74));
    const pic = scSvg(W, H, `<defs>${scGrad(id, P.d ? P.area(4) : scK(.955, scLim(P.n[1], .008, .03), P.n[0]), P.d ? P.area(3) : scK(.9, scLim(P.n[1], .012, .04), P.n[0]))}</defs><rect width="${W}" height="${H}" fill="url(#${id})"/>${Array.from({ length: Math.round(W / w) }, (_, i) => `<path d="M${n(i * w + 2)} 0h${n(w - 4)}v28q${n(-(w - 4) / 2)} 9 ${n(-(w - 4))} 0z" fill="${cloth}"/>`).join('')}<rect y="28" width="${W}" height="3" fill="${woodD}" opacity=".5"/><rect y="${H - 172}" width="${W}" height="172" fill="${wood}"/><rect y="${H - 172}" width="${W}" height="6" fill="${woodD}"/>`, '');
    pic.removeAttribute('role'); pic.setAttribute('aria-hidden', 'true'); if (old) old.replaceWith(pic); else box.prepend(pic);
    el.style.setProperty('--bl-belt', P.d ? scK(.36, .012, P.n[0]) : scK(.58, .012, P.n[0])); el.style.setProperty('--pn-ink', P.ink); el.style.setProperty('--pn-halo', P.halo); el.style.setProperty('--bl-seat', P.light(P.d ? .16 : .34)); el.style.setProperty('--bl-key', P.K);
    seats.forEach((b, i) => b.firstChild.replaceChildren(plate(list[i], P)));
    const fur = P.own(62, P.d ? .74 : .81, .07), dk = P.own(50, P.d ? .5 : .44, .05), hat = scK(.985, .008, 90), k1 = P.K; cook.replaceChildren(scSvg(112, 128, `<path d="M4 128q2-46 52-46t52 46z" fill="${hat}"/><path d="M44 84l12 16 12-16" fill="none" stroke="${k1}" stroke-width="5"/><path d="M20 48l-4-30 22 14zM92 48l4-30-22 14z" fill="${fur}"/><ellipse cx="56" cy="60" rx="42" ry="34" fill="${fur}"/><path d="M22 42q34-16 68 0l-2-13q-32-14-64 0z" fill="${k1}"/><path d="M28 28Q14 4 38 2q18-3 36 0 24 2 10 26-28-10-56 0z" fill="${hat}"/><ellipse cx="41" cy="58" rx="7" ry="8" fill="#fff"/><ellipse cx="71" cy="58" rx="7" ry="8" fill="#fff"/><g class="bl-eyes"><circle cx="41" cy="60" r="4" fill="${dk}"/><circle cx="71" cy="60" r="4" fill="${dk}"/></g><path d="M51 71q5 6 10 0M26 70l-14-2M26 76l-13 3M86 70l14-2M86 76l13 3" stroke="${dk}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`, ''));
    if (!el.blPut) { el.blPut = true; row.scrollLeft = list[sel] ? list[sel].x : 0; mark(); }
  });
  el.append(cook, say, h('i', { class: 'bl-seat', style: `left:${SEAT - W0 / 2 - 2}px`, 'aria-hidden': 'true' }), row); if (!list.length) el.append(h('p', { class: 'bl-none' }, '還沒有固定的收支'));
  // what the account it is paid from will have then: its balance now, less (and plus) everything known in between
  const after = (x) => { const a = acct(x.account_id); if (!a || x.card) return null; let v = a.balance; for (const y of list) { if (y.date > x.date) break; if (y.amount == null || y.currency !== a.currency) continue; if (y.card) { if (y.pay_from === a.id) v -= y.amount; } else if (y.account_id === a.id) v += y.inc ? y.amount : -y.amount; else if (y.type === 'transfer' && y.rule && y.rule.to_account_id === a.id) v += y.amount; if (y === x) break; } return { a, v }; };
  const skip = async (x) => {
    const r = x.rule, next = nextRepeatDate(r.next_due, r.freq, r.anchor_day, r.every), put = (due) => api('PUT', `/api/recurring/${r.id}`, { type: r.type, name: r.name, category: r.category, amount: String(r.amount), account_id: r.account_id, to_account_id: r.to_account_id || null, freq: r.freq, next_due: due, anchor_day: r.anchor_day, end_date: r.end_date || '', note: r.note || '', tags: r.tags || '', no_budget: !!r.no_budget, no_stats: !!r.no_stats, fx: r.fx ? { currency: r.fx.currency, amount: String(r.fx.amount), fee: r.fx.fee || 0 } : null });
    try { await put(next); S.blNote = { words: `跳過這一次，「${r.name}」下一次是 ${dkMd(next)}`, back: async () => { try { await put(r.next_due); await afterChange(''); k.reload(); } catch (e) { fail(e); } } }; await afterChange(''); k.reload(); } catch (e) { fail(e); }      // (said on the card: a message with a button cannot be pressed while a box is open over the page)
  };
  let note = S.blNote; S.blNote = null;
  const tell = (f) => {
    if (f) { card.replaceChildren(h('div', { class: 'pn-row pn-big' }, h('b', null, f.name), h('span', { class: 'num' }, `${f.same_amount ? '' : '約 '}${num(f.amount, f.currency)}${ccyTail(f.currency)}`)), h('p', { class: 'hint' }, `${recurOften({ freq: 'monthly', every: f.every })} ${f.day} 號前後，從「${f.account}」，${f.every > 1 ? `已經 ${f.months} 次` : `已經連續 ${f.months} 個月`}。放上來以後，到那天會${f.ask ? '先問你這次多少' : '自己記'}。`),
      h('div', { class: 'row-inline pn-acts' }, dkBtn('放上去', () => k.edit(null, { type: f.type, name: f.name, category: f.category, amount: String(f.amount), account_id: f.account_id, freq: 'monthly', every: f.every || 1, ask: !!f.ask, next_due: f.next_due, note: f.note }), true), dkBtn('不是固定的', async () => { try { await api('POST', '/api/recurring/suggest/dismiss', { account_id: f.account_id, type: f.type, category: f.category, note: f.note }); toast('不再問這一筆'); k.reload(); } catch (e) { fail(e); } }),
        k.found.length > 1 ? dkBtn('下一個', () => { ask = (ask + 1) % k.found.length; bubble(); tell(k.found[ask]); }) : null)); return; }
    const x = list[sel], said = note ? h('div', { class: 'pn-row bl-note', role: 'status' }, h('span', null, note.words), note.back ? dkBtn('復原', () => note.back()) : null) : null; if (!x) { card.replaceChildren(said, h('p', { class: 'hint' }, '房租、訂閱、保費這類每月固定的，按左下角「＋ 新增」設定一次，就會變成一盤，到那天自己記。')); return; }
    const w = after(x), before = list.slice(0, sel + 1).filter((y) => !y.inc && y.type !== 'transfer'), out = before.reduce((t, y) => t + worth(y), 0);
    card.replaceChildren(said, h('div', { class: 'pn-row pn-big' }, h('b', null, x.name), h('span', { class: `num${x.inc ? ' pos' : ''}` }, x.amount == null ? (x.rule ? '到那天再填' : '還不知道') : `${x.estimated ? '約 ' : x.inc && !hid ? '+' : ''}${num(x.amount, x.currency)}${ccyTail(x.currency)}`)),
      h('p', { class: 'hint' }, `${dkMd(x.date)}（${x.over ? `已過 ${x.over} 天` : dkIn(x.d)}）`, x.card ? '，信用卡要繳的' : x.inc ? `，存進「${x.account}」` : x.type === 'transfer' ? `，從「${x.account}」轉到「${x.to_account}」` : x.on_card ? `，刷「${x.account}」` : `，從「${x.account}」扣`, x.estimated ? '，金額到那天問你' : x.rule && x.rule.split ? `，和 ${x.rule.split.who.map((w) => w.name).join('、')} 分，我的份 ${num(x.rule.split.mine || 0, (x.rule.fx || x.rule).currency)}` : '', before.length > 1 ? `。到那天為止要扣 ${num(out, base)}${ccyTail(base)}` : ''),
      w && !x.on_card ? h('div', { class: 'pn-row' }, h('span', null, `那時「${w.a.name}」${!hid && w.v < 0 ? '會不夠' : '剩'}`), h('span', { class: `num${!hid && w.v < 0 ? ' neg' : ''}` }, `${num(Math.abs(w.v), w.a.currency)}${ccyTail(w.a.currency)}`)) : null,
      x.rule && x.rule.ask && x.date === x.rule.next_due && (x.rule.waiting || S.blNow === x.id) ? recurAskRow(recurWait(x.rule), (words, back) => { S.blNow = 0; S.blNote = { words, back: back && (async () => { await back(); k.reload(); }) }; afterChange('').then(() => k.reload()); }) : null,
      h('div', { class: 'row-inline pn-acts' }, x.rule ? [dkBtn('編輯', () => k.edit(x.rule)), x.rule.ask && !x.rule.waiting && x.date === x.rule.next_due ? dkBtn('現在就填', () => { S.blNow = x.id; tell(); }) : null, x.rule.end_date || x.rule.waiting || x.date !== x.rule.next_due ? null : dkBtn('這次先跳過', () => skip(x))] : null, x.card && x.over ? cardDueActs({ account_id: x.account_id, left: x.amount, currency: x.currency, pay_from: x.pay_from, last_close: x.close }, () => k.reload()) : null, x.card && acct(x.account_id) ? dkBtn('看這張卡', () => { document.querySelectorAll('dialog[open]').forEach((q) => q.close()); S.walOut = x.account_id; location.hash = '#/accounts'; }) : null));
  };
  const bubble = () => { const f = k.found && k.found[ask]; say.hidden = !f; if (f) say.replaceChildren(h('b', null, f.name, ' ', h('span', { class: 'num' }, num(f.amount, f.currency))), h('span', null, f.every > 1 ? `${recurOften({ freq: 'monthly', every: f.every })}都有，要放上來嗎？` : '每個月都有，要放上來嗎？')); };
  const mark = () => { seats.forEach((b, i) => b.setAttribute('aria-pressed', String(i === sel))); const e = cook.querySelector('.bl-eyes'); if (e) e.style.transform = `translateX(${list.length ? -2.5 : 0}px)`; };
  // (a plate that was tapped is told at once, not every plate it goes past on the way)
  const born = Date.now(); let want = -1; const now = (i) => { if (i === sel) return; sel = i; S.blAt = `${list[i].kind}${list[i].id}${list[i].date}`; if (el.blPut && Date.now() - born > 1500) note = null; mark(); };
  const go = (i) => { now(i); tell(); if (Math.abs(row.scrollLeft - list[i].x) < 2) return; want = i; row.scrollTo({ left: list[i].x, behavior: dkCalm() ? 'auto' : 'smooth' }); }; for (const k of ['pointerdown', 'wheel', 'keydown']) row.addEventListener(k, () => { want = -1; }, { passive: true });
  let raf = 0; row.addEventListener('scroll', () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (!list.length) return; const x = row.scrollLeft; if (want >= 0) { if (Math.abs(x - list[want].x) < 2) want = -1; return; } let i = 0; list.forEach((p, j) => { if (Math.abs(p.x - x) < Math.abs(list[i].x - x)) i = j; }); if (i !== sel) { now(i); tell(); } }); }, { passive: true });
  dkPull(row); bubble(); mark(); tell(); return h('div', { class: 'pn-sec' }, el, card);
}

// ------------------------------------------------------------------ 分帳：圍一桌
// Everybody at one table: a dish is put on it (what, how much), then who ate it is tapped; dragged to somebody it is theirs alone. What each one owes stands at their seat, a shared dish is split
// evenly, the odd dollar goes to whoever was cut off most (you first). It fills in the bill's own amounts (yours and each friend's), which stay readable in the form under it.
// k = { b: the bill's model (app-bills.js billEat, billParts), ccy(), sync(): the form follows, friends: names paid for before }
const TB_SEATS = 6;
function sceneTable(k) {
  const b = k.b, D = b.dishes || (b.dishes = []), card = h('div', { class: 'pn-card tb-card' }), n = scN; let sel = -1, man = null, P0 = scPal();
  const all = () => [b, ...b.shares], eat = (d) => billEat(b, d), give = (d, l) => { d.all = l.length === all().length; d.who = l; }, me = (p) => p === b, name = (p, or = '') => (me(p) ? '我' : p.name.trim() || or), part = (p) => toAmount(me(p) ? b.mineAmount : p.amount), m = (v) => `${num(v, k.ccy())}${ccyTail(k.ccy())}`;
  const total = () => { const u = 10 ** splitDigits(k.ccy()); return Math.round(D.reduce((t, d) => t + d.a, 0) * (b.fee ? 1.1 : 1) * u + 1e-6) / u; };
  const seatAt = (i, c) => { const t = (i / c) * Math.PI * 2, W = el.clientWidth || 360; return [.5 - Math.sin(t) * Math.min(.375, 300 / W), .49 + Math.cos(t) * .385]; };      // (you at the near side, the others round the table to your left)
  const plates = h('div', { class: 'tb-lay' }), seats = h('div', { class: 'tb-lay' });
  const spots = (W, H) => {                                             // a dish of one person stands before that person, one that is shared in the middle; none on top of another
    const who = all(), c = who.length, near = (i) => { const [x, y] = seatAt(i, c); return [.5 + (x - .5) * .5, .49 + (y - .5) * .5]; }, one = D.length > 7 ? 62 : D.length > 4 ? 72 : 82;
    const share = D.filter((d) => eat(d).length === c), p = D.map((d) => { let x = 0, y = 0; const l = eat(d); if (l.length < c) l.forEach((q) => { const s = near(who.indexOf(q)); x += s[0] / l.length; y += s[1] / l.length; }); else { const j = share.indexOf(d), rows = Math.ceil(share.length / 2); x = .5 + (j === share.length - 1 && share.length % 2 ? 0 : (j % 2 - .5) * .28); y = .46 + (Math.floor(j / 2) - (rows - 1) / 2) * .2; } return [x * W, y * H, x * W, y * H]; });
    for (let t = 0; t < 80; t++) {
      for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++) { const u = p[i], v = p[j]; let dx = u[0] - v[0], dy = (u[1] - v[1]) * 1.1, l = Math.hypot(dx, dy); if (l < .01) { dx = (i % 2) - .5; dy = 1; l = 1; } const o = one - l; if (o > 0) { dx *= o / l / 2; dy *= o / l / 2; u[0] += dx; u[1] += dy; v[0] -= dx; v[1] -= dy; } }
      for (const u of p) { u[0] += (u[2] - u[0]) * .03; u[1] += (u[3] - u[1]) * .03; const q = Math.hypot((u[0] - W / 2) / Math.min(W * .2, 190), (u[1] - H * .47) / (H * .235)); if (q > 1) { u[0] = W / 2 + (u[0] - W / 2) / q; u[1] = H * .47 + (u[1] - H * .47) / q; } }
    }
    return p;
  };
  const el = scBox('pn-table', (box, W, H, P) => {
    P0 = P; const id = `tb${++scIds}`, old = box.querySelector(':scope > svg'), rx = Math.min(W * .37, 300), cx = W / 2, cy = H * .48;
    const pic = scSvg(W, H, `<defs>${scGrad(id, P.d ? P.area(4) : scK(.955, scLim(P.n[1], .008, .03), P.n[0]), P.d ? P.area(3) : scK(.9, scLim(P.n[1], .012, .04), P.n[0]))}</defs><rect width="${W}" height="${H}" fill="url(#${id})"/><ellipse cx="${n(cx)}" cy="${n(cy + 13)}" rx="${n(rx)}" ry="${n(H * .325)}" fill="rgba(0,0,0,.14)"/><ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(H * .325)}" fill="${P.own(60, P.d ? .4 : .72, .06)}"/><ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx * .925)}" ry="${n(H * .297)}" fill="${P.own(60, P.d ? .46 : .79, .05)}"/><g class="tb-ties"></g>`, '');
    pic.removeAttribute('role'); pic.setAttribute('aria-hidden', 'true'); if (old) old.replaceWith(pic); else box.prepend(pic); box.style.setProperty('--tb-key', P.K); lay();
  });
  el.append(plates, seats);
  const lay = () => {                                                   // where everything stands now
    const W = el.clientWidth, H = el.clientHeight; if (!W || !P0) return; const who = all(), at = spots(W, H), on = D[sel];
    [...plates.children].forEach((e, i) => { if (!e.classList.contains('hold')) e.style.transform = `translate(${n(at[i][0])}px,${n(at[i][1])}px)`; });
    [...seats.children].forEach((e, i) => { const [x, y] = seatAt(i, who.length); e.style.transform = `translate(${n(x * W)}px,${n(y * H)}px)`; });
    const ties = el.querySelector('.tb-ties'); if (ties) ties.replaceChildren(...scPart(`<svg viewBox="0 0 1 1">${on ? eat(on).map((p) => { const [x, y] = seatAt(who.indexOf(p), who.length); return `<path d="M${n(at[sel][0])} ${n(at[sel][1])}L${n(x * W)} ${n(y * H)}" stroke="${P0.K}" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 11"/>`; }).join('') : ''}</svg>`).childNodes);
  };
  const near = (x, y) => { const W = el.clientWidth, H = el.clientHeight, c = all().length; let hit = -1, best = 74; for (let i = 0; i < c; i++) { const [sx, sy] = seatAt(i, c), d = Math.hypot(x - sx * W, y - sy * H); if (d < best) { best = d; hit = i; } } return hit; };
  const change = () => k.sync();                                        // (the form follows: it works the parts out — billParts — then calls paint)
  const ate = (p) => billAte(b, p);
  const dish = (d, i) => {
    const e = h('button', { type: 'button', class: 'tb-dish', 'aria-pressed': String(i === sel), 'aria-label': `${d.n} ${m(d.a)}，${eat(d).length === all().length ? '大家一起' : eat(d).map((p) => name(p, '還沒取名')).join('、')}` }, h('i', { 'aria-hidden': 'true' }, catChip(d.n, 'sm')), h('span', null, d.n, ' ', h('b', { class: 'num' }, num(d.a, k.ccy())))); let q = null;
    e.addEventListener('pointerdown', (v) => { const [x, y] = scAt(v, el); q = { x, y, far: 0 }; try { e.setPointerCapture(v.pointerId); } catch { /* an old browser */ } });
    e.addEventListener('pointermove', (v) => { if (!q) return; const [x, y] = scAt(v, el); q.far = Math.max(q.far, Math.hypot(x - q.x, y - q.y)); if (q.far < 8) return; e.classList.add('hold'); e.style.transform = `translate(${n(x)}px,${n(y)}px) scale(1.12)`; const t = near(x, y); [...seats.children].forEach((s, j) => s.classList.toggle('on', j === t)); });
    const up = (v) => { if (!q) return; const [x, y] = scAt(v, el), far = q.far; q = null; e.classList.remove('hold'); if (far < 8) return; e.tbDrag = Date.now(); sel = i; man = null; if (v.type === 'pointerup') { const t = near(x, y); give(d, t >= 0 ? [all()[t]] : all()); } change(); };
    e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); e.addEventListener('click', () => { if (Date.now() - (e.tbDrag || 0) < 400) return; man = null; sel = sel === i ? -1 : i; paint(); }); return e;
  };
  const seat = (p) => {
    const nm = name(p), on = D[sel] ? eat(D[sel]).includes(p) : man === p, v = part(p);
    return h('button', { type: 'button', class: `tb-seat${on ? ' on' : ''}${nm ? '' : ' free'}${p.paid ? ' paid' : ''}`, 'aria-pressed': String(on), 'aria-label': `${nm || '空的位子'}${v ? ` ${m(v)}` : ''}${p.paid ? '，已經還錢' : ''}`, onclick: () => { const d = D[sel]; if (d) { const l = eat(d); give(d, l.includes(p) ? (l.length > 1 ? l.filter((q) => q !== p) : l) : all().filter((q) => q === p || l.includes(q))); change(); } else { man = man === p ? null : p; paint(); if (man && !name(man) && !onTouch()) { const t = card.querySelector('.tb-name'); if (t) t.focus(); } } } },
      h('i', { style: nm ? `--av:${me(p) ? 'var(--tb-key)' : advFaceColor(nm)}` : null, 'aria-hidden': 'true' }, nm ? (me(p) ? '我' : [...nm][/^[小阿]/.test(nm) && [...nm].length > 1 ? 1 : 0]) : '＋'), me(p) && !v && !D.length ? null : h('span', null, me(p) ? '' : nm || '誰？', ' ', v || D.length ? h('b', { class: 'num' }, num(v, k.ccy())) : null));
  };
  // what is put on the table: two boxes and a button, always there. (Enter puts it down; it does not record the bill)
  const inN = h('input', { class: 'tb-dn', maxlength: 30, autocomplete: 'off', placeholder: '菜名', 'aria-label': '菜名' }), inA = h('input', { class: 'tb-da amt', inputmode: 'decimal', autocomplete: 'off', placeholder: '多少錢', 'aria-label': '這道菜多少錢' });
  const serve = () => { const a = toAmount(inA.value); if (!(a > 0)) { toast('這道菜多少錢？', true); inA.focus(); return; } D.push({ n: inN.value.trim() || `第 ${D.length + 1} 道`, a, all: true, who: [] }); inN.value = inA.value = ''; sel = D.length - 1; man = null; change(); inN.focus(); };
  for (const x of [inN, inA]) x.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); if (x === inN && !inA.value) inA.focus(); else serve(); });
  const add = h('div', { class: 'tb-add' }, inN, inA, dkBtn('放上桌', serve, true));
  const say = () => {
    const d = D[sel], who = all(), l = d ? eat(d) : [], full = b.shares.length + 1 >= TB_SEATS, acts = (...x) => h('div', { class: 'row-inline pn-acts' }, x);
    if (d) return [h('div', { class: 'pn-row pn-big' }, h('b', null, d.n), h('span', { class: 'num' }, m(d.a))), h('p', { class: 'hint' }, `${l.length === who.length ? '大家一起吃' : `${l.map((p) => name(p, '還沒取名的位子')).join('、')}吃的`}${l.length > 1 ? `，一人約 ${num(roundTo(d.a / l.length, splitDigits(k.ccy())), k.ccy())}` : ''}。點人可以加進來或拿掉。`),
      acts(l.length < who.length ? dkBtn('大家一起', () => { give(d, all()); change(); }) : null, dkBtn('拿掉這道', () => { D.splice(sel, 1); sel = -1; if (!D.length) { b.mineAmount = ''; b.shares.forEach((s) => { s.amount = ''; }); } change(); }), dkBtn('好了', () => { sel = -1; paint(); }))];
    if (man && !me(man)) {
      const inp = h('input', { class: 'tb-name', maxlength: 40, autocomplete: 'off', value: man.name, placeholder: '名字', 'aria-label': '坐這裡的人叫什麼名字' }), put = (v) => { man.name = v.trim(); man = null; change(); }, here = man;
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); put(inp.value); } }); inp.addEventListener('change', () => { if (here.name !== inp.value.trim()) { here.name = inp.value.trim(); k.sync(); } });
      return [h('div', { class: 'pn-row' }, h('b', null, name(man) ? name(man) : '這個位子是誰？'), part(man) ? h('span', { class: 'num' }, m(part(man))) : null), h('div', { class: 'tb-add' }, inp, dkBtn('坐下', () => put(inp.value), true)),
        k.friends.length ? h('div', { class: 'tb-known' }, k.friends.filter((x) => !b.shares.some((s) => s.name.trim() === x)).slice(0, 8).map((x) => h('button', { type: 'button', class: 'chip-pick', onclick: () => put(x) }, x))) : null, D.length ? h('p', { class: 'hint' }, ate(man) ? `吃了：${ate(man)}` : '還沒有吃的。') : null,
        man.pin != null ? h('p', { class: 'hint' }, `他還過錢了，固定算 ${num(man.pin, k.ccy())}（照菜算是 ${num(man.eaten || 0, k.ccy())}），差的算你的。`) : man.paid ? h('p', { class: 'hint' }, '他還過錢了，不能拿掉這個位子。') : null,
        acts(man.pin != null ? dkBtn('改成照菜算', () => { delete man.pin; change(); }) : null, b.shares.length > 1 && !man.paid ? dkBtn('拿掉這個位子', () => { b.shares.splice(b.shares.indexOf(man), 1); man = null; change(); }) : null)];
    }
    return [h('div', { class: 'pn-row pn-big' }, h('b', null, D.length ? '這一桌' : '先放一道菜'), D.length ? h('span', { class: 'num' }, m(total())) : null), h('p', { class: 'hint' }, D.length ? `${b.fee ? '含一成服務費。' : ''}點一道菜，再點吃的人；拖到誰面前，就是他一個人的。` : '寫菜名和價錢，放上桌，再點誰有吃。一起吃的會自己平分。'),
      acts(D.length ? dkBtn(b.fee ? '拿掉服務費' : '加一成服務費', () => { b.fee = !b.fee; change(); }) : null, D.some((x) => eat(x).length < who.length) ? dkBtn('全部平分', () => { D.forEach((x) => give(x, all())); change(); }) : null, full ? null : dkBtn('多一個位子', () => { b.shares.push({ name: '', amount: '', due: b.due }); man = b.shares[b.shares.length - 1]; sel = -1; change(); }))];
  };
  const over = h('p', { class: 'hint', hidden: true }, `超過 ${TB_SEATS} 個人坐不下，用下面的欄位填。`), wrap = h('div', { class: 'pn-sec tb-sec' }, over, el, card);
  const paint = () => {
    const many = b.shares.length + 1 > TB_SEATS; over.hidden = !many; el.hidden = card.hidden = many; if (many) return; if (man && !me(man) && !b.shares.includes(man)) man = null; if (sel >= D.length) sel = -1;
    const was = new Map([...plates.children].map((e) => [e.tbD, e.style.transform])); plates.replaceChildren(...D.map((d, i) => { const e = dish(d, i); e.tbD = d; if (was.has(d)) e.style.transform = was.get(d); else { e.classList.add('new'); e.style.transform = `translate(${n(el.clientWidth / 2)}px,${n(el.clientHeight - 20)}px)`; } return e; }));      // (a new one comes from your side of the table) plates.classList.toggle('small', D.length > 5 || el.clientWidth < 330);
    seats.replaceChildren(...all().map(seat)); void plates.offsetWidth; lay(); const keep = document.activeElement === inN || document.activeElement === inA ? document.activeElement : null; card.replaceChildren(...[].concat(say()).filter(Boolean), add); if (keep) keep.focus();
  };
  return { el: wrap, paint, on: () => D.length > 0 && b.shares.length + 1 <= TB_SEATS };
}

// ------------------------------------------------------------------ 每月結帳：蓋章，放上書架
// Only what still needs you comes up, one card at a time: to the right it is done (or skipped), to the left it waits at the end. With nothing left the month is a book: a stamp closes it and it
// goes on the shelf. The shelf is the last twelve months, thicker = more spent, in the colour of its biggest category; a tap goes to that month. The whole list stays under it.
// k = { save(p), load(ym), months: /api/month-close/summary, flows: {ym: {out, in, cats: [[name, total]]}}, go(step, st) the step's own button }
const SL_ART = {
  inbox: (c) => `<path d="M58 38h108l16 34v18H42V72z" fill="${c(45, .6)}"/><path d="M42 72h42q3 12 28 12t28-12h42v18H42z" fill="${c(45, .48)}"/><rect x="74" y="12" width="76" height="48" rx="4" fill="#fff" stroke="${c(45, .72)}" stroke-width="2"/><path d="M74 14l38 26 38-26" fill="none" stroke="${c(45, .6)}" stroke-width="3"/>`,
  uncat: (c) => [[52, 20], [92, 150], [132, 340]].map(([x, q], i) => `<path d="M${x} ${26 + i * 6}l18-16 18 16v46H${x}z" fill="${c(q, .68)}"/><circle cx="${x + 18}" cy="${26 + i * 6}" r="4" fill="#fff"/><text x="${x + 18}" y="${58 + i * 6}" font-size="24" text-anchor="middle" fill="#fff">?</text>`).join(''),
  recurring: (c) => [0, 1, 2].map((q) => `<ellipse cx="112" cy="${78 - q * 13}" rx="58" ry="13" fill="${c(200 + q * 50, .62)}" stroke="${c(200 + q * 50, .46)}" stroke-width="2"/>`).join('') + `<path d="M112 34v-14M112 12h.1" stroke="${c(25, .55)}" stroke-width="8" stroke-linecap="round"/>`,
  cards: (c) => `<rect x="50" y="16" width="98" height="62" rx="9" fill="${c(250, .56)}"/><rect x="50" y="30" width="98" height="12" fill="${c(250, .36)}"/><rect x="92" y="34" width="86" height="56" rx="4" fill="#fff" stroke="#0002"/>${[46, 58, 70].map((y) => `<path d="M102 ${y}h38M154 ${y}h14" stroke="#8a8078" stroke-width="4" stroke-linecap="round"/>`).join('')}`,
  owed: (c) => `<path d="M112 16v66M84 88h56M62 30h100" stroke="${c(55, .5)}" stroke-width="6" stroke-linecap="round"/><path d="M42 66a20 12 0 0 0 40 0zM142 58a20 12 0 0 0 40 0z" fill="${c(85, .74)}"/><path d="M62 30l-20 36M62 30l20 36M162 30l-20 28M162 30l20 28" stroke="${c(55, .5)}" stroke-width="2"/>`,
  balances: (c) => `<path d="M46 32q0-14 14-14h100q14 0 14 14v42q0 14-14 14H60q-14 0-14-14z" fill="${c(40, .52)}"/><rect x="62" y="8" width="96" height="28" rx="4" fill="${c(150, .74)}"/><circle cx="110" cy="22" r="8" fill="#fff" opacity=".6"/><path d="M46 36h128v38q0 14-14 14H60q-14 0-14-14z" fill="${c(40, .6)}"/><circle cx="158" cy="62" r="7" fill="#f3d48a"/>`,
  review: (c) => [[50, 62], [250, 40], [150, 26], [350, 16]].map(([q, v], i) => `<rect x="${48 + i * 34}" y="${86 - v}" width="26" height="${v}" rx="5" fill="${c(q, .66)}"/>`).join('') + '<path d="M44 88h140" stroke="#8a8078" stroke-width="3" stroke-linecap="round"/>',
  backup: (c) => `<rect x="62" y="34" width="100" height="54" rx="7" fill="${c(230, .58)}"/><rect x="54" y="24" width="116" height="18" rx="6" fill="${c(230, .46)}"/><path d="M112 2v34M100 25l12 13 12-13" fill="none" stroke="${c(150, .56)}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><rect x="98" y="52" width="28" height="12" rx="6" fill="#fff"/>`,
};
function sceneSeal(k) {
  const hid = isHidden(), base = S.st.base, card = h('div', { class: 'pn-card sl-card' }), pile = h('div', { class: 'sl-pile' }), shelf = h('div', { class: 'sl-shelf no-page-swipe', role: 'group', 'aria-label': '最近 12 個月' }), note = h('p', { class: 'sl-note' }), later = [];
  let st = null, P0 = scPal(), busy = false;
  const el = scBox('pn-seal', (box, W, H, P) => {
    P0 = P; const id = `sl${++scIds}`, old = box.querySelector(':scope > svg'), pic = scSvg(W, H, `<defs>${scGrad(id, P.d ? P.area(4) : scK(.955, scLim(P.n[1], .008, .03), P.n[0]), P.d ? P.area(3) : scK(.9, scLim(P.n[1], .012, .04), P.n[0]))}</defs><rect width="${W}" height="${H}" fill="url(#${id})"/><rect y="${H - 26}" width="${W}" height="26" fill="${P.own(60, P.d ? .36 : .62, .06)}"/><rect y="${H - 26}" width="${W}" height="6" fill="${P.own(60, P.d ? .46 : .72, .06)}"/>`, '');
    pic.removeAttribute('role'); pic.setAttribute('aria-hidden', 'true'); if (old) old.replaceWith(pic); else box.prepend(pic); box.style.setProperty('--pn-ink', P.ink); box.style.setProperty('--pn-halo', P.halo); books();
  });
  el.append(note, pile, shelf);
  const flow = (ym) => k.flows[ym] || null, hue = (name) => scLch(catLook(name).color)[2], tone = (ym, L) => { const f = flow(ym); return !hid && f && f.cats.length ? P0.own(hue(f.cats[0][0]), L, .09) : P0.key(L, .8); };
  const top = Math.max(1, ...Object.values(k.flows).map((f) => f.out));
  const books = () => {
    const list = [...k.months].reverse(), room = Math.max(8, Math.min(30, ((el.clientWidth || 340) - 32 - (list.length - 1) * 4) / list.length));
    shelf.replaceChildren(...list.map((x) => { const f = flow(x.month), mine = st && x.month === st.month, shut = mine ? st.closed : x.closed, w = hid || !f ? .7 : .52 + .48 * Math.sqrt(f.out / top);
      return h('button', { type: 'button', class: `sl-book${shut ? '' : ' open'}${mine ? ' on' : ''}`, 'data-m': x.month, 'aria-pressed': String(!!mine), 'aria-label': `${x.month.slice(0, 4)} 年 ${closeLabel(x.month)}${shut ? '，結帳了' : '，還沒結帳'}`, style: `width:${scN(room * w)}px;height:${50 + (+x.month.slice(5) * 7) % 3 * 7}px;${shut ? `--bk:${tone(x.month, P0.d ? .5 : .58)};--bd:${tone(x.month, P0.d ? .4 : .47)}` : ''}`, onclick: () => { if (!busy && !mine) k.load(x.month); } }, h('span', null, String(+x.month.slice(5)))); }));
    const on = shelf.querySelector('.on'); if (on && shelf.scrollWidth > shelf.clientWidth + 2) shelf.scrollLeft = on.offsetLeft - shelf.clientWidth / 2;
  };
  const cover = () => { const f = flow(st.month), sum = f ? f.cats.reduce((t, c) => t + c[1], 0) || 1 : 1, line = (w, v) => h('span', { class: 'num' }, `${w} ${num(v, base)}`);
    return h('div', { class: `sl-cover${st.closed ? ' inked' : ''}`, style: `--bk:${tone(st.month, P0.d ? .5 : .58)};--bd:${tone(st.month, P0.d ? .4 : .47)}` }, h('div', { class: 'sl-label' }, h('b', null, closeLabel(st.month)), h('small', null, `${st.month.slice(0, 4)} 年`), f ? [line('花了', f.out), line('留下', f.in - f.out)] : h('span', null, '沒有帳')),
      f && !hid && f.cats.length ? h('div', { class: 'sl-band', 'aria-hidden': 'true' }, f.cats.slice(0, 6).map(([c, v]) => h('i', { style: `flex:${scN(v / sum * 100)};background:${catLook(c).color}` }))) : null, f && f.cats.length && !hid ? h('span', { class: 'sl-most' }, `${f.cats[0][0]}最多`) : null,
      h('i', { class: 'sl-ink', 'aria-hidden': 'true' }, h('b', null, '結帳'), h('small', null, st.closed ? dkMd(String(st.closed_at)) : dkMd(ymd(new Date()))))); };
  const todo = () => { const open = st.steps.filter((s) => !s.done); return [...open.filter((s) => !later.includes(s.id)), ...later.map((id) => open.find((s) => s.id === id)).filter(Boolean)]; };
  const yes = (s) => (s.auto ? '這次略過' : '好了'), ticks = () => st.steps.filter((s) => s.ticked).map((s) => s.id);
  const kept = async (p) => { const was = st; await k.save(p); if (st === was) paint(); };      // (it could not be saved, which was said: the card is back)
  const flick = async (s, way, e) => {
    if (busy) return; busy = true; e.classList.remove('hold'); e.style.transform = `translate(${way * (el.clientWidth || 400)}px, -16px) rotate(${way * 18}deg)`; e.style.opacity = 0;
    if (!dkCalm()) await new Promise((r) => setTimeout(r, 210)); busy = false;
    if (way < 0) { const i = later.indexOf(s.id); if (i >= 0) later.splice(i, 1); later.push(s.id); paint(); } else await kept({ ticks: [...ticks(), s.id] });
  };
  const leaf = (s, i) => {
    const c = (q, L) => P0.own(q, L, .09), go = k.go(s, st), e = h('div', { class: 'sl-leaf no-sheet-swipe', style: `z-index:${9 - i};--i:${i}` }, h('b', null, s.title), s.detail ? h('p', null, s.detail) : null, h('div', { class: 'sl-pic', 'aria-hidden': 'true' }, scSvg(224, 94, SL_ART[s.id] ? SL_ART[s.id](c) : '', '')), i ? null : go, h('em', { 'aria-hidden': 'true' })); if (i) { e.setAttribute('aria-hidden', 'true'); e.inert = true; return e; }
    let q = null; const mark = e.querySelector('em');
    e.addEventListener('pointerdown', (v) => { if (busy || v.target.closest('button')) return; q = { x: v.clientX, t: v.timeStamp }; try { e.setPointerCapture(v.pointerId); } catch { /* an old browser */ } });
    e.addEventListener('pointermove', (v) => { if (!q) return; const d = v.clientX - q.x; e.classList.add('hold'); e.style.transform = `translate(${scN(d)}px, ${scN(-Math.abs(d) * .05)}px) rotate(${scN(d * .05)}deg)`; mark.textContent = d < 0 ? '等一下' : yes(s); mark.className = d < 0 ? 'no' : ''; mark.style.opacity = scLim(Math.abs(d) / 80, 0, 1); });
    const up = (v) => { if (!q) return; const d = v.clientX - q.x, fast = Math.abs(d) / Math.max(1, v.timeStamp - q.t) > .6; q = null; if (v.type === 'pointerup' && (Math.abs(d) > 84 || (fast && Math.abs(d) > 24))) flick(s, d > 0 ? 1 : -1, e); else { e.classList.remove('hold'); e.style.transform = ''; mark.style.opacity = 0; } };
    e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); return e;
  };
  const press = async () => {                                           // the stamp comes down, the ink stays, the book goes to its place; then the month is closed
    if (busy || !st || st.closed || !st.all_done) return; const c = pile.querySelector('.sl-cover'), hand = pile.querySelector('.sl-hand'), wait = (t) => new Promise((r) => setTimeout(r, t)); if (!c || !hand) { await kept({ close: true }); return; } busy = true;
    if (!dkCalm()) { hand.classList.add('down'); await wait(130); c.classList.add('inked'); if (navigator.vibrate) try { navigator.vibrate(12); } catch { /* not on this phone */ } await wait(150); hand.classList.add('up'); await wait(420);
      const to = shelf.querySelector('.on'), a = c.getBoundingClientRect(); if (to) { const r = to.getBoundingClientRect(); c.classList.add('fly'); c.style.transform = `translate(${scN(r.left + r.width / 2 - a.left - a.width / 2)}px, ${scN(r.top + r.height / 2 - a.top - a.height / 2)}px) scale(.14, .28)`; c.style.opacity = .3; await wait(520); } }
    busy = false; await kept({ close: true });
  };
  const paint = () => {
    const left = todo(), auto = st.steps.filter((s) => s.auto && s.done && !s.ticked).length, f = flow(st.month); books(); note.textContent = st.closed ? '' : left.length ? (auto ? `另外 ${auto} 項已經幫你檢查好了` : '') : '都看過了';
    if (st.closed) pile.replaceChildren(cover()); else if (left.length) pile.replaceChildren(...left.slice(0, 3).map(leaf)); else pile.replaceChildren(cover(), h('button', { type: 'button', class: 'sl-hand', 'aria-label': '蓋章', onclick: press }, scSvg(74, 96, `<rect x="25" y="26" width="24" height="46" rx="11" fill="${P0.own(45, .5, .09)}"/><circle cx="37" cy="21" r="19" fill="${P0.own(45, .58, .1)}"/><rect x="4" y="70" width="66" height="20" rx="6" fill="${P0.own(45, .4, .08)}"/>`, '')));
    const s = left[0], mo = closeLabel(st.month);
    card.replaceChildren(...(st.closed ? [h('div', { class: 'pn-row pn-big' }, h('b', null, `${mo}結帳了`), f ? h('span', { class: 'num' }, `花了 ${num(f.out, base)}`) : null), h('p', { class: 'hint' }, `${dkMd(String(st.closed_at))} 蓋的章${st.locked ? '，也鎖住了' : ''}。書越厚，那個月花越多；點一本就看那個月。`)]
      : s ? [h('div', { class: 'pn-row' }, h('b', null, s.title), h('span', { class: 'num' }, `還有 ${left.length} 件`)), h('p', { class: 'hint' }, `往右撥就是${s.auto ? '這次略過' : '好了'}，往左撥等一下再看。`), h('div', { class: 'row-inline pn-acts' }, dkBtn(yes(s), () => flick(s, 1, pile.firstChild), true), left.length > 1 ? dkBtn('等一下再看', () => flick(s, -1, pile.firstChild)) : null)]
        : [h('div', { class: 'pn-row pn-big' }, h('b', null, `${mo}都看過了`)), h('p', { class: 'hint' }, `蓋個章，${mo}就放上書架${S.st.accounts.some((a) => a.currency !== base) ? '，外幣的匯率也會固定在這個月' : ''}。`), h('div', { class: 'row-inline pn-acts' }, dkBtn('蓋章', press, true))]));
  };
  return { el: h('div', { class: 'pn-sec sl-sec' }, el, card), press, set: (v) => { if (st && st.month !== v.month) later.length = 0; st = v; const m = k.months.find((x) => x.month === v.month); if (m) Object.assign(m, { closed: v.closed, closed_at: v.closed_at }); paint(); } };
}

// ------------------------------------------------------------------ 校正餘額：數錢
// The cash in the wallet, put on a tray by tapping: what it comes to goes into 「實際餘額」, the difference is said at once, and something forgotten can be recorded right there.
// k = { acc(): the account, input: the 實際餘額 box, record(diff, seed): opens the entry form }
const COINS = { TWD: [[1000, 500, 100], [50, 10, 5, 1]], JPY: [[10000, 5000, 1000], [500, 100, 50, 10, 5, 1]], USD: [[100, 50, 20, 10, 5, 1], [.25, .1, .05, .01]], EUR: [[100, 50, 20, 10, 5], [2, 1, .5, .2, .1, .05, .02, .01]], CNY: [[100, 50, 20, 10, 5], [1, .5, .1]], HKD: [[1000, 500, 100, 50, 20], [10, 5, 2, 1, .5, .2, .1]],
  KRW: [[50000, 10000, 5000, 1000], [500, 100, 50, 10]], THB: [[1000, 500, 100, 50, 20], [10, 5, 2, 1, .5, .25]], SGD: [[100, 50, 10, 5, 2], [1, .5, .2, .1, .05]], GBP: [[50, 20, 10, 5], [2, 1, .5, .2, .1, .05, .02, .01]], MYR: [[100, 50, 20, 10, 5, 1], [.5, .2, .1, .05]], AUD: [[100, 50, 20, 10, 5], [2, 1, .5, .2, .1, .05]], VND: [[500000, 200000, 100000, 50000, 20000], [10000, 5000, 2000, 1000]], PHP: [[1000, 500, 200, 100, 50, 20], [10, 5, 1, .25]] };
function sceneCount(k) {
  const card = h('div', { class: 'pn-card ct-card' }), tray = h('div', { class: 'ct-tray' }), keys = h('div', { class: 'ct-keys', role: 'group', 'aria-label': '點一下放一個' }), had = new Map(); let ccy = '', P0 = null, ask = 0, tips = [];
  const HUE = [235, 55, 20, 85, 300, 150, 200], METAL = [[.8, .085, 88], [.85, .012, 250], [.85, .012, 250], [.72, .08, 55]], unit = () => 10 ** Math.max(digits(ccy), 2), sum = () => Math.round([...had].reduce((t, [v, c]) => t + v * c * unit(), 0)) / unit(), say2 = (v) => (v < 1 ? String(v).replace(/^0/, '') : v >= 10000 && ccy !== 'JPY' ? `${v / 1000}k` : String(v));
  const face = (v) => { const [notes, coins] = COINS[ccy], i = notes.indexOf(v); if (i >= 0) return scSvg(82, 46, `<rect x="2" y="3" width="78" height="40" rx="5" fill="${P0.own(HUE[i % 7], P0.d ? .74 : .78, .075)}" stroke="rgba(0,0,0,.16)"/><rect x="7" y="8" width="68" height="30" rx="3" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.6"/><circle cx="21" cy="23" r="9" fill="#fff" opacity=".5"/><text x="${v >= 1000 ? 51 : 53}" y="${v >= 1000 ? 29 : 30}" font-size="${v >= 1000 ? 16.5 : 19}" text-anchor="middle" fill="${scK(.3, .02, 60)}">${say2(v)}</text>`, '');
    const j = coins.indexOf(v), r = 21 - j * (9 / coins.length), [L, C, H] = METAL[Math.min(3, j === coins.length - 1 && j > 1 ? 3 : j)]; return scSvg(46, 46, `<circle cx="23" cy="23" r="${scN(r)}" fill="${scK(L, C, H)}" stroke="rgba(0,0,0,.22)"/><circle cx="23" cy="23" r="${scN(r - 3.6)}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.6"/><text x="23" y="${v >= 100 || v < 1 ? 28 : 29}" font-size="${v >= 100 || v < 1 ? 13 : 17}" text-anchor="middle" fill="${scK(.3, .02, 60)}">${say2(v)}</text>`, ''); };
  const el = scBox('pn-count', (box, W, H, P) => {
    if (!COINS[ccy]) return; P0 = P; box.style.backgroundImage = `linear-gradient(${P.d ? P.area(4) : scK(.955, scLim(P.n[1], .008, .03), P.n[0])}, ${P.d ? P.area(3) : scK(.9, scLim(P.n[1], .012, .04), P.n[0])})`; box.style.setProperty('--ct-wood', P.own(55, P.d ? .42 : .64, .06)); box.style.setProperty('--ct-felt', P.own(55, P.d ? .34 : .73, .05)); box.style.setProperty('--pn-ink', P.ink); box.style.setProperty('--pn-halo', P.halo); make();
  });
  el.append(tray, keys);
  const put = (v, d) => { const c = Math.max(0, (had.get(v) || 0) + d); if (c > 999) return; if (c) had.set(v, c); else had.delete(v); k.input.value = had.size ? String(sum()) : ''; k.changed(); if (d > 0 && navigator.vibrate) try { navigator.vibrate(4); } catch { /* not on this phone */ } paint(d > 0 ? v : null); tell(); };
  let made = ''; const make = () => {                                    // the money to tap, notes over coins; held down it goes on (only the same picture in other colours or of other money is made again: a finger may be on it)
    const sig = `${ccy}${P0.K}${P0.d}${P0.n[0]}`; if (sig === made) return; made = sig; paint();
    keys.replaceChildren(...COINS[ccy].map((row) => h('div', { class: 'ct-row', style: `--n:${row.length}` }, row.map((v) => {
      const b = h('button', { type: 'button', 'data-v': v, 'aria-label': `放一個 ${v}` }, face(v)); let t = 0, held = false; const off = () => { clearTimeout(t); clearInterval(t); t = 0; };
      b.addEventListener('pointerdown', () => { held = false; t = setTimeout(() => { held = true; t = setInterval(() => put(v, 1), 130); }, 430); }); for (const q of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(q, off);
      b.addEventListener('contextmenu', (e) => e.preventDefault()); b.addEventListener('click', () => { if (held) { held = false; return; } put(v, 1); }); return b; }))));
  };
  const paint = (fresh) => {
    const list = COINS[ccy].map((row) => row.filter((v) => had.has(v)));
    tray.replaceChildren(...(had.size ? list.filter((r) => r.length).map((row) => h('div', { class: 'ct-piles' }, row.map((v) => { const c = had.get(v), few = Math.min(c, 6); return h('button', { type: 'button', class: `ct-pile${v === fresh ? ' new' : ''}${COINS[ccy][0].includes(v) ? '' : ' coin'}`, 'data-v': v, title: '點一下拿走一個', 'aria-label': `${v} 有 ${c} 個，點一下拿走一個`, onclick: () => put(v, -1) }, h('i', { style: `--h:${few}` }, Array.from({ length: few }, (_, i) => { const p = face(v); p.style.setProperty('--i', i); p.style.setProperty('--r', `${scN(scRnd(v + i) * 7 - 3.5)}deg`); return p; })), h('small', { class: 'num' }, `×${c}`)); }))) : [h('p', null, '點下面的錢，放進盤子裡')]));
  };
  const tell = () => {
    const a = k.acc(), dp = 10 ** digits(ccy), s = sum(), d = Math.round((s - a.balance) * dp) / dp, hid = isHidden(), m = (v) => `${num(v, ccy)}${ccyTail(ccy)}`; const mine = ++ask;
    if (!had.size) { card.replaceChildren(h('div', { class: 'pn-row' }, h('b', null, '錢包裡有多少？')), h('p', { class: 'hint' }, `帳上是 ${m(a.balance)}。點一下放一個，按住會一直放；放錯了，點盤子裡的拿走。`)); return; }
    const acts = h('div', { class: 'row-inline pn-acts' }, d ? dkBtn(`補記一筆${d < 0 ? '支出' : '收入'} ${num(Math.abs(d), ccy)}`, () => k.record(d), true) : null, dkBtn('清掉重數', () => { had.clear(); k.input.value = ''; k.changed(); paint(); tell(); })), may = h('div', { class: 'ct-tips' });
    card.replaceChildren(h('div', { class: 'pn-row pn-big' }, h('b', null, d === 0 ? '剛好，一毛不差' : hid ? '和帳上不一樣' : d < 0 ? '錢包比較少' : '錢包比較多'), d ? h('span', { class: 'num' }, m(Math.abs(d))) : h('span', { class: 'pos' }, '✓')), h('p', { class: 'hint' }, `數到 ${m(s)}，帳上 ${m(a.balance)}。${!d ? '不用改。' : d < 0 ? '還沒數完就繼續放。漏記了就補一筆；找不到原因，按最下面的「校正」。' : '有收到沒記的就補一筆；找不到原因，按最下面的「校正」。'}`), may, acts);
    if (d < 0) setTimeout(async () => { if (mine !== ask || !el.isConnected) return; try { await needScript('app-guess.js'); const g = await guessData(); if (mine !== ask) return; tips = guessRank(g, g.rows.expense || [], { when: new Date(), amount: Math.abs(d), account: a.id, limit: 3 }).filter((x) => x.category && x.amount > 0 && Math.abs(Math.log(Math.abs(d) / x.amount)) < 1.1); if (tips.length) may.replaceChildren(h('span', { class: 'hint' }, '會不會是'), ...tips.map((x) => h('button', { type: 'button', class: 'chip-pick', onclick: () => k.record(d, { category: x.category, note: x.note || '' }) }, x.note || x.category))); } catch { /* no guess, then */ } }, 500);
  };
  const wrap = h('div', { class: 'pn-sec ct-sec' }, el, card);
  return { el: wrap, clear: () => { if (had.size) { had.clear(); if (P0) paint(); tell(); } }, set: () => { const a = k.acc(); wrap.hidden = !k.cash(a) || !COINS[a.currency]; if (wrap.hidden) return; if (a.currency !== ccy) { ccy = a.currency; had.clear(); if (P0) make(); } tell(); }, sum: () => (had.size ? sum() : null) };
}
