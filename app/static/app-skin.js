'use strict';
/* 1.78.0 — 外觀風格與角色圖片（設定 → 外觀 → 風格）
   「動漫風」: rounded Traditional Chinese font, pastel glass cards, marker-pen headings, falling petals (skin.css).
   角色圖片: pictures you upload (anime characters, idols …) stand in a corner, fill the page as a background, or sit under the
   menu; each page can show a different picture or none. Settings live in the book (prefs.skin, shared by every device); the
   pictures are files beside the book on the computer (/api/skin/images/…). Only functions here; skinApply runs on every page. */

const SKIN_PRESETS = [['#FBE3EC', '櫻花'], ['#DDF3EA', '薄荷'], ['#DCEEFB', '天空'], ['#ECE6FB', '薰衣草'], ['#FFF3D6', '檸檬'], ['#1E1B3A', '夜空']];
const SKIN_PAGE_NAMES = { overview: '總覽', calendar: '月曆', transactions: '交易', advances: '代墊', exchange: '換匯', invest: '投資',
  accounts: '帳戶', reports: '報表', categories: '類別', tags: '標籤', settings: '設定' };
const SKIN_PLACES = [['corner', '角落立牌'], ['background', '整頁背景'], ['side', '選單下方'], ['avatar', '標題旁頭像'], ['banner', '標題區背景']];
const SKIN_PHONE = [['small', '標題旁頭像'], ['banner', '標題區背景'], ['background', '當作背景'], ['hide', '不顯示']];
const SKIN_AVATAR_SIZES = [['s', '小'], ['m', '中'], ['l', '大']];          // 1.78.1
const SKIN_BG_FITS = [['contain', '完整顯示'], ['cover', '填滿畫面']];        // 1.78.1 整頁背景的大小
const SKIN_ROTATE = [['fixed', '固定用選的那張'], ['daily', '每天隨機換'], ['page', '每頁不同']];
// 背景漸層: the page fades from the interface colour into a second colour (light ones only, so text stays readable)
const SKIN_GRADS = [['#DCEEFB', '淺藍'], ['#E6E6FA', '淺紫'], ['#FBE3EC', '櫻花'], ['#DDF3EA', '薄荷'], ['#FFF3D6', '檸檬'], ['#FFE3D3', '蜜桃']];
const SKIN_GRAD_DIRS = [['diag', '斜向'], ['down', '由上到下'], ['side', '由左到右']];
// one tap: interface colour + second colour together
const SKIN_GRAD_SETS = [['#E6E6FA', '#DCEEFB', '黃昏天空（淺紫 → 淺藍）'], ['#FBE3EC', '#ECE6FB', '櫻花夢（粉 → 紫）'], ['#DDF3EA', '#DCEEFB', '海風（薄荷 → 淺藍）']];

let SKIN_AVATAR = null;            // { id, flip, y, size } while pictures show as the round picture beside each page title

// Put the round picture beside the page title (pages redraw often: called again whenever #view changes).
// 1.78.1: three sizes, and a tap opens the picture large (skinViewer), with 編輯 there.
function skinAvatar() {
  const head = document.querySelector('#view .page-head');
  const old = document.querySelector('.skin-avatar');
  if (!SKIN_AVATAR || !head) { if (old) old.remove(); return; }
  const cls = `skin-avatar size-${SKIN_AVATAR.size || 'm'}${SKIN_AVATAR.flip ? ' flip' : ''}`;
  if (old && old.parentNode === head && old.dataset.id === SKIN_AVATAR.id && old.className === cls) return;
  if (old) old.remove();
  const im = ((skinNow() || {}).images || []).find((x) => x.id === SKIN_AVATAR.id);
  const id = SKIN_AVATAR.id;
  const img = h('img', { class: cls, src: skinUrl(id), alt: '', draggable: 'false', 'data-id': id, role: 'button', tabindex: '0',
    'aria-label': `放大角色圖片${im ? `「${im.name}」` : ''}`, title: '點一下放大',
    onclick: () => skinViewer(id, { avatar: !!SKIN_AVATAR?.second }),
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); skinViewer(id, { avatar: !!SKIN_AVATAR?.second }); } } });
  img.style.setProperty('--art-y', SKIN_AVATAR.y);
  head.prepend(img);
}

// after the editor or the viewer changed something: the new look everywhere, and the settings page drawn again if it is open
function skinAfterSave(skin) {
  if (typeof S !== 'undefined' && S.st && S.st.prefs) S.st.prefs.skin = skin;
  skinApply(skin);
  if (document.getElementById('skin-set') && typeof renderRoute === 'function') renderRoute();
}

// 1.78.1 — the picture large: browse the pictures (‹ ›, arrow keys, swipe), edit one, or show it on this page
// (1.78.3: opened from an avatar that shows together with a background, its button sets the avatar's picture instead)
// 1.78.6: pictures are listed by name — 001, 002 … 010 (numbers in a name count as numbers), whatever order they were uploaded in.
// (Only how they are shown: which picture a page gets each day does not change.)
const SKIN_NAME_ORDER = new Intl.Collator('zh-Hant', { numeric: true, sensitivity: 'base' });
function skinByName(list) { return [...(list || [])].sort((a, b) => SKIN_NAME_ORDER.compare(String(a.name || ''), String(b.name || '')) || String(a.id).localeCompare(String(b.id))); }
function skinViewer(id, { avatar = false } = {}) {
  const sk = skinNow();
  if (!sk || !sk.images || !sk.images.length) return;
  const route = typeof currentRoute === 'function' ? currentRoute() : 'overview';
  // 1.78.7: with the computer away (電腦沒開也能用) only the pictures this phone keeps are listed — the others cannot be shown
  const away = skinAway(), kept = new Set(skinKeptIds());
  const list = skinByName(away ? sk.images.filter((im) => kept.has(im.id)) : sk.images);     // ‹ › go through them by name, like the gallery
  if (!list.length) { toast('電腦沒開時，只能看這支手機存著的圖片；目前還沒有存到任何一張'); return; }
  let i = Math.max(0, list.findIndex((im) => im.id === id));
  const n = list.length;
  const img = h('img', { class: 'skv-img', alt: '', draggable: 'false', decoding: 'async', fetchpriority: 'high' });
  const name = h('div', { class: 'skv-name' });
  const cur = () => list[i];
  const go = (d) => { i = (i + d + n) % n; show(); };
  const prev = h('button', { type: 'button', class: 'skv-nav prev', 'aria-label': '上一張', hidden: n < 2, onclick: () => go(-1) }, '‹');
  const next = h('button', { type: 'button', class: 'skv-nav next', 'aria-label': '下一張', hidden: n < 2, onclick: () => go(1) }, '›');
  // 「這一頁用這張」: a page that follows the rotation, or already has its own picture, gets this one as its own; otherwise it becomes the default
  const setPatch = async (patch, msg) => {
    try {
      await api('PUT', '/api/settings', { skin: patch });
      Object.assign(sk, patch);
      skinAfterSave({ ...sk });
      toast(msg); show();
    } catch (e) { fail(e); }
  };
  const pick = h('button', { type: 'button', class: 'btn sm', onclick: () => {
    const im = cur(), own = sk.pages && sk.pages[route];
    if (avatar) return setPatch({ avatar_image: im.id }, `頭像改用「${im.name}」`);
    const patch = (own || sk.rotate !== 'fixed') ? { pages: { ...(sk.pages || {}), [route]: im.id } } : { image: im.id };
    setPatch(patch, `這一頁改用「${im.name}」`);
  } }, avatar ? '頭像用這張' : (sk.rotate !== 'fixed' ? '固定這一頁用這張' : '這一頁用這張'));
  const random = h('button', { type: 'button', class: 'btn sm ghost', hidden: true, onclick: () => setPatch({ avatar_image: null }, '頭像改回隨機') }, '頭像改回隨機');
  // 1.78.9: a page fixed to one picture no longer follows 每天隨機換; said here, with the way back
  const unpin = h('button', { type: 'button', class: 'btn sm ghost', hidden: true, onclick: () => {
    const p = { ...(sk.pages || {}) }; delete p[route];
    setPatch({ pages: p }, sk.rotate === 'daily' ? '這一頁的背景改回每天隨機換' : '這一頁的背景改回跟著「換圖」的設定');
  } }, sk.rotate === 'daily' ? '這一頁改回每天隨機' : '這一頁改回跟著換');
  const edit = h('button', { type: 'button', class: 'btn sm primary', onclick: () => {
    const im = cur();
    dlg.close();
    skinEditor(im, { onSaved: (skin) => skinAfterSave(skin) });
  } }, '✏️ 編輯');
  const show = () => {
    const im = cur();
    // 1.78.7: a quiet word while the picture comes (or when the phone cannot get it right now), never an empty box
    stage.dataset.state = 'loading';
    img.onload = () => { stage.dataset.state = 'ok'; };
    img.onerror = () => { stage.dataset.state = 'missing'; };
    img.src = skinUrl(im.id); img.alt = im.name;
    if (img.complete && img.naturalWidth) stage.dataset.state = 'ok';
    // the name, then which one of how many (names are often numbers, "101　101 / 103" read like a repeat)
    name.replaceChildren(...[h('b', null, im.name), n > 1 ? h('small', { class: 'skv-pos' }, `第 ${i + 1} 張，共 ${n} 張`) : null, im.group ? h('small', { class: 'skv-pos' }, `分類：${im.group}`) : null,
      away && sk.images.length > n ? h('small', { class: 'skv-pos skv-away' }, `電腦沒開：只列出這支手機存著的 ${n} 張（全部 ${sk.images.length} 張）`) : null].filter(Boolean));
    const showing = avatar ? skinAvatarFor(sk, route, skinImageFor(sk, route)) : skinImageFor(sk, route);
    pick.hidden = showing === im.id;
    random.hidden = !(avatar && sk.avatar_image);
    const own = sk.pages && sk.pages[route];
    unpin.hidden = avatar || sk.rotate === 'fixed' || !own || own === 'none' || !sk.images.some((x) => x.id === own);
  };
  const stage = h('div', { class: 'skv-stage no-sheet-swipe', 'data-state': 'loading' }, img, prev, next,
    h('span', { class: 'skv-wait', 'aria-hidden': 'true' }), h('span', { class: 'skv-miss' }, '這張圖片現在讀不到（電腦連線後再看）'));
  let sx = null;
  stage.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  stage.addEventListener('pointerup', (e) => { if (sx !== null && Math.abs(e.clientX - sx) > 50 && n > 1) go(e.clientX < sx ? 1 : -1); sx = null; });
  show();
  const dlg = openDialog({ title: '角色圖片', wide: true,
    body: h('div', { class: 'skv' }, stage, name, h('div', { class: 'row-inline skv-acts' }, edit, pick, random, unpin)) });
  dlg.classList.add('skv-dlg');
  dlg.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); });
  return dlg;
}

