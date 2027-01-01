'use strict';
/* 1.81.62 (使用者 2026-12-18 18:43「全部都做，軟體盡量輕一點」) — 分析：儲蓄率、緊急預備金、未來 3 個月的預估（總覽的「儲蓄率與預備金」卡片），
   報表的「現金流」（收入流到哪些類別、存下多少）。Read only when one of them is shown (needScript in app.js); the numbers come from
   /api/insights (app/insights.py) and /api/reports/breakdown. Plain SVG, no charting library. Uses helpers from app.js at run time. */

const INS_SVG = 'http://www.w3.org/2000/svg';
const insEl = (tag, attrs = {}, ...kids) => {
  const e = document.createElementNS(INS_SVG, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, String(v));
  kids.forEach((k) => { if (k != null) e.append(k); });
  return e;
};
const insPct = (v) => (v == null ? '—' : `${v > 0 ? '' : ''}${v.toFixed(v >= 10 || v <= -10 ? 0 : 1)}%`);
const insMonth = (ym) => `${+ym.slice(5, 7)} 月`;

// ------------------------------------------------------------------ 儲蓄率與預備金（總覽）
async function insightsCard(base) {
  let d;
  try { d = await api('GET', '/api/insights'); } catch { return null; }
  const sv = d.savings, months = sv.months, now = months[months.length - 1], last = months[months.length - 2];
  const goal = sv.goal;
  const tone = (r) => (r == null ? '' : goal != null ? (r >= goal ? 'pos' : 'neg') : r >= 0 ? 'pos' : 'neg');
  const ahead = d.ahead.months, short = ahead.find((m) => m.short);
  const em = d.emergency;
  const fold = h('details', { class: 'ins-ahead' },
    h('summary', null, '未來 3 個月的月底，現金與銀行大約剩'),
    h('ul', { class: 'ins-ahead-list' }, ahead.map((m) => h('li', { class: m.short ? 'short' : null },
      h('span', null, `${insMonth(m.ym)}底`), h('b', { class: 'num ' + (m.short ? 'neg' : '') }, `${num(m.end, base)}${ccyTail(base)}`),
      h('small', { class: 'muted' }, [m.income ? `定期進帳 +${num(m.income, base)}` : '', m.recurring ? `定期支出 −${num(m.recurring, base)}` : '', m.usual ? `平常花 −${num(m.usual, base)}` : ''].filter(Boolean).join('　'))))),
    h('p', { class: 'hint' }, `從現金與銀行 ${num(d.ahead.cash, base)}`, d.ahead.cards ? `，先扣信用卡現在欠的 ${num(d.ahead.cards, base)}` : '',
      `，再加減定期交易，和不是定期的平常花費（過去 6 個月的中位數扣掉定期支出，一個月約 ${num(Math.round(d.ahead.variable), base)}）。只是估計。`));
  if (typeof summaryTap === 'function') summaryTap(fold);
  return h('section', { class: 'section ins-card' },
    h('div', { class: 'section-head' }, h('h2', null, '儲蓄率與預備金'),
      h('button', { class: 'btn sm ghost', type: 'button', onclick: () => insGoalDialog(goal) }, goal != null ? `目標 ${goal}%` : '設定目標')),
    h('div', { class: 'ins-rates' },
      h('div', { class: 'ins-rate' }, h('span', { class: 'label muted' }, '本月到目前'), h('b', { class: 'num ' + tone(now.rate) }, insPct(now.rate)),
        h('small', { class: 'muted' }, now.income ? `存下 ${num(now.saved, base)}` : '還沒有收入')),
      h('div', { class: 'ins-rate' }, h('span', { class: 'label muted' }, '上個月'), h('b', { class: 'num ' + tone(last && last.rate) }, insPct(last && last.rate)),
        h('small', { class: 'muted' }, last && last.income ? `存下 ${num(last.saved, base)}` : '—')),
      h('div', { class: 'ins-rate' }, h('span', { class: 'label muted' }, '近 12 個月'), h('b', { class: 'num ' + tone(sv.rate12) }, insPct(sv.rate12)),
        h('small', { class: 'muted' }, goal != null ? `目標 ${goal}%` : '收入存下的比例'))),
    insBars(months, goal),
    h('p', { class: 'ins-em' }, em.months == null ? '還沒有足夠的支出紀錄，算不出預備金夠用幾個月。'
      : ['預備金：現金與銀行夠付 ', h('b', { class: 'num ' + (em.months < 3 ? 'neg' : em.months >= 6 ? 'pos' : '') }, `${em.months} 個月`), `的平常支出（平常一個月約 ${num(Math.round(em.usual), base)}${ccyTail(base)}）。`,
        em.months < 3 ? h('span', { class: 'muted' }, '一般建議至少 3～6 個月。') : null]),
    short ? h('p', { class: 'ins-warn', role: 'note' }, `照現在的定期交易和平常花費，${insMonth(short.ym)}底現金與銀行可能會不夠（約 ${num(Math.round(short.end), base)}${ccyTail(base)}）。`) : null,
    fold,
    d.missing_rates.length ? h('p', { class: 'hint' }, `缺 ${d.missing_rates.join('、')} 的匯率，那些帳戶沒有算進去。`) : null);
}
// the last 13 months' rates as small bars (the month that is not over is lighter); the goal as a dashed line
function insBars(months, goal) {
  const W = 260, H = 64, pad = 2, n = months.length, bw = (W - pad * 2) / n;
  const vals = months.map((m) => (m.rate == null ? 0 : Math.max(-100, Math.min(100, m.rate))));
  const top = Math.max(goal || 0, 10, ...vals), bot = Math.min(0, ...vals);
  const y = (v) => pad + (top - v) / (top - bot || 1) * (H - pad * 2);
  const svg = insEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ins-bars', role: 'img', preserveAspectRatio: 'none',
    'aria-label': '每月儲蓄率：' + months.map((m) => `${insMonth(m.ym)} ${insPct(m.rate)}`).join('、') });
  svg.append(insEl('line', { x1: 0, x2: W, y1: y(0), y2: y(0), class: 'ins-zero' }));
  months.forEach((m, i) => {
    const v = vals[i], y0 = y(Math.max(0, v)), y1 = y(Math.min(0, v));
    svg.append(insEl('rect', { x: pad + i * bw + bw * 0.15, width: bw * 0.7, y: y0, height: Math.max(1, y1 - y0),
      class: 'ins-bar ' + (v < 0 ? 'neg' : 'pos') + (i === n - 1 ? ' now' : '') }, insEl('title', {}, `${m.ym}：${insPct(m.rate)}`)));
  });
  if (goal != null) svg.append(insEl('line', { x1: 0, x2: W, y1: y(goal), y2: y(goal), class: 'ins-goal' }));
  return h('div', { class: 'ins-bars-box' }, svg, h('div', { class: 'ins-bars-axis muted' }, h('span', null, insMonth(months[0].ym)), h('span', null, '本月')));
}
function insGoalDialog(goal) {
  const box = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, name: 'savings-goal', value: goal != null ? String(goal) : '20', 'aria-label': '每月存下收入的幾 %' });
  openDialog({ title: '儲蓄率目標',
    body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('label', { class: 'field' }, h('span', null, '每個月想存下收入的幾 %（1～90）'), box),
      h('p', { class: 'hint', style: 'margin:0' }, '儲蓄率 =（收入 − 支出）÷ 收入。達到目標的月份是綠色，沒達到是紅色。')),
    extraFoot: goal != null ? h('button', { class: 'btn', type: 'button', style: 'margin-right:auto', onclick: async (e) => { e.target.closest('dialog').close(); await api('PUT', '/api/settings', { savings_goal: null }); S.st.prefs.savings_goal = null; renderRoute(); } }, '不設目標') : null,
    primary: { label: '儲存', run: async () => {
      const v = Math.round(Number(box.value));
      if (!(v >= 1 && v <= 90)) throw new Error('請填 1～90');
      await api('PUT', '/api/settings', { savings_goal: v }); S.st.prefs.savings_goal = v; renderRoute();
    } } });
}

