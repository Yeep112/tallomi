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
      `，再加減定期交易，和不是定期的平常花費（過去 6 個月的中位數扣掉定期支出，一個月約 ${num(d.ahead.variable, base)}）。只是估計。`));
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
      : ['預備金：現金與銀行夠付 ', h('b', { class: 'num ' + (em.months < 3 ? 'neg' : em.months >= 6 ? 'pos' : '') }, `${em.months} 個月`), `的平常支出（平常一個月約 ${num(em.usual, base)}${ccyTail(base)}）。`,
        em.months < 3 ? h('span', { class: 'muted' }, '一般建議至少 3～6 個月。') : null]),
    short ? h('p', { class: 'ins-warn', role: 'note' }, `照現在的定期交易和平常花費，${insMonth(short.ym)}底現金與銀行可能會不夠（約 ${num(short.end, base)}${ccyTail(base)}）。`) : null,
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
  box.append(h('h2', null, '錢從哪裡來、到哪裡去', title)); out.append(box);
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
    const [y, m] = ym ? ym.split('-') : [d.year, d.month], q = new URLSearchParams({ year: y, group_by: 'category', kind, label: g.label }); if (m) q.set('month', +m); if (d.start) { q.set('from', d.start); q.set('to', d.end); } (g.members || []).forEach((x) => q.append('member', x));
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
      g.append(insEl('rect', { x: side === 'R' ? n.x : 0, y: n.ty - slot0 / 2, width: side === 'R' ? W - n.x : inside ? mx : n.x + colW, height: slot0, class: 'flow-hit' }),
        insEl('rect', { x: n.x, y: n.y, width: colW, height: n.h, rx: Math.min(3, n.h / 2), class: 'flow-bar' }), ...(bud ? [insEl('rect', { x: n.x, y: n.y, width: colW, height: Math.max(3, n.h * (1 - 1 / bud.ratio)), rx: Math.min(3, n.h / 2), class: 'flow-over' })] : []),
        ...(src ? [insEl('image', { href: src, x: side === 'R' ? tx : tx - 18, y: n.ty - 13, width: 18, height: 18, preserveAspectRatio: 'xMidYMid slice' })] : []),
        insEl('text', { x: tx + sx, y: n.ty - 2, 'text-anchor': anchor, class: 'flow-name' }, flowFit(n.label + (n.more && !frame ? ' ›' : ''), side === 'R' ? (tw ? n.x + 190 : W) - tx - px : inside ? mx - tx - 4 : n.x - 7 - px)));
      const val = insEl('text', { x: tx + sx, y: n.ty + 13, 'text-anchor': anchor, class: 'flow-val' }, `${num(frame ? Math.round(n.v) : n.v, base)}・${pct(n.v, total)}%`);
      if (go != null) val.append(insEl('tspan', { dx: 5, class: good ? 'good' : 'bad' }, phone ? (go > 0 ? '▲' : '▼') : `${go > 0 ? '▲' : '▼'}${Math.min(999, Math.abs(go))}%`));
      if (bud) val.append(insEl('tspan', { dx: 5, class: 'bad' }, phone ? '超支' : '超過預算')); g.append(val);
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
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { const w = Math.round(wrap.clientWidth); if (w && Math.abs(w - wide) > 3) paint(first && Date.now() - began < 700); }).observe(wrap);
  Promise.resolve(opts.before).then((b) => { if (b && b.d && box.isConnected && !prev) { prev = b; all(); } }, () => {});
  Promise.resolve(opts.months).then(setMonths, () => {});
}
// a name that is wider than its place ends in … (measured with the page's own letters)
let FLOW_PEN = null; const FLOW_FITS = new Map();
function flowFit(text, room) {
  FLOW_PEN = FLOW_PEN || document.createElement('canvas').getContext('2d');
  FLOW_PEN.font = `13px ${getComputedStyle(document.body).fontFamily}`;
  const wide = (t) => FLOW_PEN.measureText(t).width + t.length * .3; let t = text;      // (the round letters stand a little apart)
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
  return { vs, d: await api('GET', `/api/reports/breakdown?from=${from}&to=${to}&group_by=category&max=30`) };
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
async function drawFixed(out) {
  const got = await api('GET', '/api/recurring'), sum = got.summary || {}, base = sum.base || S.st.base, year = sum.each_year || {}, tail = ccyTail(base);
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
  const each = (r) => `${{ weekly: '每週', monthly: '每月', yearly: '每年' }[r.freq] || ''} ${num(Number(r.amount), r.currency)}${ccyTail(r.currency)}`, edit = (r) => openRecurringEditor(r, () => renderRoute());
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
  paint(true);
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { const w = Math.round(wrap.clientWidth); if (w && Math.abs(w - wide) > 3) paint(false); }).observe(wrap);
}
