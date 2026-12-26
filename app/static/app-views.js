// 1.81.105 另一種樣子（使用者 2026-12-26 14:20「其他介面不用拘泥在一般的格式」、15:11 選的）: 總覽「翻頁的一天」, 帳戶「錢包」, 代墊「天平」,
// 交易「時間河」, 存錢目標「植物」.
// Read only when a page is switched to its other look (needScript, LAZY_JS), so nobody else carries it. Every page keeps the look it had: the
// button in its head switches there and back, remembered on this device (`pw_view_<page>`, lookNew()/lookSwitch() in app.js). They show what the ordinary pages
// already read (the same requests, so they work offline and in the phone's own version) and use the same forms; nothing new is stored.

// ------------------------------------------------------------------ 總覽：翻頁的一天
// One thing at a time, one card a screen: the water (what can still be spent today), today's spending, what is coming up, where the month's money goes,
// and everything that is owned. Slide up for the next one (scroll-snap: the browser does it).
function waterCard(todo) {
  const base = S.st.base, m = S.st.summary.month || {}, t = todayLeft(), out = Number(m.expense) || 0, got = Number(m.income) || 0, was = Number((S.st.summary.prev_month || {}).income) || 0;
  // 1.81.106 (使用者 2026-12-26 17:16 貼回：發薪水前，水位會說「這個月花得比收入多」): until this month's pay is in (nothing yet, or only a little interest: under a
  // tenth of last month's) the water is measured against last month's income, and says so
  const early = was > 0 && got < was * .1, inc = early ? was : got, none = !inc;
  // with budgets: what is left of them; without: what is left of this month's income
  const w = t ? { v: Math.floor(t.perDay), over: t.left < 0, part: t.limit > 0 ? t.left / t.limit : 0, tone: t.tone, label: t.left < 0 ? '這個月的預算超過了' : '今天還可以花', show: t.left < 0 ? -t.left : Math.floor(t.perDay),
    under: t.left < 0 ? `還有 ${t.days} 天` : `本月預算還剩 ${num(t.left, base)}，還有 ${t.days} 天` }
    : none ? { over: false, part: 0, tone: 'ok', label: '這個月花了', show: out, under: '這個月還沒有收入' }
    : { over: out > inc, part: inc > 0 ? (inc - out) / inc : 0, tone: inc > 0 && out > inc ? 'over' : inc > 0 && (inc - out) / inc < .2 ? 'warn' : 'ok', label: out > inc ? (early ? '已經花得比上個月的收入多' : '這個月花得比收入多') : '這個月還剩', show: Math.abs(inc - out), under: early ? `照上個月的收入 ${num(inc, base)} 算，花了 ${num(out, base)}` : `收入 ${num(inc, base)}，花了 ${num(out, base)}` };
  const level = Math.max(0, Math.min(1, w.part)), waves = (cls, d) => insSvg('svg', { class: `wt-wave ${cls}`, viewBox: '0 0 240 12', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, insSvg('path', { d }));
  return h('section', { class: `dp-card dp-water ${w.tone}`, 'aria-label': w.label },
    h('div', { class: 'wt-tank', style: `--lv:${(level * 100).toFixed(1)}%` },
      h('div', { class: 'wt-fill', 'aria-hidden': 'true' }, waves('a', 'M0 6 Q30 0 60 6 T120 6 T180 6 T240 6 V12 H0 Z'), waves('b', 'M0 6 Q30 11 60 6 T120 6 T180 6 T240 6 V12 H0 Z')),
      h('div', { class: 'wt-say' }, h('span', null, w.label), h('b', { class: 'num' }, num(w.show, base), h('small', null, ccyTail(base))), h('small', null, w.under)),
      h('span', { class: 'wt-pct num' }, `${Math.round(level * 100)}%`)),
    h('div', { class: 'dp-foot' }, t ? null : h('a', { class: 'btn sm', href: '#/categories' }, '設預算，就能看每天還能花多少'),
      todo ? h('button', { class: 'btn sm', type: 'button', onclick: () => deckGo('all') }, `待處理 ${todo} 件 ›`) : null));
}
const insSvg = (tag, attrs, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.append(...kids); return e; };
function dayCard(items) {
  const base = S.st.base, t = S.st.summary.today || {}, spent = items.filter((x) => x.type === 'expense').sort((a, b) => dayWorth(b) - dayWorth(a)), top = Math.max(1, ...spent.map(dayWorth)), shown = spent.slice(0, 5), others = items.length - spent.length;
  return h('div', { class: 'dp-card dp-day' }, h('section', { class: 'section dp-pane' }, h('h2', null, '今天花了什麼'),
    spent.length ? [h('b', { class: 'dp-big num neg' }, num(t.expense || 0, base), h('small', null, ccyTail(base))),
      h('div', { class: 'dp-list' }, shown.map((x) => h('button', { type: 'button', class: 'dp-row', onclick: () => openTxDialog(x), style: `--p:${Math.round(dayWorth(x) / top * 100)}%;--c:${catLook(x.category).color}` },
        catChip(x.category, 'sm'), h('span', null, x.note || x.category || '沒有備註'), h('b', { class: 'num' }, num(x.amount, x.currency), h('small', null, ccyTail(x.currency)))))),
      spent.length > shown.length ? h('p', { class: 'hint' }, `還有 ${spent.length - shown.length} 筆支出`) : null]
      : [h('div', { class: 'dp-none' }, h('span', { 'aria-hidden': 'true' }, '🌱'), h('b', null, '今天還沒有支出'))],
    others > 0 ? h('p', { class: 'hint' }, `另外有 ${others} 筆收入或轉帳`) : null,
    h('div', { class: 'dp-foot' }, h('button', { class: 'btn sm primary', type: 'button', onclick: () => openQuickAdd({}) }, '＋ 記一筆'), h('a', { class: 'btn sm ghost', href: '#/transactions' }, '全部交易'))));
}
// (another currency: by what that account's balance is worth, only to put the day's biggest on top)
const dayWorth = (x) => { const a = acct(x.account_id), rate = !a || a.currency === S.st.base || !a.base_value || !Number(a.balance) ? 1 : a.base_value / Number(a.balance); return (Number(x.amount) || 0) * rate; };
const deckFlow = () => { S.rpWant = 'flow'; };
function deckGo(id) { const d = document.querySelector('#view .deck'), to = d && d.querySelector(`[data-dp="${id}"]`); if (to) d.scrollTo({ top: to.offsetTop, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
async function viewDeck(view) {
  const s = S.st.summary, base = S.st.base, now = new Date(), today = ymd(now), y = now.getFullYear(), mo = now.getMonth() + 1;
  await needScript('app-insights.js');
  const quiet = (p) => p.catch(() => null);
  const [day, flow, events, cards, goals] = await Promise.all([quiet(api('GET', `/api/transactions?from=${today}&to=${today}&limit=100`)), quiet(api('GET', `/api/reports/breakdown?year=${y}&month=${mo}&group_by=category&max=30`)),
    typeof eventsBlock === 'function' ? quiet(eventsBlock()) : null, quiet(cardsBanner()), typeof goalsBlock === 'function' ? quiet(goalsBlock()) : null]);
  const warn = s.missing_rates.length ? h('div', { class: 'banner slim' }, h('span', null, `⚠ 缺少 ${s.missing_rates.join('、')} 的匯率，還沒算進總資產`), h('a', { class: 'btn sm', href: '#/settings/money' }, '去填匯率')) : null;
  const todo = [recurringBanner(), owedBanner(), inboxBanner(), cards, fxAlertBanner(), recurSuggestBanner(), recurAlertBanner(), warn].filter((x) => x instanceof Node), wealth = wealthParts();
  view.append(h('div', { class: 'page-head dp-head' }, h('h1', null, '總覽', eyeButton('overview')), h('div', { class: 'head-btns' }, lookSwitch('overview'))));
  if (S.st.notice) view.append(h('div', { class: 'banner' }, h('span', null, S.st.notice)));
  const flowPane = h('section', { class: 'section dp-pane' }), list = [['water', '水位', waterCard(todo.length)], ['day', '今天', dayCard((day && day.items) || [])]];
  if (events) list.push(['next', '行程', h('div', { class: 'dp-card dp-next' }, events)]);
  if (flow) { list.push(['flow', '流向', h('div', { class: 'dp-card dp-flow' }, flowPane)]); drawFlow(flowPane, flow, null, {}); flowPane.append(h('div', { class: 'dp-foot' }, h('a', { class: 'btn sm', href: '#/reports', onclick: () => { deckFlow(); } }, '看每個月 ›'))); }
  if (goals && !goals.classList.contains('goals-empty')) list.push(['goals', '目標', h('div', { class: 'dp-card dp-goals' }, goals)]);
  list.push(['all', '全部', h('div', { class: 'dp-card dp-all' }, h('section', { class: 'section dp-pane' }, h('h2', null, '全部加起來'), h('b', { class: 'dp-big num' }, num(wealth.gross, base), h('small', null, ccyTail(base))), wealthRow(wealth, base, 'in-card'),
    todo.length ? h('div', { class: 'dp-todo' }, h('h3', null, `待處理 ${todo.length} 件`), todo) : h('p', { class: 'hint' }, '沒有要處理的事。'), h('div', { class: 'dp-foot' }, h('a', { class: 'btn sm ghost', href: '#/accounts' }, '看帳戶'))))]);
  const deck = h('div', { class: 'deck no-pull', tabindex: '0', role: 'region', 'aria-label': '翻頁的一天，往上滑看下一張' }, list.map(([id, , el]) => { el.dataset.dp = id; return el; }));
  const dots = h('div', { class: 'dp-dots', role: 'group', 'aria-label': '第幾張' }, list.map(([id, name]) => h('button', { type: 'button', 'data-to': id, 'aria-label': name, title: name, onclick: () => deckGo(id) }, h('i', { 'aria-hidden': 'true' }), h('span', null, name))));
  const wrap = h('div', { class: 'dp-wrap' }, deck, dots); view.append(wrap);
  const paint = () => {                                                 // which card is on screen: its dot, the water moves only while it is seen, and the place is kept over a redraw
    const at = list.reduce((b, [id, , el]) => { const far = Math.abs(el.offsetTop - deck.scrollTop); return far < b.far ? { far, id } : b; }, { far: 1e9, id: list[0][0] }).id;
    S.deckAt = at; dots.querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.to === at))); deck.classList.toggle('still', at !== 'water');
  };
  let placed = false, watched = false;
  const fit = () => {
    if (!wrap.isConnected || !wrap.clientWidth) return;
    if (!watched) { watched = true; const mo = new MutationObserver(() => { if (wrap.isConnected) fit(); else mo.disconnect(); }); mo.observe(wrap.parentElement, { childList: true }); }      // (the page is built out of sight and then moved here: only now is it known where)
    // the room between the page's head and the menu at the bottom of a phone (a computer: the bottom of the window)
    // (offsetTop, not where they are drawn: the page and the menu slide in, and a place taken in the middle of that would stay)
    const nav = isPhone() && document.querySelector('.side'), low = nav && nav.offsetTop > innerHeight / 2 ? Math.min(innerHeight, nav.offsetTop) : innerHeight; let top = 0; for (let e = wrap; e; e = e.offsetParent) top += e.offsetTop;
    const hgt = Math.max(320, Math.round(low - top - (nav ? 10 : 24)));
    if (wrap.style.getPropertyValue('--dp') !== `${hgt}px`) { wrap.style.setProperty('--dp', `${hgt}px`); placed = false; }
    if (!placed) { placed = true; const to = list.find(([id]) => id === S.deckAt); if (to) deck.scrollTop = to[2].offsetTop; paint(); }
  };
  deck.addEventListener('scroll', () => { if (placed) paint(); }, { passive: true });
  deck.addEventListener('keydown', (e) => { if (e.target !== deck) return; const k = list.findIndex(([id]) => id === S.deckAt), to = { ArrowDown: k + 1, PageDown: k + 1, ArrowUp: k - 1, PageUp: k - 1 }[e.key]; if (to == null) return; e.preventDefault(); if (list[to]) deckGo(list[to][0]); });
  const ro = new ResizeObserver(fit); ro.observe(wrap); [...view.children].forEach((e) => ro.observe(e)); { const nav = document.querySelector('.side'); if (nav) ro.observe(nav); }      // (a line over it that comes, goes or grows moves it)
  // …and what moves it without changing any size it can watch (a margin, a strip over the whole page that comes a moment later): looked at again for the first
  // ten seconds, and whenever the finger comes down. Nothing is written when the place is the same.
  { let n = 0; const again = () => { if (wrap.isConnected) fit(); if (++n < 40 && (wrap.isConnected || n < 8)) setTimeout(again, 250); }; setTimeout(again, 60); } wrap.addEventListener('pointerdown', fit, { passive: true });
  const turned = () => { if (wrap.isConnected) fit(); else removeEventListener('resize', turned); }; addEventListener('resize', turned);
}

// ------------------------------------------------------------------ 帳戶：錢包
// The accounts as cards in a wallet, each with its own colour, the names and balances in sight; a tap takes one out: its bill (a credit card), its last
// entries and what can be done with it come after it. A second tap puts it back.
function walletCard(a, base, due, i) {
  const l = accLook(a), own = l.custom ? l.color : groupColor(a.name, true, i),      // (every bank has the same blue until it is given a colour: told apart here)
    v = Number(a.balance), same = a.currency === base;
  return h('button', { type: 'button', class: 'wal-card', 'data-acc': a.id, 'aria-expanded': 'false', style: `--wc:${own}` },
    h('span', { class: 'wal-top' }, h('i', { class: 'wal-ic', 'aria-hidden': 'true' }, String(l.icon).startsWith('data:') ? h('img', { src: l.icon, alt: '' }) : l.icon), h('b', { class: 'wal-name' }, a.name), h('span', { class: 'wal-bal num' }, num(v, a.currency), h('small', null, ccyTail(a.currency)))),
    h('span', { class: 'wal-low' }, h('span', null, a.pile ? (S.walStocks ? '點一下收起來' : '點一下看每一檔') : a.stock ? '股票' : v < 0 ? '還沒還的' : '餘額'), h('span', { class: 'num' }, same ? '' : a.base_value == null ? '需要匯率' : `約 ${num(a.base_value, base)}${ccyTail(base)}`), due ? h('span', { class: 'wal-due' + (due.days_left <= 3 ? ' soon' : '') }, `要繳 ${num(due.left, due.currency)}・${+due.due_date.slice(5, 7)}/${+due.due_date.slice(8)}`) : null));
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
  const bills = Object.keys(cfg).length ? await api('GET', '/api/cards').then((r) => r.items || [], () => []) : [];
  view.append(h('div', { class: 'page-head' }, h('div', null, h('h1', null, '帳戶', eyeButton('accounts'))), h('div', { class: 'head-btns' }, lookSwitch('accounts'), h('button', { class: 'btn', type: 'button', onclick: () => openCalibrateDialog(null) }, '校正餘額'), h('button', { class: 'btn primary', type: 'button', onclick: () => openAccountDialog(null) }, '新增帳戶'))),
    netWorthCard(S.st.accounts, base, netWorthTrend({ compact: phone })), ...cashBelowZero(all));
  const more = h('div', { class: 'wal-more' }), box = h('div', { class: 'wal' }), cards = list.map((a, i) => { const el = walletCard(a, base, bills.find((c) => c.account_id === a.id && c.left > 0), i); el.onclick = () => (a.pile ? pile() : take(a.id)); if (fold && a.stock && !a.pile) el.classList.add('sub'); if (a.pile) { el.classList.add('pile'); el.setAttribute('aria-expanded', String(!!S.walStocks)); } return el; });
  box.append(...cards, more); view.append(box);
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
    const a = list.find((x) => x.id === id); more.hidden = !a; if (!a) { more.replaceChildren(); return; }
    const bill = (CARD_RE.test(a.name || '') || cfg[String(a.id)]) && !a.stock ? cardsSection([a]) : null, tx = h('div', { class: 'wal-tx' }, h('p', { class: 'hint' }, '讀取中…'));
    more.replaceChildren(h('div', { class: 'wal-acts' }, a.stock ? null : h('button', { class: 'btn sm primary', type: 'button', onclick: () => openQuickAdd({ seed: { type: 'expense', account_id: a.id } }) }, '＋ 記一筆'), h('button', { class: 'btn sm', type: 'button', onclick: () => openAccountDialog(a) }, '編輯'),
      a.stock ? null : h('button', { class: 'btn sm', type: 'button', onclick: () => openCalibrateDialog(a) }, '校正'), h('button', { class: 'btn sm', type: 'button', onclick: () => { S.txf.account_id = String(a.id); S.txf.back = null; S.txf.limit = TX_PAGE; location.hash = '#/transactions'; } }, '全部交易 ›')), bill || '', h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', null, '最近的交易')), tx));
    const got = await api('GET', `/api/transactions?account_id=${id}&limit=6`).catch(() => null); if (S.walOut !== id || !box.isConnected) return;
    tx.replaceChildren(...(got && got.items.length ? got.items.map((t) => {
      const away = t.type === 'transfer' ? t.account_id === id : t.type === 'expense', sum = t.type === 'transfer' && !away && t.to_amount != null ? t.to_amount : t.amount, to = t.type === 'transfer' ? acct(away ? t.to_account_id : t.account_id) : null;
      return h('button', { type: 'button', class: 'dp-row', onclick: () => openTxDialog(t) }, t.type === 'expense' || t.type === 'income' ? catChip(t.category, 'sm') : typeChip(t.type), h('span', null, t.note || (to ? `${away ? '轉到' : '來自'} ${to.name}` : t.category) || '沒有備註', h('small', null, `${+t.time.slice(5, 7)}/${+t.time.slice(8, 10)}`)),
        h('b', { class: 'num ' + (t.type === 'adjust' ? '' : away ? 'neg' : 'pos') }, `${t.type === 'adjust' ? '' : away ? '−' : '+'}${num(Math.abs(sum), a.currency)}`)); }) : [h('p', { class: 'hint' }, got ? '還沒有交易。' : '現在讀不到，等一下再試。')]));
  };
  const pile = () => { if (S.walOut != null && !box.classList.contains('wide')) { take(S.walOut); return; } S.walStocks = !S.walStocks; if (!S.walStocks && stocks.some((a) => a.id === S.walOut)) S.walOut = null; renderRoute(); };
  const take = (id) => { S.walOut = S.walOut === id ? null : id; from = Math.max(0, 14 - Math.round(box.getBoundingClientRect().top)); fill(S.walOut); layout();
    if (S.walOut != null && !box.classList.contains('wide') && box.getBoundingClientRect().top < 0) window.scrollTo({ top: Math.max(0, box.getBoundingClientRect().top + scrollY - 14), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };      // (a card from further down goes to the top: the page goes with it)
  fill(S.walOut); new ResizeObserver(() => { if (box.isConnected) layout(); }).observe(box); new ResizeObserver(() => { if (box.isConnected) layout(); }).observe(more);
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
  return [...by.values()].map((g) => ({ ...g, left: Math.max(0, g.gave - g.back) })).sort((a, b) => (b.late ? 1 : 0) - (a.late ? 1 : 0) || b.left / b.gave - a.left / a.gave || b.left - a.left);
}
function scalesRow(d, kindF, who, pick) {
  const every = scalePairs(d, ''), list = scalePairs(d, kindF), was = S.scaleWas || {}, tilt = (g) => (g.gave > 0 ? g.left / g.gave : 0);
  // someone who was on the scales a moment ago and paid it all back just now (S.scalePaid: 收款 was just recorded, not an entry deleted): level, once
  const even = Date.now() - (S.scalePaid || 0) > 8000 ? (S.scaleEven = []) : (S.scaleEven = [...new Set([...(S.scaleEven || []), ...Object.keys(was).filter((k) => was[k] > 0)])].filter((k) => !every.some((g) => g.key === k))).map((k) => ({ key: k, who: k.split('\u0000')[0], ccy: k.split('\u0000')[1], gave: 0, back: 0, left: 0, n: 0, late: 0, even: true }));
  const one = (g) => {
    const to = g.even ? 0 : tilt(g), from = was[g.key] != null ? was[g.key] : g.even ? 1 : 0, deg = (t) => (4 + 12 * t) * (t > 0 ? 1 : 0);
    const P = (tag, a, ...k) => insSvg(tag, a, ...k), coins = (x, share) => { const n = share > 0 ? Math.max(1, Math.round(share * 5)) : 0; return Array.from({ length: n }, (_, i) => P('rect', { x: x - 13, y: 82 - i * 5.5, width: 26, height: 4.5, rx: 2.2, class: 'sc-coin' })); };
    const pan = (x, share, cls) => P('g', { class: `sc-pan ${cls}`, style: `transform-origin:${x}px 34px` }, P('path', { d: `M${x} 34 L${x - 24} 88 M${x} 34 L${x + 24} 88`, class: 'sc-line' }), ...coins(x, share), P('path', { d: `M${x - 28} 88 Q${x} 104 ${x + 28} 88 Z`, class: 'sc-dish' }));
    // the right side is yours
    const pic = P('svg', { viewBox: '0 0 240 128', class: 'sc-svg', 'aria-hidden': 'true' }, P('path', { d: 'M120 30 V112 M92 116 Q120 104 148 116 Z', class: 'sc-post' }), P('g', { class: 'sc-beam' }, P('path', { d: 'M46 34 H194', class: 'sc-bar' }), pan(46, g.gave ? g.back / g.gave : 0, 'l'), pan(194, g.gave ? 1 : 0, 'r')), P('circle', { cx: 120, cy: 34, r: 5, class: 'sc-pin' }));
    pic.style.setProperty('--t', `${deg(from)}deg`); requestAnimationFrame(() => requestAnimationFrame(() => pic.style.setProperty('--t', `${deg(to)}deg`)));
    const m = (v) => `${num(v, g.ccy)}${ccyTail(g.ccy)}`;
    return h('button', { type: 'button', class: 'sc-card' + (g.late ? ' late' : '') + (g.even ? ' even' : ''), 'aria-pressed': String(!g.even && who === g.who), disabled: g.even || null, onclick: () => pick(who === g.who ? '' : g.who),
      'aria-label': g.even ? `${g.who} 平了` : `${g.who} 還差 ${m(g.left)}` },
      h('span', { class: 'sc-top' }, h('b', null, g.even ? `和${g.who}平了` : g.who), g.even ? h('span', { class: 'pos' }, '✓') : h('b', { class: 'num neg' }, `還差 ${m(g.left)}`)), pic,
      g.even ? null : h('span', { class: 'sc-low' }, h('span', null, g.back > 0 ? `還了 ${m(g.back)}` : '還沒還'), g.late ? h('span', { class: 'due-mark late' }, `${g.late} 筆逾期`) : h('span', { class: 'muted' }, `${ADV_LABEL[g.kind]} ${g.n} 筆`), h('span', null, `共 ${num(g.gave, g.ccy)}`)));
  };
  S.scaleWas = Object.fromEntries(every.map((g) => [g.key, tilt(g)]));
  const all = [...even.map(one), ...list.map(one)], box = h('div', { class: 'sc-row', role: 'group', 'aria-label': '待收的人' }, all.slice(0, 6)), rest = all.slice(6);
  if (rest.length) { const b = h('button', { type: 'button', class: 'btn sm ghost sc-rest', onclick: () => { S.scaleAll = true; b.replaceWith(...rest); } }, `還有 ${rest.length} 個`); if (S.scaleAll) box.append(...rest); else box.append(b); }
  return all.length ? box : null;
}

// ------------------------------------------------------------------ 交易：時間河
// The days run down the page as a river: it is as wide as what that day cost, and every entry floats beside it as a round thing whose area is its money, in
// its category's colour. So the dear days and the dear things are seen before a word is read. A tap opens the entry. The filters, the totals and 載入更多
// are the page's own; ticking many at once is done in the ordinary look.
function riverList(items, days, viewer) {
  const spend = (t) => t.type === 'expense', at = (list, part) => list[Math.floor(list.length * part)] || 1, groups = [];
  items.forEach((t) => { const d = String(t.time).slice(0, 10), g = groups[groups.length - 1]; if (g && g.d === d) g.items.push(t); else groups.push({ d, items: [t] }); });
  groups.forEach((g) => { g.out = days.map[g.d] ? Number(days.map[g.d].expense) || 0 : g.items.filter(spend).reduce((s, t) => s + dayWorth(t), 0); });
  // (measured against the dearest spending but for the top few: a month's pay, or one rent, would make everything else a dot)
  const big = Math.max(1, at((items.some(spend) ? items.filter(spend) : items).map(dayWorth).sort((a, b) => b - a), .03)), wide = Math.max(1, at(groups.map((g) => g.out).sort((a, b) => b - a), .03)), phone = isPhone(), most = phone ? 84 : 104;
  const width = (g) => (g ? 5 + 43 * Math.sqrt(Math.min(1, g.out / wide)) : 5), now = ymd(new Date()), box = h('div', { class: 'rv', role: 'list' });
  const water = (a, b, c) => insSvg('svg', { class: 'rv-w', viewBox: '0 0 60 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, insSvg('path', { d: `M${30 - a / 2} 0 C${30 - a / 2} 25 ${30 - b / 2} 25 ${30 - b / 2} 50 S${30 - c / 2} 75 ${30 - c / 2} 100 H${30 + c / 2} C${30 + c / 2} 75 ${30 + b / 2} 75 ${30 + b / 2} 50 S${30 + a / 2} 25 ${30 + a / 2} 0 Z` }));
  groups.forEach((g, i) => {
    const w = width(g), up = i ? (width(groups[i - 1]) + w) / 2 : w, down = groups[i + 1] ? (width(groups[i + 1]) + w) / 2 : w, dt = new Date(`${g.d}T00:00`);
    const gap = i ? Math.round((new Date(`${groups[i - 1].d}T00:00`) - dt) / 864e5) - 1 : 0;
    if (gap > 0) box.append(h('div', { class: 'rv-gap' }, water(up, 5, up), h('small', null, gap > 1 ? `中間 ${gap} 天沒有` : '中間 1 天沒有')));
    box.append(h('div', { class: 'rv-day' + (g.d === now ? ' today' : ''), role: 'listitem' }, water(up, w, down),
      h('div', { class: 'rv-date' }, h('b', null, g.d === now ? '今天' : `${dt.getMonth() + 1}/${dt.getDate()}`), h('small', null, `週${'日一二三四五六'[dt.getDay()]}`), g.out > 0 ? h('span', { class: 'num neg' }, num(Math.round(g.out), days.base)) : null),
      h('div', { class: 'rv-items' }, g.items.map((t) => {
        const move = t.type === 'transfer' || t.type === 'adjust', size = Math.round(28 + (most - 28) * Math.sqrt(Math.min(1, dayWorth(t) / big))), look = move ? { icon: t.type === 'transfer' ? '🔁' : '⚖️', color: '#94A3B8' } : catLook(t.category), name = t.note || t.category || (t.type === 'transfer' ? '轉帳' : '調整');
        return h('button', { type: 'button', class: `rv-b ${t.type}`, style: `--d:${size}px;--c:${look.color}`, onclick: () => openTxDialog(t), title: name, 'aria-label': `${g.d} ${name} ${t.type === 'income' ? '收入' : t.type === 'expense' ? '支出' : ''} ${num(t.amount, t.currency)}` },
          h('i', { 'aria-hidden': 'true' }, String(look.icon).startsWith('data:') ? h('img', { src: look.icon, alt: '' }) : look.icon), h('span', null, name), h('b', { class: 'num' + (t.type === 'income' ? ' pos' : '') }, `${t.type === 'income' ? '+' : ''}${num(t.amount, t.currency)}${ccyTail(t.currency)}`));
      }))));
  });
  if (!items.length) box.append(h('div', { class: 'empty' }, '沒有符合的交易。'));
  return box;
}

// ------------------------------------------------------------------ 存錢目標：植物
// One pot for each goal: as tall as the part that is saved, a leaf for every seventh of the way, a bud near the end and a flower when it is reached. When more
// has been put away since it was last drawn it grows from where it was.
function plantPic(part, key) {
  const seen = S.plantWas || (S.plantWas = {}), old = seen[key] || {}, p = Math.max(0, Math.min(1, part)), t = Date.now(), up = old.p != null && old.p < p;
  const was = up ? old.p : old.p === p && t - old.t < 2500 ? old.from : null,      // (a save can draw the page twice: the second time it goes on growing)
    P = insSvg, top = 126 - 100 * Math.max(.06, p), sway = 7 * Math.min(1, p * 1.4), mid = (126 + top) / 2;
  const stemAt = (k) => { const y = 126 - (126 - top) * k, x = 70 + sway * Math.sin(k * Math.PI); return [x, y]; }, leaves = Math.floor(p * 7), g = P('g', { class: 'pl-grow' });
  g.append(P('path', { d: `M70 128 Q${70 + sway * 2} ${mid} 70 ${top}`, class: 'pl-stem' }));
  for (let i = 0; i < leaves; i++) { const [x, y] = stemAt((i + .6) / (leaves + .4)), s = i % 2 ? 1 : -1, l = 20 - 1.2 * i; g.append(P('path', { d: `M${x} ${y} q${s * l * .5} ${-l * .75} ${s * l} ${-l * .35} q${-s * l * .35} ${l * .6} ${-s * l} ${l * .35} Z`, class: 'pl-leaf' })); }
  if (p >= 1) { for (let k = 0; k < 6; k++) g.append(P('ellipse', { cx: 70, cy: top - 9, rx: 6, ry: 10, transform: `rotate(${k * 60} 70 ${top})`, class: 'pl-petal' })); g.append(P('circle', { cx: 70, cy: top, r: 5.5, class: 'pl-eye' })); }
  else if (p >= .85) g.append(P('path', { d: `M70 ${top + 4} q-9 -9 0 -18 q9 9 0 18 Z`, class: 'pl-petal' }));
  else if (!leaves) g.append(P('path', { d: `M70 ${top} q-10 -8 -13 0 q6 5 13 0 q3 -8 13 0 q-6 5 -13 0 Z`, class: 'pl-leaf' }));
  const svg = P('svg', { viewBox: '0 0 140 164', class: 'pl-svg', 'aria-hidden': 'true' }, g, P('path', { d: 'M48 128 H92 L87 158 Q70 163 53 158 Z', class: 'pl-pot' }), P('path', { d: 'M44 122 H96 V131 H44 Z', class: 'pl-rim' }));
  if (was != null && was < p) { svg.style.setProperty('--was', String(Math.max(.2, (was || .06) / p).toFixed(3))); svg.classList.add('more'); }
  seen[key] = { p, from: was, t: up ? t : old.t }; return svg;
}
function plantCard(g, open) {
  const c = g.currency, [st, cls] = GOAL_STATUS[g.status] || ['', ''], line = g.done ? '開花了：已經存到目標' : g.need_month != null && g.status !== 'overdue' ? `每月要存 ${num(g.need_month, c)}` : g.forecast ? `照這個速度約 ${goalDay(g.forecast)} 開花` : g.account || '手動記錄';
  return h('button', { type: 'button', class: 'pl-card' + (g.done ? ' done' : ''), onclick: () => open(g), 'aria-label': `${g.name}：存了 ${Math.round(g.pct * 100)}%` }, plantPic(g.pct, g.id), h('b', { class: 'pl-name' }, g.name),
    h('span', { class: 'pl-pct num' }, `${Math.floor(g.pct * 100)}%`, st && !g.done ? h('small', { class: cls }, st) : null), h('span', { class: 'num pl-left' }, g.done ? `${num(g.target, c)}${ccyTail(c)}` : `還差 ${num(g.left, c)}${ccyTail(c)}`), h('small', { class: 'muted' }, line));
}
const plantRow = (goals, open) => h('div', { class: 'pl-row' }, goals.map((g) => plantCard(g, open)));