function skinNow() { return (typeof S !== 'undefined' && S.st && S.st.prefs && S.st.prefs.skin) || null; }
// 1.78.6: ?v=2 — 1.78.4–1.78.5 could leave an empty picture in the phone browser's own cache for a year (the working copy has the names
// only and answered with an empty picture); the new address is asked for afresh. The picture behind it never changes (its name is its hash).
const skinUrl = (id) => `/api/skin/images/${encodeURIComponent(id)}?v=2`;
// a picture that cannot be shown (the computer is away and the phone has not kept it): no broken-image sign, a quiet placeholder instead
document.addEventListener('error', (e) => {
  const t = e.target;
  if (!t || t.tagName !== 'IMG' || !/\/api\/skin\/images\//.test(t.getAttribute('src') || '')) return;
  t.classList.add('skin-broken');
  if (t.parentElement) t.parentElement.classList.add('skin-missing');
}, true);
document.addEventListener('load', (e) => {
  const t = e.target;
  if (t && t.tagName === 'IMG' && t.classList.contains('skin-broken')) { t.classList.remove('skin-broken'); if (t.parentElement) t.parentElement.classList.remove('skin-missing'); }
}, true);
const skinPhone = () => window.matchMedia('(max-width: 720px), (max-height: 500px) and (orientation: landscape) and (pointer: coarse)').matches;

// 每天隨機換 (1.78.1): every page draws its own picture at random from the gallery each day — the same all day long, never the same
// two days running, and over n days each of the n pictures once (a shuffled round per page). The draw comes from the local date and
// the page, so every device shows the same.
function skinHash(s) { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
function skinRound(n, round, route) {
  const p = [...Array(n).keys()];
  let x = skinHash(`${round}|${route}`) || 1;
  for (let i = n - 1; i > 0; i--) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; x >>>= 0; const j = x % (i + 1); [p[i], p[j]] = [p[j], p[i]]; }
  return p;
}
function skinDaily(n, route, now) {
  if (n < 2) return 0;
  const day = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5), round = Math.floor(day / n);
  if (n === 2) return (day + skinHash(route)) % 2;           // two pictures: simply take turns
  const p = skinRound(n, round, route), last = skinRound(n, round - 1, route)[n - 1];
  if (p[0] === last) [p[0], p[1]] = [p[1], p[0]];          // a new round never starts with the picture the last one ended on
  return p[day % n];
}

// 1.78.4 輪播清單: the pictures that take part in the rotation of the background (skip_bg) or of the avatar (skip_avatar) — all but the
// ones unticked; if every one is unticked, all of them again
function skinPool(sk, key) {
  const skip = new Set((sk && sk[key]) || []);
  const pool = ((sk && sk.images) || []).filter((im) => !skip.has(im.id));
  return pool.length ? pool : ((sk && sk.images) || []);
}

// Which picture this page shows: its own choice, else by the rotation rule
function skinImageFor(sk, route, now = new Date()) {
  if (!sk || !sk.images || !sk.images.length) return null;
  const own = sk.pages && sk.pages[route];
  if (own === 'none') return null;
  if (own && sk.images.some((im) => im.id === own)) return own;
  const pool = skinPool(sk, 'skip_bg');
  if (sk.rotate === 'daily') return pool[skinDaily(pool.length, route, now)].id;
  if (sk.rotate === 'page') { const i = Math.max(0, Object.keys(SKIN_PAGE_NAMES).indexOf(route)); return pool[i % pool.length].id; }
  return sk.images.some((im) => im.id === sk.image) ? sk.image : sk.images[0].id;
}

// 1.78.3 — the avatar's picture when it shows together with a background (or banner, standee, side picture): its own choice, else drawn
// by the same rule as the background (每天隨機換 / 每頁不同 / the one after the default) but never the background's own picture
function skinAvatarFor(sk, route, bgId, now = new Date()) {
  const all = (sk && sk.images) || [];
  if (!all.length) return null;
  if (sk.avatar_image && all.some((im) => im.id === sk.avatar_image)) return sk.avatar_image;
  const imgs = sk.rotate === 'fixed' ? all : skinPool(sk, 'skip_avatar');
  const n = imgs.length;
  let i;
  if (sk.rotate === 'daily') i = skinDaily(n, `${route}|avatar`, now);
  else if (sk.rotate === 'page') i = (Math.max(0, Object.keys(SKIN_PAGE_NAMES).indexOf(route)) + 1) % n;
  else i = (Math.max(0, imgs.findIndex((im) => im.id === (sk.image || imgs[0].id))) + 1) % n;
  if (n > 1 && imgs[i].id === bgId) i = (i + 1) % n;
  return imgs[i].id;
}

// 1.78.4 — the phone keeps a few pictures for when the computer is away: today's and tomorrow's of every page (background and
// avatar), the chosen ones; when it works from its own copy, only those are drawn from
const SKIN_KEEP = 'tallomi-skin', SKIN_KEPT = 'pw_skin_kept', SKIN_KEEP_MAX = 30;
const skinAway = () => typeof LOC !== 'undefined' && LOC.mode === 'local';
function skinKeptIds() { try { return JSON.parse(localStorage.getItem(SKIN_KEPT) || '[]'); } catch { return []; } }
function skinWanted(sk) {
  const out = [], add = (id) => { if (id && !out.includes(id) && sk.images.some((im) => im.id === id)) out.push(id); };
  add(sk.image); add(sk.avatar_image);
  Object.values(sk.pages || {}).forEach(add);
  const today = new Date(), tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 12);
  for (const day of [today, tomorrow]) for (const r of Object.keys(SKIN_PAGE_NAMES)) {
    const bg = skinImageFor(sk, r, day); add(bg);
    if (sk.avatar_too) add(skinAvatarFor(sk, r, bg, day));
  }
  return out.slice(0, SKIN_KEEP_MAX);
}
async function skinBlob(id) {
  try { const c = await caches.open(SKIN_KEEP), hit = await c.match(skinUrl(id), { ignoreSearch: true }); if (hit) { const b = await hit.blob(); if (b.size) return b; } } catch { /* no cache */ }
  const r = await fetch(skinUrl(id));
  if (!r.ok) throw new Error('這張圖片讀不出來');
  const b = await r.blob();
  if (!b.size) throw new Error('這張圖片在手機上沒有存，電腦連線後再試');
  return b;
}
// a picture added or edited while the computer is away: kept on the phone at once, so it shows before the computer has it
async function skinKeepNow(id, dataUrl) {
  try {
    if (!window.caches) return;
    const [head, b64] = String(dataUrl).split(',', 2), type = (head.match(/^data:([^;]+)/) || [])[1] || 'image/png';
    const bin = atob(b64), buf = new Uint8Array(bin.length);                         // (decoded here: the page may not fetch data: addresses)
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const blob = new Blob([buf], { type });
    await (await caches.open(SKIN_KEEP)).put(skinUrl(id), new Response(blob, { headers: { 'Content-Type': blob.type } }));
    const kept = skinKeptIds(); if (!kept.includes(id)) { kept.push(id); localStorage.setItem(SKIN_KEPT, JSON.stringify(kept)); }
  } catch { /* shown once the computer is back */ }
}
let skinKeeping = false, skinKeptKey = '';
async function skinKeep(sk = skinNow()) {
  if (skinKeeping || !sk || !sk.images || !sk.images.length || !window.caches || !skinPhone() || skinAway()) return;
  if (typeof locOn === 'function' && !locOn()) return;                                     // only with 電腦沒開也能用
  const want = skinWanted(sk), key = want.join(',');
  if (key === skinKeptKey) return;                                                        // nothing new since last time
  skinKeeping = true;
  try {
    const c = await caches.open(SKIN_KEEP), kept = [];
    for (const id of want) {
      const u = skinUrl(id);
      const hit = await c.match(u, { ignoreSearch: true });
      if (hit && !(await hit.clone().blob()).size) await c.delete(u, { ignoreSearch: true });      // 1.78.6: an empty copy kept by 1.78.4–1.78.5
      if (!hit || !(await hit.blob()).size) {
        const r = await fetch(u);
        if (!r.ok) continue;
        const blob = await r.blob();
        if (!blob.size) continue;
        await c.put(u, new Response(blob, { headers: { 'Content-Type': blob.type || r.headers.get('Content-Type') || 'image/png' } }));
      }
      kept.push(id);
    }
    for (const req of await c.keys()) { const id = decodeURIComponent(new URL(req.url).pathname.split('/').pop()); if (!want.includes(id)) await c.delete(req); }
    localStorage.setItem(SKIN_KEPT, JSON.stringify(kept));
    if (kept.length === want.length) skinKeptKey = key;
  } catch { /* try again next time */ } finally { skinKeeping = false; }
}

