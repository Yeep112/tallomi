'use strict';
// 1.81.84: what this device keeps (localStorage), read and written without ever throwing — here, in the first file read, because every
// other file uses them and some run (a resize, a picture arriving, a timer) before app.js, the last file, has.
function lsGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } }
// 1.81.85: has the main program (app.js, read last) run yet? What the files read before it do by themselves — on a resize, a picture arriving,
// a timer, the page coming back — asks first: until then S, h, toast, api are not there (「S is not defined」, 「lsGet is not defined」 on the runner).
function pwMain() { return window.PW_MAIN === true; }
// 1.81.85 (使用者 2026-12-23 23:20：開啟時不要中斷手機其他軟體播放的影片、音樂): any sound here is mixed with what the phone is already playing instead of
// taking its place (iPhone, Safari 16.4+; elsewhere there is no audioSession). A phone set to silent keeps it silent.
// 1.81.94 (使用者 2026-12-25 00:13): a video whose 聽聲音 was pressed is heard in silent mode too and the other apps pause ('playback'); 'ambient'
// (mixed, obeys the silent switch) again once it is muted or closed. A page cannot have both, and cannot see the volume keys.
// 1.81.96 (使用者 2026-12-25「關掉的時候希望可以自動播放其他 app 的音樂」): another app's music comes back only when iOS is told that this
// page's sound has ended, and WebKit tells it when a 'playback' session has nothing left that can sound (webkit.org/b/193188). 1.81.94 went
// back to 'ambient' in the same instant the sound was turned off, so the session was never ended and nothing was told. Now the caller
// stops the sound first (mutes or unloads the video), the type stays 'playback' for a moment for iOS to end the session, then goes back to
// 'ambient' (so the muted pictures of the page never interrupt anyone). Whether the other app then plays on is that app's own choice:
// Apple's Music and Podcasts do; some others wait for a tap.
let pwSoundT = 0;
function pwSound(loud) {
  clearTimeout(pwSoundT);
  const s = navigator.audioSession;
  const set = (t) => { try { if (s && s.type !== t) s.type = t; } catch { /* not settable here */ } };
  if (loud) { set('playback'); return; }
  let was = ''; try { was = s ? s.type : ''; } catch { /* unreadable */ }
  if (was === 'playback') pwSoundT = setTimeout(() => set('ambient'), 2500); else set('ambient');
}
pwSound(false);
/* Tallomi colour theme.
   One Hex colour (the "interface colour") is turned into the whole palette:
   a pale colour becomes the page background itself, a strong colour becomes the accent on a light page,
   and a very dark colour switches the app to a dark theme. Text colours are checked against WCAG contrast
   so any colour the user picks stays readable. Loaded in <head> so the saved colour is applied before first paint. */
