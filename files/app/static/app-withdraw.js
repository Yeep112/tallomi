// 1.81.18 提領 (asked: 領錢): in the 轉帳 form a tick says "this is a cash withdrawal with a bank card". It is recorded as two ordinary entries
// (see app/withdraw.py): the transfer from the card's account to the cash account, and the machine's fee as an expense on the card's account.
// Where the card was used decides the fee: this bank's own machine or counter costs nothing; another bank's machine costs 15 by default (changeable in the dialog),
// unless the card still has free withdrawals this month (a number set per card account). Everything goes through the ordinary entry requests,
// so it works on the phone's own copy, in the offline mode and on the 用戶版 the way every other entry does.
const WD_CASH_RE = /^(現金|cash)$|現金|^cash\b/i;
function withdrawCashAccount() {
  const list = activeAccounts().filter((a) => !a.stock);
  return list.find((a) => a.name === '現金') || list.find((a) => /^cash$/i.test(a.name || '')) || list.find((a) => WD_CASH_RE.test(a.name || '')) || null;
}
function withdrawCfg() { return (S.st && S.st.prefs && S.st.prefs.withdraw) || { fee: 15, banks: {}, free: {} }; }
// the note of the transfer: 「提領（本行）」 or 「提領（他行・富邦）」, then what the person typed
function withdrawMark(m) {
  const bank = String(m.w_bank || '').trim();
  return m.w_place === 'own' ? '提領（本行）' : `提領（他行${bank ? '・' + bank : ''}）`;
}
function withdrawNote(m) { const t = String(m.note || '').trim(); return t ? `${withdrawMark(m)} ${t}` : withdrawMark(m); }
// 1.81.19 (asked: 範本記不住提領): a template (or a past entry) whose note starts with 「提領（」 puts the form back in withdrawal mode
function withdrawFromNote(m, note) {
  const x = /^提領（(本行|他行(?:・([^）]*))?)）\s?([\s\S]*)$/.exec(String(note || ''));
  if (!x) return false;
  Object.assign(m, { withdraw: true, w_place: x[1] === '本行' ? 'own' : 'other', w_bank: (x[2] || '').trim(), w_fee: '', w_info: null, note: x[3] || '' });
  return true;
}
const WD_BANKS_KEY = 'pw_wd_banks';
function withdrawBankNames() {
  let seen = []; try { seen = JSON.parse(lsGet(WD_BANKS_KEY) || '[]'); } catch { seen = []; }
  return [...new Set([...Object.keys(withdrawCfg().banks || {}), ...(Array.isArray(seen) ? seen : [])])].filter(Boolean).slice(0, 40);
}
function withdrawRememberBank(name) {
  const n = String(name || '').trim().slice(0, 20); if (!n) return;
  let seen = []; try { seen = JSON.parse(lsGet(WD_BANKS_KEY) || '[]'); } catch { seen = []; }
  lsSet(WD_BANKS_KEY, JSON.stringify([n, ...(Array.isArray(seen) ? seen : []).filter((x) => x !== n)].slice(0, 20)));
}
function withdrawDefaults(m) {
  const cash = withdrawCashAccount();
  if (cash && cash.id != m.account_id) m.to_account_id = cash.id;
  if (!m.w_place) m.w_place = 'other';
}
function withdrawHint(m, r) {
  if (r && r.bank_fee != null && m.w_place !== 'own' && r.quota === 0) return `${r.bank} 的提款機每次 ${r.bank_fee} 元（你設定的），從這個帳戶扣，記成一筆「手續費」支出`;
  if (m.w_place === 'own') return '本行的提款機或櫃檯不收手續費，只會記一筆轉帳';
  if (!r) return `他行提款每次 ${withdrawCfg().fee} 元，從這個帳戶扣，記成一筆「手續費」支出`;
  if (r.quota > 0) return r.free_left > 0 ? `這張卡每月免 ${r.quota} 次，這個月已用 ${r.used} 次，這次免手續費` : `這張卡每月免 ${r.quota} 次，這個月已用完，這次收 ${r.fee} 元`;
  return `他行提款每次 ${r.default_fee} 元，從這個帳戶扣，記成一筆「手續費」支出`;
}
function withdrawField(m, redraw) {
  const box = h('div', { class: 'field withdraw-field' });
  box.appendChild(h('label', { class: 'tally-toggle wd-on' },
    h('input', { type: 'checkbox', name: 'withdraw', checked: !!m.withdraw, onchange: (e) => { m.withdraw = e.target.checked; if (m.withdraw) { withdrawDefaults(m); m.w_show = true; } redraw(); } }),
    h('span', null, '🏧 這是提領（用提款卡領現金）')));
  if (!m.withdraw) return box;
  if (m.w_show) {            // 1.81.19: just ticked: bring the new fields into view (on a phone the number pad would hide them)
    m.w_show = false;
    setTimeout(() => { if (box.isConnected) box.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 80);
  }
  const hint = h('span', { class: 'hint wd-hint' }, withdrawHint(m, m.w_info));
  const load = async () => {
    if (m.w_place === 'own') { hint.textContent = withdrawHint(m, null); return; }
    try {
      const r = await api('GET', `/api/withdraw-info?account_id=${m.account_id}&place=other&time=${encodeURIComponent(m.time || '')}&bank=${encodeURIComponent(String(m.w_bank || '').trim())}`);
      m.w_info = r; hint.textContent = withdrawHint(m, r);
    } catch { hint.textContent = `${withdrawHint(m, null)}（現在查不到免費次數，記下時再算）`; }
  };
  const place = h('select', { name: 'w_place', 'aria-label': '在哪裡領', onchange: (e) => { m.w_place = e.target.value; redraw(); } },
    h('option', { value: 'other', selected: m.w_place !== 'own' }, '他行的提款機'), h('option', { value: 'own', selected: m.w_place === 'own' }, '本行的提款機或櫃檯'));
  box.appendChild(h('label', { class: 'field half' }, h('span', null, '在哪裡領'), place));
  if (m.w_place !== 'own') {
    box.appendChild(h('label', { class: 'field half' }, h('span', null, '哪一家銀行（可不填）'),
      h('input', { name: 'w_bank', autocomplete: 'off', maxlength: 20, list: 'wd-banks', value: m.w_bank || '', placeholder: '例如 富邦', oninput: (e) => { m.w_bank = e.target.value; clearTimeout(m.w_timer); m.w_timer = setTimeout(load, 300); } }),
      h('datalist', { id: 'wd-banks' }, withdrawBankNames().map((n) => h('option', { value: n })))));
  }
  box.appendChild(h('label', { class: 'field half' }, h('span', null, '手續費（留空＝自動）'),
    h('input', { name: 'w_fee', inputmode: 'decimal', autocomplete: 'off', value: m.w_fee || '', placeholder: '自動', 'aria-label': '手續費', oninput: (e) => { m.w_fee = e.target.value; } })));
  box.appendChild(hint);
  if (m.w_place !== 'own') box.appendChild(h('button', { class: 'btn sm ghost wd-free', type: 'button', onclick: () => withdrawSettings(m.account_id, redraw, m.w_bank) }, '改手續費（預設、各銀行）／每月免費次數'));
  box.appendChild(h('button', { class: 'btn sm ghost wd-free wd-stats', type: 'button', onclick: () => openWithdrawReport() }, '看提領統計'));
  load();
  return box;
}
function withdrawSettings(accountId, after, bankName) {
  const a = acct(accountId);
  if (!a) return;
  const cfg = withdrawCfg();
  const free = h('input', { name: 'wd-free', type: 'text', inputmode: 'numeric', maxlength: 2, value: cfg.free[String(a.id)] || '', placeholder: '0（沒有免費次數）', 'aria-label': '每月免手續費次數' });
  const fee = h('input', { name: 'wd-fee', inputmode: 'decimal', autocomplete: 'off', value: String(cfg.fee), 'aria-label': '預設手續費' });
  const list = h('div', { class: 'wd-banks' });
  const bankRow = (name, v) => {
    const row = h('div', { class: 'wd-bank-row' },
      h('input', { name: 'wd-bank-name', autocomplete: 'off', maxlength: 20, value: name, placeholder: '銀行，例如 富邦', 'aria-label': '銀行名稱' }),
      h('input', { name: 'wd-bank-fee', inputmode: 'decimal', autocomplete: 'off', value: v, placeholder: '手續費', 'aria-label': '這家銀行的手續費' }),
      h('button', { class: 'btn sm ghost', type: 'button', 'aria-label': '移除這家銀行', onclick: () => row.remove() }, '✕'));
    return row;
  };
  const known = { ...cfg.banks };
  const typed = String(bankName || '').trim();
  if (typed && !(typed in known)) known[typed] = '';             // the bank typed in the form is offered right away
  Object.entries(known).forEach(([k, v]) => list.appendChild(bankRow(k, String(v))));
  openDialog({ title: '提領的手續費', body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
    h('label', { class: 'field' }, h('span', null, '預設手續費（他行提款每次，沒有另外設定的銀行都用這個）'), fee),
    h('div', { class: 'field' }, h('span', null, '各銀行的手續費（每家可以不一樣；表單裡填了銀行就用這裡的金額）'), list,
      h('button', { class: 'btn sm ghost', type: 'button', onclick: () => list.appendChild(bankRow('', '')) }, '＋ 新增一家銀行')),
    h('label', { class: 'field' }, h('span', null, `${a.name}：每月免手續費次數（他行提款）`), free),
    h('p', { class: 'hint', style: 'margin:0' }, '預設是 15 元，依你的銀行改成實際的金額（常見 5 元或 15 元）；有些帳戶（例如數位帳戶）每月有幾次免費，不確定就留空。這個月已用幾次，是從「提領」的紀錄算的。')),
  primary: { label: '儲存', run: async () => {
    const n = free.value.trim() === '' ? 0 : Math.round(Number(free.value));
    const f = Number(String(fee.value).replace(/,/g, ''));
    if (!(n >= 0 && n <= 99)) throw new Error('免手續費次數請填 0～99');
    if (!(f >= 0 && f <= 1000)) throw new Error('手續費請填 0～1000');
    const banks = {};
    for (const row of list.querySelectorAll('.wd-bank-row')) {
      const name = row.querySelector('[name=wd-bank-name]').value.trim().replace(/\s+/g, ' ');
      const raw = row.querySelector('[name=wd-bank-fee]').value.trim();
      if (!name && !raw) continue;
      const v = Number(raw.replace(/,/g, ''));
      if (!name) throw new Error('有一列只填了手續費，沒有銀行名稱');
      if (raw === '' || !(v >= 0 && v <= 1000)) throw new Error(`「${name}」的手續費請填 0～1000`);
      banks[name.slice(0, 20)] = v;
    }
    const next = { fee: f, banks, free: { ...cfg.free } };
    if (n > 0) next.free[String(a.id)] = n; else delete next.free[String(a.id)];
    S.st.prefs.withdraw = next;
    await api('PUT', '/api/settings', { withdraw: next });
    if (after) after();
  } } });
}
// 1.81.19 提領統計: how many times, how much, what it cost: per month, per card, per bank (any year that has withdrawals)
async function openWithdrawReport(year) {
  const body = h('div', { class: 'rows wd-report', style: 'padding:0;max-width:none' }, h('p', { class: 'hint' }, '載入中…'));
  openDialog({ title: '提領統計', body, wide: true });
  const load = async (y) => {
    let d;
    try { d = await api('GET', '/api/withdraw-report' + (y ? `?year=${y}` : '')); } catch (e) { body.replaceChildren(h('p', { class: 'neg' }, `讀不到提領統計：${e.message || e}`)); return; }
    const years = [...new Set([...(d.years || []), d.year])].sort((p, q) => q - p);
    const pick = h('select', { name: 'wd-year', 'aria-label': '年份', onchange: (e) => load(e.target.value) }, years.map((v) => h('option', { value: v, selected: v === d.year }, `${v} 年`)));
    const kids = [h('label', { class: 'field half' }, h('span', null, '年份'), pick)];
    if (!d.currencies.length) kids.push(h('p', { class: 'hint', name: 'wd-empty' }, `${d.year} 年沒有提領紀錄。在轉帳表單勾「🏧 這是提領」記下之後，這裡就會出現。`));
    for (const g of d.currencies) {
      const t = g.total, ccy = g.currency;
      kids.push(h('p', { class: 'wd-sum' }, `${d.year} 年共 ${t.count} 次，領出 ${num(t.amount, ccy)} ${ccy}，手續費 ${num(t.fee, ccy)} ${ccy}` +
        `（他行 ${t.other} 次，其中 ${t.free} 次免費；本行 ${t.own} 次）`));
      const tbl = (head, rows) => h('div', { class: 'tablewrap', style: 'margin-top:10px' }, h('table', { class: 'ledger wd-tbl' },
        h('thead', null, h('tr', null, h('th', null, head), h('th', { class: 'r' }, '次數'), h('th', { class: 'r' }, '領出'), h('th', { class: 'r' }, '手續費'))),
        h('tbody', null, rows.map((x) => h('tr', null, h('td', null, x.label), h('td', { class: 'r' }, String(x.count)), h('td', { class: 'r' }, num(x.amount, ccy)), h('td', { class: 'r' }, num(x.fee, ccy)))))));
      kids.push(tbl('月份', g.months.map((x) => ({ ...x, label: `${x.month} 月` }))), tbl('提款卡（帳戶）', g.cards.map((x) => ({ ...x, label: x.account }))), tbl('在哪家領', g.banks.map((x) => ({ ...x, label: x.bank }))));
    }
    body.replaceChildren(...kids);
  };
  await load(year);
}
// Record the withdrawal in `m`: the transfer first, then (when there is a fee) the fee as an expense at exactly the same time, so the two are one pair.
async function recordWithdrawal(m) {
  const a = acct(m.account_id);
  const when = m.time ? String(m.time) : nowLocal().slice(0, 16);
  const place = m.w_place === 'own' ? 'own' : 'other';
  let fee;
  if (String(m.w_fee == null ? '' : m.w_fee).trim() !== '') {
    fee = Number(String(m.w_fee).replace(/,/g, ''));
    if (!(fee >= 0)) throw new Error('手續費要填 0 或更大的數字');
  } else if (place === 'own') fee = 0;
  else {
    try { fee = (await api('GET', `/api/withdraw-info?account_id=${m.account_id}&place=other&time=${encodeURIComponent(when)}&bank=${encodeURIComponent(String(m.w_bank || '').trim())}`)).fee; }
    catch { fee = withdrawCfg().fee; }
  }
  const bank = String(m.w_bank || '').trim();
  const mark = withdrawMark({ w_place: place, w_bank: bank });
  const made = await api('POST', '/api/transactions', { ...payload(m), time: when, category: '', note: String(m.note || '').trim() ? `${mark} ${String(m.note).trim()}` : mark });
  if (fee > 0 && !(S.st.categories || []).includes('手續費')) {          // 1.81.19: 「手續費」 is a real expense category of the book (so it can have a budget and shows in the reports)
    try { await api('POST', '/api/categories', { name: '手續費', kind: 'expense' }); (S.st.categories = S.st.categories || []).push('手續費'); } catch { /* already there, or not now */ }
  }
  if (fee > 0) await api('POST', '/api/transactions', { type: 'expense', account_id: m.account_id, amount: String(fee), category: '手續費', note: '提領手續費', time: when, tags: '' });
  withdrawRememberBank(bank);
  const keep = { w_place: m.w_place };
  const done = await recordDone(m, a, made);
  Object.assign(m, { withdraw: false, w_fee: '', w_bank: '', w_info: null, ...keep });
  if (fee > 0) toast(`手續費 ${num(fee, a ? a.currency : 'TWD')} 已記成支出（${a ? a.name : ''}）`);
  return done;
}
