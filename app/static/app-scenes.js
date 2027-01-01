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
// the background picture's average colour and how much goes on in it (measured once for each picture, on this device); each page may have a picture of its own, which arrives a moment after the page
const scTones = new Map(), scAgain = () => document.querySelectorAll('#view .pn, dialog[open] .pn').forEach((e) => e.scDraw && e.scDraw());
function scTone() {
  const img = document.documentElement.dataset.art === 'background' && document.querySelector('#skin-art img.main-img'); if (!img) return '';
  if (!img.scSeen) { img.scSeen = true; img.addEventListener('load', scAgain); }
  const k = img.currentSrc || img.src; if (scTones.has(k)) return scTones.get(k);
  if (!k || !img.complete || !img.naturalWidth) return '';
  try {
    const c = document.createElement('canvas'), n = 48; c.width = c.height = n; const g = c.getContext('2d'); g.drawImage(img, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data, s = [0, 0, 0]; let was = 0, far = 0;
    for (let i = 0; i < d.length; i += 4) { for (let j = 0; j < 3; j++) s[j] += d[i + j]; const y = (d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114) / 255; if (i / 4 % n) far += Math.abs(y - was); was = y; }
    scTones.set(k, { c: `rgb(${s.map((v) => Math.round(v / n / n)).join(',')})`, busy: far / n / (n - 1) });
  } catch { scTones.set(k, ''); }
  return scTones.get(k);
}
function scPal() {
  const de = document.documentElement, cs = getComputedStyle(de), of = (v, or) => scLch(cs.getPropertyValue(v).trim() || or), d = de.dataset.dark === '1';
  const key = of(de.dataset.gloss && cs.getPropertyValue('--gloss-c').trim() ? '--gloss-c' : '--primary', '#364D63'), pic = scTone(), paper = pic ? scLch(pic.c) : of('--paper', '#F4F1EA'), veil = pic ? scLim((pic.busy - .02) * 11, 0, .6) : 0;
  const a = [key[2], key[1] < .02 ? .035 : scLim(key[1], .06, .13)], n = [paper[1] < .008 ? a[0] : paper[2], scLim(paper[1], d ? .032 : .012, .075)], Ls = d ? [.62, .5, .4, .31, .24, .18, .13] : [.945, .9, .85, .79, .7, .58, .42], q = scLim(a[1] / .085, .45, 1.15);
  // 1.81.114 (使用者 2026-12-27 17:49「配色調整看看如何」: on a beige picture the month's mountain was one heavy brown block among pale blue buttons): by day the ground of a picture — the mountain, the street, the
  // tram's track — is the interface's own colour, pale, with dark words on it, under a sky of the background's; by night it stays what the background gives
  // 1.81.117 (使用者 2026-12-28 01:05「月曆那邊 顏色再淺一點」): the mountain is lighter still; the street keeps its own (road)
  const mist = (L, c, al) => scK(L, c * q, a[0], al), earth = d ? { sky: [scK(.985, .012, n[0], 0), scK(Ls[2], n[1] * 1.15, n[0], .45)], far1: [scK(.6, .045, a[0], .8), scK(.6, .045, a[0], .2)], far2: [scK(.48, .045, a[0], .92), scK(.6, .045, a[0], .5)], top: scK(Ls[2], n[1] * 1.15, n[0]), foot: scK(.235, n[1] * 1.15, n[0]), deep: scK(.17, n[1] * 1.15, n[0]), road: [scK(.235, n[1] * 1.15, n[0]), scK(.17, n[1] * 1.15, n[0])], ink: scK(.985, .012, n[0]), star: scK(.985, .012, n[0], .9), tree: (al) => scK(Ls[6], n[1] * 1.15, n[0], al) }
    : { sky: [scK(.955, scLim(n[1], 0, .028), n[0], .85), scK(.965, .04, 75, .92)], far1: [mist(.945, .024, .95), mist(.965, .016, .5)], far2: [mist(.925, .028), mist(.945, .02, .8)], top: mist(.915, .03), foot: mist(.895, .03), deep: mist(.865, .034), road: [mist(.82, .048), mist(.755, .056)], ink: mist(.3, .05), star: mist(.72, .08), tree: (al) => mist(.46, .07, al) };
  // (veil: a picture full of lines and small things is calmed under the drawing, a quiet one is left as it is)
  return { d, a, n, veil: veil < .04 ? '' : d ? scK(.2, .03, n[0], veil) : scK(.985, .012, n[0], veil), earth, area: (i, al = 1) => (d ? scK(Ls[i], n[1] * (i > 1 ? 1.15 : .8), n[0], al) : mist(Ls[i], .018 + i * .008, al)), key: (L, al = 1) => scK(L, a[1], a[0], al), light: (al = 1) => scK(.985, .012, n[0], al),
    sea: (i, al = 1) => scK((d ? [.5, .36, .24] : [.84, .68, .5])[i], a[1] * (d ? .62 : [.5, .75, .85][i]), a[0], al), haze: (i, al = 1) => scK((d ? [.6, .48, .36] : [.95, .9, .83])[i], d ? .045 : .03 + i * .008, a[0], al),
    own: (h, L = d ? .72 : .68, c = .085, al = 1) => { const x = ((n[0] - h + 540) % 360) - 180; return scK(L, c, h + x * .22, al); },
    ink: d ? scK(.96, .015, n[0]) : scK(.27, .03, n[0]), soft: d ? scK(.85, .02, n[0]) : scK(.4, .03, n[0]), halo: d ? scK(.16, .04, n[0], .75) : scK(.99, .01, n[0], .82), K: d ? scK(.8, a[1], a[0]) : scK(.47, a[1], a[0]), bad: scK(d ? .76 : .47, .15, 24), lamp: scK(.94, .07, 85) };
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
  el.scDraw = () => { const W = Math.round(el.clientWidth), H = Math.round(el.clientHeight); if (W && H) { const P = scPal(); w = W; el.style.backgroundColor = P.veil; draw(el, W, H, P); } };
  sizeSoon(el, () => { if (el.clientWidth && Math.abs(el.clientWidth - w) > 2) el.scDraw(); });
  if (typeof IntersectionObserver === 'function') new IntersectionObserver((es) => el.classList.toggle('pn-rest', !es[es.length - 1].isIntersecting)).observe(el);
  return el;
}
function scDrag(el, on, move, done) {                                     // a sideways drag (or a tap); up and down still scrolls the page
  let live = false;
  el.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || !on(e)) return; live = true; try { el.setPointerCapture(e.pointerId); } catch { /* an old browser */ } move(e); });
  el.addEventListener('pointermove', (e) => { if (live) move(e); });
  for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, () => { if (live) { live = false; done(k === 'pointerup'); } });
}
// a row that is walked sideways and made again (fresh numbers, a budget changed): it stands where it stood a moment ago; else what is chosen is in sight
const scWas = {};
function scRow(row, k) {
  row.addEventListener('scroll', () => { scWas[k] = [row.scrollLeft, Date.now()]; }, { passive: true }); let put = false;
  return (x, w) => { if (put) return; put = true; const s = scWas[k]; row.scrollLeft = s && Date.now() - s[1] < 4000 ? s[0] : x + w <= row.clientWidth ? 0 : x - (row.clientWidth - w) / 2; };
}
const scAt = (e, el) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

