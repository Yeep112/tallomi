// 1.81.111 四頁的另一種樣子（使用者 2026-12-26 19:21「剩下還沒有做創新的介面也都做幾個」、22:03「更多創新 更美觀一些」、22:07「要注意跟背景圖之間的配色」）:
// 月曆「山路」, 投資「氣球」, 換匯「瓶子」, 分類「櫥窗街」. Read only when one of them is chosen (needScript, LAZY_JS).
// Each is one picture at the top of its page; everything the page had stays under it (its lists, forms and buttons), and the picture works the page's own controls. Nothing new is asked
// for or stored, so they work offline and in the phone's own version.
// The colours: what covers much room (hills, water, houses) takes the tone of the background picture and lets it show through; what matters (the chosen day, the levels, the buttons)
// takes the interface colour; a category or a stock keeps its own hue, a fifth of the way to the picture's. With hidden amounts nothing drawn tells how much.

// ------------------------------------------------------------------ colour
const scDot = document.createElement('canvas'); scDot.width = scDot.height = 1;
function scLch(css) {                                                     // any CSS colour -> [lightness, chroma, hue] (OKLCH)
  const g = scDot.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, 1, 1); g.fillStyle = '#888'; g.fillStyle = css; g.fillRect(0, 0, 1, 1);
  const [r, q, b] = [...g.getImageData(0, 0, 1, 1).data].map((v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  const l = Math.cbrt(.4122214708 * r + .5363325363 * q + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * q + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * q + .6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) / Math.PI * 180 + 360) % 360];
}
const scLim = (v, a, b) => Math.max(a, Math.min(b, v)), scN = (v) => +v.toFixed(1), scK = (L, C, H, a = 1) => `oklch(${+L.toFixed(3)} ${+C.toFixed(4)} ${scN(H)}${a < 1 ? ` / ${a}` : ''})`;
// the background picture's average colour (measured once for each picture, on this device); each page may have a picture of its own, which arrives a moment after the page
const scTones = new Map(), scAgain = () => document.querySelectorAll('#view .pn').forEach((e) => e.scDraw && e.scDraw());
function scTone() {
  const img = document.documentElement.dataset.art === 'background' && document.querySelector('#skin-art img.main-img'); if (!img) return '';
  if (!img.scSeen) { img.scSeen = true; img.addEventListener('load', scAgain); }
  const k = img.currentSrc || img.src; if (scTones.has(k)) return scTones.get(k);
  if (!k || !img.complete || !img.naturalWidth) return '';
  try {
    const c = document.createElement('canvas'), n = 24; c.width = c.height = n; const g = c.getContext('2d'); g.drawImage(img, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data, s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) s[j] += d[i + j];
    scTones.set(k, `rgb(${s.map((v) => Math.round(v / n / n)).join(',')})`);
  } catch { scTones.set(k, ''); }
  return scTones.get(k);
}
function scPal() {
  const de = document.documentElement, cs = getComputedStyle(de), of = (v, or) => scLch(cs.getPropertyValue(v).trim() || or), d = de.dataset.dark === '1';
  const key = of(de.dataset.gloss && cs.getPropertyValue('--gloss-c').trim() ? '--gloss-c' : '--primary', '#364D63'), pic = scTone(), paper = pic ? scLch(pic) : of('--paper', '#F4F1EA');
  const a = [key[2], key[1] < .02 ? .035 : scLim(key[1], .06, .13)], n = [paper[1] < .008 ? a[0] : paper[2], scLim(paper[1], d ? .032 : .012, .075)], Ls = d ? [.62, .5, .4, .31, .24, .18, .13] : [.93, .86, .77, .67, .56, .45, .34];
  return { d, a, n, area: (i, al = 1) => scK(Ls[i], n[1] * (i > 1 ? 1.15 : .8), n[0], al), key: (L, al = 1) => scK(L, a[1], a[0], al), light: (al = 1) => scK(.985, .012, n[0], al),
    sea: (i, al = 1) => scK((d ? [.5, .36, .24] : [.84, .68, .5])[i], a[1] * (d ? .62 : [.5, .75, .85][i]), a[0], al), haze: (i, al = 1) => scK((d ? [.6, .48, .36] : [.95, .9, .83])[i], d ? .045 : .03 + i * .008, a[0], al),
    own: (h, L = d ? .72 : .68, c = .085, al = 1) => { const x = ((n[0] - h + 540) % 360) - 180; return scK(L, c, h + x * .22, al); },
    ink: d ? scK(.96, .015, n[0]) : scK(.27, .03, n[0]), soft: d ? scK(.85, .02, n[0]) : scK(.4, .03, n[0]), halo: d ? scK(.16, .04, n[0], .75) : scK(.99, .01, n[0], .82), K: d ? scK(.8, a[1], a[0]) : scK(.47, a[1], a[0]), bad: scK(d ? .74 : .52, .15, 24), lamp: scK(.94, .07, 85) };
}
// ------------------------------------------------------------------ drawing
// (half an emoji or a control character would stop a drawing from being read)
const scEsc = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f\ud800-\udfff\ufffe\uffff]/gu, ' ').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), scRnd = (s) => { const x = Math.sin(s * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
let scIds = 0;
const scGrad = (id, a, b) => `<linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const scText = (P, x, y, size, t, o = {}) => `<text x="${scN(x)}" y="${scN(y)}" font-size="${size}" text-anchor="${o.a || 'start'}" fill="${o.f || P.ink}" stroke="${o.h || P.halo}" stroke-width="${o.w == null ? 4 : o.w}" stroke-linejoin="round" paint-order="stroke">${scEsc(t)}</text>`;
function scSmooth(pts) {                                                  // a curve through the points that never goes past them
  const n = pts.length, s = []; if (n < 2) return pts.map((p) => p.map(scN).join(',')).join('');
  for (let i = 0; i < n - 1; i++) s.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  const m = pts.map((_, i) => (i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : 2 * s[i - 1] * s[i] / (s[i - 1] + s[i])));
  let o = `${scN(pts[0][0])},${scN(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) { const t = (pts[i + 1][0] - pts[i][0]) / 3; o += `C${scN(pts[i][0] + t)},${scN(pts[i][1] + m[i] * t)} ${scN(pts[i + 1][0] - t)},${scN(pts[i + 1][1] - m[i + 1] * t)} ${scN(pts[i + 1][0])},${scN(pts[i + 1][1])}`; }
  return o;
}
// (read as a drawing, not as a page: nothing in it can run)
const scPart = (svg) => document.importNode(new DOMParser().parseFromString(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 'image/svg+xml').documentElement, true);
const scSvg = (W, H, inner, label) => scPart(`<svg viewBox="0 0 ${W} ${H}" class="pn-svg" role="img" aria-label="${scEsc(label)}">${inner}</svg>`);
const scSince = (s) => -scN(performance.now() / 1000 % s);                 // (a drawing made again goes on moving from where it was)
// one picture: drawn again when its width changes; what moves by itself rests while it is off the screen
function scBox(cls, draw) {
  const el = h('div', { class: `pn no-page-swipe ${cls}${typeof skinCalm === 'function' && skinCalm() ? ' pn-calm' : ''}` }); let w = 0;
  el.scDraw = () => { const W = Math.round(el.clientWidth), H = Math.round(el.clientHeight); if (W && H) { w = W; draw(el, W, H, scPal()); } };
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (el.clientWidth && Math.abs(el.clientWidth - w) > 2) el.scDraw(); }).observe(el); else requestAnimationFrame(el.scDraw);
  if (typeof IntersectionObserver === 'function') new IntersectionObserver((es) => el.classList.toggle('pn-rest', !es[es.length - 1].isIntersecting)).observe(el);
  return el;
}
function scDrag(el, on, move, done) {                                     // a sideways drag (or a tap); up and down still scrolls the page
  let live = false;
  el.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || !on(e)) return; live = true; try { el.setPointerCapture(e.pointerId); } catch { /* an old browser */ } move(e); });
  el.addEventListener('pointermove', (e) => { if (live) move(e); });
  for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, () => { if (live) { live = false; done(k === 'pointerup'); } });
}
const scAt = (e, el) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

