// 1.81.127 「對一對」 (使用者 2026-12-30「2-9都做」): 一次對完全部帳戶的餘額 (第 2 項) and 統一發票對獎 (第 3 項); 1.81.128 全部類別的預算. Read when one of them is opened (needScript, LAZY_JS); needs app-withdraw.js / app-desk.js for nothing.
'use strict';

// The line on top says more or less as things are filled in: it keeps the room of its longest words, so no row moves under the finger going down the list
const sumSteady = (sum) => { const keep = () => { if (!sum.isConnected) return; const h0 = sum.offsetHeight; if (h0 > (parseFloat(sum.style.minHeight) || 0)) sum.style.minHeight = `${h0}px`; }; requestAnimationFrame(() => requestAnimationFrame(keep)); return keep; };

// ------------------------------------------------------------------ 全部帳戶的餘額
// Every account that is not a stock one, with what the book says; only what is different is typed. All of it is written down in one go (POST /api/accounts/calibrate: all or none).
// (a card's balance here is all that is owed, billed or not: 應繳 of this month's bill is another number, so the line says which)
// A phone's number pad has no minus: an account that owes (a card) has a − in front of its box already, one tap turns it round.
function openCalibrateAll(back) {
  const pool = activeAccounts().filter((a) => !a.stock).map((a) => ({ ...a })), typed = S.calTyped || (S.calTyped = {}), sign = S.calSign || (S.calSign = {});
  if (!pool.length) return toast('沒有可以校正的帳戶');
  const owes = (a) => a.balance < 0 || (a.balance === 0 && CARD_RE.test(a.name || '')), minus = (a) => (a.id in sign ? sign[a.id] : owes(a));
  const read = (a) => { const t = String(typed[a.id] || '').replace(/[,\s]/g, '').replace('−', '-'); if (t === '') return null; if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN; const v = Number(t); return minus(a) && v > 0 ? -v : v; };
  const gap = (a) => { const v = read(a), k = 10 ** digits(a.currency); return v == null || Number.isNaN(v) ? v : Math.round(v * k - a.balance * k) / k; };
  const sum = h('div', { class: 'cal-preview', role: 'status' }), shown = [];
  const wanted = () => pool.map((a) => [a, gap(a)]).filter(([, d]) => d).map(([a]) => ({ id: a.id, actual: String(read(a)) }));
  const paint = () => {
    shown.forEach(([a, said, turn, same, find]) => {
      const d = gap(a); same.setAttribute('aria-pressed', String(d === 0)); turn.textContent = minus(a) ? '−' : '＋'; turn.setAttribute('aria-pressed', String(minus(a))); find.at(d);
      said.className = 'ca-said' + (!d ? '' : d > 0 ? ' pos' : ' neg');      // (the same: the ✓ says it, and nothing moves under the finger going down the list)
      said.replaceChildren(...(d == null || d === 0 ? [] : Number.isNaN(d) ? ['請輸入數字'] : [h('span', null, a.balance <= 0 && read(a) < 0 ? (d > 0 ? '少欠 ' : '多欠 ') : d > 0 ? '多了 ' : '少了 ', h('b', { class: 'num' }, num(Math.abs(d), a.currency, false, true)), ccyTail(a.currency)), find.ask]));
    });
    const got = pool.map((a) => [a, gap(a)]).filter(([, d]) => d != null), bad = got.some(([, d]) => Number.isNaN(d)), off = got.filter(([, d]) => d), same = got.length - off.length;
    sum.className = 'cal-preview' + (bad ? ' bad' : '');
    sum.replaceChildren(bad ? '有一格不是數字' : !got.length ? '打開銀行 App 對著看：一樣的，點左邊「帳上」的金額；不一樣的，填右邊。'
      : h('div', null, off.length ? h('span', null, `${off.length} 個不一樣，會記 `, h('b', null, `${off.length} 筆`), '「誤差」') : `${same} 個和帳上一樣`, same && off.length ? h('span', { class: 'muted' }, `（另外 ${same} 個一樣）`) : null));
    const go = list.closest('dialog') && list.closest('dialog').querySelector('button[type=submit]'); if (go && !go.disabled) go.textContent = got.length && !off.length && !bad ? '對過了' : '校正';
  };
  const rows = pool.map((a) => {
    const said = h('span', { class: 'ca-said' }), turn = h('button', { type: 'button', class: 'ca-sign', title: '欠的錢是負的；點一下換正負', 'aria-label': `「${a.name}」是欠的錢`, onclick: () => { sign[a.id] = !minus(a); paint(); } });
    const box = h('input', { class: 'amt', name: `cal-${a.id}`, inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'next', value: typed[a.id] || '', placeholder: num(Math.abs(a.balance), a.currency, false, true), 'aria-label': `「${a.name}」實際的餘額`,
      oninput: (e) => { typed[a.id] = e.target.value; paint(); }, onkeydown: (e) => { if (e.key !== 'Enter') return; const all = [...list.querySelectorAll('input.amt')], next = all[all.indexOf(e.target) + 1]; if (next) { e.preventDefault(); next.focus(); } } });
    // 1.81.128: the bank says the same: one tap, no typing (again takes it back). Every account that was compared keeps the day
    const same = h('button', { type: 'button', class: 'ca-same num', title: '和銀行、錢包一樣就點一下', 'aria-label': `「${a.name}」和帳上的 ${num(a.balance, a.currency, false, true)} 一樣`,
      onclick: () => { const on = gap(a) === 0; sign[a.id] = a.balance < 0; typed[a.id] = on ? '' : String(Math.abs(a.balance)); box.value = typed[a.id]; paint(); } }, `帳上 ${num(a.balance, a.currency, false, true)}${ccyTail(a.currency)}`);
    const find = gapFinder(a, wanted), has = () => { same.textContent = `帳上 ${num(a.balance, a.currency, false, true)}${ccyTail(a.currency)}`; box.placeholder = num(Math.abs(a.balance), a.currency, false, true); };
    shown.push([a, said, turn, same, find, has]);
    return h('li', { class: 'ca-row', 'data-acc-id': String(a.id) }, accChip(a, 'sm'), h('span', { class: 'ca-name' }, h('b', null, a.name), h('span', { class: 'ca-has' }, same, CARD_RE.test(a.name || '') ? h('small', { class: 'muted ca-all-owed' }, '含未出帳') : null, checkedMark(a))),
      h('span', { class: 'ca-box' }, turn, box), said, find.el);
  });
  const list = h('ul', { class: 'ca-list' }, rows);
  paint(); sumSteady(sum);
  const dlg = openDialog({
    title: '校正帳戶餘額', headAct: pool.length > 1 ? h('button', { class: 'btn sm ghost ca-one', type: 'button', onclick: (e) => { e.target.closest('dialog').close(); back(); } }, '只對一個') : null,
    body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, sum, list,
      h('p', { class: 'hint', style: 'margin:0' }, '沒點也沒填的不會動。差的金額會記成收入（實際比較多）或支出（實際比較少），類別 difference、備註「誤差」，之後可以在「交易」看到或刪除。信用卡填現在欠的總額，不是這期應繳的金額。')),
    primary: { label: '校正', run: async () => {
      const got = pool.map((a) => [a, read(a)]).filter(([, v]) => v != null);
      if (!got.length) throw new Error('請至少填一個帳戶的實際餘額');
      if (got.some(([, v]) => Number.isNaN(v))) throw new Error('有一格不是數字，例如 12345.6');
      const r = await api('POST', '/api/accounts/calibrate', { accounts: got.map(([a, v]) => ({ id: a.id, actual: String(v), current: a.balance })) });
      S.calTyped = {}; S.calSign = {};
      const made = r.accounts.filter((x) => x.changed), own = typeof LOC === 'object' && LOC && LOC.mode === 'local';
      const undo = async () => { try { for (const x of made) await api('DELETE', `/api/transactions/${x.entry_id}`); await afterChange('已復原，餘額回到校正以前'); } catch (e) { fail(e); } };
      if (!made.length) { await afterChange(`${r.accounts.length} 個都和帳上一樣，記住今天對過了`); return; }
      await afterChange(`已校正 ${made.length} 個帳戶：${made.slice(0, 3).map((x) => `${x.name} ${x.type === 'income' ? '＋' : '−'}${num(x.amount, x.currency, false, true)}${ccyTail(x.currency)}`).join('、')}${made.length > 3 ? '…' : ''}`, own ? undefined : { label: '復原', run: undo });      // (on the phone's own copy those entries have no number of the computer's yet: they wait)
    } },
  });
  gapFollow(dlg, () => { pool.forEach((a) => Object.assign(a, S.st.accounts.find((x) => x.id === a.id))); shown.forEach((x) => x[5]()); paint(); });
  return dlg;
}

