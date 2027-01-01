// 1.81.120 報帳單（使用者 2026-12-28 22:28「你繼續優化」，建議 1「一鍵做報帳單」）: what was paid for someone, as sheets of A4 to hand in — a table (day, what, category, amount, whether there is a receipt), the
// sum, and the photos of the receipts after it, four to a page. Drawn on this device from what the page has; it goes nowhere by itself: a PDF or pictures in the exports folder of the computer, or the
// phone's own share sheet. Works without a network (a receipt that is only on the computer is said to be missing). Read when it is asked for (needScript, LAZY_JS).
const CLW = 1240, CLH = 1754, CLP = 92;                                       // A4 at 150 dots to the inch, and its margin
const claimFont = () => getComputedStyle(document.body).fontFamily;
// (a sheet to hand in has its figures, also while the page's are hidden; the picture of it on the screen has not, then)
const claimNum = (v, ccy, veil) => (veil ? '•••' : num(v, ccy, false, true));

// (read as every picture of the page is: an <img> of its own receipt)
const claimPhoto = (id) => new Promise((ok) => { const im = new Image(), late = setTimeout(() => ok(null), 20000), done = (v) => { clearTimeout(late); ok(v); }; im.onload = () => { const d = im.naturalWidth ? rcRot(id) : 0; if (!d) { done(im.naturalWidth ? im : null); return; }      // (1.81.141: turned, as it is shown)
    const side = d % 180 !== 0, c = document.createElement('canvas'), g = c.getContext('2d'), a = new Image(); c.width = side ? im.naturalHeight : im.naturalWidth; c.height = side ? im.naturalWidth : im.naturalHeight; g.translate(c.width / 2, c.height / 2); g.rotate(d * Math.PI / 180); g.drawImage(im, -im.naturalWidth / 2, -im.naturalHeight / 2); a.onload = () => done(a); a.onerror = () => done(im); a.src = c.toDataURL('image/jpeg', .92); }; im.onerror = () => done(null); im.src = `/api/receipts/${id}`; });

