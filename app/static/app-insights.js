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
// 存下來 (or, when more went out than came in, 動用存款 joins on the left). Each band is as thick as its money. A tap on a category opens its entries.
function drawFlow(out, d, onPick) {
  const base = d.base, inc = d.income.groups.filter((g) => g.total > 0), exp = d.expense.groups.filter((g) => g.total > 0);
  const tin = inc.reduce((s, g) => s + g.total, 0), tout = exp.reduce((s, g) => s + g.total, 0);
  const left = inc.map((g) => ({ label: g.label, v: g.total, kind: 'income', g })), right = exp.map((g) => ({ label: g.label, v: g.total, kind: 'expense', g }));
  if (tin > tout) right.push({ label: '存下來', v: tin - tout, kind: 'saved' });
  else if (tout > tin) left.push({ label: '動用存款', v: tout - tin, kind: 'draw' });
  const total = Math.max(tin, tout);
  const box = h('div', { class: 'chart-box flow-box' }, h('h2', null, '錢從哪裡來、到哪裡去', h('span', { class: 'total' }, `收入 ${num(tin, base)}　支出 ${num(tout, base)}${ccyTail(base)}`)));
  if (!total) { box.append(h('div', { class: 'empty' }, '這段期間沒有收入或支出。')); out.append(box); return; }
  const phone = typeof isPhone === 'function' && isPhone();
  const W = phone ? 360 : 720, rows = Math.max(left.length, right.length), H = Math.max(220, rows * (phone ? 36 : 34) + 20);
  const gap = 6, colW = phone ? 10 : 14, lx = phone ? 96 : 170, rx = W - (phone ? 96 : 170) - colW, mx = (lx + rx) / 2 - colW / 2;
  const scale = (H - 20 - gap * (rows - 1)) / total;
  const place = (list, x) => { let y = 10; return list.map((n) => { const hgt = Math.max(2, n.v * scale); const o = { ...n, x, y, h: hgt }; y += hgt + gap; return o; }); };
  const L = place(left, lx), R = place(right, rx);
  // 1.81.90: thin bands next to each other wrote their names over one another; the words keep two lines apart, a hair line goes to a moved one
  const words = (list) => {
    const step = 28, top = 14, bottom = H - 14;
    list.forEach((n, i) => { n.ty = Math.max(top, n.y + n.h / 2, i ? list[i - 1].ty + step : 0); });
    for (let i = list.length - 1, lim = bottom; i >= 0; i--, lim = list[i + 1].ty - step) list[i].ty = Math.min(list[i].ty, lim);
  };
  words(L); words(R);
  const mH = total * scale, mY = (H - mH) / 2;
  const svg = insEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'flow-svg', role: 'img',
    'aria-label': `收入 ${left.map((n) => `${n.label} ${num(n.v, base)}`).join('、')}；支出 ${right.map((n) => `${n.label} ${num(n.v, base)}`).join('、')}` });
  const band = (x0, y0, h0, x1, y1, cls) => { const c = (x0 + x1) / 2; return insEl('path', { class: 'flow-band ' + cls, d: `M${x0},${y0} C${c},${y0} ${c},${y1} ${x1},${y1} L${x1},${y1 + h0} C${c},${y1 + h0} ${c},${y0 + h0} ${x0},${y0 + h0} Z` }); };
  let at = mY;
  L.forEach((n) => { svg.append(band(n.x + colW, n.y, n.h, mx, at, n.kind)); at += n.h; });
  at = mY;
  R.forEach((n) => { svg.append(band(mx + colW, at, n.h, n.x, n.y, n.kind)); at += n.h; });
  svg.append(insEl('rect', { x: mx, y: mY, width: colW, height: mH, rx: 3, class: 'flow-mid' }));
  const node = (n, side) => {
    const g = insEl('g', { class: 'flow-node ' + n.kind + (n.g && onPick ? ' tap' : ''), tabindex: n.g && onPick ? 0 : null, role: n.g && onPick ? 'button' : null });
    g.append(insEl('rect', { x: n.x, y: n.y, width: colW, height: n.h, rx: 3 }));
    const mid = n.y + n.h / 2, ty = n.ty, off = Math.abs(ty - mid) > 5, d = off ? 14 : 6, tx = side === 'L' ? n.x - d : n.x + colW + d;
    if (off) g.append(insEl('path', { class: 'flow-lead', d: side === 'L' ? `M${n.x},${mid} L${n.x - 11},${ty}` : `M${n.x + colW},${mid} L${n.x + colW + 11},${ty}` }));
    const anchor = side === 'L' ? 'end' : 'start';
    g.append(insEl('text', { x: tx, y: ty - 1, 'text-anchor': anchor, class: 'flow-name' }, n.label));
    g.append(insEl('text', { x: tx, y: ty + 12, 'text-anchor': anchor, class: 'flow-val' }, `${num(n.v, base)}・${Math.round(n.v / total * 100)}%`));
    if (n.g && onPick) { const go = () => onPick(n.g, n.kind); g.addEventListener('click', go); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); }
    svg.append(g);
  };
  L.forEach((n) => node(n, 'L')); R.forEach((n) => node(n, 'R'));
  box.append(h('div', { class: 'flow-wrap' }, svg),
    h('p', { class: 'hint' }, tin >= tout ? `收入的 ${Math.round((tin - tout) / tin * 100)}% 存下來。` : `支出比收入多 ${num(tout - tin, base)}${ccyTail(base)}，從存款補上。`, onPick ? '點一個類別看那些交易。' : ''));
  out.append(box);
}
