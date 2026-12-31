/* 1.81.132 — 一年的三件事 and 年鑑 (使用者 2026-12-31 09:43 選的第 1、2 項).
   openYearPlan: up to three things for a year, taken from what the year before came to with one tap, or filled in as a sentence; app/yearplan.py keeps what was picked and works out how far it is.
   openYearbook: the year bound into one PDF — a cover, the special issue, the twelve front pages, the places gone to, the things saved for. Drawn on this device from what the app says already; nothing is sent.
   Read when it is first needed (LAZY_JS). */
'use strict';

const YP_KINDS = [['cap', '花費'], ['save', '存錢'], ['quiet', '沒花錢'], ['times', '次數'], ['own', '別的']];
const ypSame = (a, b) => a.k === b.k && (a.cat || '') === (b.cat || '') && (a.word || '') === (b.word || '');
// what the year before says about an idea, beside it
const ypWas = (x, was, c) => `${was.year} ${{ cap: () => `花了 ${num(Math.round(x.was), c)}`, save: () => (x.was < 0 ? `支出多 ${num(Math.round(-x.was), c)}` : `存下 ${num(Math.round(x.was), c)}`), quiet: () => `有 ${Math.round(x.was)} 天`, times: () => `有 ${Math.round(x.was)} 次` }[x.k]()}${was.part ? '（換算成一年）' : ''}`;