// ------------------------------------------------------------------ 月曆：山路和月亮
// The path is this month's money: what came in less what went out, day by day (what the calendar already shows); after today, what is known to be coming. The moon is that night's own.
const scMoonAge = (t) => ((t / 864e5 + 2440587.5 - 2451550.1) / 29.530588853 % 1 + 1) % 1, scMoonName = (a) => (a < .03 || a > .97 ? '新月' : a < .22 ? '眉月' : a < .28 ? '上弦月' : a < .47 ? '盈凸月' : a < .53 ? '滿月' : a < .72 ? '虧凸月' : a < .78 ? '下弦月' : '殘月');
function scMoon(P, a, r) {
  const w = a > .5, p = w ? 1 - a : a, rx = Math.abs(Math.cos(2 * Math.PI * p)) * r;
  return `<circle r="${r + 2.5}" fill="${P.light()}" opacity="${P.d ? 0 : .9}"/><g transform="rotate(-18)${w ? ' scale(-1,1)' : ''}"><circle r="${r}" fill="${P.d ? P.area(1, .45) : P.area(2, .55)}"/><path d="M0,${-r}A${r},${r} 0 0 1 0,${r}A${scN(rx)},${r} 0 0 ${p < .25 ? 0 : 1} 0,${-r}Z" fill="${P.lamp}"/>${p > .3 ? `<g fill="${scK(.86, .06, 85, .8)}"><circle cx="${scN(r * .4)}" cy="${scN(-r * .3)}" r="${scN(r * .17)}"/><circle cx="${scN(r * .5)}" cy="${scN(r * .3)}" r="${scN(r * .12)}"/></g>` : ''}</g>`;
}
// 1.81.113 (使用者 2026-12-27 12:01「如果我想知道特定日期 需要一直點 有點麻煩」): the month's own days stand in the mountain under the path (app-calendar.js: the grid of the plain page), one tap each; the path
// is the top of that mountain. Drawn once: the walker, the moon and the words are parts of their own that only move — made anew at every step of a finger, an iPhone left pieces of the last words behind.
function scMan(P) {                                                       // the one who walks the path and the street, with a lantern (48 x 52, standing at 24, 44)
  const id = `sm${++scIds}`, dark = P.area(6);
  return scSvg(48, 52, `<defs><radialGradient id="${id}"><stop stop-color="${scK(.97, .06, 88, .75)}"/><stop offset=".4" stop-color="${scK(.97, .05, 88, .26)}"/><stop offset="1" stop-color="${scK(.97, .04, 88, 0)}"/></radialGradient></defs><circle cx="24" cy="28" r="24" fill="url(#${id})"/><g transform="translate(24,44)"><ellipse cy="1" rx="11" ry="3.5" fill="${P.area(6, .5)}"/><path d="M-9,0q-1,-20 9,-21q10,1 9,21z" fill="${P.K}"/><path d="M0,-21q10,1 9,21h-5q1,-14 -4,-21z" fill="${P.area(6, .3)}"/><circle cy="-26" r="7.5" fill="${P.light()}"/><path d="M-9,-28q9,-13 18,0q-9,-4 -18,0z" fill="${P.key(P.d ? .62 : .36)}"/><path d="M8,-12h8" stroke="${dark}" stroke-width="2"/><rect x="13" y="-13" width="7" height="10" rx="3" fill="${P.lamp}" stroke="${dark}" stroke-width="1.2"/></g>`, '');
}
// d = { y, m, days: {iso: {income, expense, net}}, ups: {iso: [..]}, evs: {iso: [..]}, today, sel, base, at(iso) while a finger goes along, pick(iso) once it is let go, earth(top, foot, words) the colours below }
function sceneHill(d) {
  const N = new Date(d.y, d.m, 0).getDate(), iso = (n) => `${d.y}-${String(d.m).padStart(2, '0')}-${String(n).padStart(2, '0')}`, hid = isHidden(), ym = iso(1).slice(0, 7), now = d.today.slice(0, 7) === ym ? +d.today.slice(8) : d.today.slice(0, 7) > ym ? N : 0;
  const upSum = (u) => u.reduce((s, x) => s + (x.base_amount == null || x.type === 'transfer' ? 0 : x.type === 'income' ? x.base_amount : -x.base_amount), 0), sum = []; let v = 0, top = null; const bills = [];
  for (let n = 1; n <= N; n++) {
    const g = d.days[iso(n)], up = n > now ? upSum(d.ups[iso(n)] || []) : 0; v += (g ? g.net : 0) + up; sum.push(v);
    if (g && g.income > 0 && (!top || g.income > top[1])) top = [n, g.income]; if (up < 0) bills.push([n, up]);
  }
  const signs = bills.sort((a, b) => a[1] - b[1]).slice(0, 4).map((b) => b[0]), most = Math.max(1, ...Object.values(d.days).filter((g) => g.key.slice(0, 7) === ym).map((g) => g.expense || 0));
  let day = d.sel && d.sel.slice(0, 7) === ym ? +d.sel.slice(8) : now || 1, pos = day, geo = null, raf = 0, said = 0;
  const id = `sh${++scIds}`, wd = '日一二三四五六', age = (n) => scMoonAge(Date.UTC(d.y, d.m - 1, n, 12)), when = () => `${d.m}/${day} 週${wd[new Date(d.y, d.m - 1, day).getDay()]}`;
  const moon = h('div', { class: 'pn-moon', 'aria-hidden': 'true' }), man = h('div', { class: 'pn-man', 'aria-hidden': 'true' }), say = h('div', { class: 'pn-say', 'aria-hidden': 'true' }, h('span'), h('b'), h('small'));
  const words = () => { const g = d.days[iso(day)], u = day > now ? upSum(d.ups[iso(day)] || []) : 0; return [`${when()}・${scMoonName(age(day))}`, g && g.expense ? num(g.expense, d.base) : day > now ? '還沒到' : '沒有花錢', u ? `排定 ${num(Math.abs(u), d.base)}` : g && Math.round(sum[day - 1]) === Math.round(g.net) ? '' : `這個月到這天 ${num(sum[day - 1], d.base, true)}`]; };      // (1.81.141: on the 1st the month so far is that day, which the page says beside it)
  const put = (up = 0) => {                                              // the walker on the path, the moon over it, what is said of the day
    if (!geo) return; const { W, H, X, yAt, P } = geo, x = X(pos), t = (pos - 1) / (N - 1);
    man.style.transform = `translate3d(${scN(x - 24)}px,${scN(yAt(x) - 44 - up)}px,0)`; moon.style.transform = H > 130 ? `translate3d(${scN(W * .54 + t * (W * .46 - 62))}px,${scN(H * .1 + 12 - Math.sin(t * Math.PI) * 12)}px,0)` : `translate3d(${scN(W * .3 + t * (W * .7 - 62))}px,${scN(12 - Math.sin(t * Math.PI) * 9)}px,0) scale(.86)`;
    if (said === day) return; said = day; const w = words(); el.querySelectorAll('[data-n]').forEach((g) => { g.style.opacity = Math.abs(g.dataset.n - day) < 2 ? 0 : 1; });      // (a sign steps aside for the walker)
    w.forEach((x, i) => { say.children[i].textContent = x; });
    moon.replaceChildren(scSvg(50, 50, `<g transform="translate(25,25)">${scMoon(P, age(day), 19)}</g>`, '')); el.setAttribute('aria-valuenow', String(day)); el.setAttribute('aria-valuetext', `${w[0]}，${w[1]}，${w[2]}`);
  };
  const walk = (to) => { cancelAnimationFrame(raf); const from = pos, far = Math.abs(to - from), t0 = performance.now(), ms = Math.min(640, 170 + far * 40); day = to; if (el.classList.contains('pn-calm') || far < .05) { pos = to; put(); return; }
    const f = (t) => { const q = scLim((t - t0) / ms, 0, 1), e = q < .5 ? 2 * q * q : 1 - (2 - 2 * q) ** 2 / 2; pos = from + (to - from) * e; put(q < 1 ? Math.abs(Math.sin(q * Math.PI * Math.min(9, 1 + far))) * 3 : 0); if (q < 1 && el.isConnected) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); };
  const el = scBox('pn-hill', (box, W, H, P) => {
    const M = P.earth, lo = Math.min(...sum), hi = Math.max(...sum), span = hi - lo || 1, X = (n) => 16 + (n - 1) / (N - 1) * (W - 32), y0 = H > 130 ? Math.max(82, H * .52) : 47, y1 = H - 11, Y = (i) => (hid || hi === lo ? (y0 + y1) / 2 + Math.sin(i / 4.5) * (y1 - y0) * .3 : y1 - (sum[i] - lo) / span * (y1 - y0)), pts = sum.map((_, i) => [X(i + 1), Y(i)]), ridge = scSmooth(pts);
    const far = (s, at, amp) => { const p = []; for (let i = 0; i <= 12; i++) p.push([i / 12 * W, H * at - Math.abs(Math.sin(i * 1.37 + s)) * amp - scRnd(i + s) * amp * .45]); return `M0,${H}L${scSmooth(p)}L${W},${H}Z`; };
    let stars = ''; for (let n = 1; n <= N; n++) { const g = d.days[iso(n)]; if (!g || !(g.expense > 0)) continue; const s = hid ? .8 : .45 + Math.sqrt(g.expense / most) * .9; stars += `<path transform="translate(${scN(H > 130 ? W * .4 + scRnd(n) * (W * .6 - 14) : 14 + scRnd(n) * (W - 28))},${scN(10 + scRnd(n + 30) * H * .38)}) scale(${scN(s)})" d="M0,-5Q.8,-.8 5,0Q.8,.8 0,5Q-.8,.8 -5,0Q-.8,-.8 0,-5Z" fill="${M.star}"/>`; }
    let trees = ''; for (let i = 0; i < (W > 700 ? 26 : 13); i++) { const at = 1 + scRnd(i + 9) * (N - 1.01), k = Math.floor(at) - 1, ty = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * (at - 1 - k), room = H - ty; if (room < 24) continue; const by = ty + 15 + scRnd(i + 50) * (room - 15), s = 9 + scRnd(i + 80) * 8;
      trees += `<path d="M${scN(X(at))},${scN(by - s)}l${scN(s * .36)},${scN(s * .62)}h${scN(-s * .14)}l${scN(s * .2)},${scN(s * .38)}h${scN(-s * .84)}l${scN(s * .2)},${scN(-s * .38)}h${scN(-s * .14)}z" fill="${M.tree(.42)}"/>`; }
    const past = pts.slice(0, Math.max(1, now)), next = pts.slice(Math.max(0, now - 1)), dark = M.tree(.9), foot = M.foot, deep = M.deep, amp = H * .3;
    box.replaceChildren(scSvg(W, H, `<defs>${scGrad(id + 'm', M.sky[0], M.sky[1])}${scGrad(id + '1', M.far1[0], M.far1[1])}${scGrad(id + '2', M.far2[0], M.far2[1])}<linearGradient id="${id}n" gradientUnits="userSpaceOnUse" y1="${scN(y0)}" x2="0" y2="${H}"><stop stop-color="${M.top}"/><stop offset="1" stop-color="${foot}"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#${id}m)"/>${stars}<path d="${far(1.2, .92, amp)}" fill="url(#${id}1)"/><path d="${far(4.1, 1, amp)}" fill="url(#${id}2)"/><path d="M0,${H}L0,${scN(pts[0][1])}L${ridge}L${W},${scN(pts[N - 1][1])}V${H}Z" fill="url(#${id}n)"/>${trees}
${now > 1 ? `<path d="M${scSmooth(past)}" fill="none" stroke="${P.light()}" stroke-width="4" stroke-linecap="round"/>` : ''}${next.length > 1 ? `<path d="M${scSmooth(next)}" fill="none" stroke="${P.light()}" stroke-width="3.5" stroke-linecap="round" stroke-dasharray=".1 9"/>` : ''}
${signs.map((n) => `<g data-n="${n}" transform="translate(${scN(X(n))},${scN(pts[n - 1][1])}) scale(${W > 500 ? .9 : .72})"><path d="M0,0v-18" stroke="${dark}" stroke-width="2.4"/><path d="M-8,-18h16l4.5,-5 -4.5,-5h-16z" fill="${P.light()}" stroke="${dark}" stroke-width="1.4"/></g>`).join('')}
${Object.keys(d.evs).filter((k) => k.slice(0, 7) === ym).slice(0, 14).map((k) => { const n = +k.slice(8); return `<g data-n="${n}" transform="translate(${scN(X(n))},${scN(pts[n - 1][1] + 1)}) scale(${W > 500 ? 1 : .8})"><path d="M-9,0L0,-13.5 9,0z" fill="${P.key(P.d ? .74 : .66)}" stroke="${P.light()}" stroke-width="1.6" stroke-linejoin="round"/><path d="M-3,0L0,-7 3,0z" fill="${P.lamp}"/></g>`; }).join('')}
${top && !hid ? `<g transform="translate(${scN(X(top[0]))},${scN(pts[top[0] - 1][1])})"><path d="M0,0v-27" stroke="${dark}" stroke-width="2.4"/><path d="M0,-27q8,-5 16,0t8,0v11q-8,5 -16,0t-8,0z" fill="${P.key(P.d ? .8 : .62)}"/></g>` : ''}<path id="${id}p" d="M${ridge}" fill="none"/>`, `${d.m} 月的錢，一天一天`), moon, man, say);
    man.replaceChildren(scMan(P));
    // (where the path is over each place: asked of the path itself, once)
    const way = box.querySelector(`#${id}p`), len = way.getTotalLength(), at = Array.from({ length: 121 }, (_, i) => { const p = way.getPointAtLength(len * i / 120); return [p.x, p.y]; });
    const yAt = (x) => { let i = 1; while (i < 120 && at[i][0] < x) i++; const [ax, ay] = at[i - 1], [bx, by] = at[i]; return ay + (by - ay) * (bx > ax ? scLim((x - ax) / (bx - ax), 0, 1) : 0); };
    geo = { W, H, X, yAt, P }; said = 0; el.style.setProperty('--pn-ink', P.ink); el.style.setProperty('--pn-halo', P.halo); if (d.earth) d.earth(foot, deep, M.ink); put();
  });
  el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-valuemin', '1'); el.setAttribute('aria-valuemax', String(N)); el.setAttribute('aria-label', '哪一天'); el.setAttribute('aria-valuenow', String(day));
  let chosen = day; const pick = () => { if (day !== chosen) { chosen = day; d.pick(iso(day)); } };
  scDrag(el, () => true, (e) => { cancelAnimationFrame(raf); pos = scLim((scAt(e, el)[0] - 16) / (el.clientWidth - 32) * (N - 1) + 1, 1, N); const n = Math.round(pos), other = n !== day; day = n; put(); if (other && d.at) d.at(iso(n)); }, () => { walk(day); pick(); });
  el.addEventListener('keydown', (e) => { const s = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (s) { e.preventDefault(); walk(scLim(day + s, 1, N)); if (d.at) d.at(iso(day)); clearTimeout(el.t); el.t = setTimeout(pick, 400); } });
  el.scDay = (n) => { chosen = n; walk(n); };                             // (a tap on a day below)
  return el;
}

