/* Tallomi 1.81.137 — 月曆的「週」, read only when it is chosen (viewCalendar, app-calendar.js).
   使用者 2026-12-31 19:46「1-21都做」的第 18 項 (「月曆一天一格，看不出哪天幾點有空」): the days stand side by side with their hours, three of them on a phone, a week from Monday on a computer.
   An empty place held and drawn (a mouse: drawn at once) is a new event of that stretch; a tap there is an hour, waiting for a second tap. The money stays in sight: under each date what the day came to,
   among the whole days what is to be paid. Asked for the way the month asks (evRange, /api/transactions, /api/upcoming), so it works without the computer as the month does; nothing is kept but 月／週
   (pw_cal_view, this device). An event is moved in its own sheet, not here: a finger that scrolls must never move one. */
'use strict';
const WV = { h: 46, a: 8, b: 22, by: 30 };      // an hour's height; the hours that are always there; what is drawn goes by half hours
const wvMon = (k) => evAddDays(k, -((evDate(k).getDay() + 6) % 7)), wvN = () => (document.documentElement.clientWidth < 700 ? 3 : 7);
const wvMin = (hm) => +hm.slice(0, 2) * 60 + +hm.slice(3, 5), wvHm = (m) => (m >= 1440 ? '24:00' : `${pad(Math.floor(m / 60))}:${pad(m % 60)}`), wvWd = (k) => '日一二三四五六'[evDate(k).getDay()];

function wvFetch(a, b) {
  const tr = S.st.prefs.count_transfers ? '1' : '0', k = `w|${a}|${b}|${tr}`, kept = CAL_KEEP.get(k), rev = S.rev || 0, soon = evAddDays(evToday(), 1), from = a > soon ? a : soon;
  if (kept && kept.rev === rev && Date.now() - kept.at < CAL_KEEP_MS) return Promise.resolve(kept.data);
  return Promise.all([evRange(a, b), api('GET', `/api/transactions?${new URLSearchParams({ group: 'day', from: a, to: b, limit: 1, transfers: tr })}`).catch(() => null),
    from <= b ? api('GET', `/api/upcoming?from=${from}&to=${b}&dividends=1`).catch(() => null) : null]).then((data) => { if ((S.rev || 0) === rev && !data[0].failed && data[1]) CAL_KEEP.set(k, { rev, at: Date.now(), data }); return data; });
}
// what overlaps shares the width: each gets the first free lane, and all of a cluster are as narrow as its widest moment asks
function wvLanes(list) {
  let group = [], end = -1; const shut = () => { const n = Math.max(0, ...group.map((x) => x.lane + 1)); group.forEach((x) => { x.of = n; }); group = []; end = -1; };
  list.sort((x, y) => x.a - y.a || y.b - x.b).forEach((x) => {
    if (x.a >= end) shut(); const used = group.filter((y) => y.till > x.a).map((y) => y.lane); x.lane = 0; while (used.includes(x.lane)) x.lane += 1; group.push(x); end = Math.max(end, x.till);
  });
  shut(); return list;
}

