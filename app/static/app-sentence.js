/* Tallomi 1.81.133 — 長表單換成一句話 (使用者 2026-12-31 09:43 選的第 3 項「長表單換成一句話填空」): a form read as one sentence with blanks in it. A blank is tapped, what it can be stands under the sentence,
   and once it is chosen the next empty one opens by itself. The values, the checks and 儲存 are those of the form it stands for, which is one tap away (⇄ 原本): 定期交易 (openRecurringEditor), 目標 and 願望
   (openGoalDialog), 出國模式 (openAbroadDialog). Read when the look is chosen (LOOKS.form); only functions here. */
'use strict';

// say(): strings, and blanks { k, t: what is in it ('' = empty), q: what an empty one says, maybe: it may stay empty }. ask[k]: { q: the question, draw(next): what to choose from }.
// more(): what can be added to the sentence: { k, label, on }. keep: { open } stays with the form when it draws the sentence anew
function sentenceForm({ keep, say, ask, more = null, top = null, hint = '' }) {
  const line = h('p', { class: 'snt-line' }), box = h('div', { class: 'snt-ask no-page-swipe' }), extra = h('div', { class: 'snt-more', role: 'group', 'aria-label': '還可以加' });
  const words = () => say().flat(3).filter(Boolean), blanks = () => words().filter((x) => typeof x === 'object');
  const paintLine = () => {
    line.replaceChildren(...words().map((x) => (typeof x === 'string' ? x : h('button', { type: 'button', class: `snt-b${x.t ? '' : ' empty'}${x.k === keep.open ? ' on' : ''}`, 'data-k': x.k, 'aria-expanded': String(x.k === keep.open), title: (ask[x.k] || {}).q || null, onclick: () => go(x.k === keep.open ? '' : x.k) }, x.t || x.q || '＿＿'))));
    const list = more ? more() : []; extra.hidden = !list.length; extra.replaceChildren(...list.map((m) => h('button', { type: 'button', class: `chip-pick${m.on ? ' on' : ''}`, 'aria-pressed': String(!!m.on), onclick: () => { if (m.run) m.run(); if (m.k) go(m.k); else { paintLine(); paintBox(false); } } }, m.label)));
  };
  // the next one that is still empty, from the one that was open on; none left: the sentence stands by itself
  const next = () => { const b = blanks(), i = b.findIndex((x) => x.k === keep.open), to = [...b.slice(i + 1), ...b.slice(0, Math.max(0, i))].find((x) => !x.t && !x.maybe); go(to ? to.k : ''); };
  const go = (k) => { keep.open = k; paintLine(); paintBox(true); };
  const paintBox = (focus) => {
    const a = ask[keep.open]; box.classList.toggle('idle', !a); if (!a) { box.replaceChildren(h('p', { class: 'hint' }, blanks().some((x) => !x.t && !x.maybe) ? '點一下空格來填。' : ['點一下有底線的字就能改。', hint].filter(Boolean).join(''))); return; }
    box.replaceChildren(h('span', { class: 'snt-q', id: 'snt-q' }, a.q), ...[].concat(a.draw(next)).filter(Boolean));
    const i = snBox(box); if (i && focus) { i.focus(); requestAnimationFrame(() => { if (box.isConnected) box.scrollIntoView({ block: 'nearest' }); }); }
  };
  box.addEventListener('input', () => paintLine()); box.addEventListener('change', () => setTimeout(() => { if (line.isConnected) paintLine(); }, 0));
  paintLine(); paintBox(false); return h('div', { class: 'snt' }, top, line, box, extra);
}
// after something was chosen: which blank is open next, when the form is drawn anew (the one after this one that is still empty)
function snNext(say, keep) { const b = say().flat(3).filter((x) => x && typeof x === 'object'), i = b.findIndex((x) => x.k === keep.open), to = [...b.slice(i + 1), ...b.slice(0, Math.max(0, i))].find((x) => !x.t && !x.maybe); keep.open = to ? to.k : ''; keep.focus = true; }
// (the box that finds a category is not: on a phone the keyboard would stand over the categories themselves)
const snBox = (at) => at.querySelector(`input:not([type=checkbox]):not([type=date])${window.matchMedia('(pointer: coarse)').matches ? ':not(.snt-find)' : ''}`);
// put where the form stands; a box to type in gets the cursor only in answer to a tap (on a phone the keyboard comes with it)
function sentencePut(holder, el, keep) { holder.replaceChildren(el); if (keep.focus) { keep.focus = false; const i = snBox(el.querySelector('.snt-ask')); if (i) i.focus(); } }
// ------------------------------------------------------------------ what a blank is filled with
const snChips = (list, cur, pick) => h('div', { class: 'snt-chips', role: 'group' }, list.map(([v, label, icon]) => h('button', { type: 'button', class: `chip-pick${String(v) === String(cur == null ? '' : cur) ? ' on' : ''}`, 'aria-pressed': String(String(v) === String(cur == null ? '' : cur)), onclick: () => pick(v) }, icon || null, label)));
function snText(name, value, set, next, { say = [], ...o } = {}) {
  const i = h('input', { name, value: value == null ? '' : String(value), autocomplete: 'off', 'aria-labelledby': 'snt-q', enterkeyhint: 'next', oninput: (e) => set(e.target.value), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (e.target.value.trim()) next(); } }, ...o });
  return [h('div', { class: 'snt-in' }, i, h('button', { type: 'button', class: 'btn', onclick: next }, '好')), say.length ? snChips(say.map((x) => [x, x]), value, (v) => { set(v); next(); }) : null];
}
const snAccounts = (accs, cur, pick, none = null) => snChips([...(none ? [['', none]] : []), ...accs.map((a) => [a.id, `${a.name}${ccyMark(a.currency)}`, typeof accChip === 'function' && acct(a.id) ? accChip(acct(a.id), 'sm') : null])], cur, pick);
// a category: the ones there are, fewer with every letter typed; a name that is not there yet can be typed too
function snCats(name, cats, value, set, next, max = 60) {
  const list = h('div', { class: 'snt-cats' }), paint = (q) => { const w = String(q || '').trim(), hit = w && !cats.includes(w) ? cats.filter((c) => c.includes(w)) : cats; list.replaceChildren(snChips([['', '未分類'], ...hit.map((c) => [c, c, catChip(c, 'sm')])], value(), (v) => { set(v); next(); })); };
  paint(''); return [h('div', { class: 'snt-in' }, h('input', { name, value: '', maxlength: max, autocomplete: 'off', placeholder: '找，或打一個新的', class: 'snt-find', 'aria-labelledby': 'snt-q', enterkeyhint: 'done', oninput: (e) => { paint(e.target.value); }, onkeydown: (e) => { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); const w = e.target.value.trim(), one = cats.filter((c) => c.includes(w)); if (w) { set(cats.includes(w) || one.length !== 1 ? w : one[0]); next(); } } })), list];
}
// a day, on the small calendar of the events (app-plan.js; a plain date box until it is there)
function snDay(name, value, pick, none = null) {
  const at = h('div', { class: 'snt-day' }), plain = h('input', { type: 'date', name, value: value || '', max: '2999-12-31', 'aria-labelledby': 'snt-q', onchange: (e) => { if (e.target.value) pick(e.target.value); } });
  at.append(plain); needScript('app-plan.js').then(() => { if (at.contains(plain)) plain.replaceWith(planCal({ single: true, from: value || evToday(), onPick: (a) => pick(a) }).el); }, () => {});
  return [at, none ? h('button', { type: 'button', class: 'btn sm ghost', onclick: () => pick('') }, none) : null];
}
const snDate = (iso) => `${iso.slice(0, 4) === String(new Date().getFullYear()) ? '' : `${iso.slice(0, 4)} 年 `}${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`, snMoney = (v, c) => { const n = fxNum(v); return n > 0 ? `${num(n, c, false, true)}${ccyTail(c)}` : ''; };