function skinApply(sk = skinNow(), route = typeof currentRoute === 'function' ? currentRoute() : 'overview') {
  const root = document.documentElement;
  if (sk && skinAway() && sk.images) { const kept = new Set(skinKeptIds()); sk = { ...sk, images: sk.images.filter((im) => kept.has(im.id)) }; }
  const anime = !!sk && sk.style === 'anime';
  root.dataset.skin = anime ? 'anime' : 'classic';
  if (!anime && sk && sk.classic_cards) root.dataset.cards = '1'; else delete root.dataset.cards;      // 1.78.7 經典風卡片
  root.style.setProperty('--cards-p', `${(sk && sk.cards_alpha) || 92}%`);                                  // …and how see-through its cards are
  try { localStorage.setItem('pw_skin', root.dataset.skin); } catch { /* storage unavailable */ }
  // the gradient layer (anime style only), fixed behind everything so it does not stretch while the page scrolls
  // (1.78.3: the screentone layer is there with every anime page, gradient or not — painted once, not on every scroll frame)
  let bg = document.getElementById('skin-bg');
  if (anime && !bg) { bg = document.createElement('div'); bg.id = 'skin-bg'; bg.setAttribute('aria-hidden', 'true'); document.body.prepend(bg); }
  if (!anime && bg) bg.remove();
  if (anime && sk.grad) {
    root.style.setProperty('--grad2', sk.grad);
    root.dataset.grad = sk.grad_dir || 'diag';
  } else {
    root.style.removeProperty('--grad2');
    delete root.dataset.grad;
  }
  // the picture. It never covers what you read: a standee uses only the empty space right of the page; where there is
  // none (narrower windows, phones) it becomes a small round picture beside the page title.
  let art = document.getElementById('skin-art');
  if (!art) { art = document.createElement('div'); art.id = 'skin-art'; art.setAttribute('aria-hidden', 'true'); document.body.prepend(art); }
  document.querySelectorAll('.skin-side-art').forEach((n) => n.remove());
  const id = skinImageFor(sk, route);
  skinPalette(anime, id);
  let mode = id ? sk.place : 'none';
  if (id && skinPhone()) mode = { small: 'avatar', banner: 'banner', background: 'background', hide: 'none' }[sk.phone] || 'avatar';
  let free = 0;
  if (mode === 'corner') {
    const main = document.querySelector('.main');
    free = Math.floor(window.innerWidth - (main ? main.getBoundingClientRect().right : window.innerWidth) - 12);
    if (free < 170) mode = 'avatar';
  }
  root.dataset.art = mode;           // CSS lifts the page above a standee or a background in either style (1.78.1: the 經典 style had the picture over the text)
  const both = !!id && sk.avatar_too && mode !== 'avatar' && mode !== 'none';         // 1.78.3: the avatar too, with a picture of its own
  SKIN_AVATAR = mode === 'avatar' ? { id, flip: !!sk.flip, y: sk.y, size: sk.avatar_size }
    : both ? { id: skinAvatarFor(sk, route, id), flip: false, y: 30, size: sk.avatar_size, second: true } : null;
  skinAvatar();
  // 1.78.1 標題區背景: the picture behind the top of the page, fading out downwards; it scrolls away with the page and takes no room
  let ban = document.querySelector('.main > .skin-banner');
  const main = document.querySelector('.main');
  if (mode === 'banner' && main) {
    if (!ban) { ban = h('div', { class: 'skin-banner', 'aria-hidden': 'true' }, h('img', { alt: '', draggable: 'false', decoding: 'async' })); main.prepend(ban); }
    ban.classList.toggle('flip', !!sk.flip);
    for (const [k, v] of [['--art-size', sk.size], ['--art-op', sk.opacity / 100], ['--art-x', sk.x], ['--art-y', sk.y]]) ban.style.setProperty(k, v);
    const bi = ban.querySelector('img');
    if (bi.getAttribute('src') !== skinUrl(id)) bi.src = skinUrl(id);
  } else if (ban) ban.remove();
  if (mode === 'none' || mode === 'avatar' || mode === 'banner') { art.replaceChildren(); art.className = ''; }
  else {
    art.className = `place-${mode}${sk.flip ? ' flip' : ''}${sk.blur > 0 ? ' blurred' : ''}`;
    for (const [k, v] of [['--art-size', sk.size], ['--art-op', sk.opacity / 100], ['--art-blur', sk.blur], ['--art-x', sk.x], ['--art-y', sk.y], ['--art-free', `${free}px`],
      ['--bg-fit', sk.bg_fit || 'contain'], ['--bg-zoom', (sk.bg_zoom || 100) / 100]]) art.style.setProperty(k, v);
    if (mode === 'side') {
      art.replaceChildren();
      const foot = document.querySelector('.side .side-foot');
      if (foot) {
        const img = h('img', { class: 'skin-side-art' + (sk.flip ? ' flip' : ''), src: skinUrl(id), alt: '', draggable: 'false' });
        img.style.setProperty('--art-size', sk.size); img.style.setProperty('--art-op', sk.opacity / 100);
        foot.before(img);
      }
    } else {
      // 整頁背景 (1.78.1): the picture at the chosen size (完整顯示 / 填滿畫面, 縮放) over a blurred copy of itself that fills the rest
      let img = art.querySelector('img.main-img');
      if (!img) { art.replaceChildren(); img = h('img', { class: 'main-img', alt: '', draggable: 'false', decoding: 'async' }); art.append(img); }
      let fill = art.querySelector('img.fill');
      if (mode === 'background' && !fill) { fill = h('img', { class: 'fill', alt: '', draggable: 'false', decoding: 'async' }); art.prepend(fill); }
      if (mode !== 'background' && fill) { fill.remove(); fill = null; }
      if (img.getAttribute('src') !== skinUrl(id)) img.src = skinUrl(id);
      if (mode === 'background') { img.onload = () => skinFadeEdges(img); skinFadeEdges(img); } else skinFadeEdges(img, true);
      if (fill && fill.dataset.id !== id) { fill.dataset.id = id; skinSoft(id).then((u) => { if (fill.dataset.id === id) fill.src = u; }); }
    }
  }
  // falling petals: only with the anime style, never when the system asks for less motion
  const wantPetals = anime && sk.petals && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pet = document.getElementById('skin-petals');
  if (wantPetals && !pet) {
    pet = h('div', { id: 'skin-petals', 'aria-hidden': 'true' });
    // 1.78.9: each petal falls at an even speed (the outer <i>) and sways side to side easing in and out (the inner <b>); the old single
    // zig-zag path turned sharply four times a fall, which looked like stutter. Only transforms move, so the phone's compositor does it.
    for (let i = 0, n = skinPhone() ? 8 : 14; i < n; i++) {
      const p = h('i', null, h('b'));
      p.style.setProperty('--x', `${(i * 37 + 11) % 100}%`);
      p.style.setProperty('--d', `${11 + (i * 7) % 9}s`);
      p.style.setProperty('--delay', `${-((i * 3.1) % 14).toFixed(1)}s`);
      p.style.setProperty('--sway', `${(2.6 + ((i * 5) % 4) * 0.5).toFixed(1)}s`);
      p.style.setProperty('--s', `${0.7 + ((i * 13) % 6) / 10}`);
      pet.append(p);
    }
    // in front of the picture (it used to fall behind it, half hidden) and behind the page (.app sits above)
    const artNow = document.getElementById('skin-art');
    if (artNow) artNow.after(pet); else document.body.prepend(pet);
  } else if (!wantPetals && pet) pet.remove();
}

// 1.78.6: chart colours follow the look. 經典 keeps its colours; 動漫風 uses soft purple / pink / lavender / peach…, turned to start from the main
// colour of the page's picture (worked out once per picture from its 40 px soft copy and remembered on this device). Every chart, legend dot and
// share bar reads PALETTE, so it is changed in place.
const SKIN_PAL_ANIME = ['#8E5CC2', '#E0699B', '#5FA8D3', '#F09A6E', '#4FAF95', '#B58BE6', '#D4A93F', '#C2577E'];
let SKIN_PAL_CLASSIC = null;
function skinPalSet(list) {
  if (typeof PALETTE === 'undefined') return false;
  if (!SKIN_PAL_CLASSIC) SKIN_PAL_CLASSIC = PALETTE.slice();
  if (PALETTE.join() === list.join()) return false;
  PALETTE.splice(0, PALETTE.length, ...list);
  return true;
}
function skinPalFromHue(hue) {               // eight colours around the wheel from the picture's hue, light enough to look soft, dark enough to read
  const out = [];
  const hex = (hh, sat, lig) => {                      // HSL to #rrggbb (some charts mix their own see-through shades from it)
    const a = sat * Math.min(lig, 1 - lig), f = (n) => { const k = (n + hh / 30) % 12; return Math.round(255 * (lig - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
    return `#${f(0)}${f(8)}${f(4)}`;
  };
  for (let i = 0; i < 8; i++) out.push(hex((hue + i * 47) % 360, i % 2 ? .52 : .58, i % 2 ? .66 : .57));
  return out;
}
function skinHueOf(url) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = 24; c.height = Math.max(1, Math.round(24 * im.height / im.width));
        const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height);
        const px = g.getImageData(0, 0, c.width, c.height).data;
        let x = 0, y = 0, wsum = 0;
        for (let i = 0; i < px.length; i += 4) {
          const r = px[i] / 255, gg = px[i + 1] / 255, b = px[i + 2] / 255, a = px[i + 3] / 255;
          const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn;
          if (a < .5 || d < .12 || mx < .2) continue;               // skip see-through, grey, white and black pixels
          let hh = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
          hh *= 60; const w = d * a;
          x += Math.cos(hh * Math.PI / 180) * w; y += Math.sin(hh * Math.PI / 180) * w; wsum += w;
        }
        res(wsum > 0.5 ? (Math.atan2(y, x) * 180 / Math.PI + 360) % 360 : null);
      } catch { res(null); }
    };
    im.onerror = () => res(null);
    im.src = url;
  });
}
const SKIN_HUE_ASKED = new Set();
function skinSaveHue(id, hue) {                     // into the book (offline: queued with the other picture changes), and into the state on screen
  const entry = ((skinNow() || {}).images || []).find((im) => im.id === id);
  if (entry) entry.hue = hue;
  if (typeof api === 'function') api('PUT', `/api/skin/images/${encodeURIComponent(id)}`, { hue }).catch(() => { /* this device keeps it meanwhile */ });
}
// called by app.js before a page is drawn, so the first charts already have the right colours
function skinPaletteNow() {
  const sk = skinNow();
  skinPalette(!!sk && sk.style === 'anime', sk ? skinImageFor(sk, typeof currentRoute === 'function' ? currentRoute() : 'overview') : null, true);
}
function skinPalette(anime, id, quiet) {
  const redraw = (changed) => {                // only the page already on screen (on a page change the new page is drawn next anyway)
    if (changed && !quiet && typeof S !== 'undefined' && S.charts && S.charts.length && typeof renderRoute === 'function' && typeof currentRoute === 'function' && S.route === currentRoute()) renderRoute();
  };
  if (!anime) { if (SKIN_PAL_CLASSIC) redraw(skinPalSet(SKIN_PAL_CLASSIC)); return; }
  // 1.78.7: the hue is kept with the picture in the book (worked out once, by whichever device sees the picture first); 1.78.6 kept it in
  // this browser only — such a value is moved into the book the first time
  const entry = ((skinNow() || {}).images || []).find((im) => im.id === id);
  let hue = entry && Number.isInteger(entry.hue) ? entry.hue : null, local = null;
  try { const v = id && localStorage.getItem('tallomi:skin-hue:' + id); if (v != null && v !== '') local = v === 'none' ? 'none' : +v; } catch { /* storage may be off */ }
  if (hue == null && typeof local === 'number') { hue = local; skinSaveHue(id, local); }
  redraw(skinPalSet(hue == null ? SKIN_PAL_ANIME : skinPalFromHue(hue)));
  if (!id || hue != null || local === 'none' || SKIN_HUE_ASKED.has(id)) return;
  SKIN_HUE_ASKED.add(id);
  skinSoft(id).then(skinHueOf).then((h0) => {
    try { localStorage.setItem('tallomi:skin-hue:' + id, h0 == null ? 'none' : String(Math.round(h0))); } catch { /* not kept: worked out again next time */ }
    if (h0 != null) skinSaveHue(id, Math.round(h0) % 360);
    const sk = skinNow();
    if (!sk || sk.style !== 'anime' || skinImageFor(sk, typeof currentRoute === 'function' ? currentRoute() : 'overview') !== id) return;
    // redraw once if a chart is on screen in the old colours
    if (skinPalSet(h0 == null ? SKIN_PAL_ANIME : skinPalFromHue(h0)) && typeof S !== 'undefined' && S.charts && S.charts.length && typeof renderRoute === 'function' && S.route === currentRoute()) renderRoute();
  });
}

