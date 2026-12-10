/* 1.77.0 — 行事曆: events on the month calendar ("12/15 19:00 跟小明吃飯"), next to the money.
   The month grid shows each day's events (coloured chips on a wide screen, coloured dots on a phone); tapping a day lists that day's events and
   entries under the grid. An event opens a card: when, who, where, what it was expected to cost and what it really cost, with
   「記這次花費」 (an expense linked to this event) and 「分帳／代墊」 (a split bill with the people already filled in).
   A person opens what you did together and what they still owe. The overview has a 「接下來的行程」 card.
   The numbers and repeats are worked out by the server (events.py); only functions here: nothing touches `S` until a page is drawn. */
'use strict';

const EV_KINDS = [['friends', '朋友', '#e8833a'], ['family', '家人', '#d9536f'], ['work', '工作', '#3b7dd8'], ['bill', '繳費', '#2e9d5b'], ['me', '自己', '#8e6bd1'], ['other', '其他', '#7d8590']];
const EV_COLOR = Object.fromEntries(EV_KINDS.map(([k, , c]) => [k, c]));
const EV_LABEL = Object.fromEntries(EV_KINDS.map(([k, l]) => [k, l]));
const EV_REPEAT = [['', '不重複'], ['daily', '每天'], ['weekly', '每週'], ['monthly', '每月'], ['yearly', '每年']];
const EV_REMIND = [[-1, '不提醒', '不提醒'], [0, '準時', '當天早上 9 點'], [10, '10 分鐘前', null], [30, '30 分鐘前', null], [60, '1 小時前', null], [120, '2 小時前', null],
  [1440, '1 天前', '前一天早上 9 點'], [2880, '2 天前', '兩天前早上 9 點'], [10080, '1 週前', '一週前早上 9 點']];
const EV_WEEK = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
const evDate = (iso) => new Date(`${iso}T00:00:00`);
const evYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const evToday = () => evYmd(new Date());
const evAddDays = (iso, n) => { const d = evDate(iso); d.setDate(d.getDate() + n); return evYmd(d); };
const evMD = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
function evDayName(iso) {
  const t = evToday(), diff = Math.round((evDate(iso) - evDate(t)) / 86400000);
  if (diff === 0) return '今天'; if (diff === 1) return '明天'; if (diff === 2) return '後天'; if (diff === -1) return '昨天';
  return `${evMD(iso)} ${EV_WEEK[evDate(iso).getDay()]}`;
}
const evOn = (o, day) => o.occ <= day && day <= o.end;
function evWhen(o, { long } = {}) {
  const time = o.all_day ? '整天' : `${o.time}${o.end_time ? '–' + o.end_time : ''}`;
  const span = o.end !== o.occ ? `${evMD(o.occ)}–${evMD(o.end)}` : '';
  if (!long) return span ? `${span} ${o.all_day ? '' : time}`.trim() : time;
  return `${span || `${evMD(o.occ)} ${EV_WEEK[evDate(o.occ).getDay()]}`}　${time}`;
}
function evRepeatText(o) {
  if (!o.repeat) return '';
  const label = (EV_REPEAT.find(([k]) => k === o.repeat) || [, ''])[1];
  return `${label}重複${o.repeat_until ? `，到 ${o.repeat_until.replace(/-/g, '/')}` : ''}`;
}
function evMoney(o) {
  const base = o.base || (S.st && S.st.base) || 'TWD';
  if (o.linked) return h('span', { class: 'ev-money spent' }, `已花 ${num(o.spent, base)}`);
  if (o.budget) return h('span', { class: 'ev-money' }, `預計 ${num(Number(o.budget), base)}`);
  return null;
}

// ------------------------------------------------------------------ reading
async function evRange(from, to) {
  try { return await api('GET', `/api/events?from=${from}&to=${to}`); } catch (e) { return { items: [], planned: 0, planned_count: 0, base: S.st.base, failed: true }; }
}