// ------------------------------------------------------------------ 月曆：山路和月亮
// The path is this month's money: what came in less what went out, day by day (what the calendar already shows); after today, what is known to be coming. The moon is that night's own.
const scMoonAge = (t) => ((t / 864e5 + 2440587.5 - 2451550.1) / 29.530588853 % 1 + 1) % 1, scMoonName = (a) => (a < .03 || a > .97 ? '新月' : a < .22 ? '眉月' : a < .28 ? '上弦月' : a < .47 ? '盈凸月' : a < .53 ? '滿月' : a < .72 ? '虧凸月' : a < .78 ? '下弦月' : '殘月');
function scMoon(P, a, r) {
  const w = a > .5, p = w ? 1 - a : a, rx = Math.abs(Math.cos(2 * Math.PI * p)) * r;
  return `<circle r="${r + 2.5}" fill="${P.light()}" opacity="${P.d ? 0 : .9}"/><g transform="rotate(-18)${w ? ' scale(-1,1)' : ''}"><circle r="${r}" fill="${P.d ? P.area(1, .45) : P.area(2, .55)}"/><path d="M0,${-r}A${r},${r} 0 0 1 0,${r}A${scN(rx)},${r} 0 0 ${p < .25 ? 0 : 1} 0,${-r}Z" fill="${P.lamp}"/>${p > .3 ? `<g fill="${scK(.86, .06, 85, .8)}"><circle cx="${scN(r * .4)}" cy="${scN(-r * .3)}" r="${scN(r * .17)}"/><circle cx="${scN(r * .5)}" cy="${scN(r * .3)}" r="${scN(r * .12)}"/></g>` : ''}</g>`;
}
// d = { y, m, days: {iso: {income, expense, net}}, ups: {iso: [..]}, evs: {iso: [..]}, today, sel, base, pick(iso) }
function sceneHill(d) {
  const N = new Date(d.y, d.m, 0).getDate(), iso = (n) => `${d.y}-${String(d.m).padStart(2, '0')}-${String(n).padStart(2, '0')}`, hid = isHidden(), ym = iso(1).slice(0, 7), now = d.today.slice(0, 7) === ym ? +d.today.slice(8) : d.today.slice(0, 7) > ym ? N : 0;
  const upSum = (u) => u.reduce((s, x) => s + (x.base_amount == null || x.type === 'transfer' ? 0 : x.type === 'income' ? x.base_amount : -x.base_amount), 0), sum = []; let v = 0, top = null; const bills = [];
  for (let n = 1; n <= N; n++) {
    const g = d.days[iso(n)], up = n > now ? upSum(d.ups[iso(n)] || []) : 0; v += (g ? g.net : 0) + up; sum.push(v);
    if (g && g.income > 0 && (!top || g.income > top[1])) top = [n, g.income]; if (up < 0) bills.push([n, up]);
  }
  const signs = bills.sort((a, b) => a[1] - b[1]).slice(0, 4).map((b) => b[0]), most = Math.max(1, ...Object.values(d.days).filter((g) => g.key.slice(0, 7) === ym).map((g) => g.expense || 0));
  let day = d.sel && d.sel.slice(0, 7) === ym ? +d.sel.slice(8) : now || 1;
  const id = `sh${++scIds}`, wd = '日一二三四五六';
  const el = scBox('pn-hill', (box, W, H, P) => {
    const lo = Math.min(...sum), hi = Math.max(...sum), span = hi - lo || 1, X = (n) => 16 + (n - 1) / (N - 1) * (W - 32), y0 = H * .47, y1 = H - 84, Y = (i) => (hid || hi === lo ? H * .62 + Math.sin(i / 4.5) * H * .05 : y1 - (sum[i] - lo) / span * (y1 - y0)), pts = sum.map((_, i) => [X(i + 1), Y(i)]);
    const ridge = scSmooth(pts), x = X(day), y = pts[day - 1][1], a = scMoonAge(Date.UTC(d.y, d.m - 1, day, 12)), mx = W * .56 + (day - 1) / (N - 1) * (W * .44 - 50), my = H * .25 - Math.sin((day - 1) / (N - 1) * Math.PI) * H * .08;
    const far = (s, at, amp) => { const p = []; for (let i = 0; i <= 12; i++) p.push([i / 12 * W, H * at - Math.abs(Math.sin(i * 1.37 + s)) * amp - scRnd(i + s) * amp * .45]); return `M0,${H}L${scSmooth(p)}L${W},${H}Z`; };
    let trees = ''; for (let i = 0; i < (W > 700 ? 54 : 30); i++) {
      const at = 1 + scRnd(i + 9) * (N - 1.01), k = Math.floor(at) - 1, ty = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * (at - 1 - k), room = H - 58 - ty; if (room < 26) continue;
      const by = ty + 16 + scRnd(i + 50) * (room - 10), s = (9 + scRnd(i + 80) * 13) * (.7 + by / H * .6);
      trees += `<path d="M${scN(X(at))},${scN(by - s)}l${scN(s * .36)},${scN(s * .62)}h${scN(-s * .14)}l${scN(s * .2)},${scN(s * .38)}h${scN(-s * .84)}l${scN(s * .2)},${scN(-s * .38)}h${scN(-s * .14)}z" fill="${i % 3 ? P.area(5, .6) : P.area(6, .5)}"/>`;
    }
    let stars = ''; for (let n = 1; n <= N; n++) { const g = d.days[iso(n)]; if (!g || !(g.expense > 0)) continue; const s = (hid ? .8 : .5 + Math.sqrt(g.expense / most)) * (n === day ? 1.9 : 1); stars += `<path transform="translate(${scN(18 + scRnd(n) * (W - 36))},${scN(20 + scRnd(n + 30) * H * .3)}) scale(${scN(s)})" d="M0,-5Q.8,-.8 5,0Q.8,.8 0,5Q-.8,.8 -5,0Q-.8,-.8 0,-5Z" fill="${n === day ? P.lamp : P.light(.9)}"/>`; }
    const g = d.days[iso(day)], when = `${d.m}/${day} 週${wd[new Date(d.y, d.m - 1, day).getDay()]}`, past = pts.slice(0, Math.max(1, now)), next = pts.slice(Math.max(0, now - 1)), hat = P.key(P.d ? .62 : .36), dark = P.area(6);
    const inner = `<defs>${scGrad(id + 'm', P.light(0), P.d ? P.area(2, .5) : P.light(.55))}${scGrad(id + '1', P.haze(0, .8), P.haze(0, .2))}${scGrad(id + '2', P.haze(1, .92), P.haze(0, .5))}${scGrad(id + '3', P.haze(2, .95), P.haze(1, .7))}${scGrad(id + 'n', P.area(2), P.area(P.d ? 5 : 4))}<radialGradient id="${id}g"><stop stop-color="${scK(.97, .06, 88, .75)}"/><stop offset=".35" stop-color="${scK(.97, .05, 88, .28)}"/><stop offset="1" stop-color="${scK(.97, .04, 88, 0)}"/></radialGradient><clipPath id="${id}c"><path d="M0,${H}L0,${scN(pts[0][1])}L${ridge}L${W},${scN(pts[N - 1][1])}V${H}Z"/></clipPath></defs>
<rect width="${W}" height="${H}" fill="url(#${id}m)"/>${stars}<circle cx="${scN(mx)}" cy="${scN(my)}" r="84" fill="url(#${id}g)"/><g transform="translate(${scN(mx)},${scN(my)})">${scMoon(P, a, 25)}</g>
<path d="${far(1.2, .62, 60)}" fill="url(#${id}1)"/><path d="${far(4.1, .72, 66)}" fill="url(#${id}2)"/><path d="${far(7.7, .84, 60)}" fill="url(#${id}3)"/>
<g clip-path="url(#${id}c)"><rect width="${W}" height="${H}" fill="url(#${id}n)"/><path d="M0,${scN(pts[0][1] + 22)}L${scSmooth(pts.map(([p, q], i) => [p, q + 22 + scRnd(i) * 16]))}L${W},${H}H0Z" fill="${P.area(5, .35)}"/>${trees}</g>
${now > 1 ? `<path d="M${scSmooth(past)}" fill="none" stroke="${P.light()}" stroke-width="4" stroke-linecap="round"/>` : ''}${next.length > 1 ? `<path d="M${scSmooth(next)}" fill="none" stroke="${P.light()}" stroke-width="3.5" stroke-linecap="round" stroke-dasharray=".1 9"/>` : ''}
${signs.filter((n) => Math.abs(n - day) > 1).map((n) => `<g transform="translate(${scN(X(n))},${scN(pts[n - 1][1])})"><path d="M0,0v-20" stroke="${dark}" stroke-width="2.5"/><path d="M-9,-20h18l5,-5.5 -5,-5.5h-18z" fill="${P.light()}" stroke="${dark}" stroke-width="1.5"/></g>`).join('')}
${Object.keys(d.evs).filter((k) => k.slice(0, 7) === ym && Math.abs(+k.slice(8) - day) > 1).slice(0, 12).map((k) => { const n = +k.slice(8); return `<g transform="translate(${scN(X(n))},${scN(pts[n - 1][1] + 1)})"><path d="M-10,0L0,-15 10,0z" fill="${P.key(P.d ? .74 : .66)}" stroke="${P.light()}" stroke-width="1.6" stroke-linejoin="round"/><path d="M-3.5,0L0,-8 3.5,0z" fill="${P.lamp}"/></g>`; }).join('')}
${top && !hid ? `<g transform="translate(${scN(X(top[0]))},${scN(pts[top[0] - 1][1])})"><path d="M0,0v-32" stroke="${dark}" stroke-width="2.5"/><path d="M0,-32q9,-6 18,0t9,0v13q-9,6 -18,0t-9,0z" fill="${P.key(P.d ? .8 : .62)}"/></g>` : ''}
<g class="pn-walk" transform="translate(${scN(x)},${scN(y)})"><circle cy="-14" r="34" fill="url(#${id}g)"/><ellipse cy="1" rx="11" ry="3.5" fill="${P.area(6, .5)}"/><path d="M-9,0q-1,-20 9,-21q10,1 9,21z" fill="${P.K}"/><path d="M0,-21q10,1 9,21h-5q1,-14 -4,-21z" fill="${P.area(6, .3)}"/><circle cy="-26" r="7.5" fill="${P.light()}"/><path d="M-9,-28q9,-13 18,0q-9,-4 -18,0z" fill="${hat}"/><path d="M8,-12h8" stroke="${dark}" stroke-width="2"/><rect x="13" y="-13" width="7" height="10" rx="3" fill="${P.lamp}" stroke="${dark}" stroke-width="1.2"/></g>
${scText(P, 18, 36, 16, `${when}・${scMoonName(a)}`)}${scText(P, 18, 72, 30, g && g.expense ? num(g.expense, d.base) : day > now ? '還沒到' : '沒有花錢')}${scText(P, 18, 95, 15, day > now && upSum(d.ups[iso(day)] || []) ? `排定 ${num(Math.abs(upSum(d.ups[iso(day)])), d.base)}` : `這個月到這天 ${num(sum[day - 1], d.base, true)}`)}
${[1, 8, 15, 22, 29].filter((n) => n <= N).map((n) => scText(P, X(n) + (n === 1 ? 3 : 0), H - 14, 14, n, { a: 'middle', f: P.light(), w: 0 })).join('')}`;
    box.replaceChildren(scSvg(W, H, inner, `${when}${g && g.expense ? `，花了 ${num(g.expense, d.base)}` : ''}，這個月到這天 ${num(sum[day - 1], d.base, true)}`));
  });
  el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-valuemin', '1'); el.setAttribute('aria-valuemax', String(N)); el.setAttribute('aria-label', '哪一天');
  const go = (n) => { n = scLim(n, 1, N); if (n !== day) { day = n; el.setAttribute('aria-valuenow', String(n)); el.scDraw(); } }, was = () => day !== (d.sel && d.sel.slice(0, 7) === ym ? +d.sel.slice(8) : 0) && d.pick(iso(day)); el.setAttribute('aria-valuenow', String(day));
  scDrag(el, () => true, (e) => go(Math.round((scAt(e, el)[0] - 16) / (el.clientWidth - 32) * (N - 1)) + 1), was);
  el.addEventListener('keydown', (e) => { const s = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (s) { e.preventDefault(); go(day + s); clearTimeout(el.t); el.t = setTimeout(was, 500); } });
  return el;
}

