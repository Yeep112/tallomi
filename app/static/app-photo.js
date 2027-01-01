'use strict';
/* 1.81.141 (使用者 2027-01-01 17:45, 建議 7「收據照片直接放大、轉正」), read when a photo is opened (LAZY_JS): the receipt large, in the sheet it was opened from — two fingers (a wheel, a double tap) make it larger, one
   finger moves it then; 「轉 90 度」 turns it, and it stays turned (receipts.rot: only a number beside the picture, the picture itself is not written again). A photo that is not in the book yet is turned for good.
   list: [{ src, id?, turn? }] — id: in the book; turn(blob-maker): not yet. */
function photoStage(list, at = 0) {
  let i = at, z = 1, x = 0, y = 0, W = 1, H = 1; const deg = list.map((p) => (p.id ? rcRot(p.id) : 0)), fingers = new Map();
  const im = h('img', { alt: '收據', draggable: 'false' }), away = h('p', { class: 'hint pv-away', hidden: true }, '照片在電腦上，電腦開著時才看得到。'), stage = h('div', { class: 'pv-stage', tabindex: '0', role: 'group', 'aria-label': '照片：兩指放大，按兩下放大或還原' }, im, away);
  const many = list.length > 1, pos = h('span', { class: 'num pv-n', 'aria-live': 'polite' }), B = (cls, label, words, run) => h('button', { type: 'button', class: `btn sm ${cls}`, 'aria-label': label, title: label, onclick: run }, words);
  const fit = () => { const side = deg[i] % 180 !== 0, w = (side ? im.naturalHeight : im.naturalWidth) || 1, t = (side ? im.naturalWidth : im.naturalHeight) || 1; return [w, t, Math.min(W / w, H / t)]; };
  const paint = (soft) => {
    const [w, t, s] = fit(), mx = Math.max(0, (w * s * z - W) / 2), my = Math.max(0, (t * s * z - H) / 2); x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
    im.style.transition = soft ? 'transform .18s' : 'none'; im.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) rotate(${deg[i]}deg) scale(${s * z})`; stage.classList.toggle('in', z > 1.01); out.disabled = z <= 1.01; into.disabled = z >= 7.9;
  };
  const size = () => { if (!stage.clientWidth) return; W = stage.clientWidth; H = stage.clientHeight; paint(); };
  const zoomTo = (v, cx = 0, cy = 0, soft = true) => { const was = z; z = Math.max(1, Math.min(8, v)); x = cx - (cx - x) * z / was; y = cy - (cy - y) * z / was; paint(soft); };      // (the spot under the fingers stays there)
  const go = (n) => { i = (n + list.length) % list.length; z = 1; x = y = 0; away.hidden = true; im.hidden = true; im.src = list[i].src; pos.textContent = many ? `${i + 1} / ${list.length}` : ''; };
  im.onload = () => { im.hidden = false; size(); }; im.onerror = () => { im.hidden = true; away.hidden = false; };
  const turn = () => {
    deg[i] = (deg[i] + 90) % 360; z = 1; x = y = 0; paint(true); const p = list[i], d = deg[i], k = i;
    if (p.id) { S.st.rc_rot = { ...(S.st.rc_rot || {}), [p.id]: d }; clearTimeout(p.save); p.save = setTimeout(() => api('PUT', `/api/receipts/${p.id}`, { rot: d }).catch(fail), 500); } else if (p.turned) p.turned(d, k);
  };
  const into = B('ghost', '放大', '＋', () => zoomTo(z * 1.6)), out = B('ghost', '縮小', '－', () => zoomTo(z / 1.6));
  const spot = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; }, mid = () => { const [a, b] = [...fingers.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1]) || 1]; };
  let pinch = null, from = null, tapAt = 0;
  stage.addEventListener('touchstart', (e) => { if (z > 1.01) e.stopPropagation(); }, { passive: true });                // (the sheet is pulled down by this finger only while the whole photo is in sight)
  stage.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, spot(e)); try { stage.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    if (fingers.size === 2) { const m = mid(); pinch = { z, x, y, m }; from = null; } else if (fingers.size === 1) from = { p: spot(e), x, y, t: Date.now(), moved: false };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, spot(e));
    if (pinch && fingers.size === 2) { const m = mid(), to = Math.max(1, Math.min(8, pinch.z * m[2] / pinch.m[2])), k = to / pinch.z; z = to; x = m[0] - (pinch.m[0] - pinch.x) * k; y = m[1] - (pinch.m[1] - pinch.y) * k; paint(); return; }
    if (!from) return; const p = spot(e), dx = p[0] - from.p[0], dy = p[1] - from.p[1]; if (Math.hypot(dx, dy) > 6) from.moved = true; if (z > 1.01) { x = from.x + dx; y = from.y + dy; paint(); }
  });
  const up = (e) => {
    const was = from, p = spot(e); fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; if (fingers.size) { const [q] = [...fingers.values()]; from = { p: q, x, y, t: 0, moved: true }; return; } from = null; if (!was || e.type === 'pointercancel') return;
    const dx = p[0] - was.p[0], dy = p[1] - was.p[1]; if (many && z <= 1.01 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { go(i + (dx < 0 ? 1 : -1)); return; }
    if (was.moved || Date.now() - was.t > 320) return; if (Date.now() - tapAt < 320) { tapAt = 0; if (z > 1.01) { z = 1; x = y = 0; paint(true); } else zoomTo(2.6, p[0], p[1]); } else tapAt = Date.now();
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', (e) => { e.preventDefault(); const p = spot(e); zoomTo(z * (e.deltaY < 0 ? 1.18 : 1 / 1.18), p[0], p[1], false); }, { passive: false });
  stage.addEventListener('keydown', (e) => { const k = e.key, mv = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k]; if (mv && z > 1.01) { x += mv[0] * 60; y += mv[1] * 60; paint(true); } else if (mv && many && mv[0]) go(i - mv[0]); else if (k === '+' || k === '=') zoomTo(z * 1.6); else if (k === '-') zoomTo(z / 1.6); else if (k === 'r' || k === 'R') turn(); else return; e.preventDefault(); });
  const el = h('div', { class: 'pv' }, stage, h('div', { class: 'pv-bar' }, B('', '轉 90 度', h('span', null, h('span', { 'aria-hidden': 'true' }, '↻ '), '轉 90 度'), turn), h('span', { class: 'pv-z' }, out, into), many ? h('span', { class: 'pv-z' }, B('ghost', '上一張', '‹', () => go(i - 1)), pos, B('ghost', '下一張', '›', () => go(i + 1))) : null));
  if (window.ResizeObserver) new ResizeObserver(size).observe(stage); go(i); return { el, at: () => i };
}
// the same picture turned, as a file of its own (a photo that is not in the book yet)
async function photoTurned(blob, d) {
  const url = URL.createObjectURL(blob);
  try {
    const im = await new Promise((ok, no) => { const a = new Image(); a.onload = () => ok(a); a.onerror = () => no(new Error('這張圖片打不開')); a.src = url; }), side = d % 180 !== 0, c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = side ? im.naturalHeight : im.naturalWidth; c.height = side ? im.naturalWidth : im.naturalHeight; g.translate(c.width / 2, c.height / 2); g.rotate(d * Math.PI / 180); g.drawImage(im, -im.naturalWidth / 2, -im.naturalHeight / 2);
    const out = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', .9)); return out && typeof shrinkImage === 'function' && out.size > 300 * 1024 ? shrinkImage(out) : out;
  } finally { URL.revokeObjectURL(url); }
}
