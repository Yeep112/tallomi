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

// 1.79.1 頭像影片: a picture can be a short video (kind "video": made small on the phone, at most 10 s) or an animated GIF (kind "gif").
// They are for the avatar only (backgrounds, banners and standees stay photos); each has a still picture (poster) for the picture box,
// while it loads, and when the system asks for less motion. The avatar plays without sound, round and round; opened large it has
// sound (if kept), pause and a bar to drag.
const skinMotion = (im) => !!im && (im.kind === 'video' || im.kind === 'gif');
const skinStill = (im) => (im && skinMotion(im) && im.poster) || (im && im.id);
// 1.79.3 省電: still pictures instead of videos and no petals when the system asks for less motion, when this device is set to 省電 (設定 →
// 外觀, kept per device), or when the phone is in Low Power Mode (an iPhone then refuses to play even a silent video by itself: noticed
// when the avatar's video is refused, and tried again when the app comes back to the front)
let SKIN_LOWPOWER = false, skinPetalsLater = 0;
const skinSaver = () => { try { return localStorage.getItem('pw_skin_calm') === '1'; } catch { return false; } };
const skinCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || SKIN_LOWPOWER || skinSaver();
// 1.79.3 手動換頭像只換今天 (asked: 手動換頭像不影響隨機更新): a hand-picked avatar is kept as {day, all, pages}; tomorrow the daily draw goes on
const skinDayKey = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
function skinAvatarToday(sk, route, now = new Date()) {
  const t = sk && sk.avatar_today;
  if (!t || t.day !== skinDayKey(now)) return null;
  const id = (t.pages && t.pages[route]) || t.all;
  return id && ((sk.images || []).some((im) => im.id === id)) ? id : null;
}
function skinAvatarTodayPatch(sk, route, id) {                // route null = every page today
  const t = sk.avatar_today && sk.avatar_today.day === skinDayKey() ? sk.avatar_today : { day: skinDayKey(), all: null, pages: {} };
  if (route) return { avatar_today: { day: t.day, all: t.all, pages: { ...(t.pages || {}), [route]: id } } };
  return { avatar_today: { day: t.day, all: id, pages: {} } };
}
// 1.79.4 免責聲明 (asked): where the pictures and videos come from is the user's own choice, and their own responsibility
const SKIN_DISCLAIMER = '免責聲明：角色圖片和影片都是使用者自己選擇、自己上傳的，請確認你有權使用（例如自己拍攝、已取得授權，或只在自己的裝置上個人使用）。'
  + '這些圖片和影片只存在你自己的帳本、備份和裝置裡，Tallomi 不提供、不審查、也不會把它們傳給任何人；內容的來源、權利與相關責任都由使用者自行負責，與開發者無關。';
const SKIN_DISCLAIMER_SHORT = '圖片和影片的來源由你自己決定，請確認有權使用；相關責任由使用者自行負責，與開發者無關。';
// 1.81.10 欣賞背景: pictures picked by hand while the page is hidden. Only held here (never saved, never the rotation's own draw: that is worked out from
// the date and the page, nothing is used up), so when the page comes back the rotation shows what it would have shown.
const SKIN_PEEK = { on: false, bg: null, av: null }, SKIN_SHOWN = { bg: null, av: null };      // (SKIN_SHOWN: what skinApply drew last)
const skinImg = (sk, id) => ((sk && sk.images) || []).find((x) => x.id === id) || null;
// the avatar's video plays only while it is on screen and the app is in front
const SKIN_VID_SEEN = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver((es) => es.forEach((e) => { const v = e.target; v.__seen = e.isIntersecting; skinVidPlay(v); }), { threshold: 0.1 }) : null;
function skinVidPlay(v) {
  if (!v || v.tagName !== 'VIDEO') return;
  if (v.__seen !== false && document.visibilityState === 'visible' && !skinCalm() && !document.querySelector('dialog.skv-dlg[open]')) {
    const r = v.play();
    if (r && r.catch) r.catch((e) => {
      if (e && e.name === 'NotAllowedError' && v.muted && document.visibilityState === 'visible' && !SKIN_LOWPOWER) {   // Low Power Mode
        SKIN_LOWPOWER = true;
        if (typeof skinApply === 'function') skinApply();
      }
    });
  } else v.pause();
}
// 1.79.2: back from the lock screen or another app, the avatar video waits until the page has caught up and the screen is left alone a
// moment (the taps and the book first), and a player whose video the phone let go meanwhile gets it again
document.addEventListener('visibilitychange', () => {
  const vids = [...document.querySelectorAll('video.skin-avatar')];
  if (document.visibilityState !== 'visible') { vids.forEach((v) => v.pause()); return; }
  if (SKIN_LOWPOWER) { SKIN_LOWPOWER = false; setTimeout(() => { if (typeof skinApply === 'function') skinApply(); }, 1500); }       // Low Power Mode may be off now
  setTimeout(async () => {
    if (typeof lsWaitQuiet === 'function') await lsWaitQuiet(5000);
    document.querySelectorAll('video.skin-avatar').forEach((v) => { if (v.getAttribute('src') && v.readyState < 2 && v.networkState !== 2) v.load(); skinVidPlay(v); });
  }, 700);
});
// 1.79.2: a video is handed to the player whole, from this page's memory (it is small, well under 1 MB). Read in parts from the computer over
// a phone's connection it was slow to start, stopped now and then, and some phone-made videos never started at all (a black box).
// The still picture shows until the video can play; one that cannot play at all is replaced by its still picture, with the reason kept.
// Over a phone's changing connection (1.79.2, asked: 網路一定沒辦法時刻穩定): one video is read at a time, after the page has been left
// alone for a moment and never before the page itself has come (the book's data goes first), quietly (low priority), giving up after
// 40 s; the still picture stays meanwhile and the video is tried again later (the next page, back online). Once read it is kept on the
// phone (the same store as the pictures kept for 電腦沒開也能用), so the next time it shows at once, with or without a connection.
const SKIN_VURL = new Map(), SKIN_VBAD = new Map();
// 1.81.8 (asked: 有些影片讀不到): why a video could not be read, in words — SKIN_VBAD (the player said no) and SKIN_VWHY (the video never arrived) are listed in
// 設定 → 角色圖片's status line, so one screenshot tells which of them it is
const SKIN_VWHY = new Map();
const skinVidWhy = (e) => {
  const m = String((e && e.message) || e || '');
  if (e && e.name === 'AbortError') return '網路太慢，40 秒內沒傳完';
  if (/^\d{3}$/.test(m)) return `電腦回應 ${m}`;
  if (m === 'empty') return '收到的檔案是空的';
  return '連不上電腦（或網路中斷）';
};
const SKIN_VCODE = { 1: '播放被中斷', 2: '網路中斷', 3: '解不開（檔案壞了，或這支手機放不出）', 4: '這支手機放不出這種影片格式' };
const skinVidNote = () => { if (typeof skinAvStatusPaint === 'function') skinAvStatusPaint(skinNow(), SKIN_AV_MODE); };
let SKIN_AV_MODE;
// 1.80.7 (asked: 另一支手機的標題旁沒有照片): a picture this device cannot show (not readable here, not kept while the computer is away, a
// video with no still picture) is passed over for the rest of the visit — the next one by the same rule shows instead of an empty circle —
// and a line goes into 診斷紀錄 (sent to the computer like the others), naming the picture, so the reason can be seen there.
const SKIN_IMGBAD = new Map();
function skinAvBad(id, why) {
  if (!id || SKIN_IMGBAD.has(id)) return;
  SKIN_IMGBAD.set(id, why);
  const im = ((typeof skinNow === 'function' && skinNow()) || {}).images || [];
  const name = (im.find((x) => x.id === id) || {}).name || id;
  try { if (window.pwDiag) window.pwDiag.note('error', `標題旁的頭像「${name}」在這台裝置顯示不出來（${why}），改用下一張`, { p: (location.hash.match(/^#\/([a-z-]+)/) || [])[1] || '' }); } catch { /* no log */ }
  setTimeout(() => { if (typeof skinApply === 'function') skinApply(); }, 0);
}
window.addEventListener('online', () => { if (SKIN_IMGBAD.size) { SKIN_IMGBAD.clear(); if (typeof skinApply === 'function') skinApply(); } });
// 1.81.2: the 用戶版's first opening — pictures asked for before its service worker took over could not come; asked once more now
window.addEventListener('pw-pics-ready', () => {
  SKIN_IMGBAD.clear();
  document.querySelectorAll('img.skin-broken').forEach((im) => { const s = im.getAttribute('src'); if (s) { im.removeAttribute('src'); im.setAttribute('src', s); } });
  if (typeof skinApply === 'function') skinApply();
});
let SKIN_VQ = Promise.resolve();
const skinSettle = (quiet = true) => new Promise((ok) => {      // (1.79.6: a video for the page on screen does not wait for quiet; only the opening)
  const go = async () => { if (quiet && typeof lsWaitQuiet === 'function') await lsWaitQuiet(4000); setTimeout(ok, quiet ? 120 : 0); };
  if (document.readyState === 'complete' && performance.now() > 1500) go(); else setTimeout(go, Math.max(0, 1500 - performance.now()));
});
async function skinVideoFetch(id, quiet = true) {
  try {                                                        // kept on the phone: at once, no connection needed
    if (window.caches) { const hit = await (await caches.open(SKIN_KEEP)).match(skinUrl(id), { ignoreSearch: true }); if (hit) { const b = await hit.blob(); if (b.size) return b; } }
  } catch { /* not kept */ }
  if (quiet) await skinSettle(true);                          // (1.79.7: the page on screen's own video is read at once, quietly: low priority, so the book's answers still come first)
  const ac = window.AbortController ? new AbortController() : null, t = ac ? setTimeout(() => ac.abort(), 40000) : null;
  try {
    const r = await fetch(skinUrl(id), { priority: 'low', signal: ac ? ac.signal : undefined });
    if (!r.ok) throw new Error(String(r.status));
    const b = await r.blob();
    try { if (window.caches && b.size) await (await caches.open(SKIN_KEEP)).put(skinUrl(id), new Response(b, { headers: { 'Content-Type': b.type || 'video/mp4' } })); } catch { /* full: read again next time */ }
    return b;
  } finally { if (t) clearTimeout(t); }
}
const SKIN_VSTARTED = new Set();
function skinVideoUrl(id, quiet = false) {
  const got = SKIN_VURL.get(id);
  // (1.79.6: the video of the page on screen goes first: not behind the ones read ahead, even if one of those waits for it)
  if (got && (typeof got === 'string' || quiet || SKIN_VSTARTED.has(id))) return got;
  const job = () => { if (typeof SKIN_VURL.get(id) === 'string') return null; SKIN_VSTARTED.add(id); return skinVideoFetch(id, quiet).catch(async (e) => { if (e && e.message === 'empty') throw e; await new Promise((ok) => setTimeout(ok, 2500)); return skinVideoFetch(id, quiet); }); };   // (1.81.8: one more try)
  const p = (quiet ? (SKIN_VQ = SKIN_VQ.catch(() => {}).then(job)) : Promise.resolve().then(job))
    .then((b) => {
      if (b === null) return SKIN_VURL.get(id);
      SKIN_VSTARTED.delete(id);
      if (!b.size) throw new Error('empty');
      const u = URL.createObjectURL(b.type && b.type.startsWith('video/') ? b : new Blob([b], { type: /\.webm$/.test(id) ? 'video/webm' : 'video/mp4' }));
      SKIN_VURL.set(id, u);
      if (SKIN_VWHY.delete(id)) skinVidNote();
      const all = [...SKIN_VURL.keys()];                       // (at most 24 kept in memory: the oldest let go)
      if (all.length > 24) { const old = all[0], ou = SKIN_VURL.get(old); SKIN_VURL.delete(old); if (typeof ou === 'string' && !document.querySelector(`video[src="${ou}"]`)) URL.revokeObjectURL(ou); }
      return u;
    })
    .catch((e) => { SKIN_VSTARTED.delete(id); if (SKIN_VURL.get(id) === p) SKIN_VURL.delete(id); SKIN_VWHY.set(id, skinVidWhy(e)); skinVidNote(); return null; });   // (not now: the still picture stays; tried again next time)
  SKIN_VURL.set(id, p);
  return p;
}
// 1.79.6: today's avatar videos (every page's) are read into memory ahead, quietly, one at a time, so changing pages shows each at once
function skinVideoWarm(sk = skinNow()) {
  if (!sk || !sk.images || skinCalm() || !(sk.avatar_too || sk.place === 'avatar')) return;
  const now = new Date(), ids = new Set();
  for (const r of Object.keys(SKIN_PAGE_NAMES)) {
    const bg = skinImageFor(sk, r, now), id = skinAvatarFor(sk, r, bg, now), im = sk.images.find((x) => x.id === id);
    if (im && im.kind === 'video' && !SKIN_VBAD.has(id)) ids.add(id);
  }
  [...ids].slice(0, 20).forEach((id) => skinVideoUrl(id, true));
}
document.addEventListener('tallomi:refreshed', () => setTimeout(() => skinVideoWarm(), 2000));
// give <video> its video; bad(why) when it cannot show it (an error, no picture in it, or nothing after 20 s)
// 1.81.19 (使用者 01:47：「影片只有 2 秒，放到頭像變成 10 秒」): some phones recorded a short video into a longer file (the picture stops,
// the file goes on to the length that was asked for). The length kept with the picture (dur, measured while it was made) is the real one:
// a looping video goes back to the start there instead of standing still until the end of the file. Made from now on, the recording also
// ends when the video stops moving (skinVideoRecord).
function skinDurOf(id) { const im = ((skinNow() || {}).images || []).find((x) => x.id === id); return im && im.dur > 0 ? Number(im.dur) : 0; }
function skinDurGuard(vid) {
  if (vid.__durGuard) return;
  vid.__durGuard = true;
  vid.addEventListener('timeupdate', () => {
    const d = Number(vid.dataset.dur) || 0;
    if (d > 0 && vid.loop && Number.isFinite(vid.duration) && vid.duration > d + 0.6 && vid.currentTime > d + 0.1) vid.currentTime = 0;
  });
}
function skinVideoSet(vid, id, { play = false, bad = null } = {}) {
  vid.dataset.vid = id;
  vid.dataset.dur = String(skinDurOf(id) || ''); skinDurGuard(vid);
  let settled = false;
  const fail = (why) => { if (settled || vid.dataset.vid !== id) return; settled = true; SKIN_VBAD.set(id, why); skinVidNote(); if (bad) bad(why); };
  vid.onerror = () => fail(SKIN_VCODE[vid.error && vid.error.code] || `錯誤 ${(vid.error && vid.error.code) || '?'}`);
  vid.onloadedmetadata = () => { if (!vid.videoWidth) fail('影片裡沒有畫面'); };
  vid.onloadeddata = () => { settled = true; SKIN_VBAD.delete(id); if (SKIN_VWHY.delete(id)) skinVidNote(); };
  const put = (u) => {
    if (vid.dataset.vid !== id) return;
    if (!u) { const again = () => { window.removeEventListener('online', again); if (vid.isConnected && vid.dataset.vid === id && !vid.getAttribute('src')) skinVideoSet(vid, id, { play, bad }); }; window.addEventListener('online', again); return; }
    if (vid.getAttribute('src') !== u) vid.src = u;
    if (play) { const r = vid.play(); if (r && r.catch) r.catch(() => { vid.muted = true; vid.play().catch(() => {}); }); }
    setTimeout(() => { if (vid.dataset.vid === id && vid.readyState < 2 && document.visibilityState === 'visible') fail('20 秒內沒讀到（網路慢或檔案太大）'); }, 20000);
  };
  const got = SKIN_VURL.get(id);
  if (typeof got === 'string') put(got); else Promise.resolve(got || skinVideoUrl(id)).then(put);
}

// Put the round picture beside the page title (pages redraw often: called again whenever #view changes).
// 1.78.1: three sizes, and a tap opens the picture large (skinViewer), with 編輯 there.
// 1.79.2 換頁不卡: each page has its own avatar video, and making a new player on every page change (and starting it at once, during the
// page's own drawing) made switching pages stutter. A player taken off a page is paused and kept (the last 4), so going back reuses it
// as it was; a new page shows the still picture first and starts its video only once the page is drawn and the screen is left alone.
const SKIN_VPOOL = new Map();
let SKIN_AV_EL = null;                                         // the avatar last put on a page (a page redraw drops it without telling)
function skinAvatarOff(el) {
  if (!el) return;
  if (el.tagName === 'VIDEO') {
    el.pause(); el.__soon = (el.__soon || 0) + 1;
    const id = el.dataset.id;
    if (id && el.getAttribute('src')) {
      SKIN_VPOOL.delete(id); SKIN_VPOOL.set(id, el);
      while (SKIN_VPOOL.size > 4) { const [k, v] = SKIN_VPOOL.entries().next().value; SKIN_VPOOL.delete(k); v.removeAttribute('src'); v.load(); }
    }
  }
  el.remove();
  if (SKIN_AV_EL === el) SKIN_AV_EL = null;
}
// 1.79.6 (asked: 切換到該介面的時候影片就自動播放、不延遲): a page's avatar video plays as soon as it is on the page (the next frame), no
// longer after the page settled and the finger let go; today's videos are read ahead (skinVideoWarm), so they are ready when a page opens
function skinVidSoon(v) {
  const ticket = v.__soon = (v.__soon || 0) + 1;
  requestAnimationFrame(() => { if (v.__soon === ticket && v.isConnected) skinVidPlay(v); });
}
function skinAvatar() {
  const head = document.querySelector('#view .page-head');
  const old = document.querySelector('.skin-avatar');
  if (SKIN_AV_EL && SKIN_AV_EL !== old && !SKIN_AV_EL.isConnected) skinAvatarOff(SKIN_AV_EL);     // dropped with the old page: paused and kept
  SKIN_AV_EL = old;
  if (!SKIN_AVATAR || !head) { skinAvatarOff(old); return; }
  const cls = `skin-avatar size-${SKIN_AVATAR.size || 'm'}${SKIN_AVATAR.flip ? ' flip' : ''}${SKIN_AVATAR.pos === 'right' ? ' pos-right' : ''}`;
  const imNow = ((skinNow() || {}).images || []).find((x) => x.id === SKIN_AVATAR.id);
  const wantTag = imNow && imNow.kind === 'video' && !skinCalm() && !SKIN_VBAD.has(SKIN_AVATAR.id) ? 'VIDEO' : 'IMG';     // (1.79.3: 省電 turns a playing one into its still picture)
  if (old && old.parentNode === head && old.dataset.id === SKIN_AVATAR.id && old.className.replace(' cropped', '') === cls && old.tagName === wantTag) {
    skinAvCropApply(old, skinAvCrop(skinNow(), SKIN_AVATAR.id), SKIN_AVATAR.id);      // (1.79.5: a new place inside the circle)
    return;
  }
  skinAvatarOff(old);
  const kept = SKIN_VPOOL.get(SKIN_AVATAR.id);
  if (kept && !skinCalm() && !SKIN_VBAD.has(SKIN_AVATAR.id)) {          // the same video as on a page shown before: its player as it was
    SKIN_VPOOL.delete(SKIN_AVATAR.id);
    kept.className = cls; kept.style.setProperty('--art-y', SKIN_AVATAR.y);
    skinAvCropApply(kept, skinAvCrop(skinNow(), SKIN_AVATAR.id), SKIN_AVATAR.id);
    head.prepend(kept); SKIN_AV_EL = kept;
    skinVidSoon(kept);
    return;
  }
  const im = ((skinNow() || {}).images || []).find((x) => x.id === SKIN_AVATAR.id);
  const id = SKIN_AVATAR.id;
  const attrs = { class: cls, alt: '', draggable: 'false', 'data-id': id, role: 'button', tabindex: '0',
    'aria-label': `放大角色${im && im.kind === 'video' ? '影片' : '圖片'}${im ? `「${im.name}」` : ''}`, title: '點一下放大',
    onclick: () => skinViewer(id, { avatar: !!SKIN_AVATAR?.second }),
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); skinViewer(id, { avatar: !!SKIN_AVATAR?.second }); } } };
  let img;
  if (im && im.kind === 'video' && !skinCalm() && !SKIN_VBAD.has(id)) {
    // 1.79.1: no sound, round and round; the still picture until it plays; only while it is on screen
    img = h('video', { ...attrs, poster: skinUrl(im.poster), muted: '', loop: '', playsinline: '', 'webkit-playsinline': '', preload: 'auto', disablepictureinpicture: '' });
    img.muted = true; img.defaultMuted = true; img.loop = true; img.playsInline = true;
    if (SKIN_VID_SEEN) SKIN_VID_SEEN.observe(img);
    img.addEventListener('loadeddata', () => skinVidSoon(img), { once: true });
    const vidEl = img;
    skinVideoSet(img, id, { bad: (why) => {                    // 1.79.2: a video this phone cannot play: its still picture instead
      if (!vidEl.isConnected) return;
      if (!im.poster) { skinAvBad(id, `影片放不出來：${why}`); return; }                    // (1.80.7: and none to show: the next picture)
      const pic = h('img', { ...attrs, src: skinUrl(im.poster) }); pic.style.setProperty('--art-y', SKIN_AVATAR ? SKIN_AVATAR.y : '');
      pic.addEventListener('error', () => skinAvBad(id, `影片放不出來（${why}），靜止畫面也讀不到`), { once: true });
      vidEl.replaceWith(pic);
    } });
  } else {
    const still = im && (im.kind === 'video' || (im.kind === 'gif' && skinCalm()));
    if (still && !im.poster) { skinAvBad(id, '沒有靜止畫面（省電或減少動態時只顯示靜止畫面）'); return; }
    img = h('img', { ...attrs, src: skinUrl(still ? im.poster : id) });
    img.addEventListener('error', () => skinAvBad(id, skinAway() ? '電腦不在、手機上沒有存這張' : '圖片讀不出來'), { once: true });      // 1.80.7: the next picture instead of an empty circle
  }
  img.style.setProperty('--art-y', SKIN_AVATAR.y);
  skinAvCropApply(img, skinAvCrop(skinNow(), id), id);
  head.prepend(img); SKIN_AV_EL = img;
}

// 1.79.5 頭像裡的位置 (asked: 頭像中的影片位置): which part of a picture or video shows inside the round avatar, and how close. Done when it is shown
// (the file itself is not made again): the player is enlarged and moved, and cut to the circle (clip-path), so the avatar keeps its size.
// 1.81.8 (asked: 縮得更小、拖出畫面、上下左右、縮放與移動互不干擾): one model for every editor — crop = { u, v, z, fill }:
//   (u, v) = the centre of what shows, as a fraction of the WHOLE picture (0–1 is inside it; beyond is off its edge, the blank is filled),
//   z = zoom (1 = the middle square of the picture fills the circle, as before; 0.25 = four times as much shows),
//   fill = what shows where there is no picture: 0 the picture's own colour (its average), 1 white, 2 black, 3 clear.
// Stored in the book as [u‰, v‰, z %, fill, 2]; the older [x %, y %, z %] (a place inside the square slice) is read as before.
const SKIN_CROP_ZMIN = 0.25, SKIN_CROP_ZMAX = 3, SKIN_CROP_UV = [-0.5, 1.5];
const SKIN_CROP_FILLS = [[0, '圖片色'], [1, '白'], [2, '黑'], [3, '透明']];
const SKIN_AVG = new Map();                                   // picture id → its average colour ('rgb(r,g,b)')
const skinCropClamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
function skinCropOf(a) {                                      // a = what the book keeps → { u, v, z, fill } (or { x, y, z } for the old 3 numbers)
  if (!Array.isArray(a)) return null;
  if (a.length === 5) return { u: a[0] / 1000, v: a[1] / 1000, z: a[2] / 100, fill: a[3] };
  if (a.length === 3) return { x: a[0] / 100, y: a[1] / 100, z: a[2] / 100, fill: 0, old: true };
  return null;
}
function skinCropNorm(c, w, h) {                              // the old numbers were a place inside the square slice: where is that in the whole picture?
  if (!c) return null;
  if (!c.old) return { u: c.u, v: c.v, z: c.z, fill: c.fill || 0 };
  if (!w || !h) return null;
  const ar = Math.max(w, h) / Math.min(w, h);
  return w >= h ? { u: 0.5 + (c.x - 0.5) / ar, v: c.y, z: c.z, fill: 0 } : { u: c.x, v: 0.5 + (c.y - 0.5) / ar, z: c.z, fill: 0 };
}
function skinCropStore(c) {
  return [Math.round(skinCropClamp(c.u, SKIN_CROP_UV[0], SKIN_CROP_UV[1]) * 1000), Math.round(skinCropClamp(c.v, SKIN_CROP_UV[0], SKIN_CROP_UV[1]) * 1000),
    Math.round(skinCropClamp(c.z, SKIN_CROP_ZMIN, SKIN_CROP_ZMAX) * 100), c.fill | 0, 2];
}
const skinCropIsHome = (c) => !c || (c.z > 0.999 && c.z < 1.001 && Math.abs(c.u - 0.5) < 0.0005 && Math.abs(c.v - 0.5) < 0.0005);
// the square of the picture that shows, in the picture's own pixels
function skinCropWin(w, h, c) {
  const side = Math.min(w, h) / c.z;
  return { side, sx: c.u * w - side / 2, sy: c.v * h - side / 2 };
}
// the average colour of a picture, a video frame or a canvas (null when it cannot be read)
function skinAvgOf(src) {
  try {
    const c = document.createElement('canvas'); c.width = 16; c.height = 16;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    let r = 0, gg = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
    return n ? `rgb(${Math.round(r / n)}, ${Math.round(gg / n)}, ${Math.round(b / n)})` : null;
  } catch { return null; }
}
const skinFillColor = (fill, avg) => (fill === 1 ? '#fff' : fill === 2 ? '#000' : fill === 3 ? 'transparent' : (avg || '#888'));
// draws the part of the picture that shows into a square canvas of N px (the blank around it filled)
function skinCropDraw(g, src, w, h, c, N, avg) {
  const { sx, sy, side } = skinCropWin(w, h, c), k = N / side;
  const x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(w, sx + side), y1 = Math.min(h, sy + side);
  if (x0 > sx + 0.5 || y0 > sy + 0.5 || x1 < sx + side - 0.5 || y1 < sy + side - 0.5) { g.fillStyle = skinFillColor(c.fill === 3 ? 2 : c.fill, avg); g.fillRect(0, 0, N, N); }
  if (x1 > x0 && y1 > y0) g.drawImage(src, x0, y0, x1 - x0, y1 - y0, (x0 - sx) * k, (y0 - sy) * k, (x1 - x0) * k, (y1 - y0) * k);
}
function skinCropCss(c, w, h) {
  const m = Math.max(w, h), s = c.z * m / Math.min(w, h), px = (c.u - 0.5) * w / m, py = (c.v - 0.5) * h / m;     // s: over the picture fitted whole into the square
  return { t: `translate(${(-s * px * 100).toFixed(3)}%, ${(-s * py * 100).toFixed(3)}%) scale(${s.toFixed(4)})`, c: `circle(${(50 / s).toFixed(3)}% at ${(50 + px * 100).toFixed(2)}% ${(50 + py * 100).toFixed(2)}%)` };
}
function skinAvCrop(sk, id) {
  const c = sk && sk.av_crop && id && sk.av_crop[id];
  return skinCropOf(c);
}
// puts a crop on an avatar (or the preview in the editor): the picture whole inside the square, scaled and moved, cut to the circle
function skinAvCropApply(el, c, id) {
  if (!el) return;
  const w = el.videoWidth || el.naturalWidth || 0, h = el.videoHeight || el.naturalHeight || 0;
  const n = w && h ? skinCropNorm(c, w, h) : null;
  if (c && !n && !el.__crWait) {                               // (its size is not known yet: when it is)
    el.__crWait = true;
    const again = () => { el.__crWait = false; skinAvCropApply(el, c, id); };
    el.addEventListener(el.tagName === 'VIDEO' ? 'loadedmetadata' : 'load', again, { once: true });
  }
  const on = !!n && !skinCropIsHome(n);
  el.classList.toggle('cropped', on);
  if (!on) { ['--cr-t', '--cr-c', '--cr-f'].forEach((k) => el.style.removeProperty(k)); return; }
  const css = skinCropCss(n, w, h);
  el.style.setProperty('--cr-t', css.t); el.style.setProperty('--cr-c', css.c);
  const key = id || el.dataset.id || '';
  if (n.fill === 0) {
    el.style.setProperty('--cr-f', SKIN_AVG.get(key) || 'transparent');
    if (key && !SKIN_AVG.has(key)) skinAvgFor(key, el).then((col) => { if (col && el.classList.contains('cropped')) el.style.setProperty('--cr-f', col); });
  } else el.style.setProperty('--cr-f', skinFillColor(n.fill));
}
// the average colour of a stored picture (a video: its still picture), read once
async function skinAvgFor(id, el) {
  if (SKIN_AVG.has(id)) return SKIN_AVG.get(id);
  const im = ((skinNow() || {}).images || []).find((x) => x.id === id);
  const src = im && im.kind === 'video' ? im.poster : id;
  if (!src) return null;
  const pic = await new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = skinUrl(src); });
  const col = pic ? skinAvgOf(pic) : null;
  if (col) SKIN_AVG.set(id, col);
  return col;
}
function skinAvCropDialog(im, onSaved) {
  const sk0 = skinNow() || {};
  const isVid = im.kind === 'video';
  const v = isVid
    ? h('video', { class: 'skv-avc-vid', poster: skinUrl(im.poster), muted: '', loop: '', playsinline: '', 'webkit-playsinline': '', autoplay: '' })
    : h('img', { class: 'skv-avc-vid', src: skinUrl(im.id), alt: '', draggable: 'false' });
  if (isVid) { v.muted = true; v.playsInline = true; skinVideoSet(v, im.id, { play: true }); }
  const box = h('div', { class: 'skv-avc no-sheet-swipe', role: 'img', 'aria-label': '頭像裡顯示的範圍：拖曳移動，滑桿縮放' }, v);
  const old = skinCropNorm(skinAvCrop(sk0, im.id), v.videoWidth || v.naturalWidth || 0, v.videoHeight || v.naturalHeight || 0);
  const first = skinAvCrop(sk0, im.id);
  const c = old || { u: 0.5, v: 0.5, z: 1, fill: 0 };
  const dims = () => { const w = v.videoWidth || v.naturalWidth, hh = v.videoHeight || v.naturalHeight; return w && hh ? [w, hh] : null; };
  const paint = () => {
    const d = dims();
    if (d) { box.style.setProperty('--cr-f', c.fill === 0 ? (SKIN_AVG.get(im.id) || '#888') : skinFillColor(c.fill)); skinAvCropApply(v, { ...c, old: false }, im.id); }
  };
  const kit = skinCropKit({ box, crop: c, dims, apply: paint, name: 'skin-avc-zoom', fills: SKIN_CROP_FILLS });
  const sync = () => { if (first && first.old && dims()) { const n = skinCropNorm(first, ...dims()); Object.assign(c, n); } kit.refresh(); };
  v.addEventListener(isVid ? 'loadedmetadata' : 'load', sync);
  if (dims()) sync();
  skinAvgFor(im.id).then((col) => { if (col) { kit.refresh(); } });
  paint();
  const save = async (val) => {
    const av_crop = { ...((skinNow() || {}).av_crop || {}) };
    if (val) av_crop[im.id] = val; else delete av_crop[im.id];
    const r = await api('PUT', '/api/settings', { skin: { av_crop } });
    const skin = { ...(skinNow() || {}), av_crop: (r && r.skin && r.skin.av_crop) || av_crop };
    skinAfterSave(skin); if (onSaved) onSaved(skin);
  };
  const dlg = openDialog({
    title: `頭像裡的位置：${im.name}`,
    body: h('div', { class: 'rows skv-avc-box' }, (typeof tourCard === 'function' ? tourCard('avatar-crop', '第一次用：手指拖曳圖片來移動，兩指（或滑桿）縮放；下面的上下左右鈕可以微調，「置中」只移動、「還原預設」全部回到原樣。縮到 100% 以下就看得到整張，圖片外的空白用「圖片色／白／黑／透明」補。') : null), box, kit.panel,
      h('p', { class: 'hint' }, `拖曳${isVid ? '影片' : '圖片'}、用上下左右鈕移動，滑桿、＋／－、滑鼠滾輪、兩指或直接輸入百分比縮放；縮到 100% 以下會看到整張，圖片外的空白用「圖片色／白／黑／透明」補上。移動和縮放各自獨立。只改頭像顯示的方式，${isVid ? '影片' : '圖片'}本身不變，放大看時仍是整張。`)),
    extraFoot: h('button', { type: 'button', class: 'btn ghost', onclick: async () => { try { await save(null); dlg.close(); toast('頭像改回預設的樣子'); } catch (e) { fail(e); } } }, '回到預設'),
    primary: { label: '儲存', run: async () => { await save(skinCropIsHome(c) ? null : skinCropStore(c)); toast('已記住頭像裡的位置'); } },
  });
  dlg.addEventListener('close', () => { if (isVid) v.pause(); });
  return dlg;
}

