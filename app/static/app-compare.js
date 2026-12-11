/* Reports > 月比月: this month against last month and the same month a year ago, category by category.
   With "整年" chosen it compares the year with the year before. */
'use strict';

function cmpDelta(cur, ref, kind) {
  const d = Math.round((cur - ref) * 100) / 100;
  if (!d) return { d: 0, pct: ref ? 0 : null, cls: '', text: ref || cur ? '持平' : '—' };
  const worse = kind === 'expense' ? d > 0 : d < 0;                       // spending more is red, earning more is green
  const pct = ref ? d / ref * 100 : null;
  return { d, pct, cls: worse ? 'neg' : 'pos', text: pct == null ? '新增' : `${pct > 0 ? '+' : '−'}${Math.abs(pct).toFixed(Math.abs(pct) < 10 ? 1 : 0)}%` };
}

async function drawCompare(out, r) {
  if (r.cmpMode === 'custom' || r.cmpMode === 'years') return drawCompareCustom(out, r);
  const d = await api('GET', `/api/reports/compare?year=${r.year}${r.month ? '&month=' + r.month : ''}&kind=${r.cmpKind}`);
  const base = d.base, kind = d.kind, kindWord = kind === 'expense' ? '支出' : '收入';
  const per = Object.fromEntries(d.periods.map((p) => [p.key, p.label]));
  const hasYoy = !!per.yoy;
  const prevName = d.month ? '上個月' : '去年', yoyName = '去年同月';
  const now = new Date();
  const running = d.month ? (d.year === now.getFullYear() && d.month === now.getMonth() + 1) : d.year === now.getFullYear();
  if (d.missing_rates.length) out.append(h('div', { class: 'rate-miss-row' }, rateMiss(d.missing_rates)));      // 1.80.7: a small ⓘ (the overview says it in full)

  const tile = (label, value, ref, refName) => {
    const dl = ref == null ? null : cmpDelta(value, ref, kind);
    return h('div', { class: 'tally-cell' }, h('span', { class: 'tally-label' }, label), h('b', { class: 'tally-val' }, num(value, base), h('span', { class: 'ccy' }, base)),
      dl ? h('span', { class: `hint cmp-d ${dl.cls}` }, dl.d ? `比${refName}${dl.d > 0 ? '多' : '少'} ${num(Math.abs(dl.d), base)}（${dl.text}）` : `和${refName}持平`) : null);
  };
  out.append(h('div', { class: 'tally', style: 'margin-top:14px', role: 'status' },
    tile(`${per.cur} ${kindWord}`, d.totals.cur, d.totals.prev, prevName),
    h('div', { class: 'tally-cell' }, h('span', { class: 'tally-label' }, `${per.prev}`), h('b', { class: 'tally-val' }, num(d.totals.prev, base), h('span', { class: 'ccy' }, base))),
    hasYoy ? h('div', { class: 'tally-cell' }, h('span', { class: 'tally-label' }, `${per.yoy}（${yoyName}）`), h('b', { class: 'tally-val' }, num(d.totals.yoy, base), h('span', { class: 'ccy' }, base)),
      (() => { const dl = cmpDelta(d.totals.cur, d.totals.yoy, kind); return h('span', { class: `hint cmp-d ${dl.cls}` }, `${d.month ? '本月' : '今年'}${dl.d ? (dl.d > 0 ? '多' : '少') + ' ' + num(Math.abs(dl.d), base) + `（${dl.text}）` : '持平'}`); })()) : null,
    running ? h('div', { class: 'tally-note hint' }, `${per.cur} 還沒結束，只算到今天，和整個${d.month ? '月' : '年'}比會偏低。`) : null));

  if (!d.rows.length) { out.append(h('div', { class: 'empty' }, h('b', null, `這幾個期間都沒有${kindWord}`), '換一個月份，或先記幾筆交易。')); return; }

  const top = d.rows.slice(0, 8);
  const cv = h('canvas', { role: 'img', 'aria-label': `各類別${kindWord}比較` });
  out.append(h('div', { class: 'chart-box', style: 'margin-top:14px' }, h('h2', null, `各類別${kindWord}（金額最高的 ${top.length} 個）`), h('div', { class: 'chart-wrap tall' }, cv)));
  const sets = [['cur', per.cur, css('--brass')], ['prev', per.prev, css('--ink-3')], ...(hasYoy ? [['yoy', per.yoy, OTHER_COLOR]] : [])];
  mkChart(cv, { type: 'bar', data: { labels: top.map((x) => x.category), datasets: sets.map(([k, label, color]) => ({ label, data: top.map((x) => x[k]), backgroundColor: color, borderRadius: 3 })) },
    options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: yAxis() },
      plugins: { tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}：${num(c.parsed.y, base)} ${base}` } } } } });

  const catCell = (c) => h('td', { class: 'name' }, c === '轉帳' ? typeChip('transfer') : c === '未分類' ? null : catChip(c, 'sm'), c);
  const dcells = (cur, ref) => { const dl = cmpDelta(cur, ref, kind); return [
    h('td', { class: `r ${dl.cls}` }, dl.d ? num(dl.d, base, true) : '—'), h('td', { class: `r muted ${dl.cls}` }, dl.d ? dl.text : '')]; };
  const total = { category: '合計', cur: d.totals.cur, prev: d.totals.prev, yoy: d.totals.yoy };
  const line = (x, cls = '') => h('tr', { class: cls }, x === total ? h('td', { class: 'name' }, h('b', null, '合計')) : catCell(x.category),
    h('td', { class: 'r' }, num(x.cur, base)), h('td', { class: 'r muted' }, num(x.prev, base)), ...dcells(x.cur, x.prev),
    ...(hasYoy ? [h('td', { class: 'r muted' }, num(x.yoy, base)), ...dcells(x.cur, x.yoy)] : []));
  out.append(h('div', { class: 'tablewrap', style: 'margin-top:14px' }, h('table', { class: 'ledger cmp' },
    h('thead', null, h('tr', null, h('th', null, '類別'), h('th', { class: 'r' }, per.cur), h('th', { class: 'r' }, per.prev), h('th', { class: 'r' }, `比${prevName}`), h('th', { class: 'r' }, ''),
      ...(hasYoy ? [h('th', { class: 'r' }, per.yoy), h('th', { class: 'r' }, `比${yoyName}`), h('th', { class: 'r' }, '')] : []))),
    h('tbody', null, d.rows.map((x) => line(x)), line(total, 'cmp-total')))));
}

// ---- hand-picked months: any 2 to 8 months side by side, every other month measured against one base month
const lastYears = (n) => { const ys = [...new Set([...(S.st.years || []), new Date().getFullYear()])].sort((a, b) => a - b).slice(-n); while (ys.length < 2) ys.unshift(ys[0] - 1); return ys.map(String); };
const ym = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
function lastMonths(n) {
  const out = [], d = new Date();
  for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(ym(x.getFullYear(), x.getMonth() + 1)); }
  return out;
}

async function drawCompareCustom(out, r) {
  const yearly = r.cmpMode === 'years';                                    // 自選年份: whole years side by side instead of months
  const unit = yearly ? '年' : '月', listKey = yearly ? 'years' : 'months';
  const now = new Date();
  if (yearly && (!r.years || !r.years.length)) r.years = lastYears(3);
  if (!yearly && (!r.months || !r.months.length)) r.months = lastMonths(2);
  const chosen = r[listKey];
  r.addY = r.addY || now.getFullYear(); r.addM = r.addM || now.getMonth() + 1;
  const years = [...new Set([...(S.st.years || []), now.getFullYear(), r.addY, ...chosen.map((x) => +String(x).slice(0, 4))])].sort((a, b) => a - b);
  const set = (list) => { r[listKey] = [...new Set(list)].sort().slice(-8); renderRoute(); };
  const panel = h('div', { class: 'cmp-pick' },
    h('div', { class: 'cmp-pick-row' }, h('span', { class: 'muted' }, yearly ? '要比較的年份：' : '要比較的月份：'),
      chosen.length ? h('span', { class: 'cmp-chips' }, chosen.map((m) => h('button', { type: 'button', class: 'tag-chip on', title: `移除這個${unit === '年' ? '年' : '月'}`, 'aria-label': `移除 ${m}`, onclick: () => set(chosen.filter((x) => x !== m)) }, `${m} ×`))) : h('span', { class: 'hint' }, '還沒選')),
    h('div', { class: 'cmp-pick-row' },
      h('select', { 'aria-label': '年', onchange: (e) => { r.addY = +e.target.value; } }, years.map((y) => h('option', { value: y, selected: y === r.addY }, `${y} 年`))),
      yearly ? null : h('select', { 'aria-label': '月', onchange: (e) => { r.addM = +e.target.value; } }, Array.from({ length: 12 }, (_, i) => h('option', { value: i + 1, selected: i + 1 === r.addM }, `${i + 1} 月`))),
      h('button', { class: 'btn sm', type: 'button', disabled: chosen.length >= 8, onclick: () => { const v = yearly ? String(r.addY) : ym(r.addY, r.addM); if (chosen.includes(v)) toast(`${v} 已經選了`, true); else set([...chosen, v]); } }, '加入'),
      h('span', { class: 'cmp-presets' }, ...(yearly ? [
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => set(lastYears(2)) }, '近 2 年'),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => set(lastYears(3)) }, '近 3 年'),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => set((S.st.years || []).slice(-8).map(String)) }, '全部有紀錄的年份')] : [
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => set(lastMonths(3)) }, '近 3 個月'),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => set(lastMonths(6)) }, '近 6 個月')]),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { r[listKey] = []; renderRoute(); } }, '清除'))),
    h('p', { class: 'hint', style: 'margin:0' }, yearly ? '最少 2 個、最多 8 個年份，年份可以不連續（例如 2022、2024、2026）。' : '最少 2 個、最多 8 個月，月份可以不連續（例如 3 月、7 月、11 月）。'));
  out.append(panel);
  if (chosen.length < 2) { out.append(h('div', { class: 'empty' }, h('b', null, `再選至少一個${yearly ? '年份' : '月份'}`), yearly ? '用上面的年份選單加入，或按「近 3 年」。' : '用上面的年月選單加入，或按「近 3 個月」。')); return; }

  const d = await api('GET', `/api/reports/compare?${listKey}=${chosen.join(',')}&kind=${r.cmpKind}`);
  const base = d.base, kind = d.kind, kindWord = kind === 'expense' ? '支出' : '收入';
  const keys = d.periods.map((p) => p.key), label = Object.fromEntries(d.periods.map((p) => [p.key, p.label]));
  let baseKey = (d.periods.find((p) => p.label === r.baseMonth) || d.periods[d.periods.length - 1]).key;
  r.baseMonth = label[baseKey];
  const now0 = new Date(), thisMonth = yearly ? String(now0.getFullYear()) : ym(now0.getFullYear(), now0.getMonth() + 1);
  if (d.missing_rates.length) out.append(h('div', { class: 'rate-miss-row' }, rateMiss(d.missing_rates)));      // 1.80.7: a small ⓘ (the overview says it in full)

  out.append(h('div', { class: 'cmp-pick-row', style: 'margin-top:12px' }, h('label', { class: 'field' }, h('span', null, yearly ? '拿哪一年當基準（其他年份和它比）' : '拿哪個月當基準（其他月份和它比）'),
    h('select', { onchange: (e) => { r.baseMonth = e.target.value; renderRoute(); } }, d.periods.map((p) => h('option', { value: p.label, selected: p.key === baseKey }, p.label))))));

  out.append(h('div', { class: 'tally', style: 'margin-top:10px', role: 'status' },
    ...keys.map((k) => {
      const dl = k === baseKey ? null : cmpDelta(d.totals[k], d.totals[baseKey], kind);
      return h('div', { class: 'tally-cell' }, h('span', { class: 'tally-label' }, k === baseKey ? `${label[k]}（基準）` : label[k]),
        h('b', { class: 'tally-val' }, num(d.totals[k], base), h('span', { class: 'ccy' }, base)),
        dl ? h('span', { class: `hint cmp-d ${dl.cls}` }, dl.d ? `比基準${dl.d > 0 ? '多' : '少'} ${num(Math.abs(dl.d), base)}（${dl.text}）` : '和基準持平') : null);
    }),
    d.periods.some((p) => p.label === thisMonth) ? h('div', { class: 'tally-note hint' }, `${thisMonth} 還沒結束，只算到今天，和整個${yearly ? '年' : '月'}比會偏低。`) : null));

  if (!d.rows.length) { out.append(h('div', { class: 'empty' }, h('b', null, `這幾個${yearly ? '年' : '月'}都沒有${kindWord}`), yearly ? '換幾個年份試試。' : '換幾個月份試試。')); return; }
  const top = d.rows.slice(0, 8);
  const cv = h('canvas', { role: 'img', 'aria-label': `各類別${kindWord}比較` });
  out.append(h('div', { class: 'chart-box', style: 'margin-top:14px' }, h('h2', null, `各類別${kindWord}（合計最高的 ${top.length} 個）`), h('div', { class: 'chart-wrap tall' }, cv)));
  mkChart(cv, { type: 'bar', data: { labels: top.map((x) => x.category), datasets: keys.map((k, i) => ({ label: label[k], data: top.map((x) => x[k]), backgroundColor: PALETTE[i % PALETTE.length], borderRadius: 3 })) },
    options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: yAxis() },
      plugins: { tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}：${num(c.parsed.y, base)} ${base}` } } } } });

  const catCell = (c) => h('td', { class: 'name' }, c === '轉帳' ? typeChip('transfer') : c === '未分類' ? null : catChip(c, 'sm'), c);
  const cell = (x, k) => {
    if (k === baseKey) return h('td', { class: 'r cmp-base' }, num(x[k], base));
    const dl = cmpDelta(x[k], x[baseKey], kind);
    return h('td', { class: 'r' }, num(x[k], base), dl.d ? h('em', { class: `cmp-sub ${dl.cls}` }, dl.text) : null);
  };
  const total = { category: '合計', ...d.totals };
  out.append(h('div', { class: 'tablewrap', style: 'margin-top:14px' }, h('table', { class: 'ledger cmp' },
    h('thead', null, h('tr', null, h('th', null, '類別'), ...keys.map((k) => h('th', { class: 'r' }, k === baseKey ? `${label[k]}（基準）` : label[k])))),
    h('tbody', null, d.rows.map((x) => h('tr', null, catCell(x.category), ...keys.map((k) => cell(x, k)))),
      h('tr', { class: 'cmp-total' }, h('td', { class: 'name' }, h('b', null, '合計')), ...keys.map((k) => cell(total, k)))))),
    h('p', { class: 'hint' }, `每個格子下方的小字是和基準${yearly ? '年份' : '月份'}相比的變化；支出變多標紅、收入變多標綠。`));
}