// 1.78.6: a 「完整顯示」 background no longer ends in a hard straight edge: the picture fades out over its last ~10 % into the soft copy around it.
// The mask follows where object-fit / object-position actually draw the picture (it is in the image's own box, so flipping and 背景縮放 move it along).
function skinFadeEdges(img, off) {
  if (!img) return;
  const set = (v) => { img.style.maskImage = v; img.style.webkitMaskImage = v; img.style.maskComposite = v ? 'intersect' : ''; img.style.webkitMaskComposite = v ? 'source-in' : ''; };
  if (off || !img.naturalWidth) { if (off) set(''); return; }
  const art = img.parentNode; if (!art) return;
  const cs = getComputedStyle(art), W = art.clientWidth, H = art.clientHeight;
  if (!W || !H) return;
  const val = (k, d) => { const n = parseFloat(cs.getPropertyValue(k)); return Number.isFinite(n) ? n : d; };
  const cover = cs.getPropertyValue('--bg-fit').trim() === 'cover';
  const iw = img.naturalWidth, ih = img.naturalHeight, sc = cover ? Math.max(W / iw, H / ih) : Math.min(W / iw, H / ih);
  const cw = iw * sc, ch = ih * sc, L = (W - cw) * val('--art-x', 50) / 100, T = (H - ch) * val('--art-y', 30) / 100;
  const ramp = (dir, a, len, full) => {
    if (len >= full - 2) return 'linear-gradient(#000, #000)';             // the picture reaches both edges this way: nothing to fade
    const f = Math.max(24, len * .1);
    return `linear-gradient(${dir}, transparent ${a.toFixed(1)}px, #000 ${(a + f).toFixed(1)}px, #000 ${(a + len - f).toFixed(1)}px, transparent ${(a + len).toFixed(1)}px)`;
  };
  set(`${ramp('to right', L, cw, W)}, ${ramp('to bottom', T, ch, H)}`);
}
let skinFadeTimer = 0;
window.addEventListener('resize', () => { clearTimeout(skinFadeTimer); skinFadeTimer = setTimeout(() => skinFadeEdges(document.querySelector('#skin-art.place-background img.main-img')), 150); });

// 1.78.3: the soft copy that fills around a 「完整顯示」 background — the picture drawn 40 px wide and scaled up by the browser is already
// a smooth blur, without a live blur filter over the whole screen. Made once per picture.
const SKIN_SOFT = new Map();
function skinSoft(id) {
  if (!SKIN_SOFT.has(id)) SKIN_SOFT.set(id, (async () => {
    try {
      await new Promise((r) => (window.requestIdleCallback || setTimeout)(r, { timeout: 600 }));      // after the page has been drawn
      const blob = await skinBlob(id);                                                              // (from the phone's kept copy or the browser's cache)
      const bm = await createImageBitmap(blob, { resizeWidth: 40, resizeQuality: 'medium' });       // decoded and shrunk off the main thread
      const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height;
      c.getContext('2d').drawImage(bm, 0, 0);
      if (bm.close) bm.close();
      return c.toDataURL('image/png');
    } catch { return skinUrl(id); }
  })());
  return SKIN_SOFT.get(id);
}

// The main colour of a picture (for 「用這張的顏色」): the most common saturated hue, made pastel for a light page
function skinColorOf(img) {
  const c = document.createElement('canvas'), n = 48;
  c.width = n; c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, n, n);
  const px = g.getImageData(0, 0, n, n).data, bins = new Array(24).fill(0).map(() => ({ w: 0, s: 0, l: 0 }));
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;                                        // transparent cut-out background
    const r = px[i] / 255, gg = px[i + 1] / 255, b = px[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, d = mx - mn;
    if (d < 0.12 || l < 0.12 || l > 0.94) continue;                       // greys, black lines, white highlights
    const s = d / (1 - Math.abs(2 * l - 1));
    let hue = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
    hue = (hue * 60 + 360) % 360;
    const bin = bins[Math.floor(hue / 15)];
    bin.w += s; bin.s += s; bin.l += l;
  }
  let best = -1, bi = 0;
  bins.forEach((b, i) => { if (b.w > best) { best = b.w; bi = i; } });
  if (best <= 0) return null;
  const hue = bi * 15 + 7.5, sat = Math.min(0.75, bins[bi].s / bins[bi].w);
  // pastel page colour: high lightness, keep the hue
  const hsl2hex = (H, Sx, L) => { const k = (n2) => (n2 + H / 30) % 12, a = Sx * Math.min(L, 1 - L);
    const f = (n2) => L - a * Math.max(-1, Math.min(k(n2) - 3, Math.min(9 - k(n2), 1)));
    return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase(); };
  return hsl2hex(hue, Math.max(0.45, sat), 0.91);
}

// Shrink a chosen file to at most 1600 px on its long side (WebP keeps a transparent cut-out transparent)
function skinHasAlpha(c, file) {
  if (/jpe?g/i.test(file.type || '')) return false;                                  // a JPEG has no see-through parts
  try {
    const w = Math.min(c.width, 200), hgt = Math.max(1, Math.round(c.height * w / c.width));
    const t = document.createElement('canvas'); t.width = w; t.height = hgt;
    const g = t.getContext('2d'); g.drawImage(c, 0, 0, w, hgt);
    const px = g.getImageData(0, 0, w, hgt).data;
    for (let i = 3; i < px.length; i += 4) if (px[i] < 250) return true;
    return false;
  } catch { return true; }
}
async function skinShrink(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const color = skinColorOf(c);
  let data = c.toDataURL('image/webp', 0.9);
  if (!data.startsWith('data:image/webp')) {
    // browsers without WebP encoding (Safari on the iPhone): 1.78.6 — a photo becomes a JPEG (a 1600 px photo as PNG was several MB, slow
    // to send over the phone's connection and heavy in the phone's offline log); only a picture with see-through parts stays PNG
    data = skinHasAlpha(c, file) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9);
  }
  return { data, color };
}

