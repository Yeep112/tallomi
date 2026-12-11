/* Categories page: see every category with how often it is used, add one before any entry uses it,
   rename (a name that already exists merges the two), delete, and change its picture.
   Tabs: 全部 (the unified list) / 支出 / 收入. Entries are never lost: deleting a used category moves them to 未分類. */
'use strict';

const CAT_KIND_LABEL = { expense: '支出', income: '收入', both: '收入與支出' };

function catUsageText(u, tab) {
  const e = u ? u.expense : 0, i = u ? u.income : 0;
  if (tab === 'expense') return e ? `${e} 筆支出` : '尚未使用';
  if (tab === 'income') return i ? `${i} 筆收入` : '尚未使用';
  const parts = [];
  if (e) parts.push(`${e} 筆支出`);
  if (i) parts.push(`${i} 筆收入`);
  return parts.length ? parts.join('、') : '尚未使用';
}

function openCategoryRename(name) {
  const info = S.st.cat_info, u = info.usage[name], unused = !u;
  const input = h('input', { value: name, maxlength: 60, autocomplete: 'off', 'aria-label': '新名稱', list: 'cat-names' });
  const names = h('datalist', { id: 'cat-names' }, info.all.filter((c) => c !== name).map((c) => h('option', { value: c })));
  const kindSel = unused ? h('select', { 'aria-label': '類型' }, ['expense', 'income', 'both'].map((k) => h('option', { value: k, selected: k === (info.defined[name] || 'both') }, CAT_KIND_LABEL[k]))) : null;
  const note = h('p', { class: 'hint', style: 'margin:0' });
  const paint = () => {
    const v = input.value.trim();
    note.textContent = v && v !== name && info.all.includes(v)
      ? `「${v}」已經存在：儲存後會把「${name}」的紀錄全部併進「${v}」，金額不變。` : '改名後，這個類別的所有紀錄都會一起換成新名稱，金額不變。想合併到別的類別，直接輸入那個類別的名稱。';
  };
  input.addEventListener('input', paint); paint();
  openDialog({
    title: `改名或合併：${name}`,
    body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
      h('label', { class: 'field' }, h('span', null, '新名稱'), input, names),
      kindSel ? h('label', { class: 'field' }, h('span', null, '用在'), kindSel) : null, note),
    primary: { label: '儲存', run: async () => {
      const r = await api('PUT', '/api/categories', { name, new_name: input.value, kind: kindSel ? kindSel.value : undefined });
      const nm = input.value.trim().replace(/\s+/g, ' ');
      if (nm && nm !== name) {                                                // what is typed in the form follows the new name too
        if (S.entry.category === name) S.entry.category = nm;
        for (const k of ['expense', 'income']) { const o = (S.st.prefs.tile_order || {})[k]; if (o) S.st.prefs.tile_order[k] = o.map((x) => (x === name ? nm : x)); }
      }
      const n = r.moved || 0;
      await afterChange(`${r.merged ? '已合併' : '已改名'}${n ? `，${n} 筆交易、範本、預算和圖示都已同步更新` : '，範本、預算和圖示已同步更新'}`);
    } },
  });
}

function openBudget(name) {
  const cur = S.st.budgets[name];
  const input = h('input', { name: 'budget', inputmode: 'decimal', autocomplete: 'off', value: cur ? String(cur) : '', placeholder: '例如 2700、2.7k 或 2k7', 'aria-label': '每月預算' });
  openDialog({
    title: `每月預算：${name}`,
    body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
      h('label', { class: 'field' }, h('span', null, `每月上限（${S.st.base}）`), input),
      h('p', { class: 'hint', style: 'margin:0' }, '只計算這個類別當月的「支出」（轉帳不算）。總覽的類別磚塊上會直接顯示預算和剩餘，進度條用到 80% 轉黃色、超過上限轉紅色。可以用簡寫：2k7 = 2,700、1.5萬 = 15,000。留空代表不設預算。')),
    primary: { label: '儲存', run: async () => { await api('PUT', '/api/budgets', { category: name, amount: input.value }); await afterChange(input.value.trim() ? '已設定預算' : '已移除預算'); } },
  });
}

