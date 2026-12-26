// 1.81.106 先猜 — another way to record (使用者 2026-12-26 17:16～17:23: 分類很多、每次的帳戶都不一樣;「先丟數字，再對答案」; 診斷在自己的裝置上做).
// Read only when it is used (needScript, LAZY_JS). One guess is always a whole answer: what, which category AND which account. Three things use it:
//   openGuess    the record sheet: tap a guess and it is recorded; type an amount and the guesses follow it; or 先記著: only the amount, nothing else to decide
//   openAnswers  對答案: what was 先記著 (待確認), one at a time, each with its guesses
//   openHabits   記帳習慣: how this book is kept, and how often the guess would have been right, worked out here from the rows of GET /api/habits
// The rows come from the person's own book to the person's own screen; only which part comes first is kept (on this device); nothing is written to a log or given to
// the AI connection.

const GS = { at: 0, data: null };
async function guessData() {
  if (GS.data && GS.data.stamp === guessStamp() && Date.now() - GS.at < 600000) return GS.data;
  const d = await api('GET', '/api/habits');
  GS.at = Date.now(); GS.data = { ...d, stamp: guessStamp() }; return GS.data;
}
const guessStamp = () => `${(S.st.accounts || []).map((a) => `${a.id}:${a.tx_count}`).join()}`;
const dayNo = (d, x) => Math.round((Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 864e5) + d.epoch;

// The guesses: [{category, note, account_id, amount (the usual one), typed}], the likeliest first.
// rows: newest first. How likely: written down around this hour, lately, on this kind of day (weekday／weekend); with an amount typed, by how near its
// usual amounts are to it; with an account chosen, everything in that account.
function guessRank(d, rows, { when, amount = 0, text = '', account = null, limit = 6 }) {
  const today = dayNo(d, when), minute = when.getHours() * 60 + when.getMinutes(), week = (n) => (((n - d.epoch + 4) % 7) + 7) % 7, rest = [0, 6].includes(when.getDay());
  const words = text.toLowerCase().split(/\s+/).filter(Boolean), names = new Map((S.st.accounts || []).map((a) => [a.id, a.name])), hit = (c, n, a) => { const s = `${c} ${n} ${names.get(a) || ''}`.toLowerCase(); return words.every((w) => s.includes(w)); };
  const whole = new Map(), pair = new Map(), done = new Set();
  const add = (map, key, r, score, fit) => { let g = map.get(key); if (!g) map.set(key, g = { c: r[3], n: r[4], a: r[5], score: 0, fit: 0, k: 0, amounts: [] }); g.score += score; g.fit = Math.max(g.fit, fit); g.k += 1; if (g.amounts.length < 6) g.amounts.push(r[2]); };
  for (const r of rows) {
    const ago = today - r[1]; if (ago < 0 || (!d.cats[r[3]] && !d.notes[r[4]])) continue;
    const gap = Math.abs(r[0] - minute), near = r[0] < 0 ? .3 : Math.exp(-((Math.min(gap, 1440 - gap) / 80) ** 2)), w = Math.exp(-ago / 45) * ([0, 6].includes(week(r[1])) === rest ? 1 : .6), s = (near + (amount ? .3 : .04)) * w, log = amount ? Math.log(amount / r[2]) : 0;
    const tight = amount ? Math.exp(-((log / .16) ** 2)) : 1, loose = amount ? Math.exp(-((log / .5) ** 2)) : 1, key = `${r[3]}|${r[4]}|${r[5]}`;
    if (!amount && !ago && near > .3) done.add(key);
    add(whole, key, r, s * (words.length ? tight + .02 : tight), tight); add(pair, `${r[3]}|${r[5]}`, r, s * (loose + .03), loose);
  }
  const usual = (g) => { const n = {}; g.amounts.forEach((v) => { n[v] = (n[v] || 0) + 1; }); const most = Math.max(...Object.values(n)); return g.amounts.find((v) => n[v] === most); };
  let list = [];
  // the whole thing again (the same note): needs to have been there twice — or, with an amount or a word typed, to fit it
  for (const [key, g] of whole) if (d.notes[g.n] && (words.length || (amount ? g.fit > .5 : g.k > 1)) && !(done.has(key) && !words.length)) list.push({ category: d.cats[g.c], note: d.notes[g.n], account_id: g.a, amount: usual(g), score: g.score * (amount ? 3 : 1) });
  // a category in an account, with no note
  for (const g of pair.values()) if (d.cats[g.c] && (amount || words.length || (g.k > 1 && g.amounts.length > 1 && !list.some((x) => x.category === d.cats[g.c] && x.account_id === g.a)))) list.push({ category: d.cats[g.c], note: '', account_id: g.a, amount: usual(g), score: g.score * (amount ? 1 : .5) });
  if (account != null) { const seen = new Map(); list.forEach((x) => { const y = { ...x, account_id: account, score: x.score * (x.account_id === account ? 1 : .3) }, k = `${y.category}|${y.note}`, z = seen.get(k); if (!z) seen.set(k, y); else { if (y.score > z.score) Object.assign(z, { amount: y.amount }); z.score += y.score; } }); list = [...seen.values()]; }
  if (words.length) list = list.filter((x) => hit(x.category, x.note, x.account_id));
  return list.sort((a, b) => b.score - a.score).slice(0, limit);
}
// …and every category there is, for a word nothing in the book has with it yet, and to fill the places that are left once an amount is there
function guessFill(list, kind, { text = '', account = null, amount = 0, fallback, limit = 6 }) {
  const info = S.st.cat_info || {}, t = text.trim().toLowerCase(); if (!t && !amount) return list;
  const all = tileOrder((info[kind] || []).filter((c) => c !== '未分類'), info.usage || {}, kind, ((S.st.prefs || {}).tile_order || {})[kind] || []), out = [...list];
  for (const c of all) { if (out.length >= limit) break; if ((!t || c.toLowerCase().includes(t)) && !out.some((x) => x.category === c)) out.push({ category: c, note: '', account_id: account != null ? account : fallback, amount: null, score: 0 }); }
  return out;
}
// the chosen account's button is in sight
function accShow(accs) { accs.querySelectorAll('[aria-pressed="true"]').forEach((b) => { if (b.dataset.a != null && accs.clientWidth && (b.offsetLeft < accs.scrollLeft || b.offsetLeft + b.offsetWidth > accs.scrollLeft + accs.clientWidth)) accs.scrollLeft = b.offsetLeft - 12; }); }
// The row under the guesses: which account (or 一起猜), and — for an expense — whether it is paid for somebody. 「幫人付」 puts the people paid for before in its
// place; one of them is chosen, and every guess is then recorded as 幫○○付 (1.81.107, 使用者 2026-12-26 18:31: 「先猜」也能記代墊). A button on the row, not one more on
// every card: with two there was no room for the words. `st`: {account, who}; `redraw` after a choice; `other` for a name that is not there.
function guessRow(accs, st, { d, kind, redraw, other }) {
  let people = false;
  const chip = (label, on, run, more = {}) => h('button', { type: 'button', class: 'gs-acc', 'aria-pressed': String(on), onclick: run, ...more }, label), again = () => { paint(); redraw(); };
  const paint = () => {
    accs.setAttribute('aria-label', people ? '幫誰付' : '用哪個帳戶');
    if (people) accs.replaceChildren(chip('‹ 回帳戶', false, () => { people = false; paint(); }), ...friendsFirst().map((n) => chip(n, st.who === n, () => { st.who = n; people = false; again(); })), chip('其他人…', false, () => other()));
    else accs.replaceChildren(chip('帳戶一起猜', st.account == null, () => { st.account = null; again(); }, { 'data-a': '' }),
      ...(kind() !== 'expense' ? [] : [st.who ? chip(`幫${st.who}付 ✕`, true, () => { st.who = ''; again(); }, { class: 'gs-acc gs-who', 'aria-label': `幫${st.who}付，點一下取消` }) : chip('幫人付', false, () => { people = true; paint(); accs.scrollLeft = 0; }, { class: 'gs-acc gs-who' })]),
      ...usableAccounts(d(), kind()).map((a) => chip(a.name, st.account === a.id, () => { st.account = a.id; again(); }, { 'data-a': String(a.id) })));
    accShow(accs);
  };
  paint(); return paint;
}
const friendsFirst = () => [...new Set([...(S.st.owed || []).filter((g) => g.advance === 'friend').map((g) => g.counterparty), ...((S.st.friend_names || {}).last_bill || []), ...((S.st.friend_names || {}).friends || [])])].filter(Boolean).slice(0, 20);
const paidFor = (who) => (who ? { advance: 'friend', counterparty: who, no_budget: false, no_stats: false } : {});
const FOR_WHO = /^幫(.{1,40}?)付(?:　|$)/;                                     // (先記著: the name waits in the note, taken out again when it is recorded)
const numOf = (v) => { const n = Number(String(v || '').normalize('NFKC').replace(/,/g, '')); return n > 0 ? n : 0; };
const usableAccounts = (d, kind) => { const n = {}; ((d && d.rows[kind]) || []).slice(0, 200).forEach((r) => { n[r[5]] = (n[r[5]] || 0) + 1; }); return activeAccounts().filter((a) => !a.stock).sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0)); };
function guessCard(g, amount, go, edit) {
  const a = acct(g.account_id) || {}, v = amount || g.amount, card = h('div', { class: 'gs-c', style: `--c:${catLook(g.category).color}` },
    h('button', { type: 'button', class: 'gs-go', 'aria-label': `記下 ${g.note || g.category} ${num(v, a.currency)}，${g.category}，${a.name}`, onclick: () => go(g, card) }, catChip(g.category), h('b', null, g.note || g.category, amount ? null : h('span', { class: 'num' }, ` ${num(v, a.currency)}`)), h('small', null, [g.note && g.category, a.name].filter(Boolean).join('・'))),
    h('button', { type: 'button', class: 'gs-edit', 'aria-label': `改「${g.note || g.category}」再記`, onclick: () => edit(g) }, '改'));
  return card;
}