// ------------------------------------------------------------------ 定期交易
// 每月的 5 號，從 玉山信用卡 付 房租 12,000，算在 居住。  (f, parts, draw: openRecurringEditor's own)
function recurSentence(f, { accs, parts, draw, keep }) {
  const d = recurDay(f.next_due), day = f.anchor_day || d.getDate(), ex = f.type === 'expense', inc = f.type === 'income', name = (id) => (accs.find((a) => a.id === id) || {}).name || '', ccy = () => f.ccy || (accs.find((a) => a.id === f.account_id) || {}).currency || S.st.base;
  const when = f.freq === 'weekly' ? `週${'日一二三四五六'[d.getDay()]}` : f.freq === 'yearly' ? `${d.getMonth() + 1} 月 ${day} 號` : `${day} 號`, cats = (inc ? S.st.cat_info.income : S.st.cat_info.expense) || [];
  const p = parts(), blank = { freq: { k: 'freq', t: RECUR_FREQ[f.freq].replace(/（.*/, '') }, day: { k: 'day', t: when }, name: () => ({ k: 'name', t: f.name.trim(), q: inc ? '什麼收入' : f.type === 'transfer' ? '什麼名字' : '什麼' }), amount: () => ({ k: 'amount', t: snMoney(f.amount, ccy()), q: f.ask ? '大概多少' : '多少錢', maybe: f.ask }), acc: { k: 'account', t: name(f.account_id), q: '哪個帳戶' }, cat: () => ({ k: 'cat', t: f.category, q: '哪一類', maybe: true }) };
  const say = () => [blank.freq, f.freq === 'weekly' ? '' : f.freq === 'yearly' ? '' : '的', blank.day, '，',
    f.type === 'transfer' ? ['從', blank.acc, '轉', blank.amount(), '到', { k: 'to', t: name(f.to_account_id), q: '哪個帳戶' }, '，叫它', blank.name()] : inc ? [blank.name(), '有', blank.amount(), '進', blank.acc, '，算在', blank.cat()] : ['從', blank.acc, '付', blank.name(), blank.amount(), '，算在', blank.cat()],
    f.ask ? '，金額每次先問我' : '', f.end_date || keep.open === 'end' ? ['，到', { k: 'end', t: f.end_date ? snDate(f.end_date) : '', q: '哪一天', maybe: true }, '為止'] : '', f.note || keep.open === 'note' ? ['，備註', { k: 'note', t: f.note, q: '寫什麼', maybe: true }] : '', '。'];
  // the day of the month as a number (a 31st stays a 31st in the short months); a day of the week, a day of the year
  const soon = (n) => { const t = new Date(); t.setHours(0, 0, 0, 0); for (let k = 0; ; k++) { const e = new Date(t.getFullYear(), t.getMonth() + k + 1, 0).getDate(), x = new Date(t.getFullYear(), t.getMonth() + k, Math.min(n, e)); if (x >= t) return recurIso(x); } };
  const wday = (n) => { const t = new Date(); t.setDate(t.getDate() + ((n - t.getDay() + 7) % 7)); return recurIso(t); }, set = (o) => { Object.assign(f, o); draw(); };
  const go = (o) => { Object.assign(f, o); snNext(say, keep); draw(); };
  const ask = {
    freq: { q: '多久一次', draw: () => snChips(Object.entries(RECUR_FREQ), f.freq, (v) => go({ freq: v })) },
    day: { q: f.freq === 'weekly' ? '每週的哪一天' : f.freq === 'yearly' ? '每年的哪一天（選下一次）' : '每次的幾號', draw: () => (f.freq === 'weekly' ? snChips([1, 2, 3, 4, 5, 6, 0].map((n) => [n, `週${'日一二三四五六'[n]}`]), d.getDay(), (n) => go({ next_due: wday(+n), anchor_day: '' }))
      : f.freq === 'yearly' ? snDay('recur-next', f.next_due, (v) => go({ next_due: v, anchor_day: '' }))
        : [h('div', { class: 'snt-31', role: 'group', 'aria-label': '幾號' }, Array.from({ length: 31 }, (_, i) => h('button', { type: 'button', 'aria-pressed': String(i + 1 === day), onclick: () => go({ next_due: soon(i + 1), anchor_day: i + 1 }) }, String(i + 1)))),
          h('p', { class: 'hint' }, `下一次是${f.next_due === recurIso(new Date()) ? '今天，存了就會記一筆' : ` ${snDate(f.next_due)}`}${day > 28 ? '；遇到較短的月份記在月底' : ''}。要從別的日子開始：`, h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { keep.open = 'next'; draw(); } }, '選日子'))]) },
    next: { q: '下一次是哪一天', draw: () => snDay('recur-next', f.next_due, (v) => { keep.open = ''; go({ next_due: v, anchor_day: '' }); }) },
    account: { q: inc ? '進哪個帳戶' : '從哪個帳戶', draw: () => snAccounts(accs, f.account_id, (v) => go({ account_id: +v })) },
    to: { q: '轉到哪個帳戶', draw: () => snAccounts(accs.filter((a) => a.id !== f.account_id), f.to_account_id, (v) => go({ to_account_id: +v })) },
    name: { q: inc ? '什麼收入' : f.type === 'transfer' ? '這筆轉帳叫什麼' : '付的是什麼', draw: (next) => snText('recur-name', f.name, (v) => { f.name = v; }, next, { maxlength: 30, say: inc ? ['薪水', '房租收入', '利息'] : f.type === 'transfer' ? ['存錢', '家用'] : ['房租', '電話費', '網路費', '保費', 'Netflix'] }) },
    amount: { q: f.ask ? '大概多少（到那天再填真的）' : '每次多少', draw: (next) => { const i = p.amount.querySelector('[name=recur-amount]'); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); next(); } }); return [p.amount, h('button', { type: 'button', class: 'btn snt-ok', onclick: next }, '好')]; } },
    cat: { q: '算在哪一類', draw: (next) => snCats('recur-cat', cats, () => f.category, (v) => { f.category = v; }, next) },
    end: { q: '到哪一天為止', draw: () => snDay('recur-end', f.end_date, (v) => { keep.open = ''; go({ end_date: v }); }, '不設結束日') },
    note: { q: '備註', draw: (next) => snText('recur-note', f.note, (v) => { f.note = v; }, next, { maxlength: 500 }) },
  };
  const more = () => [ex ? { label: '和別人分', on: !!f.split, run: () => set({ split: f.split ? null : { me: true, who: [{ name: '', amount: '' }] } }) } : null, f.end_date ? null : { k: 'end', label: '到哪天為止' }, f.note ? null : { k: 'note', label: '加備註' }].filter(Boolean);
  const top = h('div', { class: 'seg', role: 'group', 'aria-label': '類型' }, [['expense', '支出'], ['income', '收入'], ['transfer', '轉帳']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(f.type === k), onclick: () => { if (f.type !== k) { if (f.type !== 'transfer' && k !== 'transfer') f.category = ''; keep.open = f.name.trim() ? '' : 'name'; set({ type: k }); } } }, l)));
  const el = sentenceForm({ keep, say, ask, more, top, hint: f.ask ? '到那天總覽會問這次多少，填了才記。' : '到那天早上 9 點自動記。' }); if (f.split && p.shared.el) el.append(p.shared.el); return el;
}