// ------------------------------------------------------------------ 投資：氣球、海和股利的雨
// The water is what was paid. A balloon over it has gained, one under it has lost, by as much as it is away from it; the larger, the more it is worth. 「加上股利」 lets the dividends rain and
// each balloon goes up by what it was paid.
function sceneSea(first, act) {
  let board = first; const st = (S.scSea = S.scSea || { on: null, div: false, m: null }), base = S.st.base, rates = rateTable(); let wet = false, was = {};
  const list = () => board.positions.filter((p) => p.shares > 0 && p.value != null && p.ret != null && p.cost > 0).map((p) => ({ p, v: p.value * (rates[p.currency] || 0), up: st.div ? (p.pnl + (p.dividends || 0)) / p.cost : p.ret })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const hue = (p, i) => { const c = scLch(accLook(acct(p.account_id) || { name: p.account }).color); return c[1] > .03 && accLook(acct(p.account_id) || { name: '' }).custom ? c[2] : (15 + i * 47) % 360; };
  const pct = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(Math.abs(v) < .1 ? 1 : 0)}%`;
  const months = () => { const t = new Date(), out = []; for (let i = 11; i >= 0; i--) { const x = new Date(t.getFullYear(), t.getMonth() - i, 1); out.push({ k: ymd(x).slice(0, 7), n: x.getMonth() + 1, v: 0, who: new Map() }); }
    (board.dividends || []).forEach((q) => { const o = out.find((x) => x.k === String(q.time).slice(0, 7)); if (!o) return; const v = Number(q.amount) * (rates[q.currency] || 0), p = board.positions.find((x) => x.account_id === q.account_id), name = (p && (p.name || p.symbol)) || ''; o.v += v; if (name) o.who.set(name, (o.who.get(name) || 0) + v); }); return out; };
  const wave = (y, A, W, H, fill, cls) => { let o = `M0,${y}`; for (let i = 0; i < 8; i++) o += `q${W / 4},${i % 2 ? A : -A} ${W / 2},0`; return scPart(`<svg class="pn-wave ${cls}" viewBox="0 0 ${W * 2} ${H}" style="width:200%;animation-delay:${scSince(cls === 'front' ? 14 : 22)}s" aria-hidden="true">${fill[1]}<path d="${o}V${H}H0Z" fill="${fill[0]}"/></svg>`); };
  const card = h('div', { class: 'pn-card' }), id = `ss${++scIds}`;
  const el = scBox('pn-sea', (box, W, H, P) => {
    const all = list(), many = W > 700 ? 14 : 9, show = all.slice(0, many), y0 = H * .6, hid = isHidden(), mx = show.length ? show[0].v : 1, max = Math.max(.08, ...show.map((x) => x.up)), min = Math.max(.08, ...show.map((x) => -x.up));
    let big = scLim(W / 4.4, 56, 100) / 2; const sizes = () => show.map((x) => 13 + (hid ? .6 : Math.sqrt(x.v / mx)) * (big - 8)); let R = sizes(); while (big > 26 && R.reduce((s, r) => s + r * 2, 0) > W * 1.7) { big -= 3; R = sizes(); }
    const sc = Math.min((y0 - 62 - big * 2) / max, (H - y0 - big - 34) / min), ys = show.map((x, i) => (x.up >= 0 ? Math.min(y0 - x.up * sc - R[i] * .4, y0 - 8) : Math.max(y0 - x.up * sc + R[i] * .6, y0 + 22 + R[i] * .5))), xs = show.map((_, i) => { const n = show.length, k = (i % 2 ? n - 1 - (i >> 1) : i >> 1); return scLim((k + .5) / n * W, R[i] + 9, W - R[i] - 9); });
    for (let t = 0; t < 90; t++) for (let i = 0; i < show.length; i++) for (let j = 0; j < i; j++) { const need = (R[i] + R[j]) * .98, dy = Math.abs(ys[i] - ys[j]) * .92; if (dy >= need) continue; const dx = xs[i] - xs[j], gap = Math.sqrt(need * need - dy * dy) - Math.abs(dx); if (gap > 0) { const s = (dx >= 0 ? 1 : -1) * gap * .28; xs[i] = scLim(xs[i] + s, R[i] + 9, W - R[i] - 9); xs[j] = scLim(xs[j] - s, R[j] + 9, W - R[j] - 9); } }
    if (!show.some((x) => x.p.account_id === st.on)) st.on = show.length ? show[0].p.account_id : null;
    const cloud = (x, y, s) => `<path transform="translate(${scN(x)},${scN(y)}) scale(${s})" d="M0,0q2,-20 22,-17q8,-20 28,-11q18,-6 21,14q14,1 13,14z"/>`;
    const sky = scSvg(W, H, `<defs>${scGrad(id + 'k', P.light(0), P.d ? P.area(1, .3) : P.light(.5))}</defs><rect width="${W}" height="${scN(y0 + 8)}" fill="url(#${id}k)"/><g fill="${P.light()}" opacity="${P.d ? .16 : .7}">${cloud(W * .3, H * .2, 1)}${cloud(W * .78, H * .29, .8)}</g>${all.length ? `${scText(P, 16, 27, 13.5, '庫存市值')}${scText(P, 16, 51, 22, num(board.totals.value, base))}` : ''}`, `${show.map((x) => `${x.p.name || x.p.symbol} ${pct(x.up)}`).join('，')}`);
    const balls = show.map((x, i) => {
      const r = R[i], up = x.up >= 0, hh = hue(x.p, i), key = x.p.account_id, name = x.p.name || x.p.symbol, on = key === st.on, tall = Math.ceil(r * 2.2 + (up ? 70 : 34)), w = Math.ceil(r * 2 + 14), at = `translate3d(${scN(xs[i] - w / 2)}px,${scN(ys[i] - r * 1.1 - 5)}px,0)`, gid = `${id}b${i}`;
      const n = h('button', { type: 'button', class: `pn-ball${up ? '' : ' under'}${on ? ' on' : ''}`, 'data-id': String(key), 'aria-label': `${name} ${pct(x.up)}`, 'aria-pressed': String(on), style: `width:${w}px;height:${tall}px;transform:${at}` }, scPart(`<svg viewBox="${-w / 2} ${scN(-r * 1.1 - 5)} ${w} ${tall}" style="animation-delay:${scN(scSince(9.2) - i * .9)}s"><defs><radialGradient id="${gid}" cx=".34" cy=".28" r=".85"><stop stop-color="${P.own(hh, .93, .04)}"/><stop offset=".45" stop-color="${P.own(hh, P.d ? .74 : .77, .09)}"/><stop offset="1" stop-color="${P.own(hh, P.d ? .5 : .56, .1)}"/></radialGradient></defs>
<path d="M0,${scN(r * 1.1)}${up ? 'q8,16 0,30t0,30' : 'q-7,9 2,17'}" fill="none" stroke="${P.light()}" stroke-width="1.8" opacity=".85"/>${on ? `<ellipse rx="${scN(r + 4.5)}" ry="${scN(r * 1.1 + 4)}" fill="none" stroke="${P.light()}" stroke-width="3"/>` : ''}<path d="M-4,${scN(r * 1.1 + 4)}l4,-6 4,6z" fill="${P.own(hh, .55, .1)}"/><ellipse rx="${scN(r)}" ry="${scN(r * 1.1)}" fill="url(#${gid})"/><path d="M${scN(-r * .62)},${scN(-r * .3)}q${scN(r * .12)},${scN(-r * .42)} ${scN(r * .5)},${scN(-r * .5)}" fill="none" stroke="#fff" stroke-width="${scN(r * .13)}" stroke-linecap="round" opacity=".8"/><path d="M${scN(r * .2)},${scN(r * .93)}q${scN(r * .55)},${scN(-r * .2)} ${scN(r * .64)},${scN(-r * .75)}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".35"/></svg>`));
      const lab = h('div', { class: `pn-tag${r > 27 && up ? ' on-ball' : ''}`, 'aria-hidden': 'true', style: `--w:${Math.round(Math.max(74, r * 1.8))}px;transform:translate3d(${scN(xs[i])}px,${scN(ys[i] + (r > 27 ? 0 : r * 1.1 + (up ? 12 : 16)))}px,0)` },      // (five characters always fit, a little past a small balloon)
        h('b', null, name), h('span', { class: hid ? '' : x.up > 0 ? 'up' : x.up < 0 ? 'down' : '' }, pct(x.up)));
      if (was[key]) { [[n, 0], [lab, 1]].forEach(([q, k]) => { const to = q.style.transform; if (was[key][k] === to) return; q.style.transition = 'none'; q.style.transform = was[key][k]; requestAnimationFrame(() => requestAnimationFrame(() => { q.style.transition = ''; q.style.transitionDelay = wet ? '1s' : '0s'; q.style.transform = to; })); q.scTo = to; }); }
      return { n, lab, up, key };
    });
    was = Object.fromEntries(balls.map((b) => [b.key, [b.n.scTo || b.n.style.transform, b.lab.scTo || b.lab.style.transform]]));
    const rain = wet ? scPart(`<svg class="pn-rain" viewBox="0 0 ${W} ${H}" aria-hidden="true">${Array.from({ length: 44 }, (_, i) => { const x = scN(scRnd(i + 7) * W), t = scN(scRnd(i) * 1.1); return `<line style="animation-delay:${t}s" x1="${x}" x2="${scN(x - 4)}" y1="${scN(y0 - 18)}" y2="${scN(y0 - 2)}" stroke="${P.light()}" stroke-width="2.4" stroke-linecap="round"/><ellipse style="animation-delay:${scN(t + .85)}s" cx="${scN(x - 4)}" cy="${scN(y0 + 6 + scRnd(i + 3) * 26)}" rx="22" ry="6" fill="none" stroke="${P.light()}" stroke-width="2"/>`; }).join('')}</svg>`) : null;
    const g = (k, a, b) => [`url(#${id}${k})`, `<defs>${scGrad(id + k, a, b)}</defs>`], note = h('div', { class: 'pn-note', style: `top:${Math.round(y0 + 20)}px` }, '水面是你買的價錢');
    const seg = h('div', { class: 'seg pn-seg', role: 'group', 'aria-label': '算不算股利' }, [[false, '只看漲跌'], [true, '加上股利']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(st.div === k), onclick: () => { if (st.div === k) return; st.div = k; wet = k && !matchMedia('(prefers-reduced-motion: reduce)').matches; el.scDraw(); wet = false; } }, l)));
    box.replaceChildren(...[sky, ...balls.filter((b) => b.up).map((b) => b.n), wave(y0 + 4, 9, W, H, g('1', P.sea(0, .7), P.sea(1, .85)), 'back'), ...balls.filter((b) => !b.up).map((b) => b.n), wave(y0 + 18, 8, W, H, g('2', P.sea(1, .6), P.sea(2, .88)), 'front'), rain, note, ...balls.map((b) => b.lab), seg].filter(Boolean));
    const tone = (k) => { const c = scLch(getComputedStyle(document.documentElement).getPropertyValue(k).trim() || '#888'); return scK(.44, Math.max(.1, c[1]), c[2]); };      // (the balloons are light on a dark page too: the figure on them stays dark)
    for (const [k, v] of [['halo', P.halo], ['ink', P.ink], ['up', tone('--tw-up')], ['down', tone('--tw-down')]]) el.style.setProperty(`--pn-${k}`, v);
    say(all, show);
  });
  const say = (all, show) => {
    const x = all.find((q) => q.p.account_id === st.on), ms = months(), top = Math.max(...ms.map((q) => q.v)), sum = ms.reduce((s, q) => s + q.v, 0); if (st.m == null || !ms[st.m]) st.m = ms.reduce((b, q, i) => (q.v > 0 ? i : b), 11);
    if (!x) { card.replaceChildren(h('p', { class: 'hint' }, board.positions.some((p) => p.shares > 0) ? '還沒有股價，更新股價後氣球就會出現。' : '還沒有持股。買進第一檔之後，這裡會有一顆氣球。')); return; }
    const p = x.p, c = p.currency, m = ms[st.m], who = [...m.who].sort((a, b) => b[1] - a[1]).slice(0, 3).map((q) => q[0]), line = (l, v, cls) => h('div', { class: 'pn-row' }, h('span', null, l), h('b', { class: `num ${cls || ''}` }, v)), gain = p.pnl + (st.div ? p.dividends || 0 : 0);
    card.replaceChildren(h('div', { class: 'pn-row pn-big' }, h('b', null, p.name || p.symbol), h('b', { class: `num ${gain > 0 ? 'tw-up' : gain < 0 ? 'tw-down' : ''}` }, pct(x.up))), line('現在的價值', `${num(p.value, c)}${ccyTail(c)}`), line(p.pnl >= 0 ? '比買的時候多' : '比買的時候少', num(p.pnl, c, true), p.pnl > 0 ? 'tw-up' : p.pnl < 0 ? 'tw-down' : ''), p.dividends ? line('領過的股利', num(p.dividends, c, true)) : null,
      h('div', { class: 'row-inline pn-acts' }, h('button', { class: 'btn sm', type: 'button', onclick: () => act.pick('buy', p) }, '買進'), h('button', { class: 'btn sm', type: 'button', onclick: () => act.pick('sell', p) }, '賣出'), h('button', { class: 'btn sm ghost', type: 'button', onclick: () => act.trend(p) }, '走勢')),
      sum > 0 ? h('div', { class: 'pn-drops', role: 'group', 'aria-label': '最近 12 個月的股利' }, ms.map((q, i) => { const b = h('button', { type: 'button', 'aria-pressed': String(i === st.m), 'aria-label': `${q.n} 月股利 ${num(Math.round(q.v), base)}`, onclick: () => { st.m = i; say(all, show); } }); b.append(scPart(`<svg viewBox="-12 -24 24 26" style="height:${q.v ? Math.round(isHidden() ? 24 : 12 + 24 * Math.sqrt(q.v / top)) : 8}px" aria-hidden="true"><path d="${q.v ? 'M0,-23q11,13 9,17a9,9 0 0 1 -18,0q-2,-4 9,-17z' : 'M-3,-4a3,3 0 1 0 6,0a3,3 0 1 0 -6,0'}"/></svg>`), String(q.n)); if (q.v) b.classList.add('has'); return b; })) : null,
      sum > 0 ? h('p', { class: 'hint' }, m.v ? `${m.n} 月領 ${num(Math.round(m.v), base)}${who.length ? `，來自${who.join('、')}` : ''}。` : `${m.n} 月沒有股利。`, `最近 12 個月共 ${num(Math.round(sum), base)}。`) : null, all.length > show.length ? h('p', { class: 'hint' }, `另外 ${all.length - show.length} 檔比較小的在下面的庫存。`) : null);
  };
  el.addEventListener('click', (e) => { const b = e.target.closest('.pn-ball'); if (b) { st.on = +b.dataset.id; el.scDraw(); } });
  const whole = h('div', { class: 'pn-sec' }, el, card); whole.scUpdate = (b) => { board = b; el.scDraw(); }; return whole;
}