// one row of an event (the calendar's day list, the overview card, a person)
function evRow(o, { showDay = false, onChange = null } = {}) {
  const who = o.people && o.people.length ? `和 ${o.people.slice(0, 3).join('、')}${o.people.length > 3 ? ` 等 ${o.people.length} 人` : ''}` : '';
  return h('button', { type: 'button', class: 'ev-row' + (o.past ? ' past' : ''), style: `--ev:${o.color || EV_COLOR[o.kind] || EV_COLOR.other}`,
    'aria-label': `${o.title}，${showDay ? evDayName(o.occ) + ' ' : ''}${evWhen(o)}${who ? '，' + who : ''}`, onclick: () => openEventCard(o, onChange) },
    h('span', { class: 'ev-time' }, showDay ? h('b', null, evDayName(o.occ)) : null, h('span', null, evWhen(o))),
    h('span', { class: 'ev-main' },
      h('b', { class: 'ev-title' }, o.title, o.repeat ? h('span', { class: 'ev-rep', title: evRepeatText(o), 'aria-hidden': 'true' }, ' ↻') : null),
      (who || o.location) ? h('span', { class: 'ev-sub' }, [who, o.location ? `📍 ${o.location}` : ''].filter(Boolean).join('　')) : null),
    evMoney(o));
}

// ------------------------------------------------------------------ the month grid's part
function evCellMarks(list, phone) {
  if (!list || !list.length) return null;
  if (phone) {
    return h('span', { class: 'cal-evdots', 'aria-hidden': 'true' }, list.slice(0, 3).map((o) => h('i', { style: `background:${o.color}` })),
      list.length > 3 ? h('small', null, '+') : null);
  }
  return h('span', { class: 'cal-evs', 'aria-hidden': 'true' },
    list.slice(0, 2).map((o) => h('span', { class: 'cal-ev', style: `--ev:${o.color}` }, o.all_day ? o.title : `${o.time} ${o.title}`)),
    list.length > 2 ? h('span', { class: 'cal-ev more' }, `還有 ${list.length - 2} 個`) : null);
}

// what the day list under the grid shows above that day's entries
function evDaySection(day, list, onChange) {
  const todays = list.filter((o) => evOn(o, day));
  return h('div', { class: 'ev-day' },
    todays.length ? h('div', { class: 'ev-list' }, todays.map((o) => evRow(o, { onChange })))
      : h('p', { class: 'hint ev-none' }, '這天沒有行程。'));
}