async function openYearPlan(year, after) {
  let p; try { p = await api('GET', `/api/year-plan?ideas=1${year ? `&year=${year}` : ''}`); } catch (e) { fail(e); return null; }
  let edit = null, changed = false; const box = h('div', { class: 'rows yp', style: 'padding:0;max-width:none' }), key = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  const send = async (what) => { const r = await api('POST', '/api/year-plan', { year: p.year, ...what }); p = { ...p, ...r }; changed = true; edit = null; paint(); };
  const go = (what) => send(what).catch(fail);
  const form = () => {                                                       // one thing as a sentence with blanks in it
    const m = edit, inp = (name, v, o = {}) => h('input', { name: `yp-${name}`, value: v == null ? '' : String(v), autocomplete: 'off', oninput: (e) => { m[name] = e.target.value; }, ...o }), n = (o) => inp('n', m.n, { class: 'amt yp-n', inputmode: 'decimal', 'aria-label': o });
    const cats = [...new Set([...((S.st.cat_info && S.st.cat_info.expense) || S.st.categories || []), ...(m.cat ? [m.cat] : [])])];
    const words = { cap: () => [h('select', { name: 'yp-cat', 'aria-label': '類別', onchange: (e) => { m.cat = e.target.value; } }, h('option', { value: '', selected: !m.cat }, '一整年全部'), cats.map((c) => h('option', { value: c, selected: c === m.cat }, c))), '不超過', n('金額')], save: () => ['存下', n('金額')], quiet: () => [n('幾天'), '天沒花錢'],
      times: () => [inp('word', m.word, { maxlength: 20, placeholder: '例如：手搖', 'aria-label': '備註或類別裡有的字' }), '不超過', n('幾次'), '次'], own: () => [inp('text', m.text, { maxlength: 30, class: 'yp-text', placeholder: '例如：帶爸媽出去玩一次', 'aria-label': '是什麼事' })] }[m.k]();
    return h('div', { class: 'yp-edit' }, m.id ? null : h('div', { class: 'seg', role: 'group', 'aria-label': '哪一種' }, YP_KINDS.map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(m.k === k), onclick: () => { m.k = k; paint(); } }, l))),
      h('div', { class: 'yp-line' }, words), h('p', { class: 'hint' }, { cap: '子類別也算在裡面。', save: '收入減掉支出。', quiet: '沒有任何支出的日子。', times: '備註或類別裡有這些字的支出，一筆算一次。', own: '做到的時候自己打勾。' }[m.k]),
      h('div', { class: 'row-inline' }, h('button', { type: 'button', class: 'btn sm primary', onclick: () => go({ put: [{ ...m, id: m.id || key() }] }) }, m.id ? '改好了' : '掛上去'), h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { edit = null; paint(); } }, '取消')));
  };
  const paint = () => {
    none.hidden = !!p.items.length || p.off || !p.ask; const full = p.items.length >= 3, ideas = (p.ideas || []).filter((x) => !p.items.some((i) => ypSame(i, x))), past = p.upto >= `${p.year}-12-31` && p.year < new Date().getFullYear();
    const act = (i) => h('span', { class: 'yp-acts' }, i.k === 'own' ? h('label', { class: 'tally-toggle' }, h('input', { type: 'checkbox', checked: !!i.done, onchange: (e) => go({ put: [{ ...i, done: e.target.checked ? ymd(new Date()) : '' }] }) }), h('span', null, '做到了')) : null,
      past ? null : h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': `改「${planTitle(i, p.currency)}」`, onclick: () => { edit = { ...i }; paint(); const f = box.querySelector('.yp-edit input:not([type=checkbox])'); if (f && !onTouch()) f.focus(); } }, '改'), past ? null : h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': `拿掉「${planTitle(i, p.currency)}」`, onclick: () => go({ drop: [i.id] }) }, '拿掉'));
    box.replaceChildren(...[(p.years || []).length > 1 ? h('div', { class: 'seg', role: 'group', 'aria-label': '哪一年' }, p.years.map((y) => h('button', { type: 'button', 'aria-pressed': String(y === p.year), onclick: async () => { try { p = await api('GET', `/api/year-plan?ideas=1&year=${y}`); edit = null; title(); paint(); } catch (e) { fail(e); } } }, String(y)))) : null,
      p.items.length ? planRows(p, act) : past ? h('p', { class: 'hint' }, `${p.year} 年沒有寫。`) : h('p', { class: 'hint', style: 'margin:0' }, `最多三件。掛在總覽房間的月曆旁邊，每個月的月報最後會寫照這個速度年底是多少（從一月底開始）。不會通知，也不會催。`),
      edit ? form() : null,
      !edit && !full && !past && ideas.length ? h('div', { class: 'yp-ideas' }, h('h3', null, `照 ${p.was.year} 年的帳`), ideas.map((x) => h('button', { type: 'button', class: 'yp-idea', onclick: () => go({ put: [{ k: x.k, cat: x.cat, word: x.word, n: x.n, id: key() }] }) }, h('i', { 'aria-hidden': 'true' }, '＋'), h('b', null, planTitle(x, p.currency)), h('small', { class: 'num' }, ypWas(x, p.was, p.currency))))) : null,
      !edit && !full && !past ? h('button', { type: 'button', class: 'btn sm', onclick: () => { edit = { k: ideas.length ? 'own' : 'cap', n: '' }; paint(); } }, '自己寫一件') : null, !edit && full && !past ? h('p', { class: 'hint', style: 'margin:0' }, '三件滿了。要換的話，先拿掉一件。') : null].filter(Boolean));
  };
  const title = () => { const t = `${p.year} 的三件事`; if (dlg) { dlg.querySelector('.dlg-head h3').textContent = t; dlg.setAttribute('aria-label', t); } return t; };
  const none = h('button', { type: 'button', class: 'btn ghost', style: 'margin-right:auto', onclick: async () => { try { await send({ off: true }); dlg.close(); } catch (e) { fail(e); } } }, `${p.year} 不用`);
  let dlg = null; paint();
  dlg = openDialog({ title: title(), body: box, extraFoot: none });
  dlg.addEventListener('close', () => { if (changed) Promise.resolve(after ? after() : afterChange()).catch(fail); });
  return dlg;
}