// ------------------------------------------------------------------ 換匯：兩個瓶子和匯率的浪
// The left bottle is the account the money leaves, the right one where it goes, both on one scale (their worth at this rate). Pull the right surface up and the amount goes into the form under it;
// typing in the form moves the bottles. Behind them, the last days' rate and what yours cost on average.
function sceneTank(k) {                                                   // k = { from: {name, ccy, bal}, to: {..}, buying, rate(): number, amount(): number, set(amount), digits(ccy) }
  let hist = [], avg = null, live = false; const id = `st${++scIds}`, nice = (v) => { const p = 10 ** Math.floor(Math.log10(Math.max(v, 1e-6))), m = v / p; return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p; };
  const get = (a) => { const r = k.rate(); return r > 0 ? (k.buying ? a / r : a * r) : 0; }, cap = () => Math.max(k.from.bal, k.amount(), 0), step = () => Math.max(nice(cap() / 60), 10 ** -k.digits(k.from.ccy)); let geo = null;
  const el = scBox('pn-tank', (box, W, H, P) => {
    const hid = isHidden(), r = k.rate(), mv = Math.min(k.amount(), cap()), all = cap(), have = Math.max(0, k.to.bal), a = all > 0 ? (all - mv) / all : 0, full = have + get(all), b = full > 0 ? (have + get(mv)) / full : 0, A = hid ? .5 : a, B = hid ? .5 : b;
    const rs = hist.length ? hist.concat(r > 0 ? [r] : []) : [], lo = Math.min(...rs, avg || Infinity) * .9985, hi = Math.max(...rs, avg || 0) * 1.0015, Y = (v) => 74 + (hi - v) / ((hi - lo) || 1) * H * .2, pts = rs.map((v, i) => [i / Math.max(1, rs.length - 1) * W, Y(v)]), curve = pts.length > 1 ? scSmooth(pts) : '';
    const bw = Math.min(W * .4, 190), gap = Math.min(W * .1, 90), x1 = W / 2 - gap / 2 - bw, x2 = W / 2 + gap / 2, top = curve ? H * .49 : H * .3, bh = H - top - 46, ly = (q) => top + 34 + (bh - 52) * (1 - q * .9);
    const shape = (x) => { const w = bw, t = w * .29; return `M${scN(x + t)},${scN(top)}h${scN(w - 2 * t)}v${scN(bh * .13)}q0,${scN(bh * .05)} ${scN(t * .55)},${scN(bh * .12)}q${scN(t * .45)},${scN(bh * .06)} ${scN(t * .45)},${scN(bh * .18)}v${scN(bh * .44)}q0,${scN(bh * .13)} ${scN(-w * .16)},${scN(bh * .13)}h${scN(-w * .68)}q${scN(-w * .16)},0 ${scN(-w * .16)},${scN(-bh * .13)}v${scN(-bh * .44)}q0,${scN(-bh * .12)} ${scN(t * .45)},${scN(-bh * .18)}q${scN(t * .55)},${scN(-bh * .07)} ${scN(t * .55)},${scN(-bh * .12)}z`; };
    const bottle = (i, x, q, sf, s) => { const y = ly(q); return `<clipPath id="${id}k${i}"><path d="${shape(x)}"/></clipPath><path d="${shape(x)}" fill="${P.light(P.d ? .1 : .42)}"/><g clip-path="url(#${id}k${i})"><path d="M${scN(x)},${scN(y - 3)}q${scN(bw / 4)},-7 ${scN(bw / 2)},0t${scN(bw / 2)},0V${H}H${scN(x)}Z" fill="${sf}" opacity=".6"/><path d="M${scN(x)},${scN(y + 3)}q${scN(bw / 4)},6 ${scN(bw / 2)},0t${scN(bw / 2)},0V${H}H${scN(x)}Z" fill="url(#${id}l${i})"/>${[.3, .64, .46].map((o, j) => `<circle cx="${scN(x + bw * o)}" cy="${scN(Math.min(top + bh - 24, y + 22 + j * 17))}" r="${2 + j}" fill="${P.light()}" opacity=".45"/>`).join('')}</g><path d="${shape(x)}" fill="none" stroke="${P.light()}" stroke-width="3" opacity=".95"/><path d="M${scN(x + bw * .1)},${scN(top + bh * .5)}v${scN(bh * .28)}M${scN(x + bw * .1)},${scN(top + bh * .42)}v.1" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".6"/><rect x="${scN(x + bw * .25)}" y="${scN(top - 9)}" width="${scN(bw * .5)}" height="12" rx="6" fill="${P.area(P.d ? 1 : 3)}"/>${scText(P, x + bw / 2, top - 37, 14, s[0], { a: 'middle' })}${scText(P, x + bw / 2, top - 17, String(s[1]).length > 9 ? 16 : 19, s[1], { a: 'middle' })}`; };
    const pipe = `M${scN(x1 + bw * .5)},${scN(top + bh - 6)}q0,30 30,30h${scN(x2 - x1 - 60)}q30,0 30,-30`, av = avg && curve ? Y(avg) : null, amt = (v, c) => num(roundTo(v, k.digits(c)), c), last = pts[pts.length - 1];
    box.replaceChildren(scSvg(W, H, `<defs>${scGrad(id + 'd', P.haze(1, .85), P.haze(0, .15))}${scGrad(id + 'l1', P.area(P.d ? 1 : 2), P.area(P.d ? 3 : 4))}${scGrad(id + 'l2', P.key(P.d ? .78 : .7), P.key(P.d ? .52 : .46))}</defs>${curve ? `<path d="M0,${H}L${curve}V${H}Z" fill="url(#${id}d)"/><path d="M${curve}" fill="none" stroke="${P.K}" stroke-width="3.5" stroke-linecap="round"/>` : ''}
${av != null ? `<line x2="${W}" y1="${scN(av)}" y2="${scN(av)}" stroke="${P.ink}" stroke-width="1.8" stroke-dasharray="2 7" stroke-linecap="round"/>${scText(P, 14, av + (pts[Math.min(2, pts.length - 1)][1] < av ? 19 : -9), 14, `你的平均 ${fmtRate(avg)}`)}` : ''}${last ? `<circle cx="${W - 10}" cy="${scN(last[1])}" r="7" fill="${P.K}" stroke="${P.light()}" stroke-width="3"/>` : ''}${r > 0 ? scText(P, last ? W - 24 : W / 2, last ? Math.max(24, last[1] - 14) : top - 30, 17, `1 ${k.buying ? k.to.ccy : k.from.ccy}＝${fmtRate(r)}`, { a: last ? 'end' : 'middle' }) : ''}
<path d="${pipe}" fill="none" stroke="${P.light()}" stroke-width="17" opacity=".9"/><path d="${pipe}" fill="none" stroke="${P.key(.62)}" stroke-width="10"/><path class="${live && mv > 0 ? 'pn-flow' : ''}" d="${pipe}" fill="none" stroke="${P.light()}" stroke-width="3" stroke-linecap="round" stroke-dasharray="4 14" opacity="${mv > 0 ? .85 : 0}"/>
${bottle(1, x1, A, P.area(1), [k.from.name, amt(k.from.bal - mv, k.from.ccy)])}${bottle(2, x2, B, P.key(.84), [k.to.name, amt(k.to.bal + get(mv), k.to.ccy)])}<g transform="translate(${scN(x2 + bw / 2)},${scN(ly(B) + 2)})"><circle r="21" fill="${P.light()}"/><circle r="21" fill="none" stroke="${P.K}" stroke-width="2.5"/><path d="M-6,-4l6,-7 6,7M-6,4l6,7 6,-7" fill="none" stroke="${P.key(.42)}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`, `${k.from.name} 換 ${k.to.name}，換 ${amt(mv, k.from.ccy)} ${k.from.ccy}，拿到 ${amt(get(mv), k.to.ccy)} ${k.to.ccy}`), grip);
    grip.style.cssText = `left:${Math.round(x2 - 8)}px;top:${Math.round(top)}px;width:${Math.round(bw + 16)}px;height:${Math.round(bh)}px`; geo = { y0: ly(0), y1: ly(1), have, full, all }; grip.setAttribute('aria-valuetext', `換 ${amt(mv, k.from.ccy)} ${k.from.ccy}`);
  });
  const grip = h('div', { class: 'pn-grip', role: 'slider', tabindex: '0', 'aria-label': '要換多少' }), set = (v) => { const s = step(), n = roundTo(scLim(Math.round(v / s) * s, 0, k.from.bal), k.digits(k.from.ccy)); if (n !== k.amount()) k.set(n); };
  scDrag(grip, () => !!geo && geo.full > 0 && k.rate() > 0 && k.from.bal > 0, (e) => { live = true; const q = scLim((geo.y0 - (e.clientY - el.getBoundingClientRect().top)) / (geo.y0 - geo.y1), 0, 1), got = Math.max(0, q * geo.full - geo.have); set(k.buying ? got * k.rate() : got / k.rate()); }, () => { live = false; el.scDraw(); });
  grip.addEventListener('keydown', (e) => { const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); set(k.amount() + s * step()); } });
  el.scRates = (pts, mine) => { if (pts) hist = pts.filter((v) => v > 0); if (mine !== undefined) avg = mine; el.scDraw(); };
  return el;
}