// ------------------------------------------------------------------ 1.80.9 年度回顧
// A year in one page: what came in, went out and was kept against the same days of the year before, each month (a tap on a month opens its
// pie), the categories that took the most, the biggest entries, the notes written most often and the days with no spending.
async function drawYearReview(out, r) {
  const d = await api('GET', `/api/reports/year?year=${r.year}`);
  const base = d.base;
  if (!d.has_data) { out.append(h('div', { class: 'empty' }, h('b', null, `${d.year} 年還沒有收支紀錄`), '換一個年份看看。')); return d.missing_rates; }
  const md = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
  const when = d.going ? `${d.year} 年 1/1 到 ${md(d.until)}` : `${d.year} 全年`;
  const vsPrev = (pct, upIsGood) => {
    if (pct == null || !d.has_prev) return d.has_prev ? '去年同期沒有' : '去年沒有紀錄可比';
    const v = Math.round(Math.abs(pct) * 1000) / 10;
    return `${pct > 0 ? '▲' : pct < 0 ? '▼' : ''} ${v}%（去年同期）`;
  };
  const tone = (pct, upIsGood) => (pct == null || !d.has_prev || !pct ? '' : (pct > 0) === upIsGood ? 'pos' : 'neg');
  const cell = (label, value, sub, cls, subCls) => h('div', { class: 'kpi' }, h('span', { class: 'kpi-label' }, label), h('b', { class: 'kpi-val num ' + (cls || '') }, value), h('small', { class: 'kpi-sub ' + (subCls || '') }, sub));
  out.append(h('p', { class: 'hint yr-when' }, `${when}・轉帳和代墊不算${d.going ? '・和去年同一段日子比' : ''}`));
  out.append(h('div', { class: 'kpis', role: 'group', 'aria-label': '這一年的重點數字' },
    cell('收入', num(d.income, base), vsPrev(d.pct.income), 'pos', tone(d.pct.income, true)),
    cell('支出', num(d.expense, base), vsPrev(d.pct.expense), 'neg', tone(d.pct.expense, false)),
    cell('存下來', num(d.net, base, true), d.keep != null ? `收入的 ${Math.round(d.keep * 1000) / 10}%` : '這段期間沒有收入', d.net >= 0 ? 'pos' : 'neg'),
    cell('每天平均花', num(Math.round(d.per_day), base), `${d.days} 天裡有 ${d.free_days} 天沒花錢`)));
  // each month: income and spending side by side; a tap opens that month's pie by category
  const cv = h('canvas', { role: 'img', 'aria-label': `${d.year} 每月收入與支出長條圖` });
  const lines = [];
  if (d.top_month) lines.push(h('li', null, '花最多的月份：', h('b', null, `${d.top_month} 月`), `（${num(d.months.expense[d.top_month - 1], base)} ${base}）`));
  if (d.low_month) lines.push(h('li', null, '最省的月份：', h('b', null, `${d.low_month} 月`), `（${num(d.months.expense[d.low_month - 1], base)} ${base}）`));
  out.append(h('div', { class: 'chart-box yr-months' }, h('h2', null, '每個月'), h('p', { class: 'hint' }, '點一個月，看那個月依類別的圓餅圖'),
    h('div', { class: 'chart-wrap' }, cv), lines.length ? h('ul', { class: 'yr-lines' }, lines) : null));
  mkChart(cv, { type: 'bar', data: { labels: Array.from({ length: 12 }, (_, i) => `${i + 1}月`), datasets: [
    { label: '收入', data: d.months.income, backgroundColor: css('--income'), borderRadius: 3 },
    { label: '支出', data: d.months.expense, backgroundColor: css('--expense'), borderRadius: 3 }] },
    options: { maintainAspectRatio: false, scales: { y: yAxis() },
      onClick: (e, els) => { const el = els && els[0]; if (!el) return; Object.assign(r, { kind: 'pie', group: 'category', span: '', month: el.index + 1 }); renderRoute(); },
      onHover: (e, els) => { const t = e && e.native && e.native.target; if (t) t.style.cursor = els && els.length ? 'pointer' : ''; },
      plugins: { tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}：${num(c.parsed.y, base)} ${base}` } } } } });
  // the categories that took the most
  if (d.top.length) {
    out.append(h('section', { class: 'section yr-top' }, h('div', { class: 'section-head' }, h('h2', null, '花最多的類別')),
      h('div', { class: 'rows' }, d.top.map((c) => h('div', { class: 'yr-row' },
        catChip(c.category), h('div', { class: 'yr-name' }, h('b', null, c.category),
          h('span', { class: 'yr-bar', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.max(2, Math.round(c.share * 100))}%` }))),
        h('div', { class: 'yr-amt' }, h('b', { class: 'num' }, num(c.total, base)), h('small', { class: c.new ? '' : c.pct > 0 ? 'neg' : c.pct < 0 ? 'pos' : '' },
          `${Math.round(c.share * 100)}%` + (!d.has_prev ? '' : c.new ? '・去年同期沒有' : c.pct == null ? '' : `・${c.pct > 0 ? '▲' : c.pct < 0 ? '▼' : ''} ${Math.round(Math.abs(c.pct) * 100)}%`))))))));
  }
  // the biggest single entries and the notes written most often
  const facts = [];
  if (d.biggest.length) facts.push(h('div', { class: 'chart-box yr-facts' }, h('h2', null, '最大的幾筆支出'), h('ol', { class: 'yr-list' }, d.biggest.map((b) =>
    h('li', null, h('span', { class: 'meta-line' }, h('span', { class: 'meta-part' }, md(b.time)), h('span', { class: 'meta-part' }, b.category), b.note ? h('span', { class: 'meta-part' }, b.note) : null),
      h('b', { class: 'num' }, `${num(b.amount, base)} ${base}`))))));
  if (d.notes.length) facts.push(h('div', { class: 'chart-box yr-facts' }, h('h2', null, '最常記的'), h('ol', { class: 'yr-list' }, d.notes.map((n) =>
    h('li', null, h('span', null, h('b', null, n.note), `　${n.count} 次`), h('span', { class: 'num' }, `共 ${num(n.total, base)} ${base}`))))));
  if (facts.length) out.append(h('div', { class: 'yr-grid' }, facts));
  out.append(h('p', { class: 'hint' }, `這${d.going ? '段期間' : '一年'}記了 ${d.entries.toLocaleString('zh-TW')} 筆收支。`));
  return d.missing_rates;
}