(function (root) {
  const DEFAULT_COLOR = '#ECEEF0';       // 霧灰 (the owner's own book is lavender, stored in the book)
  const PRESETS = [
    ['#E6E6FA', '薰衣草紫'], ['#D6E8F7', '晴空藍'], ['#DCF0E4', '薄荷綠'], ['#FBE1E3', '蜜桃粉'],
    ['#F7EFD2', '奶油黃'], ['#ECEEF0', '霧灰'], ['#5B4BC4', '深紫'], ['#1B2438', '夜藍'],
  ];

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const isHex = (t) => /^#?[0-9a-fA-F]{6}$/.test(String(t).trim());
  const normalize = (t) => '#' + String(t).trim().replace(/^#/, '').toUpperCase();
  const toRgb = (hex) => { const n = parseInt(normalize(hex).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const toHex = (rgb) => '#' + rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();

  function rgbToHsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
  }
  const hsl = (h, s, l) => toHex(hslToRgb(h, clamp(s, 0, 1), clamp(l, 0, 1)));
  const mix = (a, b, t) => toHex(toRgb(a).map((v, i) => v + (toRgb(b)[i] - v) * t));
  function lum(hex) {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const [r, g, b] = toRgb(hex); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  // 1.81.119 (使用者 2026-12-28 16:05「泡泡、霧面按鈕的字，照底色自動選深或淺」): the words on a glass button in the colour `c` — white or a very dark shade of it, whichever reads
  // better on the palest and the darkest part of its face (white on the pale corner of 焦糖 measured 2.4 : 1). Set on `el` as --g-on and --g-shade (skin.css).
  function glossOn(el, c) {
    if (!isHex(c || '')) { el.style.removeProperty('--g-on'); el.style.removeProperty('--g-shade'); return; }
    c = normalize(c); const face = [mix(c, '#FFFFFF', 0.3), c, mix(c, '#000000', 0.1)], dark = mix(c, '#000000', 0.86), worst = (ink) => Math.min(...face.map((f) => contrast(ink, f)));
    const pale = worst('#FFFFFF') >= worst(dark);
    el.style.setProperty('--g-on', pale ? '#FFFFFF' : dark); if (pale) el.style.removeProperty('--g-shade'); else el.style.setProperty('--g-shade', 'transparent');
  }
  // Move lightness (darker on light pages, lighter on dark pages) until `fg` reads on `bg`.
  function readable(h, s, l, bg, min, dir) {
    let L = l, c = hsl(h, s, L);
    for (let i = 0; i < 80 && contrast(c, bg) < min; i++) { L += dir * 0.01; c = hsl(h, s, L); }
    return c;
  }

  function vars(input, ob) {
    const base = isHex(input) ? normalize(input) : DEFAULT_COLOR;
    const [h, s, l] = rgbToHsl(toRgb(base));
    const st = clamp(s, 0.12, 0.5);
    const v = {};
    if (l < 0.25) {                                            // ---- dark theme
      const pl = clamp(l, 0.07, 0.13), ps = clamp(s, 0.15, 0.45);
      v['--paper'] = hsl(h, ps, pl); v['--surface'] = hsl(h, ps, pl + 0.05);
      v['--ink'] = hsl(h, 0.25, 0.93);
      v['--line'] = hsl(h, ps, pl + 0.14); v['--line-2'] = hsl(h, ps, pl + 0.09); v['--hover'] = hsl(h, ps, pl + 0.07);
      v['--ink-2'] = readable(h, 0.18, 0.78, v['--hover'], 7, +1); v['--ink-3'] = readable(h, 0.14, 0.64, v['--hover'], 4.8, +1);
      const accent = readable(h, clamp(s, 0.45, 0.8), 0.66, v['--surface'], 4.5, +1);
      v['--brass'] = accent; v['--brass-ink'] = hsl(h, 0.6, 0.78); v['--brass-wash'] = mix(v['--paper'], accent, 0.14);
      v['--primary'] = accent; v['--on-primary'] = hsl(h, 0.4, 0.09);
      v['--on-brass'] = v['--on-primary']; v['--on-mark'] = '#14171F';      // 1.81.113: words on the accent and on 收入／支出's colours: those are pale on a dark page, white on them could not be read
      v['--side'] = hsl(h, ps, Math.max(0.04, pl - 0.035)); v['--side-ink'] = v['--ink']; v['--side-dim'] = v['--ink-3'];
      v['--side-line'] = v['--line']; v['--side-accent'] = accent;
      v['--income'] = readable(155, 0.45, 0.62, v['--hover'], 4.5, +1); v['--expense'] = readable(5, 0.65, 0.70, v['--hover'], 4.5, +1);
      v['--danger'] = v['--expense'];
      // 1.80.7: words in a small coloured tag (待收, 有地方要留意) and the red / green of prices read on a dark page too
      v['--warn-wash'] = mix(v['--surface'], '#E0A100', 0.22); v['--warn-ink'] = readable(42, 0.85, 0.72, v['--warn-wash'], 4.8, +1);
      v['--rise'] = readable(4, 0.75, 0.68, v['--hover'], 4.8, +1); v['--fall'] = readable(150, 0.55, 0.60, v['--hover'], 4.8, +1);
      for (let t = 0.12; t >= 0.02; t -= 0.02) { v['--late-wash'] = mix(v['--surface'], v['--expense'], t); if (contrast(v['--expense'], v['--late-wash']) >= 4.6) break; }
      v['--focus'] = accent; v['--shadow'] = '0 12px 40px rgba(0, 0, 0, .5)'; v['--shadow-soft'] = '0 6px 18px -12px rgba(0, 0, 0, .7)';
      v['color-scheme'] = 'dark';
    } else {                                                   // ---- light theme
      const pastel = l >= 0.78;
      const paper = pastel ? base : hsl(h, clamp(s, 0.2, 0.6), 0.955);
      v['--paper'] = paper; v['--surface'] = mix(paper, '#FFFFFF', 0.6);
      v['--ink'] = hsl(h, st * 0.8, 0.14);
      v['--line'] = mix(paper, v['--ink'], 0.17); v['--line-2'] = mix(paper, v['--ink'], 0.09); v['--hover'] = mix(paper, v['--ink'], 0.06);
      v['--ink-2'] = readable(h, st * 0.5, 0.30, v['--hover'], 7, -1); v['--ink-3'] = readable(h, st * 0.35, 0.40, v['--hover'], 4.8, -1);
      const accent = pastel ? readable(h, Math.max(st, 0.45), 0.46, v['--surface'], 4.5, -1) : readable(h, clamp(s, 0.35, 0.9), l, v['--surface'], 4.5, -1);
      v['--brass'] = accent; v['--brass-ink'] = readable(h, clamp(s, 0.35, 0.9), 0.30, mix(paper, accent, 0.14), 6, -1);
      v['--brass-wash'] = mix(paper, accent, 0.14);
      v['--primary'] = readable(h, pastel ? clamp(s, 0.3, 0.55) : clamp(s, 0.3, 0.75), 0.30, v['--surface'], 8, -1);
      v['--on-primary'] = mix(paper, '#FFFFFF', 0.85); v['--on-brass'] = v['--on-mark'] = '#FFFFFF';
      v['--side'] = hsl(h, st, 0.20); v['--side-ink'] = hsl(h, 0.3, 0.94); v['--side-dim'] = hsl(h, 0.2, 0.74);
      v['--side-line'] = hsl(h, st, 0.30); v['--side-accent'] = readable(h, 0.65, 0.75, v['--side'], 4.5, +1);
      v['--income'] = readable(155, 0.55, 0.28, v['--hover'], 4.8, -1); v['--expense'] = readable(5, 0.60, 0.40, v['--hover'], 4.8, -1);
      v['--danger'] = v['--expense'];
      v['--warn-wash'] = mix(v['--surface'], '#E0A100', 0.26); v['--warn-ink'] = readable(40, 0.9, 0.30, v['--warn-wash'], 4.8, -1);
      v['--rise'] = readable(4, 0.68, 0.42, v['--hover'], 4.8, -1); v['--fall'] = readable(150, 0.62, 0.30, v['--hover'], 4.8, -1);
      v['--late-wash'] = mix(v['--surface'], '#E5484D', 0.16);
      v['--focus'] = readable(h, clamp(s, 0.5, 0.9), 0.40, v['--hover'], 4.5, -1);
      const [r, g, b] = toRgb(v['--ink']);
      v['--shadow'] = `0 12px 40px rgba(${r}, ${g}, ${b}, .18)`; v['--shadow-soft'] = `0 6px 18px -12px rgba(${r}, ${g}, ${b}, .35)`;
      v['color-scheme'] = 'light';
    }
    // 1.81.138 (使用者 2027-01-01, 第 11 項「收支可以換成藍色和橘色」): in and out in blue and orange, for eyes that see green and red as nearly the same; so are prices that rise and fall. 刪除 and what is late stay red
    if (ob) {
      const dark = v['color-scheme'] === 'dark', blue = (s1, l1) => readable(213, s1, l1, v['--hover'], 4.8, dark ? +1 : -1), orange = (s1, l1) => readable(26, s1, l1, v['--hover'], 4.8, dark ? +1 : -1);
      v['--income'] = v['--fall'] = dark ? blue(0.75, 0.70) : blue(0.72, 0.38); v['--expense'] = v['--rise'] = dark ? orange(0.80, 0.64) : orange(0.92, 0.36);
    }
    return v;
  }

  // 1.81.99 (使用者 2026-12-25 的參考影片；23:10「深淺色切換的圓形動畫」): when a tap turns the page from light to dark or back (a colour
  // in 設定 → 外觀), the new page opens in a circle from where the finger was — the browser's own view transition (it draws the two
  // pictures; nothing is laid out again). Only for a tap of the last second: the first paint, the system going dark, a browser without
  // view transitions or one asked for less motion all change at once, as before.
  let tapAt = null;
  try { document.addEventListener('pointerdown', (e) => { tapAt = [e.clientX, e.clientY, Date.now()]; }, { capture: true, passive: true }); } catch (e) { /* no document */ }
  function apply(input) {
    if (typeof document === 'undefined') return;
    const el = document.documentElement, dark = rgbToHsl(toRgb(isHex(input) ? normalize(input) : DEFAULT_COLOR))[2] < 0.25 ? '1' : '0';
    const set = () => { Object.entries(vars(input, lastLook.inout === 'ob')).forEach(([k, val]) => el.style.setProperty(k, val)); el.dataset.dark = dark; };
    let calm = true;
    try { calm = !tapAt || Date.now() - tapAt[2] > 1200 || el.dataset.dark === undefined || el.dataset.dark === dark || el.dataset.flip === '1' || document.hidden
      || typeof document.startViewTransition !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { calm = true; }
    if (calm) return set();
    const x = tapAt[0], y = tapAt[1], r = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
    let vt = null, done = false;
    const once = () => { if (!done) { done = true; set(); } };
    el.dataset.flip = '1';
    try { vt = document.startViewTransition(once); } catch (e) { vt = null; }
    if (!vt) { delete el.dataset.flip; return once(); }
    Promise.resolve(vt.ready).then(() => el.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 480, easing: 'cubic-bezier(.4, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
    Promise.resolve(vt.finished).catch(() => {}).then(() => { once(); delete el.dataset.flip; if (typeof window.pwMeasure === 'function') window.pwMeasure(); });
  }

  // 1.80.7 外觀 extras kept with the book (look): follow the device's dark mode (auto_dark, with the dark colour `dark`), which way prices
  // are coloured (updown: 'tw' red = up, 'intl' green = up), the four pages in the phone's tab bar (nav). Cached in localStorage (pw_look) so
  // the right colours are there before the first answer.
  const DARK_PRESETS = [['#1B2438', '夜藍'], ['#15171C', '墨黑'], ['#14261F', '深林']];
  const DEFAULT_DARK = '#1B2438';
  let lastColor = null, lastLook = {};
  const sysDark = () => { try { return !!(typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; } };
  function effective(color, look) {
    const lk = look || {};
    return lk.auto_dark && sysDark() ? (isHex(lk.dark) ? normalize(lk.dark) : DEFAULT_DARK) : color;
  }
  function applyLook(color, look) {
    lastColor = color; lastLook = look || {};
    apply(effective(color, lastLook));
    if (typeof document !== 'undefined') {
      const de = document.documentElement;
      de.dataset.updown = lastLook.updown === 'intl' ? 'intl' : 'tw'; if (lastLook.inout === 'ob') de.dataset.inout = 'ob'; else delete de.dataset.inout;
      // 1.81.65 (使用者 2026-12-20/21：按鈕要有玻璃泡泡那種質感、範本有不同風格): 按鈕質感 — glass bubbles, jelly or frosted glass, in one
      // colour: the one chosen, or (跟著背景圖) the main colour of the background picture (app-skin.js glossAutoColor, kept on this device)
      if (['bubble', 'jelly', 'frost'].includes(lastLook.gloss)) de.dataset.gloss = lastLook.gloss; else delete de.dataset.gloss;
      if (lastLook.liquid === '1') de.dataset.liquid = '1'; else delete de.dataset.liquid;      // 1.81.98 卡片樣式「液態玻璃」 (skin.css)
      if (lastLook.glass === 'thin' || lastLook.glass === 'thick') de.dataset.glass = lastLook.glass; else delete de.dataset.glass;      // 1.81.101 玻璃透明度
      let c = isHex(lastLook.gloss_c || '') ? normalize(lastLook.gloss_c) : '';
      if (!c) { try { c = (typeof localStorage !== 'undefined' && localStorage.getItem('pw_gloss_auto')) || ''; } catch (e) { c = ''; } }
      if (isHex(c)) de.style.setProperty('--gloss-c', normalize(c)); else de.style.removeProperty('--gloss-c');
      glossOn(de, isHex(c) ? c : de.style.getPropertyValue('--primary').trim());
    }
  }
  try {
    if (typeof matchMedia === 'function') {
      const mq = matchMedia('(prefers-color-scheme: dark)');
      const again = () => { if (lastColor && lastLook.auto_dark) { applyLook(lastColor, lastLook); if (typeof window !== 'undefined' && typeof window.onThemeFlip === 'function') window.onThemeFlip(); } };
      if (mq.addEventListener) mq.addEventListener('change', again); else if (mq.addListener) mq.addListener(again);
    }
  } catch (e) { /* old browser */ }

  const api = { DEFAULT_COLOR, PRESETS, DARK_PRESETS, DEFAULT_DARK, isHex, normalize, vars, apply, applyLook, effective, sysDark, contrast, glossOn };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.Theme = api;
    let saved = null;
    let look = {};
    try { saved = root.localStorage.getItem('pw_color'); look = JSON.parse(root.localStorage.getItem('pw_look') || '{}') || {}; } catch (e) { /* storage unavailable */ }
    applyLook(saved || DEFAULT_COLOR, look);
    try { if (root.localStorage.getItem('pw_skin') === 'anime') root.document.documentElement.dataset.skin = 'anime'; } catch (e) { /* storage unavailable */ }
  }
  // 1.81.5 (asked 2026-12-11, 記帳時，然後「整套軟體都是」): every text box puts the cursor at the END when it is tapped into (金額、備註、名稱、配對碼…), so that
  // a change or new text goes on after what is there. A phone puts the cursor where the finger landed a moment AFTER the box got the focus, so it is put
  // again for a short while; text the person selected by hand, or a cursor moved later, is left alone. (Lives here because the pairing page loads this file too.)
  if (root.document && root.document.addEventListener) {
    const SKIP = new Set(['checkbox', 'radio', 'file', 'range', 'color', 'button', 'submit', 'reset', 'image', 'date', 'time', 'datetime-local', 'month', 'week', 'number']);
    const toEnd = (el) => {
      try { const n = el.value.length; if (el.selectionStart === el.selectionEnd && el.selectionStart !== n) el.setSelectionRange(n, n); } catch (e) { /* a type that has no cursor */ }
    };
    root.document.addEventListener('focusin', (ev) => {
      const el = ev.target;
      if (!el || !(el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') || el.readOnly || el.disabled || SKIP.has(el.type)) return;
      const at = Date.now();
      for (const t of [0, 40, 120, 250, 400]) root.setTimeout(() => { if (root.document.activeElement === el && Date.now() - at < 700) toEnd(el); }, t);
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);

// 1.81.45 (使用者 2026-12-16 20:33：頁面比螢幕矮 62 點，重量也沒用時改 viewport-fit): 設定 → 外觀 →「iPhone 畫面範圍」(pw_ios_fit, this phone
// only). 「安全範圍」 lays the page out inside the screen's safe area (viewport-fit=auto instead of cover): iOS then gives the page the room
// between the status bar and the home bar itself, instead of a full-screen page it may make 62 pt short. Put on here, before the text
// size reads the viewport, so the first picture already has it; changing it opens the page again.
(function () {
  if (typeof document === 'undefined') return;
  var fit = null;
  try { fit = localStorage.getItem('pw_ios_fit'); } catch (e) { /* no storage */ }
  // 1.81.135 (使用者 2026-12-31 21:52「其他人的手機也有遇到記帳的時候，按數字會按到別的地方去」): from iOS 18 on a full-screen page is made short and tall again while it is in use, and everything held to the
  // bottom edge — the number pad — goes up and down with it. It was changed to the safe area only after that had been seen twice, with the page opened again in the middle of whatever was being done. Now an
  // iPhone of iOS 18 and later is in the safe area from the first start, unless 滿版 was chosen by hand
  try { var os = /iPhone OS (\d+)_/.exec(navigator.userAgent || ''); if (!fit && navigator.standalone && os && +os[1] >= 18) fit = 'safe'; } catch (e) { /* as chosen */ }
  var meta = document.querySelector('meta[name=viewport]');
  if (fit !== 'safe' || !meta) return;
  document.documentElement.setAttribute('data-ios-fit', 'safe');
  // (1.81.46: switched by the program — app.js says so once with a toast: pw_ios_fit_auto)
  meta.setAttribute('content', (meta.getAttribute('content') || '').replace(/viewport-fit=cover/, 'viewport-fit=auto'));
  // 1.81.49 設定 → 外觀 →「狀態列文字」(pw_ios_bar, this phone): 黑字 = the status bar style 'default' (black words; only in the safe area, where
  // the page does not reach under the bar anyway). 白字 (the default) keeps black-translucent.
  try {
    var bar = document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]');
    if (bar && localStorage.getItem('pw_ios_bar') === 'dark') { bar.setAttribute('content', 'default'); document.documentElement.setAttribute('data-ios-bar', 'dark'); }
  } catch (e) { /* as it was */ }
})();

// 1.81.37 (使用者 2026-12-15 19:15：文字大小設定（小／標準／大），手機版整個介面跟著放大，不只是瀏覽器的縮放): 設定 → 外觀 → 文字大小 (pw_text,
// this device only). A phone's page is drawn at a scale of its own — the viewport is made narrower by the same factor and shown bigger, the
// way the phone itself zooms — so text, buttons and the bar all grow together and every position the page measures stays right. A computer
// ignores this (its browser has Ctrl + / −). Run here, in <head>, so the first picture already has the size.
(function () {
  if (typeof document === 'undefined') return;
  var TEXT_SCALE = { s: 0.9, m: 1, l: 1.12, xl: 1.25 };
  function apply() {
    var k = null;
    try { k = localStorage.getItem('pw_text'); } catch (e) { /* no storage */ }
    var z = TEXT_SCALE[k] || 1, meta = document.querySelector('meta[name=viewport]');
    document.documentElement.setAttribute('data-text-size', TEXT_SCALE[k] ? k : 'm');
    window.pwTextZ = 1;
    if (!meta) return;
    if (!meta.getAttribute('data-base')) meta.setAttribute('data-base', meta.getAttribute('content'));
    var base = meta.getAttribute('data-base'), sw = screen.width || 0, sh = screen.height || 0;
    var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches, small = Math.min(sw, sh) > 0 && Math.min(sw, sh) <= 820;
    if (z === 1 || !touch || !small) { if (meta.getAttribute('content') !== base) meta.setAttribute('content', base); return; }
    window.pwTextZ = z;                                              // (1.81.135: the page's own points are that much bigger than the screen's)
    var land = window.matchMedia('(orientation: landscape)').matches, dw = land ? Math.max(sw, sh) : Math.min(sw, sh);
    var c = base.replace(/width=device-width/, 'width=' + Math.round(dw / z)).replace(/initial-scale=[\d.]+/, 'initial-scale=' + z);
    c = /maximum-scale=/.test(c) ? c.replace(/maximum-scale=[\d.]+/, 'maximum-scale=' + z) : c;
    if (!/initial-scale=/.test(c)) c += ', initial-scale=' + z;
    meta.setAttribute('content', c);
  }
  window.pwTextSize = apply;
  apply();
  window.addEventListener('orientationchange', function () { setTimeout(apply, 60); });
})();

// 1.81.41 (使用者 2026-12-16 11:42 診斷紀錄「畫面沒有到螢幕最下面：螢幕高 874、頁面高 812」，00:46 和 11:40 兩段錄影): an iPhone app from the
// home screen with the status bar see-through (black-translucent, ours) should lay the page over the whole screen. iOS 18 often gives the page
// a height short by the status bar (874 − 62 = 812) while still drawing it from the top of the screen: everything held to the bottom edge —
// the bar, ＋, the sheets, the toasts — sat 62 pt above the bottom, the page showing under them. Reopening the app did not help. The missing
// height is measured (screen − page, an iPhone held upright, the phone's keyboard down) and written as --ios-gap; style.css moves the things
// held to the bottom down by it. Nothing changes where the page is as tall as the screen, on a computer, in a browser tab or on an iPad.
(function () {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  var root = document.documentElement, last = -1;
  // 1.81.135: with 文字大小 大 or 特大 the page counts in bigger points than the screen does: 874 read as 780, 「94 short」 — a page with nothing wrong was asked to measure itself again every few seconds (and moved
  // under the finger each time), then switched to the safe area without the room for the home bar. The page's height in the screen's own points:
  function tall() { return Math.round(window.innerHeight * (window.pwTextZ || 1)); }
  function measure() {
    var gap = 0;
    // 1.81.46 (使用者 23:35 錄影＋紀錄，安全範圍：頁面高 812、安全區底 0 — the page now ends at the very bottom of the screen, as the
    // video shows, but iOS says there is no room to keep for the home bar): the room is kept by hand (--sab, which style.css uses wherever it
    // used the safe area's bottom) on a phone with a home bar (a screen 812 pt and taller) whose page reaches the bottom (less than 70 pt
    // short: only the status bar left out). Nothing is measured, asked or moved further in the safe area: short there is by design.
    if (root.getAttribute('data-ios-fit') === 'safe') {
      try {
        var sb = 0, t2 = document.createElement('div'); t2.style.cssText = 'position:fixed;visibility:hidden;padding-bottom:env(safe-area-inset-bottom,0px)';
        root.appendChild(t2); sb = parseFloat(getComputedStyle(t2).paddingBottom) || 0; root.removeChild(t2);
        var reach = screen.height >= 812 && screen.height - tall() < 70 && !root.classList.contains('kb-open');
        // 1.81.47 (使用者 2026-12-17：34 點是寫死的，改成依機型的實際數值): the room iOS gave this phone's home bar while laid out
        // full-screen (remembered then, pw_sab_seen), 34 when never seen (every iPhone with a home bar, upright)
        var seenB = 0;
        try { seenB = parseFloat(localStorage.getItem('pw_sab_seen')) || 0; } catch (e) { seenB = 0; }
        var keep = seenB >= 10 && seenB <= 60 ? Math.round(seenB) : 34;
        if (sb < 1 && reach) root.style.setProperty('--sab', Math.round(keep / (window.pwTextZ || 1)) + 'px'); else if (!root.classList.contains('kb-open')) root.style.removeProperty('--sab');
        // 1.81.47 (使用者：安全範圍頂端那條跟著動漫風的配色): the window's own colour behind the status bar follows the palette.
        // 1.81.48: the clock and battery there are white (status bar black-translucent), so a light page colour would hide them: the first
        // of the palette's colours (page, accent, primary, accent ink) that white reads well on (contrast 3:1 and more), else the accent
        // darkened until it does. What was chosen is kept in pwTopBar for the 診斷紀錄's first line.
        var tc0 = document.querySelector('meta[name=theme-color]'), pick = topColour();
        if (tc0 && pick) { if (!tc0.getAttribute('data-base')) tc0.setAttribute('data-base', tc0.getAttribute('content') || ''); tc0.setAttribute('content', pick); }
      } catch (e) { /* the safe area as iOS gives it */ }
      return;
    }
    try {
      var meta = document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]');
      var upright = window.matchMedia && window.matchMedia('(orientation: portrait)').matches;
      if (navigator.standalone && meta && meta.getAttribute('content') === 'black-translucent' && upright && screen.width <= 500 && !root.classList.contains('kb-open')) {
        var g = screen.height - tall();
        if (g >= 20 && g <= 140) gap = g;
      } else if (root.classList.contains('kb-open')) return;          // (keyboard up: keep what was measured)
    } catch (e) { gap = 0; }
    // 1.81.42 (使用者 13:27 錄影「選單太下面 會按到別的東西」): moving the bar and ＋ down by the whole gap put them over the home bar
    // (the line at the bottom of an iPhone without a button) — on such a page iOS also says there is no room to keep for it (safe area 0).
    // The sheets still go down by the whole gap (they reach the bottom of the screen and keep the room inside: --ios-home); the bar, ＋
    // and the toasts go down by the gap less that room (--ios-lift), so they end where they do on an iPhone whose page is right.
    var home = 0;
    if (gap >= 40) {
      var env = 0;
      try { var t = document.createElement('div'); t.style.cssText = 'position:fixed;visibility:hidden;padding-bottom:env(safe-area-inset-bottom,0px)';
            root.appendChild(t); env = parseFloat(getComputedStyle(t).paddingBottom) || 0; root.removeChild(t); } catch (e) { env = 0; }
      home = Math.max(0, 34 - Math.round(env));
    }
    // 1.81.47: full-screen, upright, keyboard down: the room iOS keeps for the home bar is remembered for the safe area (above)
    try {
      if (navigator.standalone && !root.classList.contains('kb-open') && window.matchMedia('(orientation: portrait)').matches) {
        var t3 = document.createElement('div'); t3.style.cssText = 'position:fixed;visibility:hidden;padding-bottom:env(safe-area-inset-bottom,0px)';
        root.appendChild(t3); var sb3 = parseFloat(getComputedStyle(t3).paddingBottom) || 0; root.removeChild(t3);
        sb3 *= window.pwTextZ || 1;
        if (sb3 >= 10 && sb3 <= 60) localStorage.setItem('pw_sab_seen', String(Math.round(sb3)));
      }
    } catch (e) { /* not kept */ }
    if (gap) nudge(gap);                                               // (1.81.46: every time it is found short, not only when it changes)
    var key = gap + '/' + home;
    if (key === last) return;
    last = key;
    // 1.81.45: the strip under a short page takes the colour of the window's own background (theme-color) — the bar's, so it reads as part of it
    try {
      var tc = document.querySelector('meta[name=theme-color]');
      if (tc) {
        if (!tc.getAttribute('data-base')) tc.setAttribute('data-base', tc.getAttribute('content') || '');
        var bar = gap && document.querySelector('.side'), col = bar ? getComputedStyle(bar).backgroundColor : '';
        if (gap && col && !/rgba\(0, 0, 0, 0\)|transparent/.test(col)) tc.setAttribute('content', col);
        else if (!gap) tc.setAttribute('content', tc.getAttribute('data-base'));
      }
    } catch (e) { /* only a colour */ }
    if (gap) {
      root.style.setProperty('--ios-gap', gap + 'px');
      root.style.setProperty('--ios-home', home + 'px');
      root.style.setProperty('--ios-lift', Math.max(0, gap - home) + 'px');
      root.classList.add('ios-gap');
    } else { ['--ios-gap', '--ios-home', '--ios-lift'].forEach(function (k) { root.style.removeProperty(k); }); root.classList.remove('ios-gap'); }
  }
  // 1.81.48: colours as rgb numbers (the palette may give hsl() or #hex), white's contrast on one (WCAG), the status bar's colour
  function rgbOf(c) {
    try { var t = document.createElement('i'); t.style.color = c; root.appendChild(t); var m = getComputedStyle(t).color.match(/[\d.]+/g); root.removeChild(t);
          return m && m.length >= 3 ? [+m[0], +m[1], +m[2]] : null; } catch (e) { return null; }
  }
  function onWhite(rgb) {
    var l = rgb.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 1.05 / (0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] + 0.05);
  }
  function hex(rgb) { return '#' + rgb.map(function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); }).join('').toUpperCase(); }
  function onBlack(rgb) { return 21 / onWhite(rgb); }                     // (black's contrast: (L + 0.05) / 0.05)
  function topColour() {
    var cs = getComputedStyle(root), names = ['--paper', '--brass', '--primary', '--brass-ink'], first = null;
    // 1.81.97 (使用者 2026-12-25 18:50 截圖「外框為何是紫色，可以根據當天選擇的照片做色彩延伸嗎」): with a picture behind the page the bar
    // takes that picture's main colour (app-skin.js keeps it in pw_art_c; the same colour the buttons' gloss follows), made darker until the
    // white clock reads on it — or lighter for 黑字. No picture: the palette, as before.
    var art = ''; try { art = localStorage.getItem('pw_art_c') || ''; } catch (e) { art = ''; }
    var a0 = /^#[0-9a-f]{6}$/i.test(art) ? [1, 3, 5].map(function (i) { return parseInt(art.substr(i, 2), 16); }) : null;
    if (a0) {
      var dark = root.getAttribute('data-ios-bar') === 'dark', n = 0;
      if (dark) { for (; n < 24 && onBlack(a0) < 4.5; n += 1) a0 = a0.map(function (v) { return v + (255 - v) * 0.15; }); }
      else { for (; n < 24 && onWhite(a0) < 4.5; n += 1) a0 = a0.map(function (v) { return v * 0.9; }); }
      window.pwTopBar = { colour: hex(a0), from: '背景圖的主色', words: dark ? '黑字' : '白字' };
      return hex(a0);
    }
    // 1.81.49: black words (狀態列文字 黑字): the page's own colour when black reads on it, else the lightest of the palette
    if (root.getAttribute('data-ios-bar') === 'dark') {
      var best = null, bestC = 0;
      for (var j = 0; j < names.length; j += 1) {
        var c = rgbOf(cs.getPropertyValue(names[j]).trim());
        if (!c) continue;
        if (onBlack(c) >= 4.5) { window.pwTopBar = { colour: hex(c), from: names[j], words: '黑字' }; return hex(c); }
        if (onBlack(c) > bestC) { bestC = onBlack(c); best = [c, names[j]]; }
      }
      if (!best) return '';
      window.pwTopBar = { colour: hex(best[0]), from: best[1], words: '黑字' };
      return hex(best[0]);
    }
    for (var i = 0; i < names.length; i += 1) {
      var rgb = rgbOf(cs.getPropertyValue(names[i]).trim());
      if (!rgb) continue;
      if (!first && names[i] === '--brass') first = rgb;
      if (onWhite(rgb) >= 3) { window.pwTopBar = { colour: hex(rgb), from: names[i], words: '白字' }; return hex(rgb); }
    }
    if (!first) return '';
    for (var k = 0; k < 12 && onWhite(first) < 3; k += 1) first = first.map(function (v) { return v * 0.85; });
    window.pwTopBar = { colour: hex(first), from: '--brass（調深）', words: '白字' };
    return hex(first);
  }
  window.pwTopColour = topColour;
  window.pwMeasure = function () { measure(); };

  // 1.81.44: nothing is moved by the gap any more (style.css: the screen's bottom part is not the page's to draw on). Instead iOS is asked to
  // measure the page again, the known way round this: the viewport meta set to something else for a frame and back (at most 3 times a
  // visit, 10 s apart). What came of it is kept in pwIosNudge for the 診斷紀錄 line.
  // 1.81.46 (使用者 23:31 診斷紀錄：「重設 1 次（之前 812、之後 874）」— asking iOS works — but the page went back to 812 a while later,
  // and a second ask that put back the same viewport did nothing): whenever the page is found short again it is asked again (at most every
  // 2 s, 30 times a visit), each time with the other of two equal viewports (with and without minimum-scale=1, which the page has anyway at
  // scale 1), kept — not put back — so every ask is a real change for iOS. The page is also looked at every 4 s while on screen (iOS does
  // not always say when it makes the page shorter).
  // 1.81.135: never while a sheet is open or a finger is (or just was) on the screen: the page growing by 62 pt in the middle of an amount put every key somewhere else. It is asked again a few seconds later.
  // `kept`: after the phone's keyboard the page stayed short by a good part of it (app.js pwPage): then the sheet itself hangs in the middle of the screen, and it is asked at once
  var nudged = { tries: 0, at: 0, before: 0, after: 0, ok: 0 };
  window.pwIosNudge = nudged;
  window.pwRemeasure = function () { nudge(0, true); };
  function nudge(gap, kept) {
    var now = Date.now();
    if (nudged.tries >= 30 || now - nudged.at < 2000) return;
    if (window.pwFingers || (!kept && (now - (window.pwTouchAt || 0) < 1500 || document.querySelector('dialog[open]')))) return;
    var vp = document.querySelector('meta[name=viewport]');
    if (!vp) return;
    var c = vp.getAttribute('content') || '';
    nudged.tries += 1; nudged.at = now; nudged.before = window.innerHeight;
    try {
      vp.setAttribute('content', /, minimum-scale=1$/.test(c) ? c.replace(/, minimum-scale=1$/, '') : c + ', minimum-scale=1');
      requestAnimationFrame(function () {
        window.scrollTo(window.scrollX, window.scrollY);
        setTimeout(function () { nudged.after = window.innerHeight; if (screen.height - tall() < 20) nudged.ok += 1; measure(); }, 400);
      });
    } catch (e) { /* the page as it was */ }
  }
  setInterval(function () { if (document.visibilityState === 'visible' && navigator.standalone) measure(); }, 4000);
  window.pwIosGap = measure;
  measure();
  window.addEventListener('resize', measure);
  window.addEventListener('orientationchange', function () { setTimeout(measure, 300); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') setTimeout(measure, 300); });
  document.addEventListener('DOMContentLoaded', measure);
  // 1.81.43 (使用者 15:46 診斷紀錄「補 0／0」，頁面高 812): measured once, too early — the page was still as tall as the screen when the app
  // opened and iOS made it shorter a moment later without a resize event. Measured again a few times after opening, when the app comes
  // back, after the phone's keyboard goes, on the visible part changing, and by the layout check before it writes its line.
  [400, 1200, 3000, 6000].forEach(function (ms) { setTimeout(measure, ms); });
  window.addEventListener('pageshow', function () { setTimeout(measure, 300); });
  document.addEventListener('focusout', function () { setTimeout(measure, 700); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { setTimeout(measure, 300); });  // 1.81.44: and on every change of page (iOS can make the page shorter long after opening; costs one look)
  window.addEventListener('hashchange', function () { setTimeout(measure, 250); });
})();

// 1.81.63 (runner, CPU 4× slower: 「viewCalendar is not defined」「KEY_LIST is not defined」 — a file of the program that did not arrive, then the
// rest ran without it): theme.js is read first, so it notices any of the program's files that failed to load; once the page has loaded it opens
// itself again (at most once a minute), and otherwise says so at the top with a button — instead of a page that half works.
(function () {
  if (typeof window === 'undefined' || !window.addEventListener) return;      // (theme.js is also read by node in the tests: only its colours there)
  const missing = [];
  window.PW_MISSING = missing;
  window.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.tagName === 'SCRIPT' && /\/static\/[\w.-]+\.js/.test(t.src || '')) missing.push(t.src.replace(/^.*\/static\//, '').replace(/\?.*$/, ''));
  }, true);
  window.addEventListener('load', () => {
    if (!missing.length) return;
    try { if (window.pwTrail) window.pwTrail(`程式檔沒有載入：${missing.join('、')}`); } catch { /* no diagnostics */ }
    let last = 0;
    try { last = +(sessionStorage.getItem('pw_heal') || 0); } catch { /* no storage */ }
    if (Date.now() - last > 60000) {
      try { sessionStorage.setItem('pw_heal', String(Date.now())); } catch { /* no storage */ }
      location.reload();
      return;
    }
    const bar = document.createElement('div');
    bar.className = 'pw-missing';
    bar.setAttribute('role', 'alert');
    bar.textContent = '程式有幾個檔案沒有載入完整（可能是網路不穩），有些功能可能不能用。';
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn sm'; b.textContent = '重新載入';
    b.addEventListener('click', () => location.reload());
    bar.append(' ', b);
    document.body.prepend(bar);
  });
}());
