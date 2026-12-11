/* 月曆: every day of the month with its net amount (income minus expense); tap a day to see its entries and add one on that day. */
'use strict';

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const CAL_WEEK = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'];

// 12,345 -> "12,345"; 120,000 -> "12萬" (the cells are narrow)
function calAmount(v) {
  const a = Math.abs(v);
  if (a >= 100000) return `${(a / 10000).toFixed(a >= 1000000 ? 0 : 1).replace(/\.0$/, '')}萬`;
  return num(a, S.st.base);
}

// Long press a day (or right click it): choose what to write on that day - spending is the plain tap, this adds income and transfer.
function dayMenu(key) {
  S.calHold = Date.now(); S.calSkip = true;
  const dlg = openDialog({ title: `${key.slice(5).replace('-', '/')} 要記哪一種？`, body: h('div', { class: 'cat-menu-list' },
    h('button', { class: 'btn cat-menu-item', type: 'button', onclick: () => { dlg.close(); openEventDialog(null, { date: key }); } }, h('span', { 'aria-hidden': 'true' }, '📅'), '新增行程'),
    ...[['🧾', '支出', 'expense'], ['💰', '收入', 'income'], ['🔁', '轉帳', 'transfer']].map(([ico, label, type]) =>
      h('button', { class: 'btn cat-menu-item', type: 'button', onclick: () => { dlg.close(); openQuickAdd({ type, date: key }); } }, h('span', { 'aria-hidden': 'true' }, ico), `記一筆${label}`)),
    h('button', { class: 'btn cat-menu-item', type: 'button', onclick: async () => {
      dlg.close();
      const c = S.cal; if (!c) return;
      c.sel = key; c.y = +key.slice(0, 4); c.m = +key.slice(5, 7);
      await renderRoute();
      const p = document.querySelector('.cal-day'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } }, h('span', { 'aria-hidden': 'true' }, '📋'), '看這天明細')) });
}
function holdDay(e, key, day) {
  S.calSkip = false;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const x0 = e.clientX, y0 = e.clientY;
  const off = () => { clearTimeout(timer); document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', off); document.removeEventListener('pointercancel', off); };
  const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) off(); };               // moved: it is a scroll, not a press
  const timer = setTimeout(() => { off(); dayMenu(key); }, 500);
  document.addEventListener('pointermove', mv); document.addEventListener('pointerup', off); document.addEventListener('pointercancel', off);
}