// ------------------------------------------------------------------ 記一筆：先猜
function openGuess({ type = 'expense', date = '' } = {}) {
  const today = ymd(new Date()), kept = acct(S.entry.account_id), home = kept && !kept.archived && !kept.stock ? kept.id : (activeAccounts().find((a) => !a.stock) || activeAccounts()[0]).id;
  const m = { type, account_id: home, to_account_id: null, amount: '', to_amount: '', category: '', note: '', tags: pinnedTags(), time: '', advance: '', counterparty: '', due: '', no_budget: false, no_stats: false };
  if (typeof abroadEntry === 'function') abroadEntry(m);
  if (date && date !== today) m.time = `${date}T${nowLocal().slice(11, 16)}`;
  let d = null, text = '', busy = false, dlg = null;
  const st = { account: null, who: '' }, holder = h('div', { class: 'rows gs', style: 'padding:0;max-width:none' }), cards = h('div', { class: 'gs-cards', role: 'group', 'aria-label': '猜你要記的' }), accs = h('div', { class: 'gs-accs no-sheet-swipe', role: 'group', 'aria-label': '用哪個帳戶' });
  const amt = h('input', { class: 'amt', name: 'amount', inputmode: 'decimal', autocomplete: 'off', placeholder: '金額', 'aria-label': '金額', oninput: (e) => { m.amount = e.target.value; paint(); } });
  const later = h('button', { type: 'button', class: 'btn gs-later', title: '只記金額，類別和帳戶之後再選；對過答案才會算進帳戶和報表', onclick: () => keep() }, '先記著');
  const find = h('input', { class: 'gs-find', name: 'find', autocomplete: 'off', maxlength: 80, placeholder: '找類別、備註、帳戶', 'aria-label': '找類別、備註、帳戶', oninput: (e) => { text = e.target.value; paint(); } });
  const whole = (extra = {}) => { const at = m.time ? String(m.time).slice(0, 10) : ''; dlg.close(); openQuickAdd({ type: m.type, category: extra.category || '', date: at, full: true, fill: { amount: m.amount, note: extra.note || '', account_id: extra.account_id || st.account || m.account_id, ...paidFor(st.who), ...(extra.fill || {}) } }); };
  const when = () => new Date(m.time || Date.now());
  // recorded, or kept for later: the sheet is empty again for the next one (連續記帳) or closes
  const after = (card) => {
    if (card) card.classList.add('ok'); GS.at = 0;
    if (lsGet('pw_qa_more') === '1') { m.amount = amt.value = text = find.value = ''; st.who = ''; load(); } else setTimeout(() => dlg.close(), 180);
    refresh().catch(() => {});
  };
  const once = async (run) => { if (busy) return; busy = true; dlg.classList.add('gs-busy'); try { await run(); } catch (e) { fail(e); } finally { busy = false; dlg.classList.remove('gs-busy'); } };
  const go = (g, card) => once(async () => {
    amountExprApply(amt); const v = numOf(m.amount); if (m.amount.trim() && !v) throw new Error('金額要大於 0');
    await recordEntry({ ...m, category: g.category, note: g.note, account_id: g.account_id, amount: v ? m.amount : String(g.amount), ...paidFor(st.who) }, { bg: true }); S.entry.account_id = g.account_id; after(card);
  });
  const keep = () => once(async () => {
    amountExprApply(amt); if (!numOf(m.amount)) { amt.focus({ preventScroll: true }); throw new Error('先打金額，再按「先記著」'); }
    const mine = (acct(st.account) || {}).currency || S.st.base, cid = newClientId(), sum = numOf(m.amount), body = { later: true, type: m.type, amount: String(sum), note: [st.who && `幫${st.who}付`, text.trim()].filter(Boolean).join('　'), account_id: st.account || undefined, time: m.time || nowLocal().slice(0, 16), client_id: cid };
    // (a computer that cannot be reached: it stays in this phone's list and is sent again by itself, as an entry is)
    OUTBOX_BG.add(cid); let r; try { r = await api('POST', '/api/transactions', body); OUTBOX_BG.delete(cid); } catch (e) { if (!e.network) { OUTBOX_BG.delete(cid); throw e; } r = { queued: true }; outboxPaint(); }
    toast(r.queued ? '電腦連不上：先存在手機，電腦回來後自動補送' : `先記著 ${num(sum, mine)}${ccyTail(mine)}，有空再對答案`, false, r.queued ? null : { label: '復原', run: async () => { await api('POST', '/api/inbox/remove', { cid }); await afterChange('已收回'); } }); after(null);
  });
  const paint = () => {
    const v = numOf(typeof amountExpr === 'function' && amountExpr(m.amount) != null ? amountExpr(m.amount) : m.amount); later.classList.toggle('primary', v > 0);
    if (!d) { cards.replaceChildren(...[1, 2, 3, 4, 5, 6].map(() => h('div', { class: 'gs-c wait', 'aria-hidden': 'true' }))); return; }
    const o = { when: when(), amount: v, text, account: st.account }, list = guessFill(guessRank(d, d.rows[m.type] || [], o), m.type, { ...o, fallback: m.account_id }).filter((g) => acct(g.account_id) && (v || g.amount));
    const t = text.trim(); cards.replaceChildren(...list.map((g) => guessCard(g, v, go, (x) => { if (!m.amount && x.amount) m.amount = String(x.amount); whole(x); })));
    if (!list.length) cards.append(h('p', { class: 'hint gs-none' }, t ? `帳本裡沒有「${t}」。` : '同樣的東西記過兩次以後，這裡會猜你要記的。先打金額也可以。'));
    if (t && list.length < 6) cards.append(h('div', { class: 'gs-c' }, h('button', { type: 'button', class: 'gs-go', onclick: () => whole({ note: t }) }, h('span', { 'aria-hidden': 'true' }, '✎'), h('b', null, `備註寫「${t}」`), h('small', null, '到完整的表單選類別'))));
  };
  const paintAccs = guessRow(accs, st, { d: () => d, kind: () => m.type, redraw: () => paint(), other: () => { st.who = ''; whole({ fill: { advance: 'friend', counterparty: '' } }); } });
  const load = () => { guessData().then((x) => { d = x; }, () => { d = guessOffline(); }).then(() => { if (holder.isConnected || !dlg) { paintAccs(); paint(); } }); };
  const kinds = h('div', { class: 'seg', role: 'group', 'aria-label': '類型' }, [['expense', '支出'], ['income', '收入']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(m.type === k), onclick: (e) => { m.type = k; st.account = null; st.who = ''; e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); paintAccs(); paint(); } }, l)));
  const days = dayPick(m); for (const ev of ['click', 'change']) days.addEventListener(ev, () => setTimeout(paint, 0));
  // (what the habits say comes first: the guesses, or the amount with 先記著)
  const sum = h('div', { class: 'gs-amt' }, amt, later); holder.append(h('div', { class: 'gs-top' }, kinds, days), ...(guessMode() === 'later' ? [sum, cards, accs] : [cards, accs, sum]), find); paint();
  holder.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return; e.preventDefault(); amountExprApply(amt); const one = cards.querySelector('.gs-go'); if (one) one.focus(); });      // (Enter goes to the first guess; once more records it)
  const n = (S.st.inbox || []).filter((x) => String(x.source).startsWith('later')).length;
  dlg = openDialog({ title: `${date && date !== today ? `${date.slice(5).replace('-', '/')} ` : ''}記一筆`, wide: true, body: holder, headAct: lookEntryBtn(type, date), extraFoot: h('div', { class: 'gs-foot' }, h('button', { class: 'btn ghost gs-whole', type: 'button', onclick: () => whole() }, '完整的表單'),
    n ? h('button', { class: 'btn ghost', type: 'button', onclick: () => { dlg.close(); openAnswers(); } }, `對答案（${n}）`) : h('button', { class: 'btn ghost', type: 'button', onclick: () => { dlg.close(); openHabits(); } }, '記帳習慣')) });
  dlg.classList.add('gs-dlg'); amountPad(holder, m, { open: true }); load(); if (!onTouch()) amt.focus();
  return dlg;
}
// cannot be read now (no computer, nothing kept): what is typed most is in the state already
function guessOffline() {
  const cats = [], notes = [], rows = { expense: [], income: [] }, epoch = 719163, id = (l, v) => { let i = l.indexOf(v); if (i < 0) i = l.push(v) - 1; return i; }, day = dayNo({ epoch }, new Date()) - 1;
  (S.st.frequent || []).forEach((t) => { if (rows[t.type] && !t.advance) for (let k = 0; k < Math.min(3, t.count); k++) rows[t.type].push([-1, day - k, Number(t.amount), id(cats, t.category || ''), id(notes, (t.note || '').trim()), t.account_id, null]); });
  return { cats, notes, rows, epoch };
}

