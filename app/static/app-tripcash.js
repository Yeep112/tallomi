// 1.81.131 出國前要換多少錢 (使用者 2026-12-30 23:17, 建議 9): how many days, which of the trips in the book it will be like — and from what a day of that one cost, how much of the currency to take, less what there still is
// (app/tripcash.py). Read when it is asked for (needScript, LAZY_JS). It fills the form of 換匯; nothing is recorded here.
function openTripCash(t, use) {
  const ccy = t.currency, st = { days: Math.min(30, (t.trips[0] || { days: 5 }).days), at: t.trips.length ? 0 : -1, own: '', card: false }, body = h('div', { class: 'tc' }), out = h('div', { class: 'tc-out', 'aria-live': 'polite' });
  const money = (v, c = ccy) => `${num(roundTo(v, exDigits(c)), c).replace(/\.0+$/, '')} ${c}`, month = (d) => `${d.slice(0, 4)}/${+d.slice(5, 7)}`;
  const nice = (v) => { if (!(v > 0)) return 0; const k = 10 ** (Math.floor(Math.log10(v)) - 1); return Number((Math.ceil(v / k - 1e-9) * k).toPrecision(12)); };       // (an amount one can ask a bank for: 32,640 → 33,000)
  let dlg = null;
  const work = () => {
    const w = t.trips[st.at], each = w ? w.cash_day + (st.card ? w.card_day : 0) : parseNum(st.own) || 0, need = each * st.days, get = nice(need - Math.max(0, t.have)); return { w, each, need, get };
  };
  const paint = () => {
    const { w, each, need, get } = work(), line = (a, b) => h('div', null, h('span', null, a), h('b', { class: 'num' }, b));
    out.replaceChildren(...[
      !(each > 0) ? h('p', { class: 'tc-big' }, w ? '上次都是刷卡，沒有用到現金' : '填每天大概花多少') : get > 0 ? h('p', { class: 'tc-big' }, '還要換 ', h('b', { class: 'num' }, money(get)), t.rate ? h('small', null, `約 ${money(get * t.rate, t.base)}`) : null) : h('p', { class: 'tc-big' }, '手上的就夠了，不用再換'),
      w ? line('上次每天', [w.cash_day > 0 ? `現金 ${money(w.cash_day)}` : '', w.card_day > 0 ? `刷卡 ${money(w.card_day)}` : ''].filter(Boolean).join('、')) : null,
      each > 0 ? line(`${st.days} 天要帶${w && st.card ? '（連刷卡的）' : ''}`, money(need)) : null, each > 0 && t.have > 0 ? line('手上還有', money(t.have)) : null].filter(Boolean));
    const go = dlg && dlg.querySelector('.dlg-foot .btn.primary, footer .btn.primary'); if (go) { go.disabled = !(get > 0); go.textContent = get > 0 && !isHidden() ? `換 ${money(get)}` : '帶到換匯表單'; }
  };
  const days = h('input', { name: 'tc-days', inputmode: 'numeric', autocomplete: 'off', value: String(st.days), 'aria-label': '去幾天', oninput: (e) => { const v = Math.round(parseNum(e.target.value) || 0); if (v >= 1 && v <= 120) { st.days = v; paint(); } } });
  const step = (n) => { st.days = Math.max(1, Math.min(120, st.days + n)); days.value = String(st.days); paint(); };
  const draw = () => {
    const w = t.trips[st.at];
    body.replaceChildren(...[h('div', { class: 'tc-days' }, h('span', null, '去幾天'), h('button', { type: 'button', class: 'btn', 'aria-label': '少一天', onclick: () => step(-1) }, '−'), days, h('button', { type: 'button', class: 'btn', 'aria-label': '多一天', onclick: () => step(1) }, '＋')),
      h('div', { class: 'tc-was' }, h('span', null, '照哪一次'), h('div', { class: 'chips', role: 'group', 'aria-label': '照哪一次的花費' }, t.trips.map((x, i) => h('button', { type: 'button', class: `chip${i === st.at ? ' on' : ''}`, 'aria-pressed': String(i === st.at), onclick: () => { st.at = i; draw(); } }, `${x.tag} ${month(x.from)}`, h('small', null, `${x.days} 天${x.currency === ccy ? '' : `・${x.currency}`}`))),
        h('button', { type: 'button', class: `chip${st.at < 0 ? ' on' : ''}`, 'aria-pressed': String(st.at < 0), onclick: () => { st.at = -1; draw(); } }, '自己填'))),
      st.at < 0 ? h('label', { class: 'field' }, h('span', null, `每天大概花多少（${ccy}）`), h('input', { name: 'tc-own', inputmode: 'decimal', autocomplete: 'off', value: st.own, oninput: (e) => { st.own = e.target.value; paint(); } })) : null,
      w && w.card_day > 0 ? h('label', { class: 'row-inline' }, h('input', { type: 'checkbox', name: 'tc-card', checked: st.card, onchange: (e) => { st.card = e.target.checked; paint(); } }), h('span', null, '刷卡的也換成現金帶去')) : null,
      out, w && w.currency !== ccy ? h('p', { class: 'hint' }, `那次花的是 ${w.currency}，用現在的匯率換算成 ${ccy}。`) : null, h('p', { class: 'hint' }, '出發前就付掉的機票、住宿不算在裡面。')].filter(Boolean));
    paint();
  };
  draw();
  dlg = openDialog({ title: `出國要換多少 ${ccy}`, body, primary: { label: '帶到換匯表單', run: async () => { const { get } = work(); if (!(get > 0)) return false; use(get); } } });
  paint(); return dlg;
}
