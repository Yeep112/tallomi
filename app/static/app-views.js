// 1.81.105 另一種樣子（使用者 2026-12-26 14:20「其他介面不用拘泥在一般的格式」、15:11 選的）: 帳戶「錢包」, 代墊「天平」, 交易「時間河」.
// Read only when a page is switched to its other look (needScript, LAZY_JS), so nobody else carries it. Every page keeps the look it had: the
// button in its head switches there and back, remembered on this device (`pw_view_<page>`, lookNew()/lookSwitch() in app.js). They show what the ordinary pages
// already read (the same requests, so they work offline and in the phone's own version) and use the same forms; nothing new is stored.

const insSvg = (tag, attrs, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.append(...kids); return e; };
// (another currency: by what that account's balance is worth, for its size only)
const dayWorth = (x) => { const a = acct(x.account_id), v = Number(x.amount) || 0; return a ? inBase(v, a.currency, null, x.time) || 0 : v; };

// ------------------------------------------------------------------ 帳戶：錢包
// The accounts as cards in a wallet, each with its own colour, the names and balances in sight; a tap takes one out: its bill (a credit card), its last
// entries and what can be done with it come after it. A second tap puts it back.
// (1.81.113, 使用者的五家銀行都是同一種淡藍: a picture chosen for an account kept the automatic blue with it, which counted as a colour of its own)
const ownColor = (a) => (a.color && String(a.color).toUpperCase() !== String(autoAccountIcon(a).color).toUpperCase() ? a.color : '');
// 1.81.113: the line under the name — the part of a card that is in sight in the wallet: what is to be paid, else what a foreign balance is worth, else what this month did (filled in by viewWallet)
const walletDue = (d) => `要繳 ${num(d.left, d.currency)}・${d.days_left < 0 ? `已過 ${-d.days_left} 天` : `${+d.due_date.slice(5, 7)}/${+d.due_date.slice(8)}`}`;
// (1.81.119: at the foot of the card in front, what the line under its name has not said yet)
const walletLeft = (d) => (d.days_left < 0 ? `${+d.due_date.slice(5, 7)}/${+d.due_date.slice(8)} 到期` : d.days_left === 0 ? '今天到期' : d.days_left === 1 ? '明天到期' : `還有 ${d.days_left} 天`);
const walletSub = (a, base, due) => h('small', { class: 'wal-sub num' + (due && due.days_left <= 3 ? ' neg' : '') }, due ? walletDue(due) : a.held ? '幫別人保管' : a.currency !== base && a.base_value != null ? `約 ${num(a.base_value, base)}${ccyTail(base)}` : '');
function walletCard(a, base, due, i) {
  const l = accLook(a), own = ownColor(a) || groupColor(a.name, true, i),      // (every bank has the same blue until it is given a colour: told apart here — and once its picture is read, in the picture's own colour, tintCard)
    v = Number(a.balance), same = a.currency === base;
  return h('button', { type: 'button', class: 'wal-card', 'data-acc': a.id, 'aria-expanded': 'false', style: `--wc:${own}` },
    h('span', { class: 'wal-top' }, h('i', { class: 'wal-ic', 'aria-hidden': 'true' }, String(l.icon).startsWith('data:') ? h('img', { src: l.icon, alt: '' }) : l.icon), h('span', { class: 'wal-id' }, h('b', { class: 'wal-name' }, a.name), walletSub(a, base, due)), h('span', { class: 'wal-bal num' }, num(v, a.currency), h('small', null, ccyTail(a.currency)))),
    h('span', { class: 'wal-face', 'aria-hidden': 'true' }), h('span', { class: 'wal-low' }, h('span', { class: 'wal-what' }, a.pile ? (S.walStocks ? '點一下收起來' : '點一下看每一檔') : a.stock ? '股票' : v < 0 && !isHidden() ? '還沒還的' : '餘額'), h('span', { class: 'num' }, same ? '' : a.base_value == null ? '需要匯率' : `約 ${num(a.base_value, base)}${ccyTail(base)}`), due ? h('span', { class: 'wal-due' + (due.days_left <= 3 ? ' soon' : '') }, walletLeft(due)) : null));
}
// the colour of a bank's own picture (使用者 2026-12-26 19:16: every bank card was the same blue): the strongest hue in it, not its average — a logo on white averages to grey
function tintCard(card, a) {
  if (ownColor(a) || a.pile) return; const im = card.querySelector('.wal-ic img'); if (!im) return; const kept = S.walTint || (S.walTint = {}), key = String(a.icon).slice(0, 4000), put = (c) => { if (!c) return; card.style.setProperty('--wc', c); document.querySelectorAll(`.gl-bars [data-tint="${a.id}"]`).forEach((e) => e.style.setProperty('--c', c)); };
  if (key in kept) { put(kept[key]); return; }
  const read = () => { try {
    const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 24, 24); const px = g.getImageData(0, 0, 24, 24).data, bins = Array.from({ length: 18 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < px.length; i += 4) { const [r, gg, b, al] = [px[i], px[i + 1], px[i + 2], px[i + 3]], hi = Math.max(r, gg, b), d = hi - Math.min(r, gg, b); if (al < 90 || d < 40) continue; const hue = (hi === r ? ((gg - b) / d + 6) % 6 : hi === gg ? (b - r) / d + 2 : (r - gg) / d + 4) * 60, k = bins[Math.floor(hue / 20) % 18]; k[0] += d; k[1] += r * d; k[2] += gg * d; k[3] += b * d; }
    const top = bins.reduce((x, y) => (y[0] > x[0] ? y : x)); kept[key] = top[0] > 1500 ? `rgb(${top.slice(1).map((v) => Math.round(v / top[0])).join(' ')})` : null; put(kept[key]); } catch { kept[key] = null; } };
  if (im.complete && im.naturalWidth) read(); else im.addEventListener('load', read, { once: true });
}
// 90 days of one balance as a line (no numbers on it: it is a picture beside the words). `cls` — the faint one on the card, or the one in the panel.
function glanceLine(trend, cls) {
  const lo = Math.min(...trend, 0), hi = Math.max(...trend, lo + 1), n = trend.length - 1, y = (v) => 38 - (v - lo) / (hi - lo) * 34, pts = trend.map((v, i) => `${(i / n * 200).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return insSvg('svg', { class: `gl-line ${cls}`, viewBox: '0 0 200 40', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, insSvg('polygon', { points: `0,40 ${pts} 200,40` }), insSvg('polyline', { points: pts }));
}
const signed = (v, ccy, up) => (isHidden() || !v ? num(Math.abs(v), ccy) : `${up ? '+' : '−'}${num(Math.abs(v), ccy)}`), glDay = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
// what an account's balance has been and what is coming: the panel beside a card that was taken out (GET /api/accounts/glance)
function glancePanels(a, g) {
  const c = a.currency, short = g.low && g.low[1] < 0 && Number(a.balance) >= 0, pane = (cls, title, ...kids) => h('section', { class: `section gl-pane ${cls}` }, h('div', { class: 'section-head' }, h('h2', null, title)), kids);
  const owes = Number(a.balance) < 0, next = pane('gl-next' + (short ? ' short' : ''), '接下來 30 天', g.next.length ? [h('p', { class: 'gl-end' }, short ? [`${glDay(g.low[0])} 會不夠 `, h('b', { class: 'num neg' }, num(-g.low[1], c))] : [owes ? '之後大約還欠 ' : '扣完大約剩 ', h('b', { class: 'num' }, num(owes ? Math.max(0, -g.end) : g.end, c)), ccyTail(c)]),
    h('div', { class: 'gl-rows' }, g.next.slice(0, 5).map((x) => h('div', null, h('span', { class: 'num muted' }, glDay(x.date)), h('span', null, x.name + (x.over ? `（帳單，已過 ${x.over} 天）` : x.kind === 'card' ? '（帳單）' : '')), h('b', { class: 'num ' + (x.amount > 0 ? 'pos' : 'neg') }, signed(x.amount, c, x.amount > 0))))), g.next.length > 5 ? h('p', { class: 'hint' }, `還有 ${g.next.length - 5} 筆`) : null]
    : h('p', { class: 'hint' }, '沒有排定的扣款。房租、訂閱設成定期交易，信用卡設好結帳日，這裡就會先算給你看。'));
  const trend = pane('gl-trend', '最近 90 天', glanceLine(g.trend, 'pane'), h('div', { class: 'gl-ends' }, h('span', { class: 'num' }, num(g.trend[0], c)), h('span', { class: 'muted' }, '現在'), h('span', { class: 'num' }, num(g.trend[g.trend.length - 1], c))),
    h('div', { class: 'gl-month' }, h('span', null, '這個月進 ', h('b', { class: 'num pos' }, signed(g.in, c, true))), h('span', null, '出 ', h('b', { class: 'num neg' }, signed(g.out, c, false)))));
  const most = g.cats.length ? g.cats[0][1] : 1, where = g.cats.length ? pane('gl-cats', '花在哪裡（90 天）', h('div', { class: 'gl-bars' }, g.cats.map(([n, v]) => h('div', { style: `--p:${Math.round(v / most * 100)}%;--c:${catLook(n).color}` }, catChip(n, 'sm'), h('span', null, n), h('b', { class: 'num' }, `${Math.round(v / g.spent * 100)}%`))))) : null;
  return [next, trend, where].filter(Boolean);
}
// nothing taken out, on a wide window: where the money is, and which account runs short in the coming 30 days
function glanceAll(list, all, base) {
  const have = list.filter((a) => !a.stock && !a.held && a.base_value > 0).sort((x, y) => y.base_value - x.base_value), sum = have.reduce((s, a) => s + a.base_value, 0), short = shortOnes(list, all);
  return h('section', { class: 'section gl-pane gl-all' }, h('div', { class: 'section-head' }, h('h2', null, '錢放在哪裡')),
    sum ? h('div', { class: 'gl-bars' }, have.slice(0, 8).map((a) => h('div', { 'data-tint': a.id, style: `--p:${Math.round(a.base_value / have[0].base_value * 100)}%;--c:${ownColor(a) || (S.walTint || {})[String(a.icon).slice(0, 4000)] || accLook(a).color}` }, accChip(a, 'sm'), h('span', null, a.name), h('b', { class: 'num' }, `${Math.round(a.base_value / sum * 100)}%`)))) : h('p', { class: 'hint' }, '還沒有餘額是正的帳戶。'),
    short.length ? null : h('p', { class: 'hint' }, '接下來 30 天排定的扣款，每個帳戶都夠扣。'), h('p', { class: 'hint' }, '點左邊一張卡片，看它最近的走勢和接下來會扣什麼。'));
}
async function viewWallet(view) {
  const base = S.st.base, phone = isPhone(), all = S.st.accounts.filter((a) => !a.archived), cfg = (S.st.prefs && S.st.prefs.card_cycles) || {}, ago = rAdd(rYmd(new Date()), -90);
  const rare = (a) => !a.stock && !cfg[String(a.id)] && Number(a.balance) === 0 && (!a.tx_count || (a.last_used || '') < ago);
  let list = all.filter((a) => !rare(a)), rares = all.filter(rare); if (!list.length) { list = all; rares = []; }
  list = accountGroups(list).flatMap((g) => g.rows).concat(list.filter((a) => a.base_value == null && !accountGroups(list).some((g) => g.rows.includes(a))));
  // 1.81.106 (使用者 2026-12-26 17:16 貼回：錢包把股票帳戶合成一張): two or more stock accounts are one card, at their place; a tap on it puts them out below it, again takes them in
  const stocks = list.filter((a) => a.stock), fold = stocks.length > 1; if (stocks.some((a) => a.id === S.walOut)) S.walStocks = true;
  if (fold) { const at = list.indexOf(stocks[0]), worth = stocks.reduce((s, a) => s + (Number(a.base_value) || 0), 0);
    list = [...list.slice(0, at), { id: 'stocks', name: `股票（${stocks.length}）`, stock: true, pile: true, currency: base, balance: worth, base_value: worth, icon: '', color: '' }, ...(S.walStocks ? stocks : []), ...list.slice(at).filter((a) => !a.stock)]; }
  const [bills, all90] = await Promise.all([Object.keys(cfg).length ? api('GET', '/api/cards').then((r) => r.items || [], () => []) : [], api('GET', '/api/accounts/glance').catch(() => null)]), seen = (id) => (all90 && all90.accounts[id]) || null;
  const acts = [h('button', { class: 'btn', type: 'button', onclick: () => openCalibrateDialog(null) }, '校正餘額'), h('button', { class: 'btn primary', type: 'button', onclick: () => openAccountDialog(null) }, '新增帳戶')];
  // (1.81.113: on a phone the two buttons made a row of their own over the wallet; they are used now and then, the cards every time — they come after them)
  view.append(h('div', { class: 'page-head pn-head' }, h('div', null, h('h1', null, '帳戶', eyeButton('accounts'))), h('div', { class: 'head-btns' }, lookSwitch('accounts'), phone ? null : acts)),
    netWorthCard(S.st.accounts, base, netWorthTrend({ compact: phone })), ...cashBelowZero(all),
    ...shortOnes(list, all90).map((x) => shortOne(x, () => { if (S.walOut !== x.a.id) take(x.a.id); })));
  const more = h('div', { class: 'wal-more' }), box = h('div', { class: 'wal' }), cards = list.map((a, i) => { const el = walletCard(a, base, bills.find((c) => c.account_id === a.id && c.left > 0 && !c.told), i); el.onclick = () => (a.pile ? pile() : take(a.id)); if (fold && a.stock && !a.pile) el.classList.add('sub'); if (a.pile) { el.classList.add('pile'); el.setAttribute('aria-expanded', String(!!S.walStocks)); }
    const g = !a.stock && seen(a.id); tintCard(el, a);
    if (g) { el.querySelector('.wal-face').append(glanceLine(g.trend, 'face')); const words = [`這個月`, g.in ? signed(g.in, a.currency, true) : '', g.out ? signed(g.out, a.currency, false) : ''].filter(Boolean).join('　'), sub = el.querySelector('.wal-sub');
      if (g.in || g.out) el.querySelector('.wal-what').textContent = words; if (sub && !sub.textContent && (g.in || g.out)) { sub.textContent = words; sub.classList.add('mo'); } }
    return el; });
  box.append(...cards, more); view.append(box); if (phone) view.append(h('div', { class: 'wal-foot' }, acts));
  if (rares.length) view.append(h('details', { class: 'section wal-rare', 'data-fold-key': 'wal-rare' }, h('summary', null, h('b', null, `不常用（${rares.length}）`), h('small', { class: 'muted' }, '餘額 0、90 天沒用')), h('div', { class: 'wal-rare-list' }, rares.map((a) => h('button', { type: 'button', class: 'btn sm ghost', onclick: () => openAccountDialog(a) }, a.name)))));
  const closed = S.st.accounts.length - all.length; if (closed) view.append(h('p', { class: 'hint' }, `另外有 ${closed} 個已封存的帳戶，在原本的樣子裡看得到。`));
  if (S.walOut != null && !list.some((a) => a.id === S.walOut)) S.walOut = null;
  let from = 0;                                                        // (a wide window, a long wallet: what belongs to the card starts where the page is scrolled to)
  const STEP = 62, layout = () => {
    const side = box.clientWidth >= 820, w = side ? 400 : Math.min(460, box.clientWidth), H = Math.round(w * .56), out = side ? -1 : list.findIndex((a) => a.id === S.walOut);
    box.style.setProperty('--ww', `${w}px`); box.style.setProperty('--wh', `${H}px`); box.classList.toggle('wide', side); box.classList.toggle('out', S.walOut != null);
    let y = 0, k = 0; const below = out >= 0 ? H + 14 + more.offsetHeight + 18 : 0;
    cards.forEach((el, i) => {
      const mine = list[i].id === S.walOut, at = out < 0 ? i * STEP : mine ? 0 : below + (k++) * 16;
      el.style.transform = `translate(${side && mine ? 26 : el.classList.contains('sub') && !mine ? 14 : 0}px, ${at}px)`; el.style.zIndex = mine && !side ? 0 : i + 1; el.classList.toggle('on', mine); el.classList.toggle('tuck', out >= 0 && !mine); if (!list[i].pile) el.setAttribute('aria-expanded', String(mine)); y = Math.max(y, at + (out >= 0 && !mine ? 62 : H));
    });
    more.style.transform = side ? `translateY(${from}px)` : `translateY(${H + 14}px)`;
    box.style.height = `${Math.max(y, side ? from + more.offsetHeight : 0)}px`;
  };
  const fill = async (id) => {
    const a = list.find((x) => x.id === id), rest = !a && all90 && box.clientWidth >= 820; more.hidden = !a && !rest; if (!a) { more.replaceChildren(rest ? glanceAll(list, all90, base) : ''); return; }
    const bill = (CARD_RE.test(a.name || '') || cfg[String(a.id)]) && !a.stock ? cardsSection([a]) : null, tx = h('div', { class: 'wal-tx' }, h('p', { class: 'hint' }, '讀取中…'));
    const debt = a.id === oweId();                                       // (1.81.131 欠朋友的錢: no bank to compare it with; what is owed to whom is on the 代墊 page)
    more.replaceChildren(h('div', { class: 'wal-acts' }, a.stock ? null : debt ? h('a', { class: 'btn sm primary', href: '#/advances' }, '看欠誰多少 ›') : h('button', { class: 'btn sm primary', type: 'button', onclick: () => openQuickAdd({ seed: { type: 'expense', account_id: a.id } }) }, '＋ 記一筆'), h('button', { class: 'btn sm', type: 'button', onclick: () => openAccountDialog(a) }, '編輯'),
      a.stock || debt ? null : h('button', { class: 'btn sm', type: 'button', onclick: () => openCalibrateDialog(a) }, '校正'), h('button', { class: 'btn sm', type: 'button', onclick: () => { S.txf.account_id = String(a.id); S.txf.back = null; S.txf.limit = TX_PAGE; location.hash = '#/transactions'; } }, '全部交易 ›'), checkedMark(a)), bill || '', h('div', { class: 'gl-grid' }, seen(id) ? glancePanels(a, seen(id)) : null, h('section', { class: 'section gl-pane gl-tx' }, h('div', { class: 'section-head' }, h('h2', null, '最近的交易')), tx)));
    const got = await api('GET', `/api/transactions?account_id=${id}&limit=10`).catch(() => null); if (S.walOut !== id || !box.isConnected) return;
    tx.replaceChildren(...(got && got.items.length ? got.items.map((t) => {
      const away = t.type === 'transfer' ? t.account_id === id : t.type === 'expense', sum = t.type === 'transfer' && !away && t.to_amount != null ? t.to_amount : t.amount, to = t.type === 'transfer' ? acct(away ? t.to_account_id : t.account_id) : null;
      return behind(t, 'button', { type: 'button', class: 'dp-row', onclick: () => openTxDialog(t) }, t.type === 'expense' || t.type === 'income' ? catChip(t.category, 'sm') : typeChip(t.type), h('span', null, t.note || (to ? `${away ? '轉到' : '來自'} ${to.name}` : t.category) || '沒有備註', h('small', null, [`${+t.time.slice(5, 7)}/${+t.time.slice(8, 10)}`, t.note && t.category].filter(Boolean).join('・'), fxMark(t))),
        h('b', { class: 'num ' + (t.type === 'adjust' ? '' : away ? 'neg' : 'pos') }, t.type === 'adjust' || isHidden() ? num(Math.abs(sum), a.currency) : `${away ? '−' : '+'}${num(Math.abs(sum), a.currency)}`)); }) : [h('p', { class: 'hint' }, got ? '還沒有交易。' : '現在讀不到，等一下再試。')]));
  };
  const pile = () => { if (S.walOut != null && !box.classList.contains('wide')) { take(S.walOut); return; } S.walStocks = !S.walStocks; if (!S.walStocks && stocks.some((a) => a.id === S.walOut)) S.walOut = null; renderRoute(); };
  const take = (id) => { S.walOut = S.walOut === id ? null : id; from = Math.max(0, 14 - Math.round(box.getBoundingClientRect().top)); fill(S.walOut); layout();
    if (S.walOut != null && !box.classList.contains('wide') && box.getBoundingClientRect().top < 0) window.scrollTo({ top: Math.max(0, box.getBoundingClientRect().top + scrollY - 14), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };      // (a card from further down goes to the top: the page goes with it)
  let wasWide = null; sizeSoon([box, more], () => { if (!box.isConnected) return; const w = box.clientWidth >= 820; if (w !== wasWide) { wasWide = w; fill(S.walOut); } layout(); });
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('live')));       // (it is in its place first; from here on the cards move)
}

// ------------------------------------------------------------------ 代墊：天平
// One balance for each person (and currency): your side holds what you paid for them, theirs what they have paid back. It leans to your side while they owe, comes up
// with every repayment, and stands level once it is all back. A tap shows that person's entries below, as the faces did.
function scalePairs(d, kindF) {
  const by = new Map(), add = (x, ccy) => {
    if (!(x.state === 'open' || x.state === 'partial') || (kindF && (x.advance || 'friend') !== kindF)) return;
    const k = `${x.counterparty}\u0000${ccy}`, g = by.get(k) || { key: k, who: x.counterparty, ccy, kind: x.advance || 'friend', gave: 0, back: 0, n: 0, late: 0 };
    g.gave += Number(x.amount) || 0; g.back += Number(x.repaid) || 0; g.n += 1; if (x.due_in != null && x.due_in < 0) g.late += 1; by.set(k, g);
  };
  d.items.forEach((x) => add(x, x.currency)); (d.bills || []).forEach((b) => b.shares.forEach((x) => add(x, x.currency || b.currency)));
  const all = [...by.values()].map((g) => ({ ...g, left: Math.max(0, g.gave - g.back), owe: 0, owes: [] }));
  // 1.81.131 朋友先付: what he paid for you lies on his side too, until you pay him back or the two are set off
  if (kindF !== 'claim') ((d.owe || {}).people || []).filter((p) => p.left > 0 && p.who).forEach((p) => { const k = `${p.who}\u0000${d.owe.currency}`; let g = all.find((x) => x.key === k); if (!g) all.push(g = { key: k, who: p.who, ccy: d.owe.currency, kind: 'friend', gave: 0, back: 0, n: 0, late: 0, left: 0 }); g.owe = p.left; g.owes = p.items; });
  return all.sort((a, b) => (b.late ? 1 : 0) - (a.late ? 1 : 0) || scaleTilt(b) - scaleTilt(a) || b.left - a.left || b.owe - a.owe);
}
// how far it leans: 1 your side (nothing back yet), 0 level, −1 his (you owe him)
const scaleTilt = (g) => (g.gave + g.owe > 0 ? (g.left - g.owe) / (g.gave + g.owe) : 0);
const scaleSays = (g, m) => { const net = Math.round((g.left - g.owe) * 100) / 100; return net > 0 ? `還差 ${m(net)}` : net < 0 ? `你欠他 ${m(-net)}` : '剛好抵銷'; };
function scalesRow(d, kindF, who, pick) {
  const every = scalePairs(d, ''), list = scalePairs(d, kindF), was = S.scaleWas || {}, tilt = scaleTilt;
  // someone who was on the scales a moment ago and paid it all back just now (S.scalePaid: 收款 was just recorded, not an entry deleted): level, once
  const even = Date.now() - (S.scalePaid || 0) > 8000 ? (S.scaleEven = []) : (S.scaleEven = [...new Set([...(S.scaleEven || []), ...Object.keys(was)])].filter((k) => !every.some((g) => g.key === k))).map((k) => ({ key: k, who: k.split('\u0000')[0], ccy: k.split('\u0000')[1], gave: 0, back: 0, left: 0, owe: 0, n: 0, late: 0, even: true }));
  const one = (g) => {
    const to = g.even ? 0 : tilt(g), from = was[g.key] != null ? was[g.key] : g.even ? 1 : 0, deg = (t) => (4 + 12 * Math.abs(t)) * Math.sign(t), net = g.left - g.owe, top = Math.max(g.gave, g.back + g.owe) || 1;
    const P = (tag, a, ...k) => insSvg(tag, a, ...k), coins = (x, share) => { const n = share > 0 ? Math.max(1, Math.round(share * 5)) : 0; return Array.from({ length: n }, (_, i) => P('rect', { x: x - 13, y: 82 - i * 5.5, width: 26, height: 4.5, rx: 2.2, class: 'sc-coin' })); };
    const pan = (x, share, cls) => P('g', { class: `sc-pan ${cls}`, style: `transform-origin:${x}px 34px` }, P('path', { d: `M${x} 34 L${x - 24} 88 M${x} 34 L${x + 24} 88`, class: 'sc-line' }), ...coins(x, share), P('path', { d: `M${x - 28} 88 Q${x} 104 ${x + 28} 88 Z`, class: 'sc-dish' }));
    // the right side is yours
    const pic = P('svg', { viewBox: '0 0 240 128', class: 'sc-svg', 'aria-hidden': 'true' }, P('path', { d: 'M120 30 V112 M92 116 Q120 104 148 116 Z', class: 'sc-post' }), P('g', { class: 'sc-beam' }, P('path', { d: 'M46 34 H194', class: 'sc-bar' }), pan(46, (g.back + g.owe) / top, 'l'), pan(194, g.gave / top, 'r')), P('circle', { cx: 120, cy: 34, r: 5, class: 'sc-pin' }));
    pic.style.setProperty('--t', `${deg(from)}deg`); requestAnimationFrame(() => requestAnimationFrame(() => pic.style.setProperty('--t', `${deg(to)}deg`)));
    const m = (v) => `${num(v, g.ccy)}${ccyTail(g.ccy)}`;
    return h('button', { type: 'button', class: 'sc-card' + (g.late ? ' late' : '') + (g.even ? ' even' : ''), 'aria-pressed': String(!g.even && who === g.who), disabled: g.even || null, onclick: () => pick(who === g.who ? '' : g.who),
      'aria-label': g.even ? `${g.who} 平了` : `${g.who} ${scaleSays(g, m)}` },
      h('span', { class: 'sc-top' }, h('b', null, g.even ? `和${g.who}平了` : g.who), g.even ? h('span', { class: 'pos' }, '✓') : h('b', { class: `num ${net === 0 ? '' : 'neg'}` }, scaleSays(g, m))), pic,
      g.even ? null : g.owe > 0 ? h('span', { class: 'sc-low' }, h('span', null, g.left > 0 ? `他欠 ${m(g.left)}` : `他先付 ${g.owes.length} 筆`), g.late ? h('span', { class: 'due-mark late' }, `${g.late} 筆逾期`) : null, h('span', null, g.left > 0 ? `你欠 ${m(g.owe)}` : '')) : h('span', { class: 'sc-low' }, h('span', null, g.back > 0 ? `還了 ${m(g.back)}` : '還沒還'), g.late ? h('span', { class: 'due-mark late' }, `${g.late} 筆逾期`) : h('span', { class: 'muted' }, `${ADV_LABEL[g.kind]} ${g.n} 筆`), h('span', null, `共 ${num(g.gave, g.ccy)}`)));
  };
  S.scaleWas = Object.fromEntries(every.map((g) => [g.key, tilt(g)]));
  // 1.81.120 (使用者 2026-12-28 21:41): the one chosen — or the only one there is — large, to work with by hand (scaleBig, app-toys.js); two currencies are two balances
  const focus = who || (new Set(list.map((g) => g.who)).size === 1 && !even.length ? list[0].who : ''), mine = focus ? list.filter((g) => g.who === focus) : [];
  if (mine.length) {
    const open = [...d.items, ...(d.bills || []).flatMap((b) => b.shares.map((x) => ({ currency: b.currency, ...x })))].filter((x) => x.counterparty === focus && (x.state === 'open' || x.state === 'partial') && (!kindF || (x.advance || 'friend') === kindF));
    return h('div', { class: 'sb-wrap' }, who && every.length > mine.length ? h('button', { type: 'button', class: 'btn sm ghost sb-back', onclick: () => pick('') }, '‹ 看全部的人') : null, mine.map((g) => scaleBig(g, open.filter((x) => x.currency === g.ccy), was[g.key] != null ? (S.scLean || {})[g.key] : null, g.owe > 0 ? h('span', { class: 'sb-owe' }, oweOffBtn(d, { who: g.who, left: g.owe }), owePayBtn(d, { who: g.who, left: g.owe })) : null)));
  }
  const all = [...even.map(one), ...list.map(one)], box = h('div', { class: 'sc-row', role: 'group', 'aria-label': '待收的人' }, all.slice(0, 6)), rest = all.slice(6);
  if (rest.length) { const b = h('button', { type: 'button', class: 'btn sm ghost sc-rest', onclick: () => { S.scaleAll = true; b.replaceWith(...rest); } }, `還有 ${rest.length} 個`); if (S.scaleAll) box.append(...rest); else box.append(b); }
  return all.length ? box : null;
}

// 1.81.118 (使用者 2026-12-28 09:31 選的「沒人欠錢時也看得到天平」): nobody owes anything, so it stands level. Beside it whoever paid back lately, the latest first: one tap opens the entry form
// with 幫那個人付 filled in. `done`: what is settled (null: there has never been one)
function levelRow(done, kindF) {
  const P = (tag, a, ...k) => insSvg(tag, a, ...k), pan = (x) => P('g', {}, P('path', { d: `M${x} 34 L${x - 24} 88 M${x} 34 L${x + 24} 88`, class: 'sc-line' }), P('path', { d: `M${x - 28} 88 Q${x} 104 ${x + 28} 88 Z`, class: 'sc-dish' }));
  const pic = P('svg', { viewBox: '0 0 240 128', class: 'sc-svg', 'aria-hidden': 'true' }, P('path', { d: 'M120 30 V112 M92 116 Q120 104 148 116 Z', class: 'sc-post' }), P('g', { class: 'sc-beam' }, P('path', { d: 'M46 34 H194', class: 'sc-bar' }), pan(46), pan(194)), P('circle', { cx: 120, cy: 34, r: 5, class: 'sc-pin' }));
  const by = new Map(), add = (x, ccy) => { if (kindF && (x.advance || 'friend') !== kindF) return; const last = (x.payments || []).map((p) => p.time).sort().pop(); if (!last) return; const g = by.get(x.counterparty); if (!g || g.last < last) by.set(x.counterparty, { who: x.counterparty, last, kind: x.advance || 'friend', sum: Number(x.repaid) || 0, ccy: x.currency || ccy }); };
  if (done) { done.items.forEach((x) => add(x)); (done.bills || []).forEach((b) => b.shares.forEach((x) => add(x, b.currency))); }
  const list = [...by.values()].sort((a, b) => (a.last < b.last ? 1 : -1)).slice(0, 6), pay = (g) => openQuickAdd({ type: 'expense', title: `${ADV_LABEL[g.kind]}：${g.who}`, seed: { type: 'expense', advance: g.kind, counterparty: g.who } });
  return h('div', { class: 'sc-level' }, h('div', { class: 'sc-flat' }, pic, h('b', null, list.length || done ? '現在沒有人欠你' : '還沒有幫人付過')), h('div', { class: 'sc-side' },
    list.length ? [h('p', { class: 'hint' }, '最近還清的人，點一下再幫他記一筆：'), h('div', { class: 'sc-back' }, list.map((g) => h('button', { type: 'button', onclick: () => pay(g), 'aria-label': `再記一筆${ADV_LABEL[g.kind]}：${g.who}` }, h('i', { class: 'adv-av', style: `--av:${advFaceColor(g.who)}`, 'aria-hidden': 'true' }, [...g.who][0]), h('b', null, g.who), h('small', { class: 'num' }, `${+g.last.slice(5, 7)}/${+g.last.slice(8, 10)} 還 ${num(g.sum, g.ccy)}`))))]
      : h('p', { class: 'hint' }, '幫朋友先付，或自己先墊、之後要報帳的，記一筆就會放上來；一桌人吃飯按「＋ 分帳」。'),
    h('div', { class: 'row-inline' }, h('button', { type: 'button', class: 'btn sm primary', onclick: () => openQuickAdd({}) }, '＋ 記一筆代墊'))));
}

// ------------------------------------------------------------------ 交易：時間河
// The days run down the page as a river, as wide as what that day cost. What comes in stands on its left bank, what goes out on its right one (1.81.108, 使用者
// 2026-12-26 19:15「無法知道收入還是支出」: they stood together, told apart by one small ＋): where a thing is says what it is, and its figure says it again with a sign and
// the income／expense colour. Its area is its money. A transfer is neither — a thin line of words, no round thing. A tap opens the entry. The filters, the totals and
// 載入更多 are the page's own; ticking many at once is done in the ordinary look. `viewer`: the list is one account's — a transfer then comes in or goes out.
const rvWater = (a, b, c) => { const P = insSvg, edge = (q) => `M${30 + a * q} 0C${30 + a * q} 25 ${30 + b * q} 25 ${30 + b * q} 50S${30 + c * q} 75 ${30 + c * q} 100`;
  return P('svg', { class: 'rv-w', viewBox: '0 0 60 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, P('path', { class: 'rv-body', d: `M${30 - a / 2} 0 C${30 - a / 2} 25 ${30 - b / 2} 25 ${30 - b / 2} 50 S${30 - c / 2} 75 ${30 - c / 2} 100 H${30 + c / 2} C${30 + c / 2} 75 ${30 + b / 2} 75 ${30 + b / 2} 50 S${30 + a / 2} 25 ${30 + a / 2} 0 Z` }), P('path', { class: 'rv-edge', d: edge(-.5) + edge(.5) }), P('path', { class: 'rv-run', d: edge(-.29) }), P('path', { class: 'rv-run b', d: edge(.13) }), P('path', { class: 'rv-run c', d: edge(.33) })); };
const rsWater = (a, b, c) => { const P = insSvg, edge = (q) => `M0 ${30 + a * q}C25 ${30 + a * q} 25 ${30 + b * q} 50 ${30 + b * q}S75 ${30 + c * q} 100 ${30 + c * q}`;
  return P('svg', { class: 'rs-w', viewBox: '0 0 100 60', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, P('path', { class: 'rv-body', d: `M0 ${30 - a / 2}C25 ${30 - a / 2} 25 ${30 - b / 2} 50 ${30 - b / 2}S75 ${30 - c / 2} 100 ${30 - c / 2}V${30 + c / 2}C75 ${30 + c / 2} 75 ${30 + b / 2} 50 ${30 + b / 2}S25 ${30 + a / 2} 0 ${30 + a / 2}Z` }), P('path', { class: 'rv-edge', d: edge(-.5) + edge(.5) }), P('path', { class: 'rv-run', d: edge(-.29) }), P('path', { class: 'rv-run b', d: edge(.13) }), P('path', { class: 'rv-run c', d: edge(.33) })); };
const rvPart = (name, v, cls, base) => h('span', { class: 'rv-part' }, h('small', null, name), h('span', { class: `num ${cls}` }, num(Math.round(v), base)));
const rvNet = (g, trips, base) => { const v = Math.round(g.in - g.out), said = num(v, base, true); return !g.in && !g.out && trips ? rvPart('轉帳', g.moved, '', base) : g.in || g.out ? h('span', { class: `rv-net${said.length > 7 ? ' long' : ''}` }, h('small', null, '淨'), h('b', { class: `num ${v < 0 ? 'neg' : 'pos'}` }, said)) : h('span', { class: 'rv-none' }, '沒有收支'); };
// (one light across the water, for every piece of it: deep at the banks, bright in the middle)
const rvLight = (side) => insSvg('svg', { class: 'rv-defs', width: 0, height: 0, 'aria-hidden': 'true' }, insSvg('defs', {}, insSvg('linearGradient', { id: 'rv-g', ...(side ? { x2: 0, y2: 1 } : {}) }, ...[[0, 'deep'], [.24, 'mid'], [.52, 'glint'], [.8, 'mid'], [1, 'deep']].map(([o, c]) => insSvg('stop', { offset: o, class: c })))));
// 1.81.132 點河上的橋，看一整年 (使用者 2026-12-31 09:43 選的第 6 項: the bridge of August stood 11.6 screens down a phone): 按月 on the river. Every month is one bridge with what it came to, a year on one screen, the newest
// first — down the page as the days are, or a strip from January to December on a computer; the river as wide as what the month cost. A tap on one goes to its days (`pick`), a tap on a bridge among the days comes here
const riverYear = (key) => { const f = S.txf; S.rvYear = key; Object.assign(f, { group: 'month', limit: TX_PAGE }, f.back ? { from: f.back.from, to: f.back.to } : {}, { back: null }); renderRoute(); };
function riverMonths(groups, base, pick) {
  const by = new Map(groups.map((g) => [g.key, { in: Number(g.income) || 0, out: Number(g.expense) || 0, moved: Number(g.moved) || 0, n: g.count }])), keys = [...by.keys()].sort(), side = riverSide(), hid = isHidden(), me = S.rvYear; S.rvYear = null;
  if (!keys.length) return h('div', { class: 'empty' }, '沒有符合的交易。');
  const most = Math.max(1, ...[...by.values()].map((g) => g.out)), width = (g) => (hid ? 26 : g && g.out > 0 ? 7 + 47 * Math.sqrt(g.out / most) : 6), first = keys[0], last = keys[keys.length - 1], years = []; for (let y = +last.slice(0, 4); y >= +first.slice(0, 4); y--) years.push(y);
  const figures = (g) => h('span', { class: 'rv-mfig' }, rvNet(g, g.moved > 0, base), g.in > 0 && g.out > 0 ? [rvPart('收', g.in, 'pos', base), rvPart('支', g.out, 'neg', base)] : null, (g.in || g.out) && g.moved > 0 && !side ? rvPart('轉帳', g.moved, '', base) : null), box = h('div', { class: `rv ry${side ? ' ry-wide' : ''}`, role: 'list' }, rvLight(side)); let mine = null;
  for (const y of years) {
    const list = Array.from({ length: 12 }, (_, i) => `${y}-${pad(side ? i + 1 : 12 - i)}`).filter((k) => k >= first && k <= last), all = { in: 0, out: 0, moved: 0 }; list.forEach((k) => { const g = by.get(k); if (g) for (const x in all) all[x] += g[x]; });
    const cells = list.map((k, i) => { const g = by.get(k), w = width(g), up = i ? (width(by.get(list[i - 1])) + w) / 2 : w, next = i < list.length - 1 ? (width(by.get(list[i + 1])) + w) / 2 : w, m = +k.slice(5), name = h('b', { class: 'rv-mname' }, `${m} 月`);
      const sign = g ? h('button', { type: 'button', class: `rv-sign${k === me ? ' me' : ''}`, 'data-month': k, title: '看這個月每一天', onclick: () => pick(k) }, name, figures(g)) : h('div', { class: 'rv-sign none' }, name, h('span', { class: 'rv-none' }, '沒有紀錄')); if (k === me) mine = sign;
      return h('div', { class: side ? 'ry-c' : 'rv-month ry-m', role: 'listitem', style: side ? `--m:${m};--h:${(m - 1) % 6 + 1}` : null }, (side ? rsWater : rvWater)(up, w, next), sign); });
    box.append(h('section', { class: 'ry-year', 'aria-label': `${y} 年` }, h('div', { class: 'ry-head' }, h('h2', null, `${y} 年`), years.length > 1 ? figures(all) : null), h('div', { class: side ? 'ry-strip' : 'ry-run' }, cells)));
  }
  if (mine) requestAnimationFrame(() => { if (box.isConnected) mine.scrollIntoView({ block: 'center' }); });
  return box;
}
function riverList(items, days, viewer, older, sel = null) {
  const flow = (t) => (t.type === 'income' ? (Number(t.amount) < 0 ? 'out' : 'in') : t.type === 'expense' ? (Number(t.amount) < 0 ? 'in' : 'out') : viewer && t.type === 'transfer' ? (String(t.account_id) === String(viewer) ? 'out' : 'in') : ''), size = (t) => Math.abs(dayWorth(t));
  const aside = (t) => (!!t.no_stats || !!t.held) && bubble(t);                              // (報帳 and what comes back for it: in no sum — its ring is dashed)
  const at = (list, share) => list[Math.floor(list.length * share)] || 1, down = (a, b) => b - a, bubble = (t) => t.type === 'income' || t.type === 'expense';
  const byDay = (list, map) => {
    const out = []; list.forEach((t) => { const d = String(t.time).slice(0, 10), g = out[out.length - 1]; if (g && g.d === d) g.items.push(t); else out.push({ d, items: [t] }); });
    out.forEach((g) => { const k = map[g.d], sum = (f) => g.items.filter((t) => bubble(t) && flow(t) === f).reduce((s, t) => s + size(t), 0); g.out = k ? Number(k.expense) || 0 : sum('out'); g.in = k ? Number(k.income) || 0 : sum('in'); g.trips = k ? Number(k.transfers) || 0 : 0; g.moved = k ? Number(k.moved) || 0 : 0; }); return out;
  };
  // 1.81.130 (使用者 2026-12-30 21:28「我要知道每天的淨開銷等等 還有轉帳等等資訊 你想想怎麼排版」): what a day came to, each figure with its name — with the amounts hidden the chip was two lines of *** alike. 淨 is always there and the
  // biggest; 收 and 支 stand under it when there were both (one of them alone is the same number), 轉帳 when there were several (one says it itself)
  const net = (g, trips = g.moved > 0) => rvNet(g, trips, days.base), part = (name, v, cls) => rvPart(name, v, cls, days.base);
  const figures = (g) => [net(g, g.trips > 1 && g.moved > 0), ...(g.in > 0 && g.out > 0 ? [part('收', g.in, 'pos'), part('支', g.out, 'neg')] : []), (g.in || g.out) && g.trips > 1 && g.moved > 0 ? part('轉帳', g.moved, '') : null, g.items.some(aside) ? h('span', { class: 'rv-none' }, '虛線的不算') : null];
  // 1.81.131 (使用者 2026-12-30 23:17, 建議 3「河上每個月立一塊牌子」): where a month begins a bridge stands over the water, with what the whole of that month came to under the filters of the page
  const month = (g, i, near) => { const key = g.d.slice(0, 7), k = (days.months || {})[key]; if (!k || (near && near.d.slice(0, 7) === key)) return null; const y = key.slice(0, 4), all = { in: Number(k.income) || 0, out: Number(k.expense) || 0, trips: Number(k.transfers) || 0, moved: Number(k.moved) || 0, items: [] };
    return h('button', { type: 'button', class: 'rv-sign', 'data-month': key, title: '看一整年，一個月一座橋', onclick: () => riverYear(key) }, h('b', { class: 'rv-mname' }, y === String(new Date().getFullYear()) ? null : h('small', null, `${y} 年`), `${Number(key.slice(5))} 月`), h('span', { class: 'rv-mfig' }, net(all), all.in > 0 && all.out > 0 ? [part('收', all.in, 'pos'), part('支', all.out, 'neg')] : null, (all.in || all.out) && all.moved > 0 ? part('轉帳', all.moved, '') : null), h('span', { class: 'rv-more', 'aria-hidden': 'true' }, '一年 ›')); };
  let groups = byDay(items, days.map);
  // (measured against the biggest but for the top few: one month's rent would make everything else a dot — and every other day the same thin line)
  const big = Math.max(1, at((items.some((t) => t.type === 'expense') ? items.filter((t) => t.type === 'expense') : items.filter(bubble)).map(size).sort(down), .03)), dear = Math.max(1, at(groups.map((g) => g.out).sort(down), .12)), phone = isPhone(), most = phone ? (innerWidth < 350 ? 56 : 78) : 92, least = phone ? 28 : 34;      // (a 320-wide phone: beside a round thing of 78 a six-figure amount ran out of its box)
  const hid = isHidden(), width = (g) => (hid ? 26 : 7 + 47 * Math.sqrt(Math.min(1, g.out / dear))),      // (hidden amounts: one river, one size of everything)
     now = ymd(new Date()), box = h('div', { class: `rv${typeof skinCalm === 'function' && skinCalm() ? ' pn-calm' : ''}`, role: 'list' });
  // 1.81.113 (使用者 2026-12-27 12:01「都可以再優化的更好」: a flat strip of blue): water the page's own background shows through, with a bank on either side and light running down it
  const water = rvWater;
  const pic = (icon) => (String(icon).startsWith('data:') ? h('img', { src: icon, alt: '' }) : icon), figure = (t) => { const f = flow(t); return h('b', { class: 'num' + (f === 'in' ? ' pos' : f === 'out' ? ' neg' : '') }, `${isHidden() ? '' : f === 'in' ? '+' : f === 'out' ? '−' : ''}${num(Math.abs(t.amount), t.currency)}${ccyTail(t.currency)}`); };
  const mark = (t) => (t.settle_back ? '拿回來' : t.settle_of ? (t.amount < 0 ? '退給他' : '還款') : t.refund_of ? '退款' : isOwe(t) ? '朋友先付' : t.advance === 'claim' ? '報帳' : t.advance === 'back' ? '寄放' : t.advance ? '代墊' : '');
  const round = (t) => {
    const d = hid ? 46 : Math.round(least + (most - least) * Math.sqrt(Math.min(1, size(t) / big))), look = catLook(t.category), name = t.note || t.category || '沒有備註', m = mark(t);
    return behind(t, 'button', { type: 'button', class: `rv-b ${flow(t)}${aside(t) ? ' aside' : ''}`, style: `--d:${d}px;--c:${look.color}`, onclick: () => openTxDialog(t), title: name, 'aria-label': `${t.time.slice(0, 10)} ${flow(t) === 'in' ? '收入' : '支出'} ${name} ${num(Math.abs(t.amount), t.currency)}${m ? `，${m}` : ''}` },
      h('i', { 'aria-hidden': 'true' }, pic(look.icon)), h('span', { class: 'rv-t' }, h('span', { class: 'rv-n' }, name), figure(t), fxMark(t), m ? h('em', null, m) : null, phone ? null : h('small', null, [t.note && t.category, txFrom(t)].filter(Boolean).join('・'))));
  };
  // a transfer is in no sum: from which account to which, and how much (in both currencies when they differ). On a river that runs down the page it is ferried over the water, from the one bank to the other
  const gone = (t) => `${num(t.amount, t.currency)}${ccyTail(t.currency)}${t.to_currency && t.to_currency !== t.currency ? ` → ${num(t.to_amount, t.to_currency)}${ccyTail(t.to_currency)}` : ''}`;
  const trip = (t) => `${t.time.slice(0, 10)} 轉帳 從 ${t.account} 到 ${t.to_account} ${gone(t)}${t.note ? `，${t.note}` : ''}`;
  const boat = () => insSvg('svg', { class: 'rv-boat', viewBox: '0 0 30 24', 'aria-hidden': 'true' }, insSvg('path', { d: 'M15 2l8 11H7z' }), insSvg('path', { d: 'M2 13h26l-5.5 8.5h-15z' }), insSvg('path', { class: 'fold', d: 'M15 2v11' }));
  const line = (t) => { const f = flow(t), way = t.type !== 'transfer' ? '' : f === 'in' ? `從 ${t.account}` : f === 'out' ? `到 ${t.to_account}` : `${t.account} → ${t.to_account}`;
    return behind(t, 'button', { type: 'button', class: 'rv-move', onclick: () => openTxDialog(t), title: t.note || TYPE_LABEL[t.type], 'aria-label': way ? trip(t) : null }, way ? boat() : h('span', { 'aria-hidden': 'true' }, '⚖'), h('span', { class: 'rv-mt' }, h('span', { class: 'rv-n' }, way || t.note || `調整 ${t.account}`), f || !way ? figure(t) : h('b', { class: 'num' }, gone(t)))); };
  const ferry = (t) => behind(t, 'button', { type: 'button', class: 'rv-ferry', onclick: () => openTxDialog(t), 'aria-label': trip(t) }, h('span', { class: 'rv-from' }, t.account), boat(), h('span', { class: 'rv-to' }, h('span', { class: 'rv-n' }, `→ ${t.to_account}`), h('b', { class: 'num' }, gone(t)), t.note ? h('small', null, t.note) : null));
  // (a day with many of them: two, and one line that opens and shuts the others)
  const crossing = (list) => {
    if (list.length < 4) return list.map(ferry); const rest = list.slice(2).map(ferry), say = h('span', { class: 'rv-n' }), sum = h('b', { class: 'num' }, num(Math.round(list.slice(2).reduce((s, t) => s + size(t), 0)), days.base));
    const more = h('button', { type: 'button', class: 'rv-ferry rv-rest', onclick: () => set(rest[0].hidden) }, h('span', { class: 'rv-to' }, say, sum)), set = (open) => { rest.forEach((e) => { e.hidden = !open; }); say.textContent = open ? '▴ 收起' : `▾ 還有 ${rest.length} 筆轉帳`; sum.hidden = open; more.setAttribute('aria-expanded', String(open)); };
    set(false); return [...list.slice(0, 2).map(ferry), more, ...rest];
  };
  const rows = new Map(); if (groups.length && riverSide()) return riverWide({ box, groups, byDay, rows, now, flow, size, older, days, bubble, round, line, net, part, month, width, viewer, sel });
  let strip = groups.length > 2 ? riverDays(groups, rows, now, flow, size, older) : null; if (strip) box.append(strip);
  box.append(rvLight(false));
  box.append(h('div', { class: 'rv-key', 'aria-hidden': 'true' }, h('span', { class: 'pos' }, '← 收入'), h('span', { class: 'neg' }, '支出 →', phone ? null : h('small', null, '河越寬，那天花越多'))));
  const parts = new Map(), draw = (a) => groups.slice(a).flatMap((g, j) => {      // the days from the a-th on, each with the gap over it
    const i = a + j, w = width(g), up = i ? (width(groups[i - 1]) + w) / 2 : w, next = groups[i + 1] ? (width(groups[i + 1]) + w) / 2 : w, dt = new Date(`${g.d}T00:00`), gap = i ? Math.round((new Date(`${groups[i - 1].d}T00:00`) - dt) / 864e5) - 1 : 0, side = (f) => g.items.filter((t) => bubble(t) && flow(t) === f);
    const none = gap > 0 ? h('div', { class: 'rv-gap' }, water(up, 6, up), h('small', null, `中間 ${gap} 天沒有`)) : null;
    const over = viewer ? [] : g.items.filter((t) => t.type === 'transfer'), moved = (f) => g.items.filter((t) => !bubble(t) && !over.includes(t) && (flow(t) === 'in') === (f === 'in')).map(line);
    const row = h('div', { class: 'rv-day' + (g.d === now ? ' today' : '') + (i > 40 ? ' far' : ''), role: 'listitem', 'data-day': g.d }, water(up, w, next),
      h('div', { class: 'rv-in' }, h('div', { class: 'rv-date' }, h('span', null, h('b', null, g.d === now ? '今天' : `${dt.getMonth() + 1}/${dt.getDate()}`), h('small', null, `週${'日一二三四五六'[dt.getDay()]}`)), figures(g)), side('in').map(round), moved('in')),
      h('div', { class: 'rv-out' + (side('out').length === 1 ? ' solo' : '') }, side('out').map(round), moved('out')), crossing(over));
    const sign = month(g, i, groups[i - 1]), over_ = sign ? h('div', { class: 'rv-month', role: 'listitem' }, water(up, up, up), sign) : null;
    rows.set(g.d, row); const both = [none, over_, row].filter(Boolean); parts.set(g.d, both); return both;
  });
  box.append(...draw(0)); let watch = null, list = [];
  if (!items.length) box.append(h('div', { class: 'empty' }, '沒有符合的交易。'));
  else if (typeof IntersectionObserver === 'function') {
    // the light runs only on the days in sight; the day right under the line of days is the one marked on it
    const seen = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('live', e.isIntersecting)), { rootMargin: '60px 0px' }); rows.forEach((el) => seen.observe(el)); watch = seen;
    if (strip) {
      list = [...rows]; let raf = 0; const look = () => { raf = 0; if (!box.isConnected) { removeEventListener('scroll', on); return; } const edge = strip.getBoundingClientRect().bottom + 30; let a = 0, b = list.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (list[m][1].getBoundingClientRect().top <= edge) a = m; else b = m - 1; } strip.rvMark(list[a][0]); }, on = () => { if (!raf) raf = requestAnimationFrame(look); };
      requestAnimationFrame(() => { look(); if (box.isConnected) addEventListener('scroll', on, { passive: true }); });
    }
  }
  // 1.81.119 (使用者 2026-12-28 16:40「往回看不要越來越卡」): older entries go on at the end; the days there are stay as they were drawn, and so does the scale — but for the last two, whose water runs into the next
  box._grow = (all, more, old) => {
    const was = groups, stay = was.length - 2, next = byDay(all, more.map); if (!strip || stay < 1 || next.length < was.length || next[stay - 1].d !== was[stay - 1].d) return false;
    groups = next; days = more; was.slice(stay).forEach((g) => { (parts.get(g.d) || []).forEach((e) => { if (watch) watch.unobserve(e); e.remove(); }); parts.delete(g.d); rows.delete(g.d); });
    box.append(...draw(stay)); if (watch) groups.slice(stay).forEach((g) => watch.observe(rows.get(g.d))); list = [...rows];
    const n = riverDays(groups, rows, now, flow, size, old); strip.replaceWith(n); strip = n; dispatchEvent(new Event('scroll')); return true;
  };
  return box;
}
// 1.81.118 (使用者 2026-12-28 09:31 選的「電腦版時間河橫著流」): on a computer the river runs from left to right, the latest day at the right end where it opens: what came in stands over the water, what
// went out under it. The wheel goes back in time (down) and forward (up), as in the list; at either end the page scrolls on. A phone, and whoever presses 「直著流」, has it down the page as before.
const riverSide = () => !isPhone() && lsGet('pw_river_dir') !== 'v';
function riverWide({ box, groups, byDay, rows, now, flow, size, older, days, bubble, round, line, net, part, month, width, viewer, sel }) {
  const P = insSvg, sig = JSON.stringify(txfPick()), keep = S.rvSide && S.rvSide.nav === PW_NAV_N && S.rvSide.sig === sig ? S.rvSide.back : 0, road = h('div', { class: 'rs-road' }), run = h('div', { class: 'rs-run no-page-swipe', tabindex: '0', role: 'group', 'aria-label': '時間河，滑鼠滾輪往回看' }, road); let list = [...groups].reverse(), put = [];
  const water = rsWater;
  const jump = (el) => { goal = null; const to = el.offsetLeft - (run.clientWidth - el.offsetWidth) / 2; run.scrollTo({ left: to, behavior: Math.abs(to - run.scrollLeft) < run.clientWidth * 3 && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }); };
  // 1.81.120 (使用者 2026-12-28 22:28, 「河下面放那一天的明細」: much of the river's height stood empty, and to tick several entries one had to change to the ordinary look): the entries of one day under it, in the
  // page's own table — a tap on a day's date, or on the line of days, chooses it (S.rvDay); the newest at first. ✕ gives the river the whole height again and stays so on this device (pw_rs_day)
  const under = h('section', { class: 'rs-panel', 'aria-label': '那一天的明細' }), shut = () => lsGet('pw_rs_day') === '0';
  const paintDay = () => {
    const g = shut() ? null : list.find((x) => x.d === S.rvDay) || list[list.length - 1]; rows.forEach((el, d) => { const on = !!g && d === g.d; el.classList.toggle('on', on); el.querySelector('.rs-date').setAttribute('aria-pressed', String(on)); }); under.hidden = !g; if (!g) { under.replaceChildren(); return; }
    const dt = new Date(`${g.d}T00:00`), all = g.items.every((t) => S.sel.has(t.id));
    under.replaceChildren(h('div', { class: 'rs-phead' }, h('h2', null, `${g.d === now ? '今天 ' : ''}${dt.getMonth() + 1}/${dt.getDate()}　週${'日一二三四五六'[dt.getDay()]}`), h('span', { class: 'hint' }, `${g.items.length} 筆`), net(g), g.in > 0 && g.out > 0 ? [part('收', g.in, 'pos'), part('支', g.out, 'neg')] : null, (g.in || g.out) && g.moved > 0 ? part('轉帳', g.moved, '') : null,
      h('span', { class: 'rs-pacts' }, sel && g.items.length > 1 ? h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { g.items.forEach((t) => (all ? S.sel.delete(t.id) : S.sel.add(t.id))); paintDay(); sel.changed(); } }, all ? '取消全選' : '全選這一天') : null,
        h('button', { class: 'btn sm ghost', type: 'button', title: '收起明細，河用整個高度；點河上的日期會再打開', onclick: () => { lsSet('pw_rs_day', '0'); paintDay(); tune(); } }, '收起明細'))), txTable(g.items, true, viewer, sel));
  };
  const choose = (d) => { const was = shut(); S.rvDay = d; if (was) lsSet('pw_rs_day', '1'); paintDay(); if (was) tune(); };
  let strip = groups.length > 2 ? riverDays(groups, rows, now, flow, size, older, (el) => { jump(el); choose(el.dataset.day); }) : null; if (strip) box.append(strip);
  box.classList.add('rv-side'); box.append(rvLight(true));
  const first = older ? h('button', { type: 'button', class: 'rs-old', onclick: () => { first.disabled = true; older(); } }, h('b', { 'aria-hidden': 'true' }, '‹'), '更早') : null; if (first) road.append(first);
  const parts = new Map(), draw = (n) => list.slice(0, n).flatMap((g, i) => {      // the oldest n days, each with the gap before it
    const w = width(g), up = i ? (width(list[i - 1]) + w) / 2 : w, next = list[i + 1] ? (width(list[i + 1]) + w) / 2 : w, dt = new Date(`${g.d}T00:00`), gap = i ? Math.round((dt - new Date(`${list[i - 1].d}T00:00`)) / 864e5) - 1 : 0, side = (f) => g.items.filter((t) => bubble(t) && flow(t) === f).map((t) => [round(t), t]);
    const none = gap > 0 ? h('div', { class: 'rs-gap' }, water(up, 6, up), h('small', null, `${gap} 天沒有`)) : null;
    const moves = g.items.filter((t) => !bubble(t)), over = h('div', { class: 'rs-in' }), under = h('div', { class: 'rs-out' });
    const col = h('div', { class: `rs-day${g.d === now ? ' today' : ''}`, role: 'listitem', 'data-day': g.d }, h('div', { class: 'rs-date', role: 'button', tabindex: '0', title: '看這一天的明細' }, h('span', null, h('b', null, g.d === now ? '今天' : `${dt.getMonth() + 1}/${dt.getDate()}`), h('small', null, `週${'日一二三四五六'[dt.getDay()]}`)), net(g)), over, water(up, w, next), under);
    put.push([over, side('in'), moves.filter((t) => flow(t) === 'in').map(line)], [under, side('out'), moves.filter((t) => flow(t) !== 'in').map(line)]); rows.set(g.d, col);
    const sign = month(g, i, list[i + 1]), post = sign ? h('div', { class: 'rs-month', role: 'listitem' }, water(next, next, next), sign) : null, both = [none, col, post].filter(Boolean); parts.set(g.d, both); return both;
  });
  road.append(...draw(list.length));
  // what stands on a bank is set in columns from the water outwards, as many as the bank is high (its height is the window's)
  let high = 0; const fit = () => { const H = run.clientHeight; if (!H || Math.abs(H - high) < 24) return; high = H; put.forEach(([bank], k) => { if (k % 2) return; const c = bank.parentNode; c.classList.remove('set'); c.style.width = ''; }); lay(put); };
  const lay = (some) => {
    const rooms = some.map(([bank]) => bank.clientHeight);                                  // (all of them read before any is changed: read one by one, each made the page lay out every day again — 0.5 s with a thousand entries)
    some.forEach(([bank, tiles, words], k) => { const room = rooms[k], cols = []; let left = 0; for (const [e, t] of [...tiles, ...words.map((x) => [x, null])]) { const d = t ? parseFloat(e.style.getPropertyValue('--d')) || 40 : 0, tall = !t ? 42 : bank.className === 'rs-in' ? Math.max(d, 48) : d + 50; if (!cols.length || left < tall) { cols.push([]); left = room; } cols[cols.length - 1].push(e); left -= tall + 6; } bank.replaceChildren(...cols.map((c) => h('div', null, c))); });
    // its width written on it, a day out of sight need not be drawn, nor looked at when something else on the page changes (style.css .rs-day.set)
    const drawn = some.filter((x, k) => !(k % 2)).map(([bank]) => bank.parentNode), wide = drawn.map((c) => c.getBoundingClientRect().width); drawn.forEach((c, k) => { if (wide[k]) { c.style.width = `${wide[k]}px`; c.classList.add('set'); } });
  };
  // the wheel: a step at a time glides; at either end the page goes on
  let goal = null, raf = 0; const step = () => { raf = 0; if (goal == null) return; const d = goal - run.scrollLeft; if (Math.abs(d) < 1) { run.scrollLeft = goal; goal = null; return; } const was = run.scrollLeft; run.scrollLeft = was + (Math.abs(d) < 5 ? Math.sign(d) : d * .24); if (run.scrollLeft === was) { goal = null; return; } raf = requestAnimationFrame(step); };
  run.addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; const max = run.scrollWidth - run.clientWidth, d = -e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1), from = goal == null ? run.scrollLeft : goal; if ((d < 0 && from <= 1) || (d > 0 && from >= max - 1)) return;
    if (d < 0 && run.getBoundingClientRect().bottom > innerHeight + 2 && scrollY + innerHeight < document.documentElement.scrollHeight - 2) return;      // (first the page, until the whole of it is in sight)
    e.preventDefault(); goal = Math.max(0, Math.min(max, from + d)); if (matchMedia('(prefers-reduced-motion: reduce)').matches) { run.scrollLeft = goal; goal = null; } else if (!raf) raf = requestAnimationFrame(step);
  }, { passive: false });
  let pull = null; run.addEventListener('pointerdown', (e) => { goal = null; if (e.pointerType === 'mouse' && !e.button && !e.target.closest('button, .rs-date')) { pull = [e.clientX, run.scrollLeft]; run.setPointerCapture(e.pointerId); } }); run.addEventListener('pointermove', (e) => { if (pull) run.scrollLeft = pull[1] - (e.clientX - pull[0]); }); for (const k of ['pointerup', 'pointercancel']) run.addEventListener(k, () => { pull = null; });
  const dated = (e) => { const el = e.target.closest('.rs-date'); if (el) choose(el.closest('.rs-day').dataset.day); return !!el; }; run.addEventListener('click', dated); run.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && dated(e)) e.preventDefault(); });
  // the day in the middle is marked on the line of days; near the old end more of them come by themselves
  let look = 0, asked = false, cols = [...rows]; run.addEventListener('scroll', () => { if (run.clientWidth) at = run.scrollWidth - run.clientWidth - run.scrollLeft; if (look) return; look = requestAnimationFrame(() => { look = 0; seen(); }); }, { passive: true });
  let at = keep;                                                             // how far from the newest end it stands. (1.81.119: remembered, not read back: a page taken away and put in again — shown from what was kept, then drawn anew — starts at 0, which looked like the oldest end: 300 more entries were fetched and the river stood two months back)
  const seen = () => { if (!run.isConnected || !run.clientWidth) return; const back = run.scrollWidth - run.clientWidth - run.scrollLeft; at = back; S.rvSide = { nav: PW_NAV_N, sig, back }; const mid = back < 40 ? 1e9 : run.scrollLeft < 40 ? -1 : run.scrollLeft + run.clientWidth / 2; let a = 0, b = cols.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (cols[m][1].offsetLeft <= mid) a = m; else b = m - 1; } if (strip) strip.rvMark(cols[a][0]); if (older && !asked && run.scrollLeft < 500 && run.scrollWidth > run.clientWidth + 40) { asked = true; older(); } };
  // as high as the window leaves it, so the wheel is for the river and the page need not be moved; the bank over the water only as high as the tallest that came in
  let tall = 0; const roof = (some) => { const t = Math.max(0, ...some.flatMap(([bank, tiles]) => (bank.className === 'rs-in' ? tiles.map(([e]) => { const d = Math.min(64, parseFloat(e.style.getPropertyValue('--d')) || 0); e.style.setProperty('--d', `${d}px`); return Math.max(d, 48) + 14; }) : []))), up = t > tall; if (up) tall = t; run.style.setProperty('--in', `${Math.max(tall, 14)}px`); return up; }; roof(put);
  const tune = () => { if (!run.isConnected) { removeEventListener('resize', tune); return; } const room = innerHeight - run.getBoundingClientRect().top - scrollY - 46; run.style.height = `${Math.round(under.hidden ? (room < 370 ? 470 : Math.min(room, 720)) : Math.max(330, Math.min(room * .58, 430)))}px`; }; addEventListener('resize', tune); requestAnimationFrame(tune);
  sizeSoon(run, () => { if (!run.clientWidth) return; const back = at; fit(); run.scrollLeft = run.scrollWidth - run.clientWidth - back; seen(); });
  const live = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('live', e.isIntersecting)), { root: run, rootMargin: '0px 120px' }) : null; if (live) rows.forEach((el) => live.observe(el));
  // 1.81.119 (使用者 2026-12-28 16:40「往回看不要越來越卡」): older entries go on at the old end; every day there is stays as it was drawn (but for the two oldest: the last one may have been cut in half, and the water of the next runs into it).
  // With a thousand entries the whole of it was made anew each time: 2.2 s on a computer four times slower
  box._grow = (all, more, old) => {
    const was = list, next = byDay(all, more.map).reverse(), stay = was.length - 2, n = next.length - stay; if (!strip || stay < 1 || n < 2 || next[n].d !== was[2].d || !run.isConnected || !run.clientWidth) return false;
    const from = run.scrollLeft, end = parts.get(was[2].d)[0], kept = [...rows].slice(2), put0 = put.slice(4);
    was.slice(0, 2).forEach((g) => { parts.get(g.d).forEach((e) => { if (live) live.unobserve(e); e.remove(); }); parts.delete(g.d); });
    list = next; days = more; older = old; put = []; rows.clear(); const fresh = draw(n), mine = put; kept.forEach(([d, el]) => rows.set(d, el)); put = [...mine, ...put0]; cols = [...rows];
    road.insertBefore(fresh.reduce((f, e) => (f.append(e), f), document.createDocumentFragment()), end); if (first) { if (older) first.disabled = false; else first.remove(); }
    if (roof(mine)) { high = 0; fit(); } else lay(mine);
    run.scrollLeft = run.scrollWidth - run.clientWidth - at; const by = run.scrollLeft - from; if (goal != null) goal += by; if (pull) pull[1] += by;
    if (live) list.slice(0, n).forEach((g) => live.observe(rows.get(g.d)));
    const s = riverDays([...list].reverse(), rows, now, flow, size, older, (el) => { jump(el); choose(el.dataset.day); }); strip.replaceWith(s); strip = s; asked = false; seen(); if (list.slice(0, n).some((g) => g.d === S.rvDay)) paintDay(); return true;
  };
  paintDay(); box.append(run, under); return box;
}
// 1.81.113: the days of the list in one line over it, oldest to newest — the weekday, the date and a dot for each of the day's biggest categories (the dots are the reference 使用者 sent on 2026-12-27 12:26); a tap goes to that day,
// and it stays at the top of the screen while the river goes by, with the day in sight marked on it.
function riverDays(groups, rows, now, flow, size, older, jump = null) {
  const line = h('div', { class: 'rv-strip no-page-swipe', role: 'group', 'aria-label': '跳到哪一天' }), by = new Map(), edge = groups[groups.length - 1].d; let month = '', mark = null;
  // right under the line, whatever the rows on the way turn out to be (those far down are only guessed at until they are drawn, and the form of a computer gets slim on the way)
  const go = (el) => {
    const off = () => el.getBoundingClientRect().top - (parseFloat(getComputedStyle(line).top) || 0) - line.offsetHeight - 8, d = off(); let last = null, tries = 0, mine = true; const stop = () => { mine = false; };
    for (const k of ['pointerdown', 'wheel', 'keydown']) addEventListener(k, stop, { once: true, capture: true, passive: true });
    window.scrollBy({ top: d, behavior: isPhone() && Math.abs(d) < innerHeight * 3 && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
    const settle = () => { if (!mine || !el.isConnected || ++tries > 30) return; if (scrollY !== last) { last = scrollY; setTimeout(settle, 80); return; } const o = off(); if (Math.abs(o) > 2) { window.scrollBy(0, o); if (scrollY !== last) setTimeout(settle, 80); } }; setTimeout(settle, 80);
  };
  // (only so many days are here yet: the page's own 載入更多, from the far end of the line)
  if (older) line.append(h('button', { type: 'button', class: 'rv-d rv-old', onclick: (e) => { e.currentTarget.disabled = true; S.rvEdge = edge; older(); } }, h('small', null, '更早'), h('b', { 'aria-hidden': 'true' }, '‹')));
  [...groups].reverse().forEach((g) => {
    const dt = new Date(`${g.d}T00:00`), cats = new Map(); g.items.forEach((t) => { if (t.type === 'expense' && flow(t) === 'out') cats.set(t.category || '', (cats.get(t.category || '') || 0) + size(t)); });
    const dots = [...cats].sort((a, b) => b[1] - a[1]).slice(0, g.in > 0 ? 3 : 4).map(([c]) => catLook(c).color), m = g.d.slice(0, 7);
    if (m !== month) { month = m; line.append(h('span', { class: 'rv-mon', 'aria-hidden': 'true' }, `${dt.getMonth() + 1}月`)); }
    const b = h('button', { type: 'button', class: 'rv-d' + (g.d === now ? ' now' : ''), 'data-day': g.d, 'aria-pressed': 'false', 'aria-label': `${dt.getMonth() + 1} 月 ${dt.getDate()} 日 週${'日一二三四五六'[dt.getDay()]}`, onclick: () => { const el = rows.get(g.d); if (el) (jump || go)(el); } },
      h('small', null, '日一二三四五六'[dt.getDay()]), h('b', null, String(dt.getDate())), h('span', { class: 'dots', 'aria-hidden': 'true' }, g.in > 0 ? h('i', { class: 'in' }) : null, dots.map((c) => h('i', { style: `background:${c}` }))));
    by.set(g.d, b); line.append(b);
  });
  line.rvMark = (d) => {
    const b = by.get(d); if (!b || b === mark) return; const first = !mark; if (mark) mark.setAttribute('aria-pressed', 'false'); mark = b; b.setAttribute('aria-pressed', 'true');
    const was = first && S.rvEdge && by.get(S.rvEdge); if (was) { S.rvEdge = null; line.scrollLeft = was.offsetLeft + was.offsetWidth - line.clientWidth + 8; return; }      // (more days came: the line stays where they begin)
    line.scrollTo({ left: b.offsetLeft - (line.clientWidth - b.offsetWidth) / 2, behavior: first ? 'auto' : 'smooth' });
  };
  return line;
}
