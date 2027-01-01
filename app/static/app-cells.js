/* Tallomi 1.81.131 — 點一格就能改 (使用者 2026-12-30 23:17, 建議 8), read when a cell of the list is clicked on a computer (LAZY_JS). A small box stands over the cell: the day and time, the category, the note
   or the amount. Enter or a click elsewhere keeps it, Tab keeps it and goes on to the cell beside it, Esc leaves it; 「整筆」 opens the whole entry. What cannot be changed by itself (an advance's amount, one paid in another currency…) opens the entry at once. */
'use strict';

const cellCan = (t, kind) => (kind === 'category' ? (t.type === 'income' || t.type === 'expense') && !t.refund_of && !t.settle_of
  : kind === 'amount' ? !(t.bill_id || t.settle_of || t.refund_of || t.advance || t.fx || t.pays || Number(t.refunded) > 0 || t.type === 'adjust' || (t.type === 'transfer' && (t.to_currency !== t.currency || t.to_amount !== t.amount))) : true);
function cellEdit(td, t, kind) {
  if (!cellCan(t, kind)) { openTxDialog(t); return null; }
  const old = document.querySelector('.cell-ed'); if (old) old.remove();
  const was = kind === 'day' ? String(t.time).slice(0, 16) : kind === 'category' ? t.category || '' : kind === 'note' ? t.note || '' : String(t.amount), name = { day: '日期和時間', category: '類別', note: '備註', amount: '金額' }[kind];
  const input = kind === 'category' ? h('select', { 'aria-label': name }, ...(t.category ? [] : [h('option', { value: '', selected: true }, '未分類')]), catOptions(t.category, t.type).map((c) => h('option', { value: c, selected: c === t.category }, c)))
    : h('input', { 'aria-label': name, autocomplete: 'off', value: was, ...(kind === 'day' ? { type: 'datetime-local' } : kind === 'amount' ? { inputmode: 'decimal', name: 'cell-amount' } : { maxlength: 200 }) });
  const box = h('div', { class: `cell-ed ${kind}` }, input, h('button', { type: 'button', class: 'btn sm ghost', title: '打開整筆來改', onmousedown: (e) => e.preventDefault(), onclick: () => { off(); openTxDialog(t); } }, '整筆'));
  let done = false, typed = false, row = null;
  const off = () => { done = true; box.remove(); removeEventListener('hashchange', off); if (row) row.classList.remove('cell-row'); };
  const save = async () => {
    if (done) return; let v = input.value.trim(); if (kind === 'amount') { v = fxNum(v); if (!(v > 0)) { input.classList.add('need'); input.focus(); return; } }
    if (kind === 'amount' ? v === Number(t.amount) : v === was || (kind !== 'note' && !v)) { off(); return; }
    done = true; input.disabled = true;
    try {
      const x = await api('POST', '/api/transactions/bulk', { ids: [t.id], action: kind, ...(kind === 'category' ? { category: v } : kind === 'note' ? { note: v, value: v ? '' : 'clear' } : { value: String(v) }) });
      off(); if (!x.changed) { toast('這一格不能單獨改，打開整筆來改', true); openTxDialog(t); return; }
      await afterChange(`${t.note || t.category || TYPE_LABEL[t.type]}：${name}改成${kind === 'day' ? ` ${sayTime(v)}` : kind === 'amount' ? ` ${num(v, t.currency)}${ccyTail(t.currency)}` : v ? `「${v}」` : '空的'}`, undoAction(x.undo));
      // the list was drawn again: the box of the next cell, clicked meanwhile, goes back over its line and keeps the cursor; with none open the cursor returns to this line
      const next = document.querySelector('.cell-ed'); if (next) next._place(); else if (typeof listRefocus === 'function') listRefocus(t.id);
    } catch (e) { off(); fail(e); }
  };
  input.addEventListener('keydown', (e) => { typed = true; e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); save(); } else if (e.key === 'Escape') { e.preventDefault(); off(); if (row) row.focus(); }
    else if (e.key === 'Tab' && kind !== 'day') {                                // on to the cell beside it, as in a table of figures (Shift: back); after the last one, 整筆. (In a day Tab goes from the month to the day to the hour)
      const all = Object.keys(CELLS).filter((k) => k === cls || cellCan(t, CELLS[k])), k = all[all.indexOf(cls) + (e.shiftKey ? -1 : 1)], to = k && row && row.querySelector(`td.${k}`); if (!to) return;
      e.preventDefault(); save(); if (done) cellEdit(to, t, CELLS[k]);
    } });
  input.addEventListener('input', () => input.classList.remove('need'));
  if (kind === 'category') input.addEventListener('change', save); else if (kind === 'day') input.addEventListener('change', () => { if (!typed) save(); });      // (picked in the little calendar: that is the answer; typed: not until Enter)
  box.addEventListener('focusout', () => setTimeout(() => { if (!done && !box.contains(document.activeElement)) save(); }, 0)); addEventListener('hashchange', off);      // (the page before, with the mouse's side button: nothing stays hanging over it)
  // over the cell, as wide as it needs, and never past the edge of the page; it goes along when the page is scrolled
  const cls = Object.keys(CELLS).find((c) => td.classList.contains(c)); let css = '';
  box._place = () => {
    row = [...document.querySelectorAll('#view tr.by-cell')].find((x) => x._tx && x._tx.id === t.id) || row; const at = row && row.isConnected && row.querySelector(`td.${cls}`); if (!at) return; t = row._tx;
    const r = at.getBoundingClientRect(), w = Math.max(r.width, { day: 288, category: 190, note: 240, amount: 170 }[kind]), x = kind === 'amount' ? r.right - w : r.left; row.classList.add('cell-row');
    const to = `left:${Math.max(8, Math.min(x, innerWidth - w - 8)) + scrollX}px;top:${r.top + scrollY + (r.height - 40) / 2}px;width:${w}px`; if (to !== css) box.style.cssText = css = to;      // (a list of categories hanging open is left alone)
  };
  document.body.append(box); box._place();
  input.focus(); if (kind === 'amount' || kind === 'note') input.setSelectionRange(input.value.length, input.value.length);
  if (kind === 'category' || kind === 'day') { try { input.showPicker(); } catch { /* an older browser: it opens with a click */ } }
  return box;
}