// ------------------------------------------------------------------ 目標、願望
// 為了 日本旅行 存 100,000，2027 年 6/30 以前存好，錢 放在台新銀行（裡面的都算）。
function goalSentence(m, { wish, accs, draw, keep, ccyOf, link }) {
  const acc = accs.find((a) => String(a.id) === String(m.account_id)), c = ccyOf();
  const go = (o) => { Object.assign(m, o); snNext(say, keep); draw(); };
  const name = () => ({ k: 'name', t: m.name.trim(), q: '什麼' }), target = () => ({ k: 'target', t: snMoney(m.target, c), q: '多少錢' }), by = () => ({ k: 'deadline', t: m.deadline ? snDate(m.deadline) : '', q: '哪一天', maybe: true });
  const say = () => [wish ? ['想買', name(), '，要', target()] : ['為了', name(), '存', target()], wish ? ['，', by(), '以前買'] : ['，', by(), '以前存好'], '，錢', { k: 'account', t: acc ? `放在${acc.name}` : '我自己記' }, acc ? { k: 'from', t: m.from_now ? '（從現在起算）' : '（裡面的都算）' } : ['，已經有', { k: 'saved', t: snMoney(m.saved, c) || '0' }],
    wish ? ['，買了算在', { k: 'cat', t: m.category, q: '哪一類', maybe: true }] : '', m.note || keep.open === 'note' ? ['，備註', { k: 'note', t: m.note, q: '寫什麼', maybe: true }] : '', '。'];
  const months = (n) => { const e = new Date(new Date().getFullYear(), new Date().getMonth() + n + 1, 0), t = new Date(); return ymd(new Date(e.getFullYear(), e.getMonth(), Math.min(t.getDate(), e.getDate()))); };
  const ask = {
    name: { q: wish ? '想買什麼' : '這筆錢為了什麼', draw: (next) => [...snText('goal-name', m.name, (v) => { m.name = v; }, next, { maxlength: 40, say: wish ? [] : ['旅行', '緊急預備金', '換手機', '買車'] }), wish ? h('label', { class: 'field' }, h('span', null, '商品的連結（可不填）'), link(() => { keep.open = 'name'; draw(); })) : null] },
    target: { q: wish ? '多少錢' : '要存到多少', draw: (next) => [...snText('goal-target', m.target, (v) => { m.target = v; }, next, { class: 'amt', inputmode: 'decimal' }), h('span', { class: 'hint' }, c)] },
    deadline: { q: wish ? '想在什麼時候以前買' : '什麼時候以前存好', draw: () => [snChips([[months(3), '三個月後'], [months(6), '半年後'], [months(12), '一年後'], ['', '不設期限']], m.deadline, (v) => go({ deadline: v })), ...snDay('goal-deadline', m.deadline, (v) => go({ deadline: v }))] },
    account: { q: '錢存在哪個帳戶', draw: () => snAccounts(accs, m.account_id, (v) => go({ account_id: v }), '不連到帳戶（我自己記）') },
    from: { q: '帳戶裡原本的錢算不算', draw: () => snChips([['', '裡面的都算'], ['1', '從現在起算，只算之後多存的']], m.from_now ? '1' : '', (v) => go({ from_now: v === '1' })) },
    saved: { q: '已經存了多少', draw: (next) => snText('goal-saved', m.saved, (v) => { m.saved = v; }, next, { class: 'amt', inputmode: 'decimal', placeholder: '0' }) },
    cat: { q: '買了記成哪一類', draw: (next) => snCats('goal-category', (S.st.cat_info && S.st.cat_info.expense) || S.st.categories || [], () => m.category, (v) => { m.category = v; }, next) },
    note: { q: '備註', draw: (next) => snText('goal-note', m.note, (v) => { m.note = v; }, next, { maxlength: 200 }) },
  };
  return sentenceForm({ keep, say, ask, more: () => (m.note ? [] : [{ k: 'note', label: '加備註' }]) });
}

