'use strict';
/* 1.81.142 (使用者 2027-01-01 20:06「為了看到全身 就無可避免有旁邊會留白的區域…有很多影片上傳的都有這個問題」): the blank beside a picture that is shown smaller than the circle is filled with the picture itself going
   on — the colours of its edge drawn outwards, softer the further they go, so a horizon or a row of lights goes on at its height — instead of one flat colour (空白處：延伸). Nothing of the picture is changed, and nothing that
   could be told apart is added: it is far too soft for that. In a video every frame has its own. Also here: finding the videos that were made with flat bars before, and making them again with this. Read when it is needed. */
const skxCv = (mem, k, w, h) => { let c = mem[k]; if (!c) { c = mem[k] = document.createElement('canvas'); c.g = c.getContext('2d'); } if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else { c.g.globalCompositeOperation = 'source-over'; c.g.globalAlpha = 1; c.g.clearRect(0, 0, w, h); } c.g.imageSmoothingEnabled = true; c.g.imageSmoothingQuality = 'high'; return c; };
// g: N × N; src's rectangle x0,y0,w,h (its own px) goes to dx,dy,dw,dh. mem: kept between the frames of one video (the soft colours then glide instead of flickering); {} for a single picture
// (what lies under the picture is drawn anew for every third frame: it is soft and glides, nobody sees the difference, and a phone that is recording has the time for something else)
function skinExtDraw(g, src, x0, y0, w, h, dx, dy, dw, dh, N, mem = {}) {
  const key = [x0, y0, w, h, dx, dy, dw, N].map(Math.round).join(), glide = mem.key === key && mem.mid, L = dx > .5, T = dy > .5, Rt = N - dx - dw > .5, B = N - dy - dh > .5, over = SKX_SOFT * Math.min(dw, dh); mem.key = key;
  if (!glide || (mem.n = (mem.n || 0) + 1) % 3 === 0) { const u = skxCv(mem, 'under', N, N); skxUnder(u.g, src, x0, y0, w, h, dx, dy, dw, dh, N, mem, glide, over); }
  g.drawImage(mem.under, 0, 0);
  const p = skxCv(mem, 'pic', Math.max(1, Math.round(dw)), Math.max(1, Math.round(dh))), s = p.g; s.drawImage(src, x0, y0, w, h, 0, 0, p.width, p.height); s.globalCompositeOperation = 'destination-in';        // its own edge melts into it
  const fade = (q, n, a, b) => { const f = Math.min(.5, over / n); q.addColorStop(0, a ? 'rgba(0,0,0,0)' : '#000'); q.addColorStop(f, '#000'); q.addColorStop(1 - f, '#000'); q.addColorStop(1, b ? 'rgba(0,0,0,0)' : '#000'); s.fillStyle = q; s.fillRect(0, 0, p.width, p.height); };
  if (L || Rt) fade(s.createLinearGradient(0, 0, p.width, 0), p.width, L, Rt); if (T || B) fade(s.createLinearGradient(0, 0, 0, p.height), p.height, T, B);
  g.drawImage(p, dx, dy);
}
const SKX_SOFT = .05, SKX_FAR = .75;
// somebody who touches the upper or lower edge would be drawn on above the head: where both sides of the line are alike and the middle is not, the middle is bridged (1.81.143: also when it is only a little different — a face before a light wall made a pale streak above the head). d: a row of R colours
function skxBridge(d, R) {
  const gap = (a, b) => Math.max(...[0, 1, 2].map((k) => Math.abs(d[a * 4 + k] - d[b * 4 + k])));
  for (let a = 0; a < R - 2; a++) { if (gap(a, a + 1) < 5) continue; let best = 0; for (let b = a + 2; b < R; b++) if (gap(a, b) < 34) best = b; if (!best) continue;
    let out = 0; for (let x = a + 1; x < best; x++) out = Math.max(out, gap(a, x)); if (out < 12) continue; for (let x = a + 1; x < best; x++) for (let k = 0; k < 3; k++) d[x * 4 + k] = d[a * 4 + k] + (d[best * 4 + k] - d[a * 4 + k]) * (x - a) / (best - a); a = best - 1; }
}
function skxUnder(g, src, x0, y0, w, h, dx, dy, dw, dh, N, mem, glide, over) {
  const R = 16, big = skxCv(mem, 'big', 96, 96), mid = glide ? mem.mid : skxCv(mem, 'mid', 32, 32), W = Math.max(1, Math.round(dw)), H = Math.max(1, Math.round(dh)), L = dx > .5, T = dy > .5, Rt = N - dx - dw > .5, B = N - dy - dh > .5;
  big.g.drawImage(src, x0, y0, w, h, 0, 0, 96, 96); mid.g.globalAlpha = glide ? .5 : 1; mid.g.drawImage(big, 0, 0, 32, 32); mid.g.globalAlpha = 1;
  const line = (k) => { const flat = k === 'l' || k === 'r', c = skxCv(mem, 'line' + k, flat ? 1 : R, flat ? R : 1); if (flat) { c.g.drawImage(mid, k === 'l' ? 0 : 30, 0, 2, 32, 0, 0, 1, R); return c; }
    c.g.drawImage(mid, 0, k === 't' ? 0 : 30, 32, 2, 0, 0, R, 1); const im = c.g.getImageData(0, 0, R, 1); skxBridge(im.data, R); c.g.putImageData(im, 0, 0); return c; }, ln = { l: L && line('l'), r: Rt && line('r'), t: T && line('t'), b: B && line('b') };
  // far from the picture: its edges drawn straight out to all sides (the corners: the corner's colour), at so few dots that it is only soft colour
  const E = Math.max(12, Math.min(64, Math.round(N / (Math.max(dw, dh) / 16)))), e = skxCv(mem, 'far', E, E), f = e.g, q = E / N, X = [0, Math.round(dx * q), Math.round((dx + dw) * q), E].map((v) => Math.max(0, Math.min(E, v))), Y = [0, Math.round(dy * q), Math.round((dy + dh) * q), E].map((v) => Math.max(0, Math.min(E, v)));
  f.imageSmoothingEnabled = true; f.drawImage(mid, X[1], Y[1], Math.max(1, X[2] - X[1]), Math.max(1, Y[2] - Y[1]));
  const put = (c, sx, sy, sw, sh, a, b) => { if (X[a + 1] > X[a] && Y[b + 1] > Y[b]) f.drawImage(c, sx, sy, sw, sh, X[a], Y[b], X[a + 1] - X[a], Y[b + 1] - Y[b]); };
  if (L) put(ln.l, 0, 0, 1, R, 0, 1); if (Rt) put(ln.r, 0, 0, 1, R, 2, 1); if (T) put(ln.t, 0, 0, R, 1, 1, 0); if (B) put(ln.b, 0, 0, R, 1, 1, 2);
  if (T) f.drawImage(ln.t, 0, 0, R, 1, X[1], Y[1], Math.max(1, X[2] - X[1]), 1); if (B) f.drawImage(ln.b, 0, 0, R, 1, X[1], Math.max(Y[1], Y[2] - 1), Math.max(1, X[2] - X[1]), 1);      // (1.81.143: nor does somebody shine through from under the picture's own edge)
  if (T && L) put(ln.t, 0, 0, 1, 1, 0, 0); if (T && Rt) put(ln.t, R - 1, 0, 1, 1, 2, 0); if (B && L) put(ln.b, 0, 0, 1, 1, 0, 2); if (B && Rt) put(ln.b, R - 1, 0, 1, 1, 2, 2);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(e, .5, .5, E - 1, E - 1, 0, 0, N, N);
  const side = (k) => {                                                    // and close to it: the same line, finer, going over into that
    const flat = k === 'l' || k === 'r', room = Math.ceil(Math.min((k === 'l' ? dx : k === 'r' ? N - dx - dw : k === 't' ? dy : N - dy - dh), Math.max(dw, dh)) + over), c = skxCv(mem, 'e' + k, flat ? room : W, flat ? H : room), s = c.g, a = k === 'l' || k === 't' ? room : 0, b = k === 'l' || k === 't' ? room * (1 - SKX_FAR) : room * SKX_FAR;
    if (flat) s.drawImage(ln[k], 0, .5, 1, R - 1, 0, 0, c.width, c.height); else s.drawImage(ln[k], .5, 0, R - 1, 1, 0, 0, c.width, c.height);
    const z = flat ? s.createLinearGradient(a, 0, b, 0) : s.createLinearGradient(0, a, 0, b); z.addColorStop(0, '#000'); z.addColorStop(.3, 'rgba(0,0,0,.85)'); z.addColorStop(1, 'rgba(0,0,0,0)'); s.globalCompositeOperation = 'destination-in'; s.fillStyle = z; s.fillRect(0, 0, c.width, c.height);
    g.drawImage(c, k === 'l' ? dx + over - room : k === 'r' ? dx + dw - over : dx, k === 't' ? dy + over - room : k === 'b' ? dy + dh - over : dy);
  };
  if (L) side('l'); if (Rt) side('r'); if (T) side('t'); if (B) side('b');
}
// a picture that is cut out has nothing at its edge that could go on: then the blank is its own colour, as before
const skxClear = (src, w, h) => { try { const c = skxCv({}, 'c', 16, 16); c.g.drawImage(src, 0, 0, w, h, 0, 0, 16, 16); const d = c.g.getImageData(0, 0, 16, 16).data; let n = 0; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((!x || !y || x === 15 || y === 15) && d[(y * 16 + x) * 4 + 3] < 250) n += 1; return n > 6; } catch { return true; } };
// what will be seen (or made), drawn over the picture or the video while it is being placed. on(): is it wanted right now
function skinExtOver(box, v, crop, dims, on = () => true) {
  const c = h('canvas', { class: 'skv-crop-ext', width: 320, height: 320, hidden: true, 'aria-hidden': 'true' }), mem = {}, film = v.tagName !== 'IMG'; let last = 0, clear = null; v.after(c);
  const draw = () => { const d = dims(); if (!d || crop.fill !== 4 || !on()) { c.hidden = true; return; } if (clear == null) clear = !film && skxClear(v, ...d); if (clear) { c.hidden = true; return; } try { c.g = c.g || c.getContext('2d'); skinCropDraw(c.g, v, d[0], d[1], { ...crop, mem }, 320, null); c.hidden = false; } catch { c.hidden = true; } };
  const tick = (t) => { if (last && !box.isConnected) return; if (t - last > 66) { last = t; if (crop.fill === 4 && !document.hidden) draw(); } requestAnimationFrame(tick); }; if (film) requestAnimationFrame(tick); draw(); return draw;
}
// a picture of the book (a video: its still picture) whole in the middle of a square four times its size, the rest filled: what an avatar that is only placed, not made again, has behind it (skin.css .cropped[data-ext])
const SKX_STILL = new Map();
async function skinExtStill(id) {
  if (SKX_STILL.has(id)) return SKX_STILL.get(id); const im = ((skinNow() || {}).images || []).find((x) => x.id === id), from = im && im.kind === 'video' ? im.poster : id, pic = from && await skxLoad(skinUrl(from)); if (!pic) return null;
  const w = pic.naturalWidth, h = pic.naturalHeight, N = 320, k = N / 4 / Math.max(w, h), c = document.createElement('canvas'); c.width = c.height = N; if (!w || !h || skxClear(pic, w, h)) { SKX_STILL.set(id, null); return null; }
  try { skinExtDraw(c.getContext('2d'), pic, 0, 0, w, h, (N - w * k) / 2, (N - h * k) / 2, w * k, h * k, N); SKX_STILL.set(id, c.toDataURL('image/jpeg', .8)); } catch { return null; }
  if (SKX_STILL.size > 40) SKX_STILL.delete(SKX_STILL.keys().next().value); return SKX_STILL.get(id);
}
const skxLoad = (u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = u; });