// 1.79.4 背景位置: each photo can have its own place ([x, y] in %), dragged on the page itself so a face is not under the avatar or the title
function skinBgPos(sk, id) {
  const p = sk && sk.bg_pos && id && sk.bg_pos[id];
  return Array.isArray(p) && p.length === 2 ? p : [sk ? sk.x : 50, sk ? sk.y : 30];
}
function skinBgDrag(id) {
  const sk0 = skinNow(), art = document.getElementById('skin-art'), ban = document.querySelector('.main > .skin-banner');
  const box = ban && !ban.hidden ? ban : art;
  if (!sk0 || !box || !id) { toast('這一頁現在沒有背景照片可以拖曳'); return; }
  const start = skinBgPos(sk0, id), now = [...start];
  const img = box.querySelector('img.main-img') || box.querySelector('img');
  const set = () => { box.style.setProperty('--art-x', now[0]); box.style.setProperty('--art-y', now[1]); if (img && box === art) skinFadeEdges(img); };
  const layer = h('div', { class: 'skin-drag-layer no-sheet-swipe', 'aria-label': '拖曳背景照片' });
  const done = (keep) => {
    layer.remove(); bar.remove(); document.documentElement.classList.remove('skin-dragging');
    if (!keep) { now[0] = start[0]; now[1] = start[1]; set(); return; }
    const bg_pos = { ...((skinNow() || {}).bg_pos || {}), [id]: [Math.round(now[0]), Math.round(now[1])] };
    api('PUT', '/api/settings', { skin: { bg_pos } }).then((r) => { skinAfterSave({ ...(skinNow() || {}), bg_pos: (r && r.skin && r.skin.bg_pos) || bg_pos }); toast('已記住這張照片的位置'); }).catch(fail);
  };
  const reset = h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { now[0] = sk0.x; now[1] = sk0.y; set(); } }, '回到預設');
  const bar = h('div', { class: 'skin-drag-bar', role: 'dialog', 'aria-label': '調整背景位置' },
    h('span', null, '用手指拖曳背景照片，把臉移到頭像和標題旁邊'), h('div', { class: 'row-inline' }, reset,
      h('button', { type: 'button', class: 'btn sm', onclick: () => done(false) }, '取消'), h('button', { type: 'button', class: 'btn sm primary', onclick: () => done(true) }, '完成')));
  let from = null;
  layer.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY, p: [...now] }; layer.setPointerCapture(e.pointerId); e.preventDefault(); });
  layer.addEventListener('pointermove', (e) => {
    if (!from) return;
    // the share of the free room the finger moved: a photo bigger than the screen moves with the finger; the % runs the other way
    const W = box.clientWidth || innerWidth, H = box.clientHeight || innerHeight;
    const cs = getComputedStyle(box), cover = cs.getPropertyValue('--bg-fit').trim() === 'cover', zoom = parseFloat(cs.getPropertyValue('--bg-zoom')) || 1;
    const nw = (img && img.naturalWidth) || W, nh = (img && img.naturalHeight) || H, sc = (box === art ? (cover ? Math.max(W / nw, H / nh) : Math.min(W / nw, H / nh)) : Math.max(W / nw, H / nh)) * zoom;
    const iw = nw * sc, ih = nh * sc;                         // (the photo as drawn: the <img> box itself always fills the screen)
    const roomX = Math.max(40, Math.abs(iw - W)), roomY = Math.max(40, Math.abs(ih - H));
    const dirX = iw >= W ? -1 : 1, dirY = ih >= H ? -1 : 1;
    now[0] = Math.max(0, Math.min(100, from.p[0] + dirX * (e.clientX - from.x) / roomX * 100));
    now[1] = Math.max(0, Math.min(100, from.p[1] + dirY * (e.clientY - from.y) / roomY * 100));
    set();
  });
  const up = () => { from = null; };
  layer.addEventListener('pointerup', up); layer.addEventListener('pointercancel', up);
  document.documentElement.classList.add('skin-dragging');
  document.body.append(layer, bar);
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
    if (avatar || skinMotion(im)) return setPatch(skinAvatarTodayPatch(sk, route, im.id), `今天這一頁的頭像改用「${im.name}」（明天照常每天隨機）`);      // (1.79.1: a video is for the avatar only; 1.79.3: today only)
    const patch = (own || sk.rotate !== 'fixed') ? { pages: { ...(sk.pages || {}), [route]: im.id } } : { image: im.id };
    setPatch(patch, `這一頁改用「${im.name}」`);
  } }, avatar ? '今天頭像用這張' : (sk.rotate !== 'fixed' ? '固定這一頁用這張' : '這一頁用這張'));
  const random = h('button', { type: 'button', class: 'btn sm ghost', hidden: true, onclick: () => setPatch({ avatar_image: null, avatar_today: null }, '頭像改回隨機') }, '頭像改回隨機');
  // 1.78.9: a page fixed to one picture no longer follows 每天隨機換; said here, with the way back
  const unpin = h('button', { type: 'button', class: 'btn sm ghost', hidden: true, onclick: () => {
    const p = { ...(sk.pages || {}) }; delete p[route];
    setPatch({ pages: p }, sk.rotate === 'daily' ? '這一頁的背景改回每天隨機換' : '這一頁的背景改回跟著「換圖」的設定');
  } }, sk.rotate === 'daily' ? '這一頁改回每天隨機' : '這一頁改回跟著換');
  // 1.79.4: drag this page's background photo on the page itself (a face under the avatar or the title)
  const bgMove = h('button', { type: 'button', class: 'btn sm ghost', hidden: true, onclick: () => { const bid = skinImageFor(sk, route); dlg.close(); setTimeout(() => skinBgDrag(bid), 50); } }, '↕ 調整背景位置');
  const avCrop = h('button', { type: 'button', class: 'btn sm ghost', hidden: true, onclick: () => { const im = cur(); dlg.close(); setTimeout(() => skinAvCropDialog(im), 50); } }, '⊕ 頭像裡的位置');
  const edit = h('button', { type: 'button', class: 'btn sm primary', onclick: () => {
    const im = cur();
    dlg.close();
    (skinMotion(im) ? skinMotionEditor : skinEditor)(im, { onSaved: (skin) => skinAfterSave(skin) });
  } }, '✏️ 編輯');
  // 1.79.1 a video opened large: plays with sound (if it kept any; opened by a tap, so the phone allows it), with pause, a bar to drag to
  // any moment, and 🔇. GIFs simply play.
  const vid = h('video', { class: 'skv-vid', playsinline: '', 'webkit-playsinline': '', loop: '', preload: 'auto', disablepictureinpicture: '', hidden: true });
  vid.playsInline = true; vid.loop = true;
  const playBtn = h('button', { type: 'button', class: 'btn sm skv-play', 'aria-label': '暫停', onclick: () => { if (vid.paused) vid.play().catch(() => {}); else vid.pause(); } }, '⏸');
  const seek = h('input', { type: 'range', class: 'skv-seek', min: 0, max: 1000, value: 0, step: 1, 'aria-label': '影片位置' });
  const clock = h('span', { class: 'skv-time' }, '0.0 秒');
  const muteBtn = h('button', { type: 'button', class: 'btn sm skv-mute', onclick: () => { vid.muted = !vid.muted; paintVid(); } }, '🔊');
  const vbar = h('div', { class: 'skv-vbar', hidden: true }, playBtn, seek, clock, muteBtn);
  const vidMsg = h('p', { class: 'hint skv-vid-msg', hidden: true, role: 'status' });
  const vlen = () => { const d = Number(cur().dur) || 0, f = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0; return f && d ? Math.min(f, d + 0.1 < f - 0.5 ? d : f) : (f || d || 10); };      // (1.81.19: the kept length when the file is longer than it)
  let dragging = false;
  const paintVid = () => {
    playBtn.textContent = vid.paused ? '▶' : '⏸'; playBtn.setAttribute('aria-label', vid.paused ? '播放' : '暫停');
    muteBtn.hidden = !cur().audio; muteBtn.textContent = vid.muted ? '🔇' : '🔊'; muteBtn.setAttribute('aria-label', vid.muted ? '打開聲音' : '關掉聲音');
    if (!dragging) seek.value = String(Math.round((vid.currentTime / vlen()) * 1000) || 0);
    clock.textContent = `${vid.currentTime.toFixed(1)}／${vlen().toFixed(1)} 秒`;
  };
  ['play', 'pause', 'timeupdate', 'volumechange', 'loadedmetadata'].forEach((ev) => vid.addEventListener(ev, paintVid));
  seek.addEventListener('input', () => { dragging = true; vid.currentTime = (Number(seek.value) / 1000) * vlen(); paintVid(); });
  seek.addEventListener('change', () => { dragging = false; });
  ['pointerdown', 'pointerup', 'touchstart'].forEach((ev) => vbar.addEventListener(ev, (e) => e.stopPropagation()));
  const show = () => {
    const im = cur();
    // 1.78.7: a quiet word while the picture comes (or when the phone cannot get it right now), never an empty box
    stage.dataset.state = 'loading';
    const isVid = im.kind === 'video';
    img.hidden = isVid; vid.hidden = !isVid; vbar.hidden = !isVid;
    vidMsg.hidden = true;
    if (isVid) {
      vid.poster = skinUrl(im.poster);
      vid.muted = !im.audio;
      if (vid.dataset.vid !== im.id) { vid.removeAttribute('src'); vid.load(); }
      vid.play().catch(() => {});                                // (inside the tap: lets this player have sound once its video is in)
      // 1.79.2: the whole video first (smooth, no stops); one that cannot play shows its still picture and why
      skinVideoSet(vid, im.id, { play: true, bad: (why) => {
        if (cur().id !== im.id) return;
        vid.hidden = true; vbar.hidden = true; img.hidden = false; img.src = skinUrl(im.poster); img.alt = im.name; stage.dataset.state = 'ok';
        vidMsg.textContent = `這支影片在這台裝置播不了（${why}），先顯示它的靜止畫面。可以在「名稱與設定」刪掉，再重新上傳一次。`; vidMsg.hidden = false;
      } });
      const ok = vid.onloadeddata;
      vid.onloadeddata = () => { if (ok) ok(); stage.dataset.state = 'ok'; };
      if (vid.readyState >= 2 && vid.dataset.vid === im.id) stage.dataset.state = 'ok';
      paintVid();
    } else {
      vid.pause();
      img.onload = () => { stage.dataset.state = 'ok'; };
      img.onerror = () => { stage.dataset.state = 'missing'; };
      img.src = skinUrl(im.kind === 'gif' && skinCalm() ? im.poster : im.id); img.alt = im.name;
      if (img.complete && img.naturalWidth) stage.dataset.state = 'ok';
    }
    // the name, then which one of how many (names are often numbers, "101　101 / 103" read like a repeat)
    name.replaceChildren(...[h('b', null, im.name), n > 1 ? h('small', { class: 'skv-pos' }, `第 ${i + 1} 張，共 ${n} 張`) : null, im.group ? h('small', { class: 'skv-pos' }, `分類：${im.group}`) : null,
      away && sk.images.length > n ? h('small', { class: 'skv-pos skv-away' }, `電腦沒開：只列出這支手機存著的 ${n} 張（全部 ${sk.images.length} 張）`) : null].filter(Boolean));
    const showing = avatar ? skinAvatarFor(sk, route, skinImageFor(sk, route)) : skinImageFor(sk, route);
    pick.hidden = showing === im.id || (skinMotion(im) && skinAvatarFor(sk, route, skinImageFor(sk, route)) === im.id);
    pick.textContent = avatar || skinMotion(im) ? '今天頭像用這張' : (sk.rotate !== 'fixed' ? '固定這一頁用這張' : '這一頁用這張');
    edit.textContent = skinMotion(im) ? '✏️ 名稱與設定' : '✏️ 編輯';
    random.hidden = !((avatar || skinMotion(im)) && (sk.avatar_image || skinAvatarToday(sk, route)));
    const own = sk.pages && sk.pages[route];
    unpin.hidden = avatar || sk.rotate === 'fixed' || !own || own === 'none' || !sk.images.some((x) => x.id === own);
    bgMove.hidden = !['background', 'banner'].includes(document.documentElement.dataset.art || '') || !skinImageFor(sk, route);
    avCrop.hidden = im.kind === 'gif';
  };
  const stage = h('div', { class: 'skv-stage no-sheet-swipe', 'data-state': 'loading' }, img, vid, prev, next,
    h('span', { class: 'skv-wait', 'aria-hidden': 'true' }), h('span', { class: 'skv-miss' }, '這張圖片現在讀不到（電腦連線後再看）'));
  let sx = null;
  stage.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  stage.addEventListener('pointerup', (e) => { if (sx !== null && Math.abs(e.clientX - sx) > 50 && n > 1) go(e.clientX < sx ? 1 : -1); sx = null; });
  show();
  const dlg = openDialog({ title: '角色圖片', wide: true,
    body: h('div', { class: 'skv' }, stage, vbar, vidMsg, name, h('div', { class: 'row-inline skv-acts' }, edit, pick, random, unpin, bgMove, avCrop)) });
  dlg.classList.add('skv-dlg');
  // 1.79.2: one video playing at a time (the avatar waits while the large view is open: two at once made a phone stutter)
  document.querySelectorAll('video.skin-avatar').forEach((v) => v.pause());
  dlg.addEventListener('close', () => { vid.pause(); vid.dataset.vid = ''; vid.removeAttribute('src'); vid.load(); document.querySelectorAll('video.skin-avatar').forEach(skinVidPlay); });
  dlg.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); });
  return dlg;
}

