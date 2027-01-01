// 1.81.118 四個可以玩的樣子（使用者 2026-12-28 07:30 從試玩頁挑的：「不過注意一下配合我目前的介面」）：記一筆「收據機」、總覽「房間」、標籤「拍立得」、設定「滴顏色」.
// Read only when one of them is chosen (needScript, LAZY_JS). Each works the page's own controls: the form that is filled in is the form there always was, the numbers are the page's, and
// 「⇄」 puts the page back. Colours, corners and buttons are the interface's (scPal in app-scenes.js: the background picture's tone for what is large, the interface colour for what matters).

// ------------------------------------------------------------------ 記一筆：收據機
// The same fields, moved onto a slip of paper that comes out of a machine: the amount, what it was, the day and the account are written on it; the categories and the keys are the machine. 記下 (or
// pulling the slip up) tears it off and it flies away while the sheet closes: nothing waits for it.
function tillForm(holder, form, m, extra) {
  const paper = h('div', { class: 'till-slip' }), lines = h('div', { class: 'till-lines' }), pull = h('div', { class: 'till-pull', 'aria-hidden': 'true' }, h('i'), h('span', null, '往上拉，撕下來')), take = (el, to) => { if (el) to.append(el); return el; };
  const amt = form.querySelector(':scope > .field:has(> input[name=amount]), :scope > label.field.has-fx') || [...form.children].find((x) => x.querySelector && x.querySelector('input[name=amount]'));
  if (!amt) return false;
  const what = h('span', { class: 'till-what', 'aria-hidden': 'true' }), note = form.querySelector(':scope > .f-note'), xfer = form.querySelector(':scope > .xfer-row'), kind = m.type === 'expense' || m.type === 'income';
  paper.append(pull, amt); take(form.querySelector(':scope > .fx-box'), paper);
  const l1 = h('div', { class: 'till-line till-l1' }, kind ? what : null, extra); if (note) { l1.append(note); const n = note.querySelector('input[name=note]'); if (n && !n.placeholder) n.placeholder = '備註（可以不填）'; }
  const l2 = h('div', { class: 'till-line till-l2' }); take(form.querySelector(':scope > .day-pick'), l2); form.querySelectorAll(':scope > .f-acct').forEach((a) => l2.append(a)); if (xfer) l2.append(xfer);
  const evs = note ? [...note.querySelectorAll('.evp')] : [];                         // (1.81.132: the events of that day, a line of their own; 1.81.133: what comes back)
  if (l1.childElementCount) lines.append(l1); lines.append(...evs); if (l2.childElementCount) lines.append(l2); paper.append(lines);
  const till = h('div', { class: 'till' }, h('div', { class: 'till-air' }, paper), h('div', { class: 'till-mouth' }));
  const seg = form.querySelector(':scope > .seg'); if (seg) seg.after(till); else form.prepend(till);
  form.classList.add('has-till');
  // what is chosen is written on the slip, and the machine gives a small jerk
  let was = null;
  const paint = () => {
    const c = String(m.category || '').trim(), k = `${c}|${m.type}`; if (k === was) return; const first = was === null; was = k;
    what.replaceChildren(...(c ? [catChip(c, 'sm'), h('b', null, c)] : [h('em', null, '點類別')])); if (!first) tillKick(paper);
  };
  paint(); for (const ev of ['click', 'input', 'change']) holder.addEventListener(ev, () => setTimeout(() => { if (paper.isConnected) paint(); }, 0));
  // pulled up from its top edge: far enough tears it off (the sheet's own 記下 does the rest, with all it checks)
  let y0 = null, d = 0;
  pull.addEventListener('pointerdown', (e) => { y0 = e.clientY; d = 0; try { pull.setPointerCapture(e.pointerId); } catch { /* an old browser */ } paper.classList.add('held'); });
  pull.addEventListener('pointermove', (e) => { if (y0 == null) return; const v = e.clientY - y0; d = v < 0 ? v : v / 4; paper.style.transform = `translateY(${Math.max(-46, d)}px) rotate(${Math.max(-4, Math.min(4, d / 14)).toFixed(1)}deg)`; });
  for (const ev of ['pointerup', 'pointercancel']) pull.addEventListener(ev, (e) => {
    if (y0 == null) return; y0 = null; paper.classList.remove('held'); paper.style.transform = '';
    if (d < -34 && ev === 'pointerup') { const b = holder.closest('dialog') && holder.closest('dialog').querySelector('.dlg-foot .btn.primary'); if (b && !b.disabled) b.click(); }
  });
  return true;
}
// how many slips today, beside the title
function tillCount() { const t = (S.st.summary || {}).today || {}; return t.count ? `今天 ${t.count} 張${Number(t.expense) ? `・${num(Number(t.expense), S.st.base)}` : ''}` : ''; }
function tillKick(el) { if (typeof skinCalm === 'function' && skinCalm()) return; el.classList.remove('run'); void el.offsetWidth; el.classList.add('run'); }
// recorded: a copy of the slip goes up and away over everything, on its own
function tillTear(holder) {
  const p = holder.querySelector('.till-slip'); if (!p || matchMedia('(prefers-reduced-motion: reduce)').matches || (typeof skinCalm === 'function' && skinCalm())) return;
  const r = p.getBoundingClientRect(); if (!r.width || r.bottom < 0) return;
  const g = p.cloneNode(true); g.classList.add('till-gone'); g.setAttribute('aria-hidden', 'true'); g.inert = true;
  p.querySelectorAll('input, select').forEach((x, i) => { const y = g.querySelectorAll('input, select')[i]; if (y) { y.value = x.value; y.removeAttribute('name'); y.removeAttribute('id'); } });
  g.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  if (g.showPopover) g.setAttribute('popover', 'manual'); p.style.visibility = 'hidden';
  document.body.append(g); if (g.showPopover) { try { g.showPopover(); } catch { /* stays under the sheet */ } }
  const end = () => g.remove(), a = g.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-30px) rotate(3deg)', opacity: 1, offset: .3 }, { transform: `translateY(${-r.bottom - 40}px) rotate(14deg) scale(.8)`, opacity: .4 }], { duration: 520, easing: 'cubic-bezier(.45, 0, .8, .5)', fill: 'forwards' });
  a.onfinish = end; setTimeout(end, 900);
}

// 1.81.120 (使用者 2026-12-28 22:39「相框裡也可以每天隨機更換照片」): the picture in the frame of 房間 — drawn at random from the whole library each day (a video by its still picture), never the one of the
// day before and not what the overview shows already as its background or avatar; 換一張 draws again for today, 固定這張 keeps it. Kept per device (pw_frame), so the day's picture stays the same all day.
// Pictures unticked from the background's and from the avatar's rotation alike are left out.
const SKIN_FRAME = 'pw_frame', skinFrameKept = () => { try { return JSON.parse(localStorage.getItem(SKIN_FRAME) || 'null') || {}; } catch { return {}; } };
function skinFrameFor(sk, { now = new Date(), again = false } = {}) {
  const all = (sk && sk.images) || []; if (!all.length) return null;
  const d = now.toDateString(), k = skinFrameKept(), has = k.id && all.some((im) => im.id === k.id);
  if (has && !again && (k.stay || k.day === d)) return k.id;
  const bg = skinImageFor(sk, 'overview', now), av = sk.avatar_too ? skinAvatarFor(sk, 'overview', bg, now) : skinImageFor(sk, 'overview', now, true), used = all.filter((im) => !(sk.skip_bg || []).includes(im.id) || skinAvatarIn(sk, im)), rest = (no) => (used.length ? used : all).filter((im) => !no.includes(im.id));
  const from = [rest([k.id, bg, av]), rest([k.id, av]), rest([k.id]), all].find((l) => l.length), id = from[Math.floor(Math.random() * from.length)].id;
  try { localStorage.setItem(SKIN_FRAME, JSON.stringify({ day: d, id })); } catch { /* storage full: another one next time */ }
  return id;
}
const skinFrameStay = (id, stay) => { try { localStorage.setItem(SKIN_FRAME, JSON.stringify({ day: new Date().toDateString(), id, stay: stay || undefined })); } catch { /* storage full */ } };

