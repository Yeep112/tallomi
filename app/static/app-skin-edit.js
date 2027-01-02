'use strict';
/* 1.81.61 (使用者 2026-12-18「全部都做，軟體盡量輕一點」) — 角色圖片的設定與編輯：設定 → 角色圖片 that page, the picture and video editors (crop, motion, colours),
   making avatar videos and GIFs, the media list. Split out of app-skin.js (which keeps what every page needs: drawing the look, the avatar, the
   background, 欣賞背景, the viewer) and loaded only when 設定 → 角色圖片 is opened (needScript in app.js): ~135 KB less to read at every start.
   Uses app-skin.js and app.js at run time (one global scope). */
// 背景漸層: the page fades from the interface colour into a second colour (light ones only, so text stays readable)
const SKIN_GRADS = [['#DCEEFB', '淺藍'], ['#E6E6FA', '淺紫'], ['#FBE3EC', '櫻花'], ['#DDF3EA', '薄荷'], ['#FFF3D6', '檸檬'], ['#FFE3D3', '蜜桃'], ['#ECEEF0', '霧灰'], ['#D6DAE0', '銀灰']];
const SKIN_GRAD_DIRS = [['diag', '斜向'], ['down', '由上到下'], ['side', '由左到右']];
// one tap: interface colour + second colour together
const SKIN_GRAD_SETS = [['#E6E6FA', '#DCEEFB', '黃昏天空（淺紫 → 淺藍）'], ['#FBE3EC', '#ECE6FB', '櫻花夢（粉 → 紫）'], ['#DDF3EA', '#DCEEFB', '海風（薄荷 → 淺藍）'], ['#ECEEF0', '#D6DAE0', '晨霧（霧灰 → 銀灰）']];
function skinCropStore(c) {
  return [Math.round(skinCropClamp(c.u, SKIN_CROP_UV[0], SKIN_CROP_UV[1]) * 1000), Math.round(skinCropClamp(c.v, SKIN_CROP_UV[0], SKIN_CROP_UV[1]) * 1000),
    Math.round(skinCropClamp(c.z, SKIN_CROP_ZMIN, SKIN_CROP_ZMAX) * 100), c.fill | 0, 2];
}
// 1.81.143 看全身 (使用者 2027-01-01 22:24「先做1」): the zoom at which all of somebody is inside the circle. The whole height (a wide picture: width) alone would do for a square; in a circle there is no room at the very top and bottom for more than the middle,
// and feet that stand apart were cut: so the middle six tenths of the short side still fit at both ends of the long one.
const skinCropWhole = (w, h) => { const s = Math.min(w, h), l = Math.max(w, h); return skinCropClamp(s / (2 * Math.hypot(.3 * s, .5 * l)), SKIN_CROP_ZMIN, 1); };
const skinCropIsWhole = (c, w, h) => !!w && !!h && Math.abs(c.u - .5) < .002 && Math.abs(c.v - .5) < .002 && Math.abs(c.z - skinCropWhole(w, h)) < .006;
// (this device remembers whether the last ones were made that way: the next ones start so)
const SKIN_WHOLE = 'pw_av_whole';
// the square of the picture that shows, in the picture's own pixels
function skinCropWin(w, h, c) {
  const side = Math.min(w, h) / c.z;
  return { side, sx: c.u * w - side / 2, sy: c.v * h - side / 2 };
}
// draws the part of the picture that shows into a square canvas of N px (the blank around it filled)
// (1.81.142: c.box = [x, y, w, h]: only that part of src is the picture — skinMendCrop, app-skin-ext.js; fill 4: the picture goes on by itself, skinExtDraw)
function skinCropDraw(g, src, w, h, c, N, avg) {
  const [bx, by] = c.box || [0, 0]; if (c.box) [, , w, h] = c.box;
  const { sx, sy, side } = skinCropWin(w, h, c), k = N / side;
  const x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(w, sx + side), y1 = Math.min(h, sy + side);
  if (x0 > sx + 0.5 || y0 > sy + 0.5 || x1 < sx + side - 0.5 || y1 < sy + side - 0.5) {
    if (c.fill === 4 && typeof skinExtDraw === 'function' && x1 > x0 && y1 > y0) { skinExtDraw(g, src, bx + x0, by + y0, x1 - x0, y1 - y0, (x0 - sx) * k, (y0 - sy) * k, (x1 - x0) * k, (y1 - y0) * k, N, c.mem || (c.mem = {})); return; }
    g.fillStyle = skinFillColor(c.fill === 3 ? 2 : c.fill, avg); g.fillRect(0, 0, N, N); }
  if (x1 > x0 && y1 > y0) g.drawImage(src, bx + x0, by + y0, x1 - x0, y1 - y0, (x0 - sx) * k, (y0 - sy) * k, (x1 - x0) * k, (y1 - y0) * k);
}
function skinAvCropDialog(im, onSaved) {
  const sk0 = skinNow() || {};
  const isVid = im.kind === 'video';
  const v = isVid
    ? h('video', { class: 'skv-avc-vid', poster: skinUrl(im.poster), muted: '', loop: '', playsinline: '', 'webkit-playsinline': '', autoplay: '' })
    : h('img', { class: 'skv-avc-vid', src: skinUrl(im.id), alt: '', draggable: 'false' });
  let over = () => {};
  if (isVid) { v.muted = true; v.playsInline = true; skinVideoSet(v, im.id, { play: true }); }
  const box = h('div', { class: 'skv-avc no-sheet-swipe', role: 'img', 'aria-label': '頭像裡顯示的範圍：拖曳移動，滑桿縮放' }, v);
  const old = skinCropNorm(skinAvCrop(sk0, im.id), v.videoWidth || v.naturalWidth || 0, v.videoHeight || v.naturalHeight || 0);
  const first = skinAvCrop(sk0, im.id);
  const c = old || { u: 0.5, v: 0.5, z: 1, fill: 4 };
  const dims = () => { const w = v.videoWidth || v.naturalWidth, hh = v.videoHeight || v.naturalHeight; return w && hh ? [w, hh] : null; };
  const paint = () => {
    const d = dims();
    if (d) { box.style.setProperty('--cr-f', c.fill === 0 || c.fill === 4 ? (SKIN_AVG.get(im.id) || '#888') : skinFillColor(c.fill)); skinAvCropApply(v, { ...c, old: false }, im.id); over(); }
  };
  const kit = skinCropKit({ box, crop: c, dims, apply: paint, name: 'skin-avc-zoom', fills: SKIN_CROP_FILLS });
  const sync = () => { if (first && first.old && dims()) { const n = skinCropNorm(first, ...dims()); Object.assign(c, n); } kit.refresh(); };
  v.addEventListener(isVid ? 'loadedmetadata' : 'load', sync);
  if (dims()) sync();
  skinAvgFor(im.id).then((col) => { if (col) { kit.refresh(); } });
  paint(); needScript('app-skin-ext.js').then(() => { over = skinExtOver(box, v, c, dims); }, () => {});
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
      h('p', { class: 'hint' }, `拖曳${isVid ? '影片' : '圖片'}、用上下左右鈕移動，滑桿、＋／－、滑鼠滾輪、兩指或直接輸入百分比縮放；縮到 100% 以下會看到整張，圖片外的空白用「延伸」（讓畫面自己接出去）、圖片色、白、黑或透明補上。移動和縮放各自獨立。只改頭像顯示的方式，${isVid ? '影片' : '圖片'}本身不變，放大看時仍是整張。`)),
    extraFoot: h('button', { type: 'button', class: 'btn ghost', onclick: async () => { try { await save(null); dlg.close(); toast('頭像改回預設的樣子'); } catch (e) { fail(e); } } }, '回到預設'),
    primary: { label: '儲存', run: async () => { await save(skinCropIsHome(c) ? null : skinCropStore(c)); toast('已記住頭像裡的位置'); } },
  });
  dlg.addEventListener('close', () => { if (isVid) v.pause(); });
  return dlg;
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
  let soundOn = lsGet('pw_vid_sound') === '1';                        // 1.81.86: 圖庫 → 「放大看影片時直接播聲音」 (off at first)
  const muteBtn = h('button', { type: 'button', class: 'btn sm skv-mute', onclick: () => { const loud = vid.muted; if (loud) pwSound(true); vid.muted = !loud; if (!loud) pwSound(false);       /* (1.81.96: off = the sound stops first, then iOS is given a moment to hand the sound back to the other app — theme.js) */
    soundOn = !vid.muted; if (soundOn && !vid.paused) vid.play().catch(() => {}); paintVid(); } }, '🔇');
  const noSound = h('small', { class: 'muted skv-nosound' }, '沒有聲音'), vbar = h('div', { class: 'skv-vbar', hidden: true }, playBtn, seek, clock, muteBtn, noSound);
  const vidMsg = h('p', { class: 'hint skv-vid-msg', hidden: true, role: 'status' });
  const vlen = () => { const d = Number(cur().dur) || 0, f = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0; return f && d ? Math.min(f, d + 0.1 < f - 0.5 ? d : f) : (f || d || 10); };      // (1.81.19: the kept length when the file is longer than it)
  let dragging = false;
  const paintVid = () => {
    playBtn.textContent = vid.paused ? '▶' : '⏸'; playBtn.setAttribute('aria-label', vid.paused ? '播放' : '暫停');
    muteBtn.hidden = !cur().audio; noSound.hidden = !!cur().audio; muteBtn.textContent = vid.muted ? '🔇 聽聲音' : '🔊'; muteBtn.setAttribute('aria-label', vid.muted ? '打開聲音' : '關掉聲音');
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
      vid.poster = skinUrl(im.poster); vid.style.backgroundImage = `url("${skinUrl(im.poster)}")`;       // (1.81.113: under it too: an iPhone draws a player black until its first picture)
      pwSound(soundOn && im.audio);                              // 1.81.94: with sound: heard in silent mode, the other apps pause (theme.js)
      vid.muted = !(soundOn && im.audio);                        // 1.81.85: opens without sound (it stopped the music or video another app was playing); 🔇 turns it on, for the next ones too until this is closed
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
  dlg.addEventListener('close', () => { vid.pause(); vid.muted = true; vid.dataset.vid = ''; vid.removeAttribute('src'); vid.load(); pwSound(false); document.querySelectorAll('video.skin-avatar').forEach(skinVidPlay); });
  dlg.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); });
  return dlg;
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
// 1.79.3: how far today's are (設定 → 外觀): "今天的照片和影片已存在手機：22／22"
function skinKeptRow() {
  const row = h('p', { class: 'hint skin-kept', id: 'skin-kept', role: 'status' }, '今天的照片和影片：檢查中…');
  setTimeout(skinKeptPaint, 0);
  return row;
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
    // 1.81.28: what opening the book tidied in the media folder (files no longer on the list; half-written copies)
    const td = u.tidied;
    if (td && (td.moved || td.parts)) lead.before(h('p', { class: 'hint skin-usage-tidy' }, `這次開啟時整理了圖片資料夾：${td.moved ? `${td.moved} 個已經沒用到的檔案移到備份區（還有備份用到的會留著，都沒用到就刪掉）` : ''}${td.moved && td.parts ? '；' : ''}${td.parts ? `刪掉 ${td.parts} 個沒寫完的暫存檔` : ''}。`));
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
// 1.79.1: which format to record into. Always MP4 (H.264), because an iPhone plays that: the phone's Safari and the computer's Chrome / Edge
// can make it. With sound: AAC, else Opus (both play on iPhones of iOS 17 and later); if neither, the video is kept without sound.
function skinVideoFormat(keepSound) {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return null;
  const ok = (t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } };
  if (keepSound) for (const t of ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,opus', 'video/mp4;codecs=avc1,opus']) if (ok(t)) return { type: t, audio: true };
  for (const t of ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4']) if (ok(t)) return { type: t, audio: false };
  return null;
}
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
    const crop = { u: 0.5, v: 0.5, z: 1, fill: 4, ...(opts.crop || {}) };
    // 1.81.142 延伸: while some of the circle is blank, what will be recorded is drawn over the video, as it plays (the very same drawing)
    let extDraw = () => {}, extOn = true;
    const box = h('div', { class: 'skv-crop no-sheet-swipe', role: 'img', 'aria-label': '頭像的範圍：拖曳影片調整，臉放在中間' }, v, h('span', { class: 'skv-crop-ring', 'aria-hidden': 'true' }));
    needScript('app-skin-ext.js').then(() => { extDraw = skinExtOver(box, v, crop, dimsOf, () => extOn); place(); }, () => {});
    const dimsOf = () => { const w = v.videoWidth, hh = v.videoHeight; return w && hh ? [w, hh] : null; };
    let avg = null;
    const place = () => {
      const d = dimsOf();
      if (!d) return;
      const [vw, vh] = d, B = box.clientWidth || 280, { side, sx, sy } = skinCropWin(vw, vh, crop), k = B / side;        // screen px per video px
      v.style.width = `${vw * k}px`; v.style.height = `${vh * k}px`;
      v.style.transform = `translate(${-sx * k}px, ${-sy * k}px)`;
      if (!avg && (crop.fill === 0 || crop.fill === 4)) avg = skinAvgOf(v);
      box.style.background = skinFillColor(crop.fill === 3 ? 2 : crop.fill, avg); extDraw();
    };
    const kit = skinCropKit({ box, crop, dims: dimsOf, apply: place, name: 'skin-vid-zoom', fills: SKIN_CROP_FILLS.filter((f) => f[0] !== 3) });
    const info = h('p', { class: 'hint' }, gifIn ? '讀取動圖中…' : '讀取影片中…');
    const startIn = h('input', { type: 'range', name: 'skin-vid-start', min: 0, max: 0, step: 0.1, value: 0, 'aria-label': '從第幾秒開始' });
    const startOut = h('span', { class: 'muted' }, '從 0.0 秒開始');
    const startRow = h('label', { class: 'field', hidden: true }, h('span', null, '用哪 10 秒　', startOut), startIn);
    const sound = h('input', { type: 'checkbox', name: 'skin-vid-sound', checked: true });
    const prog = h('p', { class: 'hint skv-prep-prog', role: 'status' }), bar = h('i', { class: 'skv-bar', 'aria-hidden': 'true' });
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
      // 1.81.61 (使用者 2026-12-18：按「轉成頭像影片」畫面停 1.2 秒): the sound's connection is made now, while the person looks at the video, not
      // inside the tap (only resumed there). Nothing is heard either way: it goes to the recording only.
      { const f = !gifIn && skinVideoFormat(true); if (f && f.audio) { const t = performance.now(); skinAudioRig(v); skinStep('接上聲音（打開時）', t); } }
      info.textContent = `${d.toFixed(1)} 秒、${v.srcW || v.videoWidth}×${v.srcH || v.videoHeight}。拖曳影片把臉放在圈圈中間，可以縮小看到整個畫面、放大看臉；會縮成頭像大小（約 320 px）${d > 10.05 ? '；頭像最多 10 秒，選要從第幾秒開始' : ''}。`;
      if (!opts.crop && lsGet(SKIN_WHOLE) === '1') Object.assign(crop, { u: .5, v: .5, z: skinCropWhole(v.videoWidth, v.videoHeight) });                 // (as the last ones were made)
      place(); kit.shown(); v.play().catch(() => {});
    });
    v.addEventListener('error', () => { info.textContent = gifIn ? '這個動圖讀不出來（檔案可能壞了），換一個試試。' : SKIN_NO_READ; });
    startIn.addEventListener('input', () => { v.currentTime = Number(startIn.value); startOut.textContent = `從 ${Number(startIn.value).toFixed(1)} 秒開始`; });
    paintFmt();
    const dlg = openDialog({
      title: `${gifIn ? '動圖轉頭像影片' : '頭像影片'}：${file.name}`,
      // 1.81.113 (使用者的錄影：按了「轉成頭像影片」看不到進度，「空白處」和下面的選項壓在按鈕後面): what is chosen most comes right under the
      // picture, the explanations last; while it is being made only the picture and how far it is are shown (.is-making)
      body: h('div', { class: 'rows skv-prep' }, box, opts.only ? null : h('div', { class: 'skv-rec-row' }, recHost, h('div', { class: 'skv-rec-txt' }, prog, bar)),
        kit.panel, startRow, gifIn ? bgRow : null,
        opts.only || gifIn ? null : h('label', { class: 'row-inline' }, sound, h('span', null, '保留聲音（頭像本身一律無聲，只在點開放大看時播）')), opts.only ? null : fmtNote,
        info, opts.only ? null : h('p', { class: 'hint skin-disclaimer' }, SKIN_DISCLAIMER_SHORT)),
      extraFoot: opts.only ? null : toBg,
      primary: opts.only ? { label: '好', run: async () => { done = true; resolve({ crop: { ...crop }, start: Number(startIn.value), bg: gifIn ? v.bg : undefined }); } } : { label: '轉成頭像影片', run: async () => {
        prog.textContent = '準備轉檔中…';                       // 1.81.61: something moves at once
        if (!skinVideoFormat(false)) throw new Error(SKIN_NO_MP4);
        if (!v.videoWidth) throw new Error(SKIN_NO_READ);
        v.pause(); v.loop = false; v.currentTime = Number(startIn.value); lsSet(SKIN_WHOLE, skinCropIsWhole(crop, v.videoWidth, v.videoHeight) ? '1' : '0');
        const awake = skinAwake(), rows = box.parentNode;
        toBg.hidden = false; rows.classList.add('is-making'); bar.style.setProperty('--p', 0); extOn = false; extDraw();
        try {
          const r = await skinVideoEncode(v, Number(startIn.value), len, sound.checked && !gifIn, crop, (t) => { bar.style.setProperty('--p', (t / len).toFixed(3)); prog.textContent = `轉檔中 ${t.toFixed(1)}／${len.toFixed(1)} 秒…${bg ? '' : '（請停在這個畫面，或按「到背景繼續」）'}`; }, recHost);
          done = true; resolve(r);
          if (bg) { finishBg('轉好了，正在上傳'); tidy(); }
        } catch (err) {
          if (!bg) throw err;
          finishBg(`沒轉成：${err.message || err}`); tidy(); done = true; resolve(null);
        } finally { awake(); toBg.hidden = true; extOn = true; extDraw(); if (!bg) { rows.classList.remove('is-making'); prog.textContent = ''; } }
      } },
    });
    dlg.classList.add('skv-prep-dlg');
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
  const whole = h('button', { type: 'button', class: 'btn sm skv-whole', 'aria-pressed': 'false', title: '縮到整個人都在圈圈裡', onclick: () => { const d = dims(); if (!d) return; Object.assign(crop, { u: .5, v: .5, z: skinCropWhole(...d) }); changed(); } }, '看全身');
  const slider = h('input', { type: 'range', name, min: SKIN_CROP_ZMIN * 100, max: SKIN_CROP_ZMAX * 100, step: 5, value: String(Math.round(crop.z * 100)), 'aria-label': '縮放' });
  const typed = h('input', { type: 'text', inputmode: 'numeric', maxlength: 3, class: 'skv-zoom-in', name: `${name}-pct`, 'aria-label': '縮放百分比', value: String(Math.round(crop.z * 100)) });
  const read = h('p', { class: 'hint skv-crop-read', role: 'status', 'aria-live': 'off', title: '移動的距離，單位是圓框寬度的 %' });
  const shown = () => {
    const d = dims();
    slider.value = String(Math.round(crop.z * 100));
    if (document.activeElement !== typed) typed.value = String(Math.round(crop.z * 100));
    const side = d ? Math.min(d[0], d[1]) / crop.z : 0;
    const dx = d ? Math.round(-(crop.u - 0.5) * d[0] / side * 100) : 0, dy = d ? Math.round(-(crop.v - 0.5) * d[1] / side * 100) : 0;
    const sg = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
    read.textContent = `縮放 ${Math.round(crop.z * 100)}%　水平 ${sg(dx)}　垂直 ${sg(dy)}`;
    fillBtns.forEach(([k, b]) => b.setAttribute('aria-pressed', String(crop.fill === k))); whole.disabled = !d; whole.setAttribute('aria-pressed', String(!!d && skinCropIsWhole(crop, ...d)));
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
  return { panel: h('div', { class: 'skv-cropkit' }, zoomRow, padRow, h('div', { class: 'skv-whole-row' }, whole, read), fillRow), refresh: changed, shown };
}
// 1.79.2 一次轉很多支影片: one dialog for every video chosen. Each row shows what its avatar will be (the square, the circle that shows);
// 調整 opens the one-video dialog to move the square or choose the 10 seconds. One tap makes them all, one after another, with one <video>
// (a phone lets it play with sound because the first play is in the tap), and each is uploaded as soon as it is made, so stopping halfway
// keeps what is done. A video already in the book (the same file) is left out unless asked. upload(file, made, src) -> the new picture.
// 1.81.71 (使用者 2026-12-22 12:41): a video (or GIF) already in the picture box, chosen again: 覆蓋原本的／再加一支／略過
function skinAgainChoice(f, known) {
  return new Promise((resolve) => {
    let pick = null;
    const gif = skinIsGif(f);
    const add = h('button', { type: 'button', class: 'btn', name: 'again-add' }, '保留原本的，再加一支');
    const body = h('div', { class: 'rows', style: 'padding:0;max-width:none' },
      h('p', null, `「${f.name}」和圖片庫裡的「${known.name}」是同一${gif ? '個檔案' : '支影片'}。`),
      h('p', { class: 'hint' }, '「覆蓋原本的」：轉好的新版本放在原本那支的位置，名稱、分類、用到它的頁面和頭像都照舊，舊的那支刪掉。'), add);
    const dlg = openDialog({ title: gif ? '這個動圖已經轉過' : '這支影片已經上傳過', body, cancelLabel: '略過',
      primary: { label: '覆蓋原本的', run: async () => { pick = 'replace'; } } });
    add.onclick = () => { pick = 'add'; dlg.close(); };
    dlg.addEventListener('close', () => resolve(pick));
  });
}
async function skinReplaceWith(known, made) {
  if (!known || !made || known.id === made.id) return;
  const r = await api('POST', `/api/skin/images/${encodeURIComponent(known.id)}/replace`, { with: made.id });
  S.st.prefs.skin = { ...(S.st.prefs.skin || {}), ...r.skin };
  try { if (S.st.prefs.look && Array.isArray(S.st.prefs.look.card_art)) S.st.prefs.look.card_art = S.st.prefs.look.card_art.map((x) => (x === known.id ? made.id : x)); } catch { /* look only */ }
  return r.image;
}
function skinVideoBatch(files, upload) {
  needScript('app-skin-ext.js').catch(() => {});
  return new Promise((resolve) => {
    const out = { added: 0, failed: [], skipped: [] };
    const items = files.map((f) => ({ f, gif: skinIsGif(f), url: URL.createObjectURL(f), crop: { u: 0.5, v: 0.5, z: 1, fill: 4 }, start: 0, len: 10, dur: 0, ok: null, src: null, known: null, state: 'wait' }));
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
    const paintCount = () => { const n = todo().length; dlg.querySelector('button[type=submit]').textContent = n ? `全部轉成頭像影片（${n} 支）` : '全部轉成頭像影片'; paintAll(); };
    // the small square of one row: the frame at about half a second, cut the way the avatar will be
    const thumbOf = (it) => {
      const c = h('canvas', { class: 'skv-batch-thumb', width: 96, height: 96, 'aria-hidden': 'true' });
      it.canvas = c;
      return h('span', { class: 'skv-batch-sq' }, c, h('span', { class: 'skv-crop-ring' }));
    };
    // (1.81.143: that frame is kept, small, so the square can be drawn again when they are all changed together)
    const drawThumb = (it, vid) => {
      const vw = vid.videoWidth, vh = vid.videoHeight; if (!vw || !it.canvas) return;
      const k = Math.min(1, 288 / Math.max(vw, vh)), c = it.frame || (it.frame = document.createElement('canvas')); c.width = Math.max(1, Math.round(vw * k)); c.height = Math.max(1, Math.round(vh * k)); it.size = [vw, vh];
      try { c.getContext('2d').drawImage(vid, 0, 0, c.width, c.height); } catch { /* not drawable */ } paintThumb(it);
    };
    const paintThumb = (it) => {
      const c = it.frame, cr = it.crop; if (!c || !it.canvas) return;
      try { if (!cr.avg && (cr.fill === 0 || cr.fill === 4)) cr.avg = skinAvgOf(c); skinCropDraw(it.canvas.getContext('2d'), c, c.width, c.height, { ...cr, mem: undefined }, 96, cr.avg); } catch { /* not drawable */ }
    };
    // 1.81.143 全部看全身: every one of them at once; a second tap gives each the place it had
    const wide = (it) => !!it.size && skinCropIsWhole(it.crop, ...it.size), fit = (it) => { it.before = { ...it.crop }; Object.assign(it.crop, { u: .5, v: .5, z: skinCropWhole(...it.size) }); paintThumb(it); };
    const allWhole = h('button', { type: 'button', class: 'btn sm skv-whole', 'aria-pressed': 'false', disabled: true, onclick: () => {
      const mine = items.filter((it) => it.size && it.state !== 'gone' && it.state !== 'done'), on = mine.every(wide);
      mine.forEach((it) => { if (!on) { if (!wide(it)) fit(it); } else { Object.assign(it.crop, it.before ? { u: it.before.u, v: it.before.v, z: it.before.z } : { u: .5, v: .5, z: 1 }); it.before = null; paintThumb(it); } }); paintAll();
    } }, '全部看全身');
    const paintAll = () => { const mine = items.filter((it) => it.size && it.state !== 'gone'); allWhole.disabled = running || !mine.length; allWhole.setAttribute('aria-pressed', String(mine.length > 0 && mine.every(wide))); };
    const rowOf = (it) => {
      const st = h('span', { class: 'hint skv-batch-st' });
      const adj = h('button', { type: 'button', class: 'btn sm', 'aria-label': `調整「${it.f.name}」` }, '調整');
      const del = h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': `不要「${it.f.name}」` }, '✕');
      const again = h('button', { type: 'button', class: 'btn sm', hidden: true }, '照樣轉');
      const over = h('button', { type: 'button', class: 'btn sm', hidden: true, name: 'batch-replace' }, '覆蓋');      // (1.81.71)
      const row = h('div', { class: 'skv-batch-row' }, thumbOf(it), h('div', { class: 'skv-batch-txt' }, h('b', null, it.f.name), st), h('div', { class: 'skv-batch-acts' }, over, again, adj, del));
      it.paint = () => {
        const txt = { wait: '讀取中…', bad: it.gif ? '這個動圖讀不出來。' : SKIN_NO_READ.split('。')[0] + '。', ready: `${it.dur.toFixed(1)} 秒${it.dur > 10.05 ? `（用 ${it.start.toFixed(1)}–${(it.start + it.len).toFixed(1)} 秒）` : ''}`,
          now: '轉檔中…', done: '已上傳 ✓', fail: `沒轉成：${it.err || ''}`, gone: '' }[it.state];
        st.textContent = it.known && !it.force && it.state === 'ready' ? `已經上傳過（「${it.known.name}」），會略過` : it.replace && it.state === 'ready' ? `會覆蓋「${it.known.name}」` : txt;
        row.classList.toggle('is-skip', !!(it.known && !it.force) || it.state === 'bad');
        row.classList.toggle('is-done', it.state === 'done');
        again.hidden = over.hidden = !(it.known && !it.force && it.state === 'ready') || running;
        adj.disabled = del.disabled = running || it.state !== 'ready' && it.state !== 'bad';
        if (it.state === 'gone') row.remove();
        if (dlg) paintCount();
      };
      again.onclick = () => { it.force = true; it.paint(); };
      over.onclick = () => { it.force = true; it.replace = true; it.paint(); };
      del.onclick = () => { it.state = 'gone'; it.paint(); };
      adj.onclick = async () => {
        const r = await skinVideoPrepare(it.f, { only: true, crop: it.crop, start: it.start, bg: it.clip ? it.clip.bg : undefined });
        if (!r) return;
        it.crop = r.crop; it.start = r.start; it.before = null; if (it.clip && r.bg) it.clip.bg = r.bg; it.paint();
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
    const asLast = (it) => { if (it.size && lsGet(SKIN_WHOLE) === '1') fit(it); };
    const readGif = async (it) => {                           // 1.79.8: a GIF is read into its own canvas, which it is made from later
      try {
        const clip = skinGifClip(it.f); clip.bg = skinGifBgPick(); await clip.ready;
        it.clip = clip; it.dur = clip.duration; it.len = Math.min(10, it.dur);
        clip.currentTime = Math.min(0.5, it.len / 3); drawThumb(it, clip); asLast(it);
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
        probe.onseeked = () => { clearTimeout(timer); drawThumb(it, probe); asLast(it); end(true); };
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
        h('div', { class: 'skv-batch-all' }, allWhole, h('span', { class: 'hint' }, '每一支都縮到整個人都在圈圈裡')), list, h('label', { class: 'row-inline' }, sound, h('span', null, '保留聲音（頭像本身一律無聲，只在點開放大看時播）')), h('p', { class: 'hint skin-disclaimer' }, SKIN_DISCLAIMER_SHORT), fmtNote, prog, h('div', { class: 'skv-batch-now' }, work, recHost)),
      cancelLabel: '關閉',
      primary: { label: '全部轉成頭像影片', run: async () => {
        if (!skinVideoFormat(false)) throw new Error(SKIN_NO_MP4);
        const queue = todo();
        if (!queue.length) throw new Error(items.some((it) => it.state === 'wait') ? '影片還在讀取，等一下再按' : '沒有要轉的影片');
        { const sized = queue.filter((it) => it.size); if (sized.length) { if (sized.every(wide)) lsSet(SKIN_WHOLE, '1'); else if (!sized.some(wide)) lsSet(SKIN_WHOLE, '0'); } }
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
              const up = await upload(it.f, made, it.src);
              if (it.replace && it.known) await skinReplaceWith(it.known, up);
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
// 1.81.113 (使用者 2026-12-27 13:19 的錄影：5 秒的影片轉完只剩 1.4 秒): what was made is compared with the part that was chosen. Much shorter =
// something stopped it (the page was left, the phone paused the video): made again, up to twice — the sound is on by then, so it starts at once —
// the last time without the sound; still short, it is not sent and the reason is said. A video whose length nobody knows is taken as it is.
async function skinVideoEncode(v, start, len, keepSound, crop, onTick, host = null) {
  const total = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0, want = total ? Math.min(len, total - start) : 0;
  const trail = (t) => { if (typeof window.pwTrail === 'function') window.pwTrail(`頭像影片：${t}`); };
  let sound = keepSound, blind = false, got = 0;
  for (let k = 0; k < 3; k += 1) {
    if (k) {
      if (document.hidden) await new Promise((ok) => { const back = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', back); ok(); } }; document.addEventListener('visibilitychange', back); });
      v.pause(); v.currentTime = start;
      await new Promise((ok) => { v.onseeked = () => { v.onseeked = null; ok(); }; setTimeout(ok, 3000); });
    }
    let made = null;
    try { made = await skinVideoRecord(v, start, len, sound, crop, onTick, host); } catch (e) { if (!e.again || k === 2) throw e; trail(`${e.message.slice(0, 20)}…，再轉一次`); continue; }      // (it did not start: a phone busy with something else)
    const seen = await skinVideoCheck(made.blob), short = want > 0 && made.dur < want - Math.max(0.5, want * 0.12);
    if (seen && !short) return made.out();
    blind = !seen; got = made.dur;
    trail(blind ? '轉出來沒有畫面，再轉一次' : `只轉到 ${got.toFixed(1)}／${want.toFixed(1)} 秒（${made.why || ''}），再轉一次`);
    if (blind || k === 1) sound = false;
  }
  if (blind) throw new Error('這台裝置轉出來的影片沒有畫面，所以沒有上傳。請再試一次，或改用電腦的 Chrome 或 Edge 上傳這支影片。');
  throw new Error(`只轉到 ${got.toFixed(1)} 秒（要 ${want.toFixed(1)} 秒），所以沒有上傳。請停在這個畫面再按一次，或改用電腦上傳這支影片。`);
}
// 1.81.61: how long each step of starting a recording took, into the diagnostic trail when one is slow (the 1.2 s pause after 轉成頭像影片 on the
// iPhone, 12/15 and 12/18: which step it is — the sound, the recorder, the video starting — shows the next time it happens)
function skinStep(what, t0) { const ms = performance.now() - t0; if (ms > 150 && typeof window.pwTrail === 'function') window.pwTrail(`頭像影片：${what} ${(ms / 1000).toFixed(1)} 秒`); return ms; }
function skinVideoRecord(v, start, len, keepSound, crop, onTick, host) {
  const tAll = performance.now();
  const vw = v.videoWidth, vh = v.videoHeight;
  if (!vw || !vh) throw new Error(SKIN_NO_READ);
  const N = 320, c = document.createElement('canvas'); c.width = N; c.height = N;
  c.className = 'skv-rec-out'; c.setAttribute('aria-hidden', 'true');
  if (!host) c.classList.add('is-floating');
  const g = c.getContext('2d');
  if (!c.captureStream) throw new Error(SKIN_NO_MP4);
  const cz = { u: 0.5, v: 0.5, z: 1, fill: 0, ...(crop || {}), mem: {} };
  let avg = null;
  const stream = c.captureStream(30);
  const fmt = skinVideoFormat(keepSound);
  if (!fmt) throw new Error(SKIN_NO_MP4);
  let audio = false;
  if (fmt.audio) {
    const tA = performance.now();
    const rig = skinAudioRig(v);
    skinStep('接上聲音', tA);
    const tr = rig && rig.dest.stream.getAudioTracks()[0];
    if (tr) { stream.addTrack(tr); audio = true; }
  }
  v.muted = !audio; v.loop = false;
  const mimeType = audio ? fmt.type : (skinVideoFormat(false) || fmt).type;
  const tR = performance.now();
  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 700000, audioBitsPerSecond: 64000 });
  skinStep('準備錄影', tR);
  const vtrack = stream.getVideoTracks()[0];
  (host || document.body).appendChild(c);
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const draw = () => { if (!avg && (cz.fill === 0 || cz.fill === 4)) avg = skinAvgOf(v); skinCropDraw(g, v, vw, vh, cz, N, avg); if (vtrack && vtrack.requestFrame) { try { vtrack.requestFrame(); } catch { /* not needed here */ } } };
  const tP = performance.now();
  const playing = v.play();                                   // (still inside the tap)
  skinStep('開始播放', tP);
  // 1.81.113: where the picture really is. Switching the sound on makes an iPhone start the video about 1.5 s late; until then its
  // currentTime runs ahead of the picture, then stands still until the picture has caught up. The old rule 「stood still for 0.8 s = the video
  // is over」 took that for the end. The pictures' own times are used wherever a browser gives them (iPhone: iOS 15.4 and later).
  const real = typeof v.requestVideoFrameCallback === 'function', total = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
  const next = (f) => (real ? v.requestVideoFrameCallback((now, m) => f(m && Number.isFinite(m.mediaTime) ? m.mediaTime : v.currentTime)) : requestAnimationFrame(() => f(v.currentTime)));
  return (async () => {
    try { await playing; } catch { v.muted = true; await v.play(); }
    // the recording starts with the first picture that moves (it used to start with the late start's still second and a half)
    const first = await new Promise((ok) => {
      let was = null, over = false;
      const done = (t) => { if (!over) { over = true; clearTimeout(late); ok(t); } };
      const late = setTimeout(() => done(null), 8000);
      const see = (t) => { if (over) return; if (was !== null && t > was + 0.001 && t < was + 1) return done(t); was = t; next(see); };
      next(see);
    });
    if (first === null) throw Object.assign(new Error('這支影片在這台裝置沒有動起來，所以沒有上傳。請再按一次「轉成頭像影片」。'), { again: true });
    skinStep('影片開始動', tP); skinStep('按下去到開始錄', tAll);
    let poster = null, far = first, why = '';                  // (far: the furthest picture seen; why: what ended it, for the 診斷紀錄 when it is too short)
    const end = start + len, stop = total ? Math.min(end, total) : end;
    draw(); rec.start(200);
    await new Promise((ok) => {
      let over = false, seen = performance.now(), moved = seen, clock = v.currentTime;
      const nearEnd = () => !total || far >= stop - 0.6;
      const finish = (w) => { if (over) return; over = true; why = typeof w === 'string' ? w : '播完'; clearInterval(watch); clearTimeout(longest); v.removeEventListener('ended', finish); ok(); };
      // (a phone that does not say when a video ended: no new picture and the clock stands, at its end. In the middle it is only waiting:
      // up to 6 s, or not at all when the page has been left)
      const watch = setInterval(() => {
        const now = performance.now(), ct = v.currentTime;
        if (Math.abs(ct - clock) > 0.001) { clock = ct; moved = now; }
        const still = now - Math.max(seen, moved);
        if (v.ended) finish(); else if (still > 6000 || (still > 800 && (nearEnd() || document.hidden))) finish(`停在 ${far.toFixed(1)} 秒不動`);
      }, 200);
      const longest = setTimeout(() => finish('等太久'), (len + 12) * 1000);
      const tick = (t) => {
        if (over) return;
        if (t < far - 0.2) { if (real || nearEnd()) return finish(`從 ${far.toFixed(1)} 回到 ${t.toFixed(1)} 秒`); far = t; }            // back at its start: it went round (a clock alone may only have been put right)
        draw(); seen = performance.now(); if (t > far) far = t;
        if (!poster && t >= start + Math.min(0.6, len / 3)) poster = c.toDataURL('image/jpeg', 0.85);
        onTick(Math.min(len, Math.max(0, t - start)));
        if (t >= end - 0.03 || v.ended) return finish('到了');
        next(tick);
      };
      next(tick);
      v.addEventListener('ended', finish);
    });
    const dur = Math.max(0.5, Math.min(len, far - first + 1 / 30));
    v.pause();
    await new Promise((ok) => { rec.onstop = ok; rec.stop(); });
    poster = poster || c.toDataURL('image/jpeg', 0.85);
    c.remove();
    const blob = new Blob(chunks, { type: 'video/mp4' });
    if (blob.size < 2000) throw Object.assign(new Error('縮小影片失敗，請再試一次（或換一台裝置上傳）'), { again: true });
    const out = async () => {
      const pc = document.createElement('canvas'); pc.width = 48; pc.height = 48;
      const pimg = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = poster; });
      if (pimg) pc.getContext('2d').drawImage(pimg, 0, 0, 48, 48);
      return { data: await skinDataUrl(blob, 'video/mp4'), poster, dur: Math.round(dur * 100) / 100, audio, color: pimg ? skinColorOf(pc) : null };
    };
    return { blob, audio, dur, why, out };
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
// a video's or GIF's own page (from the picture box or the large view): see it, rename it, and its actions (設為頭像, 配色, 刪除)
function skinMotionEditor(im, { onSaved, actions } = {}) {
  const media = im.kind === 'video'
    ? h('video', { class: 'ske-motion', poster: skinUrl(im.poster), style: `background-image:url("${skinUrl(im.poster)}")`, muted: '', loop: '', autoplay: '', playsinline: '', 'webkit-playsinline': '' })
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
      h('p', { class: 'hint' }, im.kind === 'video' ? `${im.dur ? `${im.dur} 秒` : '影片'}${im.audio ? '，有聲音（放大看時按 🔇 才播）' : '，無聲'}。頭像只用影片和動圖，背景維持照片。` : '動圖。頭像只用影片和動圖，背景維持照片。'),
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
          // 1.81.71 (使用者 2026-12-22 12:41：重複上傳影片時可以覆蓋掉): 覆蓋原本的 (the new one takes its place, name, 分類 and every page that
          // used it), 再加一支 (keep both) or 略過
          const again = known ? await skinAgainChoice(f, known) : 'add';
          if (!again) { same.push(known.name); continue; }
          const v = await skinVideoPrepare(f);
          if (!v) continue;
          label(`上傳中 ${n + 1}／${rest.length}`);
          const made = await addVideo(f, v, src);
          if (again === 'replace') { await skinReplaceWith(known, made); sk = S.st.prefs.skin; }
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
          skinMotion(im) ? h('span', { class: 'skin-badge kind', title: im.kind === 'video' ? (im.audio ? '影片（有聲音）' : '影片（沒有聲音）') : '動圖' }, im.kind === 'video' ? `▶ ${im.dur ? `${Math.round(im.dur)}″` : ''}${im.audio ? ' ♪' : ''}` : 'GIF') : null,
          fresh ? h('span', { class: 'skin-badge new' }, '新') : null,
          sk.image === im.id ? h('span', { class: 'skin-badge default', title: '預設' }, '★') : null),
        h('span', { title: im.name }, im.name),
        // 1.78.4 輪播清單: does this picture take part in the rotation of the background / of the avatar
        h('div', { class: 'skin-pool' },
          skinMotion(im) ? null : h('label', { title: '參與背景的「每天隨機換／每頁不同」' }, h('input', { type: 'checkbox', 'aria-label': `「${im.name}」參與背景輪播`, checked: !(sk.skip_bg || []).includes(im.id), onchange: (e) => pool('skip_bg', im.id, e.target.checked) }), '背景'),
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
    h('label', { class: 'row-inline' }, h('input', { type: 'checkbox', name: 'vid-sound', checked: lsGet('pw_vid_sound') === '1', onchange: (e) => { lsSet('pw_vid_sound', e.target.checked ? '1' : '0'); } }),
      h('span', null, '放大看影片時直接播聲音（這台裝置；別的 App 的音樂會先暫停。沒勾：先靜音，按 🔇 才有聲音）')),
    skinPhone() && !window.PW_PHONE ? skinKeptRow() : '',              // (1.80.4: '' — box.append shows null as the word "null"; 1.81.21: the 用戶版 has them all on the phone)
    check('經典風也用卡片：每一區放在淡色卡片上，照片當背景時字更清楚（只在經典風）', 'classic_cards'),
    readRow()];
  box.append(
    part('style', '風格與配色', true, ...styleKids),
    part('gallery', '角色圖片', true,
    h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '角色圖片'), h('p', { class: 'hint skin-av-status', id: 'skin-av-status', role: 'status' }, SKIN_AV_STATUS || '頭像狀態：檢查中…'), count, skinMediaUsage(), skinThumbBadRow(), poolBar, galBar.el, gallery, file,
      h('span', { class: 'hint' }, '可以放動漫角色、偶像照片等自己的圖片。去背的 PNG 最適合「角落立牌」；風景或寬圖適合「整頁背景」。圖片存在帳本裡；備份時每張圖只在備份資料夾的 skin 裡存一次（備份檔不會變大），「下載備份檔」則把圖片包在檔案裡，適合換電腦。點一下照片進到編輯畫面：可以裁切、旋轉、去背、調色、加貼紙描邊，也在那裡「★ 設為預設」、「🎨 配色」（把介面顏色換成那張圖的主色）或刪除。剛上傳的照片排在最前面、標「新」；上傳前會先比對，已經有的照片不會重複上傳。'),
      (sk.images || []).some((x) => x.kind === 'video') || Object.values(sk.av_crop || {}).some((v) => v.length === 5 && v[3] === 0 && v[2] < 100) ? h('div', { class: 'row-inline' }, h('button', { type: 'button', class: 'btn sm', id: 'skin-mend', onclick: () => needScript('app-skin-ext.js').then(() => skinMendDialog()).catch(fail) }, '把旁邊的空白補起來')) : null,      // 1.81.142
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
    part('lines', '角色台詞', false, skinLinesEditor(sk, save)),                   // 1.81.51
    part('pages', '每一頁用哪張', false,
    h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '每一頁用哪張'), pages,
      h('span', { class: 'hint' }, '每一頁可以指定自己的圖片，或不顯示；沒指定的照「換圖」的設定。'))));
  return box;
}
function skinPartOpen(key, dflt) {
  try { const v = JSON.parse(localStorage.getItem(SKIN_PARTS_KEY) || '{}'); return typeof v[key] === 'boolean' ? v[key] : dflt; } catch { return dflt; }
}
function skinPartKeep(key, open) {
  try { const v = JSON.parse(localStorage.getItem(SKIN_PARTS_KEY) || '{}'); v[key] = open; localStorage.setItem(SKIN_PARTS_KEY, JSON.stringify(v)); } catch { /* not kept */ }
}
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
// 1.81.51 (使用者 2026-12-17：角色說的話可以自己加，不同角色不同台詞): 設定 → 角色圖片 → 角色台詞. One line a sentence, for every character or for
// one (a picture's 分類); kept with the book (skin.lines), so the phone and the computer say the same. 角色陪記帳 (app-entryhelp.js) picks
// the character's own lines, else the ones for every character, else its built-in ones. {天} becomes the days in a row.
function skinLinesEditor(sk, save) {
  // 1.81.52 (使用者 2026-12-17：角色台詞可以分場合): 記完一筆 (key: the character), 連續天數 ("streak:" + the character), 太久沒記帳 ("lapse:" + it)
  const groups = [...new Set((sk.images || []).map((im) => im.group).filter(Boolean))].sort();
  const OCC = [['', '記完一筆', '今天也辛苦了！'], ['streak:', '連續記帳', '連續 {天} 天了，好棒！'], ['lapse:', '太久沒記帳', '已經 {天} 天沒記了，想你喔～']];
  let who = '', occ = '';
  const key = () => occ + who;
  const all = () => ({ ...(((skinNow() || {}).lines) || {}) });
  const area = h('textarea', { rows: 5, maxlength: 900, name: 'skin-lines', 'aria-label': '台詞，一行一句' });
  const status = h('span', { class: 'hint skin-lines-status', role: 'status' });
  const fill = () => { area.value = (all()[key()] || []).join('\n'); area.placeholder = `一行一句，例如：\n${OCC.find(([k]) => k === occ)[2]}`; status.textContent = ''; };
  const sel = groups.length ? h('select', { name: 'skin-lines-who', 'aria-label': '哪個角色的台詞', onchange: (e) => { who = e.target.value; fill(); } },
    h('option', { value: '' }, '所有角色'), ...groups.map((g) => h('option', { value: g }, g))) : null;
  const seg = h('div', { class: 'seg skin-lines-occ', role: 'group', 'aria-label': '什麼時候說' }, OCC.map(([k, l]) => h('button', { type: 'button', 'data-occ': k, 'aria-pressed': String(k === occ),
    onclick: (e) => { occ = k; e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.occ === k))); fill(); } }, l)));
  area.addEventListener('change', () => {
    const v = area.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 20).map((x) => x.slice(0, 40));
    const next = all();
    if (v.length) next[key()] = v; else delete next[key()];
    save({ lines: next }, { now: true });
    const where = [OCC.find(([k]) => k === occ)[1], who].filter(Boolean).join('、');
    status.textContent = v.length ? `已存 ${v.length} 句（${where}）` : '已清空：改用內建的話';
  });
  fill();
  return h('div', { class: 'field skin-lines' }, h('span', { style: 'font-weight:500' }, '角色陪記帳時說的話'), seg, sel, area, status,
    h('span', { class: 'hint' }, `分三種場合：記完一筆、連續記帳（2 天以上，{天} = 連續天數）、太久沒記帳（3 天以上沒記，{天} = 幾天沒記）。一行一句、最多 20 句。${groups.length ? '選了某個角色（圖片的分類）就只用在那個角色；那個角色沒寫的用「所有角色」的，' : ''}連續記帳沒寫就用記完一筆的，都沒寫就用內建的話。要打開「設定 → 外觀 → 角色陪記帳」。`));
}