// 1.81.2 (asked: an iPhone 15 Plus on iOS 27 shows no avatar): one line in 設定 → 角色圖片 saying what this device does with the avatar and
// why there is none — so a screenshot of it tells the reason, also on a phone whose diagnostics never reach the computer (the 用戶版)
let SKIN_AV_STATUS = '';
function skinAvStatusPaint(sk, mode) {
  const all = (skinNow() || {}).images || [];
  const bad = [...SKIN_IMGBAD].map(([id, why]) => `「${(all.find((x) => x.id === id) || {}).name || id}」${why}`);
  SKIN_AV_MODE = mode;
  const vname = (id) => `「${(all.find((x) => x.id === id) || {}).name || id}」`;
  const vbad = [...new Map([...SKIN_VWHY, ...SKIN_VBAD])].map(([id, why]) => `${vname(id)}${why}`);
  let t;
  if (!all.length) t = (typeof S !== 'undefined' && S.st && (S.st.phone || window.PW_PHONE)) ? '沒有頭像：這支手機的帳本裡還沒有角色圖片（用戶版是自己的帳本，電腦上傳的照片不會自動過來，要在這支手機上傳）' : '沒有頭像：還沒有上傳角色圖片';
  else if (!sk || !sk.images || !sk.images.length) t = skinAway() ? '沒有頭像：電腦沒開，這支手機上沒有存好的照片（連上電腦一次就會存）' : '沒有頭像：這台裝置讀不到任何一張照片';
  else if (SKIN_AVATAR && SKIN_AVATAR.id) t = `顯示中：標題旁是「${(all.find((x) => x.id === SKIN_AVATAR.id) || {}).name || '照片'}」`;
  else if (mode === 'none') t = '沒有頭像：這一頁設定為不顯示圖片';
  else t = `目前用「${{ corner: '角落立牌', background: '整頁背景', banner: '標題區背景', side: '選單下方', avatar: '標題旁頭像（這一頁沒有可用的照片）' }[mode] || mode}」，標題旁沒有頭像（要頭像可以把「手機上」選成「標題旁頭像」，或勾「背景之外，標題旁也放頭像」）`;
  if (bad.length) t += `；讀不到：${bad.join('、')}`;
  if (vbad.length) t += `；影片讀不到（${vbad.length} 支）：${vbad.slice(0, 6).join('、')}${vbad.length > 6 ? '…' : ''}`;
  SKIN_AV_STATUS = t;
  const el = document.getElementById('skin-av-status');
  if (el && el.textContent !== t) el.textContent = t;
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

// 1.79.2 每天隨機、各頁不重複 (asked: "每個介面當天不要互相重複"): the pages are dealt out in a fixed shuffled order of the pictures, and the
// whole deal moves by a random step each day (skinDaily: never the same step two days running). So on one day no two pages show the same
// picture while there are at least as many pictures as pages (fewer: they are shared out evenly), and a page never shows the same picture
// two days running.
function skinDailyPage(n, route, kind, now, ids = '') {
  if (n < 2) return 0;
  const routes = Object.keys(SKIN_PAGE_NAMES);
  let k = routes.indexOf(route);
  if (k < 0) k = routes.length + (skinHash(route) % 5);
  const order = skinRound(n, `deal|${ids.length}`, `${kind}|${ids}`);
  return order[(k + skinDaily(n, `${kind}|all`, now)) % n];
}

// 1.78.4 輪播清單: the pictures that take part in the rotation of the background (skip_bg) or of the avatar (skip_avatar) — all but the
// ones unticked; if every one is unticked, all of them again
function skinPool(sk, key, list = (sk && sk.images) || []) {
  const skip = new Set((sk && sk[key]) || []);
  const pool = list.filter((im) => !skip.has(im.id));
  return pool.length ? pool : list;
}

// 1.81.19 (使用者 2026-12-13 01:55：頭像預設只放所有的影片，沒有影片再選照片，也能手動加照片): when the book has videos or GIFs, the
// avatar's rotation takes those (less the ones unticked, skip_avatar) and only the photos ticked by hand (avatar_add); with none, every
// picture as before. If nothing is left, the videos (or, with none, all of them) again.
function skinAvatarIn(sk, im, hasMotion = ((sk && sk.images) || []).some(skinMotion)) {
  if (hasMotion && !skinMotion(im)) return ((sk && sk.avatar_add) || []).includes(im.id);
  return !((sk && sk.skip_avatar) || []).includes(im.id);
}
function skinAvatarPool(sk) {
  const all = (sk && sk.images) || [], hasMotion = all.some(skinMotion);
  const pool = all.filter((im) => skinAvatarIn(sk, im, hasMotion));
  return pool.length ? pool : (hasMotion ? all.filter(skinMotion) : all);
}

// Which picture this page shows: its own choice, else by the rotation rule
// (1.79.1: photos only — backgrounds, banners and standees never move; with motion, as for the round avatar, videos and GIFs too)
function skinImageFor(sk, route, now = new Date(), motion = false) {
  if (!sk || !sk.images || !sk.images.length) return null;
  const list = motion ? sk.images : sk.images.filter((im) => !skinMotion(im));
  if (!list.length) return null;
  const own = sk.pages && sk.pages[route];
  if (own === 'none') return null;
  if (own && list.some((im) => im.id === own)) return own;
  const pool = skinPool(sk, 'skip_bg', list);
  if (sk.rotate === 'daily') return pool[skinDailyPage(pool.length, route, 'bg', now, pool.map((im) => im.id).join(','))].id;
  if (sk.rotate === 'page') { const i = Math.max(0, Object.keys(SKIN_PAGE_NAMES).indexOf(route)); return pool[i % pool.length].id; }
  return list.some((im) => im.id === sk.image) ? sk.image : list[0].id;
}

// 1.78.3 — the avatar's picture when it shows together with a background (or banner, standee, side picture): its own choice, else drawn
// by the same rule as the background (每天隨機換 / 每頁不同 / the one after the default) but never the background's own picture
function skinAvatarFor(sk, route, bgId, now = new Date()) {
  const all = (sk && sk.images) || [];
  if (!all.length) return null;
  const today = skinAvatarToday(sk, route, now);
  if (today) return today;
  if (sk.avatar_image && all.some((im) => im.id === sk.avatar_image)) return sk.avatar_image;
  const imgs = sk.rotate === 'fixed' ? all : skinAvatarPool(sk);
  const n = imgs.length;
  let i;
  if (sk.rotate === 'daily') i = skinDailyPage(n, route, 'avatar', now, imgs.map((im) => im.id).join(','));
  else if (sk.rotate === 'page') i = (Math.max(0, Object.keys(SKIN_PAGE_NAMES).indexOf(route)) + 1) % n;
  else i = (Math.max(0, imgs.findIndex((im) => im.id === (sk.image || imgs[0].id))) + 1) % n;
  if (n > 1 && imgs[i].id === bgId) i = (i + 1) % n;
  return imgs[i].id;
}

// 1.78.4 — the phone keeps a few pictures for when the computer is away: today's and tomorrow's of every page (background and
// avatar), the chosen ones; when it works from its own copy, only those are drawn from
const SKIN_KEEP = 'tallomi-skin', SKIN_KEPT = 'pw_skin_kept', SKIN_KEEP_MAX = 40;
const skinAway = () => typeof LOC !== 'undefined' && LOC.mode === 'local';
function skinKeptIds() { try { return JSON.parse(localStorage.getItem(SKIN_KEPT) || '[]'); } catch { return []; } }
function skinWanted(sk) {
  const out = [], add = (id) => {
    const im = id && sk.images.find((x) => x.id === id);
    if (!im) return;
    if (!out.includes(id)) out.push(id);
    if (skinMotion(im) && im.poster && !out.includes(im.poster)) out.push(im.poster);      // 1.79.1: a video's still picture with it
  };
  add(sk.image); add(sk.avatar_image);
  Object.values(sk.pages || {}).forEach(add);
  // 1.79.2 (asked: 每天第一次打開時下載當天會用到的): today's pictures and videos only — every page's background and avatar, with each
  // video's still picture. Tomorrow's come tomorrow, the first time the app is opened with a connection.
  const today = new Date();
  for (const day of [today]) for (const r of Object.keys(SKIN_PAGE_NAMES)) {
    const bg = skinImageFor(sk, r, day); add(bg);
    if (sk.avatar_too) add(skinAvatarFor(sk, r, bg, day));
    if (!sk.avatar_too) add(skinImageFor(sk, r, day, true));            // (the round avatar of a page without a background: may be a video)
  }
  return out.slice(0, SKIN_KEEP_MAX);
}
async function skinBlob(id, ms) {
  try { const c = await caches.open(SKIN_KEEP), hit = await c.match(skinUrl(id), { ignoreSearch: true }); if (hit) { const b = await hit.blob(); if (b.size) return b; } } catch { /* no cache */ }
  // 1.81.10: ms = give up after that long (a read stuck on a weak 4G / VPN line never ended before and held its place in the thumbnails' queue)
  const ctl = ms && typeof AbortController === 'function' ? new AbortController() : null, timer = ctl ? setTimeout(() => ctl.abort(), ms) : 0;
  try {
    const r = await fetch(skinUrl(id), ctl ? { signal: ctl.signal } : undefined);
    if (!r.ok) throw new Error('這張圖片讀不出來');
    const b = await r.blob();
    if (!b.size) throw new Error('這張圖片在手機上沒有存，電腦連線後再試');
    return b;
  } finally { clearTimeout(timer); }
}
// a picture added or edited while the computer is away: kept on the phone at once, so it shows before the computer has it
async function skinKeepNow(id, dataUrl) {
  try {
    if (!window.caches) return;
    const blob = skinDataBlob(dataUrl);                                               // (decoded here: the page may not fetch data: addresses)
    await (await caches.open(SKIN_KEEP)).put(skinUrl(id), new Response(blob, { headers: { 'Content-Type': blob.type } }));
    const kept = skinKeptIds(); if (!kept.includes(id)) { kept.push(id); localStorage.setItem(SKIN_KEPT, JSON.stringify(kept)); }
  } catch { /* shown once the computer is back */ }
}
let skinKeeping = false, skinKeptKey = '';
// 1.79.3: how far today's are (設定 → 外觀): "今天的照片和影片已存在手機：22／22"
function skinKeptRow() {
  const row = h('p', { class: 'hint skin-kept', id: 'skin-kept', role: 'status' }, '今天的照片和影片：檢查中…');
  setTimeout(skinKeptPaint, 0);
  return row;
}
async function skinKeptPaint() {
  const row = document.getElementById('skin-kept'), sk = skinNow();
  if (!row || !sk || !sk.images || !window.caches) return;
  try {
    const want = skinWanted(sk), c = await caches.open(SKIN_KEEP);
    let n = 0;
    for (const id of want) if (await c.match(skinUrl(id), { ignoreSearch: true })) n += 1;
    if (!row.isConnected) return;
    row.classList.toggle('is-done', n === want.length && want.length > 0);
    row.textContent = !want.length ? '今天沒有要用的照片或影片' : n === want.length ? `今天的照片和影片已存在手機：${n}／${want.length} ✓（沒網路也能看）`
      : `今天的照片和影片存在手機：${n}／${want.length}${skinKeeping ? '（存檔中…）' : '（有網路、連得到電腦時會自動補齊）'}`;
  } catch { /* no cache here */ }
}
// 1.79.2 每天的照片和影片先存在手機 (asked): on a phone, the first time the app is open on a day (with a connection to the computer), today's
// pictures and videos are read once, one at a time, quietly, after the page itself has come; then everything on the phone that today
// does not use is let go — only once all of today's are in, so a day without a connection keeps yesterday's. Every page then shows its
// picture and video from the phone: no waiting, no stopping, no data used, with or without a connection. (Was: only with 電腦沒開也能用,
// today's and tomorrow's.)
async function skinKeep(sk = skinNow()) {
  if (skinKeeping || !sk || !sk.images || !sk.images.length || !window.caches || !skinPhone() || skinAway()) return;
  if (navigator.onLine === false) return;
  const want = skinWanted(sk), key = `${new Date().toDateString()}|${want.join(',')}`;
  if (key === skinKeptKey) return;                                                        // nothing new since last time
  skinKeeping = true;
  try {
    await skinSettle();
    const c = await caches.open(SKIN_KEEP), kept = [];
    for (const id of want) {
      const u = skinUrl(id);
      const hit = await c.match(u, { ignoreSearch: true });
      if (hit && !(await hit.clone().blob()).size) await c.delete(u, { ignoreSearch: true });      // 1.78.6: an empty copy kept by 1.78.4–1.78.5
      if (!hit || !(await hit.blob()).size) {
        if (typeof lsWaitQuiet === 'function') await lsWaitQuiet(3000);                        // (between files: the person's taps first)
        let r;
        try { r = await fetch(u, { priority: 'low' }); } catch { continue; }
        if (!r.ok) continue;
        const blob = await r.blob();
        if (!blob.size) continue;
        await c.put(u, new Response(blob, { headers: { 'Content-Type': blob.type || r.headers.get('Content-Type') || 'image/png' } }));
        skinKeptPaint();
      }
      kept.push(id);
    }
    if (kept.length === want.length) {                        // all of today's are in: what today does not use is let go
      for (const req of await c.keys()) { const id = decodeURIComponent(new URL(req.url).pathname.split('/').pop()); if (!want.includes(id)) await c.delete(req); }
      localStorage.setItem(SKIN_KEPT, JSON.stringify(kept));
      skinKeptKey = key;
    } else localStorage.setItem(SKIN_KEPT, JSON.stringify([...new Set([...skinKeptIds(), ...kept])]));
  } catch { /* try again next time */ } finally { skinKeeping = false; skinKeptPaint(); }
}

// 1.79.0 看得到背景 ←→ 文字清楚. With 自動 each background photo decides how opaque the cards are and how strong the soft veil over the
// lower part of the photo is: a calm, even photo shows through more; a busy one (strong light and dark, many edges) or a dark one gets
// more cover. The measure is taken once per photo on this device (a 96 px copy) and kept (pw_skin_read); until it is, the cards are on the
// safe side (more opaque).
const SKIN_READ = 'pw_skin_read';
let skinReadNow = { p: 94, veil: 0.3, auto: true };
function skinReadKnown() { try { return JSON.parse(localStorage.getItem(SKIN_READ) || '{}') || {}; } catch { return {}; } }
function skinReadOf(m) {                                     // a photo's measure -> the cards' opacity (%) and the veil (0..1)
  const busy = Math.min(1, (m.sd / 80) * 0.6 + (m.edge / 40) * 0.4);
  let p = 84 + busy * 11 + (m.mean < 85 ? 3 : 0);
  p = Math.round(Math.max(82, Math.min(96, p)));
  return { p, veil: Math.round((0.10 + busy * 0.26) * 100) / 100 };
}
function skinMeasure(id, img) {
  const known = skinReadKnown();
  if (known[id] && known[id].v === 2) return;
  try {
    const N = 96;                                             // (fine detail — hair, patterns, text in the photo — only shows at this size)
    const c = document.createElement('canvas'); c.width = N; c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, N, N);
    const d = g.getImageData(0, 0, N, N).data, L = [];
    for (let k = 0; k < d.length; k += 4) L.push(d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114);
    const mean = L.reduce((a, b) => a + b, 0) / L.length;
    const sd = Math.sqrt(L.reduce((a, b) => a + (b - mean) ** 2, 0) / L.length);
    let edge = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N - 1; x++) edge += Math.abs(L[y * N + x] - L[y * N + x + 1]);
    known[id] = { mean: Math.round(mean), sd: Math.round(sd), edge: Math.round(edge / (N * (N - 1))), v: 2 };
    try { localStorage.setItem(SKIN_READ, JSON.stringify(known)); } catch { /* full: measured again next time */ }
    skinReadLevel();
  } catch { /* a picture that cannot be read: the middle setting stays */ }
}
function skinReadLevel(sk = skinNow(), root = document.documentElement) {
  const id = root.dataset.art === 'background' ? (document.querySelector('#skin-art img.main-img') || {}).getAttribute?.('src') : null;
  const m = id ? skinReadKnown()[decodeURIComponent((id.match(/images\/([^?]+)/) || [])[1] || '')] : null;
  if (sk && typeof sk.read === 'number') {
    const r = sk.read;
    skinReadNow = { p: r, veil: Math.round(Math.max(0, (r - 40) / 60) * 0.42 * 100) / 100, auto: false };
  } else {
    skinReadNow = { ...(m && m.v === 2 ? skinReadOf(m) : { p: 94, veil: 0.3 }), auto: true, measured: !!(m && m.v === 2) };
  }
  root.style.setProperty('--glass-p', `${skinReadNow.p}%`);
  root.style.setProperty('--cards-p', `${skinReadNow.p}%`);
  root.style.setProperty('--veil', String(skinReadNow.veil));
  const note = document.getElementById('skin-read-now');
  if (note) note.textContent = skinReadNow.auto ? `自動：這張照片用 ${skinReadNow.p}%${skinReadNow.measured ? '' : '（照片讀完後會再調整）'}` : `固定 ${skinReadNow.p}%`;
}

function skinApply(sk = skinNow(), route = typeof currentRoute === 'function' ? currentRoute() : 'overview') {
  const root = document.documentElement;
  if (sk && skinAway() && sk.images) { const kept = new Set(skinKeptIds()); sk = { ...sk, images: sk.images.filter((im) => kept.has(im.id)) }; }
  if (sk && sk.images && SKIN_IMGBAD.size) sk = { ...sk, images: sk.images.filter((im) => !SKIN_IMGBAD.has(im.id)) };      // (1.80.7: not one this device cannot show)
  const anime = !!sk && sk.style === 'anime';
  root.dataset.skin = anime ? 'anime' : 'classic';
  if (!anime && sk && sk.classic_cards) root.dataset.cards = '1'; else delete root.dataset.cards;      // 1.78.7 經典風卡片
  skinReadLevel(sk, root);                                                                                    // 1.79.0: how see-through the cards are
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
  const pk = SKIN_PEEK.on && sk && sk.images ? { bg: sk.images.some((im) => im.id === SKIN_PEEK.bg && !skinMotion(im)) ? SKIN_PEEK.bg : null, av: sk.images.some((im) => im.id === SKIN_PEEK.av) ? SKIN_PEEK.av : null } : {};
  const id = pk.bg || skinImageFor(sk, route), anyId = skinImageFor(sk, route, new Date(), true);      // (1.79.1: photos / photos and videos; 1.81.10: a hand-picked one while the page is hidden)
  skinPalette(anime, id);                                                   // (the colours come from the photo)
  let mode = anyId ? sk.place : 'none';
  if (anyId && skinPhone()) mode = { small: 'avatar', banner: 'banner', background: 'background', hide: 'none' }[sk.phone] || 'avatar';
  if (!id && mode !== 'avatar' && mode !== 'none') mode = 'avatar';           // only videos in the box: they show as the avatar
  let free = 0;
  if (mode === 'corner') {
    const main = document.querySelector('.main');
    free = Math.floor(window.innerWidth - (main ? main.getBoundingClientRect().right : window.innerWidth) - 12);
    if (free < 170) mode = 'avatar';
  }
  root.dataset.art = mode;           // CSS lifts the page above a standee or a background in either style (1.78.1: the 經典 style had the picture over the text)
  const both = !!id && sk.avatar_too && mode !== 'avatar' && mode !== 'none';         // 1.78.3: the avatar too, with a picture of its own
  const pos = skinBgPos(sk, id);                                // 1.79.4: this photo's own place, if it was dragged
  SKIN_AVATAR = mode === 'avatar' ? { id: pk.av || anyId, flip: !!sk.flip, y: pos[1], size: sk.avatar_size, pos: sk.avatar_pos }
    : both ? { id: pk.av || skinAvatarFor(sk, route, id), flip: false, y: 30, size: sk.avatar_size, second: true, pos: sk.avatar_pos } : null;
  SKIN_SHOWN.bg = id; SKIN_SHOWN.av = SKIN_AVATAR ? SKIN_AVATAR.id : null;
  skinAvatar();
  skinAvStatusPaint(sk, mode, root.dataset.art);
  // 1.78.1 標題區背景: the picture behind the top of the page, fading out downwards; it scrolls away with the page and takes no room
  let ban = document.querySelector('.main > .skin-banner');
  const main = document.querySelector('.main');
  if (mode === 'banner' && main) {
    if (!ban) { ban = h('div', { class: 'skin-banner', 'aria-hidden': 'true' }, h('img', { alt: '', draggable: 'false', decoding: 'async' })); main.prepend(ban); }
    ban.classList.toggle('flip', !!sk.flip);
    for (const [k, v] of [['--art-size', sk.size], ['--art-op', sk.opacity / 100], ['--art-x', pos[0]], ['--art-y', pos[1]]]) ban.style.setProperty(k, v);
    const bi = ban.querySelector('img');
    if (bi.getAttribute('src') !== skinUrl(id)) bi.src = skinUrl(id);
  } else if (ban) ban.remove();
  if (mode === 'none' || mode === 'avatar' || mode === 'banner') { art.replaceChildren(); art.className = ''; }
  else {
    art.className = `place-${mode}${sk.flip ? ' flip' : ''}${sk.blur > 0 ? ' blurred' : ''}`;
    for (const [k, v] of [['--art-size', sk.size], ['--art-op', sk.opacity / 100], ['--art-blur', sk.blur], ['--art-x', pos[0]], ['--art-y', pos[1]], ['--art-free', `${free}px`],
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
      // 1.79.2 換頁不卡: the next page's picture is read and decoded aside, then put in at once (no blank, no decoding during the page change)
      if (img.getAttribute('src') !== skinUrl(id) && img.dataset.want !== id) {
        img.dataset.want = id;
        if (!img.getAttribute('src') || !img.decode) img.src = skinUrl(id);
        else {
          const next = new Image(); next.decoding = 'async'; next.src = skinUrl(id);
          next.decode().catch(() => {}).then(() => { if (img.dataset.want === id) img.src = skinUrl(id); });
        }
      }
      if (mode === 'background') { img.onload = () => { skinFadeEdges(img); skinMeasure(id, img); skinReadLevel(); }; skinFadeEdges(img); if (img.complete && img.naturalWidth) skinMeasure(id, img); } else skinFadeEdges(img, true);
      if (fill && fill.dataset.id !== id) { fill.dataset.id = id; skinSoft(id).then((u) => { if (fill.dataset.id === id) fill.src = u; }); }
    }
  }
  skinReadLevel(sk, root);
  // falling petals: only with the anime style, never when the system asks for less motion
  const wantPetals = anime && sk.petals && !skinCalm();
  let pet = document.getElementById('skin-petals');
  if (wantPetals && !pet && performance.now() < 3000) {        // 1.79.3: the petals start once the first page is up (opening comes first)
    clearTimeout(skinPetalsLater); skinPetalsLater = setTimeout(() => skinApply(), 3100 - performance.now());
  } else if (wantPetals && !pet) {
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
// 1.79.0: one <img> per picture for the whole session: the picture box is redrawn often (a filter, a tick, the default), and a new
// <img> for each of 100+ pictures made them all load again (the box went blank, its scroll jumped). The same element is moved instead.
const SKIN_IMGS = new Map();
const SKIN_NEW = [];                                         // 1.79.0: ids uploaded since the app was opened, newest first
// 1.79.3 小縮圖: the picture box shows a small copy (240 px) of each picture, made on this device and kept (Cache Storage "tallomi-thumb"), so a
// box of 140 photos neither decodes 140 full photos nor reads them again.
// 1.81.11 (asked 2026-12-12: 只要抓過一次縮圖就直接沿用，不用一直重複抓取，只有新上傳的需要): a picture is read over the network for its small copy
// at most once on a device.
//  * kept copies are read on their own lane (6 at a time, no network), so they never wait behind a download; only pictures that have no small
//    copy yet go to the network lane (2 at a time, with the time limit and the tries of 1.81.10);
//  * the small copy's address is kept for the whole session (SKIN_THUMB_URLS): every <img> of that picture — the box, 只勾這幾張, 整理分類,
//    a dialog opened again — gets it at once, without reading anything;
//  * a picture uploaded here has its small copy made from the file itself (skinThumbNow): nothing is downloaded for it;
//  * a tile that fails is not asked for again and again: after 3 reads it is left pale and a line above the box offers 重試;
//  * a kept copy is only made again when it really cannot be shown (twice in a row), never because a tile came into sight again;
//  * small copies of deleted pictures are cleared, and the phone is asked not to clear the kept ones (navigator.storage.persist).
const SKIN_THUMB = 'tallomi-thumb';
const SKIN_THUMB_OK = !!(window.createImageBitmap && window.caches);
const SKIN_THUMB_URLS = new Map(), SKIN_THUMB_JOBS = new Map(), SKIN_THUMB_FAILS = new Map(), SKIN_THUMB_ERRS = new Map(), SKIN_THUMB_BAD = new Set();
const SKIN_THUMB_STAT = { kept: 0, made: 0, net: 0 };                                          // (this session: read from the device / made / reads over the network)
let SKIN_THUMB_MS = 25000;                                                                   // (let: a test shortens it)
const SKIN_THUMB_TRIES = 3;
const skinLane = (max) => {
  let busy = 0; const wait = [];
  const pump = () => { while (busy < max && wait.length) { const w = wait.shift(); busy += 1; Promise.resolve().then(w.fn).then(w.ok, w.no).finally(() => { busy -= 1; pump(); }); } };
  return (fn) => new Promise((ok, no) => { wait.push({ fn, ok, no }); pump(); });
};
const skinThumbKeptLane = skinLane(6), skinThumbNetLane = skinLane(2);
const skinThumbKey = (id) => `/thumb/${id}`;
async function skinThumbKept(id) {                                                           // the small copy kept on this device, or null (never the network)
  const hit = await (await caches.open(SKIN_THUMB)).match(skinThumbKey(id));
  if (!hit) return null;
  const b = await hit.blob();
  return b.size ? b : null;
}
let skinThumbAsked = false;
async function skinThumbFrom(id, full) {                                                     // make the small copy from the picture itself and keep it
  const bm = await createImageBitmap(full, { resizeWidth: 240, resizeQuality: 'medium' });
  const cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height;
  cv.getContext('2d').drawImage(bm, 0, 0); if (bm.close) bm.close();
  const small = await new Promise((ok) => cv.toBlob(ok, 'image/webp', 0.82));
  if (!small || !small.size) return full;
  try { await (await caches.open(SKIN_THUMB)).put(skinThumbKey(id), new Response(small, { headers: { 'Content-Type': small.type } })); } catch { /* full: made again next time */ }
  SKIN_THUMB_STAT.made += 1;
  if (!skinThumbAsked && typeof isPhone === 'function' && isPhone()) {                         // (a phone clears what a site keeps when it runs short: ask it not to)
    skinThumbAsked = true;
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch { /* ignore */ }
  }
  return small;
}
async function skinThumbNet(id) {                                                            // read the picture (the network lane) and make its small copy
  for (let n = SKIN_THUMB_FAILS.get(id) || 0; n < SKIN_THUMB_TRIES; n = SKIN_THUMB_FAILS.get(id) || 0) {
    let full = null;
    try { SKIN_THUMB_STAT.net += 1; full = await skinThumbNetLane(() => skinBlob(id, SKIN_THUMB_MS)); } catch { full = null; }
    if (!full) {
      SKIN_THUMB_FAILS.set(id, n + 1);
      if (n + 1 < SKIN_THUMB_TRIES) await new Promise((ok) => setTimeout(ok, 1500 * (n + 1) * (n + 1)));      // (the lane is free while it waits)
      continue;
    }
    try { return await skinThumbFrom(id, full); } catch { return full; }                     // (a kind this browser cannot make small: the picture itself, read this once)
  }
  SKIN_THUMB_BAD.add(id); skinThumbBadPaint();
  throw new Error('這張圖片讀不到');
}
// the address of a picture's small copy: one job per picture however many tiles ask; again = the copy in use could not be shown
function skinThumbUrl(id, again) {
  if (!again && SKIN_THUMB_URLS.has(id)) return Promise.resolve(SKIN_THUMB_URLS.get(id));
  let job = SKIN_THUMB_JOBS.get(id);
  if (job) return job;
  job = (async () => {
    const old = SKIN_THUMB_URLS.get(id);
    let b = null;
    if (again) {
      SKIN_THUMB_URLS.delete(id);
      const n = (SKIN_THUMB_ERRS.get(id) || 0) + 1; SKIN_THUMB_ERRS.set(id, n);
      if (n >= 2) { try { await (await caches.open(SKIN_THUMB)).delete(skinThumbKey(id)); } catch { /* fine */ } }      // the kept copy itself is broken: made anew
      if (n > 2) { SKIN_THUMB_BAD.add(id); skinThumbBadPaint(); }
    }
    try { b = await skinThumbKeptLane(() => skinThumbKept(id)); if (b) SKIN_THUMB_STAT.kept += 1; } catch { b = null; }
    if (!b) {
      if (SKIN_THUMB_BAD.has(id)) throw new Error('這張圖片讀不到');
      b = await skinThumbNet(id);
    }
    const u = URL.createObjectURL(b);
    SKIN_THUMB_URLS.set(id, u);
    if (old) setTimeout(() => URL.revokeObjectURL(old), 4000);
    return u;
  })();
  SKIN_THUMB_JOBS.set(id, job);
  job.then(() => SKIN_THUMB_JOBS.delete(id), () => SKIN_THUMB_JOBS.delete(id));
  return job;
}
// a picture added on this device: its small copy from the file that was just uploaded (no download, now or later)
function skinDataBlob(dataUrl) {
  const [head, b64] = String(dataUrl).split(',', 2), type = (head.match(/^data:([^;]+)/) || [])[1] || 'image/png';
  const bin = atob(b64), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return new Blob([buf], { type });
}
async function skinThumbNow(id, dataUrl) {
  if (!SKIN_THUMB_OK || !id || !dataUrl || SKIN_THUMB_URLS.has(id) || SKIN_THUMB_JOBS.has(id)) return;
  const job = (async () => {
    const b = await skinThumbFrom(id, skinDataBlob(dataUrl));
    const u = URL.createObjectURL(b); SKIN_THUMB_URLS.set(id, u);
    return u;
  })();
  SKIN_THUMB_JOBS.set(id, job);
  try { await job; } catch { /* made the usual way when it is shown */ } finally { SKIN_THUMB_JOBS.delete(id); }
}
// small copies of pictures that are no longer in the book (once a session, while the list is the computer's own)
let skinThumbSwept = false;
async function skinThumbSweep(sk) {
  if (skinThumbSwept || !SKIN_THUMB_OK || !sk || !(sk.images || []).length || skinAway()) return;
  skinThumbSwept = true;
  try {
    const live = new Set(); sk.images.forEach((im) => { live.add(skinThumbKey(im.id)); if (im.poster) live.add(skinThumbKey(im.poster)); });
    const c = await caches.open(SKIN_THUMB);
    for (const req of await c.keys()) { const k = decodeURIComponent(new URL(req.url).pathname); if (k.startsWith('/thumb/') && !live.has(k)) await c.delete(req); }
  } catch { /* next time */ }
}
// 「有 N 張縮圖沒讀到 [重試]」 above the picture box (設定 → 角色圖片)
// 1.81.20 D (使用者 2026-12-13：圖片影片越來越多會越來越重): how much room the pictures and videos take, and the largest ones — tap the row to
// open or close the list; a name opens that picture. Asked once each time the settings page is drawn (the computer counts its files).
function skinMediaUsage() {
  const mb = (n) => (n < 104858 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`);
  const sum = h('summary', null, h('span', { 'aria-hidden': 'true' }, 'ⓘ'), '圖片和影片佔多少空間：計算中…');
  const list = h('ol', { class: 'skin-usage-list' }), lead = h('p', { class: 'hint skin-usage-lead' }, '最大的幾個（點名稱打開，可以刪掉不要的）：');
  const box = h('details', { class: 'hint-fold skin-usage', id: 'skin-usage' }, sum, lead, list);
  api('GET', '/api/media-usage').then((u) => {
    if (!u || !u.count) { box.hidden = true; return; }
    sum.replaceChildren(h('span', { 'aria-hidden': 'true' }, 'ⓘ'), `${u.count} 張圖片和影片共 ${mb(u.bytes)}（照片 ${mb(u.photo)}、影片和動圖 ${mb(u.motion)}）；帳本本身 ${mb(u.book)}`);
    list.replaceChildren(...u.largest.map((x) => h('li', null,
      h('button', { type: 'button', class: 'linkish', onclick: () => { const t = document.querySelector(`#skin-gallery .skin-thumb[data-id="${x.id}"] button.pick`); if (t) t.click(); else toast('這張不在目前的篩選裡'); } }, x.name || x.id),
      h('span', { class: 'num' }, ` ${mb(x.bytes)}`))));
  }, () => { box.hidden = true; });
  return box;
}
function skinThumbBadRow() {
  const row = h('p', { class: 'hint skin-thumb-bad', id: 'skin-thumb-bad', role: 'status', hidden: true });
  setTimeout(skinThumbBadPaint, 0);
  return row;
}
function skinThumbBadPaint() {
  const row = document.getElementById('skin-thumb-bad'); if (!row) return;
  const n = SKIN_THUMB_BAD.size;
  row.hidden = !n;
  if (n) row.replaceChildren(`有 ${n} 張縮圖沒讀到（網路太慢或電腦沒回應），先不再自動重抓。`, h('button', { type: 'button', class: 'btn sm', onclick: skinThumbRetry }, '重試'));
}
function skinThumbRetry() {
  const ids = [...SKIN_THUMB_BAD];
  SKIN_THUMB_BAD.clear(); ids.forEach((id) => { SKIN_THUMB_FAILS.delete(id); SKIN_THUMB_ERRS.delete(id); });
  skinThumbBadPaint();
  document.querySelectorAll('img.thumb-bad[data-id]').forEach((i) => skinThumbLoad(i));
  const want = new Set(ids); for (const i of SKIN_IMGS.values()) if (want.has(i.dataset.id) && !i.isConnected) skinThumbLoad(i);
  toast(`重新讀 ${ids.length} 張縮圖…`);
}
// give a tile its small copy: at once when this session already has it, else from the device, else (first time on this device) from the picture
function skinThumbLoad(i, again) {
  const id = i && i.dataset && i.dataset.id;
  if (!id || i.dataset.busy) return;
  const have = !again && SKIN_THUMB_URLS.get(id);
  if (have) { if (i.getAttribute('src') !== have) i.src = have; i.classList.remove('thumb-bad'); return; }
  if (!SKIN_THUMB_OK) { if (!i.getAttribute('src')) i.src = skinUrl(id); return; }
  i.dataset.busy = '1';
  skinThumbUrl(id, again).then((u) => { if (i.getAttribute('src') !== u) i.src = u; i.classList.remove('thumb-bad'); }, () => { i.classList.add('thumb-bad'); })
    .finally(() => { delete i.dataset.busy; });
}
const SKIN_THUMB_SEEN = typeof IntersectionObserver === 'function' && SKIN_THUMB_OK
  ? new IntersectionObserver((es) => es.forEach((e) => {
    const i = e.target;
    if (!e.isIntersecting || !i.isConnected || i.getAttribute('src') || i.classList.contains('thumb-bad')) return;      // (a pale one waits for 重試)
    skinThumbLoad(i);
  }), { rootMargin: '300px' }) : null;