// ------------------------------------------------------------------ 對答案
function openAnswers() {
  const all = (S.st.inbox || []).filter((x) => numOf(x.amount)).slice().reverse(), rest = (S.st.inbox || []).length - all.length, total = all.length; if (!total) { openInbox(); return null; }
  let d = null, i = 0, st = { account: null, who: '' }, text = '', busy = false, dlg = null;
  const body = h('div', { class: 'rows gs', style: 'padding:0;max-width:none' });
  const next = () => { i += 1; st = { account: null, who: '' }; text = ''; draw(); };
  const once = async (run) => { if (busy) return; busy = true; dlg.classList.add('gs-busy'); try { await run(); } catch (e) { fail(e); } finally { busy = false; dlg.classList.remove('gs-busy'); } };
  const draw = () => {
    const it = all[i]; if (!it) { body.replaceChildren(h('div', { class: 'an-now' }, h('b', null, '✓'), h('span', null, '都對完了'), rest ? h('span', { class: 'hint' }, `還有 ${rest} 筆沒有帶入金額的，在待確認裡。`) : null)); refresh().catch(() => {}); setTimeout(() => { if (dlg.open) dlg.close(); }, 1400); return; }
    const kind = it.source === 'later-in' ? 'income' : 'expense', v = numOf(it.amount), known = inboxAccount(it.card, activeAccounts()), asked = FOR_WHO.exec(it.note || ''), note = String(it.note || '').replace(FOR_WHO, ''), hint = [it.merchant, note].filter(Boolean).join(' '); if (st.account == null && known) st.account = known.id; if (asked && !st.who) st.who = asked[1];
    const mine = () => (acct(st.account) || {}).currency || S.st.base;                  // (an account already chosen says the currency; 1.81.107)
    const go = (g, card) => once(async () => {
      await recordEntry({ type: kind, account_id: g.account_id, amount: it.amount, category: g.category, note: g.note || hint, tags: pinnedTags(), time: String(it.created_at).slice(0, 16), advance: '', ...paidFor(st.who) });
      await api('POST', '/api/inbox/remove', { cid: it.cid }); inboxRemember(it.card, g.account_id); GS.at = 0; card.classList.add('ok'); setTimeout(next, 160);
    });
    const edit = (g = {}) => { dlg.close(); inboxConfirm({ ...it, guess: g.category || it.guess, note: g.note && !note ? g.note : note }, g.account_id || st.account, g.fill || paidFor(st.who)); };
    const cards = h('div', { class: 'gs-cards', role: 'group', 'aria-label': '這筆是' }), paint = () => {
      const o = { when: new Date(it.created_at), amount: v, text, account: st.account }; let list = d ? guessRank(d, d.rows[kind] || [], o) : [];
      if (it.guess && !text) list = [{ category: it.guess, note: hint, account_id: st.account || (list[0] || {}).account_id || S.entry.account_id || activeAccounts()[0].id }, ...list.filter((x) => x.category !== it.guess)].slice(0, 6);      // (a 分類規則 knows the shop)
      list = guessFill(list, kind, { ...o, fallback: S.entry.account_id || activeAccounts()[0].id }).filter((g) => acct(g.account_id));
      cards.replaceChildren(...list.map((g) => guessCard(g, v, go, edit)));
      sum.replaceChildren(num(v, mine()), h('small', null, ccyTail(mine())));
    };
    const sum = h('b', { class: 'num' }), accs = h('div', { class: 'gs-accs no-sheet-swipe', role: 'group' }), row = guessRow(accs, st, { d: () => d, kind: () => kind, redraw: () => paint(), other: () => edit({ fill: { advance: 'friend', counterparty: '' } }) });
    const t = new Date(it.created_at), find = h('input', { class: 'gs-find', name: 'find', autocomplete: 'off', maxlength: 80, placeholder: '找類別、備註、帳戶', 'aria-label': '找類別、備註、帳戶', oninput: (e) => { text = e.target.value; paint(); } });
    body.replaceChildren(h('div', { class: 'an-bar', role: 'img', 'aria-label': `第 ${i + 1} 筆，共 ${total} 筆` }, h('i', { style: `width:${Math.round(i / total * 100)}%` })),
      h('div', { class: 'an-now' }, h('span', { class: 'muted' }, `${t.getMonth() + 1}/${t.getDate()} 週${'日一二三四五六'[t.getDay()]} ${String(it.created_at).slice(11, 16)}${kind === 'income' ? '・收入' : ''}`), sum, hint ? h('span', null, hint) : null), cards, accs, find,
      h('div', { class: 'row-inline' }, h('button', { class: 'btn sm', type: 'button', onclick: () => edit() }, '完整的表單'), h('button', { class: 'btn sm ghost an-skip', type: 'button', onclick: next }, '先跳過'),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => once(async () => { if (!(await confirmBox({ title: '刪掉這筆？', message: `${num(v, mine())}${ccyTail(mine())} 不記下，直接刪掉。`, confirmLabel: '刪掉', danger: true }))) return; await api('POST', '/api/inbox/remove', { cid: it.cid }); next(); }) }, '刪掉')));
    paint(); requestAnimationFrame(row);
  };
  dlg = openDialog({ title: `對答案（${total}）`, wide: true, body }); dlg.classList.add('gs-dlg'); dlg.addEventListener('close', () => { refresh().catch(() => {}); });
  body.append(h('p', { class: 'hint' }, '讀取中…')); guessData().then((x) => { d = x; }, () => { d = guessOffline(); }).then(draw);
  return dlg;
}