// ------------------------------------------------------------------ 對不上時，幫你找哪一筆記錯
// 1.81.129 (使用者 2026-12-30 13:19 選的第 1 項): what an account is off by says which entry it may be (app/gapfind.py). 「找哪一筆記錯」 stands beside the difference; asked, up to three entries come under it, each with
// the button that puts it right. 復原 is in the same place (a toast under an open form cannot be reached). After that the account is compared again by itself, with what was typed still there.
// `wanted()`: everything compared so far — two accounts looked at together tell more than one (一個多了 65、一個少了 65).
function gapFollow(dlg, fresh) { const on = () => { if (dlg.isConnected) fresh(); }; window.addEventListener('tallomi:refreshed', on); dlg.addEventListener('close', () => window.removeEventListener('tallomi:refreshed', on)); }
function gapFinder(a, wanted) {
  const el = h('div', { class: 'gap-box', hidden: true, role: 'status' }), m = (v) => `${num(v, a.currency, false, true)}${ccyTail(a.currency)}`, day = (t) => t.time.slice(5, 10).replace('-', '/').replace(/^0/, '');
  let my = 0, gap = null, for_ = null, done = null;
  const ask = h('button', { type: 'button', class: 'btn sm ghost gap-ask', onclick: () => look() }, '找哪一筆記錯');
  const name = (id) => (acct(id) || {}).name || '別的帳戶', other = (t) => (t.type === 'expense' ? '收入' : '支出');
  const says = { dup: (t) => ['同一筆好像記了兩次', '刪掉一筆'], flip: (t) => (t.type === 'transfer' ? ['轉帳的方向可能反了', '對調'] : [`應該是${other(t)}？`, `改成${other(t)}`]), amount: (t, to) => [`應該是 ${m(to)}？`, `改成 ${m(to)}`],
    account: (t, to) => (to === a.id ? [`記在「${t.account}」`, '改到這裡'] : [`應該從「${name(to)}」付？`, `改到${name(to)}`]), look: () => ['金額剛好一樣，是這個帳戶的嗎？', '打開看'], fee: (t, to) => [`手續費 ${m(to)} 沒記？`, '記手續費'], again: () => ['每個月都有，這次還沒記？', '補記'] };
  const later = (t) => ({ type: t.type, account_id: t.account_id, amount: String(t.amount), category: t.category, note: t.note });
  const put = async (x, btn) => {
    const t = x.tx, said = `${day(t)} ${t.note || t.category || TYPE_LABEL[t.type]} ${m(t.amount)}`;
    if (x.kind === 'fee') return openQuickAdd({ type: 'expense', title: '漏記的手續費', seed: { type: 'expense', account_id: a.id, amount: String(x.to), category: '手續費', note: '轉帳手續費' }, date: t.time.slice(0, 10), onSaved: refresh });
    if (x.kind === 'again') return openQuickAdd({ type: t.type, title: `「${a.name}」漏記的一筆`, seed: later(t), onSaved: refresh });
    if (!x.direct) return openTxDialog(t);
    btn.disabled = true;
    try {
      const r = await api('POST', '/api/transactions/bulk', { ids: [t.id], action: x.kind === 'dup' ? 'delete' : x.kind, ...(x.kind === 'account' ? { account_id: x.to } : x.kind === 'amount' ? { value: String(x.to) } : {}) });
      if (!r.changed) throw new Error('這一筆不能直接改，請到「交易」裡打開它');
      done = { undo: r.undo, text: `${x.kind === 'dup' ? '刪掉了' : '改好了'}：${said}${x.kind === 'dup' ? '' : ` → ${says[x.kind](t, x.to)[1].replace(/^改[成到]/, '').replace('這裡', a.name)}`}` };
      watchSync(); await refresh();
    } catch (e) { btn.disabled = false; fail(e); }
  };
  const back = async (btn) => { btn.disabled = true; try { await api('POST', '/api/undo', { token: done.undo }); done = null; await refresh(); } catch (e) { btn.disabled = false; fail(e); } };
  const doneLine = () => (done ? h('p', { class: 'gap-done' }, h('span', null, done.text, gap === 0 ? '，現在對上了' : ''), done.undo ? h('button', { type: 'button', class: 'btn sm ghost', onclick: (e) => back(e.currentTarget) }, '復原') : null) : null);
  const draw = (...rest) => { const has = [doneLine(), ...rest].filter(Boolean); el.hidden = !has.length; el.replaceChildren(...has); };
  async function look() {
    const mine = ++my; for_ = gap; ask.hidden = true; draw(h('p', { class: 'muted' }, '找找看…'));
    let got; try { got = ((await api('POST', '/api/accounts/gap', { accounts: wanted() })).accounts || {})[a.id]; } catch (e) { if (mine === my) { ask.hidden = false; for_ = null; draw(); } fail(e); return; }
    if (mine !== my || !el.isConnected) return;
    const list = (got && got.items) || [], d = Math.abs(gap);
    draw(h('p', { class: 'muted gap-top' }, list.length ? `最像的 ${list.length} 筆` : '沒有看起來像記錯的', got && got.since ? `（從 ${got.since.slice(5).replace('-', '/').replace(/^0/, '')} 對過以後找）` : '（找了最近 60 天）'),
      list.length ? h('ul', { class: 'gap-list' }, list.map((x) => { const [why, does] = says[x.kind](x.tx, x.to), t = x.tx;
        return h('li', null, h('button', { type: 'button', class: 'gap-what', title: '打開這一筆', onclick: () => openTxDialog(t) }, h('b', null, `${day(t)} ${t.note || t.category || TYPE_LABEL[t.type]}`), h('span', { class: 'num' }, m(Math.abs(t.amount))), h('small', { class: 'muted' }, why)),
          h('button', { type: 'button', class: 'btn sm gap-do', onclick: (e) => put(x, e.currentTarget) }, x.direct || ['fee', 'again', 'look'].includes(x.kind) ? does : '打開改')); })) : null,
      h('p', { class: 'gap-none' }, h('span', { class: 'muted' }, list.length ? '都不是？可能漏記了一筆' : '可能漏記了一筆'), h('button', { type: 'button', class: 'btn sm ghost', onclick: () => openQuickAdd({ type: gap < 0 ? 'expense' : 'income', title: `「${a.name}」漏記的一筆`, seed: { type: gap < 0 ? 'expense' : 'income', account_id: a.id, amount: String(d) }, onSaved: refresh }) }, `補記 ${m(d)}`)));
  }
  return { el, ask, at: (d) => {                                               // the difference as it is now: another one, and what was found for the old one goes
    if (d === gap) return; gap = d; if (for_ === d && d) return; for_ = null; my += 1; ask.hidden = false; draw(); } };
}