// Settings → 外觀 → 風格
function skinSettings({ chooseColor } = {}) {
  const box = h('div', { class: 'skin-set', id: 'skin-set' });
  let sk = { ...(skinNow() || {}) };
  let timer = null, pending = {};
  // only the changed fields go to the book (the picture list changes only by upload / delete), merged while a slider moves
  const save = (patch, { now = false } = {}) => {
    sk = { ...sk, ...patch };
    S.st.prefs.skin = sk;
    skinApply(sk);
    pending = { ...pending, ...patch };
    clearTimeout(timer);
    const go = async () => { const p = pending; pending = {}; try { await api('PUT', '/api/settings', { skin: p }); } catch (e) { fail(e); } };
    if (now) go(); else timer = setTimeout(go, 350);
  };
  const seg = (name, list, key, after) => h('div', { class: 'seg', role: 'group', 'aria-label': name },
    list.map(([v, l]) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(sk[key] === v), onclick: (e) => {
      save({ [key]: v }, { now: true });
      e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
      if (after) after(v);
    } }, l)));
  const range = (label, key, min, max, unit = '') => {
    const out = h('span', { class: 'muted' }, `${sk[key]}${unit}`);
    return h('label', { class: 'field' }, h('span', null, label, '　', out),
      h('input', { type: 'range', min, max, value: sk[key], name: `skin-${key}`, oninput: (e) => { out.textContent = `${e.target.value}${unit}`; save({ [key]: +e.target.value }); } }));
  };
  const check = (label, key) => h('label', { class: 'row-inline' }, h('input', { type: 'checkbox', name: `skin-${key}`, checked: !!sk[key], onchange: (e) => { save({ [key]: e.target.checked }, { now: true }); if (key === 'avatar_too') { sk = { ...sk, avatar_too: e.target.checked }; paintGallery(); } } }), h('span', null, label));

  // after an upload, an edit or a delete: the settings page may have been drawn again meanwhile (another change refreshed it), so the
  // pictures are redrawn in the box that is on the screen now, not in this one if it is no longer there
  const repaint = () => {
    if (box.isConnected) { paintGallery(); paintPages(); return; }
    const live = document.getElementById('skin-set');
    if (live) live.replaceWith(skinSettings({ chooseColor }));
  };
  const gallery = h('div', { class: 'skin-gallery', id: 'skin-gallery' });
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', multiple: true, hidden: true, id: 'skin-file', onchange: async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    // 1.78.6: many photos at once from the phone — one after another, with 上傳中 3／10 on the button, one message at the end
    const btn = () => document.getElementById('skin-add');
    const label = (t) => { const b = btn(); if (b) { b.textContent = t; b.disabled = !!files.length && !t.startsWith('＋'); } };
    let added = 0, first = null, defaultBefore = sk.image; const newIds = [];
    for (const [n, f] of files.entries()) {
      label(`上傳中 ${n + 1}／${files.length}`);
      try {
        const { data, color } = await skinShrink(f);
        const r = await api('POST', '/api/skin/images', { name: f.name.replace(/\.[^.]+$/, ''), data, color });
        if (skinAway()) await skinKeepNow(r.image.id, data);                                          // (offline: shows at once)
        sk = { ...sk, images: r.skin.images, image: sk.image || r.image.id };
        if (!r.skin.image) sk.image = r.image.id;
        S.st.prefs.skin = sk;
        added += 1; first = first || r.image.name; newIds.push(r.image.id);
      } catch (err) { fail(err); }
    }
    label('＋ 上傳圖片');
    if (newIds.length && galState.g && galState.g !== NOGROUP) {                   // 1.78.7: uploaded while a 分類 is shown: they go in it
      try { const r = await api('PUT', '/api/skin/groups', { ids: newIds, group: galState.g }); sk = { ...sk, images: r.skin.images }; S.st.prefs.skin = sk; } catch (err) { fail(err); }
    }
    if (sk.image && sk.image !== defaultBefore) { try { await api('PUT', '/api/settings', { skin: { image: sk.image } }); } catch (err) { fail(err); } }
    if (added) toast(added === 1 ? `已加入「${first}」` : `已加入 ${added} 張圖片`);
    skinApply(sk); repaint();
  } });
  const pool = (key, id, on) => {
    const skip = new Set(sk[key] || []);
    if (on) skip.delete(id); else skip.add(id);
    sk = { ...sk, [key]: [...skip] }; S.st.prefs.skin = sk;
    save({ [key]: sk[key] }, { now: true });
    skinApply(sk);
    paintPin();
  };
  // 1.78.5 輪播清單的批次勾選: 全選／全不選／只勾這幾張…, for the background and (with 標題旁也放頭像) the avatar
  const poolBar = h('div', { class: 'skin-poolbar', id: 'skin-poolbar' });
  const setSkip = (key, list) => { save({ [key]: list }, { now: true }); paintGallery(); };
  const pickDialog = (key) => {
    const imgs = skinByName(sk.images), st = { q: '', g: '' };                       // 1.78.7: with the search box and the 分類 chips
    const on = new Set(imgs.filter((im) => !(sk[key] || []).includes(im.id)).map((im) => im.id));
    const grid = h('div', { class: 'skin-pickgrid' });
    const info = h('span', { class: 'hint' });
    const shown = () => imgs.filter((im) => fits(im, st));
    const paint = () => {
      bar.paint();
      info.textContent = `已勾 ${on.size} / ${imgs.length} 張${on.size === 0 ? '（一張都不勾 = 全部參與）' : ''}`;
      grid.replaceChildren(...shown().map((im) => h('button', { type: 'button', class: 'skin-pick', 'aria-pressed': String(on.has(im.id)), title: im.name, 'aria-label': im.name,
        onclick: () => { if (on.has(im.id)) on.delete(im.id); else on.add(im.id); paint(); } },
        h('img', { src: skinUrl(im.id), alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }), h('span', null, im.name))));
    };
    const bar = filterBar(st, () => paint());
    paint();
    const dlg = openDialog({ title: key === 'skip_bg' ? '背景輪播：只勾這幾張' : '頭像輪播：只勾這幾張', wide: true,
      body: h('div', { class: 'skin-pickbox' }, bar.el,
        h('div', { class: 'row-inline' }, h('button', { type: 'button', class: 'btn sm', onclick: () => { shown().forEach((im) => on.add(im.id)); paint(); } }, '全選這裡的'),
          h('button', { type: 'button', class: 'btn sm', onclick: () => { shown().forEach((im) => on.delete(im.id)); paint(); } }, '全不選這裡的'), info),
        grid, h('span', { class: 'hint' }, '點照片切換要不要參與「每天隨機換」和「每頁不同」。')),
      primary: { label: '套用', run: () => setSkip(key, imgs.filter((im) => !on.has(im.id)).map((im) => im.id)) } });
    dlg.classList.add('skin-pickdlg');
  };
  const paintPoolBar = () => {
    paintPin();                                               // (which pictures take part decides the 「只有 1 張」 note)
    const imgs = sk.images || [];
    if (imgs.length < 2) { poolBar.replaceChildren(); return; }
    const keys = [['skip_bg', '背景輪播'], ...(sk.avatar_too ? [['skip_avatar', '頭像輪播']] : [])];
    poolBar.replaceChildren(...keys.map(([key, label]) => {
      const n = imgs.length - (sk[key] || []).filter((id) => imgs.some((im) => im.id === id)).length;
      return h('div', { class: 'row-inline skin-poolrow' }, h('span', null, `${label}：${n === 0 ? '全部（一張都不勾）' : `${n} / ${imgs.length} 張`}`),
        h('button', { type: 'button', class: 'btn sm ghost', onclick: () => setSkip(key, []) }, '全選'),
        h('button', { type: 'button', class: 'btn sm ghost', onclick: () => setSkip(key, imgs.map((im) => im.id)) }, '全不選'),
        h('button', { type: 'button', class: 'btn sm', onclick: () => pickDialog(key) }, '只勾這幾張…'));
    }));
  };
  // 1.78.7: many pictures — find them by name and sort them into 分類 (a folder-like group per picture; one picture, one group)
  const NOGROUP = '\u0000none';
  const groupCounts = () => { const m = new Map(); for (const im of sk.images || []) { const g = im.group || ''; m.set(g, (m.get(g) || 0) + 1); } return m; };
  const groupNames = () => [...groupCounts().keys()].filter(Boolean).sort((a, b) => SKIN_NAME_ORDER.compare(a, b));
  const fits = (im, st) => (!st.q || String(im.name || '').toLowerCase().includes(st.q.toLowerCase()))
    && (!st.g || (st.g === NOGROUP ? !im.group : im.group === st.g));
  // the search box and the 分類 chips; `st` = { q, g }, `changed()` repaints whatever they filter
  const filterBar = (st, changed, extra) => {
    const q = h('input', { type: 'text', inputmode: 'search', enterkeyhint: 'search', class: 'skin-q', placeholder: '搜尋名稱', 'aria-label': '用名稱搜尋圖片', value: st.q, autocomplete: 'off',
      oninput: (e) => { st.q = e.target.value.trim(); changed(); } });
    const chips = h('div', { class: 'skin-groups', role: 'group', 'aria-label': '分類' });
    const paint = () => {
      const m = groupCounts(), names = groupNames(), none = m.get('') || 0;
      if (st.g && st.g !== NOGROUP && !names.includes(st.g)) st.g = '';
      const chip = (g, label, n) => h('button', { type: 'button', class: 'skin-gchip', 'aria-pressed': String(st.g === g), onclick: () => { st.g = g; changed(); } }, label, h('small', null, String(n)));
      chips.replaceChildren(...(names.length ? [chip('', '全部', (sk.images || []).length), ...names.map((g) => chip(g, g, m.get(g))), ...(none ? [chip(NOGROUP, '未分類', none)] : [])] : []), ...(extra ? [extra()] : []));
    };
    paint();
    return { el: h('div', { class: 'skin-filter' }, q, chips), paint };
  };
  const galState = { q: '', g: (() => { try { return localStorage.getItem('pw_skin_group') || ''; } catch { return ''; } })() };
  const galBar = filterBar(galState, () => { try { localStorage.setItem('pw_skin_group', galState.g); } catch { /* not kept */ } paintGallery(); },
    () => h('button', { type: 'button', class: 'btn sm', id: 'skin-group-edit', onclick: () => groupDialog() }, '整理分類…'));
  // 整理分類: tick pictures, then put them in a 分類 (a new name or one that exists) or take them out of theirs
  const groupDialog = () => {
    const st = { q: galState.q, g: galState.g }, on = new Set();
    const grid = h('div', { class: 'skin-pickgrid' }), info = h('span', { class: 'hint' });
    const name = h('input', { type: 'text', maxlength: 20, placeholder: '分類名稱，例如 舞台、日常', 'aria-label': '分類名稱', list: 'skin-group-names', value: st.g && st.g !== NOGROUP ? st.g : '' });
    const names = h('datalist', { id: 'skin-group-names' }, groupNames().map((g) => h('option', { value: g })));
    const shown = () => skinByName(sk.images).filter((im) => fits(im, st));
    const paint = () => {
      bar.paint();
      const list = shown();
      info.textContent = `已勾 ${on.size} 張（這裡顯示 ${list.length} 張）`;
      grid.replaceChildren(...list.map((im) => h('button', { type: 'button', class: 'skin-pick', 'aria-pressed': String(on.has(im.id)), title: im.name, 'aria-label': im.name,
        onclick: () => { if (on.has(im.id)) on.delete(im.id); else on.add(im.id); paint(); } },
        h('img', { src: skinUrl(im.id), alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }), h('span', null, im.name), im.group ? h('em', { class: 'skin-gtag' }, im.group) : null)));
    };
    const bar = filterBar(st, paint);
    const apply = async (group) => {
      if (!on.size) throw new Error('先點選要分類的圖片');
      const r = await api('PUT', '/api/skin/groups', { ids: [...on], group });
      sk = { ...sk, images: r.skin.images }; S.st.prefs.skin = { ...(S.st.prefs.skin || {}), images: r.skin.images };
      if (group) { galState.g = group; try { localStorage.setItem('pw_skin_group', group); } catch { /* not kept */ } }
      toast(group ? `已把 ${on.size} 張放進「${group}」` : `已把 ${on.size} 張移出分類`);
      repaint();
    };
    paint();
    const dlg = openDialog({ title: '整理分類', wide: true,
      body: h('div', { class: 'skin-pickbox' }, bar.el,
        h('div', { class: 'row-inline' }, h('button', { type: 'button', class: 'btn sm', onclick: () => { shown().forEach((im) => on.add(im.id)); paint(); } }, '全選這裡的'),
          h('button', { type: 'button', class: 'btn sm', onclick: () => { on.clear(); paint(); } }, '全不選'), info),
        grid, h('label', { class: 'field' }, h('span', null, '放進分類'), name, names),
        h('span', { class: 'hint' }, '點照片選起來，填分類名稱（可以選已有的，或打新的）按「放進分類」。一張圖片只屬於一個分類；分類沒有圖片了就會消失。')),
      extraFoot: h('button', { type: 'button', class: 'btn ghost', onclick: async () => { try { await apply(''); dlg.close(); } catch (e) { fail(e); } } }, '移出分類'),
      primary: { label: '放進分類', run: async () => { const g = name.value.trim(); if (!g) throw new Error('請填分類名稱'); await apply(g); } } });
    dlg.classList.add('skin-pickdlg');
  };
  // 1.78.3: any number of pictures, in a box of their own that scrolls, so the page keeps its size. 1.78.9: the add button comes last (asked:
  // after looking through the pictures it is right there, no scrolling back to the top of the box to add more)
  const count = h('span', { class: 'hint', id: 'skin-count' });
  const galShown = () => skinByName(sk.images).filter((im) => fits(im, galState));
  const paintGallery = () => (paintPoolBar(), galBar.paint(), galBar.el.hidden = (sk.images || []).length < 2,
    count.textContent = (sk.images || []).length > 0 ? `共 ${(sk.images || []).length} 張${galShown().length < (sk.images || []).length ? `，顯示 ${galShown().length} 張` : ''}${galShown().length > 8 ? '（在框裡往下捲看更多）' : ''}` : '', gallery.replaceChildren(
    ...galShown().map((im) => h('div', { class: 'skin-thumb' + (skinAway() && !skinKeptIds().includes(im.id) ? ' not-kept' : ''), title: skinAway() && !skinKeptIds().includes(im.id) ? '未存到手機：電腦連線後才看得到' : null },
      h('button', { type: 'button', class: 'pick', 'aria-pressed': String(sk.image === im.id), title: `設為預設：${im.name}`, 'aria-label': `用「${im.name}」`,
        onclick: () => { save({ image: im.id }, { now: true }); paintGallery(); } },
        h('img', { src: skinUrl(im.id), alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' })),
      h('span', { title: im.name }, im.name),
      // 1.78.4 輪播清單: does this picture take part in the rotation of the background / of the avatar
      h('div', { class: 'skin-pool' },
        h('label', { title: '參與背景的「每天隨機換／每頁不同」' }, h('input', { type: 'checkbox', 'aria-label': `「${im.name}」參與背景輪播`, checked: !(sk.skip_bg || []).includes(im.id), onchange: (e) => pool('skip_bg', im.id, e.target.checked) }), '背景'),
        sk.avatar_too ? h('label', { title: '參與頭像的「每天隨機換／每頁不同」' }, h('input', { type: 'checkbox', 'aria-label': `「${im.name}」參與頭像輪播`, checked: !(sk.skip_avatar || []).includes(im.id), onchange: (e) => pool('skip_avatar', im.id, e.target.checked) }), '頭像') : null),
      h('div', { class: 'acts' },
        typeof skinEditor === 'function' ? h('button', { class: 'btn ghost sm', type: 'button', 'aria-label': `編輯「${im.name}」`, onclick: () => skinEditor(im, { onSaved: (skin) => {
          sk = { ...sk, ...skin }; S.st.prefs.skin = sk; skinApply(sk); repaint();
        } }) }, '✏️ 編輯') : null,
        im.color && chooseColor ? h('button', { class: 'btn ghost sm', type: 'button', title: '把介面顏色換成這張圖的主色', onclick: () => chooseColor(im.color) }, '🎨 配色') : null,
        h('button', { class: 'btn ghost sm', type: 'button', 'aria-label': `刪除「${im.name}」`, onclick: async () => {
          if (!(await confirmBox({ title: `刪除圖片「${im.name}」？`, message: '這張圖片會從帳本刪掉，用到它的頁面會改照預設。（還原較早的備份可以找回來）', confirmLabel: '刪除', danger: true }))) return;
          try { const r = await api('DELETE', skinUrl(im.id)); sk = { ...sk, ...r.skin }; S.st.prefs.skin = sk; skinApply(sk); repaint(); } catch (err) { fail(err); }
        } }, '刪除')))),
    h('button', { type: 'button', class: 'skin-add', id: 'skin-add', onclick: () => file.click() }, galState.g && galState.g !== NOGROUP ? `＋ 上傳到「${galState.g}」` : '＋ 上傳圖片')));

  const pages = h('div', { class: 'skin-pages', id: 'skin-pages' });
  const paintPages = () => pages.replaceChildren(...Object.entries(SKIN_PAGE_NAMES).map(([k, name]) => h('label', null, name,
    h('select', { name: `skin-page-${k}`, onchange: (e) => { const p = { ...(sk.pages || {}) }; if (e.target.value) p[k] = e.target.value; else delete p[k]; save({ pages: p }, { now: true }); paintPin(); } },
      h('option', { value: '', selected: !(sk.pages || {})[k] }, '照上面的設定'),
      h('option', { value: 'none', selected: (sk.pages || {})[k] === 'none' }, '這頁不顯示圖片'),
      skinByName(sk.images).map((im) => h('option', { value: im.id, selected: (sk.pages || {})[k] === im.id }, im.name))))));
  // 1.78.9: pages fixed to one picture do not change with 每天隨機換 (nor with 每頁不同): named under 換圖, with one button back
  const pinNote = h('div', { class: 'hint skin-pin-note', id: 'skin-pin-note', hidden: true });
  function paintPin() {
    const ids = new Set((sk.images || []).map((im) => im.id));
    const fixed = Object.entries(sk.pages || {}).filter(([k, v]) => SKIN_PAGE_NAMES[k] && v && v !== 'none' && ids.has(v));
    const bits = [];
    if (sk.rotate !== 'fixed' && fixed.length) {
      bits.push(h('div', null, `⚠ 這 ${fixed.length} 頁指定了固定的圖，背景不會跟著換：${fixed.map(([k]) => SKIN_PAGE_NAMES[k]).join('、')}`),
        h('button', { type: 'button', class: 'btn sm', onclick: () => {
          const keep = {};
          for (const [k, v] of Object.entries(sk.pages || {})) if (v === 'none') keep[k] = v;     // 「這頁不顯示圖片」 stays
          save({ pages: keep }, { now: true });
          paintPages(); paintPin();
          toast(sk.rotate === 'daily' ? '每一頁的背景都改回每天隨機換' : '每一頁的背景都改回跟著「換圖」的設定');
        } }, sk.rotate === 'daily' ? '全部改回每天隨機換' : '全部改回跟著換'));
    }
    if (sk.rotate === 'daily' && (sk.images || []).length > 1 && skinPool(sk, 'skip_bg').length < 2) {
      bits.push(h('div', null, '⚠ 只有 1 張照片勾了「背景」，背景每天都會是同一張；多勾幾張（或全部取消）就會每天換。'));
    }
    pinNote.replaceChildren(...bits);
    pinNote.hidden = !bits.length;
  }
  paintGallery(); paintPages();

  // 背景漸層
  function skinGradRow() {
    const row = h('div', { class: 'field', id: 'skin-grad' });
    const ink = () => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#202427';
    const hint = h('span', { class: 'hint' });
    const pickGrad = (hex) => {
      if (hex && typeof Theme !== 'undefined' && Theme.contrast(ink(), hex) < 4.5) { hint.textContent = '這個顏色太深，文字會看不清楚；請選淺一點的顏色。'; return; }
      hint.textContent = '';
      save({ grad: hex }, { now: true }); paint();
    };
    const picker = h('input', { type: 'color', 'aria-label': '自己選漸層第二色', value: (sk.grad || '#DCEEFB').toLowerCase(), onchange: (e) => pickGrad(e.target.value.toUpperCase()) });
    const sets = h('div', { class: 'row-inline skin-gradsets' });
    const swatches = h('div', { class: 'swatches', role: 'group', 'aria-label': '漸層第二色' });
    const dirs = h('div');
    const paint = () => {
      swatches.replaceChildren(
        h('button', { type: 'button', class: 'swatch', 'aria-pressed': String(!sk.grad), onclick: () => pickGrad(null) }, h('i', { class: 'skin-nograd' }), '不用漸層'),
        ...SKIN_GRADS.map(([hex, name]) => h('button', { type: 'button', class: 'swatch', 'aria-pressed': String(sk.grad === hex), title: `${name}　${hex}`, onclick: () => pickGrad(hex) },
          h('i', { style: `background:linear-gradient(135deg, var(--paper), ${hex})` }), name)));
      dirs.replaceChildren(sk.grad ? seg('漸層方向', SKIN_GRAD_DIRS, 'grad_dir') : '');
    };
    sets.append(...SKIN_GRAD_SETS.map(([a, b, name]) => h('button', { type: 'button', class: 'btn sm', onclick: () => { if (chooseColor) chooseColor(a); save({ grad: b }, { now: true }); paint(); } },
      h('i', { class: 'skin-gradset', style: `background:linear-gradient(135deg, ${a}, ${b})` }), name)));
    paint();
    row.append(h('span', { style: 'font-weight:500' }, '背景漸層（兩種顏色）'), sets, swatches, h('div', { class: 'row-inline' }, h('span', { class: 'muted' }, '自己選第二色'), picker), dirs, hint,
      h('span', { class: 'hint' }, '頁面從上面的「介面顏色」漸漸變成這裡的顏色。只在動漫風；太深的顏色會被擋下來，免得字看不清楚。'));
    return row;
  }

  const presetRow = chooseColor ? h('div', { class: 'swatches', role: 'group', 'aria-label': '動漫風配色' },
    SKIN_PRESETS.map(([hex, name]) => h('button', { type: 'button', class: 'swatch', title: `${name}　${hex}`, onclick: () => chooseColor(hex) }, h('i', { style: `background:${hex}` }), name))) : null;

  box.append(
    h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '風格'),
      seg('風格', [['classic', '經典'], ['anime', '動漫風 ✿']], 'style'),
      h('span', { class: 'hint' }, '動漫風：圓體字、粉彩圓角卡片、標題螢光筆、櫻花飄落。顏色一樣用上面的介面顏色，也可以點下面的配色。')),
    presetRow ? h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '動漫風配色'), presetRow) : null,
    skinGradRow(),
    check('櫻花飄落（只在動漫風；系統設定「減少動態效果」時不會出現）', 'petals'),
    check('經典風也用卡片：每一區放在淡色卡片上，照片當背景時字更清楚（只在經典風）', 'classic_cards'),
    range('經典風卡片的不透明度（越低越透出背景照片）', 'cards_alpha', 40, 100, '%'),
    h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '角色圖片'), count, poolBar, galBar.el, gallery, file,
      h('span', { class: 'hint' }, '可以放動漫角色、偶像照片等自己的圖片。去背的 PNG 最適合「角落立牌」；風景或寬圖適合「整頁背景」。圖片存在帳本裡；備份時每張圖只在備份資料夾的 skin 裡存一次（備份檔不會變大），「下載備份檔」則把圖片包在檔案裡，適合換電腦。點縮圖設為預設；「✏️ 編輯」可以裁切、旋轉、去背、調色、加貼紙描邊；「🎨 配色」把介面顏色換成那張圖的主色。')),
    h('div', { class: 'skin-grid' },
      h('div', { class: 'field' }, h('span', null, '位置'), seg('圖片位置', SKIN_PLACES, 'place')),
      h('div', { class: 'field' }, h('span', null, '手機上'), seg('手機上的圖片', SKIN_PHONE, 'phone'),
        h('span', { class: 'hint' }, '「標題區背景」把圖片淡淡地放在頁面最上面、標題後面，往下捲就離開，不佔位置也不擋按鈕。')),
      h('div', { class: 'field' }, h('span', null, '頭像大小'), seg('標題旁頭像大小', SKIN_AVATAR_SIZES, 'avatar_size'),
        h('span', { class: 'hint' }, '點標題旁的頭像可以放大看，還能左右切換、直接編輯。')),
      h('div', { class: 'field', id: 'skin-avatar-too' },
        check('背景之外，標題旁也放頭像（電腦和手機都適用）', 'avatar_too'),
        h('label', { class: 'field' }, h('span', null, '頭像用哪張'),
          h('select', { name: 'skin-avatar_image', onchange: (e) => { save({ avatar_image: e.target.value || null }, { now: true }); } },
            h('option', { value: '' }, '隨機（照「換圖」的規則，和背景不同張）'),
            ...skinByName(sk.images).map((im) => h('option', { value: im.id, selected: sk.avatar_image === im.id }, im.name)))),
        h('span', { class: 'hint' }, '背景（整頁背景、標題區背景、角落立牌、選單下方）和頭像同時出現，各用各的圖；「每天隨機換」時兩者每天各自隨機、同一頁不會撞同一張。')),
      h('div', { class: 'field' }, h('span', null, '換圖'), seg('換圖方式', SKIN_ROTATE, 'rotate', () => paintPin()), pinNote,
        h('span', { class: 'hint' }, '「每天隨機換」：每個頁面每天從圖片庫隨機挑一張，同一天裡不會變，也不會連續兩天同一張；某一頁指定了圖片就固定用那張、不會跟著換（下面會列出是哪幾頁，也能一鍵改回）。縮圖下的「背景」「頭像」勾選框決定哪些照片參與輪播（背景和頭像各一組；全部取消等於全部參與）。')),
      range('大小', 'size', 15, 90, '%'), range('不透明度', 'opacity', 10, 100, '%'), range('背景模糊', 'blur', 0, 20, 'px'),
      h('div', { class: 'field' }, h('span', null, '背景大小'), seg('整頁背景的大小', SKIN_BG_FITS, 'bg_fit'),
        h('span', { class: 'hint' }, '「完整顯示」整張圖都看得到，空出來的兩邊用同一張圖模糊補滿；「填滿畫面」放大到蓋滿整個畫面（直的照片在寬螢幕上會被放很大）。')),
      range('背景縮放', 'bg_zoom', 50, 200, '%'),
      range('背景左右位置', 'x', 0, 100, '%'), range('背景上下位置', 'y', 0, 100, '%'),
      check('左右翻轉', 'flip')),
    h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '每一頁用哪張'), pages,
      h('span', { class: 'hint' }, '每一頁可以指定自己的圖片，或不顯示；沒指定的照「換圖」的設定。')));
  return box;
}