// ------------------------------------------------------------------ 現金流（報表）
// The income of the period on the left (by category), flowing into one bar in the middle, out to the spending on the right (by category) and
// 存下來 (or, when more went out than came in, 動用存款 joins on the left). Each band is as thick as its money.
// 1.81.103 (使用者 2026-12-26 14:11「可以優化一下嗎」): every node has a place of its own as high as its words, so no name is pushed away from its band
// and no line has to lead back; bands under 4 % are one 「其他 N 類」 until it is tapped; spending wears its categories' own colours; a tap lights one band
// up and says it in words (against the same days before), its button opens the entries; what was saved stands on top.
// `opts.before` (a promise): the same span before it, {vs, d} — the page does not wait for it.
// 1.81.104 (使用者 2026-12-26 14:20 選的 1、2): `opts.months` (a promise of /api/reports/flow-months) puts a slider of the last months over it: the bands
// change from one month into the next while it moves (one scale for all months, so more money is a thicker band), and where it stops is the month
// the report shows (`opts.onMonth`). A lit category can be tried out with less: 「如果少花 20%」 makes its band thinner and 存下來 thicker, and says
// what a year of that is, and what it does to a goal — nothing is written anywhere.
// 1.81.108 (使用者 2026-12-26 19:20「處理方式很好 編排我也很喜歡 有更多想法嗎 也同樣完善一下」): every category in the colour and with the picture it has everywhere else; what is over
// its budget is red; ▲▼ against the days before stands by each name; and a lit one goes on: into its biggest entries, 存下來 into 買股票 and what stayed.
const FLOW_SMALL = 0.04, FLOW_SEEN = new Set();
const flowGood = (gs) => gs.filter((g) => g.total > 0), flowSum = (gs) => gs.reduce((s, g) => s + g.total, 0);
function drawFlow(out, d, onPick, opts = {}) {
  const base = d.base, pct = (v, of) => (of ? Math.round(v / of * 100) : 0), tail = ccyTail(base), phone = typeof isPhone === 'function' && isPhone();
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = h('div', { class: 'chart-box flow-box' }), title = h('span', { class: 'total' });
  box.append(h('h2', null, '錢從哪裡來、到哪裡去', title)); if (opts.byAccount) box.append(flowBySwitch('', opts.byAccount)); out.append(box);
  let inc = flowGood(d.income.groups), exp = flowGood(d.expense.groups), ym = d.month ? `${d.year}-${String(d.month).padStart(2, '0')}` : '';
  let open = false, picked = '', prev = null, twigs = null, asked = 0, wide = 0, months = null, slid = 0, goals = null;
  const cuts = new Map();                                              // 'e' + category -> how many % less (only tried out, here)
  const colors = new Map(); const color = (g) => { if (!colors.has(g.label)) colors.set(g.label, g.label === '轉帳' || g.label === '其他' ? groupColor(g.label, true, colors.size) : catLook(g.label).color); return colors.get(g.label); };
  const nowYm = (() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`; })(), budOf = (l) => (ym === nowYm ? ((S.st.summary && S.st.summary.budgets) || []).find((b) => b.category === l && b.ratio > 1) : null);
  // against the same days before: +12 (%), null when there is nothing to say (new, the same within 5 %, or not known yet)
  const moved = (n) => { if (!prev || !n.g) return null; const w = (prev.d[n.kind].groups.find((g) => g.label === n.g.label) || { total: 0 }).total, p = w ? Math.round((n.g.total - w) / w * 100) : 0; return Math.abs(p) >= 5 ? p : null; };
  const empty = h('div', { class: 'empty', hidden: true }, '這段期間沒有收入或支出。'), head = h('div', { class: 'flow-top' }), wrap = h('div', { class: 'flow-wrap' });
  const info = h('div', { class: 'flow-info', 'aria-live': 'polite' }), tryBox = h('div', { class: 'flow-try', hidden: true }), time = h('div', { class: 'flow-time no-page-swipe', hidden: true });
  const fold = h('button', { class: 'btn sm ghost flow-fold', type: 'button', hidden: true, onclick: () => { open = false; picked = ''; all(); } }, '收合小類別');
  box.append(empty, head, time, wrap, fold, info, tryBox);              // (the slider over the picture: the picture's height changes with the month, the thumb must not move from under the finger)

  const less = (g) => { const c = cuts.get('e' + g.label); return c ? Math.round(g.total * (1 - c / 100)) : g.total; };
  const nodesOf = (list, kind) => list.map((g) => ({ key: kind[0] + g.label, label: g.label, v: kind === 'expense' ? less(g) : g.total, kind, g, color: kind === 'expense' ? color(g) : null }));
  const lean = (list, unit, total) => {
    const few = open ? [] : list.filter((n) => n.g.total / total < FLOW_SMALL && n.key !== picked);
    return few.length < 2 ? [...list] : [...list.filter((n) => !few.includes(n)), { key: 'more' + few[0].kind, label: `其他 ${few.length} ${unit}`, v: few.reduce((s, n) => s + n.v, 0), kind: few[0].kind, more: true }];
  };
  const closing = (left, right, tin, tout) => { if (tin > tout) right.push({ key: 'saved', label: '存下來', v: tin - tout, kind: 'saved' }); else if (tout > tin) left.push({ key: 'draw', label: '動用存款', v: tout - tin, kind: 'draw' }); };
  // what the picture shows when it stands still: the biggest first, the small ones as one
  const still = () => {
    const tin = flowSum(inc), tout = flowSum(exp), total = Math.max(tin, tout), left = lean(nodesOf(inc, 'income'), '項', total), right = lean(nodesOf(exp, 'expense'), '類', total);
    closing(left, right, tin, right.reduce((s, n) => s + n.v, 0));
    return { left, right };
  };
  // …and between two months: every category keeps its place, its money is somewhere between the two
  const order = { income: [], expense: [] };
  const between = (at) => {
    const a = months[Math.floor(at)], b = months[Math.min(months.length - 1, Math.ceil(at))], t = at - Math.floor(at);
    const side = (kind) => {
      const of = (m, l) => (m[kind].find((g) => g.label === l) || { total: 0 }).total, rest = (m) => flowSum(m[kind].filter((g) => !order[kind].includes(g.label)));
      const mix = (x, y) => x + (y - x) * t, list = order[kind].map((l) => ({ key: kind[0] + l, label: l, v: mix(of(a, l), of(b, l)), kind, color: kind === 'expense' ? color({ label: l }) : null }));
      const r = mix(rest(a), rest(b)); if (r > 0) list.push({ key: 'more' + kind, label: kind === 'income' ? '其他收入' : '其他', v: r, kind, more: true });
      return list;
    };
    const left = side('income'), right = side('expense'), sum = (l) => l.reduce((s, n) => s + n.v, 0), tin = sum(left), tout = sum(right);
    closing(left, right, tin, tout);
    const top = Math.max(tin, tout) || 1; [...left, ...right].forEach((n) => { n.fade = Math.min(1, n.v / (top * .012)); });
    return { left: left.filter((n) => n.v > 0), right: right.filter((n) => n.v > 0) };
  };

  // what 存下來 went into: the net of what was put into the stock accounts this month (/api/reports/flow-months), never more than what was saved
  const invested = (saved) => { const m = months && months.find((x) => x.ym === ym); return m && saved > 0 && m.invested > 0 ? Math.min(saved, m.invested) : 0; };
  const roomy = () => !phone && (wide || wrap.clientWidth) >= 860;
  // the branches of the lit one: its biggest entries (the same words are one), the rest together
  const branch = () => {
    const mine = ++asked, key = picked; twigs = null; if (!key || key.startsWith('more')) return;
    if (key === 'saved') { const s = flowSum(inc) - exp.reduce((a, g) => a + less(g), 0), st = invested(s); if (st) twigs = { key, color: 'var(--brass)', list: [{ label: '買股票', v: st }, ...(s - st > 0 ? [{ label: '留在帳戶', v: s - st }] : [])] }; return; }
    const kind = key[0] === 'i' ? 'income' : 'expense', g = (kind === 'income' ? inc : exp).find((x) => x.label === key.slice(1)); if (!g || g.count < 2) return;
    const [y, m] = ym ? ym.split('-') : [d.year, d.month], q = new URLSearchParams({ year: y, group_by: 'category', kind, label: g.label }); if (m) q.set('month', +m); if (d.start) { q.set('from', d.start); q.set('to', d.end); } if (rpSp()) q.set('spread', '1'); (g.members || []).forEach((x) => q.append('member', x));
    api('GET', `/api/reports/detail?${q}`).then((r) => {
      if (mine !== asked || picked !== key || !box.isConnected) return;
      const by = new Map(); r.items.forEach((t) => { if (t.currency !== base) return; const l = t.note || (t.category !== g.label ? t.category : '') || '沒有備註'; by.set(l, (by.get(l) || 0) + Number(t.amount)); });
      const top = [...by].map(([label, v]) => ({ label, v })).filter((t) => t.v > 0).sort((a, b) => b.v - a.v), keep = top.slice(0, top.length > 5 ? 4 : 5), rest = Math.round((r.total - keep.reduce((s, t) => s + t.v, 0)) * 100) / 100;
      if (rest > 0) keep.push({ label: `其他 ${Math.max(1, r.count - keep.length)} 筆`, v: rest }); if (keep.length < 2) return;
      twigs = { key, color: kind === 'expense' ? color(g) : 'var(--income)', list: keep }; paint(); words();
    }, () => {});
  };
  const words = () => {
    const tin = flowSum(inc), was = flowSum(exp), tout = exp.reduce((s, g) => s + less(g), 0), saved = tin - tout, trying = cuts.size > 0;
    title.textContent = `收入 ${num(tin, base)}　支出 ${num(was, base)}${tail}`;
    empty.hidden = !!(tin || was); head.hidden = wrap.hidden = info.hidden = !(tin || was);
    if (!(tin || was)) { fold.hidden = tryBox.hidden = true; return; }
    const pill = trying ? h('span', { class: 'w-pill pos flow-vs' }, `試算：多存 ${num(was - tout, base)}`) : vsPill(tin - was);
    head.replaceChildren(h('span', { class: 'flow-top-l' }, saved >= 0 ? '存下來' : '動用存款'), h('b', { class: 'num ' + (saved >= 0 ? 'pos' : 'neg') }, num(Math.abs(saved), base)),
      h('span', { class: 'flow-top-s' }, saved >= 0 ? `收入的 ${pct(saved, tin)}%` : tin ? `支出是收入的 ${pct(tout, tin)}%` : '這段期間沒有收入'), pill || '');
    fold.hidden = !open;
    const stocks = invested(saved);
    const n = picked && [...nodesOf(inc, 'income'), ...nodesOf(exp, 'expense'), { key: 'saved', label: '存下來', v: saved, kind: 'saved' }].find((x) => x.key === picked);
    if (!n || (n.kind === 'saved' && saved <= 0)) {
      info.replaceChildren(h('p', { class: 'hint' }, saved >= 0 ? `收入的 ${pct(saved, tin)}% 存下來${stocks ? `，其中 ${num(stocks, base)} 買了股票` : ''}。` : `支出比收入多 ${num(-saved, base)}${tail}，從存款補上。`, onPick ? '點一條看它的細節。' : ''));
    } else {
      const of = n.kind === 'expense' ? ['支出', was] : ['收入', tin || was], v = n.g ? n.g.total : n.v, bits = [h('b', null, n.label), h('span', { class: 'num' }, `${num(v, base)}${tail}`), h('span', null, `${of[0]}的 ${pct(v, of[1])}%`)];
      if (prev && n.g) {
        const w = (prev.d[n.kind].groups.find((g) => g.label === n.g.label) || { total: 0 }).total, diff = n.g.total - w;
        bits.push(h('span', { class: 'flow-diff ' + (!diff ? '' : (diff > 0) === (n.kind === 'income') ? 'pos' : 'neg') }, !w ? `${prev.vs}沒有` : !diff ? `和${prev.vs}一樣` : `比${prev.vs}${diff > 0 ? '多' : '少'} ${num(Math.abs(diff), base)}`));
      }
      const bud = n.kind === 'expense' && budOf(n.label); if (bud) bits.push(h('span', { class: 'flow-diff neg' }, `超過預算 ${num(bud.spent - bud.limit, base)}`));
      info.replaceChildren(h('div', { class: 'flow-say' }, bits), n.g && onPick ? h('button', { class: 'btn sm flow-go', type: 'button', onclick: () => onPick(n.g, n.kind) }, n.g.count ? `看這 ${n.g.count} 筆 ›` : '看那些交易 ›') : '', twigs && twigs.key === n.key && !roomy() ? h('div', { class: 'flow-twigs' }, twigs.list.map((t) => h('div', { style: `--p:${Math.round(t.v / twigs.list[0].v * 100)}%;--c:${twigs.color}` }, h('span', null, t.label), h('b', { class: 'num' }, num(t.v, base))))) : '');
    }
    trial(n && n.kind === 'expense' ? n : null);
  };
  // while the months go by: the figures on top go with the picture, the words below wait until it stops
  const passing = (frame) => {
    const of = (l, not) => Math.round(l.reduce((s, n) => s + (n.kind === not ? 0 : n.v), 0)), tin = of(frame.left, 'draw'), tout = of(frame.right, 'saved'), saved = tin - tout;
    title.textContent = `收入 ${num(tin, base)}　支出 ${num(tout, base)}${tail}`; empty.hidden = true; head.hidden = wrap.hidden = info.hidden = false; tryBox.hidden = fold.hidden = true;
    head.replaceChildren(h('span', { class: 'flow-top-l' }, saved >= 0 ? '存下來' : '動用存款'), h('b', { class: 'num ' + (saved >= 0 ? 'pos' : 'neg') }, num(Math.abs(saved), base)), h('span', { class: 'flow-top-s' }, tin ? `收入的 ${pct(Math.abs(saved), tin)}%` : ''),
      h('span', { class: 'w-pill flow-vs', style: 'visibility:hidden', 'aria-hidden': 'true' }, '▲ 比上月同期多 00,000'));      // (its line stays taken)
    info.replaceChildren(h('p', { class: 'hint' }, '放開就停在那個月。'));
  };
  const vsPill = (saved) => {
    if (!prev) return null;
    const pi = flowGood(prev.d.income.groups), pe = flowGood(prev.d.expense.groups), was = flowSum(pi) - flowSum(pe);
    if (!(pi.length || pe.length) || saved === was) return null;
    return h('span', { class: 'w-pill flow-vs ' + (saved > was ? 'pos' : 'neg') }, `${saved > was ? '▲' : '▼'} 比${prev.vs}${saved > was ? '多' : '少'} ${num(Math.abs(saved - was), base)}`);
  };

  // ---- 如果少花一點
  // a year of it is worked out from what the category usually takes: the mean of up to three whole months before this one (else the month shown)
  const usual = (label) => {
    const now = new Date(), cur = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`, whole = (months || []).filter((m) => m.ym < cur && (m.income.length || m.expense.length)).slice(-3);
    if (!whole.length) return { v: (exp.find((g) => g.label === label) || { total: 0 }).total, n: 0 };
    return { v: whole.reduce((s, m) => s + (m.expense.find((g) => g.label === label) || { total: 0 }).total, 0) / whole.length, n: whole.length };
  };
  const trial = (n) => {
    if (!ym || (!n && !cuts.size)) { tryBox.hidden = true; return; }
    const held = tryBox.querySelector('input'); tryBox.hidden = false;
    if (n && !(held && held.dataset.key === n.key)) {
      const now = h('b', { class: 'num' }), bar = h('input', { type: 'range', min: 0, max: 50, step: 5, value: cuts.get(n.key) || 0, 'data-key': n.key, 'aria-label': `如果${n.label}少花幾 %`,
        oninput: (e) => { const v = +e.target.value; if (v) cuts.set(n.key, v); else cuts.delete(n.key); now.textContent = v ? `${v}%` : '不變'; if (goals === null) needGoals(); paint(); words(); } });
      now.textContent = cuts.get(n.key) ? `${cuts.get(n.key)}%` : '不變';
      tryBox.replaceChildren(h('label', { class: 'flow-try-row' }, h('span', null, `如果「${n.label}」少花`), bar, now), h('p', { class: 'hint flow-try-say' }));
    } else if (!n) tryBox.replaceChildren(h('p', { class: 'hint flow-try-say' }));
    const say = tryBox.querySelector('.flow-try-say');
    if (!cuts.size) { say.replaceChildren('往右拉，看看會多存多少。只是試算，不會改到你的帳。'); return; }
    let month = 0, k = 0; cuts.forEach((c, key) => { const u = usual(key.slice(1)); month += u.v * c / 100; k = Math.max(k, u.n); });
    const names = [...cuts].map(([key, c]) => `${key.slice(1)} −${c}%`).join('、'), g = goalSooner(month);
    say.replaceChildren(h('span', null, `${names}：照${k ? (k > 1 ? `最近 ${k} 個月的平均` : '上個月') : '這個月'}算，一年大約多存 `, h('b', { class: 'num pos' }, `${num(Math.round(month * 12), base)}${tail}`), '。', g || ''),
      month >= 1 ? h('button', { class: 'btn sm flow-future', type: 'button', onclick: () => { S.futureAdd = { name: `省下來的（${[...cuts.keys()].map((x) => x.slice(1)).join('、')}）`.slice(0, 20), monthly: month }; location.hash = '#/invest/future'; } }, '拿去投資會變多少 ›') : '',
      h('button', { class: 'btn sm ghost flow-undo', type: 'button', onclick: () => { cuts.clear(); tryBox.replaceChildren(); paint(); words(); } }, '還原'));
  };
  const needGoals = () => { goals = []; api('GET', '/api/goals').then((r) => { goals = r.goals || []; words(); }, () => {}); };
  const goalSooner = (month) => {
    const g = (goals || []).filter((x) => x.status !== 'done' && x.status !== 'bought' && x.currency === base && x.left > 0 && x.pace_month > 0).sort((a, b) => a.left / a.pace_month - b.left / b.pace_month)[0];
    if (!g || !month) return '';
    const sooner = g.left / g.pace_month - g.left / (g.pace_month + month);
    return sooner >= .5 ? `都存進「${g.name}」，大約提早 ${Math.round(sooner) || 1} 個月達成。` : '';
  };

  // ---- the picture. frame: {left, right} of {key, label, v, kind, color, more, fade}
  const paint = (run = false, frame = null) => {
    const { left, right } = frame || still(), sum = (l) => l.reduce((s, n) => s + n.v, 0), total = Math.max(sum(left), sum(right)); if (!total) return;
    const W = Math.max(280, wide = Math.round(wrap.clientWidth || (phone ? 330 : 720))), colW = phone ? 10 : 14, slot0 = phone ? 34 : 36, gap = 6, M = phone ? 270 : 320, scale = M / (slid || total);
    const slot = (n) => slot0 * (n.fade == null ? 1 : Math.min(1, n.fade * 1.2)), high = (list) => list.reduce((s, n) => s + Math.max(slot(n), n.v * scale) + gap, -gap);
    const H = Math.ceil(Math.max(high(left), high(right), slid ? M * .9 : 0)) + 8, lx = phone ? 0 : 150, tw = twigs && twigs.key === picked && !frame && roomy() ? twigs : null, rx = W - (phone ? 108 : 190) - colW - (tw ? 250 : 0), mx = Math.round((lx + rx) * (phone ? .52 : .5)), mH = total * scale, mY = (H - mH) / 2;
    const place = (list, x) => { let y = (H - high(list)) / 2; return list.map((n) => { const hgt = Math.max(n.fade < 1 ? .5 : 2, n.v * scale), room = Math.max(slot(n), hgt), o = { ...n, x, y: y + (room - hgt) / 2, h: hgt, ty: y + room / 2 }; y += room + gap; return o; }); };
    const L = place(left, lx), R = place(right, rx), tint = (el, n) => { if (n.color) el.style.setProperty('--fc', n.color); return el; };
    const svg = insEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'flow-svg' + (run ? ' run' : '') + (picked && !frame ? ' picked' : ''), role: 'group',
      'aria-label': `收入 ${left.map((n) => `${n.label} ${num(n.v, base)}`).join('、')}；支出 ${right.map((n) => `${n.label} ${num(n.v, base)}`).join('、')}` });
    const tap = (n) => { if (frame) return; if (n.more) { open = true; picked = ''; } else picked = picked === n.key ? '' : n.key; branch(); const had = document.activeElement && wrap.contains(document.activeElement); all(); const to = wrap.querySelector(`.flow-node[data-key="${CSS.escape(n.key)}"]`); if (had && to) to.focus({ preventScroll: true }); };
    const band = (n, x0, y0, x1, y1) => { const c = (x0 + x1) / 2, b = tint(insEl('path', { class: `flow-band ${n.kind}${n.key === picked ? ' on' : ''}`, d: `M${x0},${y0} C${c},${y0} ${c},${y1} ${x1},${y1} L${x1},${y1 + n.h} C${c},${y1 + n.h} ${c},${y0 + n.h} ${x0},${y0 + n.h} Z` }), n); b.addEventListener('click', () => tap(n)); svg.append(b); };
    let at = mY; L.forEach((n) => { band(n, n.x + colW, n.y, mx, at); at += n.v * scale; });
    at = mY; R.forEach((n) => { band(n, mx + colW, at, n.x, n.y); at += n.v * scale; });
    svg.append(insEl('rect', { x: mx, y: mY, width: colW, height: mH, rx: 3, class: 'flow-mid' }));
    if (tw) {                                                                             // the lit one goes on to the right, under its own words, and each branch ends at its name
      const n = R.concat(L).find((x) => x.key === picked);
      if (n && R.includes(n)) {
        const sum1 = tw.list.reduce((s, t) => s + t.v, 0) || 1, row = 38, bx = W - 170, all2 = tw.list.length * row; let y = Math.min(Math.max(0, n.ty - all2 / 2), Math.max(0, H - all2)), from = n.y;
        tw.list.forEach((t) => { const hh = Math.max(1.5, t.v / sum1 * n.h), y1 = y + row / 2 - hh / 2, x0 = n.x + colW, c = (x0 + bx) / 2, g = insEl('g', { class: 'flow-twig' }); g.style.setProperty('--fc', tw.color);
          g.append(insEl('path', { d: `M${x0},${from} C${c},${from} ${c},${y1} ${bx},${y1} L${bx},${y1 + hh} C${c},${y1 + hh} ${c},${from + hh} ${x0},${from + hh} Z` }), insEl('rect', { x: bx, y: y1, width: 6, height: hh, rx: Math.min(3, hh / 2) }),
            insEl('text', { x: bx + 13, y: y + row / 2 - 2, class: 'flow-name' }, flowFit(t.label, 152)), insEl('text', { x: bx + 13, y: y + row / 2 + 13, class: 'flow-val' }, `${num(t.v, base)}・${pct(t.v, sum1)}%`)); svg.append(g); from += hh; y += row; });
      }
    }
    const node = (n, side) => {
      const g = tint(insEl('g', { class: `flow-node tap ${n.kind}${n.key === picked ? ' on' : ''}${n.more ? ' more' : ''}`, 'data-key': n.key, tabindex: 0, role: 'button', 'aria-label': `${n.label} ${num(n.v, base)}，${pct(n.v, total)}%${n.more ? '，展開' : ''}` }), n);
      if (n.fade < 1) g.style.opacity = Math.max(0, (n.fade - .5) * 2).toFixed(2);      // (its words are gone before its place is too low for them)
      const inside = side === 'L' && phone, tx = side === 'R' || inside ? n.x + colW + 7 : n.x - 7, anchor = side === 'L' && !inside ? 'end' : 'start', bud = n.kind === 'expense' && !frame && budOf(n.label), go = frame ? null : moved(n), good = go != null && (go > 0) === (n.kind === 'income');
      const pic = !phone && n.g && !n.more && n.g.label !== '轉帳' ? catLook(n.label).icon : '', src = pic && (isPicture(pic) ? pic : EMOJI_FILE.get(stripVS(pic)) ? `static/emoji/${EMOJI_FILE.get(stripVS(pic))}.svg` : ''), px = src ? 24 : 0, sx = side === 'R' ? px : -px;
      // (there is a hundred pixels beside the bars on a phone, a hundred and sixty on a computer: with the arrow and 超支 after the amount the last word was cut in half, 1.81.112: it stands after the name)
      const over = !bud ? '' : phone ? '超支' : '超過預算', room = side === 'R' ? (tw ? n.x + 190 : W) - tx - px : inside ? mx - tx - 4 : n.x - 7 - px, name = insEl('text', { x: tx + sx, y: n.ty - 2, 'text-anchor': anchor, class: 'flow-name' }, flowFit(n.label + (n.more && !frame ? ' ›' : ''), room - (over ? flowWide(over, 12) + 6 : 0)));
      if (over) name.append(insEl('tspan', { dx: 5, class: 'bad' }, over));
      g.append(insEl('rect', { x: side === 'R' ? n.x : 0, y: n.ty - slot0 / 2, width: side === 'R' ? W - n.x : inside ? mx : n.x + colW, height: slot0, class: 'flow-hit' }),
        insEl('rect', { x: n.x, y: n.y, width: colW, height: n.h, rx: Math.min(3, n.h / 2), class: 'flow-bar' }), ...(bud ? [insEl('rect', { x: n.x, y: n.y, width: colW, height: Math.max(3, n.h * (1 - 1 / bud.ratio)), rx: Math.min(3, n.h / 2), class: 'flow-over' })] : []),
        ...(src ? [insEl('image', { href: src, x: side === 'R' ? tx : tx - 18, y: n.ty - 13, width: 18, height: 18, preserveAspectRatio: 'xMidYMid slice' })] : []),
        name);
      const amt = num(frame ? Math.round(n.v) : n.v, base), share = `・${pct(n.v, total)}%`, val = insEl('text', { x: tx + sx, y: n.ty + 13, 'text-anchor': anchor, class: 'flow-val' }, amt + (side === 'R' && flowWide(amt + share, 12) + (go == null ? 0 : phone ? 17 : 44) > room ? '' : share));
      if (go != null) val.append(insEl('tspan', { dx: 5, class: good ? 'good' : 'bad' }, phone ? (go > 0 ? '▲' : '▼') : `${go > 0 ? '▲' : '▼'}${Math.min(999, Math.abs(go))}%`));
      g.append(val);
      g.addEventListener('click', () => tap(n)); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(n); } });
      svg.append(g);
    };
    L.forEach((n) => node(n, 'L')); R.forEach((n) => node(n, 'R'));
    wrap.replaceChildren(svg);
  };
  const all = (run) => { words(); paint(run); };

  // ---- the months
  const setMonths = (got) => {
    if (!got || !box.isConnected || !ym) return;
    months = got.months; if (picked === 'saved') { branch(); paint(); } const here = months.findIndex((m) => m.ym === ym); words();
    if (here < 0 || months.length < 2) return;
    for (const kind of ['income', 'expense']) {
      const by = new Map(); months.forEach((m) => m[kind].forEach((g) => by.set(g.label, (by.get(g.label) || 0) + g.total)));
      order[kind] = [...by].sort((a, b) => b[1] - a[1]).slice(0, kind === 'income' ? 3 : 7).map(([l]) => l);
    }
    const name = (i) => { const [y, m] = months[i].ym.split('-'); return `${+y === new Date().getFullYear() ? '' : `${y} 年 `}${+m} 月`; }, most = Math.max(...months.map((m) => Math.max(flowSum(m.income), flowSum(m.expense))));
    const lab = h('b', { class: 'flow-time-now' }, name(here)), bar = h('input', { type: 'range', min: 0, max: months.length - 1, step: .01, value: here, 'aria-label': '月份', 'aria-valuetext': name(here) });
    const play = h('button', { class: 'btn sm flow-play', type: 'button', title: '從第一個月播到最後一個月', 'aria-label': '播放' }, '▶');
    let raf = 0, going = 0, due = 0;
    const show = (at) => { slid = most; bar.value = at; lab.textContent = name(Math.round(at)); bar.setAttribute('aria-valuetext', name(Math.round(at))); const f = between(at); passing(f); paint(false, f); };
    const settle = (i) => {
      const m = months[i], [y, mo] = m.ym.split('-').map(Number), changed = m.ym !== ym;
      ym = m.ym; inc = flowGood(m.income); exp = flowGood(m.expense); cuts.clear(); tryBox.replaceChildren(); picked = ''; twigs = null; open = false; bar.value = i; lab.textContent = name(i); bar.setAttribute('aria-valuetext', name(i));
      if (changed) { prev = null; const mine = ++due; if (opts.onMonth) Promise.resolve(opts.onMonth(y, mo)).then((b) => { if (mine === due && b && box.isConnected) { prev = b; all(); } }, () => {}); }
      all();
    };
    const glide = (from, to, ms, then) => { cancelAnimationFrame(raf); if (calm || from === to) { show(to); then(); return; } const t0 = performance.now(); const step = (t) => { if (!box.isConnected) return; const k = Math.min(1, Math.max(0, (t - t0) / ms)), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; show(from + (to - from) * e); if (k < 1) raf = requestAnimationFrame(step); else then(); }; raf = requestAnimationFrame(step); };
    const stop = () => { going = 0; play.textContent = '▶'; play.setAttribute('aria-label', '播放'); };
    bar.addEventListener('input', () => { stop(); cancelAnimationFrame(raf); show(+bar.value); });
    bar.addEventListener('change', () => { const i = Math.round(+bar.value); glide(+bar.value, i, 160, () => settle(i)); });
    bar.addEventListener('keydown', (e) => { const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (!by) return; e.preventDefault(); stop(); const a = Math.round(+bar.value), i = Math.max(0, Math.min(months.length - 1, a + by)); glide(a, i, 220, () => settle(i)); });
    play.addEventListener('click', () => {
      if (going) { stop(); cancelAnimationFrame(raf); const i = Math.round(+bar.value); glide(+bar.value, i, 160, () => settle(i)); return; }
      const mine = going = Date.now(); play.textContent = '⏸'; play.setAttribute('aria-label', '停止');
      const next = (i) => { if (going !== mine || !box.isConnected) return; if (i >= months.length - 1) { stop(); settle(months.length - 1); return; } glide(i, i + 1, 620, () => setTimeout(() => next(i + 1), calm ? 700 : 260)); };
      show(0); setTimeout(() => next(0), 350);
    });
    time.replaceChildren(play, h('div', { class: 'flow-time-bar' }, bar, h('div', { class: 'flow-time-ends' }, h('span', null, name(0)), lab, h('span', null, name(months.length - 1)))));
    time.hidden = false;
  };

  const key = [d.year, d.month, d.start, d.end].join('|'), first = !FLOW_SEEN.has(key);
  FLOW_SEEN.add(key); all(first);                                    // it flows in once for a period, not at every redraw
  const began = Date.now();                                          // (drawn before the page is in its place, and a phone can be turned: drawn again for the width it really has)
  sizeSoon(wrap, () => { const w = Math.round(wrap.clientWidth); if (w && Math.abs(w - wide) > 3) paint(first && Date.now() - began < 700); });
  Promise.resolve(opts.before).then((b) => { if (b && b.d && box.isConnected && !prev) { prev = b; all(); } }, () => {});
  Promise.resolve(opts.months).then(setMonths, () => {});
}
// 1.81.110 現金流的中間看帳戶 (使用者 2026-12-26 21:10 貼回；他每次用的帳戶都不同): 收入 → 帳戶 → 類別, asked for with the 「類別｜帳戶」 switch (this device remembers). An account's bar is as
// tall as what came in or went out, whichever is more: what an account has over goes on to 存下來, and what another spent without having it (a card) comes from 其他帳戶的錢 —
// the two are the same money, so both sides always add up. On a phone only 帳戶 → 類別 (three columns of names have no room there). Small ones are one, as in the other picture.
const FLOW_BY = 'pw_flow_by';
function flowBySwitch(now, pick) { return h('div', { class: 'seg flow-by', role: 'group', 'aria-label': '看類別或看帳戶' }, [['', '看類別'], ['acct', '看帳戶']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String((now || '') === k), onclick: () => { if ((now || '') !== k) { lsSet(FLOW_BY, k); pick(); } } }, l))); }
function drawFlowBy(out, d, span, again) {
  const base = d.base, phone = isPhone(), tail = ccyTail(base), pct = (v, of) => { const n = of ? Math.round(v / of * 100) : 0; return !n && v > 0 ? '不到 1' : n; }, sum = (l) => l.reduce((s, x) => s + x[2], 0), tin = sum(d.income), tout = sum(d.expense), saved = tin - tout;
  const box = h('div', { class: 'chart-box flow-box flow-by-box' }), wrap = h('div', { class: 'flow-wrap' }), info = h('div', { class: 'flow-info', 'aria-live': 'polite' }), fold = h('button', { class: 'btn sm ghost flow-fold', type: 'button', hidden: true, onclick: () => { open = false; lit = ''; paint(); } }, '收合小的');
  box.append(h('h2', null, '哪個帳戶出的錢', h('span', { class: 'total' }, `收入 ${num(tin, base)}　支出 ${num(tout, base)}${tail}`)), flowBySwitch('acct', again)); out.append(box);
  if (!tin && !tout) { box.append(h('div', { class: 'empty' }, '這段期間沒有收入或支出。')); return; }
  box.append(wrap, fold, info); let open = false, lit = '', wide = 0;
  const colorOf = (kind, label) => (kind === 'acct' ? groupColor(label, true, 0) : kind === 'cat' ? catLook(label).color : null);
  // the small ones of a list of [label, total] as one: label -> the label it is drawn under
  const lean = (pairs, k, total, word) => { const by = new Map(); pairs.forEach((x) => by.set(x[k], (by.get(x[k]) || 0) + x[2])); const few = open ? [] : [...by].filter(([, v]) => v / total < FLOW_SMALL).map(([l]) => l); return (l) => (few.length > 1 && few.includes(l) ? `其他 ${few.length} ${word}` : l); };
  const build = () => {
    const roomy = !phone && (wide || 900) >= 760, all = roomy ? [...d.income, ...d.expense] : d.expense, ac = lean(all, 1, roomy ? Math.max(tin, tout) : tout || 1, '個帳戶'), ec = lean(d.expense, 0, tout || 1, '類'), ic = lean(d.income, 0, tin || 1, '項'), accts = new Map(), left = new Map(), right = new Map(), links = [];
    const add = (m, k, v, extra) => { const o = m.get(k) || { key: k, v: 0, ...extra }; o.v += v; m.set(k, o); return o; }, link = (from, to, v, kind, label) => { const f = links.find((x) => x.from === from && x.to === to); if (f) f.v += v; else links.push({ from, to, v, kind, label }); };
    d.expense.forEach(([c, a, v]) => { const A = ac(a), C = ec(c); add(accts, 'a' + A, 0, { label: A, name: a, more: A !== a, kind: 'acct' }).out = (accts.get('a' + A).out || 0) + v; add(right, 'c' + C, v, { label: C, more: C !== c, kind: 'expense', color: C === c ? colorOf('cat', c) : null }); link('a' + A, 'c' + C, v, 'expense', C === c ? c : ''); });
    if (roomy) {
      d.income.forEach(([c, a, v]) => { const A = ac(a), C = ic(c); add(accts, 'a' + A, 0, { label: A, name: a, more: A !== a, kind: 'acct' }).in = (accts.get('a' + A).in || 0) + v; add(left, 'i' + C, v, { label: C, more: C !== c, kind: 'income' }); link('i' + C, 'a' + A, v, 'income'); });
      const gap = [...accts.values()].map((x) => ({ x, over: (x.in || 0) - (x.out || 0) })), S = gap.reduce((s, g) => s + Math.max(0, g.over), 0), D = gap.reduce((s, g) => s + Math.max(0, -g.over), 0), cross = Math.min(S, D);
      if (S > .5) gap.filter((g) => g.over > .5).forEach(({ x, over }) => { if (S - D > .5) { add(right, 'saved', over * (S - D) / S, { label: '存下來', kind: 'saved' }); link(x.key, 'saved', over * (S - D) / S, 'saved'); } if (cross > .5) { add(right, 'lent', over * cross / S, { label: '給其他帳戶用', kind: 'lent' }); link(x.key, 'lent', over * cross / S, 'lent'); } });
      if (D > .5) gap.filter((g) => g.over < -.5).forEach(({ x, over }) => { if (cross > .5) { add(left, 'borrow', -over * cross / D, { label: '其他帳戶的錢', kind: 'lent' }); link('borrow', x.key, -over * cross / D, 'lent'); } if (D - S > .5) { add(left, 'draw', -over * (D - S) / D, { label: '動用存款', kind: 'draw' }); link('draw', x.key, -over * (D - S) / D, 'draw'); } });
    }
    accts.forEach((x) => { x.v = Math.max(x.in || 0, x.out || 0); x.color = colorOf('acct', x.label); });
    const order = (m) => { const last = (n) => ({ saved: 3, lent: 2, draw: 2 }[n.kind] || (n.more ? 1 : 0)); return [...m.values()].sort((a, b) => last(a) - last(b) || b.v - a.v); };
    return { roomy, left: order(left), mid: order(accts), right: order(right), links };
  };
  const say = (k) => {
    const n = lit && [...k.left, ...k.mid, ...k.right].find((x) => x.key === lit);
    if (!n) { const top = [...k.mid].sort((a, b) => (b.out || 0) - (a.out || 0))[0]; info.replaceChildren(h('p', { class: 'hint' }, top && top.out ? `${top.label} 出最多，占支出的 ${pct(top.out, tout)}%。` : '', '點一個帳戶或類別，看它的細節。')); return; }
    const mine = k.links.filter((l) => (n.kind === 'acct' ? l.from === n.key && l.kind === 'expense' : l.from === n.key || l.to === n.key)).sort((a, b) => b.v - a.v), other = (l) => { const o = l.from === n.key ? l.to : l.from; return [...k.left, ...k.mid, ...k.right].find((x) => x.key === o); }, v = n.kind === 'acct' ? n.out || 0 : n.v;
    const bits = [h('b', null, n.label), h('span', { class: 'num' }, `${n.kind === 'acct' ? '花了 ' : ''}${num(Math.round(v), base)}${tail}`), n.kind === 'acct' || n.kind === 'expense' ? h('span', null, `支出的 ${pct(v, tout)}%`) : null, n.in ? h('span', null, `收進 ${num(Math.round(n.in), base)}`) : null,
      h('span', { class: 'flow-parts' }, mine.slice(0, 5).map((l) => `${other(l).label} ${num(Math.round(l.v), base)}`).join('、')), n.kind === 'lent' ? h('span', null, '這個月沒有收入進來、但有花錢的帳戶（例如信用卡），花的是別的帳戶的錢。') : null];
    const id = n.kind === 'acct' && !n.more ? d.accounts[n.label] : null, go = id || (n.kind === 'expense' && !n.more);
    info.replaceChildren(h('div', { class: 'flow-say' }, bits), go ? h('button', { class: 'btn sm flow-go', type: 'button', onclick: () => { S.txf = { ...(S.txf || {}), ...TXF_CLEAR, type: 'expense', ...(id ? { account_id: id } : { category: n.label }), from: span[0], to: span[1], limit: TX_PAGE, back: null }; location.hash = '#/transactions'; } }, '看這些交易 ›') : '');
  };
  const paint = () => {
    const W = Math.max(280, wide = Math.round(wrap.clientWidth || (phone ? 330 : 900))), k = build(), colW = phone ? 10 : 14, slot = 36, gap = 7, cols = k.roomy ? [k.left, k.mid, k.right] : [k.mid, k.right], total = Math.max(1, ...cols.map((c) => c.reduce((s, n) => s + n.v, 0))), scale = (phone ? 270 : 330) / total;
    const high = (l) => l.reduce((s, n) => s + Math.max(slot, n.v * scale) + gap, -gap), H = Math.ceil(Math.max(...cols.map(high))) + 8, xs = k.roomy ? [150, Math.round((150 + W - 190 - colW) / 2), W - 190 - colW] : [phone ? 0 : 160, W - (phone ? 108 : 190) - colW];
    const at = new Map(); cols.forEach((c, i) => { let y = (H - high(c)) / 2; c.forEach((n) => { const hh = Math.max(2, n.v * scale), room = Math.max(slot, hh); Object.assign(n, { x: xs[i], y: y + (room - hh) / 2, h: hh, ty: y + room / 2, col: i, a: 0, b: 0 }); at.set(n.key, n); y += room + gap; }); });
    const svg = insEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'flow-svg' + (lit ? ' picked' : ''), role: 'group', 'aria-label': `帳戶：${k.mid.map((n) => `${n.label} 花了 ${num(Math.round(n.out || 0), base)}`).join('、')}` }), near = (l) => lit && (l.from === lit || l.to === lit);
    const pos = (key) => { const n = at.get(key); return n.col * 1e6 + n.y; };
    [...k.links].sort((p, q) => pos(p.from) - pos(q.from) || pos(p.to) - pos(q.to)).forEach((l) => { l.y0 = at.get(l.from).y + at.get(l.from).b; at.get(l.from).b += l.v * scale; }); [...k.links].sort((p, q) => pos(p.to) - pos(q.to) || pos(p.from) - pos(q.from)).forEach((l) => { l.y1 = at.get(l.to).y + at.get(l.to).a; at.get(l.to).a += l.v * scale; });
    k.links.forEach((l) => { const f = at.get(l.from), t = at.get(l.to), x0 = f.x + colW, x1 = t.x, c = (x0 + x1) / 2, hh = Math.max(.6, l.v * scale), b = insEl('path', { class: `flow-band ${l.kind}${near(l) ? ' on' : ''}`, d: `M${x0},${l.y0} C${c},${l.y0} ${c},${l.y1} ${x1},${l.y1} L${x1},${l.y1 + hh} C${c},${l.y1 + hh} ${c},${l.y0 + hh} ${x0},${l.y0 + hh} Z` }); if (l.kind === 'expense') b.style.setProperty('--fc', t.color || 'var(--ink-3)'); b.addEventListener('click', () => tap(t.kind === 'acct' ? f : t)); svg.append(b); });
    cols.forEach((c, i) => c.forEach((n) => {
      const g = insEl('g', { class: `flow-node tap ${n.kind === 'acct' ? 'acct' : n.kind}${n.key === lit ? ' on' : ''}${n.more ? ' more' : ''}`, 'data-key': n.key, tabindex: 0, role: 'button', 'aria-label': `${n.label} ${num(Math.round(n.kind === 'acct' ? n.out || 0 : n.v), base)}${n.more ? '，展開' : ''}` }); if (n.color) g.style.setProperty('--fc', n.color);
      const end = i === 0 && !phone, tx = end ? n.x - 7 : n.x + colW + 7, room = end ? n.x - 7 : i === cols.length - 1 ? W - tx : phone ? xs[1] * .62 : 150, v = n.kind === 'acct' ? n.out || 0 : n.v, over = n.kind === 'acct' && !v;
      g.append(insEl('rect', { x: end ? 0 : n.x, y: n.ty - slot / 2, width: Math.max(20, end ? n.x + colW : room + colW + 7), height: slot, class: 'flow-hit' }), insEl('rect', { x: n.x, y: n.y, width: colW, height: n.h, rx: Math.min(3, n.h / 2), class: 'flow-bar' }),
        insEl('text', { x: tx, y: n.ty - 2, 'text-anchor': end ? 'end' : 'start', class: 'flow-name' }, flowFit(n.label + (n.more ? ' ›' : ''), room)), insEl('text', { x: tx, y: n.ty + 13, 'text-anchor': end ? 'end' : 'start', class: 'flow-val' }, over ? `收進 ${num(Math.round(n.in), base)}` : `${num(Math.round(v), base)}・${pct(v, n.kind === 'income' ? tin : n.kind === 'acct' || n.kind === 'expense' ? tout : Math.max(tin, tout))}%`));
      g.addEventListener('click', () => tap(n)); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(n); } }); svg.append(g);
    }));
    wrap.replaceChildren(svg); fold.hidden = !open; say(k);
  };
  const tap = (n) => { if (n.more) { open = true; lit = ''; } else lit = lit === n.key ? '' : n.key; const had = wrap.contains(document.activeElement); paint(); const to = had && wrap.querySelector(`.flow-node[data-key="${CSS.escape(n.key)}"]`); if (to) to.focus({ preventScroll: true }); };
  paint(); sizeSoon(wrap, () => { const w = Math.round(wrap.clientWidth); if (w && Math.abs(w - wide) > 3) paint(); });
}
// a name that is wider than its place ends in … (measured with the page's own letters)
let FLOW_PEN = null; const FLOW_FITS = new Map();
function flowWide(text, size = 13) {
  FLOW_PEN = FLOW_PEN || document.createElement('canvas').getContext('2d');
  FLOW_PEN.font = `${size}px ${getComputedStyle(document.body).fontFamily}`;
  return FLOW_PEN.measureText(text).width + text.length * .3;                      // (the round letters stand a little apart)
}
function flowFit(text, room) {
  const wide = (t) => flowWide(t); let t = text;
  const key = text + '|' + Math.round(room); if (FLOW_FITS.has(key)) return FLOW_FITS.get(key);      // (asked again at every step of the months' slider)
  while (t.length > 1 && wide(t === text ? t : t + '…') > room) t = t.slice(0, -1);
  const fit = t === text ? t : t + '…'; if (FLOW_FITS.size > 400) FLOW_FITS.clear(); FLOW_FITS.set(key, fit); return fit;
}
// the same span before the one shown: {vs: 上月同期…, d: its breakdown} — null when there is none to hold it against
async function flowBefore(r) {
  const p2 = (n) => String(n).padStart(2, '0'), iso = (y, m, day) => `${y}-${p2(m)}-${p2(day)}`, last = (y, m) => new Date(y, m, 0).getDate();
  const now = new Date(), Y = now.getFullYear(), M = now.getMonth() + 1, D = now.getDate(), sp = rSpan(r); let from, to, vs;
  if (sp) { const n = Math.round((new Date(`${sp.to}T00:00:00`) - new Date(`${sp.from}T00:00:00`)) / 86400000) + 1; from = rAdd(sp.from, -n); to = rAdd(sp.from, -1); vs = '前一段'; }
  else if (r.month) { const [y, m] = r.month === 1 ? [r.year - 1, 12] : [r.year, r.month - 1], live = r.year === Y && r.month === M; from = iso(y, m, 1); to = iso(y, m, live ? Math.min(D, last(y, m)) : last(y, m)); vs = live ? '上月同期' : '上月'; }
  else { const live = r.year === Y; from = iso(r.year - 1, 1, 1); to = live ? iso(r.year - 1, M, Math.min(D, last(r.year - 1, M))) : iso(r.year - 1, 12, 31); vs = live ? '去年同期' : '去年'; }
  return { vs, d: await api('GET', `/api/reports/breakdown?from=${from}&to=${to}&group_by=category&max=30${rpSp()}`) };
}