function skinThumbGuard(img) {
  img.addEventListener('error', () => {                                                       // the copy in use could not be shown: from the device again, then made anew, then left
    const id = img.dataset.id, src = img.getAttribute('src');
    if (!id || !src || !src.startsWith('blob:')) return;
    if (SKIN_THUMB_URLS.get(id) && SKIN_THUMB_URLS.get(id) !== src) { img.src = SKIN_THUMB_URLS.get(id); return; }       // (another tile already has the new one)
    img.removeAttribute('src');
    skinThumbLoad(img, true);
  });
  const have = SKIN_THUMB_URLS.get(img.dataset.id);
  if (have) img.src = have;                                                                  // already read this session: no waiting, no reading
  else if (SKIN_THUMB_SEEN) SKIN_THUMB_SEEN.observe(img);
  else { img.loading = 'lazy'; img.src = skinUrl(img.dataset.id); }
}
// 1.81.19: kept per tile (owner = the picture's own id) as well as per picture: two videos made from the same file have the same still
// (the same poster id), and one <img> shared by two tiles moved to the second one, leaving the first tile empty (使用者 01:47 的截圖)
function skinThumbImg(id, owner) {
  const key = owner && owner !== id ? `${owner}|${id}` : id;
  let i = SKIN_IMGS.get(key);
  if (!i) {
    i = h('img', { alt: '', loading: 'lazy', decoding: 'async', draggable: 'false', 'data-id': id });      // (lazy: a tile far down the box is not decoded until it is near)
    // (1.79.3: the fingerprint is taken when the phone is idle: worked out for 140 pictures at once it froze the settings page for seconds)
    i.addEventListener('load', () => (window.requestIdleCallback || setTimeout)(() => skinPhashKeep(id, i), { timeout: 3000 }), { once: true });
    SKIN_IMGS.set(key, i);
    skinThumbGuard(i);
  }
  return i;
}

// 1.80.1 the grids of 只勾這幾張 and 整理分類: small copies (240 px, made once and kept, read only as they come into sight) instead of every
// picture at full size, each tile made once and kept while the dialog is open, and a tap changes only that tile. Before, every tap drew the
// whole grid again with all the full-size pictures: on a phone with ~200 pictures the screen stood still 1–8 s per tap (停住・開著對話框)
// and the page was ended for memory (被中斷). done() lets go of the small copies when the dialog closes.
function skinPickTiles(onTap, extra) {
  const tiles = new Map();
  const tile = (im) => {
    const key = `${im.id}|${im.group || ''}`;
    let b = tiles.get(key);
    if (!b) {
      const src = skinMotion(im) && im.poster ? im.poster : im.id;
      const img = h('img', { alt: '', decoding: 'async', draggable: 'false', 'data-id': src });
      skinThumbGuard(img);
      b = h('button', { type: 'button', class: 'skin-pick', title: im.name, 'aria-label': im.name, onclick: () => onTap(im, b) }, img,
        skinMotion(im) ? h('i', { class: 'skin-pick-play', 'aria-hidden': 'true' }, '▶') : null, h('span', null, im.name), extra ? extra(im) : null);
      tiles.set(key, b);
    }
    return b;
  };
  const done = () => tiles.forEach((b) => {                                                     // (the small copies stay for the session: the next dialog shows them at once)
    const i = b.querySelector('img');
    if (i && SKIN_THUMB_SEEN) SKIN_THUMB_SEEN.unobserve(i);
  });
  return { tile, done };
}