// ------------------------------------------------------------------ 年鑑
// 1.81.132 (第 2 項): the year bound into one PDF. A4 pages of 1080 × 1528, each made into a JPEG as soon as it is drawn (a phone could not hold twenty big canvases at once); the figures are only in it when they are asked for
const YB = { W: 1080, H: 1528, M: 72, paper: '#f7f2e6', ink: '#1d1a16', soft: '#6f6757', red: '#a5332c' };
const ybImg = async (svg) => { const im = new Image(); im.src = `data:image/svg+xml,${encodeURIComponent(svg)}`; try { await im.decode(); } catch { return null; } return im; };
const ybMd = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
// d = { year, months: [/api/review of each], special: /api/reports/year, trips, won, plan }, o = { title, sums }; step(pages so far) -> false stops it
async function ybPages(d, o, step) {
  const { W, H, M, paper, ink, soft, red } = YB, IN = W - M * 2, font = getComputedStyle(document.body).fontFamily, serif = `"Songti TC","Noto Serif TC","Source Han Serif TC",${font}`, out = []; let c, g, y = 0;
  const all = 1 + (d.special ? 1 : 0) + d.months.length, sheet = () => { c = document.createElement('canvas'); c.width = W; c.height = H; g = c.getContext('2d'); g.fillStyle = paper; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic'; y = M; };
  const T = (s, x, at, size, { w = 400, f = ink, a = 'left', max = 0, fam = font } = {}) => { g.font = `${w} ${size}px ${fam}`; g.fillStyle = f; g.textAlign = a; let t = String(s); if (max) while (t.length > 1 && g.measureText(t).width > max) t = `${t.slice(0, -2)}…`; g.fillText(t, x, at); };
  const wrap = (s, w, size, most, wt = 400, fam = font) => { g.font = `${wt} ${size}px ${fam}`; const L = ['']; for (const ch of String(s)) { if (L[L.length - 1] && g.measureText(L[L.length - 1] + ch).width > w && !'，。、：」）！？%'.includes(ch)) { if (L.length === most) { L[most - 1] = `${L[most - 1].slice(0, -1)}…`; break; } L.push(''); } L[L.length - 1] += ch; } return L; };
  const rule = (at, k) => { g.fillStyle = ink; g.fillRect(M, at, IN, k); }, cover = (im, x, at, w, h2) => { const k = Math.max(w / im.naturalWidth, h2 / im.naturalHeight); g.save(); g.beginPath(); g.rect(x, at, w, h2); g.clip(); g.drawImage(im, x + (w - im.naturalWidth * k) / 2, at + (h2 - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k); g.restore(); };
  const keep = async (from = c) => { if (out.length) { const q = from.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.font = `400 22px ${font}`; q.fillStyle = soft; q.textAlign = 'center'; q.textBaseline = 'alphabetic'; q.fillText(String(out.length + 1), W / 2, H - 26); }
    const blob = await new Promise((ok) => from.toBlob(ok, 'image/jpeg', .88)); out.push({ blob, width: from.width, height: from.height, url: URL.createObjectURL(blob) }); from.width = from.height = 0; await new Promise((ok) => setTimeout(ok)); return step(out) !== false; };
  const title = (words) => { T(words, M, y + 52, 56, { w: 900, fam: serif }); y += 78; rule(y, 5); y += 36; };
  // the cover: the year, and what the headline of every month was
  sheet(); g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(34, 34, W - 68, H - 68); g.lineWidth = 1.5; g.strokeRect(44, 44, W - 88, H - 88); T('T A L L O M I', W / 2, 118, 26, { a: 'center', f: soft, w: 600 }); T(d.year, W / 2, 344, 250, { a: 'center', w: 900, fam: serif }); T(o.title, W / 2, 424, 50, { a: 'center', w: 700, fam: serif, max: IN }); g.fillStyle = red; g.fillRect(W / 2 - 60, 456, 120, 6);
  const news = d.months.map((r) => ppNews(r, true)), rows = Math.ceil(d.months.length / 2), rh = Math.min(140, 820 / Math.max(1, rows)), cw = (IN - 44) / 2;
  for (let i = 0; i < d.months.length; i++) { const x = M + Math.floor(i / rows) * (cw + 44), at = 520 + (i % rows) * rh, im = await ybImg(paperArt(news[i].lead.pic || '', paper)); if (im) cover(im, x, at, 138, 92); g.strokeStyle = ink; g.lineWidth = 2; g.strokeRect(x, at, 138, 92); T(`${+d.months[i].month.slice(5)} 月`, x + 158, at + 24, 24, { f: red, w: 700 }); wrap(news[i].lead.head, cw - 160, 27, 2, 700, serif).forEach((l, k) => T(l, x + 158, at + 58 + k * 33, 27, { w: 700, fam: serif })); }
  const sp = d.special, facts = [sp ? `記了 ${sp.entries.toLocaleString('zh-TW')} 筆` : '', sp && sp.free_days ? `${sp.free_days} 天沒花錢` : '', d.trips.length ? `去了 ${d.trips.length} 個地方` : '', d.won.length ? `存到 ${d.won.length} 樣東西` : ''].filter(Boolean).join('　・　'); T(facts, W / 2, H - 92, 28, { a: 'center', f: soft, max: IN });
  if (!await keep()) return out;
  // under a front page that leaves room (they are short without their figures): which days cost most, darker for more, and where it went
  const strip = (r, at, A) => {                                              // (A: the margin of the page above it)
    const ym = r.month, y0 = +ym.slice(0, 4), m0 = +ym.slice(5) - 1, n = new Date(y0, m0 + 1, 0).getDate(), lead = (new Date(y0, m0, 1).getDay() + 6) % 7, half = (W - A * 2 - 60) / 2, cw3 = half / 7; g.fillStyle = ink; g.fillRect(A, at, W - A * 2, 2); T('哪幾天花得多', A, at + 40, 24, { w: 700 }); T('花在哪裡', A + half + 60, at + 40, 24, { w: 700 });
    [...'一二三四五六日'].forEach((t, i) => T(t, A + cw3 * (i + .5), at + 74, 18, { a: 'center', f: soft }));
    for (let i = 1; i <= n; i++) { const k = lead + i - 1, x = A + cw3 * (k % 7), q = at + 86 + Math.floor(k / 7) * 41, lv = (d.days || {})[`${ym}-${pad(i)}`] || 0; if (lv) { g.globalAlpha = [0, .12, .3, .55, .85][lv]; g.fillStyle = ink; g.fillRect(x + 2, q, cw3 - 4, 37); g.globalAlpha = 1; } T(i, x + cw3 / 2, q + 26, 19, { a: 'center', f: lv > 2 ? '#fff' : lv ? ink : soft }); }
    const top = (r.top || []).slice(0, 5), most = Math.max(...top.map((t) => t.share), .01); top.forEach((t, i) => { const x = A + half + 60, q = at + 66 + i * 54; T(t.category, x, q + 22, 24, { max: half - 190 }); T(`${o.sums ? `${num(t.total, r.base, false, true)}　` : ''}${Math.round(t.share * 100)}%`, x + half, q + 22, 24, { a: 'right', f: soft }); g.fillStyle = ink; g.globalAlpha = .75; g.fillRect(x, q + 31, half * t.share / most, 9); g.globalAlpha = 1; });
  };
  // the special issue and the front pages, each on its own sheet
  for (const r of [d.special, ...d.months].filter(Boolean)) { const { c: p } = await paperCanvas(r, !o.sums, !o.sums, paper), k0 = (H - 60) / p.height, k1 = (H - 440) / p.height, both = !!r.month && k1 >= .82, k = Math.min(1, both ? k1 : k0), end = p.height * k; sheet(); g.drawImage(p, (W - W * k) / 2, 0, W * k, end); p.width = p.height = 0; if (both) strip(r, H - 420, (W - W * k) / 2 + 64 * k); if (!await keep()) return out; }
  // the places, two postcards a sheet
  for (let i = 0; i < d.trips.length; i++) { if (i % 2 === 0) { sheet(); title(i ? '去過的地方（續）' : '去過的地方'); } const card = await pcCard(d.trips[i]); card.o.sums = !!o.sums; card.paint(); const w = 888, h2 = w * card.c.height / card.c.width; g.save(); g.shadowColor = 'rgba(40,40,70,.28)'; g.shadowBlur = 18; g.shadowOffsetY = 6; g.drawImage(card.c, (W - w) / 2, y, w, h2); g.restore(); y += h2 + 48; card.c.width = card.c.height = 0; if ((i % 2 || i === d.trips.length - 1) && !await keep()) return out; }
  // the three things and what was saved for, one under the other
  const items = d.plan ? d.plan.items : []; if (!items.length && !d.won.length) return out; sheet();
  if (items.length) {
    title(`${d.year} 的三件事`); const cash = (i) => i.k === 'cap' || i.k === 'save';
    for (const i of items) { const bare = !o.sums && cash(i), words = bare ? (i.k === 'save' ? '存錢' : `${i.cat || '一整年'}少花一點`) : planTitle(i, d.plan.currency), pct = Math.round(Math.max(0, i.v / i.n) * 100), say = bare ? `${i.k === 'save' ? `存到想的 ${pct}%` : pct > 100 ? `比想的多 ${pct - 100}%` : `用了想的 ${pct}%`}${i.state === 'done' ? '，做到了' : ''}` : planSay(i, d.plan) || '還沒做到';
      T(words, M, y + 38, 38, { w: 700, fam: serif, max: IN - 60 }); T(say, M, y + 84, 28, { f: soft, max: IN }); if (i.state === 'done') T('✓', W - M, y + 44, 48, { a: 'right', f: '#2f7d55', w: 700 }); y += 132; } y += 30;
  }
  if (d.won.length) {
    title('存到的東西'); const cw2 = 420, ch = 408, gap = (IN - cw2 * 2);
    for (let i = 0; i < d.won.length; i++) { if (i % 2 === 0 && y + ch > H - 50) { if (!await keep()) return out; sheet(); title('存到的東西（續）'); }
      const it = d.won[i], x = M + (i % 2) * (cw2 + gap), im = await ybImg(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="640" viewBox="0 0 100 80">${rmGoalPic(it)}</svg>`); g.save(); g.translate(x + cw2 / 2, y + ch / 2); g.rotate((i % 2 ? 1 : -1) * .014); g.shadowColor = 'rgba(40,40,70,.25)'; g.shadowBlur = 14; g.shadowOffsetY = 5; g.fillStyle = '#fff'; g.fillRect(-cw2 / 2, -ch / 2, cw2, ch - 16); g.shadowColor = 'transparent';
      if (im) cover(im, -cw2 / 2 + 16, -ch / 2 + 16, cw2 - 32, 290); T(it.name, -cw2 / 2 + 18, ch / 2 - 54, 30, { w: 700, max: cw2 - 150 }); if (it.day) T(`${ybMd(it.day)} ${it.bought ? '買到了' : '存到'}`, cw2 / 2 - 18, ch / 2 - 54, 24, { a: 'right', f: soft }); g.restore(); if (i % 2 || i === d.won.length - 1) y += ch + 12; }
  }
  await keep(); return out;
}

async function openYearbook(year) {
  if (!(window.CSS && CSS.supports('color', 'oklch(.5 .1 200)'))) { toast('這個瀏覽器太舊，畫不出來'); return null; }
  let d; try {
    for (const f of ['app-scenes.js', 'app-views.js', 'app-toys.js', 'app-play.js', 'app-claim.js']) await needScript(f);
    const now = thisYm(), upto = `${year}-12` > now ? now : `${year}-12`, [rev, more] = await Promise.all([api('GET', `/api/reviews?upto=${upto}&n=12&years=1`), api('GET', `/api/yearbook?year=${year}`)]), days = (() => { try { return JSON.parse(lsGet('pw_goal_day') || '{}') || {}; } catch { return {}; } })();
    d = { ...more, months: rev.items.filter((r) => r.month.slice(0, 4) === String(year)).sort((a, b) => (a.month < b.month ? -1 : 1)), special: (rev.years || []).find((r) => r.year === +year) || null, won: more.won.map((x) => ({ ...x, day: x.day || days[x.id] || '' })).filter((x) => x.day.slice(0, 4) === String(year)).sort((a, b) => (a.day < b.day ? -1 : 1)) };
  } catch (e) { fail(e); return null; }
  if (!d.months.length) { toast(`${year} 年的紀錄還不夠做成一本`); return null; }
  const o = { title: '年鑑', sums: false }, row = h('div', { class: 'yb-row no-page-swipe', role: 'group', 'aria-label': '每一頁的樣子' }), say = h('p', { class: 'hint', role: 'status', style: 'margin:0' }); let run = 0, pages = [], busy = null, soon = 0;
  const free = () => { pages.forEach((p) => URL.revokeObjectURL(p.url)); pages = []; }, sheets = 1 + (d.special ? 1 : 0) + d.months.length + Math.ceil(d.trips.length / 2) + (d.plan || d.won.length ? 1 : 0);
  const make = () => { const me = ++run; free(); row.replaceChildren(); row.scrollLeft = 0; say.textContent = '正在畫封面…';
    busy = ybPages(d, { ...o, title: o.title.trim() || '年鑑' }, (out) => { if (me !== run) return false; const p = out[out.length - 1]; row.append(h('img', { src: p.url, alt: `第 ${out.length} 頁`, width: 170, height: 241 })); say.textContent = `畫好 ${out.length} 頁，大約 ${Math.max(sheets, out.length)} 頁…`; return true; }).then((out) => { if (me !== run) { out.forEach((p) => URL.revokeObjectURL(p.url)); return; } pages = out; say.textContent = `一共 ${out.length} 頁，A4。左右滑可以先看。`; });
    busy.catch((e) => { if (me === run) { say.textContent = '畫不出來。'; fail(e); } }); return busy; };
  const again = () => { clearTimeout(soon); soon = setTimeout(make, 600); };
  const dlg = openDialog({ title: `${year} 年鑑`, wide: true, body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('p', { class: 'hint', style: 'margin:0' }, ['封面、', d.special ? '年度特刊、' : '', `${d.months.length} 個月的頭版`, d.trips.length ? `、去過的 ${d.trips.length} 個地方` : '', d.plan ? '、三件事' : '', d.won.length ? '、存到的東西' : '', '，裝成一份 PDF。在這台裝置上做，不會傳出去。'].join('')),
    h('div', { class: 'yb-set' }, h('label', { class: 'field' }, h('span', null, '封面的字'), h('input', { name: 'yb-title', maxlength: 16, autocomplete: 'off', value: o.title, oninput: (e) => { o.title = e.target.value; again(); } })), h('label', { class: 'tally-toggle' }, h('input', { type: 'checkbox', name: 'yb-sums', disabled: isHidden(), onchange: (e) => { o.sums = e.target.checked; make(); } }), h('span', null, isHidden() ? '把金額也寫進去（金額現在是藏起來的，先打開才能選）' : '把金額也寫進去'))), row, say),
  cancelLabel: '關閉', primary: { label: '存成 PDF', run: async () => { clearTimeout(soon); if (soon && !pages.length) await busy; await busy; return claimOut([new File([await claimPdf(pages)], `Tallomi_${year}年鑑.pdf`, { type: 'application/pdf' })], `${year} 年鑑`); } } });
  dlg.addEventListener('close', () => { run++; clearTimeout(soon); setTimeout(free, 4000); }); make().catch(() => {}); return dlg;
}