// ------------------------------------------------------------------ 分類：櫥窗街
// One shop for each category used this month or with a budget. In the window: a jar with what is left of the budget (over it, it runs over and the shop glows red), or boxes when it has no budget.
// Hold a shop with a jar and carry it to another: that much of the monthly budget goes with it.
function sceneTown(k) {                                                   // k = { list: [{name, spent, limit, cap, n}], open(name) -> buttons, month: '12 月' }
  const base = S.st.base, id = `sw${++scIds}`, card = h('div', { class: 'pn-card' }), step = (() => { const s = k.list.reduce((t, x) => t + (x.cap || 0), 0) / 60, p = 10 ** Math.floor(Math.log10(Math.max(s, 1))), m = s / p; return Math.max(1, (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p); })();
  if (!k.list.some((x) => x.name === S.scShop)) S.scShop = k.list.length ? k.list[0].name : null; let src = null, dst = null, coin = null, hold = 0, from = null;
  const shop = (P, i, x, y, w, hh) => {
    const c = k.list[i], hid = isHidden(), jar = c.limit > 0, left = c.limit - c.spent, over = jar && left < 0 && !hid, p = hid ? .5 : jar ? scLim(left / c.limit, 0, 1) : 0, hu = scLch(catLook(c.name).color)[2], aw = Math.min(hh * .2, 40), wy = y + aw + hh * .08, wh = hh - aw - hh * .08 - 44, cx = x + w / 2, jw = Math.min(w * .62, wh * .82, 92), jh = Math.min(wh * .86, jw * 1.3), jy = wy + wh - jh - 3, jx = cx - jw / 2, nn = 6, sw = (w + 8) / nn, n = scN;
    const jp = `M${n(jx + jw * .16)},${n(jy + jh * .12)}h${n(jw * .68)}q${n(jw * .16)},${n(jh * .05)} ${n(jw * .16)},${n(jh * .22)}v${n(jh * .5)}q0,${n(jh * .15)} ${n(-jw * .16)},${n(jh * .15)}h${n(-jw * .68)}q${n(-jw * .16)},0 ${n(-jw * .16)},${n(-jh * .15)}v${n(-jh * .5)}q0,${n(-jh * .17)} ${n(jw * .16)},${n(-jh * .22)}z`, ly = jy + jh * .2 + jh * .76 * (1 - p), red = scK(.6, .14, 28);
    const goods = () => { const m = hid ? 3 : Math.min(6, Math.max(1, Math.ceil(Math.sqrt(c.n || 1)))), at = [[[0, 0]], [[-.53, 0], [.53, 0]], [[-.53, 0], [.53, 0], [0, 1]], [[-1.06, 0], [0, 0], [1.06, 0], [0, 1]], [[-1.06, 0], [0, 0], [1.06, 0], [-.53, 1], [.53, 1]], [[-1.06, 0], [0, 0], [1.06, 0], [-.53, 1], [.53, 1], [0, 2]]][m - 1], s = Math.min(jw * .5, wh * .36, (w - 18) / (m > 3 ? 3.2 : 2.1), wh / (m === 6 ? 3.2 : 2.2)); return at.map(([a, b], j) => `<g transform="translate(${n(cx + a * s - s / 2)},${n(wy + wh - 4 - (b + 1) * s)})"><rect width="${n(s - 1.5)}" height="${n(s - 1.5)}" rx="3" fill="${P.own(hu, .66 + (j % 3) * .06, .08)}"/><path d="M${n(s * .5)},0v${n(s - 1.5)}M0,${n(s * .42)}h${n(s - 1.5)}" stroke="#fff" stroke-width="2" opacity=".6"/></g>`).join(''); };
    return `<g data-i="${i}" tabindex="0" role="button" aria-pressed="${c.name === S.scShop}" aria-label="${scEsc(`${c.name}，花了 ${num(c.spent, base)}${jar && !hid ? `，${over ? '超過' : '還有'} ${num(Math.abs(left), base)}` : ''}`)}"${dst === i ? ' transform="translate(0,-6)"' : ''}><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(hh)}" rx="10" fill="url(#${id}w${i % 3})"/><rect x="${n(x)}" y="${n(y + hh - 7)}" width="${n(w)}" height="7" fill="${P.area(4, .8)}"/><rect x="${n(x + 5)}" y="${n(wy - 8)}" width="${n(w - 10)}" height="${n(wh + 8)}" rx="7" fill="url(#${id}${over ? 'hot' : 'lit'})"/><rect x="${n(x + 5)}" y="${n(wy + wh - 4)}" width="${n(w - 10)}" height="6" rx="3" fill="${P.area(P.d ? 1 : 4)}"/>
${jar ? `<path d="${jp}" fill="${P.light(.5)}"/><clipPath id="${id}j${i}"><path d="${jp}"/></clipPath><g clip-path="url(#${id}j${i})"><rect x="${n(jx)}" y="${n(over ? jy : ly)}" width="${n(jw)}" height="${n(jh)}" fill="${over ? scK(.64, .14, 28, .9) : P.own(hu, .72, .1)}"/><ellipse cx="${n(cx)}" cy="${n(over ? jy + jh * .14 : ly)}" rx="${n(jw / 2)}" ry="${n(jh * .04)}" fill="${over ? scK(.8, .1, 30) : P.own(hu, .86, .07)}" opacity="${p || over ? 1 : 0}"/></g><path d="${jp}" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M${n(jx + jw * .14)},${n(jy + jh * .4)}v${n(jh * .32)}" stroke="#fff" stroke-width="${n(jw * .07)}" stroke-linecap="round" opacity=".75"/><rect x="${n(jx + jw * .12)}" y="${n(jy)}" width="${n(jw * .76)}" height="${n(jh * .13)}" rx="3" fill="${P.own(hu, P.d ? .62 : .56, .08)}"/>${over ? `<ellipse cx="${n(cx)}" cy="${n(jy + jh)}" rx="${n(jw * .62)}" ry="5" fill="${red}"/><path d="M${n(jx + 3)},${n(jy + jh * .24)}v${n(jh * .42)}M${n(jx + jw * .3)},${n(jy + jh * .18)}v${n(jh * .2)}M${n(jx + jw - 3)},${n(jy + jh * .24)}v${n(jh * .6)}" stroke="${red}" stroke-width="6" stroke-linecap="round"/>` : ''}` : goods()}
<path d="M${n(x - 4)},${n(y + aw - 6)}V${n(y + 6)}q0,-8 8,-8h${n(w - 8)}q8,0 8,8V${n(y + aw - 6)}z" fill="${P.light()}"/>${Array.from({ length: nn }, (_, q) => `<path d="M${n(x - 4 + q * sw)},${n(y + (q === 0 || q === nn - 1 ? 2 : -2))}h${n(sw)}V${n(y + aw - 6)}a${n(sw / 2)},${n(sw / 2)} 0 0 1 ${n(-sw)},0z" fill="${q % 2 ? P.light() : over ? scK(.62, .14, 26) : P.own(hu, P.d ? .68 : .7, .095)}"/>`).join('')}<path d="M${n(x - 4)},${n(y + aw - 7)}h${n(w + 8)}" stroke="${P.area(6, .14)}" stroke-width="5"/>${c.name === S.scShop ? `<rect x="${n(x - 6)}" y="${n(y - 5)}" width="${n(w + 12)}" height="${n(hh + 7)}" rx="13" fill="none" stroke="${P.K}" stroke-width="3"/>` : ''}${scText(P, cx, y + hh - 27, 14.5, short(c.name, w), { a: 'middle' })}${scText(P, cx, y + hh - 11, 13.5, jar ? num(left, base) : num(c.spent, base), { a: 'middle', f: over ? P.bad : P.ink })}</g>`;
  };
  const short = (s, w) => { let t = 0, o = ''; for (const ch of String(s)) { t += ch.charCodeAt(0) > 255 ? 14.5 : 8.4; if (t > w + 4) return `${[...o].slice(0, -1).join('')}…`; o += ch; } return o; };
  const cols = (W) => { const n = k.list.length, most = W > 1000 ? 8 : W > 700 ? 6 : 4; return n <= most ? Math.max(1, n) : W <= 700 && n < 7 ? 3 : most; }, high = (W) => { const r = Math.ceil(k.list.length / cols(W)); return 58 + r * (W > 700 ? 232 : 198) + 6; };
  const el = scBox('pn-town', (box, W, H, P) => {
    const cc = cols(W), rows = Math.ceil(k.list.length / cc), want = high(W); if (Math.abs(want - H) > 2) { el.style.height = `${want}px`; H = want; }
    const g = W > 700 ? 18 : 13, w = Math.min(150, (W - 24 - g * (cc - 1)) / cc), x0 = (r) => { const n = Math.min(cc, k.list.length - r * cc); return (W - w * n - g * (n - 1)) / 2; }, each = (H - 58 - 6) / rows, rh = each - 32;
    const inner = `<defs>${scGrad(id + 'w0', P.area(P.d ? 2 : 0, .92), P.area(P.d ? 3 : 1, .95))}${scGrad(id + 'w1', P.area(P.d ? 3 : 1, .9), P.area(P.d ? 4 : 2, .92))}${scGrad(id + 'w2', P.light(P.d ? .3 : .9), P.area(P.d ? 3 : 0, .95))}${scGrad(id + 'lit', scK(P.d ? .86 : .97, .06, 85, .95), scK(P.d ? .66 : .9, .07, 70, .9))}${scGrad(id + 'hot', scK(P.d ? .76 : .92, .07, 35), scK(P.d ? .58 : .8, .11, 28))}</defs>${Array.from({ length: rows }, (_, r) => { const y = 58 + r * each + rh; return `<rect y="${scN(y - 2)}" width="${W}" height="${r === rows - 1 ? H : 20}" fill="${P.area(P.d ? 3 : 2, .85)}"/><rect y="${scN(y - 2)}" width="${W}" height="4" fill="${P.light()}" opacity=".6"/>`; }).join('')}
<path d="M0,28Q${W * .25},50 ${W * .5},32T${W},28" fill="none" stroke="${P.area(P.d ? 1 : 4, .7)}" stroke-width="1.6"/>${Array.from({ length: cc + 1 }, (_, i) => { const x = (i + .5) / (cc + 1) * W, y = 28 + Math.sin((i + .5) / (cc + 1) * 2 * Math.PI) * 10; return `<circle cx="${scN(x)}" cy="${scN(y + 9)}" r="13" fill="${scK(.95, .07, 85, .35)}"/><circle cx="${scN(x)}" cy="${scN(y + 9)}" r="5" fill="${P.lamp}"/>`; }).join('')}${k.list.map((_, i) => shop(P, i, x0(Math.floor(i / cc)) + (i % cc) * (w + g), 58 + Math.floor(i / cc) * each, w, rh)).join('')}`;
    box.replaceChildren(scSvg(W, H, inner, `${k.month}的類別：${k.list.map((c) => `${c.name} ${num(c.spent, base)}`).join('，')}`)); box.firstChild.setAttribute('role', 'group');
  });
  const say = () => {
    const c = k.list.find((x) => x.name === S.scShop); if (!c) { card.replaceChildren(h('p', { class: 'hint' }, '這個月還沒有花錢。記一筆之後，街上會開第一間店。')); return; }
    const left = c.limit - c.spent, two = k.list.filter((x) => x.cap > 0).length > 1;
    card.replaceChildren(h('div', { class: 'pn-row pn-big' }, h('b', null, isHidden() ? c.name : c.limit > 0 ? `${c.name}${left < 0 ? '超過' : '還有'} ${num(Math.abs(left), base)}` : `${c.name}花了 ${num(c.spent, base)}`), c.n ? h('span', null, `${c.n} 筆`) : null), c.limit > 0 ? h('div', { class: 'pn-row' }, h('span', null, `花了 ${num(c.spent, base)}`), h('span', null, `預算 ${num(c.limit, base)}`)) : null, h('div', { class: 'row-inline pn-acts' }, k.open(c.name)),
      two ? h('p', { class: 'hint' }, `按住一間有罐子的店，拖到另一間，可以搬 ${isHidden() ? '一些' : num(step, base)} 的每月預算。`) : null);
  };
  const hit = (x, y) => { const g = document.elementFromPoint(x, y), t = g && g.closest && g.closest('.pn-town [data-i]'); return t && el.contains(t) ? +t.dataset.i : -1; }, pick = (i) => { S.scShop = k.list[i].name; el.scDraw(); say(); };
  let ear = null, mouse = false; const end = () => { clearTimeout(hold); hold = 0; if (coin) coin.remove(); if (ear) ear.abort(); ear = coin = null; src = dst = from = null; };
  const lift = () => { hold = 0; if (src == null || !(k.list[src].cap > 0)) return; coin = h('div', { class: 'pn-coin', 'aria-hidden': 'true' }, isHidden() ? '$' : num(step, base)); document.body.append(coin); place(from); S.scShop = k.list[src].name; el.scDraw(); say(); if (navigator.vibrate) { try { navigator.vibrate(8); } catch { /* not supported */ } } }, place = (p) => { coin.style.transform = `translate(${p[0]}px,${p[1]}px)`; };
  el.addEventListener('pointerdown', (e) => { const i = hit(e.clientX, e.clientY); if (i < 0 || !e.isPrimary) return; end(); src = i; from = [e.clientX, e.clientY]; mouse = e.pointerType === 'mouse'; if (!mouse) hold = setTimeout(lift, 260);
    ear = new AbortController(); const o = { signal: ear.signal }; window.addEventListener('pointermove', move, o); window.addEventListener('pointerup', up, o); window.addEventListener('pointercancel', up, o); });
  const move = (e) => { if (!from) return; if (!el.isConnected) { end(); return; } if (!coin) { const far = Math.hypot(e.clientX - from[0], e.clientY - from[1]); if (mouse && far > 5) lift(); else if (far > 9) end(); if (!coin) return; } place([e.clientX, e.clientY]); const i = hit(e.clientX, e.clientY), to = i >= 0 && i !== src && k.list[i].cap > 0 ? i : null; if (to !== dst) { dst = to; el.scDraw(); } };
  const up = (e) => { if (!from) return; const a = src, b = dst, had = !!coin; end(); if (e.type === 'pointercancel') { if (had) el.scDraw(); return; } if (had && b != null) k.move(k.list[a], k.list[b], step); else if (a != null) pick(a); };
  el.addEventListener('touchmove', (e) => { if (coin && e.cancelable) e.preventDefault(); }, { passive: false }); el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('keydown', (e) => { const t = e.target.closest('[data-i]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); const i = +t.dataset.i; pick(i); const n = el.querySelector(`[data-i="${i}"]`); if (n) n.focus({ preventScroll: true }); } });
  say(); return h('div', { class: 'pn-sec' }, el, card);
}