// 1.79.0 上傳前比對重複: a small "looks like" fingerprint of every picture: a difference hash (64 bits, 16 hex digits) and its average
// colour (6 hex digits; two photos laid out alike but in other colours are not the same picture). New uploads carry
// theirs into the book; for older pictures this device works it out as their thumbnails show and keeps it (pw_skin_ph).
const SKIN_PH = 'pw_skin_ph';
function skinPhashOf(src) {
  try {
    const c = document.createElement('canvas'); c.width = 9; c.height = 8;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, 9, 8);
    g.drawImage(src, 0, 0, 9, 8);
    const d = g.getImageData(0, 0, 9, 8).data;
    const lum = (x, y) => { const k = (y * 9 + x) * 4; return d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114; };
    let hex = '';
    for (let y = 0; y < 8; y++) {
      let nib = 0;
      for (let x = 0; x < 8; x++) { nib = (nib << 1) | (lum(x, y) > lum(x + 1, y) ? 1 : 0); if (x === 3 || x === 7) { hex += nib.toString(16); nib = 0; } }
    }
    const avg = [0, 1, 2].map((ch) => { let t = 0; for (let k = 0; k < 72; k++) t += d[k * 4 + ch]; return Math.round(t / 72); });
    return hex + avg.map((v) => v.toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}
function skinPhashKnown() { try { return JSON.parse(localStorage.getItem(SKIN_PH) || '{}') || {}; } catch { return {}; } }
function skinPhashKeep(id, img) {
  const sk = skinNow();
  if (sk && (sk.images || []).some((im) => im.id === id && im.ph)) return;
  const known = skinPhashKnown();
  if (known[id]) return;
  const ph = skinPhashOf(img);
  if (!ph) return;
  known[id] = ph;
  try { localStorage.setItem(SKIN_PH, JSON.stringify(known)); } catch { /* full: only the comparison is less complete */ }
}
function skinPhashDiff(a, b) {
  if (!a || !b || a.length !== 22 || b.length !== 22) return 99;
  for (let ch = 0; ch < 3; ch++) {                            // a clearly different average colour: another picture
    if (Math.abs(parseInt(a.substr(16 + ch * 2, 2), 16) - parseInt(b.substr(16 + ch * 2, 2), 16)) > 10) return 99;
  }
  let n = 0;
  for (let i = 0; i < 16; i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { n += x & 1; x >>= 1; } }
  return n;
}
// the same picture as one already in the book: its exact name (the book names a picture by its contents), or one that looks the same
async function skinDuplicateOf(sk, data, ph) {
  const imgs = (sk && sk.images) || [];
  try {
    if (window.crypto && crypto.subtle) {
      const bytes = Uint8Array.from(atob(data.split(',')[1]), (ch) => ch.charCodeAt(0));
      const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
      const same = imgs.find((im) => im.id.startsWith(hex + '.'));
      if (same) return { im: same, exact: true };
    }
  } catch { /* no exact check here: the look check below still runs */ }
  if (!ph) return null;
  const known = skinPhashKnown();
  let best = null;
  for (const im of imgs) {
    if (skinMotion(im)) continue;                            // (a video's "ph" is its file's fingerprint, not a look)
    const other = im.ph || known[im.id];
    if (!other) continue;
    const d = skinPhashDiff(ph, other);
    if (d <= 3 && (!best || d < best.d)) best = { im, d };
  }
  return best ? { im: best.im, exact: false } : null;
}

// ---- 1.79.1 頭像影片: made small on this phone or computer before it is sent ----
const skinDataUrl = (blob, type) => new Promise((ok, bad) => {
  const r = new FileReader();
  r.onload = () => ok(type ? String(r.result).replace(/^data:[^,]*,/, `data:${type};base64,`) : String(r.result));
  r.onerror = () => bad(new Error('檔案讀不出來'));
  r.readAsDataURL(blob);
});
// 1.79.1: which format to record into. Always MP4 (H.264), because an iPhone plays that: the phone's Safari and the computer's Chrome / Edge
// can make it. With sound: AAC, else Opus (both play on iPhones of iOS 17 and later); if neither, the video is kept without sound.
function skinVideoFormat(keepSound) {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return null;
  const ok = (t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } };
  if (keepSound) for (const t of ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,opus', 'video/mp4;codecs=avc1,opus']) if (ok(t)) return { type: t, audio: true };
  for (const t of ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4']) if (ok(t)) return { type: t, audio: false };
  return null;
}
const SKIN_NO_MP4 = '這個瀏覽器不能把影片轉成 iPhone 播得了的格式（MP4）。請用電腦的 Chrome 或 Edge（更新到最新版），或用手機上傳。';
const SKIN_NO_READ = '這台裝置讀不了這支影片。iPhone 拍的影片多半是 HEVC 格式，有些電腦的瀏覽器讀不了。可以：① 用手機上傳；'
  + '② 把影片傳到電腦時選「最相容」（iPhone 設定 → 照片 → 傳送到 Mac 或 PC → 自動），會轉成一般格式；③ 之後拍的影片用一般格式：iPhone 設定 → 相機 → 格式 → 最相容。';
// 1.79.2: the sound of a <video> goes into the recording through WebAudio. A media element can be connected only once, so the connection is
// kept on the element (a batch records every video with one element) and closed when that element is done with.
function skinAudioRig(v) {
  if (v.__skinAudio) { if (v.__skinAudio.actx.resume) v.__skinAudio.actx.resume().catch(() => {}); return v.__skinAudio; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const actx = new AC(), src = actx.createMediaElementSource(v), dest = actx.createMediaStreamDestination();
    src.connect(dest);                                        // (not to actx.destination: nothing comes out of the speaker)
    if (actx.resume) actx.resume().catch(() => {});
    v.__skinAudio = { actx, src, dest };
    return v.__skinAudio;
  } catch { return null; }
}
function skinAudioDone(v) { if (v && v.__skinAudio) { v.__skinAudio.actx.close().catch(() => {}); v.__skinAudio = null; } }
// 1.79.2: the screen stays on while videos are being made (a phone that dims and locks stops the video, and the recording with it)
function skinAwake() {
  let lock = null, off = false;
  const ask = () => { if (!off && navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').then((l) => { if (off) l.release().catch(() => {}); else lock = l; }).catch(() => {}); };
  const again = () => { if (document.visibilityState === 'visible' && (!lock || lock.released)) ask(); };
  ask(); document.addEventListener('visibilitychange', again);
  return () => { off = true; document.removeEventListener('visibilitychange', again); if (lock) lock.release().catch(() => {}); };
}
// 1.79.2: the same video file chosen again (today or on another day, on any device) is known before it is made small: a fingerprint of the
// file itself (its size, its beginning and its end), kept in the picture's "ph"; a made-small video is never byte-for-byte the same twice
async function skinVideoSourceId(file) {
  try {
    if (!(window.crypto && crypto.subtle)) return null;
    const K = 256 * 1024, head = await file.slice(0, K).arrayBuffer(), tail = await file.slice(Math.max(0, file.size - K)).arrayBuffer();
    const all = new Uint8Array(16 + head.byteLength + tail.byteLength);
    all.set(new TextEncoder().encode(String(file.size).padStart(16, '0')), 0); all.set(new Uint8Array(head), 16); all.set(new Uint8Array(tail), 16 + head.byteLength);
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', all))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 22);
  } catch { return null; }
}
const skinVideoKnown = (sk, src) => (src && ((sk && sk.images) || []).find((im) => im.kind === 'video' && im.ph === src)) || null;
// the dialog for one video: shows it, the square to keep (drag it, zoom in), the 10 seconds to use (when longer), keep the sound or not,
// then 轉成頭像影片
function skinVideoPrepare(file, opts = {}) {      // 1.79.2: opts.only = just choose the square and the start (for one video of a batch), nothing is made
  return new Promise((resolve) => {
    const gifIn = skinIsGif(file);                           // 1.79.8: a GIF is read here into a canvas that acts like the video
    const url = gifIn ? null : URL.createObjectURL(file);
    const v = gifIn ? skinGifClip(file) : h('video', { class: 'skv-crop-vid', src: url, playsinline: '', 'webkit-playsinline': '', muted: '', preload: 'auto', loop: '' });
    v.muted = true; v.playsInline = true;
    if (gifIn) v.bg = opts.bg || skinGifBgPick();
    // 1.79.9 透明的地方: shown only for a GIF with see-through parts
    const bgRow = h('div', { class: 'skv-gifbg', role: 'radiogroup', 'aria-label': '透明的地方', hidden: true }, h('span', null, '透明的地方'),
      ...SKIN_GIF_BGS.map(([k, label]) => h('label', { class: 'skv-gifbg-opt' }, h('input', { type: 'radio', name: 'skin-gif-bg', value: k, checked: gifIn && v.bg === k,
        onchange: () => { v.bg = k; lsSet('pw_gif_bg', k); } }), h('i', { class: `skv-gifbg-sw is-${k}`, 'aria-hidden': 'true' }), h('span', null, label))));
    // 1.79.1 裁切位置: the square shows what the avatar will be; drag the video inside it, zoom in with the slider
    // 1.79.1 裁切位置: the square shows what the avatar will be; drag the video inside it. 1.81.8: zoom 25–300 %, move anywhere, arrows, shared kit
    const crop = { u: 0.5, v: 0.5, z: 1, fill: 0, ...(opts.crop || {}) };
    const box = h('div', { class: 'skv-crop no-sheet-swipe', role: 'img', 'aria-label': '頭像的範圍：拖曳影片調整，臉放在中間' }, v, h('span', { class: 'skv-crop-ring', 'aria-hidden': 'true' }));
    const dimsOf = () => { const w = v.videoWidth, hh = v.videoHeight; return w && hh ? [w, hh] : null; };
    let avg = null;
    const place = () => {
      const d = dimsOf();
      if (!d) return;
      const [vw, vh] = d, B = box.clientWidth || 280, { side, sx, sy } = skinCropWin(vw, vh, crop), k = B / side;        // screen px per video px
      v.style.width = `${vw * k}px`; v.style.height = `${vh * k}px`;
      v.style.transform = `translate(${-sx * k}px, ${-sy * k}px)`;
      if (!avg && crop.fill === 0) avg = skinAvgOf(v);
      box.style.background = skinFillColor(crop.fill === 3 ? 2 : crop.fill, avg);
    };
    const kit = skinCropKit({ box, crop, dims: dimsOf, apply: place, name: 'skin-vid-zoom', fills: SKIN_CROP_FILLS.filter((f) => f[0] !== 3) });
    const info = h('p', { class: 'hint' }, gifIn ? '讀取動圖中…' : '讀取影片中…');
    const startIn = h('input', { type: 'range', name: 'skin-vid-start', min: 0, max: 0, step: 0.1, value: 0, 'aria-label': '從第幾秒開始' });
    const startOut = h('span', { class: 'muted' }, '從 0.0 秒開始');
    const startRow = h('label', { class: 'field', hidden: true }, h('span', null, '用哪 10 秒　', startOut), startIn);
    const sound = h('input', { type: 'checkbox', name: 'skin-vid-sound', checked: true });
    const prog = h('p', { class: 'hint skv-prep-prog', role: 'status' });
    const recHost = h('div', { class: 'skv-rec-host' });
    const fmtNote = h('p', { class: 'hint skv-prep-warn', hidden: true });
    const paintFmt = () => {
      const f = skinVideoFormat(sound.checked && !gifIn);
      fmtNote.hidden = !!(f && (f.audio || !sound.checked || gifIn));
      fmtNote.textContent = !f ? SKIN_NO_MP4 : '這個瀏覽器存不了聲音，影片會沒有聲音（用手機上傳就有）。';
    };
    sound.addEventListener('change', paintFmt);
    let len = 10, done = false, bg = false, finishBg = null;
    // 1.79.9 到背景繼續: the dialog goes away and the making goes on in a small box at the bottom (the video and the square being recorded
    // move there in one step, so they keep playing); the app can be used meanwhile, only not left
    const toBg = h('button', { type: 'button', class: 'btn', hidden: true, onclick: () => {
      bg = true; finishBg = skinToBackground({ media: [gifIn ? null : v, recHost], prog }); dlg.close();
    } }, '到背景繼續');
    // (a video recorded in a browser often says its length is "unknown" until it has been read to the end: ask for the end once)
    const knowLength = () => new Promise((ok) => {
      if (Number.isFinite(v.duration)) return ok();
      const back = () => { if (Number.isFinite(v.duration)) { v.removeEventListener('durationchange', back); v.currentTime = 0; ok(); } };
      v.addEventListener('durationchange', back);
      v.currentTime = 1e7;
      setTimeout(() => { v.removeEventListener('durationchange', back); ok(); }, 4000);
    });
    v.addEventListener('loadedmetadata', async () => {
      await knowLength();
      if (!v.videoWidth) { info.textContent = SKIN_NO_READ; return; }
      const d = Number.isFinite(v.duration) ? v.duration : 10;
      len = Math.min(10, d);
      startIn.max = String(Math.max(0, Math.floor((d - len) * 10) / 10));
      startRow.hidden = !(d > 10.05);
      if (opts.start) { startIn.value = String(Math.min(Number(startIn.max), opts.start)); startOut.textContent = `從 ${Number(startIn.value).toFixed(1)} 秒開始`; v.currentTime = Number(startIn.value); }
      if (gifIn) bgRow.hidden = !v.hasAlpha;
      info.textContent = `${d.toFixed(1)} 秒、${v.srcW || v.videoWidth}×${v.srcH || v.videoHeight}。拖曳影片把臉放在圈圈中間，可以縮小看到整個畫面、放大看臉；會縮成頭像大小（約 320 px）${d > 10.05 ? '；頭像最多 10 秒，選要從第幾秒開始' : ''}。`;
      place(); v.play().catch(() => {});
    });
    v.addEventListener('error', () => { info.textContent = gifIn ? '這個動圖讀不出來（檔案可能壞了），換一個試試。' : SKIN_NO_READ; });
    startIn.addEventListener('input', () => { v.currentTime = Number(startIn.value); startOut.textContent = `從 ${Number(startIn.value).toFixed(1)} 秒開始`; });
    paintFmt();
    const dlg = openDialog({
      title: `${gifIn ? '動圖轉頭像影片' : '頭像影片'}：${file.name}`,
      body: h('div', { class: 'rows skv-prep' }, box,
        kit.panel, info, startRow, gifIn ? bgRow : null,
        opts.only ? null : h('p', { class: 'hint skin-disclaimer' }, SKIN_DISCLAIMER_SHORT),
        opts.only || gifIn ? null : h('label', { class: 'row-inline' }, sound, h('span', null, '保留聲音（頭像本身一律無聲，只在點開放大看時播）')), opts.only ? null : fmtNote, h('div', { class: 'skv-rec-row' }, recHost, prog)),
      extraFoot: opts.only ? null : toBg,
      primary: opts.only ? { label: '好', run: async () => { done = true; resolve({ crop: { ...crop }, start: Number(startIn.value), bg: gifIn ? v.bg : undefined }); } } : { label: '轉成頭像影片', run: async () => {
        if (!skinVideoFormat(false)) throw new Error(SKIN_NO_MP4);
        if (!v.videoWidth) throw new Error(SKIN_NO_READ);
        v.pause(); v.loop = false; v.currentTime = Number(startIn.value);
        const awake = skinAwake();
        toBg.hidden = false;
        try {
          const r = await skinVideoEncode(v, Number(startIn.value), len, sound.checked && !gifIn, crop, (t) => { prog.textContent = `轉檔中 ${t.toFixed(1)}／${len.toFixed(1)} 秒…${bg ? '' : '（請停在這個畫面，或按「到背景繼續」）'}`; }, recHost);
          done = true; resolve(r);
          if (bg) { finishBg('轉好了，正在上傳'); tidy(); }
        } catch (err) {
          if (!bg) throw err;
          finishBg(`沒轉成：${err.message || err}`); tidy(); done = true; resolve(null);
        } finally { awake(); toBg.hidden = true; }
      } },
    });
    const tidy = () => { v.pause(); skinAudioDone(v); if (url) URL.revokeObjectURL(url); };
    dlg.addEventListener('close', () => { if (bg && !done) return; tidy(); if (!done) resolve(null); });
  });
}
// 1.79.9 到背景繼續: the small box at the bottom of the screen that shows what is being made (the playing video, the square being
// recorded, the progress) while the app is used; a batch can be stopped from it (what is done is kept). Returns finish(message).
function skinToBackground({ media, prog, stop }) {
  let el = document.getElementById('skin-conv');
  if (!el) {
    el = h('div', { class: 'skin-conv', id: 'skin-conv', role: 'status', 'aria-live': 'polite' }, h('div', { class: 'skin-conv-media' }), h('div', { class: 'skin-conv-txt' }),
      h('button', { type: 'button', class: 'btn sm ghost skin-conv-stop' }, '停止'));
    document.body.appendChild(el);
  }
  const box = el.querySelector('.skin-conv-media'), txt = el.querySelector('.skin-conv-txt'), st = el.querySelector('.skin-conv-stop');
  box.replaceChildren(...media.filter(Boolean)); txt.replaceChildren(prog);
  st.hidden = !stop; st.disabled = false; st.textContent = '停止';
  st.onclick = stop ? () => { stop(); st.disabled = true; st.textContent = '轉完這支就停'; } : null;
  el.classList.remove('is-done');
  return (msg) => {
    box.replaceChildren(); prog.textContent = msg; st.hidden = true; el.classList.add('is-done');
    setTimeout(() => { if (txt.firstChild === prog && el.classList.contains('is-done')) el.remove(); }, 4000);
  };
}
// 1.81.8 縮放與移動 (one kit for both editors, replaces the old zoom-only kit): the picture can be zoomed 25–300 % and moved anywhere (also off its
// edge). The two are separate: moving never changes the zoom, zooming never moves the centre (the centre is kept as a place in the whole picture,
// not as a share of what is left over, which is what used to make the two disturb each other). Every way — drag, two fingers, the wheel, the slider,
// － ＋, the typed percent, the four arrows — changes the same numbers. crop = { u, v, z, fill } (edited in place); apply() draws it.
// Returns { panel, refresh() }; dims() gives [w, h] of the picture once it is known.
function skinCropKit({ box, crop, dims, apply, name, fills }) {
  const home = { u: 0.5, v: 0.5, z: 1 };
  const slider = h('input', { type: 'range', name, min: SKIN_CROP_ZMIN * 100, max: SKIN_CROP_ZMAX * 100, step: 5, value: String(Math.round(crop.z * 100)), 'aria-label': '縮放' });
  const typed = h('input', { type: 'text', inputmode: 'numeric', maxlength: 3, class: 'skv-zoom-in', name: `${name}-pct`, 'aria-label': '縮放百分比', value: String(Math.round(crop.z * 100)) });
  const read = h('p', { class: 'hint skv-crop-read', role: 'status', 'aria-live': 'off' });
  const shown = () => {
    const d = dims();
    slider.value = String(Math.round(crop.z * 100));
    if (document.activeElement !== typed) typed.value = String(Math.round(crop.z * 100));
    const side = d ? Math.min(d[0], d[1]) / crop.z : 0;
    const dx = d ? Math.round(-(crop.u - 0.5) * d[0] / side * 100) : 0, dy = d ? Math.round(-(crop.v - 0.5) * d[1] / side * 100) : 0;
    const sg = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
    read.textContent = `縮放 ${Math.round(crop.z * 100)}%　水平 ${sg(dx)}　垂直 ${sg(dy)}（移動的距離，單位是圓框寬度的 %）`;
    fillBtns.forEach(([k, b]) => b.setAttribute('aria-pressed', String(crop.fill === k)));
  };
  const changed = () => { shown(); apply(); };
  const setZ = (p) => { const z = skinCropClamp(p / 100, SKIN_CROP_ZMIN, SKIN_CROP_ZMAX); if (Math.abs(z - crop.z) < 1e-6) return; crop.z = z; changed(); };
  const panBy = (fx, fy) => {                                  // the picture moves by fx, fy circle-widths (right, down)
    const d = dims(); if (!d) return;
    const side = Math.min(d[0], d[1]) / crop.z;
    crop.u = skinCropClamp(crop.u - fx * side / d[0], SKIN_CROP_UV[0], SKIN_CROP_UV[1]);
    crop.v = skinCropClamp(crop.v - fy * side / d[1], SKIN_CROP_UV[0], SKIN_CROP_UV[1]);
    changed();
  };
  slider.addEventListener('input', () => setZ(+slider.value));
  const commit = () => { const n = parseInt(typed.value, 10); if (Number.isFinite(n)) setZ(n); else shown(); typed.value = String(Math.round(crop.z * 100)); };
  typed.addEventListener('change', commit);
  typed.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
  const step = (t, d, label) => h('button', { type: 'button', class: 'btn sm ghost skv-zoom-step', 'aria-label': label, onclick: () => setZ(Math.round(crop.z * 100 / 5) * 5 + d) }, t);
  const zoomRow = h('div', { class: 'skv-zoom' }, h('span', null, '縮放'), step('－', -25, '縮小一點'), slider, step('＋', 25, '放大一點'), h('span', { class: 'skv-zoom-box' }, typed, h('span', { 'aria-hidden': 'true' }, '%')));
  // the four arrows: one tap = one small step, held = keeps going; the arrow is the way the PICTURE moves
  const arrow = (t, label, fx, fy) => {
    let wait = null, tick = null;
    const stop = () => { clearTimeout(wait); clearInterval(tick); wait = tick = null; };
    const b = h('button', { type: 'button', class: 'btn sm skv-arrow', 'aria-label': label, title: label });
    b.textContent = t;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); panBy(fx, fy); wait = setTimeout(() => { tick = setInterval(() => panBy(fx, fy), 60); }, 380); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
    b.addEventListener('click', (e) => { if (e.detail === 0) panBy(fx, fy); });                   // (the keyboard)
    return b;
  };
  const S = 0.04;
  const padRow = h('div', { class: 'skv-pad', role: 'group', 'aria-label': '上下左右移動' },
    arrow('←', '圖往左移', -S, 0), arrow('↑', '圖往上移', 0, -S), arrow('↓', '圖往下移', 0, S), arrow('→', '圖往右移', S, 0),
    h('button', { type: 'button', class: 'btn sm ghost skv-center', onclick: () => { crop.u = 0.5; crop.v = 0.5; changed(); } }, '置中'),
    h('button', { type: 'button', class: 'btn sm ghost skv-home', title: '縮放 100%、位置置中', onclick: () => { Object.assign(crop, home); changed(); } }, '還原預設'));
  const fillBtns = (fills || []).map(([k, label]) => [k, h('button', { type: 'button', class: 'btn sm ghost skv-fill', 'aria-pressed': 'false', onclick: () => { crop.fill = k; changed(); } }, label)]);
  const fillRow = fillBtns.length ? h('div', { class: 'skv-fills', role: 'group', 'aria-label': '圖片外的空白' }, h('span', null, '空白處'), ...fillBtns.map((x) => x[1])) : null;
  // the picture itself: one finger drags, two fingers zoom (the centre stays where it is), the wheel (a trackpad pinch too) zooms
  const fingers = new Map(); let drag = null, pinch = null;
  const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  const baseline = () => { const [p] = [...fingers.values()]; drag = p ? { x: p.x, y: p.y, u: crop.u, v: crop.v } : null; };
  box.addEventListener('wheel', (e) => { e.preventDefault(); setZ(crop.z * 100 * (e.deltaY < 0 ? 1.12 : 1 / 1.12)); }, { passive: false });
  box.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) { pinch = { d: gap(), z: crop.z }; drag = null; } else if (fingers.size === 1) baseline();
    try { box.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    e.preventDefault();
  });
  box.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && fingers.size === 2) { setZ(pinch.z * 100 * gap() / pinch.d); return; }
    if (!drag || fingers.size !== 1) return;
    const d = dims(); if (!d) return;
    const A = box.clientWidth || 260, side = Math.min(d[0], d[1]) / crop.z;
    crop.u = skinCropClamp(drag.u - (e.clientX - drag.x) / A * side / d[0], SKIN_CROP_UV[0], SKIN_CROP_UV[1]);
    crop.v = skinCropClamp(drag.v - (e.clientY - drag.y) / A * side / d[1], SKIN_CROP_UV[0], SKIN_CROP_UV[1]);
    changed();
  });
  const lift = (e) => { fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; if (fingers.size === 1) baseline(); else if (!fingers.size) drag = null; };
  box.addEventListener('pointerup', lift); box.addEventListener('pointercancel', lift);
  shown();
  return { panel: h('div', { class: 'skv-cropkit' }, zoomRow, padRow, read, fillRow), refresh: changed, shown };
}