// ------------------------------------------------------------------ 投資：氣球、海和股利的雨
// The water is what was paid. A balloon over it has gained, one under it has lost, by as much as it is away from it; the larger, the more it is worth. 「加上股利」 lets the dividends rain and
// each balloon goes up by what it was paid.
// 1.81.113 (使用者 2026-12-27 12:01「都可以再優化的更好」: half the picture was empty water, and nothing said how much a balloon had gained): the water finds its own level — low with nothing under it, high with
// everything under it — each stock has a lane of its own (a tag under its balloon: name, how much, and under water how far up it has to go), and what is not drawn is named with the reason.
function sceneSea(first, act) {
  let board = first; const st = (S.scSea = S.scSea || { on: null, div: false, m: null }), base = S.st.base, rates = rateTable(); let wet = false, was = {}, wide = 0;
  const held = () => board.positions.filter((p) => p.shares > 0), can = (p) => p.value != null && p.ret != null && p.cost > 0 && rates[p.currency] > 0, called = (p) => p.name || p.symbol;
  const list = () => held().filter(can).map((p) => { const k = rates[p.currency], gain = p.pnl + (st.div ? p.dividends || 0 : 0); return { p, v: p.value * k, gain: gain * k, up: st.div ? gain / p.cost : p.ret }; }).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const lost = () => held().filter((p) => !can(p)).map((p) => `${called(p)}（${p.value == null ? '還沒有股價' : p.cost > 0 ? `沒有 ${p.currency} 的匯率` : '沒有成本'}）`);
  const hue = (p, i) => { const c = scLch(accLook(acct(p.account_id) || { name: p.account }).color); return c[1] > .03 && accLook(acct(p.account_id) || { name: '' }).custom ? c[2] : (15 + i * 47) % 360; };
  const pct = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(Math.abs(v) < .1 ? 1 : 0)}%`, need = (up) => 1 / (1 + up) - 1, back = (up) => `${(need(up) * 100).toFixed(need(up) < .1 ? 1 : 0)}%`;
  const months = () => { const t = new Date(), out = []; for (let i = 11; i >= 0; i--) { const x = new Date(t.getFullYear(), t.getMonth() - i, 1); out.push({ k: ymd(x).slice(0, 7), n: x.getMonth() + 1, v: 0, who: new Map() }); }
    (board.dividends || []).forEach((q) => { const o = out.find((x) => x.k === String(q.time).slice(0, 7)); if (!o) return; const v = Number(q.amount) * (rates[q.currency] || 0), p = board.positions.find((x) => x.account_id === q.account_id), name = (p && called(p)) || ''; o.v += v; if (name) o.who.set(name, (o.who.get(name) || 0) + v); }); return out; };
  const wave = (A, W, H, fill, cls) => { let o = 'M0,0'; for (let i = 0; i < 8; i++) o += `q${W / 4},${i % 2 ? A : -A} ${W / 2},0`; return scPart(`<svg class="pn-wave ${cls}" viewBox="0 ${-A} ${W * 2} ${H + A}" preserveAspectRatio="none" style="width:200%;height:${H + A}px;margin-top:${-A}px;animation-delay:${scSince(cls === 'front' ? 14 : 22)}s" aria-hidden="true">${fill[1]}<path d="${o}V${H}H0Z" fill="${fill[0]}"/></svg>`); };
  const card = h('div', { class: 'pn-card pn-two' }), id = `ss${++scIds}`, L = Object.fromEntries(['sky', 'high', 'back', 'low', 'front', 'tags', 'rain'].map((k) => [k, h('div', { class: `pn-lay ${k}` })])), deep = h('div', { class: 'pn-deep' }, Object.values(L)), row = h('div', { class: 'pn-street' }, deep), place = scRow(row, 'sea'), note = h('div', { class: 'pn-note', 'aria-hidden': 'true' }), top = h('div', { class: 'pn-top2' }, note);
  const el = scBox('pn-sea', (box, W, H, P) => {
    const all = list(), n = all.length, lane = n <= Math.floor(W / 88) ? Math.min(190, W / Math.max(1, n)) : 92, two = (p) => [...called(p)].reduce((w, ch) => w + (ch.charCodeAt(0) > 255 ? 12.6 : 7.2), 0) > lane - 22, CW = Math.max(W, Math.round(lane * n)), x0 = (CW - lane * n) / 2, hid = isHidden(), mx = n ? all[0].v : 1, under = all.filter((x) => x.up < 0).length;
    const y0 = Math.round(!under ? H - (n ? 46 : 90) : under === n ? 104 : H - 164), big = scLim(lane / 2 - 5, 24, 46), R = all.map((x) => 21 + (hid ? .6 : Math.sqrt(x.v / mx)) * (big - 21)), max = Math.max(.08, ...all.map((x) => x.up)), min = Math.max(.08, ...all.map((x) => -x.up));
    const xs = all.map((_, i) => x0 + (i + .5) * lane), ys = all.map((x, i) => { const r = R[i] * 1.1; if (x.up >= 0) { const lo = y0 - r - 8, hi = Math.min(lo, 76 + r); return lo - scLim(x.up / max, 0, 1) * (lo - hi); } const hi = y0 + r + 18, lo = H - r - (two(x.p) ? 88 : 72); return hi + scLim(-x.up / min, 0, 1) * Math.max(0, lo - hi); });
    if (!all.some((x) => x.p.account_id === st.on)) st.on = n ? all[0].p.account_id : null;
    deep.style.width = `${CW}px`; place(x0 + Math.max(0, all.findIndex((x) => x.p.account_id === st.on)) * lane, lane); const fresh = !wide || wide !== CW; wide = CW;
    const cloud = (x, y, s) => `<path transform="translate(${scN(x)},${scN(y)}) scale(${s})" d="M0,0q2,-20 22,-17q8,-20 28,-11q18,-6 21,14q14,1 13,14z"/>`;
    L.sky.replaceChildren(scSvg(CW, H, `<defs>${scGrad(id + 'k', P.light(0), P.d ? P.area(1, .3) : P.light(.5))}</defs><rect width="${CW}" height="${scN(y0 + 8)}" fill="url(#${id}k)"/><g fill="${P.light()}" opacity="${P.d ? .14 : .6}">${[.12, .46, .8].map((q, i) => cloud(CW * q, 92 + scRnd(i + 4) * 60, .9 - i * .12)).join('')}</g>`, `${all.map((x) => `${called(x.p)} ${pct(x.up)}`).join('，')}`));
    const g = (k, a, b) => [`url(#${id}${k})`, `<defs>${scGrad(id + k, a, b)}</defs>`];
    L.back.replaceChildren(wave(9, CW, H, g('1', P.sea(0, .7), P.sea(1, .85)), 'back')); L.front.replaceChildren(wave(8, CW, H, g('2', P.sea(1, .55), P.sea(2, .84)), 'front'));
    for (const [k, y] of [['back', y0], ['front', y0 + 13]]) { L[k].style.transition = fresh ? 'none' : ''; L[k].style.transform = `translate3d(0,${y}px,0)`; }
    const tone = (k) => { const c = scLch(getComputedStyle(document.documentElement).getPropertyValue(k).trim() || '#888'); return scK(.38, Math.max(.1, c[1]), c[2]); }, col = { up: tone('--tw-up'), down: tone('--tw-down') };      // (the balloons are light on a dark page too: the figure on them stays dark)
    const balls = all.map((x, i) => {
      const r = R[i], up = x.up >= 0, hh = hue(x.p, i), key = x.p.account_id, name = called(x.p), on = key === st.on, tall = Math.ceil(r * 2.2 + 24), w = Math.ceil(r * 2 + 14), at = `translate3d(${scN(xs[i] - w / 2)}px,${scN(ys[i] - r * 1.1 - 5)}px,0)`, gid = `${id}b${i}`, words = pct(x.up);
      const b = h('button', { type: 'button', class: `pn-ball${on ? ' on' : ''}`, 'data-id': String(key), 'aria-label': `${name} ${words}${up ? '' : `，漲 ${back(x.up)} 回本`}`, 'aria-pressed': String(on), style: `width:${w}px;height:${tall}px;transform:${at}` }, scPart(`<svg viewBox="${-w / 2} ${scN(-r * 1.1 - 5)} ${w} ${tall}" style="animation-delay:${scN(scSince(9.2) - i * .9)}s"><defs><radialGradient id="${gid}" cx=".34" cy=".28" r=".85"><stop stop-color="${P.own(hh, .95, .04)}"/><stop offset=".5" stop-color="${P.own(hh, P.d ? .82 : .85, .08)}"/><stop offset="1" stop-color="${P.own(hh, P.d ? .66 : .7, .1)}"/></radialGradient></defs>
<path d="M0,${scN(r * 1.1)}v16" fill="none" stroke="${P.light()}" stroke-width="1.8" opacity=".85"/>${on ? `<ellipse rx="${scN(r + 4.5)}" ry="${scN(r * 1.1 + 4)}" fill="none" stroke="${P.light()}" stroke-width="3"/>` : ''}<path d="M-4,${scN(r * 1.1 + 4)}l4,-6 4,6z" fill="${P.own(hh, .55, .1)}"/><ellipse rx="${scN(r)}" ry="${scN(r * 1.1)}" fill="url(#${gid})"/><path d="M${scN(-r * .66)},${scN(-r * .42)}q${scN(r * .12)},${scN(-r * .34)} ${scN(r * .46)},${scN(-r * .42)}" fill="none" stroke="#fff" stroke-width="${scN(r * .12)}" stroke-linecap="round" opacity=".85"/><text y="${scN(r * .16 + 4)}" text-anchor="middle" font-size="${scN(scLim(r * .5, 12.5, 18))}" font-weight="600" fill="${hid ? scK(.3, .03, 260) : x.up > 0 ? col.up : x.up < 0 ? col.down : scK(.3, .03, 260)}">${words}</text></svg>`));
      const t = h('div', { class: `pn-chip${on ? ' on' : ''}`, 'data-id': String(key), style: `max-width:${Math.round(lane - 2)}px;transform:translate3d(${scN(xs[i])}px,${scN(ys[i] + r * 1.1 + 14)}px,0) translateX(-50%)` }, h('b', null, name), h('span', null, num(Math.round(x.gain), base, true)), up ? null : h('span', { class: 'need' }, `漲 ${back(x.up)} 回本`));
      const rise = up ? null : h('i', { class: 'pn-rise', style: `left:${scN(xs[i] - 1)}px;top:${y0 + 6}px;height:${scN(Math.max(0, ys[i] - r * 1.1 - y0 - 8))}px` });
      if (was[key] && !fresh) [[b, 0], [t, 1]].forEach(([q, k]) => { const to = q.style.transform; q.scTo = to; if (was[key][k] === to) return; q.style.transition = 'none'; q.style.transform = was[key][k]; requestAnimationFrame(() => requestAnimationFrame(() => { q.style.transition = ''; q.style.transitionDelay = wet ? '1s' : '0s'; q.style.transform = to; })); });
      return { b, t, rise, up, key };
    });
    was = Object.fromEntries(balls.map((q) => [q.key, [q.b.scTo || q.b.style.transform, q.t.scTo || q.t.style.transform]]));
    L.high.replaceChildren(...balls.filter((q) => q.up).map((q) => q.b)); L.low.replaceChildren(...balls.filter((q) => !q.up).flatMap((q) => [q.rise, q.b])); L.tags.replaceChildren(...balls.map((q) => q.t));
    L.rain.replaceChildren(...(wet ? [scPart(`<svg class="pn-rain" viewBox="0 0 ${CW} ${H}" aria-hidden="true">${Array.from({ length: 44 }, (_, i) => { const x = scN(scRnd(i + 7) * CW), t = scN(scRnd(i) * 1.1); return `<line style="animation-delay:${t}s" x1="${x}" x2="${scN(x - 4)}" y1="${scN(y0 - 18)}" y2="${scN(y0 - 2)}" stroke="${P.light()}" stroke-width="2.4" stroke-linecap="round"/><ellipse style="animation-delay:${scN(t + .85)}s" cx="${scN(x - 4)}" cy="${scN(y0 + 6 + scRnd(i + 3) * 26)}" rx="22" ry="6" fill="none" stroke="${P.light()}" stroke-width="2"/>`; }).join('')}</svg>`)] : []));
    const cost = all.reduce((s, x) => s + x.p.cost * rates[x.p.currency], 0), gain = all.reduce((s, x) => s + x.gain, 0);
    note.replaceChildren(...(n ? [h('span', null, '庫存市值'), h('b', null, num(board.totals.value, base)), h('span', null, `${gain >= 0 || hid ? '共賺' : '共賠'} ${num(Math.round(Math.abs(gain)), base)}${hid ? '' : `（${pct(gain / cost)}）`}`)] : []));
    for (const [k, v] of [['halo', P.halo], ['ink', P.ink]]) el.style.setProperty(`--pn-${k}`, v);
    for (const b of seg.children) b.setAttribute('aria-pressed', String((b.dataset.v === '1') === st.div));
    say(all);
  });
  const seg = h('div', { class: 'seg pn-seg', role: 'group', 'aria-label': '算不算股利' }, [['', '只看漲跌'], ['1', '加上股利']].map(([k, l]) => h('button', { type: 'button', 'data-v': k, onclick: () => { if (st.div === !!k) return; st.div = !!k; wet = st.div && !matchMedia('(prefers-reduced-motion: reduce)').matches; el.scDraw(); wet = false; } }, l)));
  top.append(seg); el.append(row, top);
  const say = (all) => {
    const x = all.find((q) => q.p.account_id === st.on), ms = months(), most = Math.max(...ms.map((q) => q.v)), sum = ms.reduce((s, q) => s + q.v, 0), no = lost(); if (st.m == null || !ms[st.m]) st.m = ms.reduce((b, q, i) => (q.v > 0 ? i : b), 11);
    if (!x) { card.replaceChildren(h('p', { class: 'hint' }, held().length ? '還沒有股價，更新股價後氣球就會出現。' : '還沒有持股。買進第一檔之後，這裡會有一顆氣球。')); return; }
    const p = x.p, c = p.currency, m = ms[st.m], who = [...m.who].sort((a, b) => b[1] - a[1]).slice(0, 3).map((q) => q[0]), line = (l, v, cls) => h('div', { class: 'pn-row' }, h('span', null, l), h('b', { class: `num ${cls || ''}` }, v)), gain = p.pnl + (st.div ? p.dividends || 0 : 0);
    card.replaceChildren(h('div', { class: 'pn-row pn-big' }, h('b', null, called(p)), h('b', { class: `num ${gain > 0 ? 'tw-up' : gain < 0 ? 'tw-down' : ''}` }, pct(x.up))), line('現在的價值', `${num(p.value, c)}${ccyTail(c)}`), line(p.pnl >= 0 ? '比買的時候多' : '比買的時候少', num(p.pnl, c, true), p.pnl > 0 ? 'tw-up' : p.pnl < 0 ? 'tw-down' : ''), p.dividends ? line('領過的股利', num(p.dividends, c, true)) : null,
      x.up < 0 ? line('回本', `再漲 ${back(x.up)}${isHidden() ? '' : `，股價到 ${fmtRate(roundTo((p.price || p.value / p.shares) * (1 + need(x.up)), 2))}`}`) : null,
      h('div', { class: 'row-inline pn-acts' }, h('button', { class: 'btn sm', type: 'button', onclick: () => act.pick('buy', p) }, '買進'), h('button', { class: 'btn sm', type: 'button', onclick: () => act.pick('sell', p) }, '賣出'), h('button', { class: 'btn sm ghost', type: 'button', onclick: () => act.trend(p) }, '走勢')),
      sum > 0 ? h('div', { class: 'pn-drops', role: 'group', 'aria-label': '最近 12 個月的股利' }, ms.map((q, i) => { const b = h('button', { type: 'button', 'aria-pressed': String(i === st.m), 'aria-label': `${q.n} 月股利 ${num(Math.round(q.v), base)}`, onclick: () => { st.m = i; say(all); } }); b.append(scPart(`<svg viewBox="-12 -24 24 26" style="height:${q.v ? Math.round(isHidden() ? 24 : 12 + 24 * Math.sqrt(q.v / most)) : 8}px" aria-hidden="true"><path d="${q.v ? 'M0,-23q11,13 9,17a9,9 0 0 1 -18,0q-2,-4 9,-17z' : 'M-3,-4a3,3 0 1 0 6,0a3,3 0 1 0 -6,0'}"/></svg>`), String(q.n)); if (q.v) b.classList.add('has'); return b; })) : null,
      sum > 0 ? h('p', { class: 'hint' }, m.v ? `${m.n} 月領 ${num(Math.round(m.v), base)}${who.length ? `，來自${who.join('、')}` : ''}。` : `${m.n} 月沒有股利。`, `最近 12 個月共 ${num(Math.round(sum), base)}。`) : null, no.length ? h('p', { class: 'hint' }, `沒有畫出來的：${no.join('、')}`) : null);
  };
  row.addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) { st.on = +b.dataset.id; el.scDraw(); } });
  const whole = h('div', { class: 'pn-sec' }, el, card); whole.scUpdate = (b) => { board = b; el.scDraw(); }; return whole;
}