// ---- the ones made before, with flat bars in them
// src: a still picture, square. -> { box: [x, y, w, h] in parts of it, color: [r, g, b] } or null: bars of one colour over the whole height on the left and right (or the whole width, above and below)
function skinBars(src) {
  const n = 160, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); let d; try { g.drawImage(src, 0, 0, n, n); d = g.getImageData(0, 0, n, n).data; } catch { return null; }
  const at = (x, y) => (y * n + x) * 4, near = (i, q, t) => Math.abs(d[i] - q[0]) <= t && Math.abs(d[i + 1] - q[1]) <= t && Math.abs(d[i + 2] - q[2]) <= t;
  const look = (flip) => {                                                 // flip: rows instead of columns
    const px = (a, b) => (flip ? at(b, a) : at(a, b)), mean = (a) => { const s = [0, 0, 0]; for (let b = 0; b < n; b += 2) for (let k = 0; k < 3; k++) s[k] += d[px(a, b) + k]; return s.map((v) => v / (n / 2)); };
    const plain = (a, q) => { let bad = 0; for (let b = 0; b < n; b += 2) if (!near(px(a, b), q, 11)) bad += 1; return bad <= 1; }, run = (from, step) => { const q = mean(from); let k = 0; while (k < n * .45 && plain(from + step * k, q)) k += 1; return [k, q]; };
    const [l, ql] = run(0, 1), [r, qr] = run(n - 1, -1); if (l + r < n * .06 || l + r > n * .8) return null; if (l > 1 && r > 1 && ql.some((v, k) => Math.abs(v - qr[k]) > 14)) return null;
    return { l, r, color: (l >= r ? ql : qr).map(Math.round) };
  };
  const a = look(false), b = look(true), one = a && (!b || a.l + a.r >= b.l + b.r) ? [a, 0] : b ? [b, 1] : null; if (!one) return null;
  const [m, flip] = one, cut = 1.5, lo = m.l > 1 ? (m.l + cut) / n : 0, hi = m.r > 1 ? 1 - (m.r + cut) / n : 1; return { box: flip ? [0, lo, 1, hi - lo] : [lo, 0, hi - lo, 1], color: m.color };
}
// the crop that shows such a video as it is, with its bars left out and filled again
const skinMendCrop = (b, S0) => { const [x, y, w, h] = b.box.map((v) => v * S0), m = Math.min(w, h); return { u: (S0 / 2 - x) / w, v: (S0 / 2 - y) / h, z: m / S0, fill: 4, box: [x, y, w, h] }; };
const skxPlain = (q) => q.every((v) => v < 14) || q.every((v) => v > 241);               // (black or white bars may have been chosen: found, but not ticked)
async function skinMendDialog(after) {
  const sk = skinNow() || {}, all = (sk.images || []).filter((x) => x.kind === 'video' && x.poster), found = [], list = h('div', { class: 'skm-list', role: 'group', 'aria-label': '旁邊有色塊的影片' }), said = h('p', { class: 'hint', role: 'status', style: 'margin:0' }), prog = h('p', { class: 'hint skv-prep-prog', role: 'status' });
  const work = h('video', { class: 'skv-batch-work', playsinline: '', 'webkit-playsinline': '', preload: 'auto', 'aria-hidden': 'true' }), recHost = h('div', { class: 'skv-rec-host' }); work.playsInline = true;
  let shut = false, stopAfter = false, bg = null, running = false; const picked = () => found.filter((f) => f.on && !f.done);
  // pictures (and videos) that are only placed in the circle, smaller than it, with their own colour around them: nothing to be made again, only another choice
  const placed = Object.entries(sk.av_crop || {}).filter(([id, v]) => v.length === 5 && v[3] === 0 && v[2] < 100 && (sk.images || []).some((x) => x.id === id)).map(([id]) => id), also = h('input', { type: 'checkbox', name: 'skm-placed', checked: true, onchange: () => count() });
  const toBg = h('button', { type: 'button', class: 'btn', hidden: true, onclick: () => { bg = skinToBackground({ media: [work, recHost], prog, stop: () => { stopAfter = true; } }); dlg.close(); } }, '到背景繼續');
  const count = () => { const p = picked(), s = Math.round(p.reduce((a, f) => a + (Number(f.im.dur) || 10) + 2, 0)); const b = dlg.querySelector('button[type=submit]'); b.textContent = p.length ? `補這 ${p.length} 支` : '補起來'; b.disabled = running || !(p.length || (placed.length && also.checked));
    if (!running) said.textContent = !found.length ? '沒有找到旁邊有色塊的影片。' : `找到 ${found.length} 支。圖是補好以後的樣子，不要補的點一下取消${p.length ? `；${p.length} 支大約要 ${s < 90 ? `${s} 秒` : `${Math.round(s / 60)} 分鐘`}` : ''}。`; };
  const tile = (f) => { const c = h('canvas', { width: 160, height: 160, 'aria-hidden': 'true' }), N = 160, cr = skinMendCrop(f.b, f.pic.naturalWidth || 320); skinCropDraw(c.getContext('2d'), f.pic, f.pic.naturalWidth, f.pic.naturalHeight, cr, N, null);
    f.el = h('button', { type: 'button', class: 'skm-one', 'aria-pressed': String(f.on), 'aria-label': f.im.name, title: f.im.name, onclick: () => { if (running || f.done) return; f.on = !f.on; f.el.setAttribute('aria-pressed', String(f.on)); count(); } }, c, h('span', null, f.im.name)); list.append(f.el); };
  const dlg = openDialog({ title: '把旁邊的空白補起來', wide: true, extraFoot: toBg, cancelLabel: '關閉',
    body: h('div', { class: 'rows skv-batch', style: 'padding:0;max-width:none' }, said, list, placed.length ? h('label', { class: 'row-inline' }, also, h('span', null, `另外 ${placed.length} 張在圈圈裡縮小過的，旁邊也改成「延伸」（馬上好）`)) : null, h('p', { class: 'hint', style: 'margin:0' }, '只補旁邊，影片中間的畫面不動。名稱、分類、用到它的頁面都照舊。要一支一支播一遍才做得出來，請停在這個畫面，或按「到背景繼續」。'), prog, h('div', { class: 'skv-batch-now' }, work, recHost)),
    primary: { label: '補起來', run: async () => {
      const queue = picked();
      const others = async () => { if (!placed.length || !also.checked) return; const now = { ...((skinNow() || {}).av_crop || {}) }; placed.forEach((id) => { if (now[id] && now[id].length === 5 && now[id][3] === 0) now[id] = [...now[id].slice(0, 3), 4, 2]; });
        const r = await api('PUT', '/api/settings', { skin: { av_crop: now } }); placed.length = 0; also.closest('label').remove(); skinAfterSave({ ...(skinNow() || {}), av_crop: (r && r.skin && r.skin.av_crop) || now }); };
      if (!queue.length) { if (!placed.length || !also.checked) return false; await others(); toast('改好了'); return undefined; }
      if (!skinVideoFormat(false)) throw new Error(SKIN_NO_MP4); running = true; toBg.hidden = false; count(); let ok = 0; const bad = [], awake = skinAwake();
      if (queue.some((f) => f.im.audio) && skinVideoFormat(true) && skinVideoFormat(true).audio) skinAudioRig(work); work.muted = false; { const p = work.play(); if (p && p.catch) p.catch(() => {}); }                      // (still inside the tap, as in skinVideoBatch)
      try {
        await others();
        for (const [k, f] of queue.entries()) {
          if (stopAfter || (shut && !bg)) break;
          try {
            prog.textContent = `第 ${k + 1}／${queue.length} 支：讀取中…`; const url = await skinVideoUrl(f.im.id); if (!url) throw new Error('讀不到這支影片（電腦沒開，這支手機也沒有存）');
            await new Promise((y, n) => { const t = setTimeout(() => n(new Error(SKIN_NO_READ)), 15000); work.onloadedmetadata = () => { clearTimeout(t); y(); }; work.onerror = () => { clearTimeout(t); n(new Error(SKIN_NO_READ)); }; work.src = url; });
            if (!Number.isFinite(work.duration)) { work.currentTime = 1e7; await new Promise((y) => { work.ondurationchange = () => Number.isFinite(work.duration) && y(); setTimeout(y, 4000); }); work.currentTime = 0; } work.pause(); const len = Math.min(10.5, Number.isFinite(work.duration) ? work.duration : Number(f.im.dur) || 10);
            await new Promise((y) => { if (work.currentTime < .01) { y(); return; } work.onseeked = () => y(); work.currentTime = 0; setTimeout(y, 3000); });
            const made = await skinVideoEncode(work, 0, len, !!f.im.audio, skinMendCrop(f.b, work.videoWidth), (t) => { prog.textContent = `第 ${k + 1}／${queue.length} 支：${t.toFixed(1)}／${len.toFixed(1)} 秒…`; }, recHost);
            prog.textContent = `第 ${k + 1}／${queue.length} 支：存檔中…`; const up = (await api('POST', '/api/skin/images', { name: f.im.name, data: made.data, poster: made.poster, dur: made.dur, audio: made.audio, color: made.color, ph: f.im.ph || undefined })).image;
            if (skinAway()) { await skinKeepNow(up.id, made.data); await skinKeepNow(up.poster, made.poster); } skinThumbNow(up.poster, made.poster); await skinReplaceWith(f.im, up); f.done = true; f.el.classList.add('done'); ok += 1;
          } catch (e) { bad.push(`「${f.im.name}」${e.message || e}`); f.el.classList.add('bad'); }
        }
      } finally { awake(); running = false; toBg.hidden = true; work.pause(); work.removeAttribute('src'); skinAudioDone(work); }
      const say = `補好 ${ok} 支${bad.length ? `，${bad.length} 支沒成功：${bad[0]}` : ''}${stopAfter ? '（按了停止）' : ''}`; prog.textContent = say; if (bg) bg(say); skinAfterSave({ ...(skinNow() || {}) }); if (after) after(); if (!bg && !shut) { count(); if (!bad.length) toast(say); } return bad.length ? false : undefined;
    } } });
  dlg.addEventListener('close', () => { shut = true; }); said.textContent = `看看哪幾支旁邊有色塊…`; dlg.querySelector('button[type=submit]').disabled = true;
  for (const [k, im] of all.entries()) { if (shut) return dlg; if (k % 8 === 7) said.textContent = `看看哪幾支旁邊有色塊… ${k + 1}／${all.length}`; const pic = await skxLoad(skinUrl(im.poster)), b = pic && skinBars(pic); if (b) { const f = { im, pic, b, on: !skxPlain(b.color) }; found.push(f); tile(f); } }
  if (!shut) count(); return dlg;
}