// ------------------------------------------------------------------ 全部類別的預算
// 1.81.128 (使用者 2026-12-30「都做」第 3 項「一次設好全部預算」): every expense category with its budget in a box, and beside its name what a month usually comes to (/api/budgets/usual), a tap puts that in.
// The biggest first; a 子類別 only when it has a budget of its own (its parent's counts what is spent on it, so it is not in the sum); the ones nothing was spent on for half a year folded away.
// Written down together (PUT /api/budgets/all: all or none), only the ones that were changed; what a category carries over stays as it is.
async function openBudgetsAll() {
  const base = S.st.base, info = S.st.cat_info || {}, up = info.parents || {}, use = info.usage || {}, have = S.st.budgets || {}, was = (c) => Number(have[c]) || 0, typed = {};
  const u = await api('GET', '/api/budgets/usual').catch(() => ({ items: {}, income: null })), usual = u.items || {};
  const all = [...new Set([...Object.keys(have), ...(info.expense || [])])].filter((c) => c && c !== '未分類' && (have[c] || !(use[c] && use[c].income && !use[c].expense)));
  if (!all.length) { toast('還沒有支出類別'); return; }
  const other = (c) => { const y = yearHere(c), m = budHere(c); return y ? y.limit / 12 : (m && m.limit) || 0; };                 // (1.81.142: a budget for the year, or for this month only, is one too: in the list, not among the quiet ones)
  const weight = (c) => (usual[c] ? usual[c].usual : was(c) || other(c)), tops = all.filter((c) => !up[c] || !all.includes(up[c])).sort((a, b) => weight(b) - weight(a) || catCmp(a, b)), order = tops.flatMap((c) => [c, ...all.filter((k) => up[k] === c && (was(k) || other(k)))]);
  const quiet = order.filter((c) => !weight(c)), main = order.filter((c) => weight(c)); if (!main.length) main.push(...quiet.splice(0));
  const kid = (c) => !!up[c] && all.includes(up[c]), text = (c) => (c in typed ? typed[c] : was(c) ? String(was(c)) : ''), read = (c) => { const t = shorthandAmount(text(c)); return t === '' ? 0 : /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : NaN; };
  const sum = h('div', { class: 'cal-preview', role: 'status' }), foot = h('span', { class: 'bl-total num' }), shown = [], changed = () => order.filter((c) => c in typed && read(c) !== was(c));
  const steady = (c) => !text(c) && !kid(c) && usual[c] && usual[c].mid && usual[c].n > 1 && !yearHere(c);                     // (a trip of last month is not what a month usually comes to: only by its own tap)
  const fillAll = h('div', { class: 'row-inline' }, h('button', { type: 'button', class: 'btn sm', onclick: () => { shown.forEach(([c, box]) => { if (steady(c)) { typed[c] = String(usual[c].fill); box.value = typed[c]; } }); paint(); } }, '沒設的都填平常的'));
  const paint = () => {
    const bad = order.some((c) => Number.isNaN(read(c))), top = order.filter((c) => !kid(c) || !read(up[c])), total = top.reduce((t, c) => t + (read(c) || 0), 0), n = top.filter((c) => read(c) > 0).length, left = u.income == null ? null : u.income - total;
    shown.forEach(([c, , said, tap]) => { const v = read(c); if (tap) tap.setAttribute('aria-pressed', String(!!usual[c] && v === usual[c].fill)); said.className = `ca-said${Number.isNaN(v) ? ' neg' : ''}`; said.textContent = Number.isNaN(v) ? '請輸入數字' : c in typed && v !== was(c) ? (was(c) ? `原本 ${num(was(c), base)}` : '') : ''; });
    sum.className = `cal-preview${bad ? ' bad' : ''}`;
    sum.replaceChildren(...(bad ? ['有一格不是數字'] : [h('div', null, n ? [`${n} 個類別，合計每月 `, h('b', { class: 'num' }, num(total, base))] : '還沒有設預算。點類別下面「平常」的金額就會填進去。'),
      left == null || !n ? null : h('div', { class: 'muted' }, `平常一個月收入 ${num(Math.round(u.income), base)}，`, left >= 0 ? `排完還有 ${num(Math.round(left), base)}` : h('b', { class: 'neg' }, `多排了 ${num(Math.round(-left), base)}`))].filter(Boolean)));
    foot.textContent = n ? `合計 ${num(total, base)}` : ''; fillAll.hidden = !order.some(steady);
  };
  const row = (c) => {
    const said = h('span', { class: 'ca-said' }), x = usual[c], yr = yearHere(c), mine = budHere(c), own = mine && mine.usual != null ? h('small', { class: 'muted' }, `這個月 ${num(mine.base_limit != null ? mine.base_limit : mine.limit, base)}`) : null;
    // 1.81.142: one with a budget for the whole year is changed in its own form
    if (yr) return h('li', { class: `ca-row${kid(c) ? ' kid' : ''}`, 'data-cat': c }, catChip(c, 'sm'), h('span', { class: 'ca-name' }, h('b', null, c), h('span', { class: 'ca-has' }, h('small', { class: 'muted' }, yearSays(yr)))), h('button', { type: 'button', class: 'btn sm ghost bl-year num', onclick: (e) => { e.target.closest('dialog').close(); openBudget(c); } }, `今年 ${num(yr.limit, base)}`));
    const box = h('input', { class: 'amt', name: `bud-${c}`, inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'next', value: text(c), placeholder: '不設', 'aria-label': `「${c}」每月預算`, oninput: (e) => { typed[c] = e.target.value; paint(); },
      onkeydown: (e) => { if (e.key !== 'Enter') return; const every = [...e.target.closest('dialog').querySelectorAll('.bl-list input.amt')], next = every[every.indexOf(e.target) + 1]; if (next) { e.preventDefault(); next.focus(); } } });
    const tap = x ? h('button', { type: 'button', class: 'ca-same num', title: x.n === 1 ? '上個月才開始用，花了這麼多' : x.mid ? `過去 ${x.n} 個月，通常一個月花這麼多` : `過去 ${x.n} 個月有 ${x.used} 個月花到，這是平均`, onclick: () => { typed[c] = String(x.fill); box.value = typed[c]; paint(); } }, `${x.n === 1 ? '上個月' : x.mid ? '平常' : '平均'} ${num(Math.round(x.usual), base)}`) : null;
    shown.push([c, box, said, tap]);
    return h('li', { class: `ca-row${kid(c) ? ' kid' : ''}`, 'data-cat': c }, catChip(c, 'sm'), h('span', { class: 'ca-name' }, h('b', null, c), h('span', { class: 'ca-has' }, tap || h('small', { class: 'muted' }, '半年內沒有花費'), own, kid(c) ? h('small', { class: 'muted' }, `算在「${up[c]}」裡`) : null)), h('span', { class: 'ca-box' }, box), said);
  };
  const body = h('div', { class: 'rows', style: 'padding:0;max-width:none' }, sum, fillAll, h('ul', { class: 'ca-list bl-list' }, main.map(row)),
    quiet.length ? summaryTap(h('details', { class: 'bl-quiet' }, h('summary', null, `還有 ${quiet.length} 個最近半年沒用到的類別`), h('ul', { class: 'ca-list bl-list' }, quiet.map(row)))) : null,
    h('p', { class: 'hint', style: 'margin:0' }, '留空就是不設。可以打 2k7、1.5萬。只改這個月、一整年的預算、「沒花完留到下個月」，要點那個類別的預算才能改，這裡不會動到。'));
  paint(); const keep = sumSteady(sum); body.addEventListener('input', keep); body.addEventListener('click', keep);
  return openDialog({ title: '每月預算', wide: true, body, extraFoot: foot, primary: { label: '儲存', run: async () => {
    const list = changed(); if (order.some((c) => Number.isNaN(read(c)))) throw new Error('有一格不是數字，例如 2700 或 2k7');
    if (!list.length) return;
    const back = Object.fromEntries(list.map((c) => [c, was(c) ? String(was(c)) : '']));
    await api('PUT', '/api/budgets/all', { budgets: Object.fromEntries(list.map((c) => [c, read(c) ? String(read(c)) : ''])) });
    await afterChange(`已存好 ${list.length} 個類別的預算`, { label: '復原', run: async () => { try { await api('PUT', '/api/budgets/all', { budgets: back }); await afterChange('預算改回剛才的樣子了'); } catch (e) { fail(e); } } });
  } } });
}

