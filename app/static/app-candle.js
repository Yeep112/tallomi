/* Tallomi 1.81.138 (1.81.142: a category with a budget for the whole year stands at the end, with a dotted line of its own: how tall it ought to be at this day of the year) — 預算的另一種樣子「蠟燭」 (使用者 2027-01-01 10:58「預算用蠟燭那個」, one of the four of the try-out page of 2026-12-31). One candle is one category's budget of this month.
   It burns down as the money is spent; the dashed line is how tall it ought to be today. Shorter than that and not lasting the month (the book says so: budTone): a big flame and wax that runs. Nothing left and still
   spending: only smoke. What is paid once a month and has been paid: a lid on it. What the card says under it is the same row the plain look has. Read once the look is chosen (lookCandle); only functions here. */
'use strict';
const CDL = { w: 58, h: 208, base: 190, full: 146 }, cdlWas = {};
// one candle, standing on its plate; left: how much of it there is (0–1); kind: lit | hot | out | lid
function cdlDraw(P, hue, left, kind, id) {
  const x = CDL.w / 2, tall = Math.max(0, left) * CDL.full, top = CDL.base - tall, n = scN, wax = P.own(hue, P.d ? .68 : .77, .1), pale = P.own(hue, P.d ? .79 : .88, .07), deep = P.own(hue, P.d ? .54 : .63, .11), plate = scK(P.d ? .62 : .76, .07, 85), rim = scK(P.d ? .5 : .63, .075, 82);
  let o = `<ellipse cx="${x}" cy="${CDL.base + 11}" rx="22" ry="5" fill="#000" opacity=".16"/><ellipse cx="${x}" cy="${CDL.base + 7}" rx="21" ry="6" fill="${plate}"/><ellipse cx="${x}" cy="${CDL.base + 5.5}" rx="16.5" ry="4.3" fill="${rim}"/>`;
  if (kind === 'lit' || kind === 'hot') o = `<circle cx="${x}" cy="${n(top - 13)}" r="${kind === 'hot' ? 29 : 25}" fill="url(#${id})"/>` + o;
  if (tall > 2) {
    o += `<path d="M${x - 11.5},${n(top)}V${CDL.base + 4}a11.5,3.6 0 0 0 23,0V${n(top)}z" fill="${wax}"/><path d="M${x + 3.5},${n(top)}V${CDL.base + 6.8}a11.5,3.6 0 0 0 8,-2.8V${n(top)}z" fill="${deep}" opacity=".45"/>`;
    if (kind === 'hot') for (const [dx, l] of [[-9.4, .3], [-3, .16], [8.8, .24]]) o += `<path d="M${n(x + dx)},${n(top + 1)}v${n(Math.min(tall - 3, 14 + l * 60))}" stroke="${pale}" stroke-width="4.6" stroke-linecap="round"/>`;
    o += `<ellipse cx="${x}" cy="${n(top)}" rx="11.5" ry="3.6" fill="${pale}"/><ellipse cx="${x}" cy="${n(top)}" rx="7" ry="2" fill="${kind === 'hot' ? scK(.93, .07, 90) : wax}"/>`;
  } else o += `<ellipse cx="${x}" cy="${CDL.base + 4}" rx="14" ry="4" fill="${wax}"/><ellipse cx="${x - 3}" cy="${CDL.base + 3}" rx="7" ry="2" fill="${pale}"/>`;
  const wy = tall > 2 ? top : CDL.base + 2;
  if (kind === 'lid') return o + `<path d="M${x - 9.5},${n(wy + 1)}Q${x - 7},${n(wy - 15)} ${x},${n(wy - 18)}Q${x + 7},${n(wy - 15)} ${x + 9.5},${n(wy + 1)}z" fill="${plate}"/><path d="M${x + 2},${n(wy + 1)}Q${x + 4},${n(wy - 14)} ${x},${n(wy - 18)}Q${x + 7},${n(wy - 15)} ${x + 9.5},${n(wy + 1)}z" fill="${rim}"/><ellipse cx="${x}" cy="${n(wy + 1)}" rx="9.5" ry="2.4" fill="${rim}"/><circle cx="${x}" cy="${n(wy - 21)}" r="3" fill="none" stroke="${rim}" stroke-width="2"/>`;
  o += `<path d="M${x},${n(wy)}q1,-4 0,-7" stroke="#3A2C22" stroke-width="1.7" stroke-linecap="round" fill="none"/>`;
  if (kind === 'out') return o + [0, 1, 2].map((k) => `<path class="cdl-sm" style="animation-delay:${k * .9}s" d="M${x + k * 3 - 3},${n(wy - 9)}q-4,-6 0,-12t0,-11" fill="none" stroke="${P.d ? '#D9D6EA' : '#7B7693'}" stroke-width="1.8" stroke-linecap="round"/>`).join('');
  return o + `<g transform="translate(${x},${n(wy - 5)}) scale(${kind === 'hot' ? 1.4 : 1})"><g class="cdl-fl${kind === 'hot' ? ' hot' : ''}"><path d="M0,1C-7,-2 -6,-10 0,-20C6,-10 7,-2 0,1z" fill="${kind === 'hot' ? '#FF8A3C' : '#FFB347'}"/><path d="M0,0C-4,-2 -3.4,-7 0,-12.5C3.4,-7 4,-2 0,0z" fill="#FFF1B8"/></g></g>`;
}
// k = { list: this month's budgets (S.st.summary.budgets), row(b): what the plain look says of one, day, days }
function sceneCandles(k) {
  const base = S.st.base, hid = isHidden(), hue = k.list.map((b) => scLch(catLook(b.category).color)[2]), card = h('div', { class: 'pn-card cdl-card' }); let pal = null;
  if (!k.list.some((b) => b.category === S.cdlOn)) S.cdlOn = k.list[0].category;
  const kind = (b) => (hid ? 'lit' : b.ratio >= 1 && !b.paid ? 'out' : b.paid ? 'lid' : budTone(b) === 'warn' ? 'hot' : 'lit'), left = (b) => (hid ? .55 : scLim(1 - b.ratio, 0, 1)), gap = (b) => b.limit - b.spent;
  const first = k.list.findIndex((b) => b.year), says = (b) => (b.paid && gap(b) >= 0 ? '付好了' : gap(b) < 0 ? `−${num(-gap(b), base)}` : num(gap(b), base)), ids = k.list.map(() => `cd${++scIds}`);
  const sticks = k.list.map((b, i) => h('button', { type: 'button', class: `cdl${!hid && gap(b) < 0 ? ' over' : ''}${b.year ? ` year${i === first ? ' first' : ''}` : ''}`, 'data-cat': b.category, 'aria-pressed': String(b.category === S.cdlOn), onclick: () => pick(i),
    'aria-label': hid ? b.category : `${b.category}，${b.year ? '今年' : ''}花了 ${num(b.spent, base)}，預算 ${num(b.limit, base)}，${b.paid && gap(b) >= 0 ? '付好了' : `${gap(b) < 0 ? '超過' : '剩'} ${num(Math.abs(gap(b)), base)}`}` },
  h('i', { class: 'cdl-at', 'aria-hidden': 'true' }), catChip(b.category, 'sm'), h('b', null, b.category), hid ? null : h('span', { class: 'num' }, says(b)), b.year && !hid ? h('i', { class: 'cdl-tick', 'aria-hidden': 'true', style: `--y:${scN(CDL.h - CDL.base + CDL.full * (1 - b.gone))}px` }, h('small', null, '今年')) : null));
  const draw = (i, at) => { const id = ids[i], glow = `<defs><radialGradient id="${id}"><stop stop-color="#FFD98A" stop-opacity="${pal.d ? .55 : .7}"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0"/></radialGradient></defs>`, pic = scSvg(CDL.w, CDL.h, glow + cdlDraw(pal, hue[i], at, kind(k.list[i]), id), ''); pic.setAttribute('aria-hidden', 'true'); pic.removeAttribute('role'); sticks[i].firstChild.replaceChildren(pic); };
  const row = h('div', { class: 'cdl-row', role: 'group', 'aria-label': '每一類預算是一根蠟燭' }, sticks), put = scRow(row, 'candle');
  const line = h('div', { class: 'cdl-line', 'aria-hidden': 'true', hidden: hid || !k.days || first === 0 }, h('span', null, `${k.day} 號`)), y = CDL.h - CDL.base + CDL.full * (1 - k.day / (k.days || 1)); line.style.setProperty('--y', `${scN(y)}px`);
  const el = scBox('pn-cdl', (box, W, H, P) => {
    const id = `cw${++scIds}`, table = 74, old = el.querySelector(':scope > svg'), pic = scSvg(W, H, `<defs>${scGrad(id, P.haze(0, P.d ? .5 : .75), P.haze(1, P.d ? .8 : .9))}${scGrad(id + 't', P.d ? P.area(2) : P.earth.road[0], P.d ? P.area(4) : P.earth.road[1])}</defs><rect width="${W}" height="${H}" fill="url(#${id})"/><rect y="${H - table}" width="${W}" height="${table}" fill="url(#${id}t)"/><rect y="${H - table}" width="${W}" height="3" fill="${P.light()}" opacity=".5"/>`, '');
    pic.setAttribute('aria-hidden', 'true'); if (old) old.replaceWith(pic); else el.prepend(pic); pal = P;
    for (const [q, v] of [['ink', P.ink], ['halo', P.halo], ['key', P.K], ['bad', P.bad], ['on', P.d ? scK(.18, .03, P.a[0]) : '#fff'], ['glass', P.light(P.d ? .16 : .6)]]) el.style.setProperty(`--cd-${q}`, v);
    k.list.forEach((b, i) => {                                            // (an entry was just recorded: it burns down from where it stood)
      const to = left(b), was = cdlWas[b.category]; cdlWas[b.category] = hid ? was : to; if (hid || was == null || Math.abs(was - to) < .004 || el.classList.contains('pn-calm')) { draw(i, to); return; }
      const t0 = performance.now(), f = (t) => { const q = scLim((t - t0) / 900, 0, 1), e = 1 - (1 - q) ** 3; if (!el.isConnected && q > 0) return; draw(i, was + (to - was) * e); if (q < 1) requestAnimationFrame(f); }; draw(i, was); requestAnimationFrame(f);
    });
    const b = sticks[at()]; put(b.offsetLeft, b.offsetWidth); edge();
  }); el.append(row, line, h('p', { class: 'cdl-say', hidden: hid || !k.days }, '虛線是今天該剩的高度'));
  const edge = () => { if (first > 0) line.style.right = `${Math.max(0, Math.round(row.clientWidth - (sticks[first].offsetLeft - row.scrollLeft) + 2))}px`; }; if (first > 0) row.addEventListener('scroll', edge, { passive: true });      // (this month's line stops where the year's begin)
  const at = () => k.list.findIndex((b) => b.category === S.cdlOn);
  const say = () => { const b = k.list[at()]; card.replaceChildren(k.row(b), h('div', { class: 'row-inline pn-acts' }, h('button', { class: 'btn sm', type: 'button', onclick: () => openQuickAdd({ type: 'expense', category: b.category }) }, '記一筆'), h('button', { class: 'btn sm', type: 'button', onclick: () => cdlSee(b.category, b.year) }, b.year ? '看今年的' : '看這個月的'), h('button', { class: 'btn sm', type: 'button', onclick: () => openBudget(b.category) }, '改預算'))); };
  const pick = (i) => { S.cdlOn = k.list[i].category; sticks.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i))); say(); const b = sticks[i]; if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2, behavior: el.classList.contains('pn-calm') ? 'auto' : 'smooth' }); };
  say(); return h('div', { class: 'pn-sec cdl-sec' }, el, card);
}
function cdlSee(name, year) {                                             // this month's entries of the category (this year's)
  if (year) { S.txf = { ...(S.txf || {}), ...TXF_CLEAR, category: name, from: `${year}-01-01`, to: `${year}-12-31`, limit: TX_PAGE, back: null }; location.hash = '#/transactions'; return; }
  const mo = ((S.st.summary || {}).month || {}).key || ymd(new Date()).slice(0, 7), last = new Date(+mo.slice(0, 4), +mo.slice(5, 7), 0).getDate();
  S.txf = { ...(S.txf || {}), ...TXF_CLEAR, category: name, from: `${mo}-01`, to: `${mo}-${String(last).padStart(2, '0')}`, limit: TX_PAGE, back: null }; location.hash = '#/transactions';
}
