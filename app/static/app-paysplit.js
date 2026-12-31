/* Tallomi 1.81.131 — 分一分 (使用者 2026-12-30 23:17, 建議 4「薪水進來時一次分好」), read when it is opened (LAZY_JS; with app-scenes.js for the colours). The income is a long cake: what is still to be paid before
   the next pay is the piece kept back, then a piece for each goal and account, and what is left is to be eaten. A knife between two pieces is moved with the finger; the figures below say the same and can be
   typed. Recorded together, taken back together (app/paysplit.py). */
'use strict';

const psNice = (v) => { if (!(v > 0)) return 0; const s = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.ceil(v / s) * s; };
async function openPaySplit(tx) {
  const pretty = !!window.CSS && CSS.supports('color', 'oklch(.5 .1 200)'); let d;      // (an older phone has no such colours: the figures alone, they do everything the cake does)
  try { [d] = await Promise.all([api('GET', `/api/paysplit${tx ? `?tx=${tx}` : ''}`), needScript('app-views.js'), needScript('app-scenes.js')]); } catch (e) { fail(e); return null; }
  const c = d.currency, total = d.income.amount, skip = new Set(d.last.skip), first = !Object.keys(d.last.goals).length && !Object.keys(d.last.accounts).length, m = (v) => `${num(v, c)}${ccyTail(c)}`, md = (s) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
  const step = [10000, 5000, 1000, 500, 100, 50, 10, 5].find((x) => x <= total / 200) || 1, k0 = 10 ** digits(c), val = (r) => Math.round((parseNum(r.t) || 0) * k0) / k0, text = (v) => (v > 0 ? String(Math.round(v * k0) / k0) : '');
  const rows = [...d.goals.map((g) => ({ goal: g, id: g.id, name: g.name, t: text(Math.min(g.left, d.last.goals[g.id] || (first && g.need_month && !g.auto ? psNice(g.need_month) : 0))) })),
    ...d.accounts.filter((a) => d.last.accounts[a.id]).map((a) => ({ id: a.id, name: a.name, t: text(d.last.accounts[a.id]) }))];
  const due = () => d.due.reduce((s, x) => s + (skip.has(x.key) ? 0 : x.amount), 0), rest = () => Math.round((total - due() - rows.reduce((s, r) => s + val(r), 0)) * k0) / k0;
  const P = pretty ? scPal() : null, hue = (i) => (P ? P.own([18, 205, 135, 330, 48, 265, 170, 95][i % 8]) : `hsl(${[18, 205, 135, 330, 48, 265, 170, 95][i % 8]} 45% 62%)`), list = h('div', { class: 'ps-rows' }), left = h('div', { class: 'ps-left', role: 'status' }), box = h('div', { class: 'rows ps', style: 'padding:0;max-width:none' });

  // ---- the cake
  const art = insSvg('g', {}), svg = insSvg('svg', { viewBox: '0 0 360 128', class: 'ps-cake no-page-swipe no-pull', role: 'img', 'aria-label': '這筆收入怎麼分' }, art), X0 = 14, WIDE = 332; let cuts = [], hold = null;
  const pieces = () => { const l = [{ v: due(), name: '先留著', icon: '📌', c: P.area(4) }, ...rows.map((r, i) => ({ r, v: val(r), name: r.name, icon: r.goal ? (r.goal.kind === 'wish' ? '🎁' : '⭐') : '👛', c: hue(i) })), { v: Math.max(0, rest()), rest: true, name: '可以花', icon: '🍴', c: P.d ? '#e8c98f' : '#fff4d6' }].filter((x) => x.v > 0); const sum = l.reduce((s, x) => s + x.v, 0) || 1, hid = isHidden(); let x = X0; l.forEach((p) => { p.x = x; p.w = hid ? WIDE / l.length : p.v / sum * WIDE; x += p.w; }); return l; };
  const draw = () => {
    if (!P) return; const l = pieces(), f = (v) => v.toFixed(1); cuts = [];
    let s = `<ellipse cx="180" cy="100" rx="174" ry="13" fill="${P.area(2)}"/><ellipse cx="180" cy="97" rx="166" ry="10" fill="${P.area(0)}"/>`;
    l.forEach((p, i) => { const a = p.x + (i ? 1.5 : 0), w = Math.max(1, p.w - (i ? 1.5 : 0) - (i < l.length - 1 ? 1.5 : 0)), b = a + w, n = Math.max(1, Math.round(w / 15)), q = w / n;
      s += `<path d="M${f(a)} 46H${f(b)}V97H${f(a)}Z" fill="#e9bd7d"/><path d="M${f(a)} 68H${f(b)}V75H${f(a)}Z" fill="#fff6e6"/><path d="M${f(a)} 40Q${f(a)} 36 ${f(a + Math.min(4, w / 2))} 36H${f(b - Math.min(4, w / 2))}Q${f(b)} 36 ${f(b)} 40V54${Array.from({ length: n }, (_, k) => `q${f(-q / 4)} 9 ${f(-q / 2)} 0t${f(-q / 2)} 0`).join('')}Z" fill="${p.c}"/>`;
      if (w > 24) s += `<text x="${f(a + w / 2)}" y="31" font-size="17" text-anchor="middle">${p.icon}</text>`;
      if (w > 46) s += scText(P, a + w / 2, 123, 12.5, p.name.length * 12.5 > w + 4 ? `${[...p.name].slice(0, Math.max(1, Math.floor(w / 12.5) - 1)).join('')}…` : p.name, { a: 'middle' });
      if (p.r && !isHidden()) cuts.push({ i, x: p.x + p.w, p, next: l[i + 1] }); });
    cuts.forEach((k) => { const on = hold && hold.r === k.p.r; s += `<path d="M${f(k.x)} 20V100" stroke="${P.K}" stroke-width="${on ? 3 : 2}"/><circle cx="${f(k.x)}" cy="15" r="${on ? 11 : 9}" fill="${P.K}"/><path d="M${f(k.x - 3.4)} 11.5l-3 3.5 3 3.5M${f(k.x + 3.4)} 11.5l3 3.5-3 3.5" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`; });
    art.replaceChildren(...scPart(`<svg >${s}</svg>`).childNodes);
  };
  const at = (e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()).x, near = (x) => cuts.reduce((b, k) => (Math.abs(k.x - x) < 24 && (!b || Math.abs(k.x - x) < Math.abs(b.x - x)) ? k : b), null);
  svg.addEventListener('touchstart', (e) => { if (e.touches.length === 1 && near(at(e.touches[0]))) e.preventDefault(); }, { passive: false });
  svg.addEventListener('pointerdown', (e) => { const k = e.button ? null : near(at(e)); if (!k) return; e.preventDefault(); if (list.contains(document.activeElement)) document.activeElement.blur(); try { svg.setPointerCapture(e.pointerId); } catch { /* gone already */ }
    hold = { id: e.pointerId, r: k.p.r, to: k.next && k.next.r, from: k.p.x, dx: k.x - at(e), per: total / WIDE, both: k.next && k.next.r ? val(k.p.r) + val(k.next.r) : val(k.p.r) + Math.max(0, rest()) }; draw(); });
  svg.addEventListener('pointermove', (e) => { if (!hold || e.pointerId !== hold.id) return; const lim = hold.r.goal ? Math.min(hold.both, hold.r.goal.left) : hold.both, v = Math.max(0, Math.min(lim, Math.round((at(e) + hold.dx - hold.from) * hold.per / step) * step)); if (v === val(hold.r)) return; hold.r.t = text(v) || '0'; if (hold.to) hold.to.t = text(hold.both - v) || '0'; tell(); });
  const drop = (e) => { if (!hold || e.pointerId !== hold.id) return; hold = null; rows.forEach((r) => { if (r.t === '0') r.t = ''; }); tell(); }; svg.addEventListener('pointerup', drop); svg.addEventListener('pointercancel', drop);

  // ---- the same in figures
  const tell = () => {
    const x = rest(), go = dlg && dlg.querySelector('button[type=submit]'), n = rows.filter((r) => val(r) > 0).length; draw();
    rows.forEach((r) => { if (r.box && r.box !== document.activeElement) r.box.value = r.t === '0' ? '' : r.t; if (r.said) r.said(); });
    if (P) svg.setAttribute('aria-label', `這筆收入怎麼分：先留著 ${m(due())}${rows.filter((r) => val(r) > 0).map((r) => `、${r.name} ${m(val(r))}`).join('')}、剩 ${m(Math.max(0, x))}`); left.className = `ps-left${x < 0 ? ' neg' : ''}`;
    left.replaceChildren(h('span', null, x < 0 ? '多分了' : '剩下可以花的'), h('b', { class: 'num' }, m(Math.abs(x))), h('small', { class: 'muted' }, x < 0 ? '收一點回來才能記下' : `平均一天 ${m(Math.round(x / Math.max(1, d.days)))}，到 ${md(d.until)}${d.pay ? '（下次發薪前一天）' : ''}`));
    if (go) { go.disabled = x < 0 || !n; go.textContent = '記下'; }
  };
  const amount = (r) => { r.box = h('input', { class: 'amt', inputmode: 'decimal', autocomplete: 'off', value: r.t, placeholder: '0', 'aria-label': `分多少到「${r.name}」`, oninput: (e) => { r.t = e.target.value; tell(); } }); return r.box; };
  const goalSays = (r) => { const g = r.goal, fit = g.need_month && !g.auto ? psNice(g.need_month) : 0, b = fit ? h('button', { type: 'button', class: 'btn sm ghost ps-fit', onclick: () => { r.t = text(Math.min(fit, g.left)); tell(); } }, `照進度 ${num(fit, c)}`) : null; r.said = () => { if (b) b.hidden = val(r) === Math.min(fit, g.left); };
    return h('span', { class: 'ps-sub' }, h('small', { class: 'muted' }, [`還差 ${num(g.left, c)}`, g.auto ? `每月 ${g.auto.day} 號自動存 ${num(g.auto.amount, c)}` : '', g.account_id === d.income.account_id ? '就在這個帳戶，不用轉' : ''].filter(Boolean).join('・')), b); };
  const dot = (i) => h('i', { class: 'ps-dot', style: `background:${hue(i)}`, 'aria-hidden': 'true' });
  const paint = () => {
    const free = d.accounts.filter((a) => !rows.some((r) => !r.goal && r.id === a.id));
    list.replaceChildren(...rows.map((r, i) => h('label', { class: 'ps-row' }, dot(i), h('span', { class: 'ps-name' }, h('b', null, r.goal ? r.name : `轉到「${r.name}」`), r.goal ? goalSays(r) : null), amount(r))),
      free.length ? h('select', { class: 'ps-more', 'aria-label': '轉一些到別的帳戶', onchange: (e) => { const a = free.find((x) => String(x.id) === e.target.value); if (!a) return; const r = { id: a.id, name: a.name, t: '' }; rows.push(r); paint(); r.box.focus(); } }, h('option', { value: '' }, '＋ 轉一些到別的帳戶'), free.map((a) => h('option', { value: a.id }, a.name))) : '',
      d.goals.length ? '' : h('p', { class: 'hint', style: 'margin:0' }, '還沒有存錢的目標：到「儲蓄目標」設一個，這裡就能一次分進去。'));
    tell();
  };
  const kept = h('b', { class: 'num' }), fold = d.due.length ? h('details', { class: 'ps-due' }, h('summary', null, h('i', { class: 'ps-dot', style: P ? `background:${P.area(4)}` : 'background:#8a90a0', 'aria-hidden': 'true' }), h('span', { class: 'ps-name' }, h('b', null, '先留著'), h('small', { class: 'muted' }, `到 ${md(d.until)} 還沒付的 ${d.due.length} 筆`)), kept),
    h('ul', null, d.due.map((x) => h('li', null, h('label', { class: 'tally-toggle' }, h('input', { type: 'checkbox', checked: !skip.has(x.key), onchange: (e) => { if (e.target.checked) skip.delete(x.key); else skip.add(x.key); keep(); tell(); } }), h('span', null, x.name, h('small', { class: 'muted' }, `　${md(x.date)}${x.auto ? '・自動存' : ''}`))), h('span', { class: 'num' }, `${x.about ? '約 ' : ''}${num(x.amount, c)}`))))) : null;
  const keep = () => { kept.textContent = m(due()); }; keep(); if (fold) summaryTap(fold);
  box.append(h('p', { class: 'ps-from' }, h('b', { class: 'num' }, m(total)), h('span', { class: 'hint' }, [d.income.note || d.income.category, d.income.account, md(d.income.time)].filter(Boolean).join('・'))), P ? svg : '', fold || '', list, left, h('p', { class: 'hint', style: 'margin:0' }, `${P && !isHidden() ? '拖一拖刀子，或直接打數字。' : ''}這裡只是記帳，銀行的錢要自己轉；下個月會照這次的分。`));
  let dlg = null;
  dlg = openDialog({ title: '分一分', body: box, primary: { label: '記下', run: async () => {
    const pick = (goal) => rows.filter((r) => !!r.goal === goal && val(r) > 0), said = [...pick(true), ...pick(false)].map((r) => `${r.name} ${m(val(r))}`), x = rest();
    const r = await api('POST', '/api/paysplit', { tx_id: d.income.id, goals: pick(true).map((q) => ({ goal_id: q.id, amount: String(val(q)) })), accounts: pick(false).map((q) => ({ account_id: q.id, amount: String(val(q)) })), skip: [...skip] });
    await afterChange(`分好了：${said.join('、')}，剩 ${m(x)} 可以花`, { label: '復原', run: async () => { try { await api('POST', '/api/paysplit/back', r.back); await afterChange('已復原'); } catch (e) { fail(e); } } });
  } } });
  dlg.classList.add('ps-dlg'); paint(); return dlg;
}