// ------------------------------------------------------------------ 合併兩個帳戶
// 1.81.142 (使用者 2027-01-01 17:45): everything of this account goes to another one of the same currency (app/accmerge.py). What it would come to stands there before anything is done; a backup is written first.
async function openAccountMerge(a, done) {
  let list; try { list = (await api('GET', `/api/accounts/${a.id}/merge`)).choices; } catch (e) { fail(e); return null; }
  if (!list.length) { toast(`沒有可以併過去的帳戶：要一樣是 ${a.currency}，而且不是信用卡、投資的帳戶`, false); return null; }
  let look = null, asked = 0; const box = h('div', { class: 'cal-preview am-look', role: 'status' }, '…'), pick = h('select', { name: 'into', 'aria-label': '併到哪個帳戶', onchange: () => see() }, h('option', { value: '' }, '選一個帳戶'), list.map((x) => h('option', { value: x.id }, x.name)));
  const see = async () => {
    const my = ++asked; look = null; if (!pick.value) { box.replaceChildren(`「${a.name}」的每一筆都會搬到你選的帳戶。`); return; } let r; try { r = await api('GET', `/api/accounts/${a.id}/merge?into=${pick.value}`); } catch (e) { if (my === asked) box.replaceChildren(h('b', { class: 'neg' }, e.message)); return; }
    if (my !== asked) return; look = r; const n = (v) => num(v, r.currency), also = [[r.rules - r.rules_gone, '個定期交易'], [r.templates - r.templates_gone, '個範本'], [r.goals, '個目標']].filter(([v]) => v > 0).map(([v, w]) => `${v} ${w}`);
    box.replaceChildren(h('div', null, `「${r.to.name}」 ${n(r.to.balance)} → `, h('b', { class: 'num' }, n(r.after)), h('small', { class: 'muted' }, `　加上「${r.from.name}」的 ${n(r.from.balance)}`)),
      h('div', null, r.moved || also.length ? `搬過去：${[r.moved ? `${r.moved} 筆交易` : '', ...also].filter(Boolean).join('、')}。` : '沒有交易要搬。'),
      r.between || r.rules_gone || r.templates_gone ? h('div', null, `拿掉：${[r.between ? `兩邊互轉的 ${r.between} 筆` : '', r.rules_gone ? `互轉的定期交易 ${r.rules_gone} 個` : '', r.templates_gone ? `互轉的範本 ${r.templates_gone} 個` : ''].filter(Boolean).join('、')}。合在一起以後，那是自己轉給自己。`) : null,
      h('div', { class: 'muted' }, `「${r.from.name}」會從清單消失；總資產、收入、支出都不變。`));
  };
  see();
  return openDialog({ title: `把「${a.name}」併到別的帳戶`, body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('label', { class: 'field' }, h('span', null, '併到'), pick), box, h('p', { class: 'hint', style: 'margin:0' }, '合併前會先存一份備份。合錯了，按「復原」就變回兩個。')),
    primary: { label: '合併', run: async () => {
      if (!look) throw new Error('選要併到哪一個帳戶'); const r = await api('POST', `/api/accounts/${a.id}/merge`, { into: look.to.id });
      if (S.txf && String(S.txf.account_id || '') === String(a.id)) S.txf.account_id = look.to.id; if (done) done(); await afterChange(`「${r.from}」併進「${r.to}」了`, undoAction(r.undo));
    } } });
}