// ------------------------------------------------------------------ 換匯：兩個瓶子和匯率的浪
// The left bottle is the account the money leaves, the right one where it goes, both on one scale (their worth at this rate). Pull the right surface up and the amount goes into the form under it;
// typing in the form moves the bottles. Over them, the last days' rate and what yours cost on average.
// 1.81.113 (使用者 2026-12-27 12:01「都可以再優化的更好」: the picture did not say how much was being exchanged, nor whether this is a good day for it): what leaves and what arrives stand under the bottles, the
// rate says how it compares with the last days (with their highest and lowest), and a few amounts are one tap away.
// k = { from: {name, ccy, bal}, to: {..}, buying, rate(): number, none(): {t, s, acts} (what to say without a rate), amount(): number, set(amount), setTo(amount), digits(ccy) }
function sceneTank(k) {
  let hist = [], asked = false, avg = null, live = false, geo = null, days = 0; const id = `st${++scIds}`, nice = (v) => { const p = 10 ** Math.floor(Math.log10(Math.max(v, 1e-6))), m = v / p; return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p; }, near = (v) => { const p = 10 ** Math.floor(Math.log10(v)), m = v / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
  const get = (a) => { const r = k.rate(); return r > 0 ? (k.buying ? a / r : a * r) : 0; }, cap = () => Math.max(k.from.bal, k.amount(), 0), step = () => Math.max(nice(cap() / 60), 10 ** -k.digits(k.from.ccy)), far = k.buying ? k.to.ccy : k.from.ccy, home = k.buying ? k.from.ccy : k.to.ccy;
  const amt = (v, c) => num(roundTo(v, k.digits(c)), c), said = h('div', { class: 'pn-note pn-rate' }), out = h('div', { class: 'pn-move' }), inn = h('div', { class: 'pn-move in' }), tip = h('div', { class: 'pn-move tip' }), quick = h('div', { class: 'pn-quick', role: 'group', 'aria-label': '常用的金額' });
  // how today's rate stands among the last days': [words, good for this way round]
  const stand = (r) => {
    if (!(r > 0) || hist.length < 3) return null; const mean = hist.reduce((s, v) => s + v, 0) / hist.length, d = r / mean - 1, good = k.buying ? d < 0 : d > 0, lo = Math.min(...hist), hi = Math.max(...hist), span = `最近 ${days || hist.length} 天`;
    if (hi / lo < 1.0005) return null; if (k.buying ? r <= lo : r >= hi) return [`${span}${k.buying ? '最便宜' : '最高'}`, true]; if (k.buying ? r >= hi : r <= lo) return [`${span}${k.buying ? '最貴' : '最低'}`, false];
    return Math.abs(d) < .001 ? [`和${span}的平均差不多`, null] : [`比${span}的平均${k.buying ? (d < 0 ? '便宜' : '貴') : d > 0 ? '高' : '低'} ${(Math.abs(d) * 100).toFixed(Math.abs(d) < .0095 ? 2 : 1)}%`, good];
  };
  const el = scBox('pn-tank', (box, W, H, P) => {
    const hid = isHidden(), r = k.rate(), mv = Math.min(k.amount(), cap()), all = cap(), have = Math.max(0, k.to.bal), a = all > 0 ? (all - mv) / all : 0, full = have + get(all), b = full > 0 ? (have + get(mv)) / full : 0, A = hid ? .5 : a, B = hid ? .5 : b, on = mv > 0;
    const rs = hist.length > 1 ? hist.concat(r > 0 ? [r] : []) : [], lo = Math.min(...rs), hi = Math.max(...rs), room = (hi - lo) || hi * .002 || 1, mine = avg != null && rs.length && avg > lo - room * 1.2 && avg < hi + room * 1.2 ? avg : null, yl = Math.min(lo, mine == null ? lo : mine), yh = Math.max(hi, mine == null ? hi : mine), c0 = 66, c1 = 128, Y = (v) => c0 + (yh - v) / ((yh - yl) || 1) * (c1 - c0), pts = rs.map((v, i) => [12 + i / Math.max(1, rs.length - 1) * (W - 26), Y(v)]), curve = pts.length > 1 ? scSmooth(pts) : '';
    const bw = Math.min(W * .37, 170), gap = Math.min(W * .16, 110), x1 = W / 2 - gap / 2 - bw, x2 = W / 2 + gap / 2, top = asked && !rs.length ? 128 : 196, bh = H - top - 62, ly = (q) => top + 26 + (bh - 40) * (1 - q * .92);
    const shape = (x) => { const w = bw, t = w * .29; return `M${scN(x + t)},${scN(top)}h${scN(w - 2 * t)}v${scN(bh * .1)}q0,${scN(bh * .05)} ${scN(t * .55)},${scN(bh * .11)}q${scN(t * .45)},${scN(bh * .06)} ${scN(t * .45)},${scN(bh * .17)}v${scN(bh * .48)}q0,${scN(bh * .14)} ${scN(-w * .16)},${scN(bh * .14)}h${scN(-w * .68)}q${scN(-w * .16)},0 ${scN(-w * .16)},${scN(-bh * .14)}v${scN(-bh * .48)}q0,${scN(-bh * .11)} ${scN(t * .45)},${scN(-bh * .17)}q${scN(t * .55)},${scN(-bh * .06)} ${scN(t * .55)},${scN(-bh * .11)}z`; };
    const bottle = (i, x, q, sf, s) => { const y = ly(q); return `<clipPath id="${id}k${i}"><path d="${shape(x)}"/></clipPath><path d="${shape(x)}" fill="${P.light(P.d ? .1 : .42)}"/><g clip-path="url(#${id}k${i})"><path d="M${scN(x)},${scN(y - 3)}q${scN(bw / 4)},-7 ${scN(bw / 2)},0t${scN(bw / 2)},0V${H}H${scN(x)}Z" fill="${sf}" opacity=".6"/><path d="M${scN(x)},${scN(y + 3)}q${scN(bw / 4)},6 ${scN(bw / 2)},0t${scN(bw / 2)},0V${H}H${scN(x)}Z" fill="url(#${id}l${i})"/>${[.3, .64, .46].map((o, j) => `<circle cx="${scN(x + bw * o)}" cy="${scN(Math.min(top + bh - 14, y + 18 + j * 14))}" r="${2 + j}" fill="${P.light()}" opacity=".45"/>`).join('')}</g><path d="${shape(x)}" fill="none" stroke="${P.light()}" stroke-width="3" opacity=".95"/><path d="M${scN(x + bw * .1)},${scN(top + bh * .5)}v${scN(bh * .28)}M${scN(x + bw * .1)},${scN(top + bh * .42)}v.1" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".6"/><rect x="${scN(x + bw * .25)}" y="${scN(top - 8)}" width="${scN(bw * .5)}" height="11" rx="5.5" fill="${P.area(P.d ? 1 : 3)}"/>${scText(P, x + bw / 2, top - 33, 13.5, s[0], { a: 'middle' })}${scText(P, x + bw / 2, top - 15, String(s[1]).length > 9 ? 15 : 17, s[1], { a: 'middle' })}`; };
    const foot = top + bh, pipe = `M${scN(x1 + bw * .5)},${scN(foot - 5)}q0,22 22,22h${scN(x2 - x1 - 44)}q22,0 22,-22`, hiAt = pts[rs.indexOf(hi)], loAt = pts[rs.indexOf(lo)], last = pts[pts.length - 1], inside = (x, w) => scLim(x, w, W - w), flat = hi / lo < 1.0005;
    // (the average's words go where the curve and the two marks leave them room)
    const ay = mine == null ? 0 : Y(mine), at = [58, W / 2, W - 62].map((x) => [x, Math.min(...pts.filter((p) => Math.abs(p[0] - x) < 58).map((p) => Math.abs(p[1] - ay)), ...[hiAt, loAt].filter((p) => p && Math.abs(p[0] - x) < 74).map((p, i) => Math.abs(p[1] + (p === hiAt ? -12 : 14) - ay) * .8), 40)]).sort((p, q) => q[1] - p[1])[0][0];
    const pic = scSvg(W, H, `<defs>${scGrad(id + 'd', P.haze(1, .85), P.haze(0, 0))}${scGrad(id + 'l1', P.d ? P.area(1) : scK(.84, .018, P.a[0]), P.d ? P.area(3) : scK(.68, .028, P.a[0]))}${scGrad(id + 'l2', P.key(P.d ? .78 : .7), P.key(P.d ? .52 : .46))}</defs>${curve ? `<path d="M12,${c1 + 26}L${curve}V${c1 + 26}Z" fill="url(#${id}d)"/><path d="M${curve}" fill="none" stroke="${P.K}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
${mine != null && !flat ? `<line x1="12" x2="${W - 12}" y1="${scN(Y(mine))}" y2="${scN(Y(mine))}" stroke="${P.ink}" stroke-width="1.6" stroke-dasharray="2 6" stroke-linecap="round" opacity=".8"/>${scText(P, at, ay + (ay > (c0 + c1) / 2 ? 16 : -6), 12.5, `你的平均 ${fmtRate(Number(avg.toPrecision(5)))}`, { a: 'middle' })}` : ''}${curve && !flat ? `${scText(P, inside(hiAt[0], 34), hiAt[1] - 8, 12.5, `高 ${fmtRate(hi)}`, { a: 'middle' })}${scText(P, inside(loAt[0], 34), loAt[1] + 18, 12.5, `低 ${fmtRate(lo)}`, { a: 'middle' })}` : ''}${last ? `<circle cx="${scN(last[0])}" cy="${scN(last[1])}" r="6" fill="${P.K}" stroke="${P.light()}" stroke-width="2.6"/>` : ''}
<path d="${pipe}" fill="none" stroke="${P.light()}" stroke-width="15" opacity=".9"/><path d="${pipe}" fill="none" stroke="${P.key(.62)}" stroke-width="9"/><path class="${on ? 'pn-flow' : ''}" d="${pipe}" fill="none" stroke="${P.light()}" stroke-width="3" stroke-linecap="round" stroke-dasharray="4 14" opacity="${on ? .9 : 0}"/>
${bottle(1, x1, A, P.area(1), [k.from.name, `${on ? '剩 ' : ''}${amt(k.from.bal - mv, k.from.ccy)}`])}${bottle(2, x2, B, P.key(.84), [k.to.name, `${on ? '變成 ' : ''}${amt(k.to.bal + get(mv), k.to.ccy)}`])}<g transform="translate(${scN(x2 + bw / 2)},${scN(ly(B) + 2)})"><circle r="20" fill="${P.light()}"/><circle r="20" fill="none" stroke="${P.K}" stroke-width="2.5"/><path d="M-6,-4l6,-7 6,7M-6,4l6,7 6,-7" fill="none" stroke="${P.key(.42)}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`, `${k.from.name} 換 ${k.to.name}，換 ${amt(mv, k.from.ccy)} ${k.from.ccy}，拿到 ${amt(get(mv), k.to.ccy)} ${k.to.ccy}`);
    const old = el.querySelector(':scope > svg'); if (old) old.replaceWith(pic); else el.prepend(pic);      // (what the finger holds stays in the page)
    grip.style.cssText = `left:${Math.round(x2 - 8)}px;top:${Math.round(top)}px;width:${Math.round(bw + 16)}px;height:${Math.round(bh)}px`; geo = { y0: ly(0), y1: ly(1), have, full, all }; grip.setAttribute('aria-valuetext', `換 ${amt(mv, k.from.ccy)} ${k.from.ccy}`);
    const st = stand(r), help = r > 0 ? null : k.none(); said.replaceChildren(...(r > 0 ? [h('b', null, `1 ${far}＝${fmtRate(r)} ${home}`), st ? h('span', { class: st[1] == null ? '' : st[1] ? 'good' : 'bad' }, st[0]) : null, avg != null && mine == null ? h('span', null, `你的平均 ${fmtRate(Number(avg.toPrecision(5)))}`) : null, asked && hist.length < 2 ? h('span', null, '走勢從今天開始記，過幾天就看得到') : null].filter(Boolean) : [h('b', null, help.t), h('span', null, help.s)]));
    out.textContent = on ? `−${amt(mv, k.from.ccy)} ${k.from.ccy}` : ''; inn.textContent = on ? `+${amt(get(mv), k.to.ccy)} ${k.to.ccy}` : ''; tip.textContent = on || !(r > 0) || !(k.from.bal > 0) ? '' : '拉右邊的水面，或按下面的金額'; tip.style.cssText = `left:50%;top:${Math.round(foot + 27)}px`; for (const [e, x] of [[out, x1], [inn, x2]]) e.style.cssText = `left:${Math.round(x + bw / 2)}px;top:${Math.round(foot + 26)}px`;
    for (const [q, v] of [['halo', P.halo], ['ink', P.ink]]) el.style.setProperty(`--pn-${q}`, v); el.style.setProperty('--pn-good', scK(P.d ? .82 : .42, .11, 150)); el.style.setProperty('--pn-bad', P.bad); chips(r, mv, help);
  });
  const grip = h('div', { class: 'pn-grip no-pull', role: 'slider', tabindex: '0', 'aria-label': '要換多少' }), set = (v) => { const s = step(), n = roundTo(scLim(Math.round(v / s) * s, 0, k.from.bal), k.digits(k.from.ccy)); if (n !== k.amount()) k.set(n); };
  // amounts one tap away: about 3,000, 15,000 and 30,000 of the main currency, in round figures of the foreign one, and all there is
  const chips = (r, mv, help) => {
    quick.classList.toggle('pn-help', !!help); if (help) { quick.scKey = ''; quick.hidden = !help.acts.length; quick.replaceChildren(...help.acts.map(([w, f]) => h('button', { type: 'button', class: 'btn sm', onclick: f }, w))); return; }      // (no rate: what can be done about it)
    if (!(r > 0) || !(k.from.bal > 0)) { quick.replaceChildren(); quick.hidden = true; return; } quick.hidden = false; const most = k.buying ? k.from.bal / r : k.from.bal, one = home === 'TWD' ? 3000 : home === 'JPY' ? 15000 : 100, list = [...new Set([1, 5, 10].map((q) => near(one * q / r)))].filter((v) => isHidden() || v <= most * 1.0001), now = k.buying ? get(mv) : mv, key = `${list}|${far}`;
    if (quick.scKey !== key) { quick.scKey = key; const go = (b, f) => (b.getAttribute('aria-pressed') === 'true' ? k.set(0) : f());      // (the same one again: none)
      quick.replaceChildren(h('span', null, far), ...list.map((v) => h('button', { type: 'button', class: 'btn sm', 'data-v': v, 'aria-label': `${v} ${far}`, onclick: (e) => go(e.currentTarget, () => (k.buying ? k.setTo(v) : k.set(v))) }, v.toLocaleString('en-US'))), h('button', { type: 'button', class: 'btn sm', 'data-v': 'all', onclick: (e) => go(e.currentTarget, () => k.set(k.from.bal)) }, '全部')); }
    for (const b of quick.querySelectorAll('button')) { const v = b.dataset.v; b.setAttribute('aria-pressed', String(v === 'all' ? mv > 0 && mv >= k.from.bal : mv > 0 && Math.abs(now - v) < v * .0006)); }
  };
  scDrag(grip, () => !!geo && geo.full > 0 && k.rate() > 0 && k.from.bal > 0, (e) => { live = true; const q = scLim((geo.y0 - (e.clientY - el.getBoundingClientRect().top)) / (geo.y0 - geo.y1), 0, 1), got = Math.max(0, q * geo.full - geo.have); set(k.buying ? got * k.rate() : got / k.rate()); }, () => { if (live) { live = false; el.scDraw(); } });
  grip.addEventListener('keydown', (e) => { const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); set(k.amount() + s * step()); } });
  el.append(said, out, inn, tip, grip); const whole = h('div', { class: 'pn-sec' }, el, quick);
  whole.scDraw = el.scDraw; whole.scRates = (list, mine) => { if (list) { asked = true; const ok = list.filter((p) => Number(p.rate) > 0); hist = ok.map((p) => Number(p.rate)); days = ok.length > 1 ? Math.max(1, Math.round((new Date(ok[ok.length - 1].date) - new Date(ok[0].date)) / 864e5) + 1) : 0; } if (mine !== undefined) avg = mine; el.scDraw(); };
  return whole;
}