window.addEventListener('hashchange', () => skinApply());
document.addEventListener('DOMContentLoaded', () => {
  const view = document.getElementById('view');
  if (view) new MutationObserver(() => { if (SKIN_AVATAR) requestAnimationFrame(skinAvatar); }).observe(view, { childList: true });
});
window.addEventListener('tallomi:refreshed', () => { skinApply(); setTimeout(() => skinKeep(), 4000); });
// 1.78.7: 每天隨機換 turns over at midnight (local time) even when the app stays open, and when the phone comes back to the app on a new day
let skinDayShown = new Date().toDateString(), skinMidnight = 0;
function skinAtMidnight() {
  clearTimeout(skinMidnight);
  const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2);
  skinMidnight = setTimeout(() => { skinNewDay(); skinAtMidnight(); }, Math.min(next - now, 6 * 3600e3));   // re-checked at least every 6 h (sleeping computers drift)
}
function skinNewDay() {
  const d = new Date().toDateString();
  if (d === skinDayShown) return;
  skinDayShown = d;
  const sk = skinNow();
  if (sk && (sk.rotate === 'daily' || sk.avatar_too)) skinApply();
}
skinAtMidnight();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { skinNewDay(); skinAtMidnight(); } });
window.addEventListener('focus', () => skinNewDay());
window.addEventListener('resize', (() => { let t; return () => { clearTimeout(t); t = setTimeout(() => skinApply(), 200); }; })());

