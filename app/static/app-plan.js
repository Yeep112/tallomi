/* 1.81.132 (使用者 2026-12-31 10:23「行程現在只能填寫當天某個時段 我需要填寫一整個禮拜的行程無法輕易做到 並且我希望切換到每個介面都可以填寫行程 例如記一筆的那個加號一樣」): writing events.
   A small calendar of five weeks where the first and the last day are tapped (planCal); the form of an event (planForm, opened by openEventDialog); a week written line by
   line (planWeek); an event put on another day (planMove); and what opens when ＋ is held (planFan). Read when first needed; only functions and constants here. */
'use strict';

const plWd = (k) => '日一二三四五六'[evDate(k).getDay()], plMon = (k) => evAddDays(k, -((evDate(k).getDay() + 6) % 7)), plDays = (a, b) => Math.round((evDate(b) - evDate(a)) / 864e5) + 1;
const plSay = (k) => `${Math.abs(evDate(k) - evDate(evToday())) < 200 * 864e5 ? '' : `${k.slice(0, 4)}/`}${evMD(k)}（${plWd(k)}）`;      // (the year only when the day is far off: on 12/31, 1/6 needs none)
const plHm = (min) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`, plMin = (hm) => +hm.slice(0, 2) * 60 + +hm.slice(3, 5);

// ------------------------------------------------------------------ the small calendar
// Five weeks from the week of the chosen day on (at the end of a month the next one is what is needed). A tap is that day; a tap on a later one makes it the last day; one more starts again.
// (1.81.138: `many`: every tap puts one more day in, or takes it out again; onPick gets them all)
function planCal({ from, to = '', single = false, many = false, onPick }) {
  const st = { a: from, b: to || from, half: false, start: plMon(from), dots: {}, set: new Set() };
  const grid = h('div', { class: 'mcal-grid', role: 'group', 'aria-label': single ? '選日子' : many ? '選日子：可以點好幾天' : '選日子：點第一天，再點最後一天' }), name = h('b', { class: 'mcal-name', 'aria-live': 'polite' });
  const paint = () => grid.querySelectorAll('button').forEach((b) => {
    const k = b.dataset.day, on = many ? st.set.has(k) : k >= st.a && k <= st.b;
    b.setAttribute('aria-pressed', String(on)); b.classList.toggle('in', on); b.classList.toggle('a', many ? on : k === st.a); b.classList.toggle('b', many ? on : k === st.b); b.tabIndex = k === st.a ? 0 : -1;
  });
  const draw = () => {
    const today = evToday(), off = typeof offDay === 'function' && offShown(), last = evAddDays(st.start, 34), ym = (k) => `${+k.slice(0, 4)} 年 ${+k.slice(5, 7)} 月`;
    name.textContent = st.start.slice(0, 7) === last.slice(0, 7) ? ym(st.start) : `${ym(st.start)}～${st.start.slice(0, 4) === last.slice(0, 4) ? `${+last.slice(5, 7)} 月` : ym(last)}`;
    grid.replaceChildren(...Array.from({ length: 35 }, (_, i) => {
      const k = evAddDays(st.start, i), d = +k.slice(8), hol = off ? offDay(k) : '';
      return h('button', { type: 'button', 'data-day': k, class: `mcal-d${k < today ? ' was' : ''}${k === today ? ' now' : ''}${i % 7 > 4 || hol ? ' free' : ''}`, title: hol || null, 'aria-label': `${+k.slice(5, 7)} 月 ${d} 日 週${plWd(k)}${hol ? `，${hol}` : ''}` },
        h('span', { class: d === 1 || i === 0 ? 'md' : null }, d === 1 || i === 0 ? `${+k.slice(5, 7)}/${d}` : d), h('i', { 'aria-hidden': 'true' }, (st.dots[k] || []).slice(0, 3).map((c) => h('em', { style: `background:${c}` }))));
    })); paint();
  };
  const marks = async () => {
    const at = st.start, r = await evRange(at, evAddDays(at, 34)); if (!el.isConnected || at !== st.start || !r.items.length) return;
    st.dots = {}; r.items.forEach((o) => { for (let k = o.occ < at ? at : o.occ; k <= o.end && k <= evAddDays(at, 34); k = evAddDays(k, 1)) (st.dots[k] = st.dots[k] || []).push(o.color || EV_COLOR.other); });
    grid.querySelectorAll('button').forEach((b) => b.lastChild.replaceChildren(...(st.dots[b.dataset.day] || []).slice(0, 3).map((c) => h('em', { style: `background:${c}` }))));
  };
  const step = (n) => { st.start = evAddDays(st.start, n); draw(); marks(); };
  const pick = (k) => { if (many) { st.a = k; if (!st.set.delete(k)) st.set.add(k); paint(); onPick([...st.set].sort()); return; } if (single || !st.half || k <= st.a) { st.half = !single && !(k === st.a && k === st.b && st.half); st.a = st.b = k; } else { st.b = k; st.half = false; } paint(); onPick(st.a, st.b, st.half); };
  grid.addEventListener('click', (e) => { const b = e.target.closest('button[data-day]'); if (b) { pick(b.dataset.day); pwHaptic(); } });
  grid.addEventListener('keydown', (e) => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], b = n && e.target.closest('button[data-day]'); if (!b) return; e.preventDefault();
    const k = evAddDays(b.dataset.day, n); if (k < st.start || k > evAddDays(st.start, 34)) step(n < 0 ? -28 : 28); const to = grid.querySelector(`[data-day="${k}"]`); if (to) to.focus();
  });
  const el = h('div', { class: 'mcal no-page-swipe' }, h('div', { class: 'mcal-top' }, h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': '往前四週', onclick: () => step(-28) }, '‹'), name,
    h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': '往後四週', onclick: () => step(28) }, '›')), h('div', { class: 'mcal-week', 'aria-hidden': 'true' }, [...'一二三四五六日'].map((w) => h('span', null, w))), grid);
  draw(); requestAnimationFrame(marks);
  return { el, set: (a, b = a) => { st.a = a; st.b = b; st.half = false; if (a < st.start || a > evAddDays(st.start, 34)) { st.start = plMon(a); draw(); marks(); } else paint(); } };
}

// ------------------------------------------------------------------ what a line says
// 「14:00 組會」「下午3點到5點 實驗」「9-12 上課」「7pm 吃飯」 → { title, time, end_time }; dates: also 「明天」「下週三」「1/5」「1/5-1/9」 → from, to. `hours`: a bare 9-12 is hours (a line under a day), not the 12th of September.
const PL_AP = '(凌晨|清晨|早上|上午|早|中午|下午|傍晚|晚上|晚|半夜)?\\s*', PL_CLOCK = `${PL_AP}(\\d{1,2})(?:\\s*[:：]\\s*(\\d{2})|\\s*[點点時](?:\\s*(半|\\d{1,2})\\s*分?)?)\\s*([ap]m)?|${PL_AP}(\\d{1,2})\\s*([ap]m)`;
function planClock(ap, hh, mm, pm) {
  let v = +hh; const m = mm === '半' ? 30 : +(mm || 0), p = String(pm || '').toLowerCase(); if (v > 24 || m > 59) return null;
  if (p === 'pm' || /下午|傍晚|晚/.test(ap || '')) v = v < 12 ? v + 12 : v; else if (p === 'am') v = v === 12 ? 0 : v; else if (/中午/.test(ap || '')) v = v < 5 ? v + 12 : v; else if (/半夜|凌晨/.test(ap || '')) v = v === 12 ? 0 : v;
  return v >= 24 ? null : v * 60 + m;
}
function planRead(text, { dates = false, hours = false } = {}) {
  let s = String(text || '').normalize('NFKC').replace(/[～〜–—]/g, '~').trim(); const out = { title: '', time: '', end_time: '', from: '', to: '' };
  if (dates) {
    const today = evToday(), y = +today.slice(0, 4), near = (m, d) => { const k = `${y}-${pad(m)}-${pad(d)}`; return m < 1 || m > 12 || d < 1 || d > 31 || evYmd(evDate(k)) !== k ? '' : plDays(k, today) > 60 ? `${y + 1}${k.slice(4)}` : k; };
    const wk = (n, c) => evAddDays(plMon(today), 7 * n + ('一二三四五六'.indexOf(c) < 0 ? 6 : '一二三四五六'.indexOf(c))), far = (w) => (w || '').replace(/這/g, '').length;
    for (const [re, f] of [
      [/(^|[^\d/])(\d{1,2})(?:\/|月)(\d{1,2})[日號]?\s*(?:[-~]|到|至)\s*(?:(\d{1,2})(?:\/|月))?(\d{1,2})[日號]?(?![\d:點])/, (m) => [near(+m[2], +m[3]), near(+(m[4] || m[2]), +m[5])]],
      [/(^|[^\d/])(\d{1,2})(?:\/|月)(\d{1,2})[日號]?(?![\d:點])/, (m) => [near(+m[2], +m[3])]],
      [/()(下下|下|這)?(?:週|星期|禮拜)([一二三四五六日天])\s*(?:[-~]|到|至)\s*(?:(?:下下|下|這)?(?:週|星期|禮拜))?([一二三四五六日天])/, (m) => [wk(far(m[2]), m[3]), wk(far(m[2]), m[4])]],
      [/()(下下|下|這)?(?:週|星期|禮拜)([一二三四五六日天])/, (m) => { const k = wk(far(m[2]), m[3]); return [!m[2] && k < today ? evAddDays(k, 7) : k]; }],
      [/()(大後天|後天|明天|今天|今晚|明晚)/, (m) => [evAddDays(today, { 今天: 0, 今晚: 0, 明天: 1, 明晚: 1, 後天: 2, 大後天: 3 }[m[2]])]],
    ]) { const m = re.exec(s), v = m && f(m); if (v && v[0] && (v[1] === undefined || v[1] >= v[0])) { out.from = v[0]; out.to = v[1] || ''; s = `${s.slice(0, m.index)}${m[1]} ${/晚$/.test(m[0]) ? '晚上' : ''}${s.slice(m.index + m[0].length)}`; break; } }
  }
  const one = (m, i) => (m[i + 1] != null ? planClock(m[i], m[i + 1], m[i + 2] || m[i + 3], m[i + 4]) : m[i + 6] != null ? planClock(m[i + 5], m[i + 6], 0, m[i + 7]) : null), cut = (m) => { s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`; };
  let m = new RegExp(`(?:${PL_CLOCK})\\s*(?:-|~|到|至)\\s*(?:${PL_CLOCK})`, 'i').exec(s);
  if (m) {
    const a = one(m, 1); let b = one(m, 9); const ap2 = m[9] || m[13] || m[14] || m[16], half = /下午|傍晚|晚|中午/.test(m[1] || m[6] || '');
    if (a != null && b != null) { if (b <= a && b < 720 && (half || a < 720) && !ap2) b += 720; else if (half && b === 720) b = 1439; cut(m); out.time = plHm(a); if (b > a) out.end_time = plHm(b); }
  } else if (hours && (m = /(^|\s)(\d{1,2})\s*[-~]\s*(\d{1,2})(?=\s|[^\d\s/.:月日號點])(?!\s*[人個位天樓次份元塊杯瓶])/.exec(s)) && +m[2] < +m[3] && +m[3] <= 24 && !/7\s*-\s*11/.test(m[0])) { out.time = plHm(+m[2] * 60); out.end_time = +m[3] === 24 ? '23:59' : plHm(+m[3] * 60); cut(m); }
  else if ((m = new RegExp(PL_CLOCK, 'i').exec(s))) { const a = one(m, 1); if (a != null) { cut(m); out.time = plHm(a); } }
  else if (dates && (m = /晚上/.exec(s)) && /今晚|明晚/.test(String(text))) cut(m);
  s = s.replace(/整天/, (w) => { out.time = out.end_time = ''; return ' '; });
  out.title = s.replace(/\s+/g, ' ').replace(/^[\s,，、。:：-]+|[\s,，、:：-]+$/g, '').slice(0, 60); return out;
}
// which kind (its colour) a title sounds like; '' when it does not say
function planKind(t) {
  const s = String(t || '').toLowerCase();
  for (const [k, re] of [['bill', /繳|帳單|扣款|到期|續約/], ['family', /爸|媽|家人|回家|老家|阿公|阿嬤|奶奶|爺爺|外婆|外公|兒子|女兒|小孩|接送/], ['work', /組會|開會|會議|meeting|報告|實驗|量測|seminar|演講|上班|值班|專題|面試|口試|討論|group|\blab\b|上課|課程|考試|training/],
    ['me', /牙|醫|回診|掛號|剪頭髮|剪髮|健身|運動|保養|修車|驗車|打掃|洗車|跑步|游泳|瑜[珈伽]|睡|gym|領|買/], ['friends', /跟|約|聚|吃飯|生日|慶生|唱歌|婚禮|喜酒|party|電影/]]) if (re.test(s)) return k;
  return '';
}
const planPal = (now, onPick) => h('div', { class: 'ev-kinds', role: 'radiogroup', 'aria-label': '分類' }, EV_KINDS.map(([k, l, c]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(now === k), class: 'ev-kind' + (now === k ? ' on' : ''), style: `--ev:${c}`, onclick: () => onPick(k) }, h('i', { 'aria-hidden': 'true' }), l)));
// the row 支出／收入／轉帳／行程 on top of what ＋ opens: the same row in both, what was typed and the day go along
function planTypeRow(m, dlgOf) {
  return h('div', { class: 'seg type-seg four', role: 'group', 'aria-label': '要記什麼' }, [['expense', TYPE_LABEL.expense], ['income', TYPE_LABEL.income], ['transfer', TYPE_LABEL.transfer], ['plan', '行程']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(k === 'plan'),
    onclick: () => { if (k === 'plan') return; const old = dlgOf(), day = m.date && m.date !== evToday() && m.date < evToday() ? m.date : ''; planSwap(() => openQuickAdd({ type: k, date: day, fill: m.title ? { note: m.title } : null }), old); } }, l)));
}
// ------------------------------------------------------------------ the form
async function planForm(o = null, { date = '', to = '', time = '', end = '', title = '', onChange = null, people: withWho = '', add = false, week = false } = {}) {
  let mode = 'all';
  if (o && o.repeat) {
    const k = await evChoose('編輯重複的行程', `「${o.title}」是${evRepeatText(o)}的行程。`, [['one', `只改 ${evMD(o.occ)} 這一次`], ['all', '改整個系列', 'primary']]);
    if (!k) return null;
    mode = k;
  }
  let full = null;
  if (o) { try { full = await api('GET', `/api/events/${o.id}`); } catch (e) { fail(e); return null; } }
  const src = full || {}, one = mode === 'one', run = !one && src.repeat === 'daily' && src.repeat_until && !src.end_date && plDays(src.date, src.repeat_until) <= 62;      // (every day of a stretch: written as one)
  const m = {
    title: src.title || title, date: o ? (one ? o.occ : src.date) : (date || evToday()), to: '', how: '', all_day: o ? !src.time : false, time: src.time || '', end_time: src.end_time || '', people: o ? (src.people || []).join('、') : withWho, kind: src.kind || '',
    location: src.location || '', note: src.note || '', budget: src.budget || '', repeat: one || run ? '' : (src.repeat || ''), repeat_until: one || run ? '' : (src.repeat_until || ''), remind: src.remind != null ? src.remind : +(lsGet('pw_ev_remind') || 60), work: !(run && plDays(src.date, src.repeat_until) > 2 && !(src.skip || []).length),
  };
  m.to = o ? (one ? o.end : run ? src.repeat_until : src.end_date) || m.date : to && to > m.date ? to : m.date;
  m.how = run ? 'each' : m.to > m.date && src.time ? 'trip' : 'block'; m.kindSet = !!o; m.timeSet = !!o;
  if (!m.kind) m.kind = planKind(m.title) || lsGet('pw_ev_kind') || 'friends';
  if (!o && time) { m.time = time; m.end_time = end; m.timeSet = true; }      // (1.81.137: a stretch drawn on the calendar's week)
  if (!m.time) m.time = `${pad(Math.min(23, new Date().getHours() + 1))}:00`;
  let people = [], dlg = null;
  api('GET', '/api/events/people').then((r) => { people = r.people || []; paintPick(); }, () => { /* suggestions are optional */ });
  const many = () => m.to > m.date, weekends = () => { const r = []; for (let k = m.date; k <= m.to; k = evAddDays(k, 1)) if (evDate(k).getDay() % 6 === 0) r.push(k); return r; };

  // ---- which days
  const quick = h('div', { class: 'mcal-quick', role: 'group', 'aria-label': '哪幾天' }), span = h('div', { class: 'mcal-span' }), how = h('div', { class: 'mcal-how' });
  const cal = planCal({ from: m.date, to: m.to, single: one, onPick: (a, b) => { setDays(a, b, true); if (b > a) inSight(); } });
  // (a stretch of days asks one thing more, under the calendar: brought into sight on a phone)
  const inSight = () => { const sc = holder.closest('.dlg-body'); if (!sc || !isPhone()) return; const low = (times.hidden ? how : times).getBoundingClientRect().bottom + 8 - sc.getBoundingClientRect().bottom; if (low > 0) sc.scrollBy({ top: low, behavior: 'smooth' }); };
  const setDays = (a, b = a, kept) => { const was = many(); m.date = a; m.to = b < a ? a : b; if (!was && many() && !run) m.how = m.timeSet && !m.all_day ? 'each' : 'block'; if (!kept) cal.set(m.date, m.to); paintDays(); paintTimes(); };
  const today = evToday(), mon = plMon(today), sat = evAddDays(mon, 5), sun = evAddDays(mon, 6);
  const QUICK = [['今天', today, today], ['明天', evAddDays(today, 1), evAddDays(today, 1)], ['這週末', today > sat ? today : sat, sun], ['下週一～五', evAddDays(mon, 7), evAddDays(mon, 11)], ['下一整週', evAddDays(mon, 7), evAddDays(mon, 13)]].slice(0, one ? 2 : 5);
  const paintDays = () => {
    quick.replaceChildren(...QUICK.map(([l, a, b]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(m.date === a && m.to === b), onclick: () => setDays(a, b) }, l)));
    const day = (name, v, words, put) => h('label', { class: 'mcal-date' }, h('span', null, words), h('input', { type: 'date', name, value: v, 'aria-label': words, onchange: (e) => { if (e.target.value) put(e.target.value); } }));
    span.replaceChildren(h('b', null, many() ? `${plSay(m.date)}～${plSay(m.to)}` : plSay(m.date)), many() ? h('span', { class: 'mcal-n' }, `${plDays(m.date, m.to)} 天`) : one ? null : h('span', { class: 'hint' }, '再點最後一天，就是連著好幾天'),
      h('details', { class: 'mcal-type' }, h('summary', null, '打日期'), h('span', { class: 'row-inline' }, day('date', m.date, '第一天', (v) => setDays(v, v > m.to ? v : m.to === m.date ? v : m.to)), one ? null : day('end_date', many() ? m.to : '', '最後一天', (v) => setDays(m.date, v)))));
    const HOW = [['block', '整天連著', '一條橫過這幾天，不寫時間'], ['each', '每天同一個時段', '每天各一次，之後可以只改其中一天'], ['trip', '去和回', '第一天幾點出發、最後一天幾點回來']];
    how.hidden = !many(); if (!many()) return;
    how.replaceChildren(h('div', { class: 'seg', role: 'group', 'aria-label': '這幾天怎麼算' }, HOW.map(([k, l]) => h('button', { type: 'button', 'data-how': k, 'aria-pressed': String(m.how === k), onclick: () => { m.how = k; m.all_day = false; paintDays(); paintTimes(); inSight(); } }, l))),
      h('p', { class: 'hint' }, HOW.find(([k]) => k === m.how)[2]),
      m.how === 'each' && weekends().length && weekends().length < plDays(m.date, m.to) ? h('label', { class: 'row-inline' }, h('input', { type: 'checkbox', name: 'with_weekend', checked: !m.work, onchange: (e) => { m.work = !e.target.checked; } }), h('span', null, '六、日也要')) : null);
  };

  // ---- which hours: 結束 is not there until it is wanted (an empty box shows 「現在」 on an iPhone, as if it were filled in)
  const times = h('div', { class: 'ev-times' }), remindSel = h('select', { name: 'remind', 'aria-label': '提醒', onchange: (e) => { m.remind = +e.target.value; m.remindSet = true; } });
  const block = () => many() && m.how === 'block', noTime = () => block() || (m.all_day && !(many() && m.how === 'trip'));
  const paintRemind = () => { const d = noTime(); if (d && !EV_REMIND.find(([k, , x]) => k === m.remind && x)) m.remind = -1; remindSel.replaceChildren(...EV_REMIND.filter(([, , x]) => !d || x).map(([k, l, x]) => h('option', { value: k, selected: k === m.remind }, d ? x : l))); };
  const paintTimes = () => {
    paintRemind(); times.hidden = block(); if (times.hidden) return;
    const trip = many() && m.how === 'trip', off = m.all_day && !trip, clock = (name, words, v, put) => h('label', { class: 'field' }, h('span', null, words), h('input', { type: 'time', name, value: v, oninput: (e) => { if (e.target.value) { put(e.target.value); m.timeSet = true; } } }));
    const endBtn = h('button', { type: 'button', class: 'btn ghost ev-end-add', name: 'end_add', onclick: () => { const a = plMin(m.time || '09:00'); m.end_time = trip ? '18:00' : plHm(Math.min(a + 60, 1439)); m.timeSet = true; paintTimes(); const i = times.querySelector('input[name=end_time]'); if (i && !onTouch()) i.focus(); } }, '＋ 結束時間');
    times.replaceChildren(
      trip ? null : h('div', { class: 'ev-hours', role: 'group', 'aria-label': '幾點' }, h('label', { class: 'chip ev-all' + (m.all_day ? ' on' : '') }, h('input', { type: 'checkbox', name: 'all_day', checked: m.all_day, onchange: (e) => { m.all_day = e.target.checked; m.timeSet = true; paintTimes(); } }), '整天'),
        ['09:00', '12:00', '14:00', '19:00'].map((t) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(!m.all_day && m.time === t), onclick: () => { const len = m.end_time ? plMin(m.end_time) - plMin(m.time) : 0; m.time = t; m.all_day = false; m.timeSet = true; if (len > 0) m.end_time = plHm(Math.min(plMin(t) + len, 1439)); paintTimes(); } }, t))),
      off ? null : h('div', { class: 'ev-clock' }, clock('time', trip ? `${evMD(m.date)} 出發` : '開始', m.time, (v) => { m.time = v; times.querySelectorAll('.ev-hours button').forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === v))); }),
        m.end_time ? h('span', { class: 'ev-end' }, clock('end_time', trip ? `${evMD(m.to)} 回來` : '結束', m.end_time, (v) => { m.end_time = v; }), h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': '不填結束時間', title: '不填結束時間', onclick: () => { m.end_time = ''; paintTimes(); } }, '✕')) : endBtn));
  };

  // ---- what, with whom, which colour
  const said = h('div', { class: 'ev-said', hidden: true });
  const paintSaid = () => {
    const r = o || !m.title ? null : planRead(m.title, { dates: true }); said.hidden = !r || !r.title || !(r.from || r.time); if (said.hidden) { said.replaceChildren(); return; }
    const words = [r.from ? `${plSay(r.from)}${r.to ? `～${plSay(r.to)}` : ''}` : '', r.time ? `${r.time}${r.end_time ? `–${r.end_time}` : ''}` : ''].filter(Boolean).join(' ');
    said.replaceChildren(h('button', { type: 'button', class: 'btn sm', onpointerdown: (e) => e.preventDefault(), onclick: () => { m.title = r.title; titleIn.value = r.title; if (r.time) { m.time = r.time; m.end_time = r.end_time; m.all_day = false; m.timeSet = true; } if (r.from) setDays(r.from, r.to || r.from); else paintTimes(); paintSaid(); } }, `📅 放在 ${words}`));
  };
  const titleIn = h('input', { name: 'title', maxlength: 60, autocomplete: 'off', placeholder: '要做什麼，例如：跟小明吃飯', value: m.title, oninput: (e) => { m.title = e.target.value; paintSaid(); if (!m.kindSet) { const k = planKind(m.title); if (k && k !== m.kind) { m.kind = k; paintKinds(); } } } });
  const peopleInput = h('input', { name: 'people', autocomplete: 'off', maxlength: 400, placeholder: '例如：小明、阿華', value: m.people, oninput: (e) => { m.people = e.target.value; paintPick(); } }), pick = h('div', { class: 'ev-pick' });
  const paintPick = () => {
    const have = m.people.split(/[、,，;；]+/).map((x) => x.trim()).filter(Boolean), sug = people.filter((n) => !have.includes(n)).slice(0, 8); pick.hidden = !sug.length;
    pick.replaceChildren(...sug.map((n) => h('button', { type: 'button', class: 'chip', onclick: () => { m.people = [...have, n].join('、'); peopleInput.value = m.people; paintPick(); } }, `＋ ${n}`)));
  };
  const kinds = h('div'), paintKinds = () => kinds.replaceChildren(planPal(m.kind, (k) => { m.kind = k; m.kindSet = true; paintKinds(); }));

  // ---- the rest
  const until = h('div', { class: 'field' }), paintRepeat = () => {
    until.hidden = !m.repeat; if (!m.repeat) return;
    until.replaceChildren(h('span', null, '重複到'), m.repeat_until ? h('span', { class: 'ev-end' }, h('input', { type: 'date', name: 'repeat_until', 'aria-label': '重複到', value: m.repeat_until, onchange: (e) => { m.repeat_until = e.target.value; paintRepeat(); } }), h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': '一直重複', onclick: () => { m.repeat_until = ''; paintRepeat(); } }, '✕'))
      : h('button', { type: 'button', class: 'btn ghost ev-end-add', name: 'until_add', onclick: () => { m.repeat_until = evAddDays(m.date, m.repeat === 'daily' ? 30 : 182); paintRepeat(); } }, '一直重複，點一下改成到哪天'));
  };
  const box = (name, words, attrs, put) => h('label', { class: 'field' }, h('span', null, words), h('input', { name, autocomplete: 'off', value: m[name], ...attrs, oninput: (e) => { m[name] = e.target.value; if (put) put(); } }));
  const more = h('details', { class: 'ev-more', open: !!(o && (m.location || m.note || m.budget || m.repeat)) }, h('summary', null, '更多：地點、提醒、花費、重複、備註'), h('div', { class: 'grid2' },
    box('location', '地點', { maxlength: 100, placeholder: '例如：信義區 鼎泰豐' }), h('label', { class: 'field' }, h('span', null, '提醒'), remindSel),
    h('label', { class: 'field' }, h('span', null, '預計花費'), h('span', { class: 'row-inline' }, h('input', { class: 'amt', name: 'budget', inputmode: 'decimal', autocomplete: 'off', placeholder: '例如 800', value: m.budget, oninput: (e) => { m.budget = e.target.value; } }), h('span', { class: 'ccy' }, S.st.base))),
    h('label', { class: 'field' }, h('span', null, '重複'), h('select', { name: 'repeat', disabled: one, onchange: (e) => { m.repeat = e.target.value; paintRepeat(); } }, EV_REPEAT.map(([k, l]) => h('option', { value: k, selected: k === m.repeat }, l)))), until,
    h('label', { class: 'field' }, h('span', null, '備註'), h('textarea', { name: 'note', rows: 2, maxlength: 1000, oninput: (e) => { m.note = e.target.value; } }, m.note))),
  h('p', { class: 'hint' }, '提醒會在電腦右下角跳出通知；在 iPhone 訂閱行事曆（設定 → 同步 → 行事曆）後，手機也會提醒。'));
  summaryTap(more);

  const form = h('div', { class: 'rows ev-form' }, h('label', { class: 'field ev-name' }, h('span', null, '要做什麼'), titleIn), said, quick, h('div', { class: 'mcal-box' }, cal.el, span, how), h('div', { class: 'ev-rest' }, times,
    h('div', { class: 'field' }, h('span', null, '分類'), kinds), h('label', { class: 'field' }, h('span', null, '和誰'), peopleInput), pick, more));
  const holder = h('div', { class: 'rows ev-sheet' }), which = h('div', { class: 'seg ev-which', role: 'group', 'aria-label': '一個還是一週' }); let wk = null;
  const show = (to) => {
    if (to === 'week' && !wk) wk = planWeek({ start: date && date !== evToday() ? plMon(date) : '', onCount: (n) => { if (wk && wk.on) foot(n); } });
    if (wk) wk.on = to === 'week';
    which.replaceChildren(...[['one', '一件事'], ['week', '排一週']].map(([k, l]) => h('button', { type: 'button', 'data-which': k, 'aria-pressed': String((k === 'week') === !!(wk && wk.on)), onclick: () => show(k) }, l)));
    holder.replaceChildren(add ? planTypeRow(m, () => dlg) : null, wk && wk.on ? wk.el : form);
    foot(wk && wk.on ? wk.count() : 0); const sc = holder.closest('.dlg-body'); if (sc) sc.scrollTop = 0;
  };
  const foot = (n) => { const b = dlg && dlg.querySelector('.dlg-foot .btn.primary'); if (b) { b.textContent = wk && wk.on ? (n ? `放進月曆（${n} 個）` : '放進月曆') : o ? '儲存' : '新增'; } };
  paintDays(); paintTimes(); paintPick(); paintKinds(); paintRepeat(); paintSaid(); show(week && !o ? 'week' : 'one');
  return new Promise((resolve) => {
    dlg = openDialog({ title: o ? (one ? `編輯 ${evMD(o.occ)} 這一次` : '編輯行程') : '新增行程', wide: true, body: holder, headAct: o ? null : which,
      primary: { label: o ? '儲存' : '新增', run: async () => {
        if (wk && wk.on) return wk.save(onChange, resolve);
        const p = { title: m.title, date: m.date, end_date: '', all_day: noTime(), time: m.time, end_time: m.end_time, people: m.people, kind: m.kind, location: m.location, note: m.note, budget: String(m.budget || '').replace(/,/g, ''), repeat: m.repeat, repeat_until: m.repeat ? m.repeat_until : '', remind: m.remind };
        if (many() && m.how === 'each') Object.assign(p, { repeat: 'daily', repeat_until: m.to, skip: m.work ? weekends() : [] }); else if (many()) p.end_date = m.to;
        if (p.skip && p.skip.includes(p.date)) { const first = Array.from({ length: plDays(m.date, m.to) }, (_, i) => evAddDays(m.date, i)).find((k) => !p.skip.includes(k)); if (first) { p.date = first; p.skip = p.skip.filter((k) => k > first); } else p.skip = []; }
        if (p.end_time && !p.all_day && !p.end_date && p.end_time < p.time) throw new Error('結束時間比開始早：改一下時間，或按 ✕ 不填結束');
        const r = o ? await api('PUT', `/api/events/${o.id}`, one ? { ...p, only: o.occ } : p) : await api('POST', '/api/events', { ...p, cid: planCid() });
        lsSet('pw_ev_kind', m.kind); if (m.remindSet) lsSet('pw_ev_remind', String(m.remind));
        if (r && r.queued) toast('電腦連不上：行程已先存在手機，電腦回來後自動補送');
        if (onChange) await onChange();
        const money = r && r.linked ? `，${r.linked} 筆花費也算進來了` : '';
        await afterChange(`${o ? '已儲存行程' : `已新增行程：${many() ? `${evMD(m.date)}～${evMD(m.to)}` : evMD(m.date)} ${m.title}`}${money}`, o || !r || r.id == null ? null : planBack([r.id]));
        resolve(r || {});
      } } });
    if (add || week) dlg.classList.add('plan-add'); foot(wk && wk.on ? wk.count() : 0);
    dlg.addEventListener('close', () => resolve(null));
  });
}
const planCid = () => `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const planBack = (ids) => ({ label: '復原', run: async () => { for (const id of ids) await api('DELETE', `/api/events/${id}`); await afterChange(ids.length > 1 ? `已收回 ${ids.length} 個行程` : '已收回這個行程'); } });

// ------------------------------------------------------------------ 排一週
// Seven days under each other, a line for each thing: 「14:00 組會」「9-12 實驗」. Enter begins another line on the same day. What was typed stays when another week is looked at.
function planWeek({ start = '', onCount }) {
  const today = evToday(), W = { start: start || (evDate(today).getDay() % 6 === 0 || evDate(today).getDay() === 5 ? evAddDays(plMon(today), 7) : plMon(today)), days: {}, each: '', eachAll: false, have: {}, remind: +(lsGet('pw_ev_wremind') || -1) };
  const el = h('div', { class: 'wkp' }), list = h('div', { class: 'wkp-days' }), name = h('b');
  const lines = (k) => (W.days[k] = W.days[k] || [{ text: '' }]), read = (l) => planRead(l.text, { hours: true }), full = () => Object.keys(W.days).sort().flatMap((k) => W.days[k].filter((l) => read(l).title).map((l) => ({ k, l })));
  const count = () => full().length + (planRead(W.each, { hours: true }).title ? 1 : 0), tell = () => onCount(count());
  const kindOf = (l, t) => l.kind || planKind(t) || 'other';
  const lineEl = (k, l) => {
    const dot = h('button', { type: 'button', class: 'wkp-dot', onclick: () => { const i = EV_KINDS.findIndex(([x]) => x === kindOf(l, read(l).title)); l.kind = EV_KINDS[(i + 1) % EV_KINDS.length][0]; paint(); tell(); } }), when = h('span', { class: 'wkp-when num' });
    const input = h('input', { name: 'wk-line', autocomplete: 'off', enterkeyhint: 'enter', maxlength: 80, value: l.text, placeholder: W.days[k][0] === l ? '例如 14:00 組會' : '', 'aria-label': `${evMD(k)} 週${plWd(k)} 的行程`, oninput: (e) => { l.text = e.target.value; l.src = null; paint(); tell(); } });
    const paint = () => { const r = read(l), kd = kindOf(l, r.title), lab = EV_LABEL[kd]; row.classList.toggle('on', !!r.title); dot.style.setProperty('--ev', EV_COLOR[kd]); dot.title = `分類：${lab}（點一下換）`; dot.setAttribute('aria-label', dot.title); when.textContent = r.title ? (r.time ? `${r.time}${r.end_time ? `–${r.end_time}` : ''}` : '整天') : ''; };
    input.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') { e.preventDefault(); const at = W.days[k].indexOf(l), next = W.days[k][at + 1]; if (l.text.trim() && !next) { W.days[k].push({ text: '' }); drawDay(k, at + 1); } else { const all = [...list.querySelectorAll('input[name=wk-line]')], i = all.indexOf(input); if (all[i + 1]) all[i + 1].focus(); } }
      else if (e.key === 'Backspace' && !input.value && W.days[k].length > 1) { e.preventDefault(); const at = W.days[k].indexOf(l); W.days[k].splice(at, 1); drawDay(k, Math.max(0, at - 1)); tell(); }
    });
    const row = h('div', { class: 'wkp-line' }, dot, input, when); paint(); return row;
  };
  const drawDay = (k, focus) => { const old = list.querySelector(`[data-day="${k}"]`), n = dayEl(k); old.replaceWith(n); if (focus != null) { const i = n.querySelectorAll('input[name=wk-line]')[focus]; if (i) i.focus(); } };
  const dayEl = (k) => {
    const hol = typeof offDay === 'function' && offShown() ? offDay(k) : '', free = evDate(k).getDay() % 6 === 0 || !!hol;
    return h('div', { class: `wkp-day${k < today ? ' was' : ''}${k === today ? ' now' : ''}`, 'data-day': k }, h('div', { class: 'wkp-name' + (free ? ' free' : '') }, h('b', null, `週${plWd(k)}`), h('span', { class: 'num' }, evMD(k)), hol ? h('small', null, hol) : null),
      h('div', { class: 'wkp-main' }, (W.have[k] || []).map((x) => h('span', { class: 'wkp-have', style: `--ev:${x.color}` }, `${x.all_day ? '' : `${x.time} `}${x.title}`)), lines(k).map((l) => lineEl(k, l)),
        lines(k)[lines(k).length - 1].text.trim() ? h('button', { type: 'button', class: 'btn sm ghost wkp-more', onclick: () => { W.days[k].push({ text: '' }); drawDay(k, W.days[k].length - 1); } }, '＋ 這天再一個') : null));
  };
  const week = () => Array.from({ length: 7 }, (_, i) => evAddDays(W.start, i));
  const draw = () => {
    const d = week(), gone = W.back === W.start ? [] : d.filter((k) => k < today && d[6] >= today && !(W.days[k] || []).some((l) => l.text.trim())); name.textContent = `${plSay(d[0])}～${plSay(d[6])}`;      // (of this week only what is still to come)
    list.replaceChildren(gone.length ? h('button', { type: 'button', class: 'btn sm ghost wkp-back', onclick: () => { W.back = W.start; draw(); } }, `前面 ${gone.length} 天也要填`) : null, ...d.filter((k) => !gone.includes(k)).map(dayEl)); el.querySelectorAll('.wkp-top [data-wk]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wk === W.start))); };
  const load = async () => {
    const at = W.start, r = await evRange(at, evAddDays(at, 6)); if (at !== W.start) return; W.have = {}; r.items.forEach((x) => week().forEach((k) => { if (evOn(x, k)) (W.have[k] = W.have[k] || []).push(x); }));
    if (!r.items.length) return; const a = document.activeElement, day = a && a.closest && a.closest('.wkp-day'), n = day ? [...day.querySelectorAll('input[name=wk-line]')].indexOf(a) : -1, key = day && day.dataset.day; draw(); if (n >= 0) drawDay(key, n);
  };
  const go = (k) => { W.start = k; draw(); load(); };
  // the same as the week before: what stood alone there (what repeats comes by itself), a line for each; its people and place go along while the line is left as it is
  const copy = async () => {
    const r = await evRange(evAddDays(W.start, -7), evAddDays(W.start, -1)), got = r.items.filter((x) => !x.dk && !x.repeat && x.occ === x.end); let n = 0;
    got.forEach((x) => { const k = evAddDays(x.occ, 7); if ((W.have[k] || []).some((y) => y.title === x.title && y.time === x.time)) return; const text = `${x.all_day ? '' : `${x.time}${x.end_time ? `-${x.end_time}` : ''} `}${x.title}`; if (lines(k).some((l) => l.text === text)) return;
      const at = lines(k).find((l) => !l.text.trim()), l = { text, kind: x.kind, src: x }; if (at) Object.assign(at, l); else W.days[k].push(l); n += 1; });
    draw(); tell(); toast(n ? `從上週帶來 ${n} 個，可以改了再放進月曆` : '上週沒有可以帶來的行程（重複的本來就會出現）', !n);
  };
  const thisWeek = plMon(today), top = h('div', { class: 'wkp-top' }, h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': '前一週', onclick: () => go(evAddDays(W.start, -7)) }, '‹'), name, h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': '後一週', onclick: () => go(evAddDays(W.start, 7)) }, '›'),
    h('span', { class: 'wkp-go' }, h('button', { type: 'button', class: 'chip', 'data-wk': thisWeek, onclick: () => go(thisWeek) }, '這週'), h('button', { type: 'button', class: 'chip', 'data-wk': evAddDays(thisWeek, 7), onclick: () => go(evAddDays(thisWeek, 7)) }, '下週'), h('button', { type: 'button', class: 'chip', onclick: () => copy().catch(fail) }, '照上週')));
  const eachIn = h('input', { name: 'wk-each', autocomplete: 'off', maxlength: 80, placeholder: '例如 9-18 上班', 'aria-label': '每天都有的', oninput: (e) => { W.each = e.target.value; tell(); } });
  const each = h('div', { class: 'wkp-each' }, h('label', { class: 'field' }, h('span', null, '每天都有的（可不填）'), eachIn), h('div', { class: 'seg', role: 'group', 'aria-label': '哪幾天' }, [[false, '一～五'], [true, '七天']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(W.eachAll === v), onclick: (e) => { W.eachAll = v; e.currentTarget.parentNode.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(!!i === v))); } }, l))));
  const remind = h('label', { class: 'field wkp-remind' }, h('span', null, '提醒'), h('select', { name: 'wk-remind', onchange: (e) => { W.remind = +e.target.value; lsSet('pw_ev_wremind', e.target.value); } }, EV_REMIND.map(([k, l]) => h('option', { value: k, selected: k === W.remind }, l))));
  el.append(top, h('p', { class: 'hint wkp-hint' }, '一行一件事，時間寫在前面或後面都可以：14:00 組會、下午3點到5點 實驗。不寫時間就是整天。'), each, list, remind); draw(); load();
  const save = async (onChange, resolve) => {
    const all = full(), e = planRead(W.each, { hours: true }), jobs = [], rem = (t) => (t ? W.remind : EV_REMIND.some(([k, , x]) => k === W.remind && x) ? W.remind : -1);
    if (e.title) jobs.push({ body: { title: e.title, date: W.start, all_day: !e.time, time: e.time, end_time: e.end_time, kind: planKind(e.title) || 'other', repeat: 'daily', repeat_until: evAddDays(W.start, W.eachAll ? 6 : 4), remind: rem(e.time) }, done: () => { W.each = eachIn.value = ''; } });
    all.forEach(({ k, l }) => { const r = read(l), s = l.src || {}; jobs.push({ body: { title: r.title, date: k, all_day: !r.time, time: r.time, end_time: r.end_time, kind: kindOf(l, r.title), people: s.people || [], location: s.location || '', remind: rem(r.time) }, done: () => { l.text = ''; } }); });
    if (!jobs.length) throw new Error('還沒有寫行程：在某一天打一行，例如 14:00 組會');
    const ids = []; let away = 0, money = 0;
    for (const [i, j] of jobs.entries()) {
      onCount(jobs.length - i);
      try { const r = await api('POST', '/api/events', { ...j.body, cid: planCid() }); if (r && r.id != null) ids.push(r.id); if (r && r.queued) away += 1; money += (r && r.linked) || 0; j.done(); }
      catch (err) { draw(); tell(); if (ids.length) await afterChange(`放進月曆 ${ids.length} 個，還有 ${jobs.length - i} 個沒放進去`, planBack(ids)); throw new Error(`「${j.body.title}」沒放進去：${err.message || err}`); }
    }
    if (S.cal && S.route === 'calendar') Object.assign(S.cal, { sel: '', y: +W.start.slice(0, 4), m: +W.start.slice(5, 7) });
    if (onChange) await onChange(); await afterChange(`${jobs.length} 個行程放進月曆了${away ? '（先存在手機，電腦回來再送）' : ''}${money ? `，${money} 筆花費也算進來了` : ''}`, ids.length ? planBack(ids) : null); resolve({ ids });
    return true;
  };
  return { el, count, save, on: false };
}

// ------------------------------------------------------------------ 換一天, on an event's card
const planSame = (e, k, len) => ({ title: e.title, date: k, end_date: len ? evAddDays(k, len) : '', all_day: !e.time, time: e.time, end_time: e.end_time, people: e.people, kind: e.kind, location: e.location, note: e.note, budget: e.budget, remind: e.remind });
const planDays = (o) => [['明天', evAddDays(evToday(), 1)], ['下週同一天', evAddDays(o.occ, 7)], ['下個月', (() => { const d = evDate(o.occ), n = new Date(d.getFullYear(), d.getMonth() + 1, 1), last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate(); n.setDate(Math.min(d.getDate(), last)); return evYmd(n); })()]].filter(([, k], i, a) => k !== o.occ && k >= (o.occ < evToday() ? evToday() : o.occ) && a.findIndex((x) => x[1] === k) === i);
// 1.81.138 (使用者 2027-01-01, 第 16 項「行程可以再約一次」): the same event on other days too — its time, its place, who with; as many days as are tapped. Until then it was the second half of 換一天, one day at a time
function planAgain(o, done) {
  const box = h('div', { class: 'ev-move ev-again' }), len = plDays(o.occ, o.end) - 1, go = h('button', { type: 'button', class: 'btn primary', disabled: true }, '點要再約的那幾天'); let days = [];
  const say = (l) => { days = l; go.disabled = !l.length; go.textContent = l.length > 1 ? `再約這 ${l.length} 天` : l.length ? `再約一次：${plSay(l[0])}` : '點要再約的那幾天'; };
  go.addEventListener('click', async () => {
    box.classList.add('busy'); const ids = [];
    try {
      const e = await api('GET', `/api/events/${o.id}`);
      for (const k of days) { const r = await api('POST', '/api/events', { ...planSame(e, k, len), cid: planCid() }); if (r && r.id != null) ids.push(r.id); }
      await done(days.length > 1 ? `再約了 ${days.length} 次：${o.title}` : `再約一次：${plSay(days[0])} ${o.title}`, ids.length ? planBack(ids) : null);
    } catch (e) { box.classList.remove('busy'); if (ids.length) { toast(`只約到 ${ids.length} 天，其他的沒有存成功：${e.message || e}`, true); } else fail(e); }
  });
  const cal = planCal({ from: o.occ < evToday() ? evToday() : o.occ, many: true, onPick: say });
  box.append(cal.el, h('p', { class: 'hint' }, `時間${o.time ? `（${o.time}）` : ''}、地點、和誰都一樣；可以一次點好幾天。`), go);
  return box;
}
function planMove(o, done) {
  const box = h('div', { class: 'ev-move' }), len = plDays(o.occ, o.end) - 1;
  const go = async (k) => {
    if (k === o.occ) return; box.classList.add('busy');
    try {
      const p = planSame(await api('GET', `/api/events/${o.id}`), k, len);
      const r = await api('PUT', `/api/events/${o.id}`, o.repeat ? { ...p, only: o.occ } : p), id = (r && r.id) || o.id;
      await done(`改到 ${plSay(k)}：${o.title}`, { label: '復原', run: async () => { await api('PUT', `/api/events/${id}`, { ...p, date: o.occ, end_date: len ? o.end : '' }); await afterChange('改回原來那天了'); } });
    } catch (e) { box.classList.remove('busy'); fail(e); }
  };
  const cal = planCal({ from: o.occ, single: true, onPick: (k) => go(k) });
  box.append(h('div', { class: 'mcal-quick' }, planDays(o).map(([l, k]) => h('button', { type: 'button', class: 'chip', onclick: () => go(k) }, `${l} ${evMD(k)}`))), cal.el, o.repeat ? h('p', { class: 'hint' }, '這是重複的行程：只搬這一次。') : null);
  return box;
}

// ------------------------------------------------------------------ ＋ held
// A tap on ＋ is 記一筆 as it always was. Held for a moment, what else can be written comes out above it: slide onto one and let go, or let go and tap one (✕ in the place of ＋ puts them away).
function planFan(fab, id, x0, y0) {
  const day = S.route === 'calendar' && S.cal && S.cal.sel ? S.cal.sel : '', item = (icon, words, run) => h('button', { type: 'button', class: 'fan-it', onclick: () => { if (still()) shut(run); } }, h('b', null, words), h('i', { 'aria-hidden': 'true' }, icon));
  // (the click a browser sends after the finger that held ＋ is lifted is not a choice; the next touch is)
  let deaf = 0; const still = () => performance.now() > deaf, hear = () => { deaf = 0; };
  const trip = (S.st.trips || []).find((t) => !t.done);                                      // 1.81.134: out with others just now — who paid this one?
  const items = [trip ? item('🧑‍🤝‍🧑', trip.tag.length > 7 ? '輪流付' : trip.tag, () => needScript('app-together.js').then(() => openTripPayOf(trip.id)).catch(fail)) : null, item('📷', '掃發票', () => { openQuickAdd({}); setTimeout(() => { const b = document.querySelector('dialog[open] .qa-scan'); if (b) b.click(); }, 60); }), item('🗓️', '排一週', () => openEventDialog(null, { date: day, add: true, week: true })), item('📅', '行程', () => openEventDialog(null, { date: day, add: true }))].filter(Boolean);
  const r = fab.getBoundingClientRect(), veil = h('div', { class: 'fan', role: 'menu', 'aria-label': '要寫什麼', style: `--fx:${Math.round(innerWidth - r.right)}px;--fy:${Math.round(innerHeight - r.bottom)}px;--fs:${Math.round(r.width)}px` }, h('div', { class: 'fan-list' }, items, h('button', { type: 'button', class: 'fan-x', 'aria-label': '收起來', onclick: () => { if (still()) shut(); } }, '✕')));
  let on = null, over = false; const at = (x, y) => items.find((b) => { const q = b.getBoundingClientRect(); return y >= q.top - 3 && y <= q.bottom + 3 && x >= q.left - 40; }) || null;
  const light = (b) => { if (b === on) return; if (on) on.classList.remove('on'); on = b; if (on) { on.classList.add('on'); pwHaptic(); } };
  const shut = (run) => { if (over) return; over = true; stop(); document.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', hear, true); fab.classList.remove('held'); veil.classList.add('out'); setTimeout(() => veil.remove(), 160); unlockScroll(); if (run) run(); };
  const move = (e) => { if (e.pointerId === id) light(at(e.clientX, e.clientY)); }, up = (e) => { if (e.pointerId !== id) return; stop(); if (on) { on.click(); return; } deaf = performance.now() + 400; if (Math.hypot(e.clientX - x0, e.clientY - y0) > 60) shut(); }, key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } };
  const stop = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', stop); };
  veil.addEventListener('click', (e) => { if (still() && (e.target === veil || e.target.classList.contains('fan-list'))) shut(); });
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', stop); document.addEventListener('keydown', key, true); document.addEventListener('pointerdown', hear, true);
  lockScroll(); fab.classList.add('held'); document.body.append(veil); pwHaptic(); return veil;
}