// ------------------------------------------------------------------ 總覽：房間
// The four numbers and the two lines that stood on top of the overview, as things in a room: a mug (what may still be spent), letters (what is due), a pig (net worth), the calendar (today), books
// (accounts, thicker for more), the window (this month's money as weather, at the hour it is), a frame (the savings goal, with the avatar's picture) and a cat. Touch one and the card under the
// room says it, with the way to its page. Everything else of the overview stays under it. Hidden amounts: every level half full, every book alike, the sky says nothing.
// k = { first, soon } arrive after the room is up (sceneRoom(...).pwFill)
// 1.81.124 (使用者 2026-12-29 14:45「1-3要」: 房間放一份報紙): last month's front page (app-toys.js) folded on the desk, with its headline; a tap opens it and the rack. Read once the room is up and the phone has nothing
// else to do; kept for as long as the book has not changed. No paper: a month without entries, or 月度回顧 set to 原本. The words are the rack's (no amounts in them)
// 1.81.125: in January last year's special issue lies there first, until it has been opened (here or from the line 年度回顧: YEAR_SEEN); then December's. `ym`: which issue — 2026-12, or 2026 for the special one
const RM_NEWS = { ask: '', ym: '', rev: -1, head: '' };
const roomIssue = () => { const now = new Date(), y = now.getFullYear() - 1; return !now.getMonth() && (S.st.years || []).includes(y) && lsGet(YEAR_SEEN) !== String(y) ? String(y) : shiftYm(thisYm(), -1); };
async function roomNews() {
  const ym = roomIssue(), rev = S.rev || 0; if (!lookNew('review')) return null; if (RM_NEWS.ask === ym && RM_NEWS.rev === rev) return RM_NEWS;
  await new Promise((ok) => (window.requestIdleCallback || setTimeout)(ok, { timeout: 1500 }));
  const special = ym.length === 4, [d, on] = await Promise.all([api('GET', special ? `/api/reviews?upto=${ym}-12&n=1&years=1` : `/api/review?month=${ym}`), lookToy('review')]); if (!on) return null;
  const r = special ? (d.years || []).find((x) => String(x.year) === ym) : d, m = special && !r ? d.items[0] : null;      // (a year too short for an issue of its own: December's)
  return Object.assign(RM_NEWS, { ask: ym }, m ? { ym: m.month, rev, head: paperNews(m, true).lead.head } : { ym, rev, head: r && r.paper ? (special ? yearNews : paperNews)(r, true).lead.head : '' });
}
// words in up to `rows` lines of `wide` letters
function rmLines(text, wide, rows) {
  const wd = (t) => [...t].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 1 : c === ' ' ? .3 : .6), 0), out = [''];
  for (const c of text.match(/[\d,.]+%?|./gu) || []) {
    const i = out.length - 1; if (!out[i] || wd(out[i] + c) <= wide) { if (out[i] || c !== ' ') out[i] += c; continue; }
    if (out.length === rows) { while (wd(out[i]) + 1 > wide) out[i] = [...out[i]].slice(0, -1).join(''); out[i] += '…'; return out; }
    const l = [...out[i]], down = '，。、：」）'.includes(c) && l.length > 1 ? l.pop() : ''; out[i] = l.join(''); out.push(c === ' ' ? '' : down + c);      // (no line begins with a closing mark: the letter before goes down with it)
  }
  return out;
}
// two lines of which the second is one letter: shared out between them instead
function rmEven(text, wide) { const l = rmLines(text, wide, 2); if (l.length < 2 || [...l[1]].length > 1) return l; for (let w = wide - .5; w > 3; w -= .5) { const k = rmLines(text, w, 2); if (k[1].endsWith('…')) break; if ([...k[1]].length > 1) return k; } return l; }
// 1.81.126 (使用者 2026-12-29 22:47, 建議 6): fireworks outside the window in the evenings from 31 December to 3 January. No sound; they stand still where 減少動態效果 is on
const rmParty = (d = new Date()) => (d.getMonth() === 11 && d.getDate() === 31) || (!d.getMonth() && d.getDate() <= 3);
// 1.81.127 (使用者 2026-12-30「2-9都做」第 8 項): the cat. Another way of sitting every day (three awake, two asleep, by the day); a scarf from December to February; a small red hat on New Year's days and
// the first five of the lunar year; and on the day a goal is reached it holds a picture of the thing. All of it drawn: nothing to load.
// 1.81.130 (使用者 2026-12-30 18:48 選的第 8 項「過年的房間」): the first days of the lunar year are written down — a browser's own calendar is a day off in 2027 and 2030 (app/gifts.py NEW_YEAR is the same list).
// rmNew: 0 on New Year's Eve, 1 on 初一 … 15 on 元宵, null on any other day
const RM_NY = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03', '2031-01-23', '2032-02-11', '2033-01-31', '2034-02-19', '2035-02-08', '2036-01-28', '2037-02-15', '2038-02-04', '2039-01-24', '2040-02-12'];
const rmNew = (d = new Date()) => { const t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); for (const x of RM_NY) { const n = Math.round((t - Date.parse(x)) / 864e5) + 1; if (n >= 0 && n <= 15) return n; } return null; };
const rmLunar = (d) => { const n = rmNew(d); return n != null && n <= 5; }, rmNewSay = (n) => (n === 0 ? '除夕' : n === 15 ? '元宵' : n <= 10 ? `大年初${'一二三四五六七八九十'[n - 1]}` : `正月十${'一二三四'[n - 11]}`);
const rmDay = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const rmCatLook = (d = new Date()) => ({ pose: rmDay(d), hat: rmParty(d) || rmLunar(d), scarf: [11, 0, 1].includes(d.getMonth()) });
// the day a goal was first seen reached on this device ('' = it was already, the first time this looked)
function rmGoalToday(done, today = ymd(new Date())) {
  let kept = null; try { kept = JSON.parse(lsGet('pw_goal_day') || 'null'); } catch { /* unreadable: begun again */ }
  const was = kept && typeof kept === 'object' ? kept : null, now = Object.fromEntries((done || []).map((g) => [g.id, was ? (was[g.id] == null ? today : was[g.id]) : '']));
  if (JSON.stringify(now) !== JSON.stringify(was)) lsSet('pw_goal_day', JSON.stringify(now));
  return (done || []).find((g) => now[g.id] === today) || null;
}
// 1.81.138 (使用者 2027-01-01, 第 20 項「房間的貓可以取名字、換毛色」): its name and its fur, kept on this device; '' = the fur each room gives it
const CAT_KEY = 'pw_cat', CAT_FURS = { '': '原本', ginger: '橘', black: '黑', white: '白', grey: '灰', calico: '三花' };
const catPick = () => { try { const d = JSON.parse(lsGet(CAT_KEY) || '{}') || {}; return { n: typeof d.n === 'string' ? d.n.slice(0, 10) : '', f: d.f in CAT_FURS ? d.f : '' }; } catch { return { n: '', f: '' }; } };
const catName = () => catPick().n || '貓', catSave = (d) => lsSet(CAT_KEY, JSON.stringify({ ...catPick(), ...d }));
function catFur(c, f = catPick().f) {
  const o = c.own, k = { ginger: () => ({ fur: o(58, .74, .13), dark: o(48, .6, .14) }), black: () => ({ fur: '#3B3638', dark: '#272325' }), white: () => ({ fur: '#F5F0E8', dark: '#CDC4B7', line: '#5B504A' }), grey: () => ({ fur: '#9BA1AA', dark: '#6C737D' }),
    calico: () => ({ fur: '#F5F0E8', dark: '#3B3638', line: '#5B504A', spots: [o(58, .72, .13), '#4A4143'] }) }[f]; return k ? k() : null;
}
// under what the cat says: five coats and its name
function catChips(after) {
  const box = h('div', { class: 'rm-furs', role: 'group', 'aria-label': '毛色' }), own = (hh, l, ch) => scPal().own(hh, l, ch);
  const paint = () => box.replaceChildren(...Object.entries(CAT_FURS).map(([k, name]) => { const c = catFur({ own }, k); return h('button', { type: 'button', class: 'rm-fur', 'aria-pressed': String(catPick().f === k), onclick: () => { catSave({ f: k }); paint(); after(); } }, h('i', { 'aria-hidden': 'true', style: c ? `background:${c.spots ? `linear-gradient(135deg, ${c.spots[0]} 33%, ${c.fur} 33% 66%, ${c.spots[1]} 66%)` : c.fur}` : 'background:linear-gradient(135deg, var(--ink-3) 50%, var(--hover) 50%)' }), name); }));
  const name = h('input', { name: 'cat-name', maxlength: 10, autocomplete: 'off', value: catPick().n, placeholder: '幫牠取個名字', 'aria-label': '貓的名字', onchange: (e) => { const n = e.target.value.trim(); if (n === catPick().n) return; catSave({ n }); after(); toast(n ? `牠叫「${n}」了` : '名字拿掉了'); } });
  paint(); return h('div', { class: 'rm-catset' }, box, h('label', { class: 'rm-catname' }, h('span', null, '名字'), name));
}
// c = { fur, dark, lamp, soft, nose, own(h, l, c) }; pic = the inside of a 100 × 80 picture (its goal, held), or ''; wear = { head, body, warm } what it has on in another room (app-rooms.js): the red hat of the
// feast days goes over what is on its head, a coat is only for sitting up, and warm = no scarf
function rmCat(look, awake, c, pic = '', wear = null) {
  const own = catFur(c); if (own) c = { ...c, ...own };
  const pose = awake ? (pic ? 0 : look.pose % 3) : 3 + (look.pose % 2), curled = pose === 4, loaf = pose === 1, el = (x, y, rx, ry, f) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}"/>`;
  const eyes = `${el(-8, -6, 4.5, 5, c.lamp)}${el(7, -6, 4.5, 5, c.lamp)}<g class="rm-eyes">${el(-8, -6, 1.8, 3.8, '#241d1a')}${el(7, -6, 1.8, 3.8, '#241d1a')}</g>`, shut = `<path d="M-13-6q5 5 9 0M3-6q5 5 9 0" stroke="${c.line || c.lamp}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
  const zz = `<text x="26" y="-26" font-size="15" fill="${c.soft}">z</text><text x="36" y="-38" font-size="12" fill="${c.soft}">z</text>`, red = c.own(25, .58, .17), redD = c.own(25, .48, .16);
  const hat = look.hat ? `<path d="M-13-17Q-9-35 4-37 11-27 11-16z" fill="${red}"/><path d="M-15-18q13-5 28 1" stroke="#fff" stroke-width="5.5" stroke-linecap="round" fill="none"/><circle cx="4" cy="-37" r="4" fill="#fff"/>` : wear ? wear.head : '';
  const scarf = look.scarf && !(wear && wear.warm) ? `<path d="M-17 7q16 9 33 0l1 7q-17 9-35 0z" fill="${red}"/><path d="M7 11l9 1 ${loaf ? '1 11-8 1' : '2 16-9 1'}z" fill="${redD}"/><path d="M9 ${loaf ? 20 : 25}l8-1" stroke="#fff" stroke-width="1.6" opacity=".7"/>` : '';
  const head = `<g class="rm-head"><path d="M-20-10l-3-19 13 8h12l13-8-3 19c4 16-6 24-16 24s-20-8-16-24z" fill="${c.fur}"/>${c.spots ? `<path d="M-20-10l-3-19 13 8h3q-1 13-14 14z" fill="${c.spots[0]}"/><path d="M12-10l3-19-13 8h-2q1 10 12 12z" fill="${c.spots[1]}"/>` : ''}${awake ? eyes : shut}<path d="M-3 1h5l-2.5 3z" fill="${c.nose}"/>${hat}</g>`;
  if (curled) return `<ellipse cx="2" cy="16" rx="29" ry="14" fill="${c.fur}"/>${c.spots ? `<path d="M4 3q16-2 22 7-6 8-17 5-8-3-5-12z" fill="${c.spots[0]}"/><path d="M-8 27q8-8 18-1-8 5-18 1z" fill="${c.spots[1]}"/>` : ''}<path class="rm-tail" d="M29 16c4 14-22 18-40 12" fill="none" stroke="${c.dark}" stroke-width="8" stroke-linecap="round"/><g transform="translate(-10 13) rotate(-8) scale(.82)">${head}${scarf}</g><g transform="translate(-14 14)">${zz}</g>`;
  const tail = loaf ? `<path class="rm-tail" d="M22 24c14 2 16-8 9-13" fill="none" stroke="${c.dark}" stroke-width="8" stroke-linecap="round"/>` : `<path class="rm-tail" d="M17 21c26 6 22-22 12-26" fill="none" stroke="${c.dark}" stroke-width="8" stroke-linecap="round"/>`;
  const body = loaf ? `<path d="M-28 29c-5-24 8-29 28-29s33 6 28 29z" fill="${c.fur}"/>${c.spots ? `<path d="M8 2q16 2 19 20-12 2-18-6-4-7-1-14z" fill="${c.spots[0]}"/>` : ''}` : `<path d="M-22 28c-4-34 12-42 24-40 16 2 24 18 22 40z" fill="${c.fur}"/>${c.spots ? `<path d="M10-6q13 7 14 27-11 1-15-9-3-9 1-18z" fill="${c.spots[0]}"/><path d="M-22 28q-1-12 3-20 8 5 7 20z" fill="${c.spots[1]}"/>` : ''}${(wear && wear.body) || ''}`;
  const feet = pic ? `<g transform="translate(-17 9) rotate(-3)"><rect x="-2" y="-2" width="36" height="29" rx="2.5" fill="#fff"/><svg width="32" height="25" viewBox="0 0 100 80" preserveAspectRatio="xMidYMid slice">${pic}</svg></g>${el(-19, 19, 5.5, 4.5, c.dark)}${el(19, 18, 5.5, 4.5, c.dark)}`
    : pose === 2 ? `<path d="M-14 28v-8" stroke="${c.dark}" stroke-width="2"/><circle cx="-29" cy="21" r="8.5" fill="${red}"/><path d="M-36 18q8-5 14 1M-36 23q8-4 14 1M-31 13q5 7 2 16" stroke="${redD}" stroke-width="1.3" fill="none"/><path d="M-10 21q-8-4-13-2" stroke="${c.dark}" stroke-width="7" stroke-linecap="round" fill="none"/>`
      : loaf ? '' : `<path d="M-14 28v-8M8 28v-8" stroke="${c.dark}" stroke-width="2"/>`;
  return `${tail}${body}${loaf ? `<g transform="translate(0 4)">${head}${scarf}</g>` : `${head}${scarf}`}${feet}${awake ? '' : zz}`;
}
// 1.81.128 (使用者 2026-12-30「都做」第 11 項「貓看到你記帳會有反應」): an entry was just recorded (entryRecorded, app-entryhelp.js) — once the form is out of the way the cat lifts its head, looks at you and goes back to what it
// did. Nothing moves where 減少動態效果 is on (.pn-calm); a room drawn again in the middle of it goes on from where it was.
const RM_HEY = 2400, RM_LOOK = { from: -1e9, till: 0, timer: 0 }, rmHey = () => { const t = performance.now() - RM_LOOK.from; return t < RM_HEY ? ` class="rm-hey" style="--hey:-${Math.round(t)}ms"` : ''; };
function rmLookUp() {
  RM_LOOK.till = Date.now() + 9000; clearTimeout(RM_LOOK.timer);
  const go = () => {
    const cat = S.route === 'overview' && document.visibilityState === 'visible' && !document.querySelector('dialog[open]') && document.querySelector('#view .pn-room [data-o="cat"] .rm-cat > g');
    if (!cat) { if (Date.now() < RM_LOOK.till) RM_LOOK.timer = setTimeout(go, 150); return; }
    RM_LOOK.from = performance.now(); cat.style.setProperty('--hey', '0ms'); cat.classList.add('rm-hey'); setTimeout(() => document.querySelectorAll('.rm-hey').forEach((x) => { if (performance.now() - RM_LOOK.from >= RM_HEY) x.classList.remove('rm-hey'); }), RM_HEY + 60);
  };
  RM_LOOK.timer = setTimeout(go, 150);
}
function rmFire() {
  const ray = (r0, r1, c, k) => Array.from({ length: k }, (_, i) => { const a = i / k * Math.PI * 2; return `<path d="M${scN(Math.cos(a) * r0)} ${scN(Math.sin(a) * r0)}L${scN(Math.cos(a) * r1)} ${scN(Math.sin(a) * r1)}" stroke="${c}"/>`; }).join('');
  return [[56, 58, 1.12, 28, 0], [108, 114, 1, 340, 1.1], [52, 108, .78, 205, 2], [94, 82, .56, 90, 2.6]].map(([x, y, z, h0, t]) => `<g transform="translate(${x} ${y}) scale(${z})"><g class="rm-fire" stroke-width="2.4" stroke-linecap="round" fill="none" style="animation-delay:-${t}s">${ray(9, 19, scK(.84, .14, h0), 10)}${ray(3, 7, scK(.95, .07, h0), 6)}</g></g>`).join('');
}
// its goal's picture: one's own photo of it (kept on this device by 擦玻璃), else drawn by its words
const rmGoalPic = (g) => { const own = lsGet(`pw_goalpic_${g.id}`); return own && own.startsWith('data:image/jpeg;base64,') ? `<image href="${own}" width="100" height="80" preserveAspectRatio="xMidYMid slice"/>` : rpArt(g.name); };
function sceneRoom() {
  const base = S.st.base, s = S.st.summary, hid = isHidden(), today = s.today || {}, cap = monthCap(), net = Number(s.total) || 0, flow = cap.got - cap.out, md = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
  const rmKept = () => { const won = first && first.won ? first.won : [], held = first && first.goals_done ? rmGoalToday(first.goals_done) : null; return won.filter((g) => !held || g.id !== held.id); };
  let first = null, soon = null, month = null, side = null, news = RM_NEWS.ask === roomIssue() && RM_NEWS.head && lookNew('review') ? RM_NEWS : null, pick = S.scRoom || 'mug', lit = null, pop = ''; const born = performance.now(), wasTea = S.scTea;            // (an entry recorded since: the mug goes down, or fills, to where it is now)
  const part = cap.byBudget ? null : todayLeft(), left = cap.cap - cap.spent, day = cap.byBudget && cap.t ? cap.t.perDay : null, card = h('div', { class: 'pn-card rm-card' }), frame = h('span', { class: 'rm-pic', 'aria-hidden': 'true' });
  // 1.81.120: another picture every day (skinFrameFor); the small copy kept on this device, so it is there without the computer too
  let pic = null, shown = ''; const book = () => (document.documentElement.dataset.skin === 'anime' && typeof skinNow === 'function' && skinNow()) || null, hang = () => {
    const sk = book(), id = sk && typeof skinFrameFor === 'function' ? skinFrameFor(sk) : null, im = id && sk.images.find((x) => x.id === id); if ((id || '') === shown) return; shown = id || ''; pic = im ? h('img', { alt: '', draggable: 'false' }) : null; frame.replaceChildren(...(pic ? [pic] : [])); if (!im) return;
    const mine = pic, real = (im.kind === 'video' && im.poster) || im.id; skinThumbUrl(real).then((u) => { mine.src = u; }, () => { const c = typeof emptyChar === 'function' ? emptyChar() : null; mine.src = c ? c.getAttribute('src') : skinUrl(real); });      // (the computer away and this one not kept: the avatar's)
  }; hang();
  const mug = cap.cap <= 0 ? { name: '這個月花了', v: cap.out, fill: .5, sub: '還沒有收入' } : day != null ? { name: left < 0 && !hid ? '預算超過' : '今天還能花', v: left < 0 ? -left : Math.max(0, Math.floor(day)), fill: day < 0 ? 0 : cap.t.share > 0 ? day / cap.t.share : 1, sub: `本月預算 ${num(cap.cap, base)}，花了 ${num(cap.spent, base)}${cap.t.held ? `，先留了${cap.t.holds}` : ''}`, bad: day < 0 }
    : { name: left < 0 && !hid ? '多花了' : '這個月還剩', v: Math.abs(left), fill: left / cap.cap, sub: `${cap.early ? '照上個月的收入' : '收入'} ${num(cap.cap, base)}，花了 ${num(cap.spent, base)}`, bad: left < 0 };
  const accs = activeAccounts().filter((a) => !a.stock && !a.held && a.base_value != null && Math.abs(a.base_value) > 0).sort((a, b) => Math.abs(b.base_value) - Math.abs(a.base_value)).slice(0, 6), most = Math.max(1, ...accs.map((a) => Math.abs(a.base_value)));
  const due = () => (soon || []).filter((x) => x.type === 'expense' || x.kind === 'card'), dueSum = () => due().reduce((t, x) => t + (x.base_amount || 0), 0);
  const el = scBox('pn-room', (box, W, H, P) => {
    hang();
    const VH = 316, VW = W * VH / H, k = Math.min(VW / 360, 2.3), X = (x) => VW / 2 + (x - 180) * k, n = scN, id = `rm${++scIds}`, now = new Date(), hr = now.getHours() + now.getMinutes() / 60, dayt = hr >= 6 && hr < 18, dusk = (hr >= 5 && hr < 6.5) || (hr >= 17 && hr < 18.7), fine = hid || flow >= 0, lamp = lit == null ? !dayt : lit, party = !dayt && (rmParty(now) || (rmNew(now) != null && rmNew(now) <= 3)), ny = rmNew(now);
    const paper = P.d ? scK(.9, .015, 80) : scK(.99, .008, 85), ink = scK(.3, .03, 60), wood = P.own(62, P.d ? .44 : .64, .065), woodD = P.own(58, P.d ? .35 : .53, .065), wall = P.d ? P.area(3, .93) : scK(.95, scLim(P.n[1], .01, .035), P.n[0], .9), lo = P.d ? P.area(4) : scK(.88, scLim(P.n[1] * 1.2, .015, .045), P.n[0]), curtain = P.key(P.d ? .6 : .66, .92);
    const sky = dusk ? [scK(.72, .09, 45), scK(.9, .07, 70)] : !dayt ? [scK(.3, .07, 272), scK(.46, .08, 275)] : fine ? [scK(.8, .09, 232), scK(.95, .03, 225)] : [scK(.66, .02, 240), scK(.84, .012, 240)];
    // 1.81.132 換佈景: the same numbers, drawn as another place (app-rooms.js); null = the study, as below
    const sheet = P.d ? scK(.84, .014, 82) : scK(.955, .012, 86), print = scK(.27, .012, 60), fresh = news && lsGet('pw_news') !== news.ym, big = news ? rmEven(news.head, 5.9) : [], small = big.length > 1 && big[1].endsWith('…'), said = small ? rmLines(news.head, 7.2, 2) : big, issue = news ? (news.ym.length === 4 ? `${news.ym} 特刊` : `${+news.ym.slice(5)} 月號`) : '';
    const f = scLim(hid ? .5 : mug.fill, .05, 1), dy = hid || wasTea == null ? 0 : f - wasTea, pour = (px) => (Math.abs(dy) * px > .4 && performance.now() - born < 1100 ? ` class="rm-tea" style="--dy:${n(dy * px)}px;animation-delay:${n((born - performance.now()) / 1000)}s"` : ''); S.scTea = hid ? wasTea : f;
    const list = due(), pg = first && first.piggy, g = first && first.goals, kept = rmKept(), awake = today.count > 0, won = first && first.goals_done ? rmGoalToday(first.goals_done) : null, nyRed = scK(P.d ? .5 : .56, P.d ? .17 : .19, 27), nyGold = scK(P.d ? .82 : .88, .12, 88);
    const couplet = (x, words) => `<g class="rm-ny"><rect x="${x}" y="36" width="20" height="82" rx="1.5" fill="${nyRed}"/><rect x="${x + 2}" y="38" width="16" height="78" rx="1" fill="none" stroke="${nyGold}" stroke-width=".8" opacity=".7"/>${[...words].map((c, i) => `<text x="${x + 10}" y="${56 + i * 18.4}" font-size="14" font-weight="700" text-anchor="middle" fill="${nyGold}">${c}</text>`).join('')}</g>`, couplets = ny == null ? '' : couplet(-1, '大吉大利') + couplet(143, '年年有餘');
    const puss = (c, wear) => `<g transform="translate(316 219)"><g class="rm-cat"><g${rmHey()}>${rmCat(rmCatLook(now), awake || !!won, { lamp: P.lamp, soft: P.soft, nose: scK(.78, .08, 15), own: (hh, l, ch) => P.own(hh, l, ch), ...c }, won ? rmGoalPic(won) : '', wear)}</g></g></g>`;
    const kind = typeof rmSet === 'function' ? roomKind() : '', inn = P.d || (!dayt && !dusk), top = Math.max(1, ...list.map((x) => x.base_amount || 0)), kit = !kind ? null : lookDraw(() => rmSet(kind, { id, W: n(VW), P, n: !dayt && !dusk, k: inn, dusk, wet: !fine, lamp, sky: sky[0], wash: `<rect width="${n(VW)}" height="250" fill="${P.key(P.d ? .5 : .8)}" opacity="${P.d ? .1 : .13}"/>`,
      mon: now.getMonth() + 1, day: now.getDate(), out: num(Number(today.expense) || 0, base), accs: accs.map((a) => ({ ch: [...a.name][0] || '', v: hid ? .5 : Math.sqrt(Math.abs(a.base_value) / most), hue: scLch(accLook(a).color)[2] })), due: soon ? list.map((x) => (hid ? .6 : x.base_amount ? x.base_amount / top : .5)) : null, count: list.length,
      fill: f, bad: mug.bad && !hid, tea: pour, goal: g ? scLim(g.pct, 0, 1) : null, pic: !!pic, news: news ? { cap: issue, lines: said, small, fresh } : null, pig: { scale: hid || !pg ? 1 : +(.93 + .16 * Math.min(1, pg.sum / (pg.unit * 30))).toFixed(3), coin: !hid && !!pg && pg.sum > 0, sum: pg ? pg.sum : 0, full: hid ? .5 : pg ? Math.min(1, pg.sum / (pg.unit * 30)) : 0 },
      cat: (c, wear) => puss({ soft: inn ? '#e4e8f2' : '#4c5866', ...c }, wear), kept: kept.map(rmGoalPic), fire: party ? rmFire() : '', ny, couplets }));
    const cap1 = kit ? kit.cap : P.ink, cap2 = kit ? kit.soft : P.soft, capBad = kit ? kit.bad : P.bad, t = (x, y, size, words, o = {}) => scText(P, x, y, size, words, { a: 'middle', f: cap1, ...(kit ? { w: 0 } : {}), ...o });
    const o = (key, label, cx, inner) => `<g class="rm-o${pick === key ? ' on' : ''}${pop === key ? ' pop' : ''}" data-o="${key}" tabindex="0" role="button" aria-label="${scEsc(label)}" transform="translate(${n(X(cx) - cx)} 0)">${kit ? `<g>${inner}</g>` : inner}</g>`, cloud = (x, y, z, op) => `<g fill="#fff" opacity="${op}" transform="translate(${x} ${y}) scale(${z})"><circle r="11"/><circle cx="13" cy="-5" r="13"/><circle cx="27" r="10"/><rect x="-6" width="40" height="11" rx="5.5"/></g>`;
    const win = `<rect x="12" y="20" width="134" height="140" rx="15" fill="${paper}"/><g clip-path="url(#${id}w)"><rect x="20" y="28" width="118" height="124" fill="url(#${id}s)"/>${!dayt && !dusk ? `<circle cx="110" cy="56" r="12" fill="${P.lamp}"/>${[[44, 50], [66, 78], [88, 46], [54, 100], [124, 92]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.5" fill="#fff"/>`).join('')}` : fine ? `<circle cx="110" cy="58" r="15" fill="${scK(.9, .12, 88)}"/><circle cx="110" cy="58" r="22" fill="${scK(.9, .12, 88, .3)}"/>` : ''}${cloud(42, 68, .85, dayt ? .95 : .32)}${fine ? '' : cloud(80, 56, 1, .9) + Array.from({ length: 11 }, (_, i) => `<path class="rm-rain" d="M${26 + i * 10} ${74 + (i * 37) % 40}v8" stroke="${scK(.95, .02, 230)}" stroke-width="2" stroke-linecap="round" style="animation-delay:${n(-(i % 4) * .2)}s"/>`).join('')}${party ? rmFire() : ''}<path d="M20 134c24-19 40-12 57-5s40 5 61-11v36H20z" fill="${P.own(148, .64, .08)}"/></g><path d="M79 28v124M20 92h118" stroke="${paper}" stroke-width="6"/><path d="M6 15h146" stroke="${woodD}" stroke-width="6" stroke-linecap="round"/><path d="M12 17h23c4 50-2 98-23 132z" fill="${curtain}"/><path d="M146 17h-23c-4 50 2 98 23 132z" fill="${curtain}"/>${couplets}`;
    // 1.81.129 (使用者 2026-12-30 13:19 選的第 10 項): what was saved up for and got there stands on the window sill, the newest three as small pictures (the one the cat holds today comes there tomorrow)
    const sill = kept.length ? `<rect x="4" y="152" width="150" height="9" rx="3" fill="${wood}"/><path d="M4 160h150" stroke="${woodD}" stroke-width="2"/>${kept.map((g, i) => `<g transform="translate(${n(79 - kept.length * 14.5 + i * 29 + 1)} ${n(130.5 - (i % 2))}) rotate(${[-3, 2, -2][i]} 13 22)"><rect width="27" height="22.500" rx="2" fill="#fff" stroke="rgba(0,0,0,.18)" stroke-width=".8"/><svg x="2" y="2" width="23" height="18.500" viewBox="0 0 100 80" preserveAspectRatio="xMidYMid slice">${rmGoalPic(g)}</svg></g>`).join('')}<rect x="34" y="118" width="90" height="44" fill="transparent"/>`.replace(/(\d)\.500/g, '$1.5') : '';
    const cal = `<rect x="262" y="18" width="80" height="86" rx="9" fill="${paper}"/><path d="M262 39v-12a9 9 0 0 1 9-9h62a9 9 0 0 1 9 9v12z" fill="${scK(.55, .13, 25)}"/><text x="302" y="34" font-size="13.500" text-anchor="middle" fill="#fff">${now.getMonth() + 1} 月</text><text x="302" y="73" font-size="32" text-anchor="middle" fill="${ink}">${now.getDate()}</text><text x="302" y="95" font-size="14" text-anchor="middle" fill="${scK(.44, .13, 25)}">${scEsc(num(Number(today.expense) || 0, base))}</text>`.replace('.500', '.5');
    let bx = 0; const bw = accs.map((a) => (hid ? 18 : 12 + 18 * Math.sqrt(Math.abs(a.base_value) / most))), tot = bw.reduce((a, b) => a + b + 3, 0), books = accs.map((a, i) => { const w = bw[i], x = 252 - tot / 2 + bx, tall = 40 + scRnd(i + 2) * 12, own = P.own(scLch(accLook(a).color)[2], P.d ? .54 : .53, .095); bx += w + 3; return `<rect x="${n(x)}" y="${n(168 - tall)}" width="${n(w)}" height="${n(tall)}" rx="2.5" fill="${own}"/><path d="M${n(x)} ${n(176 - tall)}h${n(w)}M${n(x)} ${n(180 - tall)}h${n(w)}" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/>${w >= 15 ? `<text x="${n(x + w / 2)}" y="${n(168 - tall / 2 + 9)}" font-size="13" text-anchor="middle" fill="#fff">${scEsc([...a.name][0] || '')}</text>` : ''}`; }).join('');
    const shelf = `<rect x="164" y="112" width="180" height="62" fill="transparent"/>${books}<g transform="translate(332 142)"><path d="M-9 10h20l-3 16H-6z" fill="${P.own(35, .62, .1)}"/><path d="M1 10C-11-2-8-13-6-15 0-9 2-4 2 3 2-8 7-16 12-17 14-6 9 5 2 10" fill="${P.own(148, .6, .1)}"/>${ny == null ? '' : [[-8, -6], [4, -11], [9, -2], [-2, 1], [-4, -13]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.3" fill="${scK(P.d ? .7 : .77, .16, 62)}"/>`).join('')}</g><path d="M164 171h180" stroke="${wood}" stroke-width="7" stroke-linecap="round"/>`;
    const art = `<rect x="164" y="20" width="82" height="74" rx="6" fill="${woodD}"/><rect x="170" y="26" width="70" height="${g ? 52 : 62}" rx="2" fill="${P.own(148, .8, .06)}"/>${pic ? '' : `<path d="M170 ${g ? 66 : 74}l20-26 16 18 12-14 22 26v${g ? 8 : 14}h-70z" fill="${P.own(148, .6, .08)}"/><circle cx="224" cy="40" r="6" fill="${P.lamp}"/>`}${g ? `<rect x="172" y="83" width="66" height="6" rx="3" fill="#fff" opacity=".35"/><rect x="172" y="83" width="${n(66 * scLim(g.pct, 0, 1))}" height="6" rx="3" fill="${P.lamp}"/>` : ''}`;
    const tea = `${[0, 1, 2].map((i) => `<path class="rm-steam" d="M${46 + i * 11} 184c-5-6 5-8 0-15" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" style="animation-delay:${n(-i * .7)}s"/>`).join('')}<path d="M80 204h7a12 12 0 0 1 0 25h-9" fill="none" stroke="${paper}" stroke-width="6.500"/><path d="M32 192h50l-5 49a9 9 0 0 1-9 8H46a9 9 0 0 1-9-8z" fill="${paper}"/><g clip-path="url(#${id}m)"><g${pour(48)}><rect x="32" y="${n(246 - f * 48)}" width="56" height="56" fill="${mug.bad && !hid ? P.bad : P.own(48, .52, .09)}"/><ellipse cx="57" cy="${n(246 - f * 48)}" rx="24" ry="3.500" fill="${P.own(48, .66, .09)}"/></g></g>`.replace(/\.500/g, '.5'), teaT = t(57, 284, 16.5, num(mug.v, base), { f: mug.bad && !hid ? capBad : cap1 }) + t(57, 302, 13, mug.name, { f: cap2 });
    const AT = 134, post = soon ? (list.length ? Array.from({ length: Math.min(3, list.length) }, (_, i) => [[-8, 8], [5, 4], [-2, 0]].slice(-Math.min(3, list.length))[i]).map(([r, y], i, all) => `<g transform="translate(${AT} ${208 + y}) rotate(${r} 29 18)"><rect width="58" height="37" rx="4" fill="${paper}" stroke="rgba(0,0,0,.14)"/><path d="M1 3l28 19L57 3" fill="none" stroke="rgba(0,0,0,.22)" stroke-width="2"/>${i === all.length - 1 ? `<circle cx="51" cy="7" r="10" fill="${P.bad}"/><text x="51" y="12" font-size="13.5" text-anchor="middle" fill="${P.d ? '#201512' : '#fff'}">${list.length}</text>` : ''}</g>`).join('') : `<path d="M${AT} 246v-14a29 16 0 0 1 58 0v14z" fill="${P.own(230, P.d ? .5 : .62, .06)}"/><path d="M${AT + 10} 232h38" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`) : '', letters = `<rect x="${AT - 6}" y="206" width="72" height="44" fill="transparent"/>${post}`, postT = soon ? t(152, 284, 16.5, list.length ? num(dueSum(), base) : '沒有') + t(152, 302, 13, list.length ? '兩週內要繳' : '要繳的', { f: cap2 }) : '';
    const pink = P.own(8, P.d ? .72 : .79, .085), pinkD = P.own(8, P.d ? .62 : .69, .1), pig = `<g transform="translate(242 222) scale(${(hid || !pg ? 1 : .93 + .16 * Math.min(1, pg.sum / (pg.unit * 30))).toFixed(3)})">${!hid && pg && pg.sum > 0 ? `<g class="rm-coin"><circle cy="-34" r="8" fill="${scK(.84, .13, 85)}" stroke="${scK(.7, .12, 80)}" stroke-width="2"/></g>` : ''}<ellipse rx="33" ry="25" fill="${pink}"/><path d="M-19 18v9M18 18v9" stroke="${pinkD}" stroke-width="9" stroke-linecap="round"/><path d="M-22-17l-4-13 14 7z" fill="${pinkD}"/><ellipse cx="-31" cy="3" rx="7" ry="9" fill="${pinkD}"/><circle cx="-33" cy="0" r="1.7" fill="${ink}"/><circle cx="-33" cy="6" r="1.7" fill="${ink}"/><circle cx="-18" cy="-5" r="2.500" fill="${ink}"/><path d="M-7-25h16" stroke="${ink}" stroke-width="3.500" stroke-linecap="round"/><path d="M33-4c8-2 8 8 3 8" fill="none" stroke="${pinkD}" stroke-width="4"/></g>`.replace(/\.500/g, '.5'), pigT = pg ? t(240, 284, 16.5, num(pg.sum, base)) + t(240, 302, 13, '零頭撲滿', { f: cap2 }) : '';
    const cat = puss({ fur: P.own(50, P.d ? .5 : .46, .035), dark: P.own(50, P.d ? .4 : .37, .035) }), catT = t(320, 284, 15, today.count ? `${today.count} 筆` : '還沒記') + t(320, 302, 13, '今天', { f: cap2 });
    const lampG = `<path d="M20 244v-50" stroke="${woodD}" stroke-width="5"/><path d="M1 197h38l-9-27h-20z" fill="${lamp ? P.lamp : P.area(P.d ? 1 : 2)}"/><ellipse cx="20" cy="247" rx="17" ry="4.500" fill="${woodD}"/>`.replace('.500', '.5');
    // 1.81.130 除夕 to 元宵: a red envelope and two oranges at the foot of the lamp; a tap opens 紅包、禮金簿
    const orange = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${scK(P.d ? .7 : .77, .16, 62)}"/><path d="M${x} ${y - r + 1}q5-6 9-3-3 5-9 3z" fill="${P.own(148, .55, .11)}"/>`, nyG = ny == null ? '' : `<rect x="0" y="202" width="36" height="48" fill="transparent"/><g transform="rotate(-7 17 224)"><rect x="6" y="205" width="24" height="37" rx="2.5" fill="${nyRed}"/><path d="M6 212q12 9 24 0" fill="none" stroke="${nyGold}" stroke-width="1.2"/><circle cx="18" cy="217" r="4.4" fill="${nyRed}" stroke="${nyGold}" stroke-width="1.4"/></g>${orange(25, 241, 7.5)}${orange(10, 242, 7)}`;
    // 1.81.124 the paper, leaning on the wall behind the envelopes: red at the top until it has been opened
    const newsG = news ? `<g transform="rotate(-2 145 246)"><path d="M106 156h84v92h-84z" fill="${scK(P.d ? .66 : .86, .015, 82)}"/><path d="M101 153h86v95h-86z" fill="${sheet}" stroke="rgba(0,0,0,.16)"/><path d="M101 153h86v15h-86z" fill="${fresh ? scK(.52, .16, 27) : print}"/><text x="106" y="164.5" font-size="11.5" fill="#fff">${issue}</text>${fresh ? '<text x="182" y="164.5" font-size="11.5" text-anchor="end" fill="#fff">新</text>' : ''}${said.map((l, i) => `<text x="106" y="${n(182 + i * 14.5)}" font-size="${small ? 11 : 13}" font-weight="700" fill="${print}">${scEsc(l)}</text>`).join('')}<path d="M106 ${n(191 + (said.length - 1) * 14.5)}h20M106 215h20M106 222h20M106 229h20M106 236h16" stroke="${print}" stroke-width="2" opacity=".28"/></g>` : '';
    // 1.81.132 一年的三件事: three slips stuck to the edge of the calendar, blank around New Year until something is picked (or it is said not to), then one for each: the colour says how it goes, a tick that it is there
    const plan = first && first.plan, SLIP = { good: 150, done: 92, tight: 68, over: 35, missed: 250, open: 235, new: 235 }, slips = plan ? (plan.ask ? [null, null, null] : plan.items) : [];
    const planG = slips.length ? `<rect x="338" y="18" width="24" height="82" fill="transparent"/>${slips.map((i, k) => `<g transform="translate(0 ${23 + k * 25})"><path d="M326 0h25a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5h-25z" fill="${i ? scK(P.d ? .66 : .75, ['missed', 'open', 'new'].includes(i.state) ? .06 : .12, SLIP[i.state]) : sheet}" stroke="#000" stroke-opacity=".12"/>${i && i.state === 'done' ? '<path d="M346.5 10l2.6 3 4-6.500" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>'.replace(/00"/g, '"') : i ? `<path d="M347 6h5M347 10h5M347 14h3" stroke="#fff" stroke-opacity=".85" stroke-width="1.6" stroke-linecap="round"/>` : `<path d="M350 6.5v7M346.5 10h7" stroke="${print}" stroke-opacity=".55" stroke-width="1.6" stroke-linecap="round"/>`}</g>`).join('')}` : '';
    const V = kit || { bg: `<rect width="${n(VW)}" height="248" fill="${wall}"/><rect y="248" width="${n(VW)}" height="68" fill="${lo}"/><rect y="246" width="${n(VW)}" height="13" fill="${wood}"/><rect y="257" width="${n(VW)}" height="6" fill="${woodD}"/>`, win, art, cal, shelf, lamp: lampG, news: newsG, tea, post: letters, pig, cat, sill, glow: true, frame: [170, 26, 70, g ? 52 : 62] };
    const old = box.querySelector(':scope > svg'), svg = scSvg(n(VW), VH, `<defs>${scGrad(`${id}s`, sky[0], sky[1])}<clipPath id="${id}w"><rect x="20" y="28" width="118" height="124" rx="8"/></clipPath><clipPath id="${id}m"><path d="M36 196h42l-5 42a8 8 0 0 1-8 7H49a8 8 0 0 1-8-7z"/></clipPath><radialGradient id="${id}l"><stop stop-color="${scK(.95, .1, 85, P.d ? .6 : .75)}"/><stop offset="1" stop-color="${scK(.95, .1, 85, 0)}"/></radialGradient>${kit ? `<radialGradient id="${id}b" gradientUnits="userSpaceOnUse" cx="22" cy="182" r="84"><stop stop-color="#ffe9a6" stop-opacity="${inn ? .75 : .5}"/><stop offset="1" stop-color="#ffe9a6" stop-opacity="0"/></radialGradient><radialGradient id="${id}f"><stop stop-color="#ffb14a" stop-opacity=".55"/><stop offset="1" stop-color="#ffb14a" stop-opacity="0"/></radialGradient>` : ''}</defs>${V.bg}
      ${o('win', `這個月 ${hid ? '' : fine ? '收入比支出多' : '支出比收入多'}`, 79, V.win)}${V.sill ? o('won', `存到的東西：${kept.map((x) => x.name).join('、')}`, 79, V.sill) : ''}${o('goal', '存錢目標', 205, V.art)}${planG ? o('plan', `${plan.year} 的三件事`, 302, planG) : ''}${o('cal', `今天花了 ${num(Number(today.expense) || 0, base)}`, 302, V.cal)}${o('shelf', '帳戶', 252, V.shelf)}${lamp && V.glow ? `<circle cx="${n(X(20))}" cy="186" r="92" fill="url(#${id}l)" pointer-events="none"/>` : ''}${o('lamp', lamp ? '關燈' : '開燈', 20, V.lamp)}${nyG ? o('ny', `${rmNewSay(ny)}：紅包、禮金簿`, 20, nyG) : ''}${news ? o('news', `${news.ym.length === 4 ? `${news.ym} 年度特刊` : `${+news.ym.slice(5)} 月的月報`}：${news.head}`, 145, V.news) : ''}${o('mug', `${mug.name} ${num(mug.v, base)}`, 57, V.tea + teaT)}${o('post', list.length ? `兩週內要繳 ${list.length} 筆` : '沒有要繳的', 152, V.post + postT)}${o('pig', `零頭撲滿${pg ? ` ${num(pg.sum, base)}` : ''}`, 240, V.pig + pigT)}${o('cat', `${catName()}：今天記了 ${today.count || 0} 筆`, 320, V.cat + catT)}`, kit ? ROOMS[kind] : '我的房間');
    svg.removeAttribute('role'); if (old) old.replaceWith(svg); else box.prepend(svg); pop = '';
    const z = H / VH; frame.hidden = !pic; frame.style.cssText = `left:${n((X(205) - 205 + V.frame[0]) * z)}px;top:${n(V.frame[1] * z)}px;width:${n(V.frame[2] * z)}px;height:${n(V.frame[3] * z)}px`;
  });
  el.append(frame); el.classList.remove('no-page-swipe');                       // (nothing in it is dragged: a swipe over the room goes to the next page)
  const row = (a, b, cls) => h('div', { class: 'pn-row' }, h('span', null, a), h('span', { class: `num${cls ? ` ${cls}` : ''}` }, b)), btn = (words, run, main) => h('button', { type: 'button', class: `btn sm${main ? ' primary' : ''}`, onclick: run }, words), go = (hash, before) => () => { if (before) before(); location.hash = hash; };
  // 1.81.139 (使用者 2027-01-01, 第 8 項): on a computer the card is as tall as the room and the words took a third of it. Under them stands what the page does not say anywhere else: today's events and the coming
  // payments when their own blocks are hidden (自訂首頁), else what the last seven days cost, a tap on a day opens it
  const ahead = () => {
    const most = { mug: 4, win: 4, cal: 4, lamp: 4, pig: 3, cat: 3, goal: 3, ny: 3, plan: first && first.plan && first.plan.ask && !first.plan.items.length ? 3 : 0 }[pick] || 0, now = new Date().toTimeString().slice(0, 5); if (!most || !side) return [];
    const evs = (side.events || []).filter((e) => !e.time || (e.end_time || e.time) >= now).slice(0, 2).map((e) => ({ when: e.time || '今天', name: e.title, go: () => openEventCard(e) })), pays = soon && side.pays ? due().filter((x) => !x.over) : [];
    const rows = [...evs, ...pays.slice(0, Math.max(0, most - evs.length)).map((x) => ({ when: md(x.date), name: x.name, v: x.amount == null ? '' : `${x.estimated ? '約 ' : ''}${num(x.amount, x.currency)}${ccyTail(x.currency)}`, go: () => act('post') }))].slice(0, most);
    if (rows.length > 1) return [h('div', { class: 'rm-ahead' }, h('small', { class: 'muted' }, evs.length ? '接下來' : '接下來要繳'), rows.map((r) => h('button', { type: 'button', onclick: r.go }, h('span', { class: 'num' }, r.when), h('b', null, r.name), h('span', { class: 'num' }, r.v || ''))))];
    const days = side.days || [], sum = days.reduce((t, d) => t + d[1], 0); if (!(sum > 0)) return [];
    const cut = cutBars([days.map((d) => d[1])]), top = cut ? cut.top : Math.max(...days.map((d) => d[1]));
    return [h('div', { class: 'rm-ahead' }, h('small', { class: 'muted rm-wk-h' }, '最近七天', h('span', { class: 'num' }, num(Math.round(sum), base))), h('div', { class: 'rm-wk' }, days.map(([d, v], i) => h('button', { type: 'button', class: i === days.length - 1 ? 'now' : '', title: `${md(d)} 花了 ${num(v, base)}`, 'aria-label': `${md(d)} 星期${'日一二三四五六'[new Date(`${d}T00:00`).getDay()]}，花了 ${num(v, base)}`,
      onclick: go('#/transactions', () => { S.txf = { ...(S.txf || {}), ...TXF_CLEAR, from: d, to: d, group: 'day', limit: TX_PAGE, back: null }; }) }, h('small', { class: 'num' }, !hid && v > 0 ? axisNum(Math.round(v)) : ''), h('i', { class: cut && v > cut.over ? 'cut' : '', style: `--k:${hid ? .55 : v > 0 ? Math.max(.06, Math.min(1, v / top)).toFixed(2) : 0}` }), h('span', null, '日一二三四五六'[new Date(`${d}T00:00`).getDay()])))))];
  };
  const say = () => {
    const pay = first && first.pay, big = (a, b, cls) => h('div', { class: 'pn-row pn-big' }, h('b', null, a), h('span', { class: `num${cls ? ` ${cls}` : ''}` }, b)), hint = (...w) => h('p', { class: 'hint' }, ...w), acts = (...b) => h('div', { class: 'row-inline pn-acts' }, b), rec = btn('＋ 記一筆', () => openQuickAdd({}), true);
    // 1.81.119 (使用者 2026-12-28 16:40「同一個數字不要一直重複」: 這個月還剩 stood on the page four times): the shelf says it; the card says what it comes to a day until the month is over (with a budget: what is
    // left of the month's), less the regular payments still to come out of it — a card's bill is not one of them, what was bought with it is counted already
    const end = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0), days = end.getDate() - new Date().getDate() + 1, coming = (month || []).filter((x) => x.type === 'expense' && x.kind !== 'card' && x.date <= ymd(end)).reduce((t, x) => t + (x.base_amount || 0), 0), aday = Math.floor((left - coming) / days);
    const cup = cap.cap <= 0 || mug.bad || hid ? [big(mug.name, num(mug.v, base), mug.bad && !hid ? 'neg' : ''), hint(mug.sub, cap.byBudget ? `，還有 ${cap.t.days} 天` : '')]
      : cap.byBudget ? [big('這個月預算還剩', num(left, base)), hint(mug.sub, `，還有 ${cap.t.days} 天`)]
        : [big(aday < 0 && !hid ? '扣掉要繳的，不夠' : '平均每天還能花', num(aday < 0 ? coming - left : aday, base), aday < 0 && !hid ? 'neg' : ''), hint(`到 ${end.getMonth() + 1}/${end.getDate()} 還有 ${days} 天${coming > 0 ? `，已扣掉月底前要繳的 ${num(coming, base)}` : ''}。${mug.sub}。`)];
    const photo = () => { const sk = book(), k = shown && sk && sk.images.length > 1 ? skinFrameKept() : null, again = () => { el.scDraw(); say(); }; return k ? [h('div', { class: 'rm-photo' }, h('span', { class: 'hint' }, k.stay ? '相框固定放這張。' : '相框每天隨機換一張照片。'),
      h('span', { class: 'row-inline' }, btn('換一張', () => { const id = skinFrameFor(sk, { again: true }); if (k.stay) skinFrameStay(id, true); again(); }), btn(k.stay ? '改回每天換' : '固定這張', () => { skinFrameStay(shown, !k.stay); again(); })))] : []; };
    const say1 = {
      mug: () => [...cup, part ? row(`有預算的 ${part.n} 類${part.left < 0 && !hid ? '超過' : '還剩'}`, num(Math.abs(part.left), base), part.left < 0 && !hid ? 'neg' : '') : null, acts(rec, cap.byBudget ? btn('看預算', () => { const c = document.querySelector('#view .bud-card'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); else location.hash = '#/categories'; }) : btn('看報表', go('#/reports')), btn('換佈景', () => { pick = S.scRoom = 'set'; say(); }))],
      // 1.81.132 (使用者 2026-12-31「都做出來看看 讓我選擇」): the places to choose from; the room changes at once, behind the same things
      set: () => [big('房間的佈景', ''), roomChips(() => { el.scDraw(); el.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' }); say(); }), hint('東西的位置、點了去哪裡都一樣，只換樣子。手機和電腦各自記。')],
      // 1.81.132 一年的三件事 (app-goals.js planRows, app-year.js)
      plan: () => { const p = first && first.plan, again = () => afterChange(); if (!p || (!p.items.length && !p.ask)) return say1.cal(); if (p.items.length) return [big(`${p.year} 的三件事`, ''), planRows(p), acts(btn('看或改', () => openPlan(p.year, again)))];
        return [big(`${p.year} 的三件事`, ''), hint(`想讓 ${p.year} 有什麼不一樣？照 ${p.year - 1} 的帳列了幾個現成的，也可以自己寫。`), acts(btn('挑三件', () => openPlan(p.year, again), true), btn('不用了', async () => { try { first.plan = await api('POST', '/api/year-plan', { year: p.year, off: true }); pick = S.scRoom = 'mug'; el.scDraw(); say(); } catch (e) { fail(e); } }))]; },
      win: () => [big('這個月', num(flow, base, true), flow < 0 && !hid ? 'neg' : 'pos'), hint(`收入 ${num(cap.got, base)}，支出 ${num(cap.out, base)}。`, hid ? '' : flow >= 0 ? '收入比較多，外面是晴天。' : '支出比較多，外面在下雨。', rmParty() || (rmNew() != null && rmNew() <= 3) ? '新年快樂！晚上有煙火。' : ''), pay ? row(pay.days ? '下次發薪' : '發薪日', pay.days ? `${pay.from === 'habit' ? '大約 ' : ''}${md(pay.date)}（${pay.days} 天後）` : '今天') : null, acts(btn('看報表', go('#/reports')))],
      cal: () => [big('今天花了', num(Number(today.expense) || 0, base)), hint(`記了 ${today.count || 0} 筆。`, first && first.quiet ? `這個月有 ${first.quiet.n} 天沒有支出。` : ''), acts(btn('看月曆', go('#/calendar')), first && first.plan && (first.plan.items.length || first.plan.ask) ? btn(`${first.plan.year} 的三件事`, () => { pick = S.scRoom = 'plan'; say(); }) : null, btn('今天的帳', go('#/transactions', () => { const d = ymd(new Date()); S.txf = { ...(S.txf || {}), ...TXF_CLEAR, from: d, to: d, group: 'day', limit: TX_PAGE, back: null }; })))],
      shelf: () => [big(`${activeAccounts().filter((a) => !a.stock).length} 個帳戶`, ''), ...accs.slice(0, 4).map((a) => row(a.name, `${num(a.balance, a.currency)}${ccyTail(a.currency)}`, a.balance < 0 && !hid ? 'neg' : '')), hint(hid ? '' : { lab: '藥水越多，錢越多。', cafe: '豆子越多，錢越多。', sea: '桶子越大，錢越多。', camp: '罐子越高，錢越多。' }[typeof rmSet === 'function' ? roomKind() : ''] || '書越厚，錢越多。'), acts(btn('看帳戶', go('#/accounts')))],
      post: () => (soon ? due().length ? [big(due().some((x) => x.over) ? `要繳的 ${due().length} 筆，有過期的` : `兩週內要繳 ${due().length} 筆`, num(dueSum(), base)), ...due().slice(0, 4).map((x) => row(h('span', { class: 'rm-day' }, h('i', { class: x.over ? 'neg' : null }, x.over ? `過 ${x.over} 天` : md(x.date)), x.name), x.amount == null ? '還不知道' : `${x.estimated ? '約 ' : ''}${num(x.amount, x.currency)}${ccyTail(x.currency)}`)), acts(btn('定期交易', () => openRecurringManager()), due().some((x) => x.kind === 'card') ? btn('看信用卡', go('#/accounts')) : null)] : [big('兩週內沒有要繳的', ''), hint('房租、訂閱、信用卡設成定期交易，這裡會先告訴你。'), acts(btn('設定定期交易', () => openRecurringManager()))] : [big('要繳的', '…')]),
      // 1.81.130 (第 6 項): what every expense lacks of a round amount drops into the pig (it said 淨資產, which stands under the room anyway)
      pig: () => { const g = first && first.piggy; if (!g) return [big('零頭撲滿', '…')];
        return [big('零頭撲滿', num(g.sum, base)), hint(g.n ? `${g.since ? `${md(g.since)} 起` : '這個月'} ${g.n} 筆花費，湊到整${g.unit === 10 ? '十' : g.unit === 1 ? '數' : ` ${g.unit}`}的零頭加起來。` : '花費的零頭會掉進來：45 掉 5、128 掉 2。', g.total ? `一共存過 ${num(g.total, base)}。` : ''), acts(g.sum > 0 ? btn('存進目標', () => openPiggy(), true) : null, btn('看目標', () => openGoalsManager()))]; },
      ny: () => { const n = rmNew(); return n == null ? say1.mug() : [big(rmNewSay(n), '新年快樂'), hint('包給誰、收過誰的，照備註裡的名字排好；除夕起可以照去年的一次記好。'), acts(btn('紅包、禮金簿', () => needScript('app-gifts.js').then(() => openGiftBook(), fail), true), btn('記一包', () => openQuickAdd({ type: 'expense', seed: { note: '紅包 ' } })))]; },
      goal: () => (first && first.goals ? [big(first.goals.name || `${first.goals.n} 個目標`, `${Math.floor(first.goals.pct * 100)}%`), h('div', { class: 'pn-gauge', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.min(100, first.goals.pct * 100)}%` })), acts(btn('看目標', () => openGoalsManager()))] : [big('想存錢買什麼？', ''), hint('設一個目標，這裡會跑出進度。'), acts(btn('＋ 新的目標', () => openGoalsManager()))]).concat(photo()),
      won: () => { const kept = rmKept(), days = (() => { try { return JSON.parse(lsGet('pw_goal_day') || '{}') || {}; } catch { return {}; } })(), year = String(new Date().getFullYear()); if (!kept.length) return say1.win();
        return [big('存到的東西', ''), ...kept.map((g) => { const d = g.day || days[g.id] || ''; return row(g.name, d ? `${d.slice(0, 4) === year ? '' : `${d.slice(0, 4)}/`}${md(d)} ${g.bought ? '買到了' : '存到'}` : '存到了'); }), acts(btn('看目標', () => openGoalsManager()))]; },
      cat: () => { const won = first && first.goals_done ? rmGoalToday(first.goals_done) : null; return won ? [big(`「${won.name}」存到了！`, ''), hint(`${catName()}抱著它，不肯放。`), acts(btn('看目標', () => openGoalsManager()), rec)] : [big(today.count ? `今天記了 ${today.count} 筆` : `${catName()}在睡覺`, ''), hint(today.count ? `${catName()}醒著，看著你。` : '今天還沒有記帳，不急。'), acts(rec), catChips(() => { el.scDraw(); })]; },
    };
    card.replaceChildren(...(say1[pick] || say1.mug)().filter(Boolean), ...ahead());
  };
  const act = (key) => { pop = key; if (key === 'lamp') { const hr = new Date().getHours(); lit = !(lit == null ? hr < 6 || hr >= 18 : lit); el.scDraw(); return; } if (key === 'news') { const ym = news.ym; lsSet('pw_news', ym); if (ym.length === 4) { lsSet(YEAR_SEEN, ym); rpGo({ kind: 'year', span: '' }, +ym); } else { el.scDraw(); openReviewDialog(ym); } return; } pick = S.scRoom = key; el.scDraw(); say(); if (S.rmNew && S.rmNew !== sec) S.rmNew.pwFill({}); };      // (1.81.119: the page is being drawn anew behind this one: the room that comes in its place says what was tapped here)
  el.addEventListener('click', (e) => { const g = e.target.closest && e.target.closest('[data-o]'); if (g) act(g.dataset.o); });
  el.addEventListener('keydown', (e) => { const g = (e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-o]'); if (!g) return; e.preventDefault(); const key = g.dataset.o; act(key); const again = el.querySelector(`[data-o="${key}"]`); if (again) again.focus(); });
  el.addEventListener('pointermove', (e) => { const y = el.querySelector('.rm-eyes'); if (!y) return; const a = scAt(e, el), r = el.getBoundingClientRect(); y.setAttribute('transform', `translate(${scN(scLim((a[0] - r.width * .89) / 70, -2.4, 2.4))} ${scN(scLim((a[1] - r.height * .67) / 90, -1.5, 1.5))})`); });
  say(); const sec = S.rmNew = h('div', { class: 'pn-sec rm-sec' }, el, card);
  sec.pwFill = (d) => { if (S.scRoom) pick = S.scRoom; if (d.first !== undefined) first = d.first; { const p = first && first.plan; if (p && p.ask && !S.scRoom && lsGet('pw_plan_seen') !== String(p.year)) { pick = S.scRoom = 'plan'; lsSet('pw_plan_seen', String(p.year)); } }      // (the first time in a new year the card is about it; once)
    if (d.soon !== undefined) soon = d.soon; if (d.side) side = { ...(side || {}), ...d.side }; if (d.month !== undefined) month = d.month; el.scDraw(); say(); };
  roomNews().then((n) => { const was = news; news = n && n.head ? { ...n } : null; if ((was && was.head) === (news && news.head) && (was && was.ym) === (news && news.ym)) return; if (news && !was) pop = 'news'; el.scDraw(); }, () => {});
  return sec;
}

// ------------------------------------------------------------------ 標籤：一條繩子的拍立得
// One picture for each tag on a rope, in the place of the row of tags; more entries hang heavier. A tap chooses the tag (its numbers and charts stand under the rope, as they did) and turns the
// picture over: what it cost and where most of it went. The pictures are drawn, by what the tag is called; a photo of one's own can take the place, made small and kept on this device only.
const RP_ART = {
  sea: ['海|島|沙灘|潛水|沖繩|夏威夷|墾丁|澎湖|小琉球|蘭嶼', '<rect width="100" height="80" fill="#a9dcf0"/><circle cx="76" cy="20" r="9" fill="#fff0b8"/><rect y="38" width="100" height="26" fill="#4da7c7"/><path d="M0 44q12-5 25 0t25 0 25 0 25 0v4H0z" fill="#fff" opacity=".5"/><path d="M0 62q50-12 100 0v18H0z" fill="#f2dfb4"/><path d="M30 38l10-16v16zM42 38V18l12 20z" fill="#fff"/><path d="M26 39h32l-6 7H32z" fill="#c9604f"/>'],
  hill: ['山|露營|登山|步道|健行|溪|瀑布|滑雪|北海道', '<rect width="100" height="80" fill="#cfe8f5"/><path d="M0 62L26 24l16 22 16-28 42 46v16H0z" fill="#6f93a8"/><path d="M26 24l8 11-7 4-8-3zM58 18l9 11-9 5-7-5z" fill="#fff"/><path d="M0 60q30-14 56 0t44-4v24H0z" fill="#7db07a"/><path d="M16 62l6-16 6 16zM74 60l6-18 7 18z" fill="#3f7a55"/>'],
  show: ['演唱會|音樂|展|電影|戲|表演|迪士尼|樂園|祭|票', '<rect width="100" height="80" fill="#2c2350"/><path d="M18 0l24 62H6zM82 0L58 62h36z" fill="#ff8fc7" opacity=".45"/><path d="M50 0l20 62H30z" fill="#8fd0ff" opacity=".45"/><rect y="56" width="100" height="24" fill="#120d28"/><path d="M47 56V40h6v16z" fill="#fff"/><circle cx="50" cy="35" r="5" fill="#ffe0c2"/><circle cx="10" cy="72" r="6" fill="#1d1640"/><circle cx="26" cy="75" r="6" fill="#1d1640"/><circle cx="43" cy="72" r="6" fill="#1d1640"/><circle cx="60" cy="75" r="6" fill="#1d1640"/><circle cx="77" cy="72" r="6" fill="#1d1640"/><circle cx="93" cy="75" r="6" fill="#1d1640"/><path d="M12 66l3-10M45 66l3-10M79 66l3-10" stroke="#ffd45e" stroke-width="2.5" stroke-linecap="round"/><path d="M28 69l-3-10M62 69l-3-10" stroke="#8fd0ff" stroke-width="2.5" stroke-linecap="round"/>'],
  cake: ['生日|禮物|聖誕|跨年|過年|紀念|母親|父親|婚|慶', '<rect width="100" height="80" fill="#fbdfe5"/><rect x="24" y="40" width="52" height="26" rx="5" fill="#fff"/><path d="M24 46q6 10 13 0t13 0 13 0 13 0v-3a5 5 0 0 0-5-5H29a5 5 0 0 0-5 5z" fill="#ee9bb0"/><path d="M36 38V25M50 38V25M64 38V25" stroke="#7cb7d8" stroke-width="4"/><path d="M36 24q-4-5 0-10q4 5 0 10M50 24q-4-5 0-10q4 5 0 10M64 24q-4-5 0-10q4 5 0 10" fill="#ffc34d"/><path d="M16 67h68" stroke="#c98f9d" stroke-width="4" stroke-linecap="round"/>'],
  meal: ['聚|餐|吃|火鍋|燒烤|咖啡|宵夜|下午茶|喝', '<rect width="100" height="80" fill="#f8e3c4"/><rect y="56" width="100" height="24" fill="#c98f5e"/><path d="M26 42h48q-2 22-24 22T26 42z" fill="#d9583f"/><ellipse cx="50" cy="42" rx="24" ry="7" fill="#f7b267"/><circle cx="42" cy="41" r="4" fill="#fff6df"/><circle cx="56" cy="43" r="4.500" fill="#7fae5b"/><path d="M42 30q-4-6 0-11M52 30q-4-6 0-11M62 30q-4-6 0-11" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M82 26l-6 38M88 27l-8 38" stroke="#8a5a34" stroke-width="2.500" stroke-linecap="round"/>'],
  home: ['搬家|裝潢|房|家具|租|家電|修', '<rect width="100" height="80" fill="#dcebf2"/><circle cx="82" cy="18" r="8" fill="#ffe9a8"/><path d="M18 42L46 18l28 24z" fill="#c9604f"/><rect x="24" y="42" width="44" height="28" fill="#fff6e6"/><rect x="41" y="50" width="11" height="20" fill="#9a6a45"/><rect x="29" y="48" width="8" height="8" fill="#8cc3dd"/><rect x="56" y="48" width="8" height="8" fill="#8cc3dd"/><rect y="70" width="100" height="10" fill="#9cc08c"/><path d="M74 54h18v16H74z" fill="#d6a467"/><path d="M83 54v16M74 60h18" stroke="#b27f44" stroke-width="2"/>'],
  book: ['書|課|學|考試|證照|研討|會議|實驗|論文', '<rect width="100" height="80" fill="#dfe6d2"/><path d="M50 28C40 20 24 20 14 24v38c10-4 26-4 36 4 10-8 26-8 36-4V24c-10-4-26-4-36 4z" fill="#fffdf6"/><path d="M50 28v38M22 34q10-3 20 2M22 43q10-3 20 2M58 36q10-5 20-2M58 45q10-5 20-2" stroke="#9aa48a" stroke-width="2.500" fill="none"/>'],
  city: ['東京|大阪|京都|首爾|香港|曼谷|新加坡|台北|高雄|台南|台中|日本|韓國|旅|出差|行', '<rect width="100" height="80" fill="#f6c9a0"/><circle cx="24" cy="26" r="10" fill="#fff0c9"/><path d="M4 34h15v46H4zM34 40h15v40H34zM64 30h15v50H64z" fill="#7d6b93"/><path d="M18 22h15v58H18zM48 16h15v64H48zM80 24h15v56H80z" fill="#574f7c"/><path d="M22 30h3v4h-3zM28 40h3v4h-3zM52 24h3v4h-3zM58 34h3v4h-3zM52 44h3v4h-3zM84 32h3v4h-3zM90 44h3v4h-3zM8 42h3v4H8zM68 40h3v4h-3zM74 50h3v4h-3zM38 50h3v4h-3z" fill="#ffe59a"/><rect y="70" width="100" height="10" fill="#3f3a5e"/>'],
};
const rpArt = (tag) => { const k = Object.keys(RP_ART), at = k.find((x) => new RegExp(RP_ART[x][0]).test(tag)); return RP_ART[at || ['city', 'hill', 'meal', 'book'][[...tag].reduce((t, c) => t + c.codePointAt(0), 0) % 4]][1].replace(/\.500/g, '.5'); };
const rpKey = (tag) => `pw_tagpic_${tag}`;
// a photo made small (240 px, about 12 KB) and kept in this browser; at most 40 of them
async function rpPhoto(file, W = 240, H = 192) {
  const im = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('讀不到這張照片，換一張試試'); });
  const c = document.createElement('canvas'); c.width = W; c.height = H; const k = Math.max(W / im.width, H / im.height), w = im.width * k, hh = im.height * k; c.getContext('2d').drawImage(im, (W - w) / 2, (H - hh) / 2, w, hh);
  return c.toDataURL('image/jpeg', .8);
}
// ---- 旅行明信片
// 1.81.129 (使用者 2026-12-30 13:19 選的第 9 項): a tag as a postcard to keep or to send — its picture, how many days, what was eaten most, the day that cost most, a stamp and a line of one's own. Drawn on this device;
// no sum of money is on it unless one asks for it, and neither the photo put on it nor what is written is kept. d: /api/reports/tag
const pcImg = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
// (1.81.132: the card by itself, for the year's book too: { c: the canvas, o: { photo, words, sums }, paint })
async function pcCard(d) {
  const W = 1500, H = 1000, base = d.base, kept = lsGet(rpKey(d.tag)), art = await pcImg(`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="800" viewBox="0 0 100 80">${rpArt(d.tag)}</svg>`)}`);
  const o = { photo: kept && kept.startsWith('data:image/jpeg;base64,') ? await pcImg(kept) : null, words: '', sums: false };
  const c = h('canvas', { width: W, height: H, class: 'pc-card', role: 'img', 'aria-label': `「${d.tag}」的明信片` }), g = c.getContext('2d'), font = getComputedStyle(document.body).fontFamily, serif = `"Songti TC","Noto Serif TC","Source Han Serif TC",${font}`;
  const INK = '#3b3a44', SOFT = '#8b8794', P1 = css('--primary') || '#3f6ea8', day = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`, m = (v) => `${num(Math.round(v), base, false, true)}${ccyTail(base)}`;
  const cut = (text, w, most) => { const out = []; let l = ''; for (const ch of text) { if (l && g.measureText(l + ch).width > w && !'，。、：」）！？'.includes(ch)) { out.push(l); l = ch.trim(); } else l += ch; } if (l) out.push(l); if (out.length > most) { out.length = most; out[most - 1] = `${out[most - 1].slice(0, -1)}…`; } return out; };
  const cover = (im, x, y, w, hh) => { const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, k = Math.max(w / iw, hh / ih); g.save(); g.beginPath(); g.rect(x, y, w, hh); g.clip(); g.drawImage(im, x + (w - iw * k) / 2, y + (hh - ih * k) / 2, iw * k, ih * k); g.restore(); };
  const paint = () => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#fbf7ec'; g.fillRect(0, 0, W, H);
    // the edge of an airmail card
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.rect(26, 26, W - 52, H - 52); g.clip('evenodd'); for (let i = -20; i < 80; i++) { g.fillStyle = i % 2 ? '#cf6a6f' : P1; const x = i * 62; g.beginPath(); g.moveTo(x, H); g.lineTo(x + 34, H); g.lineTo(x + 34 + H * .6, 0); g.lineTo(x + H * .6, 0); g.fill(); } g.restore();
    const L = 66, PW = 636, PH = 600; g.fillStyle = '#fff'; g.shadowColor = 'rgba(40,40,70,.2)'; g.shadowBlur = 16; g.shadowOffsetY = 5; g.fillRect(L, 66, PW, PH); g.shadowColor = 'transparent'; const pic = o.photo || art; if (pic) cover(pic, L + 14, 80, PW - 28, PH - 28);
    g.fillStyle = INK; let size = 92; g.font = `900 ${size}px ${serif}`; while (g.measureText(d.tag).width > PW && size > 44) { size -= 4; g.font = `900 ${size}px ${serif}`; } g.fillText(cut(d.tag, PW, 1)[0], L, 790); g.fillStyle = SOFT; g.font = `500 42px ${font}`;
    const y0 = d.first.slice(0, 4), y1 = d.last.slice(0, 4); g.fillText(d.first === d.last ? `${y0}/${day(d.first)}` : `${y0}/${day(d.first)} – ${y1 === y0 ? '' : `${y1}/`}${day(d.last)}`, L, 862);
    g.strokeStyle = '#d8d2c2'; g.lineWidth = 3; g.beginPath(); g.moveTo(746, 84); g.lineTo(746, H - 84); g.stroke();
    // the stamp, its perforated edge, and the postmark over its corner
    const sx = 1262, sy = 74, sw = 164, sh = 200; g.fillStyle = '#fff'; g.shadowColor = 'rgba(40,40,70,.18)'; g.shadowBlur = 8; g.shadowOffsetY = 2; g.fillRect(sx, sy, sw, sh); g.shadowColor = 'transparent'; g.fillStyle = '#fbf7ec'; for (let i = 0; i <= 10; i++) { const a = i / 10; for (const [x, y] of [[sx + a * sw, sy], [sx + a * sw, sy + sh], [sx, sy + a * sh], [sx + sw, sy + a * sh]]) { g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill(); } }
    g.fillStyle = P1; g.fillRect(sx + 18, sy + 18, sw - 36, sh - 36); if (o.photo && art) cover(art, sx + 18, sy + 18, sw - 36, sh - 36); else { g.save(); g.translate(sx + sw / 2, sy + sh / 2 - 6); g.rotate(-.5); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(46, 0); g.quadraticCurveTo(40, -9, 22, -8); g.lineTo(-6, -40); g.lineTo(-17, -40); g.lineTo(-3, -8); g.lineTo(-28, -7); g.lineTo(-38, -20); g.lineTo(-46, -20); g.lineTo(-39, 0); g.lineTo(-46, 20); g.lineTo(-38, 20); g.lineTo(-28, 7); g.lineTo(-3, 8); g.lineTo(-17, 40); g.lineTo(-6, 40); g.lineTo(22, 8); g.quadraticCurveTo(40, 9, 46, 0); g.fill(); g.restore(); }
    g.save(); g.globalAlpha = .62; g.strokeStyle = g.fillStyle = '#4a4660'; g.lineWidth = 4; g.translate(1196, 178); g.rotate(-.16); for (const r of [74, 60]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } g.textAlign = 'center'; g.font = `700 26px ${font}`; g.fillText(y1, 0, -12); g.font = `800 34px ${font}`; g.fillText(day(d.last), 0, 26); g.lineWidth = 3.5; for (let i = -2; i <= 2; i++) { g.beginPath(); for (let x = 78; x <= 250; x += 4) g[x === 78 ? 'moveTo' : 'lineTo'](x, i * 19 + Math.sin(x / 13) * 5); g.stroke(); } g.restore();
    // what there is to tell, on ruled lines
    const X = 790, IN = 640, card = d.card || {}, said = [`${d.days > 1 ? `${d.days} 天，` : ''}記了 ${d.entries} 筆`, card.often ? `最常${card.often.eat ? '吃' : '記'}的：${card.often.note}，${card.often.count} 次` : '', card.day ? `花最多的那天：${day(card.day.date)}${card.day.what.length ? `，${card.day.what.join('、')}` : ''}${o.sums ? `，${m(card.day.total)}` : ''}` : '', o.sums && d.expense ? `一共花了 ${m(d.expense)}` : ''].filter(Boolean);
    g.font = `500 45px ${font}`; g.fillStyle = INK; const y = 382, ST = 74, own = o.words.trim() ? cut(o.words.trim(), IN, 3) : [], told = said.flatMap((t) => cut(t, IN, 2)), gap = own.length && told.length + own.length < 8 ? [''] : [], rows = [...told, ...gap, ...own].slice(0, 8); g.strokeStyle = '#e2dccb'; g.lineWidth = 2; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(X, y + 15 + i * ST); g.lineTo(X + IN, y + 15 + i * ST); g.stroke(); } rows.forEach((t, i) => g.fillText(t, X, y + i * ST));
  };
  return { c, o, paint };
}
async function openPostcard(d) {
  const { c, o, paint } = await pcCard(d); let small = !!o.photo; paint();
  const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { const f = pick.files[0]; pick.value = ''; if (!f) return; try { o.photo = await createImageBitmap(f, { imageOrientation: 'from-image' }); small = false; paint(); btn.textContent = '換一張照片'; tip.hidden = true; } catch { toast('讀不到這張照片，換一張試試', true); } } });
  const btn = h('button', { type: 'button', class: 'btn sm', onclick: () => pick.click() }, o.photo ? '換一張照片' : '放一張照片'), tip = h('p', { class: 'hint', style: 'margin:0', hidden: !small }, '封面的照片存的時候縮得很小，印出來會糊；要清楚的，再選一次原本的照片。');
  openDialog({ title: `明信片：${d.tag}`, wide: true, body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, c, h('div', { class: 'row-inline pc-acts' }, btn, pick, h('label', { class: 'tally-toggle' }, h('input', { type: 'checkbox', name: 'pc-sums', onchange: (e) => { o.sums = e.target.checked; paint(); } }), h('span', null, '把金額也寫上去'))), tip,
    h('label', { class: 'field' }, h('span', null, '寫一句話（可不填）'), h('input', { name: 'pc-words', maxlength: 60, autocomplete: 'off', placeholder: '例如：下次還要再來', oninput: (e) => { o.words = e.target.value; paint(); } })), h('p', { class: 'hint', style: 'margin:0' }, '圖在這台裝置上做，照片和寫的字都不會存起來。')),
  primary: { label: isPhone() ? '存下來或分享' : '存成圖片', run: async () => { await imageOut(await new Promise((ok) => c.toBlob(ok, 'image/png')), `明信片-${d.tag}`); return false; } } });
}
// k = { tags: [{tag, count}], sel: () => tag, pick: (tag) -> Promise (its numbers, or null) }
function sceneRope(k) {
  const base = S.st.base, phone = isPhone(), SP = phone ? 138 : 158, CW = phone ? 118 : 134, most = Math.max(1, ...k.tags.map((t) => t.count)), n = scN, back = new Map(); let turned = '';
  const swing = k.tags.map((_, i) => ({ a: (scRnd(i) - .5) * .05, v: 0 })), top = (i) => 34 + Math.sqrt(k.tags[i].count / most) * 26 + (i % 2) * 6, X = (i) => SP * (i + .5) + 8;
  const face = (t) => { const own = lsGet(rpKey(t.tag)), pic = own && own.startsWith('data:image/jpeg;base64,') ? h('img', { src: own, alt: '', draggable: 'false' }) : scPart(`<svg viewBox="0 0 100 80" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${rpArt(t.tag)}</svg>`); return pic; };
  const cards = k.tags.map((t, i) => { const a = h('span', { class: 'rp-front' }, h('span', { class: 'rp-pic' }, face(t)), h('b', null, t.tag), h('small', null, `${t.count} 筆`)), b = h('span', { class: 'rp-back num' });
    const el = h('button', { type: 'button', class: 'rp-card', 'aria-pressed': 'false', 'aria-label': `#${t.tag}，${t.count} 筆`, style: `left:${n(X(i) - CW / 2)}px;top:${n(top(i))}px;width:${CW}px`, onclick: () => tap(i) }, h('span', { class: 'rp-turn' }, a, b)); el.rpBack = b; el.rpFront = a; return el; });
  const rope = h('span', { class: 'rp-rope', 'aria-hidden': 'true' }), road = h('div', { class: 'rp-road', style: `width:${Math.round(SP * k.tags.length + 16)}px` }, rope, cards), row = h('div', { class: 'rp-row tag-tabs', role: 'group', 'aria-label': '選擇標籤' }, road), put = scRow(row, 'rope');
  const el = scBox('pn-rope', (box, W, H, P) => {
    const L = Math.max(W, SP * k.tags.length + 16), pts = [[-30, 2], ...k.tags.map((_, i) => [X(i), top(i)]), [Math.max(L, X(k.tags.length - 1) + SP * .8) + 30, 4]]; let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], c = pts[i]; d += `Q${n((a[0] + c[0]) / 2)} ${n(Math.max(a[1], c[1]) + 5)} ${n(c[0])} ${n(c[1])}`; }
    road.style.width = `${Math.round(L)}px`; rope.replaceChildren(scSvg(Math.round(L), 80, `<path d="${d}" fill="none" stroke="${P.own(50, P.d ? .7 : .45, .06)}" stroke-width="3" stroke-linecap="round"/>`, '')); const s = rope.firstChild; s.removeAttribute('role'); s.style.cssText = `width:${Math.round(L)}px;height:80px`;
    const id = `rp${++scIds}`, old = box.querySelector(':scope > svg'), pic = scSvg(W, H, `<defs>${scGrad(id, P.d ? P.area(3, .85) : scK(.96, scLim(P.n[1], .008, .03), P.n[0], .8), P.d ? P.area(4, .92) : scK(.9, scLim(P.n[1], .012, .04), P.n[0], .88))}</defs><rect width="${W}" height="${H}" fill="url(#${id})"/>${Array.from({ length: Math.round(W / 46) }, (_, i) => `<circle cx="${n(scRnd(i + 1) * W)}" cy="${n(H * (.12 + scRnd(i * 3) * .82))}" r="${n(8 + scRnd(i * 5) * 22)}" fill="${P.light()}" opacity="${P.d ? .05 : .26}"/>`).join('')}`, ''); pic.removeAttribute('role'); pic.setAttribute('aria-hidden', 'true'); if (old) old.replaceWith(pic); else box.prepend(pic);
    const i = at(); if (i >= 0) put(X(i) - CW / 2, CW);
  }); el.append(row);
  const calm = () => el.classList.contains('pn-calm') || matchMedia('(prefers-reduced-motion: reduce)').matches, at = () => k.tags.findIndex((t) => t.tag === k.sel());
  // hung by one clip: a push along the rope sets them swinging, and they come to rest
  let raf = 0, was = 0, last = 0; const lay = () => cards.forEach((c, i) => { c.style.transform = `rotate(${n(swing[i].a * 57)}deg)`; });
  const step = (t) => { raf = 0; const dt = Math.min(.034, was ? (t - was) / 1000 : .016); was = t; let more = false; for (const s of swing) { s.v += (-s.a * 46 - s.v * 2.1) * dt; s.a = scLim(s.a + s.v * dt, -.5, .5); if (Math.abs(s.v) > .015 || Math.abs(s.a) > .006) more = true; else { s.a = s.v = 0; } } lay(); if (more && el.isConnected) raf = requestAnimationFrame(step); else was = 0; };
  const push = (v) => { if (calm()) return; swing.forEach((s, i) => { s.v = scLim(s.v + v * (.8 + scRnd(i) * .5), -2.6, 2.6); }); if (!raf) raf = requestAnimationFrame(step); };
  row.addEventListener('scroll', () => { const x = row.scrollLeft; push(scLim((x - last) * .035, -1, 1)); last = x; }, { passive: true });
  const paint = () => { const s = k.sel(); cards.forEach((c, i) => { const on = k.tags[i].tag === s; c.setAttribute('aria-pressed', String(on)); c.classList.toggle('turned', on && turned === s); }); acts(); };
  const bar = h('div', { class: 'row-inline rp-acts' }), fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const f = fileIn.files[0], t = k.sel(); fileIn.value = ''; if (!f) return;
    try { const d = await rpPhoto(f); if (Object.keys(localStorage).filter((x) => x.startsWith('pw_tagpic_')).length >= 40 && !lsGet(rpKey(t))) throw new Error('最多放 40 張，先拿掉幾張'); try { localStorage.setItem(rpKey(t), d); } catch { throw new Error('這台裝置放不下了，先拿掉幾張照片'); } fresh(t); toast('換好了，照片只留在這台裝置'); } catch (e) { fail(e); } } });
  const fresh = (t) => { const i = k.tags.findIndex((x) => x.tag === t); if (i < 0) return; cards[i].rpFront.querySelector('.rp-pic').replaceChildren(face(k.tags[i])); turned = ''; paint(); };
  const acts = () => { const t = k.sel(); bar.replaceChildren(h('button', { type: 'button', class: 'btn sm rp-post', title: '這個標籤做成一張明信片，可以存成圖片或分享', onclick: () => { const d = back.get(t); if (d && d.entries) openPostcard(d); else toast('還在讀，再按一次'); } }, '做成明信片'), h('button', { type: 'button', class: 'btn sm ghost', title: '照片只留在這台裝置，不會上傳', onclick: () => fileIn.click() }, lsGet(rpKey(t)) ? '換另一張照片' : '用照片當封面'), ...(lsGet(rpKey(t)) ? [h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { try { localStorage.removeItem(rpKey(t)); } catch { /* storage unavailable */ } fresh(t); } }, '拿掉照片')] : []), h('button', { type: 'button', class: 'btn sm ghost tag-name-go', title: '改這個標籤的名字，或和另一個標籤合成一個', onclick: () => openTagName(t) }, '改名'), fileIn); };
  const fill = (i, d) => { if (!d) return; back.set(d.tag, d); const list = (d.expense_by_category || []).slice(0, 3); cards[i].rpBack.replaceChildren(h('b', null, num(d.expense, base)), ...list.map((g) => h('span', null, h('i', null, g.label), h('span', null, num(g.total, base)))), list.length ? null : h('span', null, h('i', null, '沒有支出'))); };
  const tap = async (i) => {
    const t = k.tags[i].tag; if (!calm()) { swing[i].v += 1.4; if (!raf) raf = requestAnimationFrame(step); }
    if (t === k.sel() && back.has(t)) { turned = turned === t ? '' : t; paint(); return; }
    turned = t; const got = k.pick(t); paint(); row.scrollTo({ left: X(i) - row.clientWidth / 2, behavior: calm() ? 'auto' : 'smooth' }); const d = await got; if (d && k.sel() === t) { fill(i, d); paint(); }
  };
  paint(); const sec = h('div', { class: 'pn-sec rp-sec' }, el, bar); sec.pwFill = (d) => { const i = k.tags.findIndex((x) => x.tag === d.tag); if (i >= 0) fill(i, d); };
  return sec;
}