// 1.79.2 一次轉很多支影片: one dialog for every video chosen. Each row shows what its avatar will be (the square, the circle that shows);
// 調整 opens the one-video dialog to move the square or choose the 10 seconds. One tap makes them all, one after another, with one <video>
// (a phone lets it play with sound because the first play is in the tap), and each is uploaded as soon as it is made, so stopping halfway
// keeps what is done. A video already in the book (the same file) is left out unless asked. upload(file, made, src) -> the new picture.
function skinVideoBatch(files, upload) {
  return new Promise((resolve) => {
    const out = { added: 0, failed: [], skipped: [] };
    const items = files.map((f) => ({ f, gif: skinIsGif(f), url: URL.createObjectURL(f), crop: { u: 0.5, v: 0.5, z: 1, fill: 0 }, start: 0, len: 10, dur: 0, ok: null, src: null, known: null, state: 'wait' }));
    const sound = h('input', { type: 'checkbox', name: 'skin-vid-sound', checked: true });
    const fmtNote = h('p', { class: 'hint skv-prep-warn', hidden: true });
    const paintFmt = () => { const f = skinVideoFormat(sound.checked); fmtNote.hidden = !!(f && (f.audio || !sound.checked)); fmtNote.textContent = !f ? SKIN_NO_MP4 : '這個瀏覽器存不了聲音，影片會沒有聲音（用手機上傳就有）。'; };
    sound.addEventListener('change', paintFmt);
    const list = h('div', { class: 'skv-batch-list' });
    const prog = h('p', { class: 'hint skv-prep-prog', role: 'status' });
    const work = h('video', { class: 'skv-batch-work', playsinline: '', 'webkit-playsinline': '', preload: 'auto', 'aria-hidden': 'true' });
    const recHost = h('div', { class: 'skv-rec-host' });
    work.playsInline = true;
    let running = false, stopped = false, stopAfter = false, dlg = null, bgMode = false, finishBg = null;
    const toBg = h('button', { type: 'button', class: 'btn', hidden: true, onclick: () => {
      bgMode = true; finishBg = skinToBackground({ media: [work, recHost], prog, stop: () => { stopAfter = true; } }); dlg.close();
    } }, '到背景繼續');
    const todo = () => items.filter((it) => it.ok && it.state !== 'gone' && (!it.known || it.force) && it.state !== 'done');
    const paintCount = () => { const n = todo().length; dlg.querySelector('button[type=submit]').textContent = n ? `全部轉成頭像影片（${n} 支）` : '全部轉成頭像影片'; };
    // the small square of one row: the frame at about half a second, cut the way the avatar will be
    const thumbOf = (it) => {
      const c = h('canvas', { class: 'skv-batch-thumb', width: 96, height: 96, 'aria-hidden': 'true' });
      it.canvas = c;
      return h('span', { class: 'skv-batch-sq' }, c, h('span', { class: 'skv-crop-ring' }));
    };
    const drawThumb = (it, vid) => {
      const vw = vid.videoWidth, vh = vid.videoHeight; if (!vw || !it.canvas) return;
      try { const cr = it.crop; if (!cr.avg && cr.fill === 0) cr.avg = skinAvgOf(vid); skinCropDraw(it.canvas.getContext('2d'), vid, vw, vh, cr, 96, cr.avg); } catch { /* not drawable */ }
    };
    const rowOf = (it) => {
      const st = h('span', { class: 'hint skv-batch-st' });
      const adj = h('button', { type: 'button', class: 'btn sm', 'aria-label': `調整「${it.f.name}」` }, '調整');
      const del = h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': `不要「${it.f.name}」` }, '✕');
      const again = h('button', { type: 'button', class: 'btn sm', hidden: true }, '照樣轉');
      const row = h('div', { class: 'skv-batch-row' }, thumbOf(it), h('div', { class: 'skv-batch-txt' }, h('b', null, it.f.name), st), h('div', { class: 'skv-batch-acts' }, again, adj, del));
      it.paint = () => {
        const txt = { wait: '讀取中…', bad: it.gif ? '這個動圖讀不出來。' : SKIN_NO_READ.split('。')[0] + '。', ready: `${it.dur.toFixed(1)} 秒${it.dur > 10.05 ? `（用 ${it.start.toFixed(1)}–${(it.start + it.len).toFixed(1)} 秒）` : ''}`,
          now: '轉檔中…', done: '已上傳 ✓', fail: `沒轉成：${it.err || ''}`, gone: '' }[it.state];
        st.textContent = it.known && !it.force && it.state === 'ready' ? `已經上傳過（「${it.known.name}」），會略過` : txt;
        row.classList.toggle('is-skip', !!(it.known && !it.force) || it.state === 'bad');
        row.classList.toggle('is-done', it.state === 'done');
        again.hidden = !(it.known && !it.force && it.state === 'ready') || running;
        adj.disabled = del.disabled = running || it.state !== 'ready' && it.state !== 'bad';
        if (it.state === 'gone') row.remove();
        if (dlg) paintCount();
      };
      again.onclick = () => { it.force = true; it.paint(); };
      del.onclick = () => { it.state = 'gone'; it.paint(); };
      adj.onclick = async () => {
        const r = await skinVideoPrepare(it.f, { only: true, crop: it.crop, start: it.start, bg: it.clip ? it.clip.bg : undefined });
        if (!r) return;
        it.crop = r.crop; it.start = r.start; if (it.clip && r.bg) it.clip.bg = r.bg; it.paint();
        if (it.clip) { it.clip.currentTime = it.start + Math.min(0.5, it.len / 3); drawThumb(it, it.clip); return; }
        const vid = h('video', { src: it.url, muted: '', playsinline: '', preload: 'auto' }); vid.muted = true;
        vid.addEventListener('loadeddata', () => { vid.currentTime = it.start + Math.min(0.5, it.len / 3); }, { once: true });
        vid.addEventListener('seeked', () => { drawThumb(it, vid); vid.removeAttribute('src'); vid.load(); }, { once: true });
      };
      return row;
    };
    items.forEach((it) => list.appendChild(rowOf(it)));
    // read them one at a time (length, size, a frame for the square) with one hidden video, and the file's fingerprint
    const probe = h('video', { muted: '', playsinline: '', preload: 'auto' }); probe.muted = true;
    const readGif = async (it) => {                           // 1.79.8: a GIF is read into its own canvas, which it is made from later
      try {
        const clip = skinGifClip(it.f); clip.bg = skinGifBgPick(); await clip.ready;
        it.clip = clip; it.dur = clip.duration; it.len = Math.min(10, it.dur);
        clip.currentTime = Math.min(0.5, it.len / 3); drawThumb(it, clip);
        it.ok = true; it.state = 'ready';
      } catch { it.ok = false; it.state = 'bad'; }
      it.paint();
    };
    const readOne = (it) => (it.gif ? readGif(it) : new Promise((ok) => {
      let over = false;
      const end = (good) => { if (over) return; over = true; it.ok = good; it.state = good ? 'ready' : 'bad'; it.paint(); ok(); };
      const timer = setTimeout(() => end(false), 15000);
      probe.onerror = () => { clearTimeout(timer); end(false); };
      probe.onloadedmetadata = async () => {
        if (!Number.isFinite(probe.duration)) { probe.currentTime = 1e7; await new Promise((k) => { probe.ondurationchange = () => Number.isFinite(probe.duration) && k(); setTimeout(k, 4000); }); }
        if (!probe.videoWidth) { clearTimeout(timer); return end(false); }
        it.dur = Number.isFinite(probe.duration) ? probe.duration : 10; it.len = Math.min(10, it.dur);
        probe.onseeked = () => { clearTimeout(timer); drawThumb(it, probe); end(true); };
        probe.currentTime = Math.min(0.5, it.len / 3);
      };
      probe.src = it.url;
    }));
    (async () => {
      for (const it of items) {
        if (it.state === 'gone') continue;
        it.src = await skinVideoSourceId(it.f); it.known = skinVideoKnown(skinNow(), it.src);
        await readOne(it);
      }
      probe.removeAttribute('src'); probe.load();
      const first = todo()[0];
      if (first && !first.gif && !running) work.src = first.url;                // ready for the tap
    })();
    const loadInto = (it) => new Promise((ok, bad) => {
      if (work.src === it.url && work.readyState >= 1 && work.videoWidth) return ok();
      const t = setTimeout(() => bad(new Error(SKIN_NO_READ)), 15000);
      work.onloadedmetadata = () => { clearTimeout(t); ok(); };
      work.onerror = () => { clearTimeout(t); bad(new Error(SKIN_NO_READ)); };
      work.src = it.url;
    });
    const seek = (t) => new Promise((ok) => { if (Math.abs(work.currentTime - t) < 0.01) return ok(); work.onseeked = () => ok(); work.currentTime = t; setTimeout(ok, 3000); });
    paintFmt();
    dlg = openDialog({
      title: `一次轉 ${files.length} 支頭像影片`, wide: true, extraFoot: toBg,
      body: h('div', { class: 'rows skv-batch' },
        h('p', { class: 'hint' }, '每支影片（動圖 GIF 也一樣）會裁成正方形、縮成頭像大小（約 320 px），超過 10 秒的用前 10 秒。圈圈是頭像看得到的地方；臉沒在中間的，按「調整」拖曳到中間。按下面的按鈕就一支接一支轉、轉好就上傳，請停在這個畫面（螢幕會保持亮著），或按「到背景繼續」先做別的。'),
        list, h('label', { class: 'row-inline' }, sound, h('span', null, '保留聲音（頭像本身一律無聲，只在點開放大看時播）')), h('p', { class: 'hint skin-disclaimer' }, SKIN_DISCLAIMER_SHORT), fmtNote, prog, h('div', { class: 'skv-batch-now' }, work, recHost)),
      cancelLabel: '關閉',
      primary: { label: '全部轉成頭像影片', run: async () => {
        if (!skinVideoFormat(false)) throw new Error(SKIN_NO_MP4);
        const queue = todo();
        if (!queue.length) throw new Error(items.some((it) => it.state === 'wait') ? '影片還在讀取，等一下再按' : '沒有要轉的影片');
        running = true; toBg.hidden = false; items.forEach((it) => it.paint()); dlg.querySelector('.skv-batch').classList.add('is-running');
        // (still inside the tap: the sound connection and a first play, so the phone lets this one element play every video with sound)
        if (sound.checked && skinVideoFormat(true) && skinVideoFormat(true).audio) skinAudioRig(work);
        work.muted = false; const blessed = work.play(); if (blessed && blessed.catch) blessed.catch(() => {});
        const awake = skinAwake();
        try {
          for (const [n, it] of queue.entries()) {
            if (stopped || stopAfter) break;                // (停止 in the small box: the one being made is finished and kept)
            it.state = 'now'; it.paint();
            let hidden = false; const seen = () => { if (document.hidden) hidden = true; };
            document.addEventListener('visibilitychange', seen);
            try {
              let made = null;
              for (let tryNo = 0; tryNo < 2 && !made; tryNo++) {
                if (it.gif) { it.clip.pause(); it.clip.currentTime = it.start; } else { await loadInto(it); work.pause(); await seek(it.start); }
                hidden = document.hidden;
                const r = await skinVideoEncode(it.gif ? it.clip : work, it.start, it.len, sound.checked && !it.gif, it.crop, (t) => { prog.textContent = `第 ${n + 1}／${queue.length} 支：轉檔中 ${t.toFixed(1)}／${it.len.toFixed(1)} 秒…${bgMode ? '' : '（請停在這個畫面，或按「到背景繼續」）'}`; }, recHost);
                // the page was left while it played (another app, the screen locked): the video stopped halfway; once back, it is made again
                if (hidden && r.dur < it.len - 0.3 && tryNo === 0 && !stopped) {
                  prog.textContent = `第 ${n + 1} 支轉到一半離開了這個畫面，回來後會重轉`;
                  if (document.hidden) await new Promise((k) => { const b = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', b); k(); } }; document.addEventListener('visibilitychange', b); });
                  continue;
                }
                made = r;
              }
              if (stopped) break;
              prog.textContent = `第 ${n + 1}／${queue.length} 支：上傳中…`;
              await upload(it.f, made, it.src);
              it.state = 'done'; out.added += 1;
            } catch (err) { it.state = 'fail'; it.err = err.message || String(err); out.failed.push(it.f.name); }
            finally { document.removeEventListener('visibilitychange', seen); it.paint(); }
          }
        } finally { awake(); running = false; toBg.hidden = true; work.pause(); items.forEach((it) => it.paint()); dlg.querySelector('.skv-batch').classList.remove('is-running'); }
        prog.textContent = `完成：上傳 ${out.added} 支${out.failed.length ? `，${out.failed.length} 支沒轉成${bgMode ? '' : '（看上面的說明）'}` : ''}${stopAfter ? '（按了停止）' : ''}`;
        if (bgMode) { finishBg(prog.textContent); tidy(); return undefined; }
        return out.failed.length ? false : undefined;          // (with a failure the dialog stays, so its reason can be read)
      } },
    });
    dlg.classList.add('skv-batch-dlg');
    paintCount();
    const tidy = () => {
      work.pause(); skinAudioDone(work); work.removeAttribute('src');
      items.forEach((it) => { URL.revokeObjectURL(it.url); if (it.clip) it.clip.pause(); });
      out.skipped = items.filter((it) => it.known && !it.force && it.state !== 'gone').map((it) => it.known.name);
      resolve(out);
    };
    dlg.addEventListener('close', () => { if (bgMode && running) return; stopped = true; tidy(); });
  });
}
// plays the chosen part once in real time and records it, square and small (320 px), with or without its sound. Started from the button
// itself, so a phone lets it play with sound (the sound goes only into the recording, never to the speaker).
// 1.79.2: the square being recorded is shown (host): some phones record nothing from a canvas that is not on the page. Each drawing is
// handed to the recording (requestFrame), and the result is played back here before it is sent: a video with no picture is made again
// without its sound (a phone's way of mixing the two can drop the picture), and if it still has none it is not sent.
async function skinVideoCheck(blob) {
  const u = URL.createObjectURL(blob), t = h('video', { muted: '', playsinline: '', preload: 'auto' }); t.muted = true; t.playsInline = true;
  try {
    return await new Promise((ok) => {
      const done = (good) => ok(good);
      t.onloadedmetadata = () => done(t.videoWidth > 0);
      t.onerror = () => done(false);
      setTimeout(() => done(t.videoWidth > 0), 8000);
      t.src = u;
    });
  } finally { t.removeAttribute('src'); t.load(); URL.revokeObjectURL(u); }
}
async function skinVideoEncode(v, start, len, keepSound, crop, onTick, host = null) {
  const made = await skinVideoRecord(v, start, len, keepSound, crop, onTick, host);
  if (await skinVideoCheck(made.blob)) return made.out();
  if (made.audio) {                                            // again, without the sound
    v.pause(); v.currentTime = start;
    await new Promise((k) => { v.onseeked = () => { v.onseeked = null; k(); }; setTimeout(k, 3000); });
    const again = await skinVideoRecord(v, start, len, false, crop, onTick, host);
    if (await skinVideoCheck(again.blob)) return again.out();
  }
  throw new Error('這台裝置轉出來的影片沒有畫面，所以沒有上傳。請再試一次，或改用電腦的 Chrome 或 Edge 上傳這支影片。');
}
function skinVideoRecord(v, start, len, keepSound, crop, onTick, host) {
  const vw = v.videoWidth, vh = v.videoHeight;
  if (!vw || !vh) throw new Error(SKIN_NO_READ);
  const N = 320, c = document.createElement('canvas'); c.width = N; c.height = N;
  c.className = 'skv-rec-out'; c.setAttribute('aria-hidden', 'true');
  if (!host) c.classList.add('is-floating');
  const g = c.getContext('2d');
  if (!c.captureStream) throw new Error(SKIN_NO_MP4);
  const cz = { u: 0.5, v: 0.5, z: 1, fill: 0, ...(crop || {}) };
  let avg = null;
  const stream = c.captureStream(30);
  const fmt = skinVideoFormat(keepSound);
  if (!fmt) throw new Error(SKIN_NO_MP4);
  let audio = false;
  if (fmt.audio) {
    const rig = skinAudioRig(v);
    const tr = rig && rig.dest.stream.getAudioTracks()[0];
    if (tr) { stream.addTrack(tr); audio = true; }
  }
  v.muted = !audio; v.loop = false;
  const mimeType = audio ? fmt.type : (skinVideoFormat(false) || fmt).type;
  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 700000, audioBitsPerSecond: 64000 });
  const vtrack = stream.getVideoTracks()[0];
  (host || document.body).appendChild(c);
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const draw = () => { if (!avg && cz.fill === 0) avg = skinAvgOf(v); skinCropDraw(g, v, vw, vh, cz, N, avg); if (vtrack && vtrack.requestFrame) { try { vtrack.requestFrame(); } catch { /* not needed here */ } } };
  const playing = v.play();                                   // (still inside the tap)
  return (async () => {
    try { await playing; } catch { v.muted = true; await v.play(); }
    let poster = null;
    const end = start + len;
    let last = v.currentTime;                                  // (the furthest the video got: its length when it stops)
    draw(); rec.start(200);
    await new Promise((ok) => {
      let over = false, moved = performance.now();
      const watchStill = () => {
        const ct = v.currentTime, now = performance.now();
        if (v.ended || ct < last - 0.2) return true;
        if (ct > last + 0.001) { last = ct; moved = now; return false; }
        return now - moved > 800 && ct > start + 0.2;
      };
      const watch = setInterval(() => { if (!over && watchStill()) finish(); }, 250);      // (a phone that stops sending frames calls tick no more)
      const finish = () => { if (!over) { over = true; clearInterval(watch); ok(); } };
      const tick = () => {
        if (over) return;
        draw();
        // 1.81.19: the video went back to its start (it loops) or has stood still for 0.8 s while playing (it ended, and this phone did not
        // say so: a 2-second video was recorded into a 10-second file) — the recording ends here
        if (watchStill()) return finish();
        if (!poster && v.currentTime >= start + Math.min(0.6, len / 3)) poster = c.toDataURL('image/jpeg', 0.85);
        onTick(Math.min(len, Math.max(0, v.currentTime - start)));
        if (v.currentTime >= end - 0.03 || v.ended) return finish();
        if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick); else requestAnimationFrame(tick);
      };
      tick();
      v.addEventListener('ended', finish, { once: true });
      setTimeout(finish, (len + 4) * 1000);                    // (a phone that stops drawing frames: the recording still ends)
    });
    const dur = Math.max(0.5, Math.min(len, Math.max(v.currentTime, last) - start));
    v.pause();
    await new Promise((ok) => { rec.onstop = ok; rec.stop(); });
    poster = poster || c.toDataURL('image/jpeg', 0.85);
    c.remove();
    const blob = new Blob(chunks, { type: 'video/mp4' });
    if (blob.size < 2000) throw new Error('縮小影片失敗，請再試一次（或換一台裝置上傳）');
    const out = async () => {
      const pc = document.createElement('canvas'); pc.width = 48; pc.height = 48;
      const pimg = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = poster; });
      if (pimg) pc.getContext('2d').drawImage(pimg, 0, 0, 48, 48);
      return { data: await skinDataUrl(blob, 'video/mp4'), poster, dur: Math.round(dur * 100) / 100, audio, color: pimg ? skinColorOf(pc) : null };
    };
    return { blob, audio, out };
  })().catch((e) => { c.remove(); throw e; });
}
// an animated GIF is kept as it is (it plays by itself); its first frame is its still picture
async function skinGifPrepare(file) {
  const data = await skinDataUrl(file, 'image/gif');
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('動圖讀不出來')); i.src = data; });
  const N = 320, side = Math.min(img.naturalWidth, img.naturalHeight) || 1;
  const c = document.createElement('canvas'); c.width = N; c.height = N;
  c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, N, N);
  return { data, poster: c.toDataURL('image/jpeg', 0.85), color: skinColorOf(c) };
}
// 1.79.8 動圖轉影片: an animated GIF is turned into a small avatar video like any other video (square, drag, zoom, 10 s at most), so a big
// GIF (a phone's GIFs are often 5–10 MB) can be used too, and it plays as smoothly as the videos. The GIF is read here, frame by frame
// (its own timing, its transparent parts on white), into a canvas that behaves like a <video> for the dialog and the recording.
function skinGifParse(b) {
  const sig = String.fromCharCode(b[0], b[1], b[2]);
  if (sig !== 'GIF' || b.length < 13) throw new Error('動圖讀不出來');
  const u16 = (p) => b[p] | (b[p + 1] << 8);
  const W = u16(6), H = u16(8), pk = b[10];
  let p = 13, gct = null;
  if (pk & 0x80) { const n = 3 << ((pk & 7) + 1); gct = b.subarray(p, p + n); p += n; }
  const frames = [];
  let gce = { disp: 0, trans: -1, delay: 0 };
  const blocks = () => { const parts = []; let n = 0; while (p < b.length) { const s = b[p++]; if (!s) break; parts.push(b.subarray(p, p + s)); n += s; p += s; } return { parts, n }; };
  while (p < b.length) {
    const t = b[p++];
    if (t === 0x3B) break;
    if (t === 0x21) {
      const label = b[p++];
      if (label === 0xF9 && b[p] >= 4) { const f = b[p + 1]; gce = { disp: (f >> 2) & 7, trans: f & 1 ? b[p + 4] : -1, delay: u16(p + 2) }; }
      blocks();
      continue;
    }
    if (t !== 0x2C) break;                                   // (anything else: the file ends here)
    const x = u16(p), y = u16(p + 2), w = u16(p + 4), h = u16(p + 6), f = b[p + 8]; p += 9;
    let pal = gct;
    if (f & 0x80) { const n = 3 << ((f & 7) + 1); pal = b.subarray(p, p + n); p += n; }
    const min = b[p++], { parts, n } = blocks();
    const data = new Uint8Array(n); let o = 0; for (const s of parts) { data.set(s, o); o += s.length; }
    // (a delay of 0 or 1 hundredth of a second is shown as 0.1 s by every browser)
    frames.push({ x, y, w, h, inter: !!(f & 0x40), pal, min, data, disp: gce.disp, trans: gce.trans, delay: (gce.delay <= 1 ? 10 : gce.delay) / 100 });
    gce = { disp: 0, trans: -1, delay: 0 };
  }
  if (!W || !H || !frames.length) throw new Error('動圖讀不出來');
  let t = 0; for (const fr of frames) { fr.at = t; t += fr.delay; }
  return { w: W, h: H, frames, dur: t };
}
function skinGifLzw(min, data, n) {
  const out = new Uint8Array(n), clear = 1 << min, eoi = clear + 1;
  const prefix = new Uint16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097);
  for (let i = 0; i < clear; i++) suffix[i] = i;
  let size = min + 1, next = eoi + 1, old = -1, first = 0, cur = 0, bits = 0, p = 0, o = 0;
  while (o < n) {
    while (bits < size) { if (p >= data.length) return out; cur |= data[p++] << bits; bits += 8; }
    const code = cur & ((1 << size) - 1); cur >>>= size; bits -= size;
    if (code === clear) { size = min + 1; next = eoi + 1; old = -1; continue; }
    if (code === eoi) break;
    if (old === -1) { if (code < clear) { out[o++] = code; old = first = code; } continue; }
    let top = 0, c = code;
    if (c >= next) { stack[top++] = first; c = old; }
    while (c >= clear && top < 4096) { stack[top++] = suffix[c]; c = prefix[c]; }
    first = c; stack[top++] = c;
    if (next < 4096) { prefix[next] = old; suffix[next] = first; next += 1; if (next === (1 << size) && size < 12) size += 1; }
    old = code;
    while (top && o < n) out[o++] = stack[--top];
  }
  return out;
}
// 1.79.9: a big GIF is read at most 640 px on its short side (each pixel of the smaller picture takes the GIF pixel under its centre), so
// the preview of a large phone GIF keeps up; the avatar is 320 px, so it stays sharp up to 2× zoom. Transparent parts: white, black or the
// app's own colour (SKIN_GIF_BGS), chosen in the dialog and remembered.
const SKIN_GIF_MAX = 640;
const SKIN_GIF_BGS = [['white', '白色'], ['black', '黑色'], ['theme', '介面色']];
const skinGifBgPick = () => { const v = lsGet('pw_gif_bg'); return SKIN_GIF_BGS.some(([k]) => k === v) ? v : 'white'; };
const skinGifBgColour = (k) => (k === 'black' ? '#000' : k === 'theme' ? (getComputedStyle(document.documentElement).getPropertyValue('--brass').trim() || '#C9A8E8') : '#fff');
function skinGifClip(file) {
  const c = document.createElement('canvas');
  c.className = 'skv-crop-vid skv-gif'; c.setAttribute('aria-hidden', 'true');
  let gif = null, buf = null, shown = -1, saved = null, now = 0, t0 = 0, playing = false, ended = false, raf = 0, bg = 'white';
  let OW = 0, OH = 0, sx = null, sy = null, alpha = false;                 // the working size, and for each of its columns / rows the GIF column / row
  const g = c.getContext('2d'), work = document.createElement('canvas'), wg = work.getContext('2d');
  const frameAt = (t) => { const fr = gif.frames; let i = 0; while (i + 1 < fr.length && fr[i + 1].at <= t + 1e-6) i += 1; return i; };
  const span = (map, from, n) => { let a = 0; while (a < map.length && map[a] < from) a += 1; let z = a; while (z < map.length && map[z] < from + n) z += 1; return [a, z]; };
  const put = (k) => {                                      // draws frame k onto the frames before it (each GIF frame is a patch)
    const fr = gif.frames[k], px = buf.data;
    if (fr.disp === 3) saved = new Uint8ClampedArray(px);
    const idx = skinGifLzw(fr.min, fr.data, fr.w * fr.h), pal = fr.pal;
    const line = new Int32Array(fr.h);                      // the row of the GIF frame -> where it is in the decoded data
    if (fr.inter) { let i = 0; for (const [st, step] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let r = st; r < fr.h; r += step) line[r] = i++; } else for (let r = 0; r < fr.h; r++) line[r] = r;
    const [x0, x1] = span(sx, fr.x, fr.w), [y0, y1] = span(sy, fr.y, fr.h);
    for (let ty = y0; ty < y1; ty++) {
      const base = line[sy[ty] - fr.y] * fr.w - fr.x;
      for (let tx = x0; tx < x1; tx++) {
        const v = idx[base + sx[tx]]; if (v === fr.trans || !pal || v * 3 + 2 >= pal.length) continue;
        const q = (ty * OW + tx) * 4; px[q] = pal[v * 3]; px[q + 1] = pal[v * 3 + 1]; px[q + 2] = pal[v * 3 + 2]; px[q + 3] = 255;
      }
    }
  };
  const undo = (k) => {                                     // what frame k leaves behind for the next one
    const fr = gif.frames[k], px = buf.data;
    if (fr.disp === 2) { const [x0, x1] = span(sx, fr.x, fr.w), [y0, y1] = span(sy, fr.y, fr.h); for (let y = y0; y < y1; y++) px.fill(0, (y * OW + x0) * 4, (y * OW + x1) * 4); }
    else if (fr.disp === 3 && saved) px.set(saved);
  };
  const paint = () => { wg.putImageData(buf, 0, 0); g.fillStyle = skinGifBgColour(bg); g.fillRect(0, 0, c.width, c.height); g.drawImage(work, 0, 0); };
  const show = (k) => {
    if (k === shown) return;
    if (k < shown || shown < 0) { buf.data.fill(0); shown = -1; saved = null; }
    for (let i = shown + 1; i <= k; i++) { if (i > 0) undo(i - 1); put(i); }
    shown = k;
    paint();
  };
  const clock = () => (playing ? Math.min(gif.dur, (performance.now() - t0) / 1000) : now);
  const loopOn = () => {
    raf = 0; if (!playing) return;
    let t = (performance.now() - t0) / 1000;
    if (t >= gif.dur) {
      if (c.loop) { t0 += gif.dur * 1000 * Math.floor(t / gif.dur); t = (performance.now() - t0) / 1000; }
      else { playing = false; ended = true; now = gif.dur; show(gif.frames.length - 1); c.dispatchEvent(new Event('ended')); return; }
    }
    show(frameAt(t));
    raf = requestAnimationFrame(loopOn);
  };
  Object.defineProperties(c, {
    videoWidth: { get: () => OW }, videoHeight: { get: () => OH },
    srcW: { get: () => (gif ? gif.w : 0) }, srcH: { get: () => (gif ? gif.h : 0) },
    hasAlpha: { get: () => alpha },                         // (the first picture has see-through parts, or a frame clears what it covered)
    bg: { get: () => bg, set: (k) => { bg = k; if (gif && shown >= 0) paint(); } },
    duration: { get: () => (gif ? gif.dur : NaN) }, ended: { get: () => ended }, paused: { get: () => !playing },
    readyState: { get: () => (gif ? 4 : 0) },
    currentTime: { get: () => (gif ? clock() : 0), set: (t) => {
      if (!gif) return; now = Math.max(0, Math.min(gif.dur, Number(t) || 0)); ended = false;
      if (playing) t0 = performance.now() - now * 1000;
      show(frameAt(now));
      setTimeout(() => c.dispatchEvent(new Event('seeked')), 0);
    } },
  });
  c.muted = true; c.loop = true; c.isGif = true;
  c.play = () => {
    if (!gif) return Promise.reject(new Error('動圖還沒讀好'));
    if (ended || now >= gif.dur) now = 0;
    ended = false;
    if (!playing) { playing = true; t0 = performance.now() - now * 1000; if (!raf) raf = requestAnimationFrame(loopOn); }
    return Promise.resolve();
  };
  c.pause = () => { if (playing) { now = clock(); playing = false; } if (raf) { cancelAnimationFrame(raf); raf = 0; } };
  c.load = () => {}; c.removeAttribute = () => {};
  c.ready = file.arrayBuffer().then((ab) => {
    gif = skinGifParse(new Uint8Array(ab));
    const k = Math.min(1, SKIN_GIF_MAX / Math.min(gif.w, gif.h));
    OW = Math.max(1, Math.round(gif.w * k)); OH = Math.max(1, Math.round(gif.h * k));
    sx = new Int32Array(OW); sy = new Int32Array(OH);
    for (let x = 0; x < OW; x++) sx[x] = Math.min(gif.w - 1, Math.floor((x + 0.5) * gif.w / OW));
    for (let y = 0; y < OH; y++) sy[y] = Math.min(gif.h - 1, Math.floor((y + 0.5) * gif.h / OH));
    c.width = work.width = OW; c.height = work.height = OH;
    buf = wg.createImageData(OW, OH);
    show(0);
    alpha = gif.frames.some((f) => f.disp === 2); for (let i = 3; !alpha && i < buf.data.length; i += 4) if (buf.data[i] === 0) alpha = true;
    c.dispatchEvent(new Event('loadedmetadata')); c.dispatchEvent(new Event('loadeddata'));
    return c;
  }).catch((e) => { c.dispatchEvent(new Event('error')); throw e; });
  c.ready.catch(() => {});
  return c;
}
const skinIsGif = (f) => f && (f.type === 'image/gif' || /\.gif$/i.test(f.name || ''));
// a video's or GIF's own page (from the picture box or the large view): see it, rename it, and its actions (設為頭像, 配色, 刪除)
function skinMotionEditor(im, { onSaved, actions } = {}) {
  const media = im.kind === 'video'
    ? h('video', { class: 'ske-motion', poster: skinUrl(im.poster), muted: '', loop: '', autoplay: '', playsinline: '', 'webkit-playsinline': '' })
    : h('img', { class: 'ske-motion', src: skinUrl(im.id), alt: '' });
  const badNote = h('p', { class: 'hint skv-prep-warn', hidden: true });
  if (media.tagName === 'VIDEO') {
    media.muted = true; media.playsInline = true;
    skinVideoSet(media, im.id, { play: true, bad: (why) => { badNote.hidden = false; badNote.textContent = `這支影片在這台裝置播不了（${why}）。建議刪掉，再重新上傳一次。`; } });
  }
  const name = h('input', { type: 'text', maxlength: 40, value: im.name, 'aria-label': '名稱' });
  const dlgRef = { close: () => dlg && dlg.close() };
  const dlg = openDialog({
    title: im.kind === 'video' ? '頭像影片' : '動圖',
    body: h('div', { class: 'rows ske-motion-box' }, media, badNote,
      h('p', { class: 'hint' }, im.kind === 'video' ? `${im.dur ? `${im.dur} 秒` : '影片'}${im.audio ? '，有聲音（只在放大看時播）' : '，無聲'}。頭像只用影片和動圖，背景維持照片。` : '動圖。頭像只用影片和動圖，背景維持照片。'),
      h('label', { class: 'field' }, h('span', null, '名稱'), name),
      actions ? h('div', { class: 'row-inline ske-acts' }, ...actions(dlgRef)) : null),
    primary: { label: '儲存', run: async () => {
      const r = await api('PUT', skinUrl(im.id), { name: name.value.trim() || im.name });
      toast('已儲存');
      if (onSaved) onSaved(r.skin);
    } },
  });
  dlg.classList.add('ske-dlg');
  dlg.addEventListener('close', () => { if (media.tagName === 'VIDEO') { media.pause(); media.removeAttribute('src'); media.load(); } });
  return dlg;
}