// ------------------------------------------------------------------ an event's card
function openEventCard(o, onChange) {
  const base = o.base || S.st.base;
  const done = async (msg) => { if (onChange) await onChange(); await afterChange(msg); };
  const lines = [
    h('div', { class: 'ev-card-when' }, h('b', null, evWhen(o, { long: true })), o.repeat ? h('span', { class: 'muted' }, `　${evRepeatText(o)}`) : null),
  ];
  if (o.people && o.people.length) {
    lines.push(h('div', { class: 'ev-card-people' }, h('span', { class: 'muted' }, '和誰　'),
      o.people.map((n) => h('button', { type: 'button', class: 'chip ev-person', onclick: () => openPersonCard(n) }, n))));
  }
  if (o.location) lines.push(h('div', null, h('span', { class: 'muted' }, '地點　'), o.location));
  if (o.remind != null && o.remind >= 0) {
    const r = EV_REMIND.find(([k]) => k === o.remind);
    lines.push(h('div', null, h('span', { class: 'muted' }, '提醒　'), r ? (o.all_day ? r[2] || r[1] : r[1]) : ''));
  }
  if (o.note) lines.push(h('div', { class: 'ev-card-note' }, o.note));
  const money = [];
  if (o.budget) money.push(h('div', null, h('span', { class: 'muted' }, '預計花費　'), h('b', { class: 'num' }, num(Number(o.budget), base)), h('span', { class: 'ccy' }, base)));
  if (o.linked) {
    const over = o.budget && o.spent > Number(o.budget);
    money.push(h('div', null, h('span', { class: 'muted' }, '實際花費　'), h('b', { class: 'num ' + (over ? 'neg' : '') }, num(o.spent, base)), h('span', { class: 'ccy' }, base),
      h('span', { class: 'muted' }, `　${o.linked} 筆${over ? `，比預計多 ${num(o.spent - Number(o.budget), base)}` : ''}`)));
  }
  const acts = h('div', { class: 'ev-card-acts' },
    h('button', { class: 'btn primary', type: 'button', id: 'ev-spend', onclick: () => { dlg.close(); evRecordSpend(o, onChange); } }, o.linked ? '再記一筆花費' : '記這次花費'),
    h('button', { class: 'btn', type: 'button', id: 'ev-split', onclick: () => { dlg.close(); evRecordSplit(o, onChange); } }, o.people && o.people.length ? `分帳（${o.people.length} 位朋友）` : '分帳／代墊'));
  const body = h('div', { class: 'ev-card', style: `--ev:${o.color}` },
    h('div', { class: 'ev-card-kind' }, h('i', { 'aria-hidden': 'true' }), EV_LABEL[o.kind] || '其他'),
    ...lines, money.length ? h('div', { class: 'ev-card-money' }, ...money) : null, acts,
    o.linked ? h('p', { class: 'hint' }, '從這裡記的花費會算進這個行程；分帳時朋友要還的錢會出現在「代墊」。') : null);
  const dlg = openDialog({ title: o.title, body,
    extraFoot: h('span', { class: 'ev-foot' },
      h('button', { class: 'btn danger', type: 'button', id: 'ev-delete', onclick: async () => { if (await evDelete(o)) { dlg.close(); await done('已刪除行程'); } } }, '刪除'),
      h('button', { class: 'btn', type: 'button', id: 'ev-edit', onclick: async () => { dlg.close(); await openEventDialog(o, { onChange }); } }, '編輯')) });
  return dlg;
}

// a choice between two answers (or cancel) -> the key, or null
function evChoose(title, message, options) {
  return new Promise((resolve) => {
    let picked = null;
    const dlg = openDialog({ title, body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('p', { style: 'margin:0' }, message),
      h('div', { class: 'ev-choose' }, options.map(([key, label, cls]) => h('button', { class: 'btn ' + (cls || ''), type: 'button', 'data-key': key, onclick: () => { picked = key; dlg.close(); } }, label)))) });
    dlg.addEventListener('close', () => resolve(picked));
  });
}

async function evDelete(o) {
  try {
    if (o.repeat) {
      const k = await evChoose('刪除重複的行程', `「${o.title}」是${evRepeatText(o)}的行程。`, [['one', `只刪 ${evMD(o.occ)} 這一次`], ['all', '整個系列都刪除', 'danger']]);
      if (!k) return false;
      await api('DELETE', `/api/events/${o.id}${k === 'one' ? `?only=${o.occ}` : ''}`);
      return true;
    }
    if (!(await confirmBox({ title: '刪除行程？', message: `「${o.title}」${o.linked ? '。已記的花費會留著，只是不再算進這個行程。' : ''}`, confirmLabel: '刪除', danger: true }))) return false;
    await api('DELETE', `/api/events/${o.id}`);
    return true;
  } catch (e) { fail(e); return false; }
}

async function evLink(o, made, onChange) {
  if (!made || made.queued || !made.id) { toast('電腦連不上：花費已先存在手機，回來後再到行程按一次「記這次花費」連起來', true); return; }
  try { await api('POST', `/api/events/${o.id}/link`, { tx_id: made.id, occ: o.occ }); if (onChange) await onChange(); }
  catch (e) { toast(`花費已記下，但沒連到行程：${e.message || e}`, true); }
}

function evRecordSpend(o, onChange) {
  const note = o.title + (o.people && o.people.length ? `（和 ${o.people.join('、')}）` : '');
  openQuickAdd({ date: o.occ, title: `記這次花費：${o.title}`, seed: { note, amount: '' }, onSaved: (m, made) => evLink(o, made, onChange) });
}

