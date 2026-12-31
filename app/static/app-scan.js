/* Tallomi 1.81.131 — 掃發票，一張接一張 (使用者 2026-12-30 23:17, 建議 6「連續掃發票」), read when 掃發票 is pressed on a phone (LAZY_JS; with vendor/jsqr.js). The camera stays open: each invoice held in front of it is read by itself
   and goes on the list; at the end one of them fills the form, several are looked over and recorded together (openEntryLines, app-lines.js). What the camera sees is only looked at here, on the phone: no picture
   is kept, none is sent. The camera is let go as soon as the box is shut or another app is in front. Where it cannot be used (not allowed, no https) the photo of one works as before (scanPhoto, app-tiles.js). */
'use strict';

async function openInvoiceScan(done, photo) {
  const got = [], at = new Map(), old = new Set(), t0 = Date.now(), wait = Promise.all([needScript('vendor/jsqr.js'), entryHintsLoad().catch(() => null)]);
  const open = () => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
  let stream; try { stream = await open(); }
  catch (e) { if (Date.now() - t0 < 700 || (e && e.name === 'NotFoundError')) { photo(); return null; } stream = null; }        // (said no just now: the tap is too long ago to open the camera app by itself)
  const video = h('video', { class: 'sn-video', playsinline: '', autoplay: '', 'aria-label': '相機看到的' }); video.muted = true;
  const say = h('p', { class: 'sn-say', 'aria-live': 'polite' }, stream ? '把發票左邊的 QR code 放進框裡，讀到會自己記下來，接著放下一張。' : '相機打不開：沒有允許使用相機，或別的 App 正在用。'), list = h('ul', { class: 'sn-list' }), frame = h('div', { class: 'sn-box' }, video, h('i', { 'aria-hidden': 'true' }));
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }), live = () => stream && stream.getVideoTracks()[0], can = (k) => { const t = live(); return (t && t.getCapabilities && t.getCapabilities() || {})[k]; }; let alive = true, n = 0, quiet = 0;
  const tell = (text, bad) => { say.textContent = text; say.classList.toggle('neg', !!bad); quiet = Date.now() + 1600; };
  const paint = () => {
    list.replaceChildren(...[...got].reverse().map((x) => h('li', { class: old.has(x.number) ? 'old' : '' }, h('span', null, h('b', null, invShopName(x.seller) || (x.items[0] || {}).name || `統編 ${x.seller}`), h('small', { class: 'muted' }, `${+x.date.slice(5, 7)}/${+x.date.slice(8)}${old.has(x.number) ? '・記過了，不會再記' : ''}`)), h('b', { class: 'num' }, num(x.total, 'TWD')),
      h('button', { type: 'button', class: 'ln-x', 'aria-label': `拿掉 ${num(x.total, 'TWD')} 這張`, onclick: () => { got.splice(got.indexOf(x), 1); old.delete(x.number); paint(); } }, '×'))));
    const k = got.filter((x) => !old.has(x.number)).length, go = dlg && dlg.querySelector('button[type=submit]'); if (go) { go.textContent = k > 1 ? `掃好了（${k} 張）` : '掃好了'; go.disabled = !k; }
  };
  // one of them read before: said, and not a second time; one taken off comes back only when it was away from the camera for a moment
  const take = (inv) => {
    if (inv.right) { if (Date.now() > quiet) tell('這是右邊那個（只有品項），往左邊移一點'); return; }
    const was = at.get(inv.number) || 0, now = Date.now(), have = got.some((x) => x.number === inv.number); at.set(inv.number, now);
    if (have || now - was < 1500) { if (have && now > quiet) tell('這張讀過了，放下一張'); return; }
    got.push(inv); pwHaptic(); frame.classList.remove('hit'); void frame.offsetWidth; frame.classList.add('hit'); tell(`讀到了 ${num(inv.total, 'TWD')} 元，放下一張`); paint();
    api('GET', `/api/transactions?limit=1&q=${encodeURIComponent(invNumber(inv))}`).then((r) => { if (r && r.total > 0 && got.includes(inv)) { old.add(inv.number); tell(`${invNumber(inv)} 已經在帳本裡，不會再記`); paint(); } }, () => {});
  };
  // what is inside the frame, and the middle of it, each large and small in turn: the code of a long receipt is small, and one held close has squares so big that the reader takes them for shadows
  const ways = [[.94, 960], [.94, 540], [.6, 800], [.6, 460]];
  const look = () => {
    if (!alive) return; const W = video.videoWidth, H = video.videoHeight;
    if (W && !document.hidden && window.jsQR) { const [part, most] = ways[n++ % 4], s = Math.min(W, H) * part, k = Math.min(most, Math.round(s * 1.5)); cv.width = cv.height = k;
      try { g.drawImage(video, (W - s) / 2, (H - s) / 2, s, s, 0, 0, k, k); const code = window.jsQR(g.getImageData(0, 0, k, k).data, k, k, { inversionAttempts: 'dontInvert' }), inv = code && einvoiceParse(einvoiceText(code)); if (inv) take(inv); else if (code && Date.now() > quiet) tell('這個 QR code 不是電子發票的'); } catch { /* the next picture */ } }
    setTimeout(look, 60);
  };
  const lamp = can('torch') ? h('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', onclick: (e) => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; if (live()) live().applyConstraints({ advanced: [{ torch: on }] }).then(() => lamp.setAttribute('aria-pressed', String(on)), () => {}); } }, '補光') : null;
  const start = () => { video.srcObject = stream; video.play().catch(() => {}); if ((can('focusMode') || []).includes('continuous')) live().applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); };
  const stop = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; };
  // another app in front: the camera is let go, and opened again on coming back (an iPhone leaves its picture standing still otherwise)
  const seen = !!stream, away = () => { if (!alive || !seen) return; if (document.hidden) { stop(); if (lamp) lamp.setAttribute('aria-pressed', 'false'); } else if (!stream) open().then((s) => { if (!alive || document.hidden || stream) s.getTracks().forEach((t) => t.stop()); else { stream = s; start(); } }, () => { if (alive) tell('相機沒有再打開：先關掉這個面板，再按一次「掃發票」。掃好的還在，可以先按「掃好了」。', true); }); };
  let dlg = null;
  dlg = openDialog({ title: '掃發票', body: h('div', { class: 'rows sn', style: 'padding:0;max-width:none' }, stream ? frame : '', say, list, h('p', { class: 'hint', style: 'margin:0' }, '畫面只在這支手機上讀，不會存、也不會傳出去。')),
    extraFoot: h('span', { class: 'row-inline', style: 'margin-right:auto' }, h('button', { type: 'button', class: 'btn ghost sn-photo', onclick: () => { dlg.close(); photo(); } }, '改用拍照'), lamp),
    primary: { label: '掃好了', run: async () => { const list_ = got.filter((x) => !old.has(x.number)); if (!list_.length) return false; setTimeout(() => done(list_), 0); } } });
  dlg.classList.add('sn-dlg'); dlg.addEventListener('close', () => { alive = false; document.removeEventListener('visibilitychange', away); stop(); }); paint();
  if (stream) { document.addEventListener('visibilitychange', away); start(); wait.then(look, fail); }
  return dlg;
}