async function skinShrink(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const color = skinColorOf(c), ph = skinPhashOf(c);
  let data = c.toDataURL('image/webp', 0.9);
  if (!data.startsWith('data:image/webp')) {
    // browsers without WebP encoding (Safari on the iPhone): 1.78.6 — a photo becomes a JPEG (a 1600 px photo as PNG was several MB, slow
    // to send over the phone's connection and heavy in the phone's offline log); only a picture with see-through parts stays PNG
    data = skinHasAlpha(c, file) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9);
  }
  return { data, color, ph };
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
  // 1.79.0 看得到背景 ←→ 文字清楚: 自動 (each photo decides) or a fixed level
  const readRow = () => {
    const auto = typeof sk.read !== 'number';
    const out = h('span', { class: 'muted' }, auto ? '' : `${sk.read}%`);
    const slider = h('input', { type: 'range', min: 40, max: 100, value: auto ? Math.round(skinReadNow.p) : sk.read, name: 'skin-read', 'aria-label': '看得到背景到文字清楚', disabled: auto,
      oninput: (e) => { out.textContent = `${e.target.value}%`; save({ read: +e.target.value }); } });
    const box = h('div', { class: 'field skin-read', id: 'skin-read' },
      h('span', null, '背景和文字　', out),
      h('label', { class: 'row-inline' }, h('input', { type: 'checkbox', name: 'skin-read-auto', checked: auto, onchange: (e) => {
        const v = e.target.checked ? 'auto' : Math.round(skinReadNow.p);
        save({ read: v }, { now: true }); box.replaceWith(readRow());
      } }), h('span', null, '自動（每張背景照片自己決定，照片越花、越暗，卡片越不透明）')),
      h('div', { class: 'skin-read-scale' }, h('span', null, '看得到背景'), slider, h('span', null, '文字清楚')),
      h('span', { class: 'hint', id: 'skin-read-now' }, auto ? `自動：這張照片用 ${skinReadNow.p}%` : `固定 ${sk.read}%`),
      h('span', { class: 'hint' }, '用在「整頁背景」和經典風卡片：卡片和頁面下半部的淡淡底色會跟著調整，照片上半部（標題區）保持清楚。'));
    return box;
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
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,video/*', multiple: true, hidden: true, id: 'skin-file', onchange: async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    // 1.78.6: many photos at once from the phone — one after another, with 上傳中 3／10 on the button, one message at the end
    const btn = () => document.getElementById('skin-add');
    const label = (t) => { const b = btn(); if (b) { b.textContent = t; b.disabled = !!files.length && !t.startsWith('＋'); } };
    let added = 0, first = null, defaultBefore = sk.image; const newIds = [], same = [], alike = [];
    let alikeAll = null;                                     // 1.79.0: asked once for the whole batch
    // 1.79.8 動圖轉影片: where this browser can make MP4, a GIF goes the videos' way (made small here, any size); elsewhere it is kept as a GIF
    const canMp4 = !!skinVideoFormat(false) && !!HTMLCanvasElement.prototype.captureStream;
    const isVideo = (f) => /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm)$/i.test(f.name) || (canMp4 && skinIsGif(f));
    const addVideo = async (f, v, src) => {
      const r = await api('POST', '/api/skin/images', { name: f.name.replace(/\.[^.]+$/, ''), data: v.data, poster: v.poster, dur: v.dur, audio: v.audio, color: v.color, ph: src || undefined });
      if (skinAway()) { await skinKeepNow(r.image.id, v.data); await skinKeepNow(r.image.poster, v.poster); }
      skinThumbNow(r.image.poster, v.poster);                          // 1.81.11: the small copy from the file itself
      sk = { ...(S.st.prefs.skin || sk), images: r.skin.images }; S.st.prefs.skin = sk;     // (a video never becomes the default background;
      // 1.79.9: from the latest settings, as videos may be made in the background while something else is changed)
      added += 1; first = first || r.image.name; newIds.push(r.image.id); SKIN_NEW.unshift(r.image.id);
      return r.image;
    };
    // 1.79.2 一次轉很多支影片: two or more videos go to one dialog that makes them all with one tap
    const videos = files.filter(isVideo);
    if (videos.length >= 2) {
      label(`影片 ${videos.length} 支`);
      const b = await skinVideoBatch(videos, addVideo);
      sk = S.st.prefs.skin || sk;
      same.push(...b.skipped);
      if (b.failed.length) toast(`${b.failed.length} 支影片沒轉成：${b.failed.slice(0, 3).map((x) => `「${x}」`).join('')}${b.failed.length > 3 ? '…' : ''}`);
    }
    const rest = videos.length >= 2 ? files.filter((f) => !isVideo(f)) : files;
    for (const [n, f] of rest.entries()) {
      label(`上傳中 ${n + 1}／${rest.length}`);
      try {
        // 1.79.1 頭像影片: a video is made small here first (a short dialog: which 10 s, keep the sound); 1.79.8: a GIF too (kept as it is
        // only where this browser cannot make MP4)
        if (isVideo(f)) {
          const src = await skinVideoSourceId(f), known = skinVideoKnown(sk, src);           // 1.79.2: the same file again
          if (known && !(await confirmBox({ title: skinIsGif(f) ? '這個動圖已經轉過' : '這支影片已經上傳過', message: `「${f.name}」和圖片庫裡的「${known.name}」是同一${skinIsGif(f) ? '個檔案' : '支影片'}。還要再轉一次嗎？`, confirmLabel: '再轉一次', cancelLabel: '略過' }))) { same.push(known.name); continue; }
          const v = await skinVideoPrepare(f);
          if (!v) continue;
          label(`上傳中 ${n + 1}／${rest.length}`);
          await addVideo(f, v, src);
          continue;
        }
        if (f.type === 'image/gif') {
          if (f.size > 3 * 1024 * 1024) { toast(`「${f.name}」動圖太大（超過 3 MB），這個瀏覽器不能把它轉成影片。用手機，或電腦的 Chrome、Edge 上傳，就會自動轉成影片`); continue; }
          const g = await skinGifPrepare(f);
          const dupG = await skinDuplicateOf(sk, g.data, null);
          if (dupG && dupG.exact) { same.push(dupG.im.name); continue; }
          const r = await api('POST', '/api/skin/images', { name: f.name.replace(/\.[^.]+$/, ''), data: g.data, poster: g.poster, kind: 'gif', color: g.color });
          if (skinAway()) { await skinKeepNow(r.image.id, g.data); await skinKeepNow(r.image.poster, g.poster); }
          skinThumbNow(r.image.poster, g.poster);
          sk = { ...sk, images: r.skin.images }; S.st.prefs.skin = sk;
          added += 1; first = first || r.image.name; newIds.push(r.image.id); SKIN_NEW.unshift(r.image.id);
          continue;
        }
        const { data, color, ph } = await skinShrink(f);
        // 1.79.0 上傳前比對重複, on this phone, before anything is sent: the very same picture is skipped; one that only looks the same is asked
        const dup = await skinDuplicateOf(sk, data, ph);
        if (dup && dup.exact) { same.push(dup.im.name); continue; }
        if (dup) {
          if (alikeAll === null) {
            alikeAll = await confirmBox({ title: '有照片看起來和已經有的一樣', message: `「${f.name}」看起來和圖片庫裡的「${dup.im.name}」一樣。這一批裡這樣的照片要照樣上傳嗎？（選「略過」就不上傳，省時間也省空間）`,
              confirmLabel: '照樣上傳', cancelLabel: '略過' });
          }
          if (!alikeAll) { alike.push(dup.im.name); continue; }
        }
        const r = await api('POST', '/api/skin/images', { name: f.name.replace(/\.[^.]+$/, ''), data, color, ph: ph || undefined });
        if (skinAway()) await skinKeepNow(r.image.id, data);                                          // (offline: shows at once)
        skinThumbNow(r.image.id, data);
        sk = { ...sk, images: r.skin.images, image: sk.image || r.image.id };
        if (!r.skin.image) sk.image = r.image.id;
        S.st.prefs.skin = sk;
        added += 1; first = first || r.image.name; newIds.push(r.image.id);
        SKIN_NEW.unshift(r.image.id);                          // 1.79.0: 剛上傳的 come first, marked 新 (until the app is opened again)
      } catch (err) { fail(err); }
    }
    label('＋ 上傳圖片');
    if (newIds.length && galState.g && galState.g !== NOGROUP) {                   // 1.78.7: uploaded while a 分類 is shown: they go in it
      try { const r = await api('PUT', '/api/skin/groups', { ids: newIds, group: galState.g }); sk = { ...sk, images: r.skin.images }; S.st.prefs.skin = sk; } catch (err) { fail(err); }
    }
    if (sk.image && sk.image !== defaultBefore) { try { await api('PUT', '/api/settings', { skin: { image: sk.image } }); } catch (err) { fail(err); } }
    const skipped = same.length + alike.length;
    if (added || skipped) toast([added ? (added === 1 ? `已加入「${first}」` : `已加入 ${added} 張圖片`) : '',
      skipped ? `略過 ${skipped} 張已經有的（${[...same, ...alike].slice(0, 3).map((x) => `「${x}」`).join('')}${skipped > 3 ? '…' : ''}）` : ''].filter(Boolean).join('；'));
    skinApply(sk); repaint();
    if (added) { const g = document.getElementById('skin-gallery'); if (g) g.scrollTop = 0; }    // the new ones are first: in sight
  } });
  const pool = (key, id, on) => {
    const skip = new Set(sk[key] || []);
    if (on) skip.delete(id); else skip.add(id);
    sk = { ...sk, [key]: [...skip] }; S.st.prefs.skin = sk;
    save({ [key]: sk[key] }, { now: true });
    paintPin(); paintPoolBar();                                   // 1.80.2: the counts above the gallery follow a ticked box (they stood still)
    const t = galTiles.get(id);                                   // (the box shows it already: its tile's mark is brought up to date, not made again)
    if (t) { const a = JSON.parse(t.sig); a[key === 'skip_bg' ? 7 : 9] = !on; t.sig = JSON.stringify(a); }
  };
  // 1.78.5 輪播清單的批次勾選: 全選／全不選／只勾這幾張…, for the background and (with 標題旁也放頭像) the avatar
  const poolBar = h('div', { class: 'skin-poolbar', id: 'skin-poolbar' });
  const setSkip = (key, list, more = {}) => { save({ [key]: list, ...more }, { now: true }); paintGallery(); };
  // 1.81.19: a tile's 頭像 box: a video or GIF (or any picture in a book without them) is left out with skip_avatar; a photo in a book with
  // videos is put in by hand with avatar_add
  const avatarPool = (im, on) => {
    const hasMotion = (sk.images || []).some(skinMotion);
    if (!hasMotion || skinMotion(im)) return pool('skip_avatar', im.id, on);
    const add = new Set(sk.avatar_add || []), skip = new Set(sk.skip_avatar || []);
    if (on) { add.add(im.id); skip.delete(im.id); } else add.delete(im.id);
    sk = { ...sk, avatar_add: [...add], skip_avatar: [...skip] }; S.st.prefs.skin = sk;
    save({ avatar_add: sk.avatar_add, skip_avatar: sk.skip_avatar }, { now: true });
    paintPin(); paintPoolBar();
    const t = galTiles.get(im.id);
    if (t) { const a = JSON.parse(t.sig); a[9] = !on; t.sig = JSON.stringify(a); }
  };
  // 1.80.1: a background is always a photo (a video or a GIF is only ever an avatar), so the background's list shows and counts the photos
  // only — with 影片／動圖 in it, 「照片」 then 全選這裡的 looked like it did nothing (the owner's recording); 只選這裡的 keeps exactly what is shown
  const poolOf = (key) => (key === 'skip_bg' ? (sk.images || []).filter((im) => !skinMotion(im)) : (sk.images || []));
  const pickDialog = (key) => {
    const imgs = skinByName(poolOf(key)), st = { q: '', g: '', k: key === 'skip_bg' ? 'photo' : '' };      // 1.78.7: with the search box and the 分類 chips
    const on = new Set(imgs.filter((im) => (key === 'skip_avatar' ? skinAvatarIn(sk, im) : !(sk[key] || []).includes(im.id))).map((im) => im.id));
    const grid = h('div', { class: 'skin-pickgrid' });
    const info = h('span', { class: 'hint' });
    const shown = () => imgs.filter((im) => fits(im, st));
    const count = () => { info.textContent = `已勾 ${on.size} / ${imgs.length} 張${on.size === 0 ? '（一張都不勾 = 全部參與）' : ''}`; };
    const tiles = skinPickTiles((im, b) => { if (on.has(im.id)) on.delete(im.id); else on.add(im.id); b.setAttribute('aria-pressed', String(on.has(im.id))); count(); });
    const paint = () => {
      bar.paint(); count();
      grid.replaceChildren(...shown().map((im) => { const b = tiles.tile(im); b.setAttribute('aria-pressed', String(on.has(im.id))); return b; }));
    };
    const bar = filterBar(st, () => paint());
    if (key === 'skip_bg') bar.el.querySelector('.skin-kinds').remove();             // (photos only: no 全部／照片／影片 tabs)
    paint();
    const dlg = openDialog({ title: key === 'skip_bg' ? '背景輪播：只勾這幾張' : '頭像輪播：只勾這幾張', wide: true,
      body: h('div', { class: 'skin-pickbox' }, bar.el,
        key === 'skip_bg' && imgs.length < (sk.images || []).length ? h('p', { class: 'hint skin-pick-note' }, `背景只用照片，所以這裡只列 ${imgs.length} 張照片（影片和動圖只當頭像）。`) : null,
        h('div', { class: 'row-inline skin-pick-acts' }, h('button', { type: 'button', class: 'btn sm', onclick: () => { shown().forEach((im) => on.add(im.id)); paint(); } }, '全選這裡的'),
          h('button', { type: 'button', class: 'btn sm', onclick: () => { shown().forEach((im) => on.delete(im.id)); paint(); } }, '全不選這裡的'),
          h('button', { type: 'button', class: 'btn sm primary', onclick: () => { on.clear(); shown().forEach((im) => on.add(im.id)); paint(); } }, '只選這裡的'), info),
        grid, h('span', { class: 'hint' }, '點照片切換要不要參與「每天隨機換」和「每頁不同」。「只選這裡的」= 只留現在看到的（例如先點「影片／動圖」再按，頭像就只輪播影片）。')),
      primary: { label: '套用', run: () => {
        // (the background list keeps what it said about videos before: they are not in this list, so they are left as they were)
        const keepOut = key === 'skip_bg' ? (sk[key] || []).filter((id) => !imgs.some((im) => im.id === id)) : [];
        setSkip(key, [...keepOut, ...imgs.filter((im) => !on.has(im.id)).map((im) => im.id)],
          key === 'skip_avatar' ? { avatar_add: imgs.filter((im) => !skinMotion(im) && on.has(im.id)).map((im) => im.id) } : {});      // (1.81.19: photos ticked here are added by hand)
      } } });
    dlg.classList.add('skin-pickdlg');
    dlg.addEventListener('close', () => tiles.done());
  };
  const paintPoolBar = () => {
    paintPin();                                               // (which pictures take part decides the 「只有 1 張」 note)
    if ((sk.images || []).length < 2) { poolBar.replaceChildren(); return; }
    const keys = [['skip_bg', '背景輪播'], ...(sk.avatar_too ? [['skip_avatar', '頭像輪播']] : [])];
    poolBar.replaceChildren(...keys.map(([key, label]) => {
      const imgs = poolOf(key);                                     // 1.80.1: the background counts its photos only
      const av = key === 'skip_avatar', motion = av && imgs.some(skinMotion);
      const n = av ? imgs.filter((im) => skinAvatarIn(sk, im)).length : imgs.length - (sk[key] || []).filter((id) => imgs.some((im) => im.id === id)).length;
      const nm = motion ? imgs.filter((im) => skinMotion(im) && skinAvatarIn(sk, im)).length : 0;
      return h('div', { class: 'row-inline skin-poolrow' }, h('span', null, `${label}：${n === 0 ? (motion ? '全部影片和動圖（一張都不勾）' : '全部（一張都不勾）') : `${n} / ${imgs.length} 張`}${motion && n ? `（影片和動圖 ${nm}、手動加的照片 ${n - nm}）` : ''}`),
        h('button', { type: 'button', class: 'btn sm ghost', onclick: () => setSkip(key, [], av ? { avatar_add: imgs.filter((im) => !skinMotion(im)).map((im) => im.id) } : {}) }, '全選'),
        h('button', { type: 'button', class: 'btn sm ghost', onclick: () => setSkip(key, imgs.map((im) => im.id), av ? { avatar_add: [] } : {}) }, '全不選'),
        motion ? h('button', { type: 'button', class: 'btn sm ghost', title: '頭像只輪播影片和動圖（預設）', onclick: () => setSkip(key, [], { avatar_add: [] }) }, '只放影片') : null,
        h('button', { type: 'button', class: 'btn sm', onclick: () => pickDialog(key) }, '只勾這幾張…'));
    }));
  };
  // 1.78.7: many pictures — find them by name and sort them into 分類 (a folder-like group per picture; one picture, one group)
  const NOGROUP = '\u0000none';
  const groupCounts = () => { const m = new Map(); for (const im of sk.images || []) { const g = im.group || ''; m.set(g, (m.get(g) || 0) + 1); } return m; };
  const groupNames = () => [...groupCounts().keys()].filter(Boolean).sort((a, b) => SKIN_NAME_ORDER.compare(a, b));
  const fits = (im, st) => (!st.q || String(im.name || '').toLowerCase().includes(st.q.toLowerCase()))
    && (!st.g || (st.g === NOGROUP ? !im.group : im.group === st.g))
    && (!st.k || (st.k === 'motion') === skinMotion(im));         // 1.79.1 兩大類: 照片 / 影片／動圖
  // the search box and the 分類 chips; `st` = { q, g }, `changed()` repaints whatever they filter
  const filterBar = (st, changed, extra) => {
    const q = h('input', { type: 'text', inputmode: 'search', enterkeyhint: 'search', class: 'skin-q', placeholder: '搜尋名稱', 'aria-label': '用名稱搜尋圖片', value: st.q, autocomplete: 'off',
      oninput: (e) => { st.q = e.target.value.trim(); changed(); } });
    const chips = h('div', { class: 'skin-groups', role: 'group', 'aria-label': '分類' });
    // 1.79.1 兩大類: 全部 / 照片 / 影片／動圖 (shown once there is a video or a GIF)
    const kinds = h('div', { class: 'skin-kinds', role: 'group', 'aria-label': '照片或影片' });
    const paintKinds = () => {
      const all = sk.images || [], mo = all.filter(skinMotion).length;
      if (!mo && st.k === 'motion') st.k = '';
      kinds.hidden = !mo;
      const tab = (k, label, n) => h('button', { type: 'button', class: 'skin-kind', 'aria-pressed': String((st.k || '') === k), onclick: () => { st.k = k; changed(); } }, label, h('small', null, String(n)));
      kinds.replaceChildren(tab('', '全部', all.length), tab('photo', '照片', all.length - mo), tab('motion', '影片／動圖', mo));
    };
    const paint = () => {
      paintKinds();
      const m = groupCounts(), names = groupNames(), none = m.get('') || 0;
      if (st.g && st.g !== NOGROUP && !names.includes(st.g)) st.g = '';
      const chip = (g, label, n) => h('button', { type: 'button', class: 'skin-gchip', 'aria-pressed': String(st.g === g), onclick: () => { st.g = g; changed(); } }, label, h('small', null, String(n)));
      chips.replaceChildren(...(names.length ? [chip('', '全部', (sk.images || []).length), ...names.map((g) => chip(g, g, m.get(g))), ...(none ? [chip(NOGROUP, '未分類', none)] : [])] : []), ...(extra ? [extra()] : []));
    };
    paint();
    return { el: h('div', { class: 'skin-filter' }, kinds, q, chips), paint };
  };
  const galState = { q: '', g: (() => { try { return localStorage.getItem('pw_skin_group') || ''; } catch { return ''; } })(), k: '' };
  const galBar = filterBar(galState, () => { try { localStorage.setItem('pw_skin_group', galState.g); } catch { /* not kept */ } paintGallery(); },
    () => h('button', { type: 'button', class: 'btn sm', id: 'skin-group-edit', onclick: () => groupDialog() }, '整理分類…'));
  // 整理分類: tick pictures, then put them in a 分類 (a new name or one that exists) or take them out of theirs
  const groupDialog = () => {
    const st = { q: galState.q, g: galState.g, k: galState.k }, on = new Set();
    const grid = h('div', { class: 'skin-pickgrid' }), info = h('span', { class: 'hint' });
    const name = h('input', { type: 'text', maxlength: 20, placeholder: '分類名稱，例如 舞台、日常', 'aria-label': '分類名稱', list: 'skin-group-names', value: st.g && st.g !== NOGROUP ? st.g : '' });
    const names = h('datalist', { id: 'skin-group-names' }, groupNames().map((g) => h('option', { value: g })));
    // 1.79.2: the name box comes first, with the groups already made as buttons to tap (it sat under the pictures: on a phone with many pictures it
    // was hidden behind the buttons, and 放進分類 with no name showed its message below the screen, so the tap seemed to do nothing)
    const nameMsg = h('span', { class: 'neg skin-gname-msg', role: 'alert' });
    const quick = h('div', { class: 'skin-gquick' }, groupNames().slice(0, 12).map((g) => h('button', { type: 'button', class: 'btn sm', onclick: () => { name.value = g; nameMsg.textContent = ''; } }, g)));
    name.addEventListener('input', () => { nameMsg.textContent = ''; });
    const shown = () => skinByName(sk.images).filter((im) => fits(im, st));
    let listed = 0;
    const count = () => { info.textContent = `已勾 ${on.size} 張（這裡顯示 ${listed} 張）`; };
    const tiles = skinPickTiles((im, b) => { if (on.has(im.id)) on.delete(im.id); else on.add(im.id); b.setAttribute('aria-pressed', String(on.has(im.id))); count(); },
      (im) => (im.group ? h('em', { class: 'skin-gtag' }, im.group) : null));
    const paint = () => {
      bar.paint();
      const list = shown(); listed = list.length; count();
      grid.replaceChildren(...list.map((im) => { const b = tiles.tile(im); b.setAttribute('aria-pressed', String(on.has(im.id))); return b; }));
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
      body: h('div', { class: 'skin-pickbox' },
        h('label', { class: 'field skin-gname' }, h('span', null, '放進哪個分類'), name, names), quick.childElementCount ? quick : null, nameMsg, bar.el,
        h('div', { class: 'row-inline' }, h('button', { type: 'button', class: 'btn sm', onclick: () => { shown().forEach((im) => on.add(im.id)); paint(); } }, '全選這裡的'),
          h('button', { type: 'button', class: 'btn sm', onclick: () => { on.clear(); paint(); } }, '全不選'), info),
        grid,
        h('span', { class: 'hint' }, '點照片選起來，填上面的分類名稱（可以點已有的，或打新的）按「放進分類」。一張圖片只屬於一個分類；分類沒有圖片了就會消失。')),
      extraFoot: h('button', { type: 'button', class: 'btn ghost', onclick: async () => { try { await apply(''); dlg.close(); } catch (e) { fail(e); } } }, '移出分類'),
      primary: { label: '放進分類', run: async () => {
        const g = name.value.trim();
        if (!g) { nameMsg.textContent = '請先在上面填分類名稱（或點一個已有的分類）'; name.scrollIntoView({ block: 'nearest' }); name.focus(); return false; }
        await apply(g);
      } } });
    dlg.classList.add('skin-pickdlg');
    dlg.addEventListener('close', () => tiles.done());
  };
  // 1.78.3: any number of pictures, in a box of their own that scrolls, so the page keeps its size. 1.78.9: the add button comes last (asked:
  // after looking through the pictures it is right there, no scrolling back to the top of the box to add more)
  const count = h('span', { class: 'hint', id: 'skin-count' });
  const galShown = () => {
    const all = skinByName(sk.images).filter((im) => fits(im, galState));
    const fresh = SKIN_NEW.map((id) => all.find((im) => im.id === id)).filter(Boolean);
    return [...fresh, ...all.filter((im) => !SKIN_NEW.includes(im.id))];
  };
  // 1.79.0: tap a picture to edit it; 設為預設, 配色 and 刪除 are in the editor (the thumbnails keep only the name and the two ticks)
  const openEdit = (im) => (skinMotion(im) ? skinMotionEditor : skinEditor)(im, {
    onSaved: (skin) => { sk = { ...sk, ...skin }; S.st.prefs.skin = sk; skinApply(sk); repaint(); },
    actions: (dlg) => [
      skinMotion(im) ? h('button', { type: 'button', class: 'btn sm', disabled: !!(sk.avatar_today && sk.avatar_today.day === skinDayKey() && sk.avatar_today.all === im.id), onclick: (e) => {       // 1.79.1: videos are for the avatar
        save(skinAvatarTodayPatch(sk, null, im.id), { now: true }); paintGallery();               // 1.79.3: today only, every page; tomorrow the daily draw again
        e.currentTarget.disabled = true; e.currentTarget.textContent = '★ 今天的頭像';
        toast(`今天的頭像改用「${im.name}」，明天照常每天隨機${sk.avatar_too || ['avatar'].includes(sk.place) ? '' : '（「背景之外，標題旁也放頭像」打開時才看得到）'}`);
      } }, sk.avatar_today && sk.avatar_today.day === skinDayKey() && sk.avatar_today.all === im.id ? '★ 今天的頭像' : '★ 今天頭像用這支') :
      h('button', { type: 'button', class: 'btn sm', disabled: sk.image === im.id, onclick: (e) => {
        save({ image: im.id }, { now: true }); paintGallery();
        e.currentTarget.disabled = true; e.currentTarget.textContent = '★ 目前的預設';
        toast(`預設改用「${im.name}」`);
      } }, sk.image === im.id ? '★ 目前的預設' : '★ 設為預設'),
      im.kind !== 'gif' ? h('button', { type: 'button', class: 'btn sm', onclick: () => { dlg.close(); setTimeout(() => skinAvCropDialog(im, (skin) => { sk = { ...sk, ...skin }; S.st.prefs.skin = sk; }), 50); } }, '⊕ 頭像裡的位置') : null,     // 1.79.5
      im.color && chooseColor ? h('button', { type: 'button', class: 'btn sm', title: '把介面顏色換成這張圖的主色', onclick: () => chooseColor(im.color) }, '🎨 配色') : null,
      h('button', { type: 'button', class: 'btn sm danger-text', onclick: async () => {
        if (!(await confirmBox({ title: `刪除圖片「${im.name}」？`, message: '這張圖片會從帳本刪掉，用到它的頁面會改照預設。（還原較早的備份可以找回來）', confirmLabel: '刪除', danger: true }))) return;
        try { const r = await api('DELETE', skinUrl(im.id)); sk = { ...sk, ...r.skin }; S.st.prefs.skin = sk; skinApply(sk); dlg.close(); repaint(); toast(`已刪除「${im.name}」`); } catch (err) { fail(err); }
      } }, '刪除')].filter(Boolean),
  });
  const paintGallery = () => {
    skinThumbSweep(sk);
    paintPoolBar(); galBar.paint(); galBar.el.hidden = (sk.images || []).length < 2;
    const shown = galShown(), n = (sk.images || []).length;
    count.textContent = n > 0 ? `共 ${n} 張${shown.length < n ? `，顯示 ${shown.length} 張` : ''}${shown.length > 8 ? '（在框裡往下捲看更多）' : ''}` : '';
    const top = gallery.scrollTop;
    // 1.80.2: a tile is made again only when something it shows changed (★ moved, a box ticked by 全選, renamed…); the rest are the same
    // elements as before, so a change to one picture redraws one or two tiles, not the whole gallery
    const kept = skinAway() ? new Set(skinKeptIds()) : null, used = new Set();
    gallery.replaceChildren(...shown.map((im) => {
      const away = !!kept && !kept.has(im.id), fresh = SKIN_NEW.includes(im.id);
      const sig = JSON.stringify([away, fresh, sk.image === im.id, im.name, im.kind || '', im.dur || 0, im.poster || '', (sk.skip_bg || []).includes(im.id),
        !!sk.avatar_too, !skinAvatarIn(sk, im)]);
      used.add(im.id);
      const was = galTiles.get(im.id);
      if (was && was.sig === sig) return was.el;
      const el = makeTile(im, away, fresh);
      galTiles.set(im.id, { sig, el });
      return el;
    }),
    // 1.78.9 last; 1.79.0 a bar that stays at the bottom of the box however far it is scrolled
    h('button', { type: 'button', class: 'skin-add', id: 'skin-add', onclick: () => file.click() }, galState.g && galState.g !== NOGROUP ? `＋ 上傳到「${galState.g}」` : galState.k === 'motion' ? '＋ 上傳影片或動圖' : '＋ 上傳圖片或影片'));
    for (const id of [...galTiles.keys()]) if (!(sk.images || []).some((im) => im.id === id)) galTiles.delete(id);     // (deleted pictures)
    gallery.scrollTop = top;
  };
  const galTiles = new Map();
  const makeTile = (im, away, fresh) => {
      return h('div', { class: 'skin-thumb' + (away ? ' not-kept' : '') + (sk.image === im.id ? ' is-default' : '') + (fresh ? ' is-new' : ''), 'data-id': im.id,
        title: away ? '未存到手機：電腦連線後才看得到' : null },
        h('button', { type: 'button', class: 'pick', 'data-id': im.id, 'aria-label': `編輯「${im.name}」`, title: skinMotion(im) ? `點一下看「${im.name}」（名稱、設為頭像、配色、刪除）` : `點一下編輯「${im.name}」（裁切、去背、調色；設為預設、配色、刪除）`,
          onclick: () => openEdit((sk.images || []).find((x) => x.id === im.id) || im) }, skinThumbImg(skinStill(im), im.id),     // (a kept tile: the picture as it is now)
          skinMotion(im) ? h('span', { class: 'skin-badge kind', title: im.kind === 'video' ? '影片' : '動圖' }, im.kind === 'video' ? `▶ ${im.dur ? `${Math.round(im.dur)}″` : ''}` : 'GIF') : null,
          fresh ? h('span', { class: 'skin-badge new' }, '新') : null,
          sk.image === im.id ? h('span', { class: 'skin-badge default', title: '預設' }, '★') : null),
        h('span', { title: im.name }, im.name),
        // 1.78.4 輪播清單: does this picture take part in the rotation of the background / of the avatar
        h('div', { class: 'skin-pool' },
          h('label', { title: '參與背景的「每天隨機換／每頁不同」' }, h('input', { type: 'checkbox', 'aria-label': `「${im.name}」參與背景輪播`, checked: !(sk.skip_bg || []).includes(im.id), onchange: (e) => pool('skip_bg', im.id, e.target.checked) }), '背景'),
          sk.avatar_too ? h('label', { title: skinMotion(im) || !(sk.images || []).some(skinMotion) ? '參與頭像的「每天隨機換／每頁不同」' : '頭像預設只輪播影片和動圖；勾了這張照片也會輪到' }, h('input', { type: 'checkbox', 'aria-label': `「${im.name}」參與頭像輪播`, checked: skinAvatarIn(sk, im), onchange: (e) => avatarPool(im, e.target.checked) }), '頭像') : null));
  };

  const pages = h('div', { class: 'skin-pages', id: 'skin-pages' });
  const paintPages = () => pages.replaceChildren(...Object.entries(SKIN_PAGE_NAMES).map(([k, name]) => h('label', null, name,
    h('select', { name: `skin-page-${k}`, onchange: (e) => { const p = { ...(sk.pages || {}) }; if (e.target.value) p[k] = e.target.value; else delete p[k]; save({ pages: p }, { now: true }); paintPin(); } },
      h('option', { value: '', selected: !(sk.pages || {})[k] }, '照上面的設定'),
      h('option', { value: 'none', selected: (sk.pages || {})[k] === 'none' }, '這頁不顯示圖片'),
      skinByName(sk.images.filter((im) => !skinMotion(im))).map((im) => h('option', { value: im.id, selected: (sk.pages || {})[k] === im.id }, im.name))))));   // (1.79.1: photos; videos are for the avatar)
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

  // 1.80.9: the long list in four parts that fold (風格與配色・圖片庫 open; 位置與大小・每一頁用哪張 folded until opened); this device remembers
  const part = (key, title, open, ...kids) => {
    const d = h('details', { class: 'skin-part', 'data-part': key, open: skinPartOpen(key, open) }, h('summary', null, h('span', null, title), h('span', { class: 'set-chev', 'aria-hidden': 'true' }, '›')),
      h('div', { class: 'skin-part-body' }, ...kids.filter((x) => x != null && x !== '')));
    d.addEventListener('toggle', () => skinPartKeep(key, d.open));
    return d;
  };
  const styleKids = [
    h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '風格'),
      seg('風格', [['classic', '經典'], ['anime', '動漫風 ✿']], 'style'),
      h('span', { class: 'hint' }, '動漫風：圓體字、粉彩圓角卡片、標題螢光筆、櫻花飄落。顏色一樣用上面的介面顏色，也可以點下面的配色。')),
    presetRow ? h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '動漫風配色'), presetRow) : null,
    skinGradRow(),
    check('櫻花飄落（只在動漫風；系統設定「減少動態效果」時不會出現）', 'petals'),
    h('label', { class: 'row-inline' }, h('input', { type: 'checkbox', name: 'skin-saver', checked: skinSaver(), onchange: (e) => {
      try { localStorage.setItem('pw_skin_calm', e.target.checked ? '1' : '0'); } catch { /* not kept */ }
      skinApply(); toast(e.target.checked ? '這台裝置改用靜止畫面，不播影片和櫻花' : '這台裝置恢復播放頭像影片和櫻花');
    } }), h('span', null, '省電：這台裝置不播頭像影片和櫻花，只用靜止畫面（手機開「低耗電模式」時也會自動這樣）')),
    skinPhone() ? skinKeptRow() : '',                                 // (1.80.4: '' — box.append shows null as the word "null")
    check('經典風也用卡片：每一區放在淡色卡片上，照片當背景時字更清楚（只在經典風）', 'classic_cards'),
    readRow()];
  box.append(
    part('style', '風格與配色', true, ...styleKids),
    part('gallery', '角色圖片', true,
    h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '角色圖片'), h('p', { class: 'hint skin-av-status', id: 'skin-av-status', role: 'status' }, SKIN_AV_STATUS || '頭像狀態：檢查中…'), count, skinMediaUsage(), skinThumbBadRow(), poolBar, galBar.el, gallery, file,
      h('span', { class: 'hint' }, '可以放動漫角色、偶像照片等自己的圖片。去背的 PNG 最適合「角落立牌」；風景或寬圖適合「整頁背景」。圖片存在帳本裡；備份時每張圖只在備份資料夾的 skin 裡存一次（備份檔不會變大），「下載備份檔」則把圖片包在檔案裡，適合換電腦。點一下照片進到編輯畫面：可以裁切、旋轉、去背、調色、加貼紙描邊，也在那裡「★ 設為預設」、「🎨 配色」（把介面顏色換成那張圖的主色）或刪除。剛上傳的照片排在最前面、標「新」；上傳前會先比對，已經有的照片不會重複上傳。'),
      h('p', { class: 'hint skin-disclaimer', id: 'skin-disclaimer' }, SKIN_DISCLAIMER))),
    part('place', '位置、大小與換圖', false,
    h('div', { class: 'skin-grid' },
      h('div', { class: 'field' }, h('span', null, '位置'), seg('圖片位置', SKIN_PLACES, 'place')),
      h('div', { class: 'field' }, h('span', null, '手機上'), seg('手機上的圖片', SKIN_PHONE, 'phone'),
        h('span', { class: 'hint' }, '「標題區背景」把圖片淡淡地放在頁面最上面、標題後面，往下捲就離開，不佔位置也不擋按鈕。')),
      h('div', { class: 'field' }, h('span', null, '頭像位置'), seg('標題旁頭像位置', [['left', '標題左邊'], ['right', '右上角']], 'avatar_pos'),
        h('span', { class: 'hint' }, '頭像擋住背景照片的臉時，可以移到右上角，或用下面的「在頁面上拖曳背景」把臉移開。')),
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
      h('div', { class: 'field' }, h('button', { type: 'button', class: 'btn sm', id: 'skin-bg-drag', onclick: () => skinBgDrag(skinImageFor(skinNow(), currentRoute())) }, '↕ 在頁面上拖曳背景'),
        h('span', { class: 'hint' }, '用手指把目前這張背景照片拖到想要的位置（例如臉不要被頭像或標題擋住）。每張照片記住自己的位置；上面兩個滑桿是沒調過的照片用的。')),
      check('左右翻轉', 'flip'))),
    part('pages', '每一頁用哪張', false,
    h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '每一頁用哪張'), pages,
      h('span', { class: 'hint' }, '每一頁可以指定自己的圖片，或不顯示；沒指定的照「換圖」的設定。'))));
  return box;
}
const SKIN_PARTS_KEY = 'pw_skin_parts';
function skinPartOpen(key, dflt) {
  try { const v = JSON.parse(localStorage.getItem(SKIN_PARTS_KEY) || '{}'); return typeof v[key] === 'boolean' ? v[key] : dflt; } catch { return dflt; }
}
function skinPartKeep(key, open) {
  try { const v = JSON.parse(localStorage.getItem(SKIN_PARTS_KEY) || '{}'); v[key] = open; localStorage.setItem(SKIN_PARTS_KEY, JSON.stringify(v)); } catch { /* not kept */ }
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
  setTimeout(() => skinKeep(), 3000);                        // 1.79.2: a new day: today's pictures and videos onto the phone
}
skinAtMidnight();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { skinNewDay(); skinAtMidnight(); } });
window.addEventListener('focus', () => skinNewDay());
window.addEventListener('online', () => setTimeout(() => skinKeep(), 3000));      // 1.79.2: back online: finish today's pictures and videos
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
async function skinEditor(im, { onSaved, actions } = {}) {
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
    skinThumbNow(r.image.id, data);
    toast(copy ? `已另存「${r.image.name}」` : `已儲存「${r.image.name}」`);
    if (onSaved) onSaved(r.skin, r.image);
  };
  const copyBtn = h('button', { type: 'button', class: 'btn', onclick: async (e) => {
    const btn = e.currentTarget; btn.disabled = true;
    try { await save(true); dlg.close(); } catch (err) { fail(err); } finally { btn.disabled = false; }
  } }, '另存一張');
  // (the picture's own actions, from the picture box, need the dialog: 刪除 closes it)
  const dlgRef = { close: () => dlg && dlg.close() };
  const dlg = openDialog({
    title: '編輯圖片', wide: true, extraFoot: copyBtn,
    body: h('div', { class: 'ske' }, stage,
      h('div', { class: 'row-inline ske-top' }, undoBtn, resetBtn, status),
      tabs, tools,
      h('label', { class: 'field' }, h('span', null, '名稱'), name),
      actions ? h('div', { class: 'row-inline ske-acts' }, ...actions(dlgRef)) : null,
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

// ---- 1.81.9 欣賞背景 (asked 2026-12-12): every page can hide everything on it so the background picture shows alone ----------------------------
// A small button (the sidebar on a computer, above the + on a phone) turns the page off: html.peek-bg hides .app (and the + and the button) and a
// full-screen layer is left that brings it all back on a tap anywhere, Esc, a page change or a dialog opening. Nothing is saved or sent: it is only
// what is on screen right now (same code on the PC, on the phone through Tailscale and in the 用戶版, no network needed).
// 1.81.10: the layer has a few small buttons — 換背景 / 換頭像 (the next picture, only for looking: see SKIN_PEEK), and 頭像：藏起來／留著 (the choice is
// kept on this device: pw_peek_av). 1.81.11: ‹ = the one before, a sideways swipe or ← → does the same; 這頁用這張 / 今天頭像用這張 saves what
// was picked (the only thing here that changes the book); a video or 動圖 can be looked at as the background too (peekMedia). The page title banner (標題區背景) is a background too and stays.
const PEEK_AV = 'pw_peek_av';
function skinUsable(sk) {                                           // the pictures skinApply can show (not one this device cannot read)
  let list = (sk && sk.images) || [];
  if (skinAway()) { const kept = new Set(skinKeptIds()); list = list.filter((im) => kept.has(im.id)); }
  if (SKIN_IMGBAD.size) list = list.filter((im) => !SKIN_IMGBAD.has(im.id));
  return list;
}
// the pictures 換背景 / 換頭像 can go through: every one this device can show; for the background also videos and 動圖 (1.81.11: the layer plays
// them itself, see peekMedia — the page's own background is photos only), but no video in 省電 or one this device could not play
function peekList(kind) {
  const calm = skinCalm();
  return skinUsable(skinNow()).filter((im) => !skinMotion(im) || kind === 'av' || (im.kind === 'video' ? !calm && !SKIN_VBAD.has(im.id) : true));
}
let PEEK_DIR = 1;
function peekNext(kind, dir = 1) {                                    // 'bg' | 'av'; dir 1 = the next picture in the box after the one shown, -1 = the one before
  const sk = skinNow(); if (!sk) return;
  const list = peekList(kind);
  if (list.length < 2) { toast('圖片庫裡只有一張，沒有別張可以換'); return; }
  PEEK_DIR = dir < 0 ? -1 : 1;
  const cur = SKIN_PEEK[kind] || SKIN_SHOWN[kind], other = kind === 'bg' ? SKIN_SHOWN.av : (SKIN_PEEK.bg || SKIN_SHOWN.bg), both = !!SKIN_AVATAR && !!SKIN_AVATAR.second;
  let i = list.findIndex((im) => im.id === cur);
  if (i < 0) i = PEEK_DIR > 0 ? -1 : 0;
  for (let k = 0; k < list.length; k++) {
    i = (i + PEEK_DIR + list.length) % list.length;
    if (!both || list[i].id !== other || list.length < 3) break;       // (the avatar and the background are never the same picture)
  }
  SKIN_PEEK[kind] = list[i].id;
  skinApply();
  peekMedia();
  peekTools();
  peekSay(`${kind === 'bg' ? '背景' : '頭像'}：${list[i].name}（第 ${i + 1} 張，共 ${list.length} 張）`);
}
function peekSay(text) { const n = document.querySelector('body > .peek-back .peek-say'); if (n) { n.textContent = text; n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; } }
// a video or 動圖 picked as the background while the page is hidden: played by a full-screen element of the layer's own (the page's background
// stays what the rotation drew, under it); gone with the layer
function peekMedia() {
  const root = document.documentElement, old = document.getElementById('peek-media');
  const sk = skinNow(), im = SKIN_PEEK.on && SKIN_PEEK.bg ? skinImg(sk, SKIN_PEEK.bg) : null;
  if (!im || !skinMotion(im)) {
    if (old) { try { if (old.pause) old.pause(); } catch { /* fine */ } old.remove(); }
    root.classList.remove('peek-playing');
    return;
  }
  if (old && old.dataset.id === im.id) return;
  if (old) { try { if (old.pause) old.pause(); } catch { /* fine */ } old.remove(); }
  let el;
  if (im.kind === 'video') {
    el = h('video', { id: 'peek-media', class: 'peek-media', 'data-id': im.id, poster: im.poster ? skinUrl(im.poster) : null, muted: '', loop: '', autoplay: '', playsinline: '', 'webkit-playsinline': '', preload: 'auto', disablepictureinpicture: '' });
    el.muted = true; el.defaultMuted = true; el.loop = true; el.playsInline = true;
    skinVideoSet(el, im.id, { play: true, bad: (why) => {              // one this device cannot play: said, and on to the next
      if (!SKIN_PEEK.on || SKIN_PEEK.bg !== im.id) return;
      peekNext('bg', PEEK_DIR);
      peekSay(`「${im.name}」放不出來（${why}），換下一張`);
    } });
  } else el = h('img', { id: 'peek-media', class: 'peek-media', 'data-id': im.id, src: skinUrl(im.id), alt: '' });
  if (sk.bg_fit === 'cover') el.classList.add('fit-cover');
  const art = document.getElementById('skin-art');
  if (art) art.after(el); else document.body.prepend(el);
  root.classList.add('peek-playing');
}
// 「這頁用這張」/「今天頭像用這張」: what was picked while looking becomes the book's own choice (the same change the large-picture viewer makes)
async function peekKeep(kind) {
  const sk = skinNow(), route = typeof currentRoute === 'function' ? currentRoute() : 'overview', id = SKIN_PEEK[kind], im = skinImg(sk, id);
  if (!sk || !im || (kind === 'bg' && skinMotion(im))) return;
  const own = sk.pages && sk.pages[route];
  const patch = kind === 'av' ? skinAvatarTodayPatch(sk, route, id) : (own || sk.rotate !== 'fixed') ? { pages: { ...(sk.pages || {}), [route]: id } } : { image: id };
  const msg = kind === 'av' ? `今天這一頁的頭像改用「${im.name}」（明天照常每天隨機）` : `這一頁的背景固定用「${im.name}」（設定 → 外觀可以改回來）`;
  try {
    await api('PUT', '/api/settings', { skin: patch });
    SKIN_PEEK[kind] = null;
    skinAfterSave({ ...skinNow(), ...patch });
    peekTools(); peekSay('已存：' + msg); toast(msg);
  } catch (e) { peekSay('沒有存成功，等一下再試'); if (typeof fail === 'function') fail(e); }
}
function peekCan() {                                                  // what can be changed right now
  const art = document.documentElement.dataset.art, sk = skinNow();
  const bgOk = !!sk && ['background', 'corner', 'banner'].includes(art) && peekList('bg').length > 1;
  const avOk = !!SKIN_AVATAR && !!sk && peekList('av').length > 1;
  return { bgOk, avOk, keep: document.documentElement.classList.contains('peek-av') };
}
function peekTools() {                                                // the small buttons of the layer follow what can be changed now
  const bar = document.querySelector('body > .peek-back .peek-tools'); if (!bar) return;
  const { bgOk, avOk, keep } = peekCan(), sk = skinNow();
  const b = (label, fn, cls = '', aria = null) => h('button', { type: 'button', class: 'peek-tool ' + cls, 'aria-label': aria, onclick: (e) => { e.stopPropagation(); fn(); } }, label);
  const pair = (what, kind) => h('span', { class: 'peek-pair' }, b('‹', () => peekNext(kind, -1), 'step', `上一張${what}`), b(`換${what}`, () => peekNext(kind, 1), '', `下一張${what}`));
  const bgIm = SKIN_PEEK.bg && skinImg(sk, SKIN_PEEK.bg), avIm = SKIN_PEEK.av && skinImg(sk, SKIN_PEEK.av);
  bar.replaceChildren(...[
    bgOk ? pair('背景', 'bg') : null,
    avOk && keep ? pair('頭像', 'av') : null,
    bgIm && !skinMotion(bgIm) ? b('這頁用這張', () => peekKeep('bg'), 'keep', `這一頁的背景固定用「${bgIm.name}」`) : null,
    avIm && keep ? b('今天頭像用這張', () => peekKeep('av'), 'keep', `今天這一頁的頭像用「${avIm.name}」`) : null,
    SKIN_AVATAR ? b(keep ? '藏起頭像' : '顯示頭像', () => { peekAvatar(!keep); peekTools(); }) : null,
    b('回來', () => peekBg(false), 'back')].filter(Boolean));
}
function peekAvatar(on) {
  document.documentElement.classList.toggle('peek-av', !!on);
  try { localStorage.setItem(PEEK_AV, on ? '1' : '0'); } catch { /* not kept */ }
}
function peekBg(on) {
  const root = document.documentElement;
  const want = on == null ? !root.classList.contains('peek-bg') : !!on;
  if (want === root.classList.contains('peek-bg')) return want;
  root.classList.toggle('peek-bg', want);
  document.querySelectorAll('body > .peek-back').forEach((n) => n.remove());
  if (want) {
    document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch { /* fine */ } });
    let keep = false; try { keep = localStorage.getItem(PEEK_AV) === '1'; } catch { /* default */ }
    root.classList.toggle('peek-av', keep);
    SKIN_PEEK.on = true; SKIN_PEEK.bg = SKIN_PEEK.av = null;
    // a tap anywhere brings the page back; a sideways swipe (1.81.11) goes to the next / the one before (the background, or the avatar when only it can change)
    let from = null, swiped = 0;
    const layer = h('div', { class: 'peek-back no-page-swipe', role: 'button', tabindex: '0', 'aria-label': '把畫面顯示回來',
      onclick: () => { if (Date.now() - swiped > 500) peekBg(false); },
      onkeydown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); peekBg(false); }
        if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && e.target === layer) { const c = peekCan(), kind = c.bgOk ? 'bg' : c.avOk && c.keep ? 'av' : null; if (kind) { e.preventDefault(); peekNext(kind, e.key === 'ArrowRight' ? 1 : -1); } }
      } },
      h('div', { class: 'peek-tools' }), h('span', { class: 'peek-say' }, '點一下畫面就回來'));
    layer.addEventListener('pointerdown', (e) => { from = e.target.closest('.peek-tool') ? null : { x: e.clientX, y: e.clientY }; });
    layer.addEventListener('pointerup', (e) => {
      const f = from; from = null; if (!f) return;
      const dx = e.clientX - f.x, dy = e.clientY - f.y;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const c = peekCan(), kind = c.bgOk ? 'bg' : c.avOk && c.keep ? 'av' : null;
      swiped = Date.now();                                             // (the click that follows a swipe does not bring the page back)
      if (kind) peekNext(kind, dx < 0 ? 1 : -1);
    });
    layer.addEventListener('pointercancel', () => { from = null; });
    document.body.append(layer);
    peekTools();
    { const c = peekCan(); if (c.bgOk || (c.avOk && c.keep)) peekSay(`點一下畫面就回來；左右滑${c.bgOk ? '換背景' : '換頭像'}`); }
    const back = document.querySelector('body > .peek-back'); if (back) back.focus({ preventScroll: true });
  } else {
    root.classList.remove('peek-av');
    const touched = SKIN_PEEK.bg || SKIN_PEEK.av;
    SKIN_PEEK.on = false; SKIN_PEEK.bg = SKIN_PEEK.av = null;
    peekMedia();
    if (touched) skinApply();                                       // back to what the rotation draws (nothing was used up or saved)
  }
  return want;
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.documentElement.classList.contains('peek-bg')) { e.preventDefault(); peekBg(false); } });
window.addEventListener('hashchange', () => peekBg(false));
function ensurePeek() {
  if (!document.querySelector('body > .peek-btn')) {
    document.body.append(h('button', { class: 'peek-btn', type: 'button', 'aria-label': '隱藏畫面，欣賞背景', title: '隱藏畫面，欣賞背景', onclick: () => peekBg(true) }, h('span', { 'aria-hidden': 'true' }, '🖼')));
  }
  const foot = document.querySelector('.side-foot');
  if (foot && !foot.querySelector('#peek-open')) {
    const cmd = foot.querySelector('#cmd-open');
    const b = h('button', { class: 'side-cmd', id: 'peek-open', type: 'button', title: '隱藏畫面，欣賞背景', onclick: () => peekBg(true) }, h('span', null, '欣賞背景'), h('kbd', null, '隱藏畫面'));
    if (cmd) cmd.after(b); else foot.prepend(b);
  }
}