// ------------------------------------------------------------------ 統一發票對獎
const invNo = (n) => `${n.slice(0, 2)}-${n.slice(2)}`, invMoney = (v) => (v >= 10000 ? `${v / 10000} 萬` : num(v, 'TWD'));
const invDay = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
// 1.81.132 刮刮卡 (使用者 2026-12-31 09:43 選的第 9 項「發票開獎用刮的」): what the last draw came to lies under a silver coat; a finger rubs it off. Half of it gone, the rest goes by itself. `box` is what lies under it
function lotCoat(box, done) {
  const c = h('canvas', { class: 'lot-coat no-sheet-swipe no-pull no-page-swipe', 'aria-hidden': 'true' }), g = c.getContext('2d'), C = 22, R = 9, hit = new Set(); let W = 0, H = 0, last = null, off = false;
  const draw = () => {
    const z = Math.min(2, window.devicePixelRatio || 1); W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; c.width = Math.round(W * z); c.height = Math.round(H * z); g.setTransform(z, 0, 0, z, 0, 0); const s = g.createLinearGradient(0, 0, W, H); [[0, '#bcc3ce'], [.3, '#eceff4'], [.55, '#c6ccd6'], [.8, '#f1f3f7'], [1, '#b4bbc7']].forEach(([a, k]) => s.addColorStop(a, k)); g.fillStyle = s; g.fillRect(0, 0, W, H);
    const font = getComputedStyle(document.body).fontFamily; g.save(); g.translate(W / 2, H / 2); g.rotate(-.21); g.fillStyle = 'rgba(70, 82, 104, .17)'; g.font = `700 15px ${font}`; g.textAlign = 'center'; for (let y = -8; y <= 8; y++) for (let x = -6; x <= 6; x++) if (y) g.fillText('統一發票', x * 92 + (y % 2) * 46, y * 30); g.restore(); g.fillStyle = '#4a5468'; g.font = `700 20px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(onTouch() ? '用手指刮開' : '按住滑鼠刮開', W / 2, H / 2);
  };
  const open = () => { if (off) return; off = true; c.classList.add('off'); setTimeout(() => { c.remove(); done(); }, 380); };
  const rub = (e) => {
    const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, [a, b] = last || [x, y], n = Math.max(1, Math.ceil(Math.hypot(x - a, y - b) / 8)); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 38; g.lineCap = 'round'; g.beginPath(); g.moveTo(a, b); g.lineTo(x + .01, y); g.stroke(); last = [x, y];
    for (let i = 0; i <= n; i++) { const px = a + (x - a) * i / n, py = b + (y - b) * i / n; for (let k = Math.floor((px - 19) / W * C); k <= (px + 19) / W * C; k++) for (let j = Math.floor((py - 19) / H * R); j <= (py + 19) / H * R; j++) if (k >= 0 && k < C && j >= 0 && j < R) hit.add(k * R + j); }
    if (hit.size >= C * R * .55) open();
  };
  c.addEventListener('pointerdown', (e) => { if (off || (e.pointerType === 'mouse' && e.button)) return; e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch { /* gone already */ } last = null; rub(e); });
  c.addEventListener('pointermove', (e) => { if (last && !off) rub(e); }); for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, () => { last = null; });
  return { el: c, draw: () => { if (!hit.size) draw(); }, open };
}
async function openLottery(key) {
  let d = null, busy = '', why = {}, typing = null; const on = { key }, tried = {};
  const body = h('div', { class: 'lot-box' }, h('p', { class: 'hint' }, '讀取中…'));
  const load = async () => { d = await api('GET', '/api/lottery'); };
  const get = async (p, quiet) => {
    busy = p.key; why[p.key] = ''; paint();
    try { await api('POST', '/api/lottery/fetch', { key: p.key }); await load(); } catch (e) { why[p.key] = e.message || String(e); if (!quiet) toast(why[p.key], true); }
    busy = ''; paint();
  };
  // 1.81.135 (建議 14): collected: 記一筆 with the prize and the invoice's number filled in (a big one is paid less its tax: the amount can be changed); an income with that number is how it is known
  const collect = (w) => { const cats = (S.st.cat_info && S.st.cat_info.income) || [], was = (((entryHints() || {}).notes) || []).find((x) => x.type === 'income' && x.category && /^發票中獎/.test(x.note));
    openQuickAdd({ type: 'income', title: '發票中獎', fill: { amount: String(w.worth), note: `發票中獎 ${invNo(w.no)}`, category: (was && was.category) || cats.find((c) => /中獎|發票|獎金/.test(c)) || '' }, onSaved: () => load().then(paint).catch(fail) }); };
  const openGot = async (w) => {                                                             // (the way back, with this sheet in front: the entry itself, to be changed or taken out)
    const t = (await api('GET', `/api/transactions?${new URLSearchParams({ q: invNo(w.no), limit: 20 })}`)).items.find((x) => x.id === w.got.id); if (!t) { await load(); paint(); return; }
    openTxDialog(t).addEventListener('close', () => setTimeout(() => load().then(paint).catch(fail), 300));
  };
  const winLine = (w, p) => h('li', { class: 'lot-win' + (w.got || p.open ? ' lot-pay' : '') + (w.got ? ' got' : '') }, h('b', { class: 'lot-prize' }, `${w.prize} ${invMoney(w.worth)}`), h('span', { class: 'lot-of' }, h('span', { class: 'num' }, invNo(w.no)), h('span', { class: 'muted' }, `${invDay(w.time)} ${String(w.note || w.category || '').replace(/（?(電子)?發票 ?[A-Z]{2}-?\d{8}）?：?/, '').trim() || w.category || ''}`)),
    w.got ? h('button', { class: 'btn sm ghost lot-got', type: 'button', title: '打開這一筆收入', onclick: () => openGot(w).catch(fail) }, `✓ ${invDay(w.got.time)} 領了 ${num(w.got.amount, w.got.currency)}`) : p.open ? h('button', { class: 'btn sm lot-take', type: 'button', title: '記成一筆收入', onclick: () => collect(w) }, '領到了') : null);
  const form = (p) => {
    const f = typing, inp = (k, label, hint, n) => h('label', { class: 'field' }, h('span', null, label), h('input', { name: `lot-${k}`, inputmode: 'numeric', autocomplete: 'off', value: f[k], placeholder: hint, oninput: (e) => { f[k] = e.target.value; } }), n ? h('span', { class: 'hint' }, n) : null);
    return h('div', { class: 'lot-form' }, h('div', { class: 'grid2' }, inp('special', '特別獎', '8 個數字'), inp('grand', '特獎', '8 個數字'), inp('first', '頭獎', '用空格隔開', '通常有 3 組'), inp('extra', '增開六獎（可不填）', '3 個數字')),
      h('div', { class: 'row-inline' }, h('button', { class: 'btn sm primary', type: 'button', onclick: async () => {
        const cut = (t) => String(t || '').split(/[\s、,，]+/).filter(Boolean);
        try { await api('PUT', '/api/lottery/numbers', { key: p.key, special: cut(f.special), grand: cut(f.grand), first: cut(f.first), extra: cut(f.extra) }); typing = null; await load(); paint(); } catch (e) { fail(e); } } }, '存下來對獎'),
      h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { typing = null; paint(); } }, '取消')));
  };
  const numbers = (n) => h('dl', { class: 'lot-nums num' }, [['特別獎', n.special], ['特獎', n.grand], ['頭獎', n.first], ['增開六獎', n.extra || []]].filter(([, v]) => v.length).map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v.map((x) => h('span', null, k === '頭獎' ? [x.slice(0, 5), h('b', null, x.slice(5))] : x))))));
  // 1.81.128 (使用者 2026-12-30「都做」第 6 項「只打末三碼」): paper invoices, not in the book: three digits, the answer, and the next three go straight in. Nothing of it is kept.
  const tail = (p, t) => {
    const n = p.numbers, f = n.first.find((x) => x.endsWith(t)), big = !f && [['特別獎', n.special], ['特獎', n.grand]].find(([, v]) => v.some((x) => x.endsWith(t)));
    if (f) return { t, ok: 1, say: ['至少中六獎 200 元！再對前面的數字，頭獎是 ', h('b', { class: 'num' }, f)] };
    if ((n.extra || []).includes(t)) return { t, ok: 1, say: ['中增開六獎 200 元！'] };
    return big ? { t, ok: .5, say: [`末三碼和${big[0]}一樣，8 碼全部一樣才中：`, h('b', { class: 'num' }, big[1].find((x) => x.endsWith(t)))] } : { t, ok: 0, say: ['沒中，下一張'] };
  };
  const quick = (p) => {
    const l = tried[p.key] || (tried[p.key] = []), said = h('p', { class: 'lot-said', role: 'status' }), row = h('div', { class: 'lot-tried num', 'aria-hidden': 'true' });
    const show = () => { const x = l[0]; said.className = `lot-said${x ? (x.ok === 1 ? ' pos' : x.ok ? ' near' : '') : ''}`; said.replaceChildren(...(x ? [h('b', { class: 'num' }, x.t), '　', ...x.say] : ['打完三碼就知道這張要不要留，再打就是下一張。']));
      row.replaceChildren(...(l.length > 1 ? [h('span', { class: 'hint' }, `對了 ${l.length} 張，${l.filter((y) => y.ok === 1).length} 張有中`), ...l.slice(1, 9).map((y) => h('span', { class: y.ok === 1 ? 'on' : y.ok ? 'near' : '' }, y.t))] : [])); };
    const box = h('input', { class: 'amt', name: 'lot-tail', inputmode: 'numeric', autocomplete: 'off', placeholder: '末三碼', 'aria-label': '紙本發票的末三碼', oninput: () => {
      let t = box.value.normalize('NFKC').replace(/\D/g, ''); if (t.length > 3) t = t.slice(3, 6); if (box.value !== t) box.value = t; if (t.length === 3) { l.unshift(tail(p, t)); show(); } } });
    show(); return h('div', { class: 'lot-quick' }, h('label', { class: 'field' }, h('span', null, '紙本發票'), box), h('div', null, said, row));
  };
  // (only the newest draw, once on each device; with 減少動態效果 there is no coat)
  const coated = (x) => x && x.drawn && x.numbers && x.count > 0 && !x.over && x === d.periods.find((y) => y.drawn) && lotCoated(x.key), told = async () => { if (S.st.lottery && S.st.lottery.win && d.periods.some((x) => x.wins.length && !coated(x))) { try { await api('POST', '/api/lottery/seen'); S.st.lottery.win = null; } catch { /* said again next time */ } } };
  const paint = () => {
    const list = d.periods, p = list.find((x) => x.key === on.key) || list.find(coated) || list.find((x) => x.drawn && x.wins.length && !x.over) || list.find((x) => x.drawn) || list[0]; on.key = p.key;
    const tabs = h('div', { class: 'seg lot-tabs', role: 'group', 'aria-label': '哪一期' }, [...list].reverse().map((x) => h('button', { type: 'button', 'aria-pressed': String(x.key === p.key), onclick: () => { on.key = x.key; typing = null; paint(); } }, `${+x.key.slice(5)}–${+x.key.slice(5) + 1} 月`, x.wins.length && !coated(x) ? h('i', { class: 'lot-dot', title: '有中獎' }) : null)));
    const link = h('a', { class: 'btn sm ghost', href: p.url, target: '_blank', rel: 'noopener noreferrer' }, '財政部的網頁'), hand = h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { const n = p.numbers || {}; typing = { special: (n.special || []).join(' '), grand: (n.grand || []).join(' '), first: (n.first || []).join(' '), extra: (n.extra || []).join(' ') }; paint(); } }, p.numbers ? '改號碼' : '自己輸入號碼');
    const top = !p.drawn ? [h('b', { class: 'lot-big' }, `${invDay(p.draw_day)} 開獎`), h('p', { class: 'hint' }, p.count ? `帳本裡有 ${p.count} 張這一期的發票，開獎後會自動對。` : '這一期還沒有發票。記一筆時按「掃發票」，號碼會自己寫進備註。')]
      : p.numbers ? [p.wins.length ? h('b', { class: 'lot-big pos' }, `中了 ${p.wins.length} 張，共 ${num(p.wins.reduce((t, w) => t + w.worth, 0), 'TWD')} 元`) : h('b', { class: 'lot-big' }, p.count ? `${p.count} 張都沒中` : '帳本裡沒有這一期的發票'),
        p.wins.length ? h('ul', { class: 'lot-wins' }, p.wins.map((w) => winLine(w, p))) : null, p.wins.length ? h('p', { class: 'hint' }, p.over ? `領獎時間到 ${p.claim_to.replace(/-/g, '/')}，已經過了。` : `${invDay(p.claim_from)}～${p.claim_to.replace(/-/g, '/')} 可以領。這裡是照號碼比對的，領獎以財政部公告為準。`) : null, typing ? form(p) : [p.over ? null : quick(p), numbers(p.numbers)]].flat()
        : [h('b', { class: 'lot-big' }, busy === p.key ? '正在讀中獎號碼…' : '還沒有這一期的號碼'), why[p.key] ? h('p', { class: 'neg lot-why' }, why[p.key]) : window.PW_PHONE ? h('p', { class: 'hint' }, '開獎後的下一次更新會把號碼帶進來，也可以現在自己輸入。') : null, typing ? form(p) : null];
    if (coated(p) && !typing) {                                              // what it came to, and the lines of the prizes, go under the coat; the rest stays in reach
      const n = p.wins.length ? 3 : 1, under = h('div', { class: `lot-under${p.wins.length ? ' won' : ''}`, 'aria-hidden': 'true' }, ...top.slice(0, n).filter(Boolean)), coat = lotCoat(under, () => { lotScratched(p.key); told(); paint(); });
      top.splice(0, n, h('div', { class: 'lot-card' }, h('div', { class: 'lot-card-top' }, h('b', null, `${+p.key.slice(5)}–${+p.key.slice(5) + 1} 月，${p.count} 張`), h('button', { class: 'btn sm ghost', type: 'button', onclick: () => coat.open() }, '直接看')), h('div', { class: 'lot-ticket' }, under, coat.el))); if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(() => { if (coat.el.isConnected) coat.draw(); else if (body.isConnected) ro.disconnect(); }); ro.observe(under); } else requestAnimationFrame(coat.draw);
    }
    body.replaceChildren(...[tabs, ...top, p.drawn && !typing ? h('div', { class: 'row-inline lot-acts' }, p.numbers || window.PW_PHONE ? null : h('button', { class: 'btn sm primary', type: 'button', disabled: busy === p.key, onclick: () => get(p) }, '讀中獎號碼'), hand, link) : null,
      h('p', { class: 'hint lot-foot' }, '只對備註裡有發票號碼的支出（掃發票、匯入電子發票會自動寫上）。比對在你的裝置上做，發票號碼不會送出去；雲端發票專屬獎不在這裡，請用財政部的 App 對。')].filter(Boolean));
  };
  openDialog({ title: '統一發票對獎', body });
  try { await load(); paint(); } catch (e) { body.replaceChildren(h('p', { class: 'neg' }, e.message)); return; }
  const p = d.periods.find((x) => x.key === on.key); if (p && p.drawn && !p.numbers && p.count && !window.PW_PHONE) get(p, true);
  await told();
}