// 1.80.7: a month's entries and events, kept for a few minutes while the book has not changed (S.rev), and the months on either side asked for
// in the background once a month is on screen — so ‹ › (and the swipe) show the next month at once instead of waiting for the computer.
const CAL_KEEP = new Map(), CAL_KEEP_MS = 5 * 60 * 1000;
function calRange(y, m) {
  const first = new Date(y, m - 1, 1), start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const lastDay = new Date(y, m, 0), weeks = Math.ceil(((first.getDay() + 6) % 7 + lastDay.getDate()) / 7);
  const end = new Date(start); end.setDate(start.getDate() + weeks * 7 - 1);
  return { start, end, weeks, first, lastDay };
}
function calKey(y, m) { return `${y}-${m}|${S.st.prefs.count_transfers ? 1 : 0}`; }
function calFetch(y, m) {
  const { start, end } = calRange(y, m);
  const qs = new URLSearchParams({ group: 'day', from: ymd(start), to: ymd(end), limit: 1000, transfers: S.st.prefs.count_transfers ? '1' : '0' });
  // 1.81.0: and what is still coming on the days after today (recurring entries, credit-card payment days), shown faintly
  const tmr = new Date(); tmr.setDate(tmr.getDate() + 1);
  const upFrom = ymd(start) > ymd(tmr) ? ymd(start) : ymd(tmr);
  const up = upFrom <= ymd(end) ? api('GET', `/api/upcoming?from=${upFrom}&to=${ymd(end)}`).catch(() => ({ items: [] })) : Promise.resolve({ items: [] });
  return Promise.all([api('GET', `/api/transactions?${qs}`), evRange(ymd(start), ymd(end)), up]);      // 1.77.0: the events of the same weeks
}
// 1.81.0: an expected amount in a day's small box: 1.5萬 from ten thousand up (the box is narrow on a phone)
function calUpAmount(v) { const a = Math.abs(v); if (isHidden()) return num(a, S.st.base); return a >= 10000 ? `${+(a / 10000).toFixed(1)}萬` : num(Math.round(a), S.st.base); }
// 1.81.0: one expected event as a short line (the cell's label and the day under the grid)
function calUpText(u, base) {
  const word = u.kind === 'card' ? '信用卡繳款' : u.type === 'income' ? '定期收入' : u.type === 'transfer' ? '定期轉帳' : '定期支出';
  const amt = u.amount == null ? '金額還不知道' : `${u.type === 'income' ? '+' : u.type === 'transfer' ? '' : '−'}${num(u.amount, u.currency || base)} ${u.currency || base}`;
  return { word, amt };
}
async function calMonthData(y, m) {
  const k = calKey(y, m), kept = CAL_KEEP.get(k);
  if (kept && kept.rev === (S.rev || 0) && Date.now() - kept.at < CAL_KEEP_MS) return kept.data;
  const data = await calFetch(y, m);
  CAL_KEEP.set(k, { rev: S.rev || 0, at: Date.now(), data });
  return data;
}
function calWarm(y, m) {
  const run = () => [-1, 1].forEach((n) => {
    const x = new Date(y, m - 1 + n, 1), yy = x.getFullYear(), mm = x.getMonth() + 1, k = calKey(yy, mm), kept = CAL_KEEP.get(k), rev = S.rev || 0;
    if (kept && kept.rev === rev && Date.now() - kept.at < CAL_KEEP_MS) return;
    calFetch(yy, mm).then((data) => { if ((S.rev || 0) === rev) CAL_KEEP.set(k, { rev, at: Date.now(), data }); }).catch(() => {});
  });
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1500 }); else setTimeout(run, 400);
  for (const [k, v] of CAL_KEEP) if (Date.now() - v.at > CAL_KEEP_MS) CAL_KEEP.delete(k);
}
async function viewCalendar(view) {
  if (!S.vsHere.cal) {                                    // 1.77.5: the month the other device (or last time) was on; "this month" stays this month
    S.vsHere.cal = true;
    const v = vsGet('cal');
    if (v && v.when === 'fixed' && Number.isInteger(v.y) && Number.isInteger(v.m) && v.m >= 1 && v.m <= 12) S.cal = { y: v.y, m: v.m, sel: '' };
    else if (v && v.when === 'cur') { const n = new Date(); S.cal = { y: n.getFullYear(), m: n.getMonth() + 1, sel: S.cal && S.cal.sel && S.cal.sel.slice(0, 7) === ymd(n).slice(0, 7) ? S.cal.sel : ymd(n) }; }
  }
  const c = S.cal || (S.cal = { y: new Date().getFullYear(), m: new Date().getMonth() + 1, sel: ymd(new Date()) });
  { const n = new Date(); vsSave('cal', { y: c.y, m: c.m, when: c.y === n.getFullYear() && c.m === n.getMonth() + 1 ? 'cur' : 'fixed' }); }
  const first = new Date(c.y, c.m - 1, 1), start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));                       // the grid starts on the Monday on or before the 1st
  const lastDay = new Date(c.y, c.m, 0), weeks = Math.ceil(((first.getDay() + 6) % 7 + lastDay.getDate()) / 7);
  const end = new Date(start); end.setDate(start.getDate() + weeks * 7 - 1);
  const [d, ev, up] = await calMonthData(c.y, c.m);                    // 1.80.7: from the months kept a moment ago when nothing changed since
  const upByDay = {};
  ((up && up.items) || []).forEach((u) => { (upByDay[u.date] = upByDay[u.date] || []).push(u); });
  const evByDay = {};
  (ev.items || []).forEach((o) => { for (let k = o.occ; k <= o.end && k <= ymd(end); k = evAddDays(k, 1)) (evByDay[k] = evByDay[k] || []).push(o); });
  const phone = isPhone();
  const base = d.totals.base, days = Object.fromEntries((d.groups || []).map((g) => [g.key, g]));
  const byDay = {};
  d.items.forEach((t) => { (byDay[t.time.slice(0, 10)] = byDay[t.time.slice(0, 10)] || []).push(t); });
  const inMonth = (key) => key.slice(0, 7) === `${c.y}-${String(c.m).padStart(2, '0')}`;
  let inc = 0, exp = 0;
  Object.values(days).forEach((g) => { if (inMonth(g.key)) { inc += g.income; exp += g.expense; } });
  const today = ymd(new Date());
  // 1.80.7 熱度: each day's spending as a shade (the busiest day of the month darkest); kept on this device
  const heat = lsGet('pw_cal_heat') === '1';
  const maxExp = Math.max(1, ...Object.values(days).filter((g) => inMonth(g.key)).map((g) => g.expense || 0));
  const weekSum = !phone;                                              // 1.80.7: a computer has room for 「這週」 at the end of each week
  const go = (n) => { const x = new Date(c.y, c.m - 1 + n, 1); c.y = x.getFullYear(); c.m = x.getMonth() + 1; c.sel = ''; renderRoute(); };

  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const day = new Date(start); day.setDate(start.getDate() + i);
    const key = ymd(day), g = days[key], out = !inMonth(key);
    const net = g ? g.net : 0, has = g && g.count > 0, evs = evByDay[key] || [], ups = upByDay[key] || [];
    const upOut = ups.reduce((a, u) => a + (u.type === 'income' || u.type === 'transfer' || u.base_amount == null ? 0 : u.base_amount), 0);
    const upIn = ups.reduce((a, u) => a + (u.type === 'income' && u.base_amount != null ? u.base_amount : 0), 0);
    const lvl = heat && g && !out && g.expense ? Math.sqrt(g.expense / maxExp) : 0;
    cells.push(h('button', { type: 'button', class: `cal-cell${out ? ' out' : ''}${key === today ? ' today' : ''}${key === c.sel ? ' sel' : ''}${evs.length ? ' has-ev' : ''}${lvl ? ' hot' : ''}`, 'aria-pressed': String(key === c.sel),
      style: lvl ? `--heat:${(lvl * 100).toFixed(0)}%` : null,
      'aria-label': `${key}${has ? `，淨額 ${num(net, base, true)}，${g.count} 筆` : '，沒有交易'}${evs.length ? `，${evs.length} 個行程：${evs.map((o) => o.title).join('、')}` : ''}${ups.length ? `，預計：${ups.map((u) => `${u.name} ${calUpText(u, base).amt}`).join('、')}` : ''}`,
      onclick: () => {
        if (S.calSkip && Date.now() - (S.calHold || 0) < 3000) { S.calSkip = false; return; }   // the click that ends a long press
        // 1.77.0: the first tap shows the day (its events and entries) under the grid; tapping the chosen day again records a spending on it
        if (key === c.sel && !out) { openQuickAdd({ date: key }); return; }
        c.sel = key; if (out) { c.y = day.getFullYear(); c.m = day.getMonth() + 1; }
        renderRoute().then(() => { const p = document.querySelector('.cal-day'); if (p && isPhone()) p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
      },
      onpointerdown: (e) => holdDay(e, key, day), oncontextmenu: (e) => { e.preventDefault(); if (Date.now() - (S.calHold || 0) > 800) dayMenu(key); } },
      h('span', { class: 'cal-d' }, String(day.getDate())),
      has ? h('span', { class: 'cal-nums' },
        g.income ? h('span', { class: 'cal-in' }, '+' + calAmount(g.income)) : null,
        g.expense ? h('span', { class: 'cal-out' }, '−' + calAmount(g.expense)) : null,
        g.income && g.expense ? h('span', { class: `cal-net ${net < 0 ? 'neg' : 'pos'}` }, (net < 0 ? '−' : net > 0 ? '+' : '') + calAmount(net)) : null,
        !g.income && !g.expense ? h('span', { class: 'cal-net' }, '0') : null) : null,
      evCellMarks(evs, phone),
      ups.length && !has ? h('span', { class: 'cal-up', 'aria-hidden': 'true', title: ups.map((u) => `${calUpText(u, base).word}：${u.name} ${calUpText(u, base).amt}`).join('\n') },
        upOut ? h('span', { class: 'cal-up-out' }, '−' + calUpAmount(upOut)) : null, upIn ? h('span', { class: 'cal-up-in' }, '+' + calUpAmount(upIn)) : null,
        !upOut && !upIn ? h('span', { class: 'cal-up-mark' }, ups.some((u) => u.kind === 'card') ? '繳' : '定') : null) : null,
      has ? h('span', { class: 'cal-dot', 'aria-hidden': 'true' }) : null));
    if (weekSum && i % 7 === 6) {                                       // the week that just ended (only the days of this month)
      let wi = 0, wo = 0;
      for (let k = i - 6; k <= i; k++) { const dd = new Date(start); dd.setDate(start.getDate() + k); const gg = days[ymd(dd)]; if (gg && inMonth(gg.key)) { wi += gg.income; wo += gg.expense; } }
      cells.push(h('div', { class: 'cal-wk', 'aria-label': `這週收入 ${num(wi, base)}，支出 ${num(wo, base)}` },
        wi ? h('span', { class: 'cal-in' }, '+' + calAmount(wi)) : null, wo ? h('span', { class: 'cal-out' }, '−' + calAmount(wo)) : null,
        wi && wo ? h('span', { class: `cal-net ${wi - wo < 0 ? 'neg' : 'pos'}` }, (wi - wo < 0 ? '−' : '+') + calAmount(wi - wo)) : null,
        !wi && !wo ? h('span', { class: 'muted' }, '—') : null));
    }
  }

  const picker = h('input', { class: 'cal-picker', tabindex: '-1', 'aria-hidden': 'true', type: 'month', value: `${c.y}-${String(c.m).padStart(2, '0')}`, 'aria-label': '跳到某個月', onchange: (e) => {
    const v = e.target.value; if (/^\d{4}-\d{2}$/.test(v)) { c.y = +v.slice(0, 4); c.m = +v.slice(5); c.sel = ''; renderRoute(); } } });
  const intro = pageIntro('每一天標出當天的收入（綠）、支出（紅）和行程（彩色）。點某一天，下方列出那天的行程和明細；再點一次同一天就直接記一筆支出。長按（電腦可按右鍵）可以新增行程、記收入或轉帳。點行程可以看詳細、記這次花費或分帳。');
  view.append(
    h('div', { class: 'page-head' }, h('div', null, h('h1', null, '月曆', eyeButton('calendar'), intro.btn), intro.p)),
    h('div', { class: 'cal-top' },
      h('div', { class: 'month-nav cal-nav', role: 'group', 'aria-label': '切換月份' },
        h('button', { class: 'btn sm ghost', type: 'button', 'aria-label': '上一個月', onclick: () => go(-1) }, '‹'),
        h('button', { class: 'cal-title', type: 'button', title: '點一下跳到某個月', onclick: () => { try { picker.showPicker(); } catch (e) { picker.focus(); picker.click(); } } }, `${c.y} 年 ${c.m} 月`),
        picker,
        h('button', { class: 'btn sm ghost', type: 'button', 'aria-label': '下一個月', onclick: () => go(1) }, '›'),
        h('button', { class: 'btn sm', type: 'button', onclick: () => { const t = new Date(); c.y = t.getFullYear(); c.m = t.getMonth() + 1; c.sel = ymd(t); renderRoute(); } }, '今天')),
      h('span', { class: 'cal-acts' },
        h('button', { class: 'btn sm' + (heat ? ' primary' : ''), type: 'button', 'aria-pressed': String(heat), title: '用顏色深淺看每天花多少', onclick: () => { lsSet('pw_cal_heat', heat ? '0' : '1'); renderRoute(); } }, '熱度'),
        h('button', { class: 'btn sm primary cal-add-ev', type: 'button', onclick: () => openEventDialog(null, { date: c.sel || (inMonth(today) ? today : ymd(first)) }) }, '＋ 行程'))),
    h('div', { class: 'cal' + (heat ? ' heat' : '') + (weekSum ? ' with-wk' : ''), role: 'group', 'aria-label': `${c.y} 年 ${c.m} 月` },
      h('div', { class: 'cal-week', 'aria-hidden': 'true' }, CAL_WEEK.map((w) => h('span', null, w)), weekSum ? h('span', { class: 'cal-wk-h' }, '這週') : null),
      h('div', { class: 'cal-grid' }, cells),
      h('div', { class: 'cal-sum' },
        h('div', null, h('span', { class: 'muted' }, '收入'), h('b', { class: 'pos num' }, num(inc, base))),
        h('div', null, h('span', { class: 'muted' }, '支出'), h('b', { class: 'neg num' }, num(exp, base))),
        h('div', null, h('span', { class: 'muted' }, '結餘'), h('b', { class: 'num ' + (inc - exp >= 0 ? 'pos' : 'neg') }, num(inc - exp, base, true)))),
      calEventSum(ev, inMonth, today), calUpSum(up, inMonth, base)),
    transfersSwitch(S.st.prefs.count_transfers ? '已把轉帳算進來：轉出算支出、轉入算收入，每天的數字和上面的合計都含轉帳' : '轉帳不算收支，月曆只看收入和支出'));
  // phone: slide the month grid left for the next month, right for the one before
  const cal = view.querySelector('.cal');
  if (cal && isPhone() && onTouch()) {
    let st = null;
    cal.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch' || !e.isPrimary) return; const W = document.documentElement.clientWidth; st = (e.clientX < 22 || e.clientX > W - 22 || calEdge(e.clientX)) ? null : { x: e.clientX, y: e.clientY }; });
    cal.addEventListener('pointerup', (e) => {
      if (!st) return; const dx = e.clientX - st.x, dy = e.clientY - st.y; st = null;
      if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.6) { S.calSwiped = Date.now(); go(dx < 0 ? 1 : -1); }
    });
    cal.addEventListener('pointercancel', () => { st = null; });
    cal.addEventListener('click', (e) => { if (Date.now() - (S.calSwiped || 0) < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  if (d.total > d.items.length) view.append(h('div', { class: 'hint' }, `這個月份的交易太多，月曆只列出最近的 ${d.items.length} 筆明細；每天的淨額仍然是完整的。`));
  calWarm(c.y, c.m);

  if (c.sel) {
    const list = (byDay[c.sel] || []).slice().reverse(), g = days[c.sel];
    const wd = CAL_WEEK[(new Date(`${c.sel}T00:00:00`).getDay() + 6) % 7], md = c.sel.slice(5).replace('-', '/');
    view.append(h('section', { class: 'section cal-day' },
      h('div', { class: 'section-head' },
        h('h2', null, `${md}　${wd}`, g ? h('span', { class: 'cal-day-net' }, `　淨額 `, h('b', { class: 'num ' + (g.net >= 0 ? 'pos' : 'neg') }, num(g.net, base, true))) : null),
        h('span', { class: 'head-btns' },
          h('button', { class: 'btn', type: 'button', id: 'cal-day-ev', onclick: () => openEventDialog(null, { date: c.sel }) }, '＋ 行程'),
          h('button', { class: 'btn primary', type: 'button', id: 'cal-day-tx', onclick: () => openQuickAdd({ date: c.sel }) }, '＋ 記一筆'))),
      h('h3', { class: 'cal-day-h' }, '行程'),
      evDaySection(c.sel, ev.items || [], null),
      (upByDay[c.sel] || []).length ? h('h3', { class: 'cal-day-h' }, '預計（還沒發生）') : null,
      (upByDay[c.sel] || []).length ? h('ul', { class: 'cal-up-list' }, upByDay[c.sel].map((u) => { const t = calUpText(u, base); return h('li', { class: 'cal-up-row' },
        h('span', { class: 'cal-up-word' }, t.word), h('b', null, u.name), h('span', { class: 'hint' }, u.kind === 'card' ? (u.known ? '這期還沒繳的' : '下一期，結帳後才知道金額') : u.account),
        h('span', { class: 'num cal-up-amt' + (u.type === 'income' ? ' pos' : u.type === 'transfer' ? '' : ' neg') }, t.amt)); })) : null,
      h('h3', { class: 'cal-day-h' }, '收支'),
      list.length ? pickableList(list) : h('div', { class: 'empty' }, h('b', null, '這一天還沒有交易'), `按「＋ 記一筆」，或再點一次月曆上的 ${md}，直接記在這一天。`)));
  }
}

// 1.77.0 — under the month's totals: how many events this month and what the ones still ahead are expected to cost
function calEventSum(ev, inMonth, today) {
  const mine = (ev.items || []).filter((o) => inMonth(o.occ));
  if (!mine.length) return null;
  const ahead = mine.filter((o) => o.occ >= today && o.budget && !o.linked);
  const planned = ahead.reduce((s, o) => s + Number(o.budget), 0);
  return h('div', { class: 'cal-evsum' }, h('span', null, `這個月 ${mine.length} 個行程`),
    planned ? h('span', null, `還沒到的預計花 `, h('b', { class: 'num' }, num(planned, ev.base || S.st.base))) : null);
}

// 1.81.0 — under the month's totals: what the recurring entries and card payments still to come this month add up to
function calUpSum(up, inMonth, base) {
  const mine = ((up && up.items) || []).filter((u) => inMonth(u.date) && u.base_amount != null && u.type !== 'transfer');
  if (!mine.length) return null;
  const out = mine.filter((u) => u.type !== 'income').reduce((a, u) => a + u.base_amount, 0), inc = mine.filter((u) => u.type === 'income').reduce((a, u) => a + u.base_amount, 0);
  return h('div', { class: 'cal-evsum cal-upsum' }, h('span', null, '還沒到的定期交易和繳款：'),
    out ? h('span', null, '預計扣 ', h('b', { class: 'num neg' }, num(out, base))) : null, inc ? h('span', null, '預計進帳 ', h('b', { class: 'num pos' }, num(inc, base))) : null);
}