async function deleteCategory(name) {
  const u = S.st.cat_info.usage[name], n = u ? u.income + u.expense : 0;
  const ok = await confirmBox({ title: `刪除類別「${name}」？`, confirmLabel: '刪除', danger: true,
    message: h('p', null, n ? `有 ${n} 筆紀錄用到這個類別，刪除後它們會改成「未分類」，金額不變。` : '這個類別還沒有任何紀錄用到。') });
  if (!ok) return;
  try { await api('DELETE', '/api/categories', { name }); if (S.entry.category === name) S.entry.category = ''; await afterChange(n ? `已刪除，${n} 筆交易改成未分類` : '已刪除'); } catch (e) { fail(e); }
}

async function viewCategories(view) {
  const info = S.st.cat_info;
  const tab = S.catTab || (S.catTab = 'all');
  const list = tab === 'all' ? info.all : info[tab];
  const nameIn = h('input', { name: 'newcat', maxlength: 60, autocomplete: 'off', placeholder: '例如：早餐、獎金', 'aria-label': '新類別名稱' });
  const kindIn = h('select', { 'aria-label': '用在' }, [['expense', '支出'], ['income', '收入'], ['both', '收入與支出']].map(([v, l]) => h('option', { value: v, selected: v === (tab === 'all' ? 'expense' : tab) }, l)));
  const add = h('form', { class: 'cm-add', 'aria-label': '新增類別' },
    h('label', { class: 'field grow' }, h('span', null, '新增類別'), nameIn),
    h('label', { class: 'field' }, h('span', null, '用在'), kindIn),
    h('button', { class: 'btn primary', type: 'submit' }, '新增'));
  add.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('POST', '/api/categories', { name: nameIn.value, kind: kindIn.value }); nameIn.value = ''; await afterChange('已新增類別'); } catch (err) { fail(err); }
  });
  const count = (k) => (k === 'all' ? info.all : info[k]).length;
  const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': '類別清單' },
    [['all', '全部'], ['expense', '支出'], ['income', '收入']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => { S.catTab = k; renderRoute(); } }, `${l}（${count(k)}）`)));
  // 1.78.6: on a phone the three actions fold into a ⋯ menu, so a row is one line and twice as many categories fit on the screen
  const moreBtn = (c) => h('button', { class: 'btn sm ghost cm-more', type: 'button', 'aria-label': `「${c}」的動作`, 'aria-haspopup': 'true', 'aria-expanded': 'false',
    onclick: (e) => {
      const li = e.currentTarget.closest('.cm-row'), btn = e.currentTarget;
      const on = !li.classList.contains('open');
      document.querySelectorAll('.cm-row.open').forEach((r) => { r.classList.remove('open'); const b = r.querySelector('.cm-more'); if (b) b.setAttribute('aria-expanded', 'false'); });
      if (!on) return;
      li.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
      const close = (ev) => { if (li.contains(ev.target) && !ev.target.closest('.cm-acts .btn')) return; li.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', close, true); };
      setTimeout(() => document.addEventListener('click', close, true), 0);
    } }, '⋯');
  // 1.80.9: this month's amount on every row (and the budget bar), 子類別 under their parent, long-unused ones folded at the end
  const parents = info.parents || {}, kids = {};
  for (const [k, p] of Object.entries(parents)) (kids[p] || (kids[p] = [])).push(k);
  const month = catMonthCache();                                // what was fetched last time, so the numbers are there at once (then refreshed)
  const mWord = tab === 'income' ? '收入' : '支出';
  const amtOf = (c, m) => {
    if (!m) return null;
    const kind = tab === 'income' ? 'income' : tab === 'expense' ? 'expense' : (m.expense[c] || !m.income[c] ? 'expense' : 'income');
    const own = Number(m[kind][c]) || 0, sub = (kids[c] || []).reduce((a, k) => a + (Number(m[kind][k]) || 0), 0);
    const bud = (Number(m.budget_spent[c]) || 0) + (kids[c] || []).reduce((a, k) => a + (Number(m.budget_spent[k]) || 0), 0);
    return { kind, own, total: own + sub, bud };
  };
  const monthLine = (c, m) => {
    const a = amtOf(c, m), cap = Number(S.st.budgets[c]) || 0;
    if (!a) return [h('span', { class: 'cm-month hint' }, `本月${mWord} …`), cap > 0 && tab !== 'income' ? h('span', { class: 'cm-bud tile-bud ok' }, h('span', { class: 'tile-bar-track', 'aria-hidden': 'true' }, h('i', { style: 'width:0' })),
      h('small', { class: 'num' }, `預算 ${num(cap, S.st.base)}`)) : null].filter(Boolean);       // (the bar's place is kept, so nothing moves when the numbers come)
    const word = a.kind === 'income' ? '收入' : '支出';
    const out = [h('span', { class: 'cm-month hint' }, `本月${word} `, h('b', { class: 'num' }, num(a.total, S.st.base)), kids[c] && a.total !== a.own ? `（含子類別）` : '')];
    if (cap > 0 && a.kind === 'expense') {
      const pct = Math.round(a.bud / cap * 100), tone = a.bud > cap ? 'over' : pct >= 80 ? 'warn' : 'ok';
      out.push(h('span', { class: `cm-bud tile-bud ${tone}` }, h('span', { class: 'tile-bar-track', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.min(100, pct)}%` })),
        h('small', { class: 'num' }, `預算 ${num(cap, S.st.base)}`, h('em', null, ` · ${a.bud > cap ? `超支 ${num(a.bud - cap, S.st.base)}` : `剩 ${num(cap - a.bud, S.st.base)}`}`))));
    }
    return out;
  };
  const row = (c, sub) => {
    const u = info.usage[c], def = info.defined[c];
    const li = h('li', { class: 'cm-row' + (sub ? ' cm-sub' : '') + (kids[c] ? ' cm-parent' : ''), 'data-cat': c },
      h('button', { class: 'chip-btn', type: 'button', title: `更換「${c}」的圖示`, 'aria-label': `更換「${c}」的圖示`, onclick: () => editCategoryIcon(c) }, catChip(c, sub ? '' : 'lg')),
      h('div', { class: 'cm-main', role: 'button', tabindex: '0', title: `看「${c}」平均每月和最近 12 個月`, onclick: (e) => { if (!e.target.closest('button, a')) openCatHistory(c); },
        onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCatHistory(c); } } },
        h('b', null, c, kids[c] ? h('span', { class: 'cm-kids' }, `${kids[c].length} 個子類別`) : null),
        h('span', { class: 'hint' }, catUsageText(u, tab), !u && def ? `（${CAT_KIND_LABEL[def]}）` : '', S.st.budgets[c] ? `　預算 ${num(S.st.budgets[c], S.st.base)} ／月` : ''),
        h('span', { class: 'cm-mline' }, monthLine(c, month))),
      h('div', { class: 'cm-acts' },
        tab !== 'income' ? h('button', { class: 'btn sm ghost', type: 'button', onclick: () => openBudget(c) }, S.st.budgets[c] ? '預算' : '設預算') : null,
        kids[c] ? null : h('button', { class: 'btn sm ghost', type: 'button', onclick: () => openCatParent(c) }, parents[c] ? '移動／移出' : '放到…底下'),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => openCategoryRename(c) }, '改名／合併'),
        h('button', { class: 'btn sm ghost', type: 'button', onclick: () => deleteCategory(c) }, '刪除')),
      moreBtn(c));
    return li;
  };
  // the order: each parent followed by its sub-categories; categories not used for half a year (no budget, nothing under them) at the end, folded
  const inList = new Set(list);
  const old = new Date(Date.now() - CAT_OLD_DAYS * 86400000).toISOString().slice(0, 10);
  const stale = (c) => { const t = (info.last_used || {})[c]; return !!t && t < old && !S.st.budgets[c] && !kids[c]; };
  const top = list.filter((c) => !(parents[c] && inList.has(parents[c])));
  const fresh = [], quiet = [];
  for (const c of top) {
    const group = [row(c, false), ...(kids[c] || []).filter((k) => inList.has(k)).sort((a, b) => a.localeCompare(b, 'zh-Hant')).map((k) => row(k, true))];
    (stale(c) && !(kids[c] || []).length ? quiet : fresh).push(...group);
  }
  const listEl = list.length ? h('ul', { class: 'cm-rows' }, fresh) : h('div', { class: 'empty' }, h('b', null, '還沒有類別'), '在上面輸入名稱新增，或直接記一筆收支，類別就會出現在這裡。');
  const quietEl = quiet.length ? h('details', { class: 'cm-quiet' }, h('summary', null, `半年以上沒用過的類別（${quiet.length}）`),
    h('p', { class: 'hint' }, '這些類別超過半年沒有新的紀錄，先收在這裡；記帳時的選單裡仍然有，用到一次就會回到上面。'), h('ul', { class: 'cm-rows' }, quiet)) : null;
  const intro = pageIntro('記帳時的類別選單會依「支出」或「收入」只列出對應的類別，選單底下也能切到「全部」。在這裡可以先建好類別、改名、合併或刪除；刪除不會讓紀錄消失，只是改成「未分類」。也可以把類別放到另一個類別底下當子類別（例如早餐放在餐飲底下），報表和預算會算進上層類別，點上層的那一塊可以再看各個子類別。');
  view.append(
    h('div', { class: 'page-head' }, h('div', null, h('h1', null, '類別', intro.btn), intro.p)),
    h('section', { class: 'section' }, add),
    h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', null, tab === 'all' ? '全部類別' : `${CAT_KIND_LABEL[tab]}類別`), tabs), listEl, quietEl));
  // fresh numbers for this month (also offline: the phone's copy answers); rows are redrawn in place only when something changed
  (async () => {
    let m; try { m = await api('GET', '/api/categories/month'); } catch { return; }
    const same = JSON.stringify(m) === JSON.stringify(month);
    catMonthKeep(m);
    if (same) return;
    for (const li of [...fresh, ...quiet]) { const box = li.querySelector('.cm-mline'); if (box) box.replaceChildren(...monthLine(li.dataset.cat, m)); }     // (the rows themselves: the page may already have moved from the box it was built in)
  })();
}

// 1.80.9: the numbers of the month as last fetched (this device), shown at once next time; a new month starts empty
const CAT_OLD_DAYS = 183;
function catMonthCache() {
  const d = new Date(), ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  let m = S.catMonth;
  if (!m) { try { m = JSON.parse(lsGet('pw_cat_month') || 'null'); } catch { m = null; } }
  return m && m.expense && `${m.year}-${String(m.month).padStart(2, '0')}` === ym ? (S.catMonth = m) : null;
}
function catMonthKeep(m) { S.catMonth = m; try { lsSet('pw_cat_month', JSON.stringify(m)); } catch { /* full storage: only this visit keeps it */ } }

// 1.80.9 子類別: put a category under another one (one level), or take it out
function openCatParent(name) {
  const info = S.st.cat_info, parents = info.parents || {};
  const hasKids = Object.values(parents).includes(name);
  if (hasKids) { toast(`「${name}」底下已經有子類別，不能再放到別的類別底下`); return; }
  const can = info.all.filter((c) => c !== name && !parents[c]);
  const sel = h('select', { name: 'cat-parent', 'aria-label': '上層類別' }, h('option', { value: '' }, '（不放在任何類別底下）'),
    can.map((c) => h('option', { value: c, selected: parents[name] === c }, c)));
  openDialog({ title: `「${name}」放到哪個類別底下？`,
    body: h('div', { class: 'rows', style: 'padding:0;max-width:none' }, h('label', { class: 'field' }, h('span', null, '上層類別'), sel),
      h('p', { class: 'hint', style: 'margin:0' }, '子類別的紀錄不會改變，只是報表的圓餅圖、總覽的磚塊和預算會算進上層類別；點上層類別那一塊，可以看各個子類別各花了多少。只能放一層。')),
    primary: { label: '儲存', run: async () => {
      await api('PUT', '/api/categories/parent', { name, parent: sel.value || null });
      await afterChange(sel.value ? `已把「${name}」放到「${sel.value}」底下` : `「${name}」已移出上層類別`);
    } } });
}

// 1.81.1: one category over the last 12 months — a bar per month, the average month (since it was first used) and this month against it
async function openCatHistory(name) {
  const body = h('div', { class: 'cat-hist' }, h('p', { class: 'hint' }, '讀取中…'));
  const dlg = openDialog({ title: `「${name}」最近 12 個月`, body, wide: true });
  let d;
  try { d = await api('GET', `/api/categories/history?name=${encodeURIComponent(name)}`); } catch (e) { body.replaceChildren(h('p', { class: 'hint' }, e.message)); return; }
  if (!dlg.open) return;
  const base = d.base, word = d.kind === 'income' ? '收入' : '支出', peak = Math.max(1, ...d.months.map((m) => m.total));
  const vs = d.avg ? (d.this_month - d.avg) / d.avg : null;
  body.replaceChildren(
    h('div', { class: 'cat-hist-top' },
      h('div', null, h('span', { class: 'muted' }, `平均每月${word}`), h('b', { class: 'num' }, d.avg == null ? '—' : `${num(Math.round(d.avg), base)} ${base}`),
        h('small', { class: 'muted' }, d.avg == null ? '要滿一個月才算得出來' : `（最近 ${d.avg_months} 個完整的月）`)),
      h('div', null, h('span', { class: 'muted' }, `這個月到今天`), h('b', { class: 'num' }, `${num(d.this_month, base)} ${base}`),
        vs == null ? null : h('small', { class: (d.kind === 'expense' ? vs > 0 : vs < 0) ? 'neg' : 'pos' }, `平均的 ${Math.round(d.this_month / d.avg * 100)}%`))),
    h('div', { class: 'rd-bars cat-hist-bars', role: 'img', 'aria-label': d.months.map((m) => `${+m.ym.slice(5)}月 ${num(m.total, base)}`).join('，') },
      d.months.map((m) => h('div', { class: 'rd-bar' + (m === d.months[d.months.length - 1] ? ' cur' : '') },
        h('span', { class: 'rd-bar-v' }, m.total ? (m.total >= 10000 ? `${+(m.total / 10000).toFixed(1)}萬` : m.total >= 1000 ? `${+(m.total / 1000).toFixed(1)}千` : num(Math.round(m.total), base)) : ''),
        h('i', { style: `height:${Math.max(2, Math.round(m.total / peak * 64))}px` }), h('span', { class: 'rd-bar-k' }, `${+m.ym.slice(5)}月`)))),
    d.subs.length ? h('p', { class: 'hint' }, `含子類別：${d.subs.join('、')}。`) : '',
    h('div', { class: 'row-inline' }, h('button', { class: 'btn sm', type: 'button', onclick: () => { dlg.close(); Object.assign(S.txf, { category: name, tag: '', q: '' }); if (currentRoute() === 'transactions') renderRoute(); else location.hash = '#/transactions'; } }, '看這個類別的交易')));
}