// the sheets. o = { title, name, who, rows: [{ day, what, cat, amt, ccy, fx, part, n, pics: [image] }], cats, photos, veil } -> [canvas]
function claimSheets(o) {
  const font = claimFont(), out = [], ink = '#1b1d2a', soft = '#5d6070', line = '#c9ccd6'; let c, g, y;
  const T = (s, x, at, size, { w = 400, f = ink, a = 'left', max = 0 } = {}) => { g.font = `${w} ${size}px ${font}`; g.fillStyle = f; g.textAlign = a; let t = String(s); if (max) while (t.length > 1 && g.measureText(t).width > max) t = `${t.slice(0, -2)}…`; g.fillText(t, x, at); };
  const rule = (at, k = 2, f = line) => { g.fillStyle = f; g.fillRect(CLP, at, CLW - CLP * 2, k); };
  const page = () => { c = document.createElement('canvas'); c.width = CLW; c.height = CLH; g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, CLW, CLH); g.textBaseline = 'alphabetic'; out.push(c); y = CLP; };
  const wrap = (s, w, size, most) => { g.font = `400 ${size}px ${font}`; const L = ['']; for (const ch of String(s)) { if (g.measureText(L[L.length - 1] + ch).width > w) { if (L.length === most) { L[most - 1] = `${L[most - 1].slice(0, -1)}…`; break; } L.push(''); if (ch === ' ') continue; } L[L.length - 1] += ch; } return L; };
  const R = CLW - CLP, X = { n: CLP + 6, day: CLP + 58, what: CLP + 210, cat: o.cats ? R - 480 : 0, amt: R - 108, pic: R - 6 }, room = (o.cats ? X.cat : X.amt - 210) - X.what - 22;
  const head = () => { T('#', X.n, y + 30, 22, { f: soft }); T('日期', X.day, y + 30, 22, { f: soft }); T('品項', X.what, y + 30, 22, { f: soft }); if (o.cats) T('類別', X.cat, y + 30, 22, { f: soft }); T('金額', X.amt, y + 30, 22, { f: soft, a: 'right' }); T('收據', X.pic, y + 30, 22, { f: soft, a: 'right' }); y += 46; rule(y, 3, ink); y += 4; };
  page(); T(o.title || '報帳單', CLP, y + 46, 50, { w: 700, max: CLW - CLP * 2 - 260 }); T(`製表 ${o.today}`, R, y + 24, 22, { f: soft, a: 'right' }); y += 78;
  const facts = [o.name && `申請人：${o.name}`, o.who && `對象：${o.who}`, `${o.rows.length} 筆`, o.span].filter(Boolean).join('　'); T(facts, CLP, y + 26, 25, { f: soft, max: CLW - CLP * 2 }); y += 62; head();
  const sums = new Map();
  o.rows.forEach((r, i) => {
    const L = wrap(r.what, room, 27, 2), small = [r.fx, r.part].filter(Boolean).join('・'), tall = Math.max(66, 34 + L.length * 34 + (small ? 28 : 0)); if (y + tall > CLH - CLP - 120) { page(); head(); }
    T(i + 1, X.n, y + 42, 24, { f: soft }); T(r.day, X.day, y + 42, 26); L.forEach((t, k) => T(t, X.what, y + 42 + k * 34, 27)); if (small) T(small, X.what, y + 40 + L.length * 34, 21, { f: soft, max: room + (o.cats ? 0 : 40) }); if (o.cats) T(r.cat || '—', X.cat, y + 42, 25, { f: soft, max: X.amt - X.cat - 190 });
    T(`${claimNum(r.amt, r.ccy, o.veil)}${o.many ? ` ${r.ccy}` : ''}`, X.amt, y + 42, 27, { w: 600, a: 'right' }); T(r.n ? (o.photos ? `附 ${r.n} 張` : '有') : '沒有', X.pic, y + 42, 23, { a: 'right', f: r.n ? ink : '#a2342b' }); y += tall; rule(y, 1); y += 1; sums.set(r.ccy, (sums.get(r.ccy) || 0) + r.amt);
  });
  if (y + 60 + sums.size * 52 > CLH - CLP) page(); y += 14; [...sums].forEach(([ccy, v], i) => { if (!i) T('合計', X.what, y + 38, 28, { w: 700 }); T(`${claimNum(v, ccy, o.veil)} ${ccy}`, X.amt, y + 38, 34, { w: 700, a: 'right' }); y += 52; });
  // the receipts, each with the number of its line; one alone has the page, two share it one over the other
  const pics = o.photos ? o.rows.flatMap((r, i) => r.pics.map((im, k) => [im, `#${i + 1}　${r.day}　${r.what}${r.pics.length > 1 ? `（${k + 1}/${r.pics.length}）` : ''}`])) : [], per = pics.length === 1 ? 1 : pics.length === 2 ? 2 : 4;
  for (let i = 0; i < pics.length; i += per) {
    page(); T('收據', CLP, y + 34, 32, { w: 700 }); y += 58; const cols = per === 4 ? 2 : 1, W = (CLW - CLP * 2 - (cols - 1) * 36) / cols, H = (CLH - CLP - y - 40 - (per > 1 ? 30 : 0)) / (per === 1 ? 1 : 2);
    pics.slice(i, i + per).forEach(([im, words], k) => { const x = CLP + (k % cols) * (W + 36), at = y + Math.floor(k / cols) * (H + 30), h1 = H - 44, q = Math.min(W / im.naturalWidth, h1 / im.naturalHeight), w = im.naturalWidth * q, h2 = im.naturalHeight * q; T(words, x, at + 24, 22, { f: soft, max: W }); g.strokeStyle = line; g.lineWidth = 2; g.drawImage(im, x, at + 40, w, h2); g.strokeRect(x, at + 40, w, h2); });
  }
  out.forEach((q, i) => { g = q.getContext('2d'); T(`${i + 1} / ${out.length}`, CLW / 2, CLH - 40, 20, { f: soft, a: 'center' }); });
  return out;
}