// ------------------------------------------------------------------ 記帳習慣
const HB_LEAST = 20;
// how often one of the six would have been right: every one of the last `n` guessed again with only what was in the book before it
function guessBack(d, kind, n = 60) {
  const rows = (d.rows[kind] || []), at = (r) => { const x = new Date((r[1] - d.epoch) * 864e5), m = r[0] < 0 ? 720 : r[0]; return new Date(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate(), Math.floor(m / 60), m % 60); };
  let ok = 0, first = 0, k = 0;
  for (let i = 0; i < Math.min(n, rows.length - 10); i++) { const r = rows[i]; if (!d.cats[r[3]]) continue; const list = guessRank(d, rows.slice(i + 1, i + 601), { when: at(r), amount: r[2] }), j = list.findIndex((g) => g.category === d.cats[r[3]] && g.account_id === r[5]); k += 1; if (j >= 0) ok += 1; if (j === 0) first += 1; }
  return { n: k, ok, first };
}
function habitsOf(d) {
  const rows = (d.rows.expense || []), n = rows.length, count = (f) => { const c = {}; rows.forEach((r) => { const k = f(r); c[k] = (c[k] || 0) + 1; }); return c; };
  const cats = Object.values(count((r) => r[3])).sort((a, b) => b - a); let sum = 0, top = 0; for (const c of cats) { if (sum >= n * .8) break; sum += c; top += 1; }
  const pair = count((r) => `${r[3]}|${r[5]}`), best = {}; Object.entries(pair).forEach(([k, v]) => { const c = k.split('|')[0]; best[c] = Math.max(best[c] || 0, v); });
  const same = count((r) => `${r[3]}|${r[4]}`), again = rows.filter((r) => d.notes[r[4]] && same[`${r[3]}|${r[4]}`] > 1).length, wait = rows.map((r) => r[6]).filter((x) => x != null), late = wait.filter((x) => x > 180).length, hours = Array(24).fill(0); rows.forEach((r) => { if (r[0] >= 0) hours[Math.floor(r[0] / 60)] += 1; });
  return { n, cats: cats.length, top, accounts: Object.keys(count((r) => r[5])).length, sure: n ? Object.values(best).reduce((a, b) => a + b, 0) / n : 0, again: n ? again / n : 0, late: wait.length >= 10 ? late / wait.length : null, hours, back: guessBack(d, 'expense') };
}
// what stands out in the record sheet: chosen by the person here, or by the habits (kept on this device once they were looked at)
const guessMode = () => { const v = lsGet('pw_entry_mode') || ''; return v || lsGet('pw_entry_auto') || 'guess'; };
function openHabits() {
  const body = h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('p', { class: 'hint' }, '在你的裝置上整理中…')), dlg = openDialog({ title: '我的記帳習慣', wide: true, body }); dlg.classList.add('gs-dlg');
  GS.at = 0;
  guessData().then((d) => {
    const x = habitsOf(d), pct = (v) => Math.round(v * 100);
    if (x.n < HB_LEAST) { body.replaceChildren(h('p', { class: 'hb-kind' }, `再記 ${HB_LEAST - x.n} 筆支出就看得出來`), h('p', { class: 'hint' }, `現在有 ${x.n} 筆。`)); return; }
    const hit = x.back.n ? x.back.ok / x.back.n : 0, late = x.late != null && x.late >= .4, auto = late || hit < .5 ? 'later' : 'guess'; lsSet('pw_entry_auto', auto);
    const kind = late ? '你常常事後才補' : x.again >= .5 ? '你記的東西很固定' : x.cats > 12 ? '你的分類細，變化也多' : '你當下就記，內容常常不同';
    const why = auto === 'later' ? (late ? '所以「先記著」放前面：當下只打金額，有空再對答案。' : '猜中的機會不到一半，所以「先記著」放前面：當下只打金額，有空再對答案。') : '所以猜的卡片放前面：大多數點一下就記好。';
    const row = (words, part) => h('div', { class: 'hb-row' }, h('span', null, words), h('i', { 'aria-hidden': 'true', style: `--p:${pct(part)}%` })), most = Math.max(1, ...x.hours);
    const mode = h('div'), paintMode = () => mode.replaceChildren(lookSeg('記一筆先放哪個', [['', `自動（${auto === 'later' ? '先記著' : '猜的卡片'}）`], ['guess', '猜的卡片'], ['later', '先記著']], lsGet('pw_entry_mode') || '', (v) => { lsSet('pw_entry_mode', v); paintMode(); })); paintMode();
    body.replaceChildren(h('p', { class: 'hb-kind' }, h('b', null, kind)), h('p', { style: 'margin:0' }, why),
      h('div', { class: 'hb-list' },
        row(['打完金額，六張卡片裡有對的：', h('b', null, `${pct(hit)}%`), `（拿最近 ${x.back.n} 筆，只用它之前的紀錄重猜；第一張就對 ${pct(x.back.n ? x.back.first / x.back.n : 0)}%）`], hit),
        row(['用過 ', h('b', null, `${x.cats} 個類別`), `，其中 ${x.top} 個就佔了八成`], x.top / Math.max(1, x.cats)),
        row(['知道類別，帳戶猜得中：', h('b', null, `${pct(x.sure)}%`), `（用過 ${x.accounts} 個帳戶）`], x.sure),
        row(['同樣的東西記過不只一次：', h('b', null, `${pct(x.again)}%`)], x.again),
        x.late == null ? null : row(['過了 3 小時才記：', h('b', null, `${pct(x.late)}%`)], x.late)),
      h('div', null, h('div', { class: 'hb-day', role: 'img', 'aria-label': `最常記的時間是 ${x.hours.indexOf(most)} 點` }, x.hours.map((v) => h('i', { style: `height:${Math.round(v / most * 100)}%` }))), h('div', { class: 'hb-hours' }, h('span', null, '0 點'), h('span', null, '6'), h('span', null, '12'), h('span', null, '18'), h('span', null, '24'))),
      h('div', { class: 'field' }, h('span', { style: 'font-weight:500' }, '記一筆先放哪個'), mode), h('p', { class: 'hint' }, `看的是最近 ${x.n} 筆支出。只在你的裝置上算、只給你看，不會傳出去；這台只記住「先放哪個」。`),
      lookNew('entry') ? null : h('button', { class: 'btn primary', type: 'button', onclick: () => { lsSet('pw_view_entry', '1'); dlg.close(); openQuickAdd({}); } }, '試試「先猜」的記一筆'));
  }, (e) => body.replaceChildren(h('p', { class: 'hint' }, `現在讀不到：${(e && e.message) || e}`)));
  return dlg;
}