// ------------------------------------------------------------------ 1.81.1 報表存成圖片
// What the report shows now becomes one PNG: the title and period, the key numbers, each chart as drawn and the lines of its legend.
// The phone hands it to the share sheet (LINE, 相簿…) where it can, otherwise downloads it; the computer saves it in the exports folder.
async function reportImage(out, title) {
  const W = 1080, pad = 40, inner = W - pad * 2;
  const font = (typeof chartDefaults === 'function' && chartDefaults.font) || getComputedStyle(document.body).fontFamily;
  const bg = css('--surface') || '#ffffff', ink = css('--ink') || '#202427', ink2 = css('--ink-3') || '#6b7280', line = css('--line') || '#d4d4d8';
  const parts = [];
  // text as read on screen: little buttons (ⓘ 缺匯率) left out, a space before a currency tag (27,402 TWD)
  const readText = (el) => { if (!el) return ''; const k = el.cloneNode(true); k.querySelectorAll('button, .rate-miss').forEach((b) => b.remove()); k.querySelectorAll('.ccy').forEach((x) => x.prepend(' ')); return k.textContent.replace(/\s+/g, ' ').trim(); };
  for (const el of out.querySelectorAll('.kpis, .chart-box, .yr-top, .yr-facts, .cmp-box')) {
    if (el.closest('.chart-box') && el.closest('.chart-box') !== el) continue;
    if (el.classList.contains('kpis')) { parts.push({ kind: 'kpis', cells: [...el.querySelectorAll('.kpi')].map((k) => [readText(k.querySelector('.kpi-label')), readText(k.querySelector('.kpi-val'))]) }); continue; }
    const h2 = el.querySelector('h2');
    const cv = [...el.querySelectorAll('canvas')].find((c) => c.width > 10 && c.height > 10 && !c.closest('[hidden]'));
    const lines = [...el.querySelectorAll('.lg-row, .yr-row, .yr-list li, .one-line')].slice(0, 10).map((r) => {
      const n = r.querySelector('.lg-name, .yr-name b'), v = r.querySelector('.lg-val, .yr-amt b');
      // 1.81.2: the category's picture (its emoji image or uploaded picture, on its tinted circle) and the slice's colour dot
      const chip = r.querySelector('.cico'), img = chip && chip.querySelector('img.emo'), txt = chip && chip.querySelector('.emo.txt'), dot = r.querySelector('.lg-dot');
      const icon = chip ? { bg: chip.style.background || '', img: img && img.complete && img.naturalWidth ? img : null, text: txt ? txt.textContent : '' } : null;
      const line = n && v ? [readText(n), readText(v)] : [readText(r), ''];
      line.icon = icon; line.dot = dot ? dot.style.background || getComputedStyle(dot).backgroundColor : '';
      return line;
    });
    parts.push({ kind: 'box', title: readText(h2), cv, lines });
  }
  if (!parts.length) throw new Error('這個報表沒有可以存的圖');
  const heightOf = (p) => p.kind === 'kpis' ? 40 + Math.ceil(p.cells.length / 2) * 70 : 56 + (p.cv ? Math.round(inner * Math.min(1.1, p.cv.height / p.cv.width)) + 16 : 0) + p.lines.length * 34 + 20;
  const H = pad + 90 + parts.reduce((a, p) => a + heightOf(p) + 18, 0) + 40;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  let y = pad;
  g.fillStyle = ink; g.font = `700 40px ${font}`; g.textBaseline = 'top'; g.fillText(title, pad, y); y += 54;
  g.fillStyle = ink2; g.font = `400 22px ${font}`; g.fillText(`Tallomi　${new Date().toLocaleString('zh-TW', { hour12: false })}`, pad, y); y += 46;
  const fit = (t, w) => { if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; };
  for (const p of parts) {
    g.strokeStyle = line; g.lineWidth = 2; g.beginPath(); g.moveTo(pad, y); g.lineTo(W - pad, y); g.stroke(); y += 18;
    if (p.kind === 'kpis') {
      p.cells.forEach(([l, v], i) => { const x = pad + (i % 2) * (inner / 2), yy = y + Math.floor(i / 2) * 70;
        g.fillStyle = ink2; g.font = `400 22px ${font}`; g.fillText(fit(l, inner / 2 - 20), x, yy);
        g.fillStyle = ink; g.font = `700 32px ${font}`; g.fillText(fit(v, inner / 2 - 20), x, yy + 28); });
      y += Math.ceil(p.cells.length / 2) * 70 + 22;
      continue;
    }
    if (p.title) { g.fillStyle = ink; g.font = `700 28px ${font}`; g.fillText(fit(p.title, inner), pad, y); y += 46; }
    if (p.cv) { const h0 = Math.round(inner * Math.min(1.1, p.cv.height / p.cv.width)), w0 = Math.round(h0 * p.cv.width / p.cv.height); try { g.drawImage(p.cv, pad + (inner - w0) / 2, y, w0, h0); } catch { /* a picture that cannot be copied */ } y += h0 + 16; }
    for (const ln of p.lines) {
      const [l, v] = ln;
      let x = pad;
      if (ln.dot) { g.fillStyle = ln.dot; g.beginPath(); g.arc(x + 7, y + 13, 7, 0, Math.PI * 2); g.fill(); x += 22; }
      if (ln.icon) {
        if (ln.icon.bg) { g.fillStyle = ln.icon.bg; g.beginPath(); g.arc(x + 15, y + 13, 15, 0, Math.PI * 2); g.fill(); }
        try { if (ln.icon.img) g.drawImage(ln.icon.img, x + 4, y + 2, 22, 22); else if (ln.icon.text) { g.font = `400 20px ${font}`; g.fillStyle = ink; g.fillText(ln.icon.text, x + 4, y + 2); } } catch { /* a picture that cannot be copied */ }
        x += 38;
      }
      g.fillStyle = ink; g.font = `400 24px ${font}`; g.fillText(fit(l, v ? inner * 0.62 - (x - pad) : inner - (x - pad)), x, y);
      if (v) { g.font = `600 24px ${font}`; const w = g.measureText(v).width; g.fillText(v, W - pad - w, y); }
      y += 34;
    }
    y += 20;
  }
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
  const name = `tallomi_${title.replace(/[^\w一-鿿-]+/g, '_').slice(0, 40)}_${ymd(new Date()).replace(/-/g, '')}.png`;
  // 1.81.2: copied to the clipboard where the browser allows it (paste straight into LINE), and on the computer also saved as a file
  let copied = false;
  try {                                              // (never waits long: a browser that asks for permission or hangs is skipped after 2 s)
    if (navigator.clipboard && window.ClipboardItem) copied = await Promise.race([navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(() => true), new Promise((ok) => setTimeout(() => ok(false), 2000))]);
  } catch { copied = false; }
  if (!S.st.remote && !window.PW_PHONE && !S.st.phone) {                                  // the computer: into the exports folder too
    const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
    const res = await api('POST', '/api/export/image', { name, data });
    toast(copied ? '已複製圖片，可以直接貼到 LINE；也存了一份在匯出資料夾' : `已存成圖片：${res.path}`, false,
      { label: '打開資料夾', run: () => api('POST', '/api/open-folder', { which: 'exports' }) });
    return;
  }
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  saveBlob(name, blob); toast(copied ? `已複製圖片，也下載了一份（${name}）` : `已存成圖片（${name}）`);
}