// ===================================================================== picture editor
/* Tallomi — 動漫風: the picture editor (裁切、旋轉、去背、調色、描邊).
   Everything happens in the page on a canvas; the edited picture is saved back beside the book (PUT /api/skin/images/<id>),
   either in place (the same pages keep using it) or as a new copy. Only functions here. */

const SKE_ASPECTS = [['free', '自由'], ['1', '正方形'], ['0.75', '直式 3:4'], ['1.7778', '橫式 16:9']];
const SKE_LOOKS = [['原色', 100, 100, 100], ['粉嫩', 108, 92, 115], ['鮮豔', 104, 110, 135], ['柔和', 106, 86, 80], ['黑白', 100, 106, 0]];
const SKE_LINES = [['#FFFFFF', '白色'], ['accent', '介面色'], ['#2B2238', '深色']];
const SKE_MAX = 1600;

const skeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const skeCopy = (src) => { const c = skeCanvas(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); return c; };

// brightness → contrast → saturate, the same maths as the CSS filters of those names
function skeColour(c, { bright, contrast, sat }) {
  if (bright === 100 && contrast === 100 && sat === 100) return c;
  const g = c.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, c.width, c.height), p = im.data;
  const b = bright / 100, k = contrast / 100, s = sat / 100, off = 128 * (1 - k);
  const m = [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s];
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue;
    const r = p[i] * b * k + off, gg = p[i + 1] * b * k + off, bb = p[i + 2] * b * k + off;
    p[i] = m[0] * r + m[1] * gg + m[2] * bb; p[i + 1] = m[3] * r + m[4] * gg + m[5] * bb; p[i + 2] = m[6] * r + m[7] * gg + m[8] * bb;
  }
  g.putImageData(im, 0, 0);
  return c;
}

// sticker outline around a cut-out: copies of the silhouette pushed out in every direction, the picture on top
function skeOutline(c, width, colour) {
  if (!width) return { canvas: c, pad: 0 };
  const pad = Math.ceil(width) + 2, out = skeCanvas(c.width + 2 * pad, c.height + 2 * pad), sil = skeCanvas(c.width, c.height);
  const sg = sil.getContext('2d'); sg.drawImage(c, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = colour; sg.fillRect(0, 0, sil.width, sil.height);
  const g = out.getContext('2d');
  for (const r of [width, width * 0.5]) for (let a = 0; a < 24; a++) g.drawImage(sil, pad + Math.cos(a * Math.PI / 12) * r, pad + Math.sin(a * Math.PI / 12) * r);
  g.drawImage(c, pad, pad);
  return { canvas: out, pad };
}

// 去背: everything connected to (x, y) whose colour is close to the colour there becomes transparent; its edge is softened by a pixel
function skeFlood(c, seeds, tol) {
  const w = c.width, hgt = c.height, g = c.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, w, hgt), p = im.data;
  const thr = tol * 4.42, seen = new Uint8Array(w * hgt), orig = p.slice();
  for (const [sx, sy] of seeds) {
    const x0 = Math.round(sx), y0 = Math.round(sy);
    if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= hgt) continue;
    const i0 = (y0 * w + x0) * 4;
    if (seen[y0 * w + x0] || p[i0 + 3] === 0) continue;
    const tr = p[i0], tg = p[i0 + 1], tb = p[i0 + 2];
    const stack = [y0 * w + x0];
    while (stack.length) {
      const n = stack.pop();
      if (seen[n]) continue;
      const j = n * 4;
      if (p[j + 3] >= 16 && Math.hypot(p[j] - tr, p[j + 1] - tg, p[j + 2] - tb) > thr) continue;
      seen[n] = 1;
      const x = n % w;
      if (x > 0) stack.push(n - 1);
      if (x < w - 1) stack.push(n + 1);
      if (n >= w) stack.push(n - w);
      if (n < w * (hgt - 1)) stack.push(n + w);
    }
  }
  let removed = 0;
  for (let n = 0; n < w * hgt; n++) if (seen[n] && p[n * 4 + 3]) { p[n * 4 + 3] = 0; removed++; }
  if (!removed) return 0;
  // soften: a kept pixel touching a removed one fades by how close its colour is to that background
  for (let n = 0; n < w * hgt; n++) {
    if (seen[n] || !p[n * 4 + 3]) continue;
    const x = n % w;
    const nb = x > 0 && seen[n - 1] ? n - 1 : x < w - 1 && seen[n + 1] ? n + 1 : n >= w && seen[n - w] ? n - w : n < w * (hgt - 1) && seen[n + w] ? n + w : -1;
    if (nb < 0) continue;
    const j = n * 4, k = nb * 4, d = Math.hypot(p[j] - orig[k], p[j + 1] - orig[k + 1], p[j + 2] - orig[k + 2]);
    if (d < thr * 2) p[j + 3] = Math.round(p[j + 3] * Math.max(0.25, (d - thr) / Math.max(1, thr)));
  }
  g.putImageData(im, 0, 0);
  return removed;
}