// ------------------------------------------------------------------ 固定支出（報表，1.81.104；使用者選的 5「固定支出的重量」）
// What is due by itself (定期交易: rent, subscriptions, insurance) as bubbles whose size is what each comes to in a YEAR: 300 a month weighs 3,600.
// A tap says what it is and when it is due next; the button opens it. Instalments (they end) and paused ones are not weighed, only counted below.
function fixedPlaces(rs) {                                              // the biggest in the middle, every next one as close to it as it fits
  const at = [];
  for (const r of rs) {
    if (!at.length) { at.push({ x: 0, y: 0, r }); continue; }
    let best = null;
    for (const a of at) for (let k = 0; k < 36; k++) {
      const w = k / 36 * 2 * Math.PI + at.length, x = a.x + Math.cos(w) * (a.r + r + 3), y = a.y + Math.sin(w) * (a.r + r + 3), far = Math.hypot(x * .86, y * 1.16);
      if ((!best || far < best.far) && at.every((b) => Math.hypot(b.x - x, b.y - y) >= b.r + r + 2.5)) best = { x, y, r, far };
    }
    at.push(best || { x: at[at.length - 1].x + r * 3, y: 0, r });
  }
  return at;
}
// 1.81.141 (使用者 2027-01-01 17:45, 建議 6「固定支出看一整年」): the twelve months to come side by side — what every month has anyway at the foot, what comes only now and then on top of it, so the heavy months stand out; a tap says what is in it
function fixedYear(months, base) {
  if (!months || !months.some((m) => m.total > 0)) return null; const hid = isHidden(), cut = typeof cutBars === 'function' ? cutBars([months.map((m) => m.total)]) : null, top = cut ? cut.top : Math.max(...months.map((m) => m.total)), part = (m, k) => m.items.filter((x) => (k ? x.often === 'rare' : x.often !== 'rare')).reduce((a, x) => a + x.amount, 0);
  const most = months.reduce((a, m) => (m.total > a.total ? m : a), months[0]), even = months.every((m) => Math.abs(m.total - most.total) < 1); let sel = most.m; const name = (m) => `${+m.slice(5)} 月`, said = h('div', { class: 'fy-said', 'aria-live': 'polite' });
  const bar = (m) => { const all = hid ? .6 : Math.min(1, m.total / top), rare = hid || !m.total ? 0 : part(m, 1) / m.total; return h('button', { type: 'button', class: `fy-c${part(m, 1) > 0 ? ' rare' : ''}`, 'data-m': m.m, 'aria-pressed': 'false', 'aria-label': `${m.m.slice(0, 4)} 年 ${name(m.m)}，${num(Math.round(m.total), base)}`, onclick: () => { sel = m.m; say(); } },
    h('small', { class: 'num' }, m.total && !hid ? axisNum(Math.round(m.total)) : ''), h('span', { class: `fy-b${cut && m.total > cut.over ? ' cut' : ''}`, 'aria-hidden': 'true', style: `--v:${(all * 100).toFixed(1)}%;--r:${(rare * 100).toFixed(1)}%` }, h('i'), h('i')), h('em', null, `${+m.m.slice(5)}`)); };
  const cols = h('div', { class: 'fy', role: 'group', 'aria-label': '每個月要付多少' }, months.map(bar));
  const say = () => {
    const m = months.find((x) => x.m === sel), rare = m.items.filter((x) => x.often === 'rare'), rest = m.items.filter((x) => x.often !== 'rare'), sum = new Map(); rest.forEach((x) => { const s = sum.get(x.id) || { ...x, n: 0, amount: 0 }; s.n += 1; s.amount += x.amount; sum.set(x.id, s); });
    const line = (x) => h('li', null, h('span', null, x.name, x.n > 1 ? h('small', { class: 'muted' }, `　${x.n} 次`) : h('small', { class: 'muted' }, `　${x.day} 號${x.often === 'plan' ? '・分期' : ''}${x.paid ? '・付過了' : ''}`)), h('b', { class: 'num' }, num(Math.round(x.amount), base)));
    said.replaceChildren(h('div', { class: 'fy-h' }, h('b', null, `${m.m.slice(0, 4) === months[0].m.slice(0, 4) ? '' : `${m.m.slice(0, 4)} 年 `}${name(m.m)}`), h('b', { class: 'num' }, `${num(Math.round(m.total), base)}${ccyTail(base)}`)), m.items.length ? h('ul', null, ...rare.sort((a, b) => b.amount - a.amount).map(line), ...[...sum.values()].sort((a, b) => b.amount - a.amount).map(line)) : h('p', { class: 'hint' }, '這個月沒有固定要付的。'));
    cols.querySelectorAll('.fy-c').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.m === sel)));
  };
  say(); const any = months.some((m) => part(m, 1) > 0);
  return h('div', { class: 'chart-box fy-box' }, h('h2', null, '接下來 12 個月'), h('p', { class: 'hint' }, even ? '每個月都一樣多。點一個月看有哪些。' : `最多的是 ${most.m.slice(0, 4) === months[0].m.slice(0, 4) ? '' : `${most.m.slice(0, 4)} 年 `}${name(most.m)}。${any ? '深色的是不是每個月都有的（保險、年費…）。' : ''}`), cut && !hid ? cutLine(cut) : null, cols, said);
}
async function drawFixed(out) {
  const got = await api('GET', '/api/recurring?months=1'), sum = got.summary || {}, base = sum.base || S.st.base, year = sum.each_year || {}, tail = ccyTail(base);
  const items = (got.items || []).filter((r) => year[r.id] > 0).map((r) => ({ ...r, year: year[r.id] })).sort((a, b) => b.year - a.year), pane = h('div', { class: 'charts flow-pane' }), box = h('div', { class: 'chart-box fix-box' });
  out.append(pane); pane.append(box);
  if (!items.length) {
    box.append(h('h2', null, '固定支出'), emptyState('🔁', '還沒有固定支出', '房租、訂閱、保費這類每月固定的，設定成定期交易以後，這裡會用泡泡的大小告訴你一年各要花多少。', { label: '設定定期交易', onclick: () => openRecurringManager() }));
    return;
  }
  const all = items.reduce((s, r) => s + r.year, 0), income = Number(((S.st.summary || {}).month || {}).income) || 0, plans = (sum.plans || []).length;
  box.append(h('h2', null, '固定支出的重量', h('span', { class: 'total' }, `${items.length} 項`)),
    h('div', { class: 'flow-top' }, h('span', { class: 'flow-top-l' }, '一年固定要付'), h('b', { class: 'num neg' }, num(Math.round(all), base)), h('span', { class: 'flow-top-s' }, `每個月平均 ${num(Math.round(all / 12), base)}${tail}`)));
  const wrap = h('div', { class: 'fix-wrap' }), info = h('div', { class: 'flow-info', 'aria-live': 'polite' }), list = h('div', { class: 'fix-list' }); box.append(wrap, info, list);
  let picked = null, wide = 0;
  const each = (r) => `${recurOften(r)} ${num(Number(r.amount), r.currency)}${ccyTail(r.currency)}`, edit = (r) => openRecurringEditor(r, () => renderRoute());
  const say = () => {
    const r = items.find((x) => x.id === picked);
    info.replaceChildren(...(r ? [h('div', { class: 'flow-say' }, h('b', null, r.name), h('span', null, each(r)), h('span', { class: 'num' }, `一年 ${num(Math.round(r.year), base)}`), h('span', null, `占 ${Math.round(r.year / all * 100)}%`), h('span', null, `下次 ${+r.next_due.slice(5, 7)}/${+r.next_due.slice(8, 10)}`)),
      h('button', { class: 'btn sm flow-go', type: 'button', onclick: () => edit(r) }, '修改 ›')] : [h('p', { class: 'hint' }, '泡泡越大，一年花得越多。點一個看是什麼、下次什麼時候扣。')]));
    wrap.querySelectorAll('.fix-b').forEach((g) => { g.classList.toggle('on', +g.dataset.id === picked); g.classList.toggle('dim', picked != null && +g.dataset.id !== picked); });
    list.querySelectorAll('.fix-row').forEach((g) => g.setAttribute('aria-pressed', String(+g.dataset.id === picked)));
  };
  const pick = (id) => { picked = picked === id ? null : id; say(); };
  const paint = (run) => {
    const phone = typeof isPhone === 'function' && isPhone(), W = wide = Math.max(260, Math.round(wrap.clientWidth || 330)), top = Math.sqrt(items[0].year), at = fixedPlaces(items.map((r) => Math.max(11, 100 * Math.sqrt(r.year) / top)));
    const x0 = Math.min(...at.map((b) => b.x - b.r)), x1 = Math.max(...at.map((b) => b.x + b.r)), y0 = Math.min(...at.map((b) => b.y - b.r)), y1 = Math.max(...at.map((b) => b.y + b.r)), k = Math.min((W - 8) / (x1 - x0), (phone ? 330 : 380) / (y1 - y0), phone ? .95 : 1.15), H = Math.ceil((y1 - y0) * k) + 8;
    const svg = insEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'fix-svg' + (run ? ' run' : ''), role: 'group', 'aria-label': '固定支出，越大一年花得越多' });
    items.forEach((r, i) => {
      const b = at[i], cx = W / 2 + (b.x - (x0 + x1) / 2) * k, cy = H / 2 + (b.y - (y0 + y1) / 2) * k, rad = b.r * k, g = insEl('g', { class: 'fix-b', 'data-id': r.id, tabindex: 0, role: 'button', 'aria-label': `${r.name}，一年 ${num(Math.round(r.year), base)}` });
      g.style.setProperty('--fc', groupColor(r.category || r.name, true, i)); g.style.setProperty('--i', i);
      g.append(insEl('circle', { cx, cy, r: rad }));
      if (rad > 25) g.append(insEl('text', { x: cx, y: cy + (rad > 32 ? -2 : 4), 'text-anchor': 'middle', class: 'flow-name' }, flowFit(r.name, rad * 1.7)), rad > 32 ? insEl('text', { x: cx, y: cy + 14, 'text-anchor': 'middle', class: 'flow-val' }, num(Math.round(r.year), base)) : '');
      g.addEventListener('click', () => pick(r.id)); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(r.id); } });
      svg.append(g);
    });
    wrap.replaceChildren(svg); say();
  };
  list.append(...items.map((r, i) => h('button', { type: 'button', class: 'fix-row', 'data-id': r.id, 'aria-pressed': 'false', onclick: () => pick(r.id) }, h('i', { style: `background:${groupColor(r.category || r.name, true, i)}`, 'aria-hidden': 'true' }), h('span', null, r.name), h('small', { class: 'muted' }, each(r)), h('b', { class: 'num' }, num(Math.round(r.year), base)))));
  box.append(h('p', { class: 'hint' }, `右邊的數字是一年的金額。${income > 0 ? `固定支出約占這個月收入的 ${Math.round(all / 12 / income * 100)}%。` : ''}${plans ? `另外有 ${plans} 項分期，會付完，沒有算在裡面。` : ''}`),
    h('button', { class: 'btn sm', type: 'button', onclick: () => openRecurringManager() }, '管理定期交易'));
  { const y = fixedYear(got.months, base); if (y) pane.append(y); }
  paint(true);
  sizeSoon(wrap, () => { const w = Math.round(wrap.clientWidth); if (w && Math.abs(w - wide) > 3) paint(false); });
}

