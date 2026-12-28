// 1.81.106 對答案 (使用者 2026-12-26 17:16～17:23: 分類很多、每次的帳戶都不一樣;「先丟數字，再對答案」; 診斷在自己的裝置上做).
// Read only when it is used (needScript, LAZY_JS). One guess is always a whole answer: what, which category AND which account. Two things use it (the record sheet that
// began with the guesses, 「先猜」, went in 1.81.118: he kept the ordinary one, which has 先記著 now — app-tiles.js):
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
    const mine = () => it.ccy || (acct(st.account) || {}).currency || S.st.base;                  // (an account already chosen says the currency; 1.81.107)
    const near = it.ccy ? fxRound(v * fxNow(it.ccy, S.st.base), S.st.base) || v : v;                    // (1.81.118: JPY 1,200 — the habits are about what it comes to)
    const go = (g, card) => once(async () => {
      const m = { type: kind, account_id: g.account_id, amount: it.amount, category: g.category, note: g.note || hint, tags: pinnedTags(), time: String(it.created_at).slice(0, 16), advance: '', ...paidFor(st.who) };
      await recordEntry(it.ccy ? await fxFill(m, it.ccy, it.amount) : m);
      await api('POST', '/api/inbox/remove', { cid: it.cid }); inboxRemember(it.card, g.account_id); GS.at = 0; card.classList.add('ok'); setTimeout(next, 160);
    });
    const edit = (g = {}) => { dlg.close(); inboxConfirm({ ...it, guess: g.category || it.guess, note: g.note && !note ? g.note : note }, g.account_id || st.account, g.fill || paidFor(st.who)); };
    const cards = h('div', { class: 'gs-cards', role: 'group', 'aria-label': '這筆是' }), paint = () => {
      const o = { when: new Date(it.created_at), amount: near, text, account: st.account }; let list = d ? guessRank(d, d.rows[kind] || [], o) : [];
      if (it.guess && !text) list = [{ category: it.guess, note: hint, account_id: st.account || (list[0] || {}).account_id || S.entry.account_id || activeAccounts()[0].id }, ...list.filter((x) => x.category !== it.guess)].slice(0, 6);      // (a 分類規則 knows the shop)
      list = guessFill(list, kind, { ...o, fallback: S.entry.account_id || activeAccounts()[0].id }).filter((g) => acct(g.account_id));
      cards.replaceChildren(...list.map((g) => guessCard(g, near, go, edit)));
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
function openHabits() {
  const body = h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('p', { class: 'hint' }, '在你的裝置上整理中…')), dlg = openDialog({ title: '我的記帳習慣', wide: true, body }); dlg.classList.add('gs-dlg');
  GS.at = 0;
  guessData().then((d) => {
    const x = habitsOf(d), pct = (v) => Math.round(v * 100);
    if (x.n < HB_LEAST) { body.replaceChildren(h('p', { class: 'hb-kind' }, `再記 ${HB_LEAST - x.n} 筆支出就看得出來`), h('p', { class: 'hint' }, `現在有 ${x.n} 筆。`)); return; }
    const hit = x.back.n ? x.back.ok / x.back.n : 0, late = x.late != null && x.late >= .4;
    const kind = late ? '你常常事後才補' : x.again >= .5 ? '你記的東西很固定' : x.cats > 12 ? '你的分類細，變化也多' : '你當下就記，內容常常不同';
    const why = late || hit < .5 ? '不想當場選類別時，記一筆打完金額按「先記著」，有空再對答案。' : '先記著的，對答案時大多數點一下就記好。';
    const row = (words, part) => h('div', { class: 'hb-row' }, h('span', null, words), h('i', { 'aria-hidden': 'true', style: `--p:${pct(part)}%` })), most = Math.max(1, ...x.hours);
    body.replaceChildren(h('p', { class: 'hb-kind' }, h('b', null, kind)), h('p', { style: 'margin:0' }, why),
      h('div', { class: 'hb-list' },
        row(['打完金額，六張卡片裡有對的：', h('b', null, `${pct(hit)}%`), `（拿最近 ${x.back.n} 筆，只用它之前的紀錄重猜；第一張就對 ${pct(x.back.n ? x.back.first / x.back.n : 0)}%）`], hit),
        row(['用過 ', h('b', null, `${x.cats} 個類別`), `，其中 ${x.top} 個就佔了八成`], x.top / Math.max(1, x.cats)),
        row(['知道類別，帳戶猜得中：', h('b', null, `${pct(x.sure)}%`), `（用過 ${x.accounts} 個帳戶）`], x.sure),
        row(['同樣的東西記過不只一次：', h('b', null, `${pct(x.again)}%`)], x.again),
        x.late == null ? null : row(['過了 3 小時才記：', h('b', null, `${pct(x.late)}%`)], x.late)),
      h('div', null, h('div', { class: 'hb-day', role: 'img', 'aria-label': `最常記的時間是 ${x.hours.indexOf(most)} 點` }, x.hours.map((v) => h('i', { style: `height:${Math.round(v / most * 100)}%` }))), h('div', { class: 'hb-hours' }, h('span', null, '0 點'), h('span', null, '6'), h('span', null, '12'), h('span', null, '18'), h('span', null, '24'))),
      h('p', { class: 'hint' }, `看的是最近 ${x.n} 筆支出。只在你的裝置上算、只給你看，不會傳出去，也不會存下來。`));
  }, (e) => body.replaceChildren(h('p', { class: 'hint' }, `現在讀不到：${(e && e.message) || e}`)));
  return dlg;
}