// the box around everything that is not transparent
function skeOpaqueBox(c) {
  const w = c.width, hgt = c.height, p = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, hgt).data;
  let x0 = w, y0 = hgt, x1 = -1, y1 = -1;
  for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) if (p[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// Settings → 角色圖片 → ✏️ 編輯
async function skinEditor(im, { onSaved } = {}) {
  let src;
  try {
    const blob = await skinBlob(im.id);
    src = await createImageBitmap(blob);
  } catch (e) { fail(new Error('這張圖片讀不出來')); return; }
  let work = skeCanvas(src.width, src.height);
  work.getContext('2d').drawImage(src, 0, 0);
  const undo = [];
  let edited = false;
  const P = { bright: 100, contrast: 100, sat: 100, line: 0, lineColour: '#FFFFFF', aspect: 'free', tol: 18, tool: 'crop' };
  let crop = { x: 0, y: 0, w: work.width, h: work.height };
  let disp = 1, pad = 0;

  const view = skeCanvas(10, 10);
  view.className = 'ske-view';
  const box = h('div', { class: 'ske-crop', hidden: true }, ...['nw', 'ne', 'sw', 'se'].map((k) => h('i', { class: `ske-h ${k}`, 'data-h': k })));
  const stage = h('div', { class: 'ske-stage no-sheet-swipe' }, view, box);
  const status = h('div', { class: 'hint ske-status', 'aria-live': 'polite' });
  const name = h('input', { type: 'text', maxlength: 40, value: im.name, 'aria-label': '圖片名稱' });
  const undoBtn = h('button', { type: 'button', class: 'btn sm', disabled: true, onclick: () => { if (!undo.length) return; work = undo.pop(); resetCrop(); paint(); } }, '↶ 復原');
  const resetBtn = h('button', { type: 'button', class: 'btn sm ghost', onclick: () => {
    work = skeCanvas(src.width, src.height); work.getContext('2d').drawImage(src, 0, 0); undo.length = 0;
    Object.assign(P, { bright: 100, contrast: 100, sat: 100, line: 0 }); edited = false; resetCrop(); panel(); paint();
  } }, '回到原圖');

  const accent = () => (getComputedStyle(document.documentElement).getPropertyValue('--brass').trim() || '#C9A8E8');
  const lineColour = () => (P.lineColour === 'accent' ? accent() : P.lineColour);
  const push = () => { undo.push(skeCopy(work)); if (undo.length > 12) undo.shift(); edited = true; };
  const resetCrop = () => { crop = { x: 0, y: 0, w: work.width, h: work.height }; if (P.aspect !== 'free') fitAspect(); };
  const fitAspect = () => {
    const a = +P.aspect; let w = work.width, hh = w / a;
    if (hh > work.height) { hh = work.height; w = hh * a; }
    crop = { x: (work.width - w) / 2, y: (work.height - hh) / 2, w, h: hh };
  };

  // the finished picture at a scale (1 = the saved file)
  const render = (scale) => {
    const c = skeCanvas(work.width * scale, work.height * scale);
    c.getContext('2d').drawImage(work, 0, 0, c.width, c.height);
    skeColour(c, P);
    return skeOutline(c, P.line * scale, lineColour());
  };
  const paint = () => {
    const room = stage.clientWidth || 600, tall = Math.max(180, Math.min(window.innerHeight * 0.46, 520));
    const extra = P.line ? 2 * (P.line + 2) : 0;
    disp = Math.min(1, (room - 2) / (work.width + extra), tall / (work.height + extra));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = render(disp * dpr);
    pad = r.pad / dpr;
    view.width = r.canvas.width; view.height = r.canvas.height;
    view.style.width = `${r.canvas.width / dpr}px`; view.style.height = `${r.canvas.height / dpr}px`;
    view.getContext('2d').drawImage(r.canvas, 0, 0);
    undoBtn.disabled = !undo.length;
    status.textContent = `${work.width} × ${work.height} px`;
    paintBox();
  };
  const paintBox = () => {
    box.hidden = P.tool !== 'crop';
    if (box.hidden) return;
    Object.assign(box.style, { left: `${view.offsetLeft + pad + crop.x * disp}px`, top: `${view.offsetTop + pad + crop.y * disp}px`, width: `${crop.w * disp}px`, height: `${crop.h * disp}px` });
  };
  // page point → picture pixel
  const toWork = (e) => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left - pad) / disp, (e.clientY - r.top - pad) / disp]; };

  // 裁切 box: drag inside to move, drag a corner to resize (keeping the chosen shape)
  let drag = null;
  box.addEventListener('pointerdown', (e) => {
    e.preventDefault(); box.setPointerCapture(e.pointerId);
    const [px, py] = toWork(e), k = e.target.dataset.h;
    drag = k ? { k, ax: k.includes('w') ? crop.x + crop.w : crop.x, ay: k.includes('n') ? crop.y + crop.h : crop.y } : { k: 'move', dx: px - crop.x, dy: py - crop.y };
  });
  box.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const W = work.width, H = work.height, [px, py] = toWork(e);
    if (drag.k === 'move') {
      crop.x = Math.max(0, Math.min(W - crop.w, px - drag.dx)); crop.y = Math.max(0, Math.min(H - crop.h, py - drag.dy));
    } else {
      const cx = Math.max(0, Math.min(W, px)), cy = Math.max(0, Math.min(H, py));
      let w = Math.max(12, Math.abs(cx - drag.ax)), hh = Math.max(12, Math.abs(cy - drag.ay));
      if (P.aspect !== 'free') {
        const a = +P.aspect;
        hh = w / a;
        const roomY = cy < drag.ay ? drag.ay : H - drag.ay, roomX = cx < drag.ax ? drag.ax : W - drag.ax;
        if (hh > roomY) { hh = roomY; w = hh * a; }
        if (w > roomX) { w = roomX; hh = w / a; }
      }
      crop = { x: cx < drag.ax ? drag.ax - w : drag.ax, y: cy < drag.ay ? drag.ay - hh : drag.ay, w, h: hh };
    }
    paintBox();
  });
  box.addEventListener('pointerup', () => { drag = null; });
  box.addEventListener('pointercancel', () => { drag = null; });

  // 去背: tap the background
  view.addEventListener('click', (e) => {
    if (P.tool !== 'cut') return;
    const [x, y] = toWork(e);
    push();
    const n = skeFlood(work, [[x, y]], P.tol);
    if (!n) { undo.pop(); status.textContent = '那裡已經是透明的了'; return; }
    paint();
  });

  const applyCrop = () => {
    const c = { x: Math.round(crop.x), y: Math.round(crop.y), w: Math.round(crop.w), h: Math.round(crop.h) };
    if (c.x === 0 && c.y === 0 && c.w === work.width && c.h === work.height) return;
    push();
    const n = skeCanvas(c.w, c.h); n.getContext('2d').drawImage(work, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h);
    work = n; resetCrop(); paint();
  };
  const turn = (dir) => {
    push();
    const n = skeCanvas(work.height, work.width), g = n.getContext('2d');
    g.translate(n.width / 2, n.height / 2); g.rotate(dir * Math.PI / 2); g.drawImage(work, -work.width / 2, -work.height / 2);
    work = n; resetCrop(); paint();
  };
  const flip = () => {
    push();
    const n = skeCanvas(work.width, work.height), g = n.getContext('2d');
    g.translate(n.width, 0); g.scale(-1, 1); g.drawImage(work, 0, 0);
    work = n; paint();
  };
  const trim = () => {
    const b = skeOpaqueBox(work);
    if (!b || (b.w === work.width && b.h === work.height)) { status.textContent = '四周沒有透明的空白可以裁掉'; return; }
    crop = b; applyCrop();
  };
  // 自動去背: the background is the colour most of the border has; only border pixels of that colour start the fill
  // (a seed on the character itself, where it touches the edge, would eat the hair or the outline)
  const autoCut = () => {
    const w = work.width, hh = work.height, px = work.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, hh).data;
    const border = [];
    const step = Math.max(1, Math.floor((w + hh) / 400));
    for (let x = 0; x < w; x += step) border.push([x, 0], [x, hh - 1]);
    for (let y = 0; y < hh; y += step) border.push([0, y], [w - 1, y]);
    const col = ([x, y]) => { const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2], px[i + 3]]; };
    const bins = new Map();
    for (const pt of border) { const [r, g, b, a] = col(pt); if (a < 16) continue; const k = `${r >> 4},${g >> 4},${b >> 4}`; bins.set(k, (bins.get(k) || 0) + 1); }
    if (!bins.size) { status.textContent = '四周已經是透明的了'; return; }
    const [top, n] = [...bins.entries()].sort((a, b) => b[1] - a[1])[0];
    if (n < border.length * 0.25) { status.textContent = '四周的顏色太雜，請改用在背景上點一下的方式'; return; }
    const ref = top.split(',').map((v) => +v * 16 + 8), thr = P.tol * 4.42;
    const seeds = border.filter((pt) => { const [r, g, b, a] = col(pt); return a >= 16 && Math.hypot(r - ref[0], g - ref[1], b - ref[2]) <= Math.max(24, thr * 0.6); });
    push();
    if (!skeFlood(work, seeds, P.tol)) { undo.pop(); status.textContent = '四周找不到可以去掉的背景'; return; }
    paint();
  };

  const seg = (label, list, key, after) => h('div', { class: 'seg', role: 'group', 'aria-label': label },
    list.map(([v, l]) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(P[key] === v), onclick: (e) => {
      P[key] = v; e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
      if (after) after(v);
    } }, l)));
  let slow = null;
  const range = (label, key, min, max, unit = '') => {
    const out = h('span', { class: 'muted' }, `${P[key]}${unit}`);
    return h('label', { class: 'field' }, h('span', null, label, '　', out),
      h('input', { type: 'range', min, max, value: P[key], name: `ske-${key}`, oninput: (e) => {
        P[key] = +e.target.value; out.textContent = `${P[key]}${unit}`; edited = true;
        cancelAnimationFrame(slow); slow = requestAnimationFrame(paint);
      } }));
  };
  const tools = h('div');
  const panel = () => {
    const t = P.tool;
    tools.replaceChildren(...[
      t === 'crop' ? h('div', { class: 'rows ske-panel' },
        seg('裁切形狀', SKE_ASPECTS, 'aspect', () => { if (P.aspect === 'free') crop = { x: 0, y: 0, w: work.width, h: work.height }; else fitAspect(); paintBox(); }),
        h('div', { class: 'row-inline ske-btns' },
          h('button', { type: 'button', class: 'btn sm primary', onclick: applyCrop }, '✂ 套用裁切'),
          h('button', { type: 'button', class: 'btn sm', onclick: () => turn(-1) }, '⟲ 左轉'),
          h('button', { type: 'button', class: 'btn sm', onclick: () => turn(1) }, '⟳ 右轉'),
          h('button', { type: 'button', class: 'btn sm', onclick: flip }, '⇋ 左右翻轉'),
          h('button', { type: 'button', class: 'btn sm', onclick: trim }, '裁掉透明空白')),
        h('span', { class: 'hint' }, '拖曳框框移動，拖四個角調整大小，再按「套用裁切」。頭像建議選「正方形」，臉放在框的中間。')) : null,
      t === 'cut' ? h('div', { class: 'rows ske-panel' },
        h('div', { class: 'row-inline ske-btns' },
          h('button', { type: 'button', class: 'btn sm primary', onclick: autoCut }, '✨ 自動去掉四周背景')),
        range('相似程度（越大去掉越多）', 'tol', 4, 60),
        h('span', { class: 'hint' }, '在圖上點一下背景，跟那裡顏色相近、連在一起的部分會變透明；點錯按「↶ 復原」。背景是單色或漸層時效果最好；複雜的照片背景建議先用其他去背工具。')) : null,
      t === 'color' ? h('div', { class: 'rows ske-panel' },
        h('div', { class: 'row-inline ske-btns' }, SKE_LOOKS.map(([n, b, c, s]) => h('button', { type: 'button', class: 'btn sm', onclick: () => { Object.assign(P, { bright: b, contrast: c, sat: s }); edited = true; panel(); paint(); } }, n))),
        h('div', { class: 'skin-grid' }, range('亮度', 'bright', 50, 150, '%'), range('對比', 'contrast', 50, 150, '%'), range('飽和度', 'sat', 0, 200, '%'))) : null,
      t === 'line' ? h('div', { class: 'rows ske-panel' },
        range('描邊粗細', 'line', 0, 16, ' px'),
        seg('描邊顏色', SKE_LINES, 'lineColour', () => { edited = true; paint(); }),
        h('span', { class: 'hint' }, '像貼紙一樣在角色外圍加一圈邊，適合去背後的圖放在「角落立牌」或「標題旁頭像」。')) : null].filter(Boolean));
    paintBox();
  };
  const tabs = seg('編輯工具', [['crop', '✂ 裁切旋轉'], ['cut', '🪄 去背'], ['color', '🎨 調色'], ['line', '✏ 描邊']], 'tool', () => { panel(); paint(); });
  tabs.classList.add('ske-tabs');
  panel();

  // save: in place (primary) or as a copy
  const save = async (copy) => {
    const nm = name.value.trim() || im.name;
    if (!edited && !undo.length && !copy) {
      if (nm === im.name) return;
      const r = await api('PUT', skinUrl(im.id), { name: nm });
      toast('已改名'); if (onSaved) onSaved(r.skin, r.image); return;
    }
    let { canvas } = render(1);
    const k = Math.min(1, SKE_MAX / Math.max(canvas.width, canvas.height));
    if (k < 1) { const s = skeCanvas(canvas.width * k, canvas.height * k); s.getContext('2d').drawImage(canvas, 0, 0, s.width, s.height); canvas = s; }
    let data = canvas.toDataURL('image/webp', 0.92);
    if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/png');
    const r = await api('PUT', skinUrl(im.id), { data, name: copy && nm === im.name ? undefined : nm, color: skinColorOf(canvas), copy });
    if (skinAway()) await skinKeepNow(r.image.id, data);                                              // (offline: shows at once)
    toast(copy ? `已另存「${r.image.name}」` : `已儲存「${r.image.name}」`);
    if (onSaved) onSaved(r.skin, r.image);
  };
  const copyBtn = h('button', { type: 'button', class: 'btn', onclick: async (e) => {
    const btn = e.currentTarget; btn.disabled = true;
    try { await save(true); dlg.close(); } catch (err) { fail(err); } finally { btn.disabled = false; }
  } }, '另存一張');
  const dlg = openDialog({
    title: '編輯圖片', wide: true, extraFoot: copyBtn,
    body: h('div', { class: 'ske' }, stage,
      h('div', { class: 'row-inline ske-top' }, undoBtn, resetBtn, status),
      tabs, tools,
      h('label', { class: 'field' }, h('span', null, '名稱'), name),
      h('span', { class: 'hint' }, '「儲存」會取代原本這張，用到它的頁面一起換；「另存一張」保留原圖。GIF 動圖存檔後會變成靜態圖。')),
    primary: { label: '儲存', run: () => save(false) },
  });
  dlg.classList.add('ske-dlg');
  requestAnimationFrame(() => { resetCrop(); paint(); });
  const onResize = () => paint();
  window.addEventListener('resize', onResize);
  dlg.addEventListener('close', () => window.removeEventListener('resize', onResize));
  return dlg;
}