// ------------------------------------------------------------------ 常買的東西漲了多少
// 1.81.129 (使用者 2026-12-30 13:19 選的第 8 項): everything written down often is a price tag on a shelf — what it cost, crossed out, and what it costs now (app/prices.py). A tap: that price month by month,
// and the entries. The one that weighs most on a month is open first.
const ptMonth = (ym) => { const n = new Date(), y = +ym.slice(0, 4), m = +ym.slice(5); return `${y === n.getFullYear() ? '' : y === n.getFullYear() - 1 ? '去年 ' : `${y} 年 `}${m} 月`; };
async function drawPrices(out) {
  const d = await api('GET', '/api/reports/prices'), base = d.base, pane = h('div', { class: 'charts flow-pane' }), box = h('div', { class: 'chart-box px-box' }), pct = (v) => `${Math.abs(v * 100) < 9.95 ? +Math.abs(v * 100).toFixed(1) : Math.round(Math.abs(v * 100))}%`, flat = (v) => Math.abs(v) < .005;
  out.append(pane); pane.append(box);
  if (!d.things.length) {
    box.append(h('h2', null, '常買的東西漲了多少'), emptyState('🏷️', '還不夠比', `同一個備註（例如「早餐」）最近三個月和更早以前都記過兩次以上，這裡就會寫以前多少、現在多少。${d.soon ? `已經有 ${d.soon} 樣在等，再記一陣子就有。` : '記帳時順手寫備註就會有。'}`));
    return;
  }
  const all = d.things, up = d.avg > 0, few = isPhone() ? 8 : 12; let picked = all[0], every = false;
  const old = all.filter((x) => !x.year).map((x) => x.when).sort()[0], than = d.year ? '比去年這時候' : `比剛開始記的時候（${ptMonth(old)}）`;
  const info = h('div', { class: 'px-info', 'aria-live': 'polite' }), shelf = h('div', { class: 'px-shelf' }), more = h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { every = true; shelve(); } });
  const price = (v, c) => `${num(v, c)}${ccyTail(c)}`;
  const go = (x) => { const n = new Date(), last = ymd(n); openReportDetail({ label: x.note, total: 0 }, { kind: 'expense', title: '支出', year: n.getFullYear(), month: 0, from: `${x.months[0][0]}-01`, to: last, group_by: 'note', base, share: 0 }); };
  const line = (x) => {                                                       // the price as steps: it stays what it was until it is another
    const at = (ym) => +ym.slice(0, 4) * 12 + +ym.slice(5) - 1, a0 = at(x.months[0][0]), a1 = Math.max(a0 + 1, at(x.months[x.months.length - 1][0])), W = Math.max(240, Math.round(info.clientWidth || (isPhone() ? 326 : 640))), H = 96, vs = x.months.map((m) => m[1]), lo = Math.min(...vs), hi = Math.max(...vs), pad = Math.max((hi - lo) * .25, hi * .04);
    const X = (ym) => 10 + (at(ym) - a0) / (a1 - a0) * (W - 20), Y = (v) => 16 + (hi + pad - v) / (hi - lo + 2 * pad) * (H - 40), pts = x.months.map(([ym, v]) => [X(ym), Y(v)]);
    const path = pts.map(([px, py], i) => (i ? `H${px.toFixed(1)}V${py.toFixed(1)}` : `M${px.toFixed(1)} ${py.toFixed(1)}`)).join('');
    const svg = insEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'px-line', role: 'img', 'aria-label': `${x.note}每個月的價格，從 ${ptMonth(x.months[0][0])}到 ${ptMonth(x.months[x.months.length - 1][0])}` });
    svg.append(insEl('path', { d: path, class: 'px-path' }), ...pts.map(([px, py]) => insEl('circle', { cx: px, cy: py, r: 3 })));
    const say = (i, anchor) => insEl('text', { x: pts[i][0], y: Math.max(11, pts[i][1] - 8), 'text-anchor': anchor }, num(vs[i], x.currency)), foot = (ym, xx, anchor) => insEl('text', { x: xx, y: H - 4, 'text-anchor': anchor, class: 'px-when' }, ptMonth(ym));
    svg.append(say(0, 'start')); if (vs[vs.length - 1] !== vs[0]) svg.append(say(vs.length - 1, 'end')); svg.append(foot(x.months[0][0], 10, 'start'), foot(x.months[x.months.length - 1][0], W - 10, 'end')); return svg;
  };
  const tell = () => {
    const x = picked; shelf.querySelectorAll('.px-tag').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === `${x.category}|${x.note}|${x.currency}`)));
    info.replaceChildren(h('div', { class: 'flow-info' }, h('div', { class: 'flow-say' }, h('b', null, x.note), h('span', { class: 'num' }, flat(x.pct) ? `一直是 ${price(x.now, x.currency)}` : `${ptMonth(x.when)} ${price(x.then, x.currency)} → 現在 ${price(x.now, x.currency)}`),
      h('span', null, `每月約 ${x.times < 1.5 ? '1' : Math.round(x.times)} 次`), Math.abs(x.extra) >= 1 ? h('span', null, `一個月${x.extra > 0 ? '多' : '少'}花 ${num(Math.round(Math.abs(x.extra)), base)}`) : null), h('button', { class: 'btn sm flow-go', type: 'button', onclick: () => go(x) }, '看每一筆 ›')), x.months.length > 1 ? line(x) : null);
  };
  const shelve = () => {
    shelf.replaceChildren(...(every ? all : all.slice(0, few)).map((x) => { const tone = flat(x.pct) ? '' : x.pct > 0 ? ' up' : ' down';
      return h('button', { type: 'button', class: `px-tag${tone}`, 'data-key': `${x.category}|${x.note}|${x.currency}`, style: `--tc:${groupColor(x.category, true)}`, onclick: () => { picked = x; tell(); } },
        h('span', { class: 'px-name' }, x.note), h('span', { class: 'px-price num' }, tone ? [h('s', null, num(x.then, x.currency)), h('span', { class: 'px-to' }, ' → ')] : null, h('b', null, price(x.now, x.currency))),
        h('span', { class: 'px-pct' }, tone ? `${x.pct > 0 ? '▲' : '▼'} ${pct(x.pct)}` : '沒變')); }));
    more.hidden = every || all.length <= few; more.textContent = `全部 ${all.length} 樣`; tell();
  };
  box.append(h('h2', null, '常買的東西漲了多少', h('span', { class: 'total' }, `${all.length} 樣`)),
    h('div', { class: 'flow-top' }, h('span', { class: 'flow-top-l' }, than), h('b', { class: `num ${flat(d.avg) ? '' : up ? 'neg' : 'pos'}` }, flat(d.avg) ? '沒什麼變' : `${up ? '貴了' : '便宜了'} ${pct(d.avg)}`),
      Math.abs(d.extra) >= 1 ? h('span', { class: 'flow-top-s' }, `照現在買的次數，一個月${d.extra > 0 ? '多' : '少'}花約 ${num(Math.round(Math.abs(d.extra)), base)}${ccyTail(base)}`) : null),
    info, shelf, h('div', { class: 'px-foot' }, more, h('p', { class: 'hint' }, '同一個類別、同一個備註算同一樣，取中間的價格來比。每次金額差很多的（例如超市）不列；備註寫法不同會算成兩樣，可以到「設定 → 帳務 → 備註整理」合併。')));
  shelve(); let wide = info.clientWidth; sizeSoon(info, () => { if (info.clientWidth && Math.abs(info.clientWidth - wide) > 3) { wide = info.clientWidth; tell(); } }); requestAnimationFrame(() => { if (info.clientWidth && Math.abs(info.clientWidth - wide) > 3) { wide = info.clientWidth; tell(); } });
}
