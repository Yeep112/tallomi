// 1.81.105 另一種樣子（使用者 2026-12-26 14:20「其他介面不用拘泥在一般的格式」、15:11 選的）: 總覽「翻頁的一天」, 帳戶「錢包」, 代墊「天平」,
// 交易「時間河」, 存錢目標「植物」.
// Read only when a page is switched to its other look (needScript, LAZY_JS), so nobody else carries it. Every page keeps the look it had: the
// button in its head switches there and back, remembered on this device (`pw_view_<page>`, lookNew()/lookSwitch() in app.js). They show what the ordinary pages
// already read (the same requests, so they work offline and in the phone's own version) and use the same forms; nothing new is stored.

// ------------------------------------------------------------------ 總覽：翻頁的一天
// One thing at a time, one card a screen: the water (what can still be spent today), today's spending, what is coming up, where the month's money goes,
// and everything that is owned. Slide up for the next one (scroll-snap: the browser does it).
// 1.81.108 (使用者 2026-12-26 19:18「少了很多之前有的內容」「優化空間應該最大」): the tank holds what the month's money went to — its categories lie on the bottom, the
// biggest lowest, as thick as their money; the water over them is what is left; the line is the budget (when the budgets hold most of the spending) or the
// income. Past the line there is no water: the categories stand over it. A tap on a layer says it in words, with 記一筆 and its entries.
// (about how tall the tank will be: on a phone what the head, the menu and the lines around it leave — how many layers have room for their words goes by it)
const wtH = () => { if (!isPhone()) return 390; const head = document.querySelector('#view .page-head'); return Math.max(210, Math.min(390, innerHeight - (head ? head.offsetHeight : 60) - 385)); }, WT_ROW = 30;
function tankOf(groups) {
  const { t, out, got, was, early, inc, byBudget, spent, cap } = monthCap(), buds = S.st.summary.budgets || [];                      // (app-home.js)
  const list = (byBudget ? buds.map((b) => ({ label: b.category, v: b.spent })) : (groups || []).map((g) => ({ label: g.label, v: g.total, count: g.count, members: g.members }))).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  if (byBudget) list.forEach((x) => { const g = (groups || []).find((y) => y.label === x.label); if (g) { x.count = g.count; x.members = g.members; } });
  const top = Math.max(cap, spent * (spent > cap && cap > 0 ? 1.03 : 1)) || 1;
  list.forEach((x) => { const b = buds.find((y) => y.category === x.label); if (b) x.bud = b; });
  const rows = Math.max(1, Math.min(8, Math.floor(spent / top * wtH() / WT_ROW))); let small = [];
  // (as many layers as there is room for their words; one under a row's height goes with the small ones)
  let big = list.filter((x, i) => i < rows && x.v / top * wtH() >= WT_ROW * .8); if (big.length === list.length - 1 && rows > big.length) big = list.slice(); small = list.filter((x) => !big.includes(x));
  return { t, out, got, was, early, inc, byBudget, spent, cap, top, big, small, all: list };
}
function waterCard(groups, look) {
  const base = S.st.base, k = tankOf(groups), t = k.t, over = k.cap > 0 && k.spent > k.cap, left = k.cap - k.spent, part = k.cap > 0 ? left / k.cap : 0, tone = over ? 'over' : k.byBudget ? t.tone : k.cap > 0 && part < .2 ? 'warn' : 'ok', per = (v) => `${Math.round(v / (k.spent || 1) * 100)}%`;
  const say = k.byBudget ? (over ? ['這個月的預算超過了', -t.left, `預算 ${num(t.limit, base)}，還有 ${t.days} 天`] : ['今天還可以花', Math.floor(t.perDay), `本月預算還剩 ${num(t.left, base)}，還有 ${t.days} 天`])
    : k.inc <= 0 ? ['這個月花了', k.out, '這個月還沒有收入']
    : [over ? (k.early ? '已經花得比上個月的收入多' : '這個月花得比收入多') : '這個月還剩', Math.abs(left), k.early ? `照上個月的收入 ${num(k.inc, base)} 算，花了 ${num(k.out, base)}` : `收入 ${num(k.inc, base)}，花了 ${num(k.out, base)}`];
  const also = t && !k.byBudget ? h('p', { class: 'wt-also ' + t.tone }, t.left < 0 ? ['有預算的類別超過了 ', h('b', { class: 'num' }, num(-t.left, base))] : [`有預算的 ${t.n} 類，今天還可以花 `, h('b', { class: 'num' }, num(Math.floor(t.perDay), base))]) : null;
  const info = h('div', { class: 'wt-info', 'aria-live': 'polite' }), hint = () => h('p', { class: 'hint' }, over ? `虛線是${k.byBudget ? '預算' : '收入'} ${num(k.cap, base)}，疊過去的就是多花的。` : '', k.all.length ? '點一層看它，也可以直接記一筆。' : '還沒有支出，缸裡都是水。');
  const month = new Date(), first = ymd(new Date(month.getFullYear(), month.getMonth(), 1)), last = ymd(new Date(month.getFullYear(), month.getMonth() + 1, 0));
  const pick = (x, el) => {
    const on = el.getAttribute('aria-pressed') !== 'true'; tank.querySelectorAll('.wt-lay').forEach((b) => b.setAttribute('aria-pressed', String(on && b === el))); tank.classList.toggle('lit', on); if (!on) { info.replaceChildren(hint()); return; }
    if (x.rest) { info.replaceChildren(h('div', { class: 'wt-rest' }, x.rest.map((y) => h('button', { type: 'button', class: 'btn sm ghost', onclick: () => openQuickAdd({ type: 'expense', category: y.label }) }, catChip(y.label, 'sm'), `${y.label} `, h('span', { class: 'num' }, num(y.v, base)))))); return; }
    info.replaceChildren(h('div', { class: 'wt-one' }, h('b', null, x.label), h('span', { class: 'num' }, `${num(x.v, base)}${ccyTail(base)}`), h('span', null, `支出的 ${per(x.v)}`), x.bud ? h('span', { class: x.bud.ratio > 1 ? 'neg' : '' }, x.bud.ratio > 1 ? `超過預算 ${num(x.bud.spent - x.bud.limit, base)}` : `預算還剩 ${num(x.bud.limit - x.bud.spent, base)}`) : null),
      h('div', { class: 'wt-acts' }, h('button', { class: 'btn sm primary', type: 'button', onclick: () => openQuickAdd({ type: 'expense', category: x.label }) }, '＋ 記一筆'),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { S.txf = { ...(S.txf || {}), ...TXF_CLEAR, category: x.label, type: 'expense', from: first, to: last, limit: TX_PAGE, back: null }; location.hash = '#/transactions'; } }, x.count ? `看這 ${x.count} 筆 ›` : '看那些交易 ›')));
  };
  const layer = (x) => { const l = x.rest ? { color: '#94a3b8' } : catLook(x.label), bad = x.bud && x.bud.ratio > 1, thin = x.v / k.top * wtH() < 18; const el = h('button', { type: 'button', class: 'wt-lay' + (bad ? ' bad' : ''), 'aria-pressed': 'false', style: `height:${(x.v / k.top * 100).toFixed(2)}%;--c:${l.color}`, title: thin ? x.label : null, 'aria-label': thin ? `${x.label} ${num(x.v, base)}` : null, onclick: () => pick(x, el) }, ...thin ? [] : [
    x.rest ? null : catChip(x.label, 'sm'), h('span', { class: 'wt-n' }, x.label), bad ? h('em', null, `${isPhone() ? '超支' : '超過預算'} ${Math.round(x.bud.ratio * 100)}%`) : null, h('span', { class: 'num wt-v' }, `${num(x.v, base)}・${per(x.v)}`)]); return el; };
  const layers = [...(k.small.length ? [{ label: k.big.length ? `其他 ${k.small.length} 類` : `花掉的 ${k.small.length} 類`, v: k.small.reduce((s, x) => s + x.v, 0), rest: k.small }] : []), ...[...k.big].reverse()].map(layer);
  const waves = (cls, d) => insSvg('svg', { class: `wt-wave ${cls}`, viewBox: '0 0 240 12', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, insSvg('path', { d })), up = (v) => (v / k.top * 100).toFixed(2);
  const tank = h('div', { class: 'wt-tank' + (k.inc <= 0 && !k.byBudget ? ' noline' : ''), style: `--lv:${Math.max(0, part * 100).toFixed(1)}%` },
    left > 0 ? h('div', { class: 'wt-fill', 'aria-hidden': 'true', style: `bottom:${up(k.spent)}%;height:${up(left * .97)}%` }, waves('a', 'M0 6 Q30 0 60 6 T120 6 T180 6 T240 6 V12 H0 Z'), waves('b', 'M0 6 Q30 11 60 6 T120 6 T180 6 T240 6 V12 H0 Z'), left / k.top > .14 ? h('span', { class: 'num' }, `還剩 ${num(left, base)}`) : null) : null,
    h('div', { class: 'wt-lays' }, layers),
    k.cap > 0 ? h('div', { class: 'wt-line', style: `bottom:${Math.min(99.4, up(k.cap))}%` }, over ? null : h('span', { class: 'num' }, `${k.byBudget ? '預算' : k.early ? '上月收入' : '收入'} ${num(k.cap, base)}`)) : null);
  info.append(hint());
  return h('section', { class: `section dp-pane dp-water ${tone}`, 'aria-label': say[0] }, look ? h('div', { class: 'wt-say wt-look' }, look, h('small', null, k.byBudget && !over ? `今天還可以花 ${num(Math.floor(t.perDay), base)}，還有 ${t.days} 天` : say[2]), also) : h('div', { class: 'wt-say' }, h('span', null, say[0]), h('b', { class: 'num' }, num(say[1], base), h('small', null, ccyTail(base))), h('small', null, say[2]), also), tank, info,
    h('div', { class: 'dp-foot' }, h('button', { class: 'btn sm primary', type: 'button', onclick: () => openQuickAdd({}) }, '＋ 記一筆'), h('button', { class: 'btn sm', type: 'button', onclick: () => openQuickAdd({ type: 'transfer' }) }, '轉帳'), t || isPhone() ? null : h('a', { class: 'btn sm ghost', href: '#/categories' }, '設預算')));
}
const insSvg = (tag, attrs, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.append(...kids); return e; };
function dayCard(items) {
  const base = S.st.base, t = S.st.summary.today || {}, spent = items.filter((x) => x.type === 'expense').sort((a, b) => dayWorth(b) - dayWorth(a)), top = Math.max(1, ...spent.map(dayWorth)), shown = spent.slice(0, 5), others = items.length - spent.length;
  return h('section', { class: 'section dp-pane dp-day' }, h('h2', null, '今天花了什麼'),
    spent.length ? [h('b', { class: 'dp-big num neg' }, num(t.expense || 0, base), h('small', null, ccyTail(base))),
      h('div', { class: 'dp-list' }, shown.map((x) => h('button', { type: 'button', class: 'dp-row', onclick: () => openTxDialog(x), style: `--p:${Math.round(dayWorth(x) / top * 100)}%;--c:${catLook(x.category).color}` },
        catChip(x.category, 'sm'), h('span', null, x.note || x.category || '沒有備註'), h('b', { class: 'num' }, num(x.amount, x.currency), h('small', null, ccyTail(x.currency)))))),
      spent.length > shown.length ? h('p', { class: 'hint' }, `還有 ${spent.length - shown.length} 筆支出`) : null]
      : [h('div', { class: 'dp-none' }, h('span', { 'aria-hidden': 'true' }, '🌱'), h('b', null, '今天還沒有支出'))],
    others > 0 ? h('p', { class: 'hint' }, `另外有 ${others} 筆收入或轉帳`) : null,
    h('div', { class: 'dp-foot' }, h('button', { class: 'btn sm primary', type: 'button', onclick: () => openQuickAdd({}) }, '＋ 記一筆'), h('a', { class: 'btn sm ghost', href: '#/transactions' }, '全部交易')));
}
// (another currency: by what that account's balance is worth, only to put the day's biggest on top)
const dayWorth = (x) => { const a = acct(x.account_id), rate = !a || a.currency === S.st.base || !a.base_value || !Number(a.balance) ? 1 : a.base_value / Number(a.balance); return (Number(x.amount) || 0) * rate; };
const deckFlow = () => { S.rpWant = 'flow'; };
function deckGo(id) { const d = document.querySelector('#view .deck'), to = d && d.querySelector(`[data-dp="${id}"]`); if (to) d.scrollTo({ top: to.offsetTop, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
// 1.81.108: a page of it is a subject, not one card: on a computer its cards stand side by side and fill the window, on a phone they follow one another. Every block of
// the ordinary overview has its page here, made by the same code (overviewMake), and what 自訂首頁 leaves out is left out here too.
async function viewDeck(view) {
  const s = S.st.summary, base = S.st.base, now = new Date(), today = ymd(now), y = now.getFullYear(), mo = now.getMonth() + 1, phone = isPhone();
  await needScript('app-insights.js');
  const quiet = (p) => Promise.resolve(p).catch(() => null), lay = homeLayout(), wants = (id) => !lay.hidden.has(id), ov = S.ov || (S.ov = { y, m: mo, edit: false, shut: {} }), make = overviewMake(s, base, ov);
  const of = async (id) => (wants(id) ? [].concat(await quiet(make[id]())).filter((n) => n instanceof Node) : []), solo = (fn, ...a) => (typeof window[fn] === 'function' ? quiet(window[fn](...a)) : null);
  const look = wants('glance') ? quiet(firstLook()) : null;                               // 1.81.114 一眼四格, in the place of the one big number
  const [short, day, flow, cards, week, close, abroad, ...got] = await Promise.all([wants('reminders') ? quiet(shortBanner()) : null, quiet(api('GET', `/api/transactions?from=${today}&to=${today}&limit=100`)), quiet(api('GET', `/api/reports/breakdown?year=${y}&month=${mo}&group_by=category&max=30`)), quiet(cardsBanner()),
    weekCardWanted() ? quiet(weekCard(base)) : null, solo('closeCard'), typeof abroadTrip === 'function' && abroadTrip() ? solo('abroadCard') : null, ...['summary', 'budget', 'tiles', 'recent', 'review', 'nospend', 'networth', 'accounts', 'savings', 'events', 'goals', 'challenge'].map(of)]);
  const [sum, budget, tiles, recent, review, nospend, worth, accounts, savings, events, goals, challenge] = got;
  const warn = s.missing_rates.length ? h('div', { class: 'banner slim' }, h('span', null, `⚠ 缺少 ${s.missing_rates.join('、')} 的匯率，還沒算進總資產`), h('a', { class: 'btn sm', href: '#/settings/money' }, '去填匯率')) : null, more = (fn) => (typeof window[fn] === 'function' ? window[fn]() : null);
  const todo = [belowZeroBanner(), warn, ...(wants('reminders') ? [short, recurringBanner(), owedBanner(), inboxBanner(), cards, fxAlertBanner(), recurSuggestBanner(), recurAlertBanner(), more('phoneBackupBanner'), await quiet(more('phoneStorageBanner')), more('warrantyBanner'), more('abroadOverBanner')] : [])].filter((x) => x instanceof Node);
  view.append(h('div', { class: 'page-head dp-head' }, h('h1', null, '總覽', eyeButton('overview')), h('div', { class: 'head-btns' }, lookSwitch('overview'), h('button', { class: 'btn sm ghost home-edit-btn', type: 'button', title: '選擇總覽要顯示哪些區塊', onclick: () => openHomeLayoutDialog() }, '自訂首頁'))));
  if (S.st.notice) view.append(h('div', { class: 'banner' }, h('span', null, S.st.notice)));
  const todoPane = todo.length ? h('section', { class: 'section dp-pane dp-todo' }, h('h2', null, `待處理 ${todo.length} 件`), todo) : null;
  const go = todo.length ? h('button', { class: 'btn sm dp-go', type: 'button', onclick: () => deckGo('next') }, `待處理 ${todo.length} 件 ›`) : null, list = [];
  // a page: what stands on the left and what on the right (a phone: one after the other). Nothing on one side: the other has the whole width.
  const page = (id, name, left, right = []) => { const a = left.flat().filter((n) => n instanceof Node), b = right.flat().filter((n) => n instanceof Node); if (!a.length && !b.length) return; const cols = a.length && b.length ? [a, b] : [[...a, ...b]];
    list.push([id, name, h('div', { class: `dp-card dp-${id}` + (cols.length > 1 ? ' two' : '') }, cols.map((c) => h('div', { class: 'dp-col' }, c)))]); };
  const tank = waterCard(flow && flow.expense.groups, look && await look), tops = [more('startCard'), abroad, close, todayRow(), go];
  if (go && phone) tank.querySelector('.dp-foot').append(go);
  if (phone) { page('water', '水位', [tank]); page('month', '收支', [tops.filter((x) => x !== go), sum, budget]); } else page('water', '這個月', [tank], [tops, sum, budget]);
  page('tiles', '類別', [tiles]);
  page('day', '今天', [dayCard((day && day.items) || []), nospend], [week, review, recent]);
  page('money', '錢在哪', [worth, savings], [accounts]);
  page('next', '接下來', [todoPane, events], [goals.filter((g) => !g.classList.contains('goals-empty')), challenge]);
  if (flow) { const pane = h('section', { class: 'section dp-pane' }); page('flow', '流向', [pane]); drawFlow(pane, flow, null, {}); pane.append(h('div', { class: 'dp-foot' }, h('a', { class: 'btn sm', href: '#/reports', onclick: () => { deckFlow(); } }, '看每個月 ›'))); }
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
  sizeSoon([wrap, ...view.children, document.querySelector('.side')].filter(Boolean), fit);      // (a line over it that comes, goes or grows moves it)
  // …and what moves it without changing any size it can watch (a margin, a strip over the whole page that comes a moment later): looked at again for the first
  // ten seconds, and whenever the finger comes down. Nothing is written when the place is the same.
  { let n = 0; const again = () => { if (wrap.isConnected) fit(); if (++n < 40 && (wrap.isConnected || n < 8)) setTimeout(again, 250); }; setTimeout(again, 60); } wrap.addEventListener('pointerdown', fit, { passive: true });
  const turned = () => { if (wrap.isConnected) fit(); else removeEventListener('resize', turned); }; addEventListener('resize', turned);
}

// ------------------------------------------------------------------ 帳戶：錢包
// The accounts as cards in a wallet, each with its own colour, the names and balances in sight; a tap takes one out: its bill (a credit card), its last
// entries and what can be done with it come after it. A second tap puts it back.
// (1.81.113, 使用者的五家銀行都是同一種淡藍: a picture chosen for an account kept the automatic blue with it, which counted as a colour of its own)
const ownColor = (a) => (a.color && String(a.color).toUpperCase() !== String(autoAccountIcon(a).color).toUpperCase() ? a.color : '');
// 1.81.113: the line under the name — the part of a card that is in sight in the wallet: what is to be paid, else what a foreign balance is worth, else what this month did (filled in by viewWallet)
const walletSub = (a, base, due) => h('small', { class: 'wal-sub num' + (due && due.days_left <= 3 ? ' neg' : '') }, due ? `要繳 ${num(due.left, due.currency)}・${+due.due_date.slice(5, 7)}/${+due.due_date.slice(8)}` : a.currency !== base && a.base_value != null ? `約 ${num(a.base_value, base)}${ccyTail(base)}` : '');
function walletCard(a, base, due, i) {
  const l = accLook(a), own = ownColor(a) || groupColor(a.name, true, i),      // (every bank has the same blue until it is given a colour: told apart here — and once its picture is read, in the picture's own colour, tintCard)
    v = Number(a.balance), same = a.currency === base;
  return h('button', { type: 'button', class: 'wal-card', 'data-acc': a.id, 'aria-expanded': 'false', style: `--wc:${own}` },
    h('span', { class: 'wal-top' }, h('i', { class: 'wal-ic', 'aria-hidden': 'true' }, String(l.icon).startsWith('data:') ? h('img', { src: l.icon, alt: '' }) : l.icon), h('span', { class: 'wal-id' }, h('b', { class: 'wal-name' }, a.name), walletSub(a, base, due)), h('span', { class: 'wal-bal num' }, num(v, a.currency), h('small', null, ccyTail(a.currency)))),
    h('span', { class: 'wal-face', 'aria-hidden': 'true' }), h('span', { class: 'wal-low' }, h('span', { class: 'wal-what' }, a.pile ? (S.walStocks ? '點一下收起來' : '點一下看每一檔') : a.stock ? '股票' : v < 0 && !isHidden() ? '還沒還的' : '餘額'), h('span', { class: 'num' }, same ? '' : a.base_value == null ? '需要匯率' : `約 ${num(a.base_value, base)}${ccyTail(base)}`), due ? h('span', { class: 'wal-due' + (due.days_left <= 3 ? ' soon' : '') }, `要繳 ${num(due.left, due.currency)}・${+due.due_date.slice(5, 7)}/${+due.due_date.slice(8)}`) : null));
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
    h('div', { class: 'gl-rows' }, g.next.slice(0, 5).map((x) => h('div', null, h('span', { class: 'num muted' }, glDay(x.date)), h('span', null, x.name + (x.kind === 'card' ? '（帳單）' : '')), h('b', { class: 'num ' + (x.amount > 0 ? 'pos' : 'neg') }, signed(x.amount, c, x.amount > 0))))), g.next.length > 5 ? h('p', { class: 'hint' }, `還有 ${g.next.length - 5} 筆`) : null]
    : h('p', { class: 'hint' }, '沒有排定的扣款。房租、訂閱設成定期交易，信用卡設好結帳日，這裡就會先算給你看。'));
  const trend = pane('gl-trend', '最近 90 天', glanceLine(g.trend, 'pane'), h('div', { class: 'gl-ends' }, h('span', { class: 'num' }, num(g.trend[0], c)), h('span', { class: 'muted' }, '現在'), h('span', { class: 'num' }, num(g.trend[g.trend.length - 1], c))),
    h('div', { class: 'gl-month' }, h('span', null, '這個月進 ', h('b', { class: 'num pos' }, signed(g.in, c, true))), h('span', null, '出 ', h('b', { class: 'num neg' }, signed(g.out, c, false)))));
  const most = g.cats.length ? g.cats[0][1] : 1, where = g.cats.length ? pane('gl-cats', '花在哪裡（90 天）', h('div', { class: 'gl-bars' }, g.cats.map(([n, v]) => h('div', { style: `--p:${Math.round(v / most * 100)}%;--c:${catLook(n).color}` }, catChip(n, 'sm'), h('span', null, n), h('b', { class: 'num' }, `${Math.round(v / g.spent * 100)}%`))))) : null;
  return [next, trend, where].filter(Boolean);
}
// nothing taken out, on a wide window: where the money is, and which account runs short in the coming 30 days
function glanceAll(list, all, base) {
  const have = list.filter((a) => !a.stock && a.base_value > 0).sort((x, y) => y.base_value - x.base_value), sum = have.reduce((s, a) => s + a.base_value, 0), short = shortOnes(list, all);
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
  const more = h('div', { class: 'wal-more' }), box = h('div', { class: 'wal' }), cards = list.map((a, i) => { const el = walletCard(a, base, bills.find((c) => c.account_id === a.id && c.left > 0), i); el.onclick = () => (a.pile ? pile() : take(a.id)); if (fold && a.stock && !a.pile) el.classList.add('sub'); if (a.pile) { el.classList.add('pile'); el.setAttribute('aria-expanded', String(!!S.walStocks)); }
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
    more.replaceChildren(h('div', { class: 'wal-acts' }, a.stock ? null : h('button', { class: 'btn sm primary', type: 'button', onclick: () => openQuickAdd({ seed: { type: 'expense', account_id: a.id } }) }, '＋ 記一筆'), h('button', { class: 'btn sm', type: 'button', onclick: () => openAccountDialog(a) }, '編輯'),
      a.stock ? null : h('button', { class: 'btn sm', type: 'button', onclick: () => openCalibrateDialog(a) }, '校正'), h('button', { class: 'btn sm', type: 'button', onclick: () => { S.txf.account_id = String(a.id); S.txf.back = null; S.txf.limit = TX_PAGE; location.hash = '#/transactions'; } }, '全部交易 ›')), bill || '', h('div', { class: 'gl-grid' }, seen(id) ? glancePanels(a, seen(id)) : null, h('section', { class: 'section gl-pane gl-tx' }, h('div', { class: 'section-head' }, h('h2', null, '最近的交易')), tx)));
    const got = await api('GET', `/api/transactions?account_id=${id}&limit=10`).catch(() => null); if (S.walOut !== id || !box.isConnected) return;
    tx.replaceChildren(...(got && got.items.length ? got.items.map((t) => {
      const away = t.type === 'transfer' ? t.account_id === id : t.type === 'expense', sum = t.type === 'transfer' && !away && t.to_amount != null ? t.to_amount : t.amount, to = t.type === 'transfer' ? acct(away ? t.to_account_id : t.account_id) : null;
      return h('button', { type: 'button', class: 'dp-row', onclick: () => openTxDialog(t) }, t.type === 'expense' || t.type === 'income' ? catChip(t.category, 'sm') : typeChip(t.type), h('span', null, t.note || (to ? `${away ? '轉到' : '來自'} ${to.name}` : t.category) || '沒有備註', h('small', null, [`${+t.time.slice(5, 7)}/${+t.time.slice(8, 10)}`, t.note && t.category].filter(Boolean).join('・'))),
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
// The days run down the page as a river, as wide as what that day cost. What comes in stands on its left bank, what goes out on its right one (1.81.108, 使用者
// 2026-12-26 19:15「無法知道收入還是支出」: they stood together, told apart by one small ＋): where a thing is says what it is, and its figure says it again with a sign and
// the income／expense colour. Its area is its money. A transfer is neither — a thin line of words, no round thing. A tap opens the entry. The filters, the totals and
// 載入更多 are the page's own; ticking many at once is done in the ordinary look. `viewer`: the list is one account's — a transfer then comes in or goes out.
function riverList(items, days, viewer, older) {
  const flow = (t) => (t.type === 'income' ? 'in' : t.type === 'expense' ? (Number(t.amount) < 0 ? 'in' : 'out') : viewer && t.type === 'transfer' ? (String(t.account_id) === String(viewer) ? 'out' : 'in') : ''), size = (t) => Math.abs(dayWorth(t));
  const at = (list, part) => list[Math.floor(list.length * part)] || 1, down = (a, b) => b - a, groups = [], bubble = (t) => t.type === 'income' || t.type === 'expense';
  items.forEach((t) => { const d = String(t.time).slice(0, 10), g = groups[groups.length - 1]; if (g && g.d === d) g.items.push(t); else groups.push({ d, items: [t] }); });
  groups.forEach((g) => { const k = days.map[g.d], sum = (f) => g.items.filter((t) => bubble(t) && flow(t) === f).reduce((s, t) => s + size(t), 0); g.out = k ? Number(k.expense) || 0 : sum('out'); g.in = k ? Number(k.income) || 0 : sum('in'); });
  // (measured against the biggest but for the top few: one month's rent would make everything else a dot — and every other day the same thin line)
  const big = Math.max(1, at((items.some((t) => t.type === 'expense') ? items.filter((t) => t.type === 'expense') : items.filter(bubble)).map(size).sort(down), .03)), dear = Math.max(1, at(groups.map((g) => g.out).sort(down), .12)), phone = isPhone(), most = phone ? 78 : 92, least = phone ? 28 : 34;
  const hid = isHidden(), width = (g) => (hid ? 26 : 7 + 47 * Math.sqrt(Math.min(1, g.out / dear))),      // (hidden amounts: one river, one size of everything)
     now = ymd(new Date()), box = h('div', { class: `rv${typeof skinCalm === 'function' && skinCalm() ? ' pn-calm' : ''}`, role: 'list' });
  // 1.81.113 (使用者 2026-12-27 12:01「都可以再優化的更好」: a flat strip of blue): water the page's own background shows through, with a bank on either side and light running down it
  const water = (a, b, c) => { const edge = (q) => `M${30 + a * q} 0C${30 + a * q} 25 ${30 + b * q} 25 ${30 + b * q} 50S${30 + c * q} 75 ${30 + c * q} 100`, P = insSvg;
    return P('svg', { class: 'rv-w', viewBox: '0 0 60 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, P('path', { class: 'rv-body', d: `M${30 - a / 2} 0 C${30 - a / 2} 25 ${30 - b / 2} 25 ${30 - b / 2} 50 S${30 - c / 2} 75 ${30 - c / 2} 100 H${30 + c / 2} C${30 + c / 2} 75 ${30 + b / 2} 75 ${30 + b / 2} 50 S${30 + a / 2} 25 ${30 + a / 2} 0 Z` }), P('path', { class: 'rv-edge', d: edge(-.5) + edge(.5) }), P('path', { class: 'rv-run', d: edge(-.29) }), P('path', { class: 'rv-run b', d: edge(.13) }), P('path', { class: 'rv-run c', d: edge(.33) })); };
  const pic = (icon) => (String(icon).startsWith('data:') ? h('img', { src: icon, alt: '' }) : icon), figure = (t) => { const f = flow(t); return h('b', { class: 'num' + (f === 'in' ? ' pos' : f === 'out' ? ' neg' : '') }, `${isHidden() ? '' : f === 'in' ? '+' : f === 'out' ? '−' : ''}${num(Math.abs(t.amount), t.currency)}${ccyTail(t.currency)}`); };
  const mark = (t) => (t.settle_of ? '還款' : t.refund_of ? '退款' : t.advance === 'claim' ? '報帳' : t.advance ? '代墊' : '');
  const round = (t) => {
    const d = hid ? 46 : Math.round(least + (most - least) * Math.sqrt(Math.min(1, size(t) / big))), look = catLook(t.category), name = t.note || t.category || '沒有備註', m = mark(t);
    return h('button', { type: 'button', class: `rv-b ${flow(t)}`, style: `--d:${d}px;--c:${look.color}`, onclick: () => openTxDialog(t), title: name, 'aria-label': `${t.time.slice(0, 10)} ${flow(t) === 'in' ? '收入' : '支出'} ${name} ${num(Math.abs(t.amount), t.currency)}${m ? `，${m}` : ''}` },
      h('i', { 'aria-hidden': 'true' }, pic(look.icon)), h('span', { class: 'rv-t' }, h('span', { class: 'rv-n' }, name), figure(t), m ? h('em', null, m) : null, phone ? null : h('small', null, [t.note && t.category, t.account].filter(Boolean).join('・'))));
  };
  const line = (t) => h('button', { type: 'button', class: 'rv-move', onclick: () => openTxDialog(t), title: t.note || TYPE_LABEL[t.type] }, h('span', { 'aria-hidden': 'true' }, t.type === 'transfer' ? '⇄' : '⚖'), h('span', { class: 'rv-n' }, t.note || (t.type === 'transfer' ? '轉帳' : '調整')), figure(t));
  const rows = new Map(), strip = groups.length > 2 ? riverDays(groups, rows, now, flow, size, older) : null; if (strip) box.append(strip);
  // (one light across the water, for every piece of it: deep at the banks, bright in the middle)
  box.append(insSvg('svg', { class: 'rv-defs', width: 0, height: 0, 'aria-hidden': 'true' }, insSvg('defs', {}, insSvg('linearGradient', { id: 'rv-g' }, ...[[0, 'deep'], [.24, 'mid'], [.52, 'glint'], [.8, 'mid'], [1, 'deep']].map(([o, c]) => insSvg('stop', { offset: o, class: c }))))));
  box.append(h('div', { class: 'rv-key', 'aria-hidden': 'true' }, h('span', { class: 'pos' }, '← 收入'), h('span', { class: 'neg' }, '支出 →', phone ? null : h('small', null, '河越寬，那天花越多'))));
  groups.forEach((g, i) => {
    const w = width(g), up = i ? (width(groups[i - 1]) + w) / 2 : w, next = groups[i + 1] ? (width(groups[i + 1]) + w) / 2 : w, dt = new Date(`${g.d}T00:00`), gap = i ? Math.round((new Date(`${groups[i - 1].d}T00:00`) - dt) / 864e5) - 1 : 0, side = (f) => g.items.filter((t) => bubble(t) && flow(t) === f);
    if (gap > 0) box.append(h('div', { class: 'rv-gap' }, water(up, 6, up), h('small', null, `中間 ${gap} 天沒有`)));
    const moves = g.items.filter((t) => !bubble(t)), moved = (f) => moves.filter((t) => (flow(t) === 'in') === (f === 'in')).map(line);
    const row = h('div', { class: 'rv-day' + (g.d === now ? ' today' : '') + (i > 40 ? ' far' : ''), role: 'listitem', 'data-day': g.d }, water(up, w, next),
      h('div', { class: 'rv-in' }, h('div', { class: 'rv-date' }, h('span', null, h('b', null, g.d === now ? '今天' : `${dt.getMonth() + 1}/${dt.getDate()}`), h('small', null, `週${'日一二三四五六'[dt.getDay()]}`)), g.in > 0 ? h('span', { class: 'num pos' }, signed(Math.round(g.in), days.base, true)) : null, g.out > 0 ? h('span', { class: 'num neg' }, signed(Math.round(g.out), days.base, false)) : null), side('in').map(round), moved('in')),
      h('div', { class: 'rv-out' }, side('out').map(round), moved('out')));
    rows.set(g.d, row); box.append(row);
  });
  if (!items.length) box.append(h('div', { class: 'empty' }, '沒有符合的交易。'));
  else if (typeof IntersectionObserver === 'function') {
    // the light runs only on the days in sight; the day right under the line of days is the one marked on it
    const seen = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('live', e.isIntersecting)), { rootMargin: '60px 0px' }); rows.forEach((el) => seen.observe(el));
    if (strip) {
      const list = [...rows]; let raf = 0; const look = () => { raf = 0; if (!box.isConnected) { removeEventListener('scroll', on); return; } const edge = strip.getBoundingClientRect().bottom + 30; let a = 0, b = list.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (list[m][1].getBoundingClientRect().top <= edge) a = m; else b = m - 1; } strip.rvMark(list[a][0]); }, on = () => { if (!raf) raf = requestAnimationFrame(look); };
      requestAnimationFrame(() => { look(); if (box.isConnected) addEventListener('scroll', on, { passive: true }); });
    }
  }
  return box;
}
// 1.81.113: the days of the list in one line over it, oldest to newest — the weekday, the date and a dot for each of the day's biggest categories (the dots are the reference 使用者 sent on 2026-12-27 12:26); a tap goes to that day,
// and it stays at the top of the screen while the river goes by, with the day in sight marked on it.
function riverDays(groups, rows, now, flow, size, older) {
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
    const b = h('button', { type: 'button', class: 'rv-d' + (g.d === now ? ' now' : ''), 'data-day': g.d, 'aria-pressed': 'false', 'aria-label': `${dt.getMonth() + 1} 月 ${dt.getDate()} 日 週${'日一二三四五六'[dt.getDay()]}`, onclick: () => { const el = rows.get(g.d); if (el) go(el); } },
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