async function viewWeek(view, c) {
  const n = wvN(), today = evToday(), ym = `${c.y}-${pad(c.m)}`; if (!c.sel) c.sel = today.slice(0, 7) === ym ? today : `${ym}-01`;
  const a = n === 7 ? wvMon(c.sel) : c.sel, keys = Array.from({ length: n }, (_, i) => evAddDays(a, i)), b = keys[n - 1], [ev, tx, up] = await wvFetch(a, b);
  const base = S.st.base, offs = offShown(), days = Object.fromEntries(((tx && tx.groups) || []).map((g) => [g.key, g])), was = S.wv && S.wv.a === a ? S.wv : (S.wv = { a, early: false, late: false });
  S.calSpan = null; S.calSpanFrom = null;
  const to = (k, dir) => { c.sel = k; c.y = +k.slice(0, 4); c.m = +k.slice(5, 7); if (dir) S.calSlide = { dir, at: Date.now() }; renderRoute(); }, step = (d) => to(evAddDays(c.sel, d * n), d);
  const card = (o) => (o.dk ? openDkCard(o) : openEventCard(o)), say = (k) => `${evMD(k)}（${wvWd(k)}）`;

  // ---- the head: the date, a holiday's name, what the day came to
  const head = h('div', { class: 'wv-head' }, h('span', { 'aria-hidden': 'true' }), keys.map((k) => {
    const g = days[k], off = offs ? offDay(k) : '', free = !!off || evDate(k).getDay() % 6 === 0;
    return h('button', { type: 'button', class: `wv-day${k === today ? ' today' : ''}${free ? ' free' : ''}`, 'data-day': k, title: '看這天的帳、記一筆', onclick: () => dayMenu(k),
      'aria-label': `${say(k)}${off ? `，${OFF_FULL[off] || off}` : ''}${g && g.expense ? `，花了 ${num(g.expense, base)}` : ''}${g && g.income ? `，進帳 ${num(g.income, base)}` : ''}` },
      h('small', null, `週${wvWd(k)}`), h('b', null, +k.slice(8) === 1 || k === a ? evMD(k) : +k.slice(8)), off ? h('i', null, off) : null,
      g && (g.expense || g.income) ? h('span', { class: 'wv-sum num' }, g.expense ? h('span', { class: 'cal-out' }, calAmount(g.expense)) : null, g.income ? h('span', { class: 'cal-in' }, `+${calAmount(g.income)}`) : null) : null);
  }));

  // ---- whole days, days on end, and what is to be paid
  const whole = [], timed = [];
  (ev.items || []).forEach((o) => {
    if (o.all_day || !o.time || o.end !== o.occ) { whole.push({ o, a: keys.indexOf(o.occ < a ? a : o.occ), b: keys.indexOf(o.end > b ? b : o.end) }); return; }
    const x = wvMin(o.time), y = o.end_time ? wvMin(o.end_time) : 0; timed.push({ o, day: o.occ, a: x, b: y > x ? y : Math.min(1440, x + 60), open: !(y > x) });
  });
  whole.sort((x, y) => x.a - y.a || y.b - x.b); ((up && up.items) || []).forEach((u) => { const i = keys.indexOf(u.date); if (i >= 0) whole.push({ u, a: i, b: i }); });
  const rows = []; whole.forEach((x) => { let r = 0; while (rows[r] && rows[r].some((y) => y.a <= x.b && y.b >= x.a)) r += 1; (rows[r] = rows[r] || []).push(x); x.row = r + 1; });
  const all = whole.length ? h('div', { class: 'wv-all' }, h('span', { class: 'wv-h' }, '整天'), whole.map((x) => {
    const at = `grid-column:${x.a + 2} / ${x.b + 3};grid-row:${x.row};`;
    if (x.u) { const t = calUpText(x.u, base); return h('span', { class: `wv-up${x.u.type === 'income' ? ' in' : ''}`, style: at, title: `${t.word}：${x.u.name} ${t.amt}` }, h('span', null, x.u.name), x.u.base_amount == null ? null : h('b', { class: 'num' }, calUpAmount(x.u.base_amount))); }
    const cut = (x.o.occ < a ? ' from-before' : '') + (x.o.end > b ? ' goes-on' : ''), when = x.o.all_day || !x.o.time ? '' : `${x.o.time} `;
    return h('button', { type: 'button', class: `wv-strip${cut}`, style: `${at}--ev:${x.o.color || EV_COLOR[x.o.kind] || EV_COLOR.other}`, 'aria-label': `${x.o.title}，${evWhen(x.o, { long: true })}`, onclick: () => card(x.o) }, when ? h('small', null, when) : null, x.o.title);
  })) : null;

  // ---- the hours
  const grid = h('div', { class: 'wv-grid no-pull' }), line = h('i', { class: 'wv-now', 'aria-hidden': 'true' }), marks = [h('i', { class: 'wv-mark' }), h('i', { class: 'wv-mark' })]; let A = WV.a, B = WV.b, ghost = null, busy = false;
  const pct = (m) => `${((m - A * 60) / ((B - A) * 60) * 100).toFixed(3)}%`, nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const tick = () => { const m = nowMin(), col = grid.querySelector(`.wv-col[data-day="${evToday()}"]`); if (!col || m < A * 60 || m > B * 60) { line.remove(); return; } line.style.top = pct(m); if (line.parentNode !== col) col.append(line); };
  const block = (x) => {
    const tall = (x.till - x.a) / 60 * WV.h, w = 100 / x.of, o = x.o, lines = Math.max(1, Math.floor((tall - 26) / 16)),      // (whole lines of its name, with one kept for the hours)
      money = o.linked ? `已花 ${num(o.spent, base)}` : o.budget ? `預計 ${num(Number(o.budget), base)}` : '';
    return h('button', { type: 'button', class: `wv-ev${x.open ? ' open' : ''}${o.past ? ' past' : ''}${tall < 34 ? ' low' : ''}`, style: `top:${pct(x.a)};height:calc(${((x.till - x.a) / ((B - A) * 60) * 100).toFixed(3)}% - 2px);left:${(w * x.lane).toFixed(2)}%;width:calc(${w.toFixed(2)}% - 2px);--ev:${o.color || EV_COLOR[o.kind] || EV_COLOR.other}`,
      'aria-label': `${o.title}，${evWhen(o, { long: true })}${o.location ? `，${o.location}` : ''}${money ? `，${money}` : ''}`, onclick: () => card(o) },
    h('b', { style: `-webkit-line-clamp:${lines}` }, o.title), h('span', null, x.of > 1 || !o.end_time ? o.time : `${o.time}–${o.end_time}`), tall > 66 && money ? h('span', { class: 'num' }, money) : tall > 66 && o.location ? h('span', null, o.location) : null);
  };
  const paint = () => {
    const now = keys.includes(today) ? nowMin() : 0, least = 22 / WV.h * 60;                     // (a quarter of an hour is still tall enough for its name)
    timed.forEach((x) => { x.till = Math.min(1440, Math.max(x.b, x.a + least)); });
    A = was.early ? 0 : Math.min(WV.a, ...timed.map((x) => Math.floor(x.a / 60))); B = was.late ? 24 : Math.max(WV.b, ...timed.map((x) => Math.ceil(x.till / 60)), now >= WV.b * 60 ? Math.floor(now / 60) + 1 : 0);
    ghost = null; grid.style.setProperty('--wv-n', B - A);
    grid.replaceChildren(h('div', { class: 'wv-hours', 'aria-hidden': 'true' }, Array.from({ length: B - A }, (_, i) => h('span', { style: `top:${pct((A + i) * 60)}` }, `${A + i}:00`)), marks),
      ...keys.map((k) => h('div', { class: `wv-col${k === today ? ' today' : ''}${(offs && offDay(k)) || evDate(k).getDay() % 6 === 0 ? ' free' : ''}`, 'data-day': k }, wvLanes(timed.filter((x) => x.day === k)).map(block))));
    more[0].hidden = A === 0; more[0].textContent = `▴ ${A} 點以前`; more[1].hidden = B === 24; more[1].textContent = `▾ ${B} 點以後`; tick();
  };
  const more = ['early', 'late'].map((k) => h('button', { type: 'button', class: 'wv-more', onclick: () => { was[k] = true; paint(); } }));

  // ---- an empty place: held and drawn
  const show = (col, x, y, hold) => {
    if (!ghost) ghost = h('button', { type: 'button', class: 'wv-ghost', onclick: () => { if (Date.now() - ghost.born > 400) open(); } }, h('b'), h('span', null, '＋ 新行程')); if (ghost.parentNode !== col) col.append(ghost);
    ghost.at = { day: col.dataset.day, a: x, b: y }; ghost.style.top = pct(x); ghost.style.height = `calc(${((y - x) / ((B - A) * 60) * 100).toFixed(3)}% - 2px)`; ghost.firstChild.textContent = `${wvHm(x)}–${wvHm(y)}`; ghost.setAttribute('aria-label', `新行程：${say(col.dataset.day)} ${wvHm(x)} 到 ${wvHm(y)}`);
    [x, y].forEach((m, i) => { marks[i].textContent = hold ? wvHm(m) : ''; marks[i].style.top = pct(m); marks[i].classList.toggle('on', !!hold); });
  };
  const open = () => {
    const g = ghost, p = g && g.at; if (!p) return; lsSet('pw_wv_tip', '1'); if (tip.isConnected) tip.remove(); marks.forEach((m) => m.classList.remove('on'));
    openEventDialog(null, { date: p.day, time: wvHm(p.a), end: p.b >= 1440 ? '23:59' : wvHm(p.b) }).then((r) => { if (!r && g.isConnected) { g.remove(); if (ghost === g) ghost = null; } });
  };
  grid.addEventListener('touchmove', (e) => { if (busy && e.cancelable) e.preventDefault(); }, { passive: false });      // (while a stretch is drawn the page stands still)
  grid.addEventListener('contextmenu', (e) => { const col = e.target.closest('.wv-col'); if (!col || e.target.closest('.wv-ev')) return; e.preventDefault(); if (!busy && !onTouch()) dayMenu(col.dataset.day); });
  grid.addEventListener('pointerdown', (e) => {
    const col = e.target.closest('.wv-col'); if (!col || busy || e.button || !e.isPrimary || e.target.closest('.wv-ev, .wv-ghost')) return;
    const finger = e.pointerType !== 'mouse', pid = e.pointerId, x0 = e.clientX, y0 = e.clientY, scale = () => { const r = col.getBoundingClientRect(); return (y) => Math.max(A * 60, Math.min(B * 60, (y - r.top) / r.height * (B - A) * 60 + A * 60)); }, from = Math.min(Math.floor(scale()(y0) / WV.by) * WV.by, B * 60 - WV.by);
    let y = y0, raf = 0, last = ''; if (!finger) e.preventDefault();                               // (a mouse marks no text)
    const measure = () => {
      const at = scale()(y), s = at < from ? Math.floor(at / WV.by) * WV.by : from, t = at < from ? from + WV.by : Math.max(from + WV.by, Math.ceil(at / WV.by) * WV.by), now = `${s}-${t}`;
      if (now !== last) { if (last && finger) pwHaptic(); last = now; show(col, s, t, true); }
    };
    const run = () => {                                                       // near an edge of the screen the page goes along
      const k = y < 90 ? y - 90 : y > innerHeight - 120 ? y - innerHeight + 120 : 0; if (k) window.scrollBy(0, Math.max(-10, Math.min(10, k / 5))); measure(); raf = requestAnimationFrame(run);
    };
    const begin = () => { busy = true; if (finger) pwHaptic(); run(); };
    const timer = finger ? setTimeout(begin, 300) : 0;
    const move = (ev) => {
      if (ev.pointerId !== pid) return; y = ev.clientY; if (busy) { ev.preventDefault(); return; }
      if (finger && ev.timeStamp - e.timeStamp >= 300) { clearTimeout(timer); begin(); return; }      // (a phone with its hands full is late with the timer, not with the finger: it was held long enough)
      if (Math.hypot(ev.clientX - x0, y - y0) > (finger ? 8 : 4)) { if (finger) end(); else begin(); }
    };
    const end = () => { clearTimeout(timer); cancelAnimationFrame(raf); document.removeEventListener('pointermove', move); for (const k of ['pointerup', 'pointercancel']) document.removeEventListener(k, up); document.removeEventListener('keydown', key, true); setTimeout(() => { busy = false; }, 0); };
    const up = (ev) => {
      if (ev.pointerId !== pid) return; const drew = busy; if (drew && ev.type === 'pointerup') { y = ev.clientY; measure(); } end();      // (where it was let go counts, however long ago the last picture was drawn)
      marks.forEach((m) => m.classList.remove('on')); if (ev.type === 'pointercancel') { if (drew && ghost) { ghost.remove(); ghost = null; } return; }
      if (drew) { open(); return; }
      show(col, Math.min(from, B * 60 - 60), Math.min(from, B * 60 - 60) + 60, false); ghost.born = Date.now(); if (!finger) open();      // a tap: an hour there, which a second tap opens (the click that ends this one falls on it too); a click opens it at once
    };
    const key = (ev) => { if (ev.key !== 'Escape' || !busy) return; ev.preventDefault(); ev.stopPropagation(); end(); marks.forEach((m) => m.classList.remove('on')); if (ghost) { ghost.remove(); ghost = null; } };
    document.addEventListener('pointermove', move, { passive: false }); for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, up); document.addEventListener('keydown', key, true);
  });

  // ---- the page
  const year = (k) => (k.slice(0, 4) === today.slice(0, 4) ? '' : `${k.slice(0, 4)}/`), sum = (k) => keys.reduce((s, x) => s + ((days[x] || {})[k] || 0), 0), inc = sum('income'), exp = sum('expense');
  const picker = h('input', { class: 'cal-picker', tabindex: '-1', 'aria-hidden': 'true', type: 'date', value: c.sel, onchange: (e) => { if (e.target.value) to(e.target.value); } });
  const intro = pageIntro(onTouch() ? '一天一欄，由上往下是幾點到幾點。空的地方按住再往下拉，就是新行程；點一下是一小時，再點一次就打開。點上面的日期看那天的帳。' : '一天一欄，由上往下是幾點到幾點。在空的地方拖一段就是新行程，點一下是一小時。點上面的日期看那天的帳。');
  const tip = h('p', { class: 'hint wv-tip' }, onTouch() ? '空的地方按住再往下拉，就是新行程。' : '在空的地方拖一段，就是新行程。');
  const cal = h('div', { class: 'cal wv', role: 'group', 'aria-label': `${say(a)}到${say(b)}`, style: `--wv-d:${n}` }, head, all, more[0], grid, more[1], lsGet('pw_wv_tip') === '1' ? null : tip,
    h('div', { class: 'cal-sum' }, [['收入', inc, 'pos'], ['支出', exp, 'neg'], ['結餘', inc - exp, inc - exp >= 0 ? 'pos' : 'neg']].map(([k, v, cls], i) => h('div', null, h('span', { class: 'muted' }, i ? k : `${n === 7 ? '這週' : '這三天'}${k}`), h('b', { class: `num ${cls}` }, num(v, base, i === 2))))));
  paint();
  view.append(h('div', { class: 'page-head pn-head' }, h('div', null, h('h1', null, '月曆', eyeButton('calendar'), intro.btn), intro.p), h('div', { class: 'head-btns' }, calWays())),
    h('div', { class: 'cal-top pn-top' }, h('div', { class: 'month-nav cal-nav', role: 'group', 'aria-label': n === 7 ? '切換星期' : '切換日子' },
      h('button', { class: 'btn sm ghost', type: 'button', 'aria-label': n === 7 ? '上一週' : '前三天', onclick: () => step(-1) }, '‹'),
      h('button', { class: 'cal-title', type: 'button', title: '點一下跳到某一天', onclick: () => { try { picker.showPicker(); } catch (e) { picker.focus(); picker.click(); } } }, `${year(a)}${evMD(a)}–${year(b)}${evMD(b)}`), picker,
      h('button', { class: 'btn sm ghost', type: 'button', 'aria-label': n === 7 ? '下一週' : '後三天', onclick: () => step(1) }, '›'), h('button', { class: 'btn sm', type: 'button', onclick: () => to(today) }, '今天')),
    h('span', { class: 'cal-acts' }, h('button', { class: 'btn sm primary cal-add-ev', type: 'button', onclick: () => openEventDialog(null, { date: keys.includes(today) ? today : c.sel }) }, '＋ 行程'))), cal);
  if (ev.failed) cal.before(h('p', { class: 'hint', role: 'status' }, '現在讀不到行程，連上電腦再看一次。'));
  // a phone: slid to the left the next three days, to the right the ones before (the two sides of the screen belong to the page, as in the month)
  if (onTouch()) {
    let st = null; cal.addEventListener('pointerdown', (e) => { st = e.pointerType !== 'touch' || !e.isPrimary || calEdge(e.clientX) ? null : { x: e.clientX, y: e.clientY }; });
    cal.addEventListener('pointerup', (e) => { if (!st || busy) { st = null; return; } const dx = e.clientX - st.x, dy = e.clientY - st.y; st = null; if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.6) { S.calSwiped = Date.now(); step(dx < 0 ? 1 : -1); } });
    cal.addEventListener('pointercancel', () => { st = null; }); cal.addEventListener('click', (e) => { if (Date.now() - (S.calSwiped || 0) < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  if (S.calSlide && Date.now() - S.calSlide.at < 2000 && !matchMedia('(prefers-reduced-motion: reduce)').matches) [head, grid].forEach((x) => x.classList.add(S.calSlide.dir > 0 ? 'cal-from-right' : 'cal-from-left')); S.calSlide = null;
  const beat = setInterval(() => { if (!grid.isConnected) clearInterval(beat); else if (!document.hidden) tick(); }, 60000), wide = () => { if (!grid.isConnected) removeEventListener('resize', wide); else if (wvN() !== n) { removeEventListener('resize', wide); renderRoute(); } }; addEventListener('resize', wide);
  const warm = () => [-1, 1].forEach((d) => wvFetch(evAddDays(a, d * n), evAddDays(b, d * n)).catch(() => {})); if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 1500 }); else setTimeout(warm, 400);
}