// ------------------------------------------------------------------ 設定：把顏色滴上去
// A small phone over the settings list, drawn with the interface's own cards and buttons over the page's own background. A colour is dragged from its pot and dropped: on a button it colours the
// buttons, anywhere else the interface; a tap on a pot does the same without dragging. Nothing outside the small phone changes until 「整個介面都換」. The list of settings under it is as it was.
// k = { choose(hex), save(patch) } — the page's own ways to keep a colour
function scenePaint(k) {
  const look = () => S.st.prefs.look || {}, root = document.documentElement, n = scN, glossNow = () => getComputedStyle(root).getPropertyValue('--gloss-c').trim(), saved = () => ({ c: Theme.normalize(S.st.prefs.color), g: look().gloss ? look().gloss_c || '' : '' });
  let was = saved(), now = { ...was }, to = 'c'; const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (typeof skinCalm === 'function' && skinCalm());
  const BTNS = [['#E0566B', '紅'], ['#B5723F', '焦糖'], ['#E9B43C', '黃'], ['#4FAE7A', '綠'], ['#4C86D9', '藍'], ['#8A63D2', '紫'], ['#5A6470', '石墨'], ['', '跟著背景圖']], name = (hex, of) => { const x = of.find((q) => q[0].toUpperCase() === String(hex).toUpperCase()); return x ? x[1] : hex; }, called = (hex, of) => { const w = name(hex, of); return /^#/.test(w) ? h('b', { title: w }, h('i', { class: 'pt-mine-dot', style: `background:${w}`, 'aria-hidden': 'true' }), '自己調的') : h('b', null, w); };      // (1.81.119, 使用者 2026-12-28 18:18: a colour of one's own is shown, not its #number)
  const phone = h('div', { class: 'pt-phone', 'aria-hidden': 'true' }), pots = h('div', { class: 'pt-pots', role: 'group' }), card = h('div', { class: 'pn-card pt-card' }), seg = h('div');
  const art = () => { const im = root.dataset.art === 'background' && document.querySelector('#skin-art img.main-img'); return im ? im.currentSrc || im.src : ''; };
  const screen = () => {                                                     // one screen in the colours chosen now
    const el = h('div', { class: 'pt-scr' }), v = Theme.vars(now.c), src = art(), g = now.g || glossNow() || v['--primary'];
    for (const q in v) if (q.startsWith('--')) el.style.setProperty(q, v[q]); el.style.colorScheme = v['color-scheme']; el.style.setProperty('--gloss-c', g); el.style.setProperty('--g', g); el.style.setProperty('--g-ink', `color-mix(in srgb, ${g} 70%, #000)`); Theme.glossOn(el, g);
    if (src) el.append(h('img', { src, alt: '', draggable: 'false' }), h('i', { class: 'pt-veil' }));
    el.append(h('b', { class: 'pt-title' }, '總覽'), h('div', { class: 'pt-box' }, h('small', null, '今天還能花'), h('b', { class: 'num' }, '420'), h('span', { class: 'pt-line' }, h('i'))), h('div', { class: 'seg pt-btn' }, h('button', { type: 'button', tabindex: -1, 'aria-pressed': 'true' }, '本月'), h('button', { type: 'button', tabindex: -1, 'aria-pressed': 'false' }, '今年')),
      h('div', { class: 'pt-box pt-rows' }, h('span', null, '午餐', h('b', { class: 'num neg' }, '−120')), h('span', null, '薪水', h('b', { class: 'num pos' }, '+42,000'))), h('div', { class: 'pt-foot pt-btn' }, h('button', { type: 'button', class: 'btn sm', tabindex: -1 }, '報表')), h('div', { class: 'pt-foot' }, h('button', { type: 'button', class: 'btn sm primary', tabindex: -1 }, '記一筆')));
    return el;
  };
  const wash = (x, y) => {                                                   // the new colours run over the small screen from where the drop fell
    const next = screen(), old = [...phone.children]; phone.append(next); const clean = () => old.forEach((o) => o.remove());
    if (calm() || !next.animate || x == null) { clean(); return; }
    const r = phone.getBoundingClientRect(), a = n(x - r.left), b = n(y - r.top); next.animate([{ clipPath: `circle(0px at ${a}px ${b}px)` }, { clipPath: `circle(${Math.ceil(Math.hypot(r.width, r.height))}px at ${a}px ${b}px)` }], { duration: 560, easing: 'cubic-bezier(.3, .1, .3, 1)' }).onfinish = clean; setTimeout(clean, 900);
  };
  const say = () => {
    const same = now.c === was.c && now.g === was.g, gl = look().gloss || '';
    card.replaceChildren(h('p', { class: 'pt-now' }, '介面 ', called(now.c, Theme.PRESETS), h('span', null, '按鈕 ', gl ? called(now.g, BTNS) : h('b', null, '跟著介面'))),
      h('div', { class: 'row-inline pn-acts' }, h('button', { type: 'button', class: 'btn sm primary', disabled: same, onclick: async () => { const d = { ...now }, w = was; was = d; say(); if (d.c !== w.c) await k.choose(d.c); if (d.g !== w.g) await k.save({ gloss_c: d.g }); toast('整個介面都換好了'); wash(); } }, '整個介面都換'),
        h('button', { type: 'button', class: 'btn sm ghost', disabled: same, onclick: () => { now = { ...was }; wash(); say(); } }, '還原')),
      h('div', { class: 'pt-gloss' }, h('span', { class: 'hint' }, '按鈕質感（按了就換）'), lookSeg('按鈕質感', [['', '經典'], ['bubble', '泡泡'], ['jelly', '果凍'], ['frost', '霧面']], gl, async (v) => { k.save({ gloss: v }); if (!v && to === 'g') { to = 'c'; paintPots(); } wash(); say(); })));
  };
  const drop = (hex, where, x, y) => {
    if (where === 'g' && !look().gloss) { toast('經典的按鈕跟著介面顏色；先選「果凍」或「泡泡」，按鈕才有自己的顏色'); return; }
    now[where] = where === 'c' ? Theme.normalize(hex) : hex; const r = phone.getBoundingClientRect(); wash(x == null ? r.left + r.width / 2 : x, y == null ? r.top + r.height * (where === 'g' ? .85 : .3) : y); say();
  };
  const jar = (hex, words) => {
    const col = hex || glossNow() || 'var(--primary)', el = h('button', { type: 'button', class: 'pt-pot', style: `--p:${col}`, 'aria-label': `${to === 'g' ? '按鈕' : '介面'}用${words}` }, h('i', { 'aria-hidden': 'true' }), h('span', null, words)); let blob = null, from = null;
    const end = (e) => {
      if (!from) return; const far = blob, f = from; from = null; if (far) { far.remove(); blob = null; } el.classList.remove('held'); if (e.type !== 'pointerup' || !far) return; f.moved = true; el.dataset.eat = '1'; setTimeout(() => { delete el.dataset.eat; }, 350);
      const r = phone.getBoundingClientRect(), x = e.clientX, y = e.clientY - 22; if (x < r.left - 14 || x > r.right + 14 || y < r.top - 14 || y > r.bottom + 14) return;
      const on = document.elementsFromPoint(x, y).some((q) => q.closest && phone.contains(q) && q.closest('.pt-btn')); drop(hex, hex === '' ? 'g' : on ? 'g' : 'c', scLim(x, r.left, r.right), scLim(y, r.top, r.bottom));
    };
    el.addEventListener('pointerdown', (e) => { if (e.button > 0) return; from = { x: e.clientX, y: e.clientY }; try { el.setPointerCapture(e.pointerId); } catch { /* an old browser */ } });
    el.addEventListener('pointermove', (e) => { if (!from) return; if (!blob) { if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 7) return; blob = h('div', { class: 'pt-drop', style: `--p:${col}`, 'aria-hidden': 'true' }); document.body.append(blob); el.classList.add('held'); } blob.style.transform = `translate(${n(e.clientX - 19)}px,${n(e.clientY - 46)}px)`; });
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('click', () => { if (el.dataset.eat) return; drop(hex, to); }); return el;
  };
  const paintPots = () => {
    pots.setAttribute('aria-label', to === 'g' ? '按鈕的顏色' : '介面的顏色'); pots.replaceChildren(...(to === 'g' ? BTNS : Theme.PRESETS).map(([hex, words]) => jar(hex, words)));
    const own = h('input', { type: 'color', value: (Theme.isHex(now[to]) ? now[to] : '#4A6FA5').toLowerCase(), 'aria-label': '自己調一個顏色', onchange: (e) => drop(e.target.value.toUpperCase(), to) }); pots.append(h('label', { class: 'pt-pot pt-own' }, own, h('i', { 'aria-hidden': 'true' }), h('span', null, '自己調')));
    seg.replaceChildren(lookSeg('顏色滴到哪裡', [['c', '滴介面'], ['g', '滴按鈕']], to, (v) => { if (v === 'g' && !look().gloss) { drop('', 'g'); return; } to = v; paintPots(); }));
  };
  const el = scBox('pn-paint', (box, W, H, P) => { const id = `pt${++scIds}`, old = box.querySelector(':scope > svg'), pic = scSvg(W, H, `<defs>${scGrad(id, P.d ? P.area(3, .85) : scK(.96, scLim(P.n[1], .008, .03), P.n[0], .8), P.d ? P.area(4, .92) : scK(.9, scLim(P.n[1], .012, .04), P.n[0], .88))}</defs><rect width="${W}" height="${H}" fill="url(#${id})"/><rect y="${H - 26}" width="${W}" height="26" fill="${P.own(60, P.d ? .4 : .68, .06)}"/><rect y="${H - 26}" width="${W}" height="4" fill="${P.light()}" opacity=".4"/>`, ''); pic.removeAttribute('role'); pic.setAttribute('aria-hidden', 'true'); if (old) old.replaceWith(pic); else box.prepend(pic); if (!phone.firstChild) wash(); });
  el.append(phone, h('div', { class: 'pt-side' }, seg, pots)); paintPots(); say(); return h('div', { class: 'pn-sec pt-sec' }, el, card);
}