// a PDF of pictures (canvases, or { blob: a JPEG, width, height }): one a page. (A PDF needs no library for that: a list of numbered things and where each begins.)
async function claimPdf(pages) {
  const enc = new TextEncoder(), parts = [], at = []; let n = 0; const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); n += b.length; }, obj = (i, ...body) => { at[i] = n; put(`${i} 0 obj\n`); body.forEach(put); put('\nendobj\n'); };
  put('%PDF-1.4\n%\u00e2\u00e3\n'); obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  for (let i = 0; i < pages.length; i++) {
    const c = pages[i], b = new Uint8Array(await (c.blob || await new Promise((ok) => c.toBlob(ok, 'image/jpeg', .86))).arrayBuffer()), k = 3 + i * 3, draw = 'q 595 0 0 842 0 0 cm /P Do Q';
    obj(k, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /P ${k + 2} 0 R >> >> /Contents ${k + 1} 0 R >>`); obj(k + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    obj(k + 2, `<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${b.length} >>\nstream\n`, b, '\nendstream');
  }
  const from = n; put(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${at.length} /Root 1 0 R >>\nstartxref\n${from}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
// how they leave: the exports folder of the computer; on a phone its share sheet (存到檔案、LINE、列印), or a download
async function claimOut(files, title) {
  if (!S.st.remote && !window.PW_PHONE && !S.st.phone) {
    let where = ''; for (const f of files) { const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); }); where = (await api('POST', '/api/export/image', { name: f.name, data })).path; }
    toast(files.length > 1 ? `已存成 ${files.length} 張圖片，在匯出資料夾` : `已存好：${where}`, false, { label: '打開資料夾', run: () => api('POST', '/api/open-folder', { which: 'exports' }) }); return true;
  }
  if (navigator.canShare && navigator.canShare({ files })) { try { await navigator.share({ files, title }); return true; } catch (e) { if (e && e.name === 'AbortError') return false; } }
  files.forEach((f) => saveBlob(f.name, f)); toast(files.length > 1 ? `已下載 ${files.length} 張圖片` : `已下載 ${files[0].name}`); return true;
}

// also (1.81.122): claims handed in before, off the sheet until they are ticked onto it
function openClaimSheet(items, also = []) {
  const byTime = (l) => l.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : a.id - b.id)), y = String(new Date().getFullYear()); let list = byTime([...items]), whos = [...new Set(list.map((x) => x.counterparty))], all = list.flatMap((x) => x.receipts || []);
  const day = (t) => { const d = String(t).slice(0, 10).replace(/-/g, '/'); return list.every((x) => String(x.time).startsWith(y)) ? d.slice(5) : d; };
  const m = { title: '報帳單', name: lsGet('pw_claim_name') || '', cats: lsGet('pw_claim_cats') !== '0', photos: true, sent: false }, got = new Map();
  const rows = () => list.map((x) => ({ day: day(x.time), what: `${x.note || x.category || '沒有備註'}${whos.length > 1 ? `（${x.counterparty}）` : ''}`, cat: x.category, ccy: x.currency, amt: Number(x.state === 'partial' ? x.remaining : x.amount), part: x.state === 'partial' ? `共 ${claimNum(x.amount, x.currency, isHidden())}，已收 ${claimNum(x.repaid, x.currency, isHidden())}` : '',
    fx: x.fx && !isHidden() ? `${num(fxNum(x.fx.a), x.fx.c, false, true)} ${x.fx.c}` : '', n: (x.receipts || []).length, pics: (x.receipts || []).map((id) => got.get(id)).filter(Boolean) }));
  const span = () => (list.length > 1 ? `${day(list[0].time)}～${day(list[list.length - 1].time)}` : '');
  const sheets = (veil) => claimSheets({ ...m, today: ymd(new Date()).replace(/-/g, '/'), who: whos.length === 1 ? whos[0] : '', rows: rows(), span: span(), many: new Set(list.map((x) => x.currency)).size > 1, veil });
  const pages = h('div', { class: 'cl-pages', role: 'img', 'aria-label': `報帳單的樣子，${list.length} 筆` }), note = h('p', { class: 'hint cl-note', role: 'status' }); let soon = 0, reading = false;
  const paint = () => { soon = 0; pages.replaceChildren(...sheets(isHidden())); const bare = list.filter((x) => !(x.receipts || []).length), lost = reading ? 0 : all.filter((id) => !got.get(id)).length;
    note.replaceChildren([reading ? '正在讀收據照片…' : '', bare.length ? `${bare.length} 筆沒有照片：${bare.slice(0, 4).map((x) => x.note || x.category || '沒有備註').join('、')}${bare.length > 4 ? '…' : ''}（點那一筆可以補）。` : '', lost ? `${lost} 張照片現在讀不到${window.PW_PHONE || S.st.remote ? '，連上電腦後再做一次就有' : ''}。` : '', isHidden() ? '金額現在是藏起來的，只有這裡的預覽不寫；存下來的報帳單會寫。' : ''].filter(Boolean).join('　')); };
  const again = () => { if (!soon) soon = setTimeout(paint, 180); }, tick = (key, words, keep) => h('label', { class: 'tally-toggle' }, h('input', { type: 'checkbox', name: `cl-${key}`, checked: m[key], onchange: (e) => { m[key] = e.target.checked; if (keep) lsSet(keep, m[key] ? '1' : '0'); again(); } }), h('span', null, words));
  const file = async (kind) => {
    if (reading) await ready; const q = sheets(false), base = `${(m.title.trim() || '報帳單').replace(/[^\w\u4e00-\u9fff-]+/g, '_').slice(0, 30)}_${ymd(new Date()).replace(/-/g, '')}`;
    if (kind === 'pdf') return claimOut([new File([await claimPdf(q)], `${base}.pdf`, { type: 'application/pdf' })], m.title);
    const out = []; for (let i = 0; i < q.length; i++) out.push(new File([await new Promise((ok) => q[i].toBlob(ok, 'image/png'))], `${base}${q.length > 1 ? `_${i + 1}` : ''}.png`, { type: 'image/png' })); return claimOut(out, m.title);
  };
  let ready = null; const read = () => { reading = all.some((id) => !got.has(id)); ready = Promise.all(all.filter((id) => !got.has(id)).map(async (id) => { got.set(id, await claimPhoto(id)); })).then(() => { reading = false; if (pages.isConnected) paint(); }); }; read();
  const title = () => `報帳單（${list.length} 筆）`, put = (e) => { m.sent = e.target.checked; list = byTime([...items, ...(m.sent ? also : [])]); whos = [...new Set(list.map((x) => x.counterparty))]; all = list.flatMap((x) => x.receipts || []); read(); dlg.querySelector('.dlg-head h3').textContent = title(); dlg.setAttribute('aria-label', title()); again(); };
  // kept: was the paper handed in? Asked once a sheet, only about those not marked yet; 先不要 leaves them as they are
  const asked = async () => { const fresh = list.filter((x) => x.advance === 'claim' && x.claimed_days == null && (x.state === 'open' || x.state === 'partial')); if (!fresh.length) return false;
    if (!await confirmBox({ title: '這張報帳單交出去了嗎？', confirmLabel: '標成已送出', cancelLabel: '還沒', message: h('p', null, `存好了。標成「已送出」後，這 ${fresh.length} 筆在清單上會寫送出幾天，下一張報帳單也不會再放進去。之後可以改回來。`) })) return false;
    await markClaimed(fresh, true); return true; };
  const dlg = openDialog({ title: title(), wide: true, body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
    h('div', { class: 'cl-set' }, h('label', { class: 'field' }, h('span', null, '標題'), h('input', { name: 'cl-title', maxlength: 40, autocomplete: 'off', value: m.title, oninput: (e) => { m.title = e.target.value; again(); } })),
      h('label', { class: 'field' }, h('span', null, '申請人（這台裝置會記住）'), h('input', { name: 'cl-name', maxlength: 40, autocomplete: 'off', value: m.name, oninput: (e) => { m.name = e.target.value; lsSet('pw_claim_name', m.name.trim()); again(); } })),
      h('div', { class: 'cl-checks' }, all.length || also.some((x) => (x.receipts || []).length) ? tick('photos', '後面附收據照片') : null, tick('cats', '寫類別', 'pw_claim_cats'),
      also.length ? h('label', { class: 'tally-toggle' }, h('input', { type: 'checkbox', name: 'cl-sent', onchange: put }), h('span', null, `也放已送出的 ${also.length} 筆`)) : null)),
    note, pages, h('p', { class: 'hint', style: 'margin:0' }, '在這台裝置上做的，不會自己傳出去。')),
    extraFoot: h('button', { class: 'btn', type: 'button', style: 'margin-right:auto', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { if (await file('png') && await asked()) dlg.close(); } catch (err) { fail(err); } finally { b.disabled = false; } } }, '存成圖片'),
    cancelLabel: '關閉', primary: { label: '存成 PDF', run: async () => (await file('pdf') ? asked() : false) } });
  paint(); return dlg;
}