// ------------------------------------------------------------------ 分類：櫥窗街
// One shop for each category used this month or with a budget; the more was spent there, the bigger the shop. In its window stands the category's own picture, and the window fills up as its budget is used (over it: red).
// 1.81.113 (使用者 2026-12-27 12:01「這幾頁我覺得都可以再優化的更好」: three rows of shops with names cut short, the card of the chosen one off the screen): one street, walked sideways, with the card right under it.
// The shops are buttons that stay in the page, only their colours are drawn again: a finger on one never loses it. Hold a shop with a budget and carry it to another: that much of the monthly budget goes with it.
// k = { list: [{name, spent, limit, cap, n}], open(name) -> buttons, last(name) -> its latest entries, move(a, b, step), month: '12 月' }
function sceneTown(k) {
  const base = S.st.base, hid = isHidden(), most = Math.max(1, ...k.list.map((c) => c.spent)), card = h('div', { class: 'pn-card pn-shopcard' }), step = (() => { const s = k.list.reduce((t, x) => t + (x.cap || 0), 0) / 60, p = 10 ** Math.floor(Math.log10(Math.max(s, 1))), m = s / p; return Math.max(1, (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p); })();
  if (!k.list.some((x) => x.name === S.scShop)) S.scShop = k.list.length ? k.list[0].name : null;
  const cap = (c) => (c.limit > 0 ? c : c.year || { limit: 0, spent: 0 }), left = (c) => cap(c).limit - cap(c).spent, over = (c) => !hid && cap(c).limit > 0 && left(c) < 0, hue = k.list.map((c) => scLch(catLook(c.name).color)[2]), man = h('span', { class: 'pn-man', 'aria-hidden': 'true' });
  const shops = k.list.map((c, i) => {
    const big = hid ? .55 : Math.sqrt(c.spent / most), used = cap(c).limit > 0 ? (hid ? .5 : scLim(cap(c).spent / cap(c).limit, 0, 1)) : 0;      // (1.81.142: the jar of one with a budget for the year is the year's)
    return h('button', { type: 'button', class: `pn-shop${over(c) ? ' over' : ''}${c.spent > 0 ? '' : ' shut'}`, 'data-i': i, 'aria-pressed': String(c.name === S.scShop), style: isPhone() ? `--w:${Math.round(78 + big * 34)}px;--h:${Math.round(126 + big * 58)}px` : `--w:${Math.round(88 + big * 54)}px;--h:${Math.round(128 + big * 60)}px`,
      'aria-label': `${c.name}，花了 ${num(c.spent, base)}${cap(c).limit > 0 && !hid ? `，${c.limit > 0 ? '' : '今年'}${over(c) ? '超過' : '還有'} ${num(Math.abs(left(c)), base)}` : ''}`, onclick: (e) => { if (!e.detail) pick(i); } },      // (a key; a finger and the mouse: below)
    h('i', { class: 'roof' }), h('span', { class: 'win' }, used ? h('i', { style: `height:${scN(used * 100)}%` }) : null, catChip(c.name), c.times ? timesMarks(c.times) : null), h('b', null, c.name), h('span', { class: 'num' }, num(c.spent, base)));
  });
  const road = h('div', { class: 'pn-road' }, shops, man), row = h('div', { class: 'pn-street', role: 'group', 'aria-label': `${k.month}的類別` }, road), put = scRow(row, 'town');
  const el = scBox('pn-town', (box, W, H, P) => {
    const id = `sw${++scIds}`, n = scN, g = H - 30; let far = '', bulbs = '';
    for (let i = 0, x = -8; x < W; i++) { const w = 38 + scRnd(i + 3) * 46, t = 44 + scRnd(i + 11) * 62; far += `<path d="M${n(x)},${n(g)}V${n(g - t - 26)}${i % 3 ? `h${n(w)}` : `l${n(w / 2)},-15l${n(w / 2)},15`}V${n(g)}z" fill="${P.haze(i % 2, .6)}"/>`; for (let q = 0; q < 3; q++) if (scRnd(i * 7 + q) > .4) far += `<rect x="${n(x + 9 + q * 13)}" y="${n(g - t - 12 + (q % 2) * 15)}" width="6" height="8" rx="1" fill="${P.lamp}" opacity="${P.d ? .75 : .9}"/>`; x += w + 5; }
    const line = (x) => 17 + Math.sin(x / W * 2 * Math.PI) * 5 + Math.abs(Math.sin(x / 95 * Math.PI)) * 6; let wire = `M0,${n(line(0))}`; for (let x = 6; x <= W + 6; x += 6) wire += `L${x},${n(line(x))}`; for (let x = 24; x < W; x += 34) bulbs += `<circle cx="${x}" cy="${n(line(x) + 6)}" r="8" fill="${scK(.95, .07, 85, .32)}"/><circle cx="${x}" cy="${n(line(x) + 6)}" r="3.4" fill="${P.lamp}"/>`;
    const old = el.querySelector(':scope > svg'), pic = scSvg(W, H, `<defs>${scGrad(id, P.d ? P.area(3) : P.earth.road[0], P.d ? P.area(4) : P.earth.road[1])}</defs>${far}<rect y="${g}" width="${W}" height="31" fill="url(#${id})"/><rect y="${g}" width="${W}" height="3" fill="${P.light()}" opacity=".55"/><path d="${wire}" fill="none" stroke="${P.area(P.d ? 1 : 4, .7)}" stroke-width="1.5"/>${bulbs}`, ''); pic.setAttribute('aria-hidden', 'true'); if (old) old.replaceWith(pic); else el.prepend(pic);
    const css = { ink: P.ink, wall: P.d ? P.area(3) : P.light(), rim: P.area(P.d ? 1 : 3), white: P.d ? scK(.86, .02, P.n[0]) : P.light(), lit: `linear-gradient(${scK(P.d ? .84 : .97, .06, 85)}, ${scK(P.d ? .66 : .9, .07, 72)})`, dim: P.area(P.d ? 4 : 1), key: P.K, bad: P.bad }; for (const q in css) el.style.setProperty(`--sh-${q}`, css[q]);
    shops.forEach((b, i) => { b.style.setProperty('--own', over(k.list[i]) ? scK(.62, .15, 27) : P.own(hue[i], P.d ? .66 : .68, .1)); b.style.setProperty('--fill', over(k.list[i]) ? scK(.64, .15, 27, .82) : P.own(hue[i], .72, .11, .72)); }); man.replaceChildren(scMan(P)); stand(false); const b = shops[at()]; if (b) put(b.offsetLeft, b.offsetWidth);
  }); el.append(row);
  const at = () => k.list.findIndex((x) => x.name === S.scShop), stand = (walk) => { const b = shops[at()]; man.hidden = !b; if (!b) return; man.style.transition = walk ? '' : 'none'; man.style.transform = `translate3d(${scN(b.offsetLeft + b.offsetWidth - 30)}px,0,0)`; };
  const say = () => {
    const c = k.list[at()]; if (!c) { card.replaceChildren(h('p', { class: 'hint' }, k.past ? '這個月沒有花錢的紀錄。' : '這個月還沒有花錢。記一筆之後，街上會開第一間店。')); return; }
    const two = !k.past && k.list.filter((x) => x.cap > 0).length > 1, now = h('div', { class: 'pn-last' }), pct = c.limit > 0 && !hid ? Math.round(c.spent / c.limit * 100) : 0, tone = c.limit > 0 && !hid ? (k.past ? (c.spent > c.limit ? 'over' : 'ok') : budToneFor(c.name, c.spent, c.limit)) : 'ok', bud = k.past ? null : budHere(c.name), says = bud && !hid && !over(c) ? budSays(bud) : '';      // (1.81.127: by its speed, as everywhere)
    card.replaceChildren(h('div', { class: 'pn-row pn-big' }, h('b', null, c.name), h('span', { class: 'num' }, num(c.spent, base), c.limit > 0 ? h('small', null, ` / ${num(c.limit, base)}`) : null)),
      c.limit > 0 ? h('div', { class: `pn-gauge${tone === 'ok' ? '' : ` ${tone}`}`, 'aria-hidden': 'true' }, h('i', { style: `width:${hid ? 0 : Math.min(100, pct)}%` })) : null,
      c.limit > 0 && !hid ? h('div', { class: 'pn-row' }, h('span', { class: over(c) ? 'neg' : '' }, `${left(c) < 0 ? '超過' : '還有'} ${num(Math.abs(left(c)), base)}`), h('span', { class: 'hint' }, `用了預算的 ${pct}%${says ? `，${says}` : ''}`)) : null,
      c.year && !(c.limit > 0) ? h('div', { class: `pn-gauge${c.year.tone === 'ok' || hid ? '' : ` ${c.year.tone}`}`, 'aria-hidden': 'true' }, h('i', { style: `width:${hid ? 0 : Math.min(100, Math.round(c.year.ratio * 100))}%` })) : null, c.year && !(c.limit > 0) && !hid ? h('div', { class: 'pn-row' }, h('span', { class: over(c) ? 'neg' : '' }, `今年${left(c) < 0 ? '超過' : '還有'} ${num(Math.abs(left(c)), base)}`), h('span', { class: 'hint' }, `用了今年預算的 ${Math.round(c.year.ratio * 100)}%`)) : null,
      c.times ? h('div', { class: 'pn-row tm-say' }, h('span', { class: c.times.used > c.times.limit ? 'neg' : '' }, timesSay(c.times)), h('span', { class: 'hint' }, `這個月 ${c.times.used} / ${c.times.limit} 次`)) : null,
      now, h('div', { class: 'row-inline pn-acts' }, k.open(c.name, c.n)), two ? h('p', { class: 'hint' }, `按住一間有預算的店，拖到另一間，可以搬 ${hid ? '一些' : num(step, base)} 的每月預算。`) : null);
    if (c.n && k.last) Promise.resolve(k.last(c.name)).then((list) => { if (now.isConnected) now.replaceChildren(...(list || []).slice(0, 3).map((t) => h('button', { type: 'button', class: 'pn-line', onclick: () => openTxDialog(t) }, h('span', { class: 'hint' }, `${+t.time.slice(5, 7)}/${+t.time.slice(8, 10)}`), h('span', null, t.note || t.category || '—', fxMark(t)), amountCell(t)))); }).catch(() => {});
  };
  const pick = (i) => { S.scShop = k.list[i].name; shops.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i))); stand(true); say(); const b = shops[i]; row.scrollTo({ left: b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2, behavior: el.classList.contains('pn-calm') ? 'auto' : 'smooth' }); };
  // carrying: held a moment (a mouse: pulled), a coin comes off the shop; near an end the street goes on by itself
  let src = null, dst = null, coin = null, hold = 0, from = null, ear = null, mouse = false, raf = 0;
  const hit = (x, y) => { const g = document.elementFromPoint(x, y), t = g && g.closest && g.closest('.pn-shop'); return t && el.contains(t) ? +t.dataset.i : -1; }, aim = (i) => { if (i === dst) return; if (dst != null) shops[dst].classList.remove('to'); dst = i; if (i != null) shops[i].classList.add('to'); };
  const end = () => { clearTimeout(hold); cancelAnimationFrame(raf); hold = raf = 0; aim(null); if (coin) coin.remove(); if (ear) ear.abort(); ear = coin = null; src = from = null; };
  const place = (p) => { coin.style.transform = `translate(${p[0]}px,${p[1]}px)`; const i = hit(...p); aim(i >= 0 && i !== src && k.list[i].cap > 0 ? i : null); };
  const go = () => { raf = 0; if (!coin) return; const b = row.getBoundingClientRect(), s = from[0] < b.left + 44 ? -5 : from[0] > b.right - 44 ? 5 : 0; if (s) { row.scrollLeft += s; place(from); } raf = requestAnimationFrame(go); };
  const lift = () => { hold = 0; if (k.past || src == null || !(k.list[src].cap > 0)) return; if (S.ptrDrop) S.ptrDrop(); coin = h('div', { class: 'pn-coin', 'aria-hidden': 'true' }, hid ? '$' : num(step, base)); document.body.append(coin); place(from); if (navigator.vibrate) { try { navigator.vibrate(8); } catch { /* not supported */ } } raf = requestAnimationFrame(go); };
  row.addEventListener('pointerdown', (e) => { const i = hit(e.clientX, e.clientY); if (i < 0 || !e.isPrimary || e.button > 0) return; end(); src = i; from = [e.clientX, e.clientY]; mouse = e.pointerType === 'mouse'; if (!mouse) hold = setTimeout(lift, 280);
    ear = new AbortController(); const o = { signal: ear.signal }; window.addEventListener('pointermove', move, o); window.addEventListener('pointerup', up, o); window.addEventListener('pointercancel', up, o); });
  const move = (e) => { if (!from) return; if (!el.isConnected) { end(); return; } if (!coin) { const far = Math.hypot(e.clientX - from[0], e.clientY - from[1]); if (mouse && far > 5) lift(); else if (far > 9) { end(); return; } if (!coin) return; } from = [e.clientX, e.clientY]; place(from); };
  const up = (e) => { if (!from) return; const a = src, b = dst, had = !!coin; end(); if (e.type === 'pointercancel') return; if (had) { if (b != null) k.move(k.list[a], k.list[b], step); } else if (a != null) pick(a); };
  row.addEventListener('touchmove', (e) => { if (coin && e.cancelable) e.preventDefault(); }, { passive: false }); el.addEventListener('contextmenu', (e) => e.preventDefault());
  say(); return h('div', { class: 'pn-sec' }, el, card);
}