// ------------------------------------------------------------------ 出國模式
// 去 日本旅行，用 JPY，1 JPY 算 0.21 TWD，花的先記在 玉山信用卡，刷卡手續費 1.5%，1/9 回來。
function abroadSentence(m, { ccys, base, draw, keep, rateOf, rated }) {
  const accs = activeAccounts(), acc = accs.find((a) => String(a.id) === String(m.account_id));
  const go = (o) => { Object.assign(m, o); snNext(say, keep); draw(); };
  const say = () => ['去', { k: 'name', t: m.name.trim(), q: '哪裡' }, '，用', { k: 'ccy', t: m.currency }, `，1 ${m.currency} 算`, { k: 'rate', t: m.rate.trim(), q: '多少' }, `${base}，花的先記在`, { k: 'account', t: acc ? acc.name : '平常的帳戶' }, '，刷卡手續費', { k: 'fee', t: `${m.fee.trim() || '0'}%` }, '，', { k: 'until', t: m.until ? snDate(m.until) : '', q: '哪一天', maybe: true }, '回來。'];
  const ask = {
    name: { q: '這趟叫什麼（會變成標籤）', draw: (next) => snText('abroad-name', m.name, (v) => { m.name = v; }, next, { maxlength: 30, placeholder: '例如 日本旅行' }) },
    ccy: { q: '當地用什麼錢', draw: () => h('div', { class: 'snt-cats' }, snChips(ccys.map((c) => [c, `${c}${FX_NAMES[c] ? ` ${FX_NAMES[c]}` : ''}`]), m.currency, (v) => go({ currency: v, rate: rated(v) }))) },
    rate: { q: `1 ${m.currency} 是多少 ${base}`, draw: (next) => [...snText('abroad-rate', m.rate, (v) => { m.rate = v; }, next, { inputmode: 'decimal', placeholder: '例如 0.21' }), rateOf(m.currency) ? h('span', { class: 'hint' }, `現在記的匯率是 ${rateOf(m.currency)}`) : null] },
    account: { q: '新的一筆先記在哪個帳戶', draw: () => snAccounts(accs, m.account_id, (v) => go({ account_id: v }), '照平常') },
    fee: { q: '信用卡的海外手續費', draw: (next) => snText('abroad-fee', m.fee, (v) => { m.fee = v; }, next, { inputmode: 'decimal', say: ['1.5', '1', '0'] }) },
    until: { q: '哪一天回來（過了那天會提醒你結束）', draw: () => snDay('abroad-until', m.until, (v) => go({ until: v }), '不填') },
  };
  return sentenceForm({ keep, say, ask, hint: '打開後，每一筆都會帶上這趟的標籤；電腦和手機一起切換。' });
}