function evRecordSplit(o, onChange) {
  if (typeof openBillDialog !== 'function') return;
  const time = `${o.occ}T${o.time || nowLocal().slice(11, 16)}`;
  openBillDialog({ title: o.title, time, names: o.people || [], onSaved: (res) => evLink(o, { id: res.primary_id }, onChange) });
}

// ------------------------------------------------------------------ add / edit
async function openEventDialog(o = null, { date = '', onChange = null, people: withWho = '' } = {}) {
  let mode = 'all';
  if (o && o.repeat) {
    const k = await evChoose('編輯重複的行程', `「${o.title}」是${evRepeatText(o)}的行程。`, [['one', `只改 ${evMD(o.occ)} 這一次`], ['all', '改整個系列', 'primary']]);
    if (!k) return null;
    mode = k;
  }
  let full = null;
  if (o) { try { full = await api('GET', `/api/events/${o.id}`); } catch (e) { fail(e); return null; } }
  const src = full || {};
  const m = {
    title: src.title || '', date: o ? (mode === 'one' ? o.occ : src.date) : (date || evToday()), end_date: mode === 'one' ? '' : (src.end_date || ''),
    all_day: o ? !src.time : false, time: src.time || '', end_time: src.end_time || '', people: o ? (src.people || []).join('、') : withWho, kind: src.kind || 'friends',
    location: src.location || '', note: src.note || '', budget: src.budget || '', repeat: mode === 'one' ? '' : (src.repeat || ''), repeat_until: src.repeat_until || '',
    remind: src.remind != null ? src.remind : 60,
  };
  if (!o && !m.time) { const n = new Date(); m.time = `${pad(Math.min(23, n.getHours() + 1))}:00`; }
  if (o && mode === 'one' && o.end !== o.occ) m.end_date = o.end;
  let people = [];
  try { people = (await api('GET', '/api/events/people')).people || []; } catch (e) { /* suggestions are optional */ }

  const timeRow = h('div', { class: 'ev-times' });
  const remindSel = h('select', { name: 'remind', 'aria-label': '提醒', onchange: (e) => { m.remind = +e.target.value; } });
  const paintRemind = () => remindSel.replaceChildren(...EV_REMIND.filter(([k, , day]) => !m.all_day || day).map(([k, l, day]) =>
    h('option', { value: k, selected: k === m.remind }, m.all_day ? day : l)));
  const paintTimes = () => {
    timeRow.replaceChildren(
      h('label', { class: 'field' }, h('span', null, '開始'), h('input', { type: 'time', name: 'time', value: m.time, disabled: m.all_day, oninput: (e) => { m.time = e.target.value; } })),
      h('label', { class: 'field' }, h('span', null, '結束（可不填）'), h('input', { type: 'time', name: 'end_time', value: m.end_time, disabled: m.all_day, oninput: (e) => { m.end_time = e.target.value; } })));
    timeRow.hidden = m.all_day;
    if (m.all_day && !EV_REMIND.find(([k, , d]) => k === m.remind && d)) m.remind = -1;
    paintRemind();
  };
  const peopleInput = h('input', { name: 'people', autocomplete: 'off', maxlength: 400, placeholder: '例如：小明、阿華（用頓號或逗號分開）', value: m.people, oninput: (e) => { m.people = e.target.value; paintPick(); } });
  const pick = h('div', { class: 'ev-pick' });
  const paintPick = () => {
    const have = m.people.split(/[、,，;；]+/).map((x) => x.trim()).filter(Boolean);
    const sug = people.filter((n) => !have.includes(n)).slice(0, 8);
    pick.replaceChildren(...sug.map((n) => h('button', { type: 'button', class: 'chip', onclick: () => { m.people = [...have, n].join('、'); peopleInput.value = m.people; paintPick(); } }, `＋ ${n}`)));
    pick.hidden = !sug.length;
  };
  const kinds = h('div', { class: 'ev-kinds', role: 'radiogroup', 'aria-label': '分類' });
  const paintKinds = () => kinds.replaceChildren(...EV_KINDS.map(([k, l, c]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(m.kind === k), class: 'ev-kind' + (m.kind === k ? ' on' : ''), style: `--ev:${c}`,
    onclick: () => { m.kind = k; paintKinds(); } }, h('i', { 'aria-hidden': 'true' }), l)));
  const untilBox = h('label', { class: 'field' }, h('span', null, '重複到（可不填 = 一直重複）'), h('input', { type: 'date', name: 'repeat_until', value: m.repeat_until, onchange: (e) => { m.repeat_until = e.target.value; } }));
  const paintRepeat = () => { untilBox.hidden = !m.repeat; };
  const more = h('details', { class: 'ev-more', open: !!(m.end_date || m.note) },
    h('summary', null, '更多：好幾天的行程、備註'),
    h('label', { class: 'field' }, h('span', null, '結束日期（跨好幾天時才填）'), h('input', { type: 'date', name: 'end_date', value: m.end_date, onchange: (e) => { m.end_date = e.target.value; } })),
    h('label', { class: 'field' }, h('span', null, '備註'), h('textarea', { name: 'note', rows: 2, maxlength: 1000, oninput: (e) => { m.note = e.target.value; } }, m.note)));
  const body = h('div', { class: 'rows ev-form', style: 'padding:0;max-width:none' },
    h('label', { class: 'field' }, h('span', null, '要做什麼'), h('input', { name: 'title', maxlength: 60, autocomplete: 'off', placeholder: '例如：跟小明吃飯', value: m.title, oninput: (e) => { m.title = e.target.value; } })),
    h('div', { class: 'grid2' },
      h('label', { class: 'field' }, h('span', null, '日期'), h('input', { type: 'date', name: 'date', value: m.date, onchange: (e) => { m.date = e.target.value; } })),
      h('label', { class: 'row-inline ev-allday' }, h('input', { type: 'checkbox', name: 'all_day', checked: m.all_day, onchange: (e) => { m.all_day = e.target.checked; paintTimes(); } }), h('span', null, h('b', null, '整天'), '（不用填時間）'))),
    timeRow,
    h('label', { class: 'field' }, h('span', null, '和誰（可不填）'), peopleInput), pick,
    h('div', { class: 'field' }, h('span', null, '分類'), kinds),
    h('label', { class: 'field' }, h('span', null, '地點（可不填）'), h('input', { name: 'location', maxlength: 100, autocomplete: 'off', placeholder: '例如：信義區 鼎泰豐', value: m.location, oninput: (e) => { m.location = e.target.value; } })),
    h('div', { class: 'grid2' },
      h('label', { class: 'field' }, h('span', null, '提醒'), remindSel),
      h('label', { class: 'field' }, h('span', null, '預計花費（可不填）'), h('span', { class: 'row-inline' }, h('input', { class: 'amt', name: 'budget', inputmode: 'decimal', autocomplete: 'off', placeholder: '例如 800', value: m.budget, oninput: (e) => { m.budget = e.target.value; } }), h('span', { class: 'ccy' }, S.st.base)))),
    h('div', { class: 'grid2' },
      h('label', { class: 'field' }, h('span', null, '重複'), h('select', { name: 'repeat', disabled: mode === 'one', onchange: (e) => { m.repeat = e.target.value; paintRepeat(); } }, EV_REPEAT.map(([k, l]) => h('option', { value: k, selected: k === m.repeat }, l)))),
      untilBox),
    more,
    h('p', { class: 'hint' }, '提醒會在電腦右下角跳出通知；在 iPhone 訂閱行事曆（設定 → 同步 → 行事曆）後，手機也會提醒。'));
  paintTimes(); paintPick(); paintKinds(); paintRepeat();
  return new Promise((resolve) => {
    const dlg = openDialog({ title: o ? (mode === 'one' ? `編輯 ${evMD(o.occ)} 這一次` : '編輯行程') : `新增行程${date ? '：' + evMD(date) : ''}`, wide: true, body,
      primary: { label: o ? '儲存' : '新增', run: async () => {
        const p = { title: m.title, date: m.date, end_date: m.end_date, all_day: m.all_day, time: m.time, end_time: m.end_time, people: m.people, kind: m.kind,
          location: m.location, note: m.note, budget: String(m.budget || '').replace(/,/g, ''), repeat: m.repeat, repeat_until: m.repeat ? m.repeat_until : '', remind: m.remind };
        let r;
        if (o) r = await api('PUT', `/api/events/${o.id}`, mode === 'one' ? { ...p, only: o.occ } : p);
        else r = await api('POST', '/api/events', { ...p, cid: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` });
        if (r && r.queued) toast('電腦連不上：行程已先存在手機，電腦回來後自動補送');
        if (onChange) await onChange();
        await afterChange(o ? '已儲存行程' : `已新增行程：${evMD(m.date)} ${m.title}`);
        resolve(r || {});
      } } });
    dlg.addEventListener('close', () => resolve(null));
  });
}

// ------------------------------------------------------------------ a person
async function openPersonCard(name) {
  let p;
  try { p = await api('GET', `/api/events/person?name=${encodeURIComponent(name)}`); } catch (e) { fail(e); return; }
  const base = p.base;
  const stats = h('div', { class: 'ev-stats' },
    h('div', null, h('span', { class: 'muted' }, '見過面'), h('b', null, `${p.met} 次`), p.last ? h('small', { class: 'muted' }, `最近 ${evMD(p.last)}`) : null),
    h('div', null, h('span', { class: 'muted' }, '一起花了'), h('b', { class: 'num' }, num(p.spent, base)), h('small', { class: 'muted' }, '從行程記的花費')),
    h('div', null, h('span', { class: 'muted' }, '還欠你'), p.owed.length ? h('b', { class: 'num neg' }, p.owed.map((g) => g.remaining.map((x) => `${num(x.amount, x.currency)} ${x.currency}`).join(' + ')).join('、'))
      : h('b', null, '沒有'), p.owed.length ? h('small', { class: 'muted' }, '代墊還沒收回') : null));
  const lists = [];
  if (p.coming.length) lists.push(h('h3', null, '接下來'), h('div', { class: 'ev-list' }, p.coming.slice(0, 5).map((o) => evRow(o, { showDay: true }))));
  if (p.past.length) lists.push(h('h3', null, '之前'), h('div', { class: 'ev-list' }, p.past.slice(0, 10).map((o) => evRow(o, { showDay: true }))));
  if (!lists.length) lists.push(h('p', { class: 'hint' }, '還沒有和這個人的行程。'));
  openDialog({ title: name, wide: true, body: h('div', { class: 'ev-person-card' }, stats, ...lists),
    extraFoot: h('span', { class: 'ev-foot' },
      h('button', { class: 'btn', type: 'button', onclick: (e) => { e.target.closest('dialog').close(); openQuickAdd({ title: `幫 ${name} 代墊`, seed: { advance: 'friend', counterparty: name } }); } }, '幫他代墊一筆'),
      h('button', { class: 'btn', type: 'button', onclick: (e) => { e.target.closest('dialog').close(); openEventDialog(null, { people: name }); } }, '和他約一個行程')) });
}

// ------------------------------------------------------------------ the overview card
async function eventsBlock() {
  let r;
  try { r = await api('GET', '/api/events/upcoming?days=7'); } catch (e) { return null; }
  const head = h('div', { class: 'section-head' }, h('h2', null, '接下來的行程'), h('span', { class: 'head-btns' },
    h('button', { class: 'btn sm', type: 'button', onclick: () => openEventDialog(null, {}) }, '＋ 行程'),
    h('a', { class: 'btn sm ghost', href: '#/calendar' }, '月曆')));
  if (!r.items.length) {
    return h('section', { class: 'section ev-home ev-empty' }, head,
      h('p', { class: 'hint' }, '這 7 天沒有行程。按「＋ 行程」記下約會、聚餐、繳費日，到時候會提醒你，吃完飯也能一鍵記帳。'));
  }
  const groups = [];
  let last = '';
  r.items.slice(0, 8).forEach((o) => {
    const day = o.occ < evToday() ? evToday() : o.occ;
    if (day !== last) { groups.push(h('div', { class: 'ev-day-label' + (day === evToday() ? ' today' : '') }, evDayName(day))); last = day; }
    groups.push(evRow(o, { onChange: () => renderRoute() }));
  });
  const sub = [];
  if (r.today) sub.push(h('b', null, `今天有 ${r.today} 個行程`));
  if (r.planned) sub.push(h('span', null, `這 7 天預計花 ${num(r.planned, r.base)}`));
  return h('section', { class: 'section ev-home' }, head,
    sub.length ? h('p', { class: 'ev-home-sub' }, ...sub.flatMap((x, i) => (i ? ['　', x] : [x]))) : null,
    h('div', { class: 'ev-list' }, groups),
    r.items.length > 8 ? h('a', { class: 'hint', href: '#/calendar' }, `還有 ${r.items.length - 8} 個，到月曆看全部`) : null);
}

// ------------------------------------------------------------------ Settings → 行事曆
async function evCopy(text) {
  try { await navigator.clipboard.writeText(text); toast('已複製'); } catch { toast('這個瀏覽器不讓程式複製，請手動選取文字', true); }
}
function calendarSection() {
  const box = h('div', { class: 'rows ev-set', id: 'calendar-section' }, h('p', { class: 'muted', style: 'margin:0' }, '讀取中…'));
  const sec = h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', null, '行事曆')), box);
  const paint = async () => {
    let feed = null, g = null;
    try { feed = await api('GET', '/api/calendar/feed'); } catch (e) { /* older computer copy */ }
    try { g = await api('GET', '/api/gcal'); } catch (e) { g = null; }            // only on the computer
    const parts = [h('p', { class: 'hint', style: 'margin:0' }, '行程會出現在月曆和總覽。設了提醒的行程，時間到時電腦右下角會跳出通知（Tallomi 要開著，視窗關掉在背景也可以）。')];
    // iPhone subscription
    const ip = [h('h3', null, 'iPhone 內建行事曆（訂閱）')];
    if (!feed) ip.push(h('p', { class: 'hint' }, '電腦上的 Tallomi 版本太舊，請先更新。'));
    else if (!feed.enabled) {
      ip.push(h('p', { class: 'hint' }, '打開後，iPhone 的「行事曆」App 和桌面小工具都會出現 Tallomi 的行程，iPhone 也會照你設的時間提醒。只會「讀」，不會從 iPhone 改到 Tallomi。'),
        h('button', { class: 'btn primary', type: 'button', id: 'feed-on', onclick: async () => { try { await api('PUT', '/api/calendar/feed', { enabled: true }); paint(); } catch (e) { fail(e); } } }, '打開行事曆訂閱'));
    } else {
      if (feed.phone_url) {
        ip.push(h('ol', { class: 'ev-steps' },
          h('li', null, '在 iPhone 上用 Tallomi 打開這一頁，按「加入 iPhone 行事曆」，再按「訂閱」。'),
          h('li', null, '或在 iPhone 的「設定 → App → 行事曆 → 行事曆帳號 → 加入帳號 → 其他 → 加入已訂閱的行事曆」，貼上下面的網址。'),
          h('li', null, 'iPhone 要開著 Tailscale 才會更新（和手機連 Tallomi 一樣）；大約每 15 分鐘更新一次。')),
          h('div', { class: 'ev-url' }, h('code', { class: 'prog-path' }, feed.phone_url)),
          h('div', { class: 'prog-btns' },
            h('a', { class: 'btn primary', href: feed.webcal, id: 'feed-webcal' }, '加入 iPhone 行事曆'),
            h('button', { class: 'btn', type: 'button', onclick: () => evCopy(feed.phone_url) }, '複製網址')));
      } else {
        ip.push(h('p', { class: 'hint' }, '要先開啟「手機連線」（同一個群組裡），iPhone 才連得到這個行事曆。'));
      }
      if (feed.local_url) ip.push(h('p', { class: 'hint' }, '這台電腦上的行事曆程式（例如 Outlook）也可以訂閱：', h('code', { class: 'prog-path' }, feed.local_url)));
      ip.push(h('div', { class: 'prog-btns' },
        h('button', { class: 'btn', type: 'button', onclick: async () => {
          if (!(await confirmBox({ title: '換一個新網址？', message: '舊網址會失效，已經訂閱的 iPhone 要用新網址重新訂閱一次。網址外流時才需要換。', confirmLabel: '換新網址' }))) return;
          try { await api('PUT', '/api/calendar/feed', { renew: true }); paint(); toast('已換新網址'); } catch (e) { fail(e); } } }, '換新網址'),
        h('button', { class: 'btn', type: 'button', onclick: async () => { try { await api('PUT', '/api/calendar/feed', { enabled: false }); paint(); } catch (e) { fail(e); } } }, '關閉訂閱')));
    }
    parts.push(h('div', { class: 'ev-set-part' }, ...ip));
    // Google Calendar
    if (g) {
      const gp = [h('h3', null, 'Google 日曆')];
      if (!g.has_credentials) gp.push(h('p', { class: 'hint' }, '用和「Google 試算表」同一把服務帳戶金鑰：先到', setJump('設定 → 同步 → Google 試算表', 'sync', 'Google 試算表'), '上傳 service_account.json。'));
      else {
        const calIn = h('input', { name: 'gcal_calendar', autocomplete: 'off', placeholder: '你的 Gmail，例如 me@gmail.com', value: g.calendar || '' });
        const st = g.status || {};
        gp.push(h('ol', { class: 'ev-steps' },
          h('li', null, '打開 Google 日曆 → 你的日曆旁「⋮」→「設定和共用」→「與特定使用者共用」→ 新增 ', h('code', null, g.email), '，權限選「變更活動」。',
            h('button', { class: 'btn sm ghost', type: 'button', onclick: () => evCopy(g.email) }, '複製')),
          h('li', null, '開啟 Google Calendar API（免費）：', h('a', { href: g.api_url, target: '_blank', rel: 'noopener' }, '開啟 Google Calendar API'), '，按「啟用」。'),
          h('li', null, '在下面填日曆 ID（主要日曆就是你的 Gmail 地址），按「儲存並同步」。')),
          h('label', { class: 'field' }, h('span', null, '日曆 ID'), calIn),
          h('label', { class: 'row-inline' }, h('input', { type: 'checkbox', id: 'gcal-on', checked: g.on, onchange: async (e) => { try { await api('PUT', '/api/gcal', { on: e.target.checked, calendar: calIn.value.trim() }); paint(); } catch (err) { fail(err); e.target.checked = !e.target.checked; } } }),
            h('span', null, h('b', null, '自動同步'), '（新增、修改、刪除行程後自動寫到 Google 日曆）')),
          h('div', { class: 'prog-btns' }, h('button', { class: 'btn primary', type: 'button', id: 'gcal-sync', onclick: async (e) => {
            e.target.disabled = true;
            try { await api('PUT', '/api/gcal', { calendar: calIn.value.trim(), on: true }); const r = await api('POST', '/api/gcal/sync', {}); toast(`已同步 ${r.count} 個行程到 Google 日曆`); paint(); }
            catch (err) { fail(err); paint(); } finally { e.target.disabled = false; } } }, '儲存並同步')),
          st.error ? h('p', { class: 'neg', id: 'gcal-error' }, st.error)
            : (st.last_ok ? h('p', { class: 'hint' }, `上次同步：${String(st.last_ok).slice(0, 16).replace('T', ' ')}${st.count ? `，${st.count} 個行程` : ''}`) : null),
          h('p', { class: 'hint' }, '以 Tallomi 為準：在 Google 日曆改了 Tallomi 的行程，下次同步會被蓋回來；要改請在 Tallomi 改。'));
      }
      parts.push(h('div', { class: 'ev-set-part' }, ...gp));
    }
    box.replaceChildren(...parts);
  };
  paint();
  return sec;
}
