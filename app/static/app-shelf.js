/* Tallomi 1.81.137 — 買的東西，用到現在一天多少錢 (app/shelf.py), read when it is opened.
   使用者 2026-12-31 19:46「1-21都做」的第 20 項 (「貴的東西只有「值不值得」問一次，之後就看不到了」): the big things stand on a shelf, each with a tag that says what a day of it has cost so far; the dearer the day the nearer the
   front, so a thing goes back by itself the longer it is used. A tap opens it: the entry, its guarantee, its photos, and 「不用了」. Drawn from the words of the entry (GOAL_ART of app-toys.js and the few here), the
   wood in the colours of the page (scPal). On this person's screen only. */
'use strict';
const SHF_ART = [
  [/沙發|床/, '<rect x="44" y="30" width="76" height="30" rx="9" fill="#c98a5a"/><rect x="36" y="42" width="16" height="30" rx="7" fill="#b9764a"/><rect x="112" y="42" width="16" height="30" rx="7" fill="#b9764a"/><rect x="50" y="50" width="64" height="19" rx="6" fill="#e0a878"/><path d="M82 51v17" stroke="#b9764a" stroke-width="2"/><path d="M48 72v4M116 72v4" stroke="#4a2f2a" stroke-width="4" stroke-linecap="round"/>'],
  [/椅/, '<path d="M62 12h40a5 5 0 0 1 5 5v28H57V17a5 5 0 0 1 5-5z" fill="#4c8fb0"/><path d="M66 20h32v17H66z" fill="#6aa8c6"/><rect x="52" y="45" width="60" height="9" rx="4" fill="#3b6f8c"/><path d="M58 54l-3 22M106 54l3 22M70 54l-1 17M94 54l1 17" stroke="#6b4a3a" stroke-width="4" stroke-linecap="round"/>'],
  [/桌|書櫃|衣櫃|櫃子/, '<path d="M38 38h88v8H38z" fill="#b9764a"/><path d="M44 46v31M120 46v31" stroke="#8a5a3a" stroke-width="5"/><path d="M84 46h34v17H84z" fill="#d09465"/><circle cx="101" cy="54" r="2.2" fill="#6b4a3a"/><path d="M56 38V18l12-5" stroke="#3b3550" stroke-width="3" fill="none" stroke-linejoin="round"/><path d="M62 9l17 5-7 11-13-9z" fill="#f2c14e"/><path d="M49 34h14v4H49z" fill="#3b3550"/>'],
  [/檯燈|燈/, '<path d="M62 77V44l22-24" stroke="#3b3550" stroke-width="5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M80 10l30 14-8 18-28-20z" fill="#f2c14e"/><path d="M84 32l22 12-4 33H68z" fill="#ffe9ae" opacity=".55"/><rect x="46" y="72" width="34" height="6" rx="3" fill="#3b3550"/>'],
  [/洗衣|烘衣|洗碗/, '<rect x="55" y="14" width="54" height="63" rx="6" fill="#e6ecef" stroke="#a9b7c4" stroke-width="2"/><circle cx="82" cy="50" r="18" fill="#8fb6cc"/><circle cx="82" cy="50" r="18" fill="none" stroke="#fff" stroke-width="5"/><path d="M69 52q13-9 26 0" stroke="#e9f4f8" stroke-width="3.500" fill="none"/><circle cx="66" cy="23" r="3" fill="#5a8f9e"/><path d="M88 23h13" stroke="#8b98a6" stroke-width="3.500" stroke-linecap="round"/>'],
  [/冰箱/, '<rect x="61" y="8" width="42" height="69" rx="5" fill="#e6ecef" stroke="#a9b7c4" stroke-width="2"/><path d="M61 32h42" stroke="#a9b7c4" stroke-width="2.500"/><path d="M69 16v10M69 39v17" stroke="#8b98a6" stroke-width="4" stroke-linecap="round"/><path d="M84 42h12v9H84z" fill="#f2c14e"/>'],
  [/冷氣|電扇|風扇|除濕|清淨|吸塵|掃地/, '<circle cx="82" cy="34" r="23" fill="#e6ecef" stroke="#a9b7c4" stroke-width="3"/><g fill="#5a8f9e"><ellipse cx="82" cy="23" rx="6" ry="10"/><ellipse cx="92" cy="40" rx="6" ry="10" transform="rotate(120 92 40)"/><ellipse cx="72" cy="40" rx="6" ry="10" transform="rotate(240 72 40)"/></g><circle cx="82" cy="34" r="4.500" fill="#3b3550"/><path d="M82 57v14" stroke="#8b98a6" stroke-width="6"/><path d="M62 77q20-13 40 0z" fill="#8b98a6"/>'],
  [/鍋|咖啡機|烤箱|微波|氣炸|熱水器|廚/, '<path d="M50 40h64v24a13 13 0 0 1-13 13H63a13 13 0 0 1-13-13z" fill="#c9604f"/><path d="M45 33h74v8H45z" fill="#a84a3c"/><path d="M75 25h14v8H75z" fill="#3b3550"/><path d="M50 50H40M114 50h10" stroke="#a84a3c" stroke-width="6" stroke-linecap="round"/><path d="M60 48v14" stroke="#e08c7c" stroke-width="4" stroke-linecap="round"/>'],
  [/外套|大衣|羽絨|西裝|衣|\bcoat\b|jacket/i, '<path d="M64 12l18 7 18-7 24 16-9 19-9-5v35H58V42l-9 5-9-19z" fill="#5b5f9e"/><path d="M71 15l11 15 11-15-11 4z" fill="#e9e2d4"/><path d="M82 30v47" stroke="#3f437a" stroke-width="2.500"/><g fill="#f2d48a"><circle cx="87.500" cy="42" r="2.200"/><circle cx="87.500" cy="54" r="2.200"/><circle cx="87.500" cy="66" r="2.200"/></g>'],
  [/眼鏡/, '<g fill="#bfe0ea"><circle cx="61" cy="58" r="16"/><circle cx="103" cy="58" r="16"/></g><path d="M52 58q3-8 10-9M94 58q3-8 10-9" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><g fill="none" stroke="#3b3550" stroke-width="4.500" stroke-linecap="round"><circle cx="61" cy="58" r="16"/><circle cx="103" cy="58" r="16"/><path d="M77 56q5-5 10 0M46 53l-7-9M118 53l7-9"/></g>'],
  [/鍵盤|滑鼠|印表機|keyboard/i, '<rect x="36" y="50" width="68" height="27" rx="5" fill="#3a3a52"/><path d="M42 55h7v6h-7zM52 55h7v6h-7zM62 55h7v6h-7zM72 55h7v6h-7zM82 55h7v6h-7zM92 55h7v6h-7zM42 66h9v6h-9zM54 66h32v6H54zM89 66h10v6H89z" fill="#cfd2dc"/><path d="M110 59a9 9 0 0 1 18 0v9a9 9 0 0 1-18 0z" fill="#cfd2dc"/><path d="M119 51v9" stroke="#8b98a6" stroke-width="2.500"/>'],
  [/電視|投影/, '<rect x="38" y="14" width="88" height="52" rx="5" fill="#2a2540"/><path d="M43 19h78v42H43z" fill="#7fb7d6"/><path d="M43 50q32-21 78-4v15H43z" fill="#5a9a72"/><circle cx="104" cy="29" r="6" fill="#fff0b8"/><path d="M70 66h24l7 11H63z" fill="#3b3550"/>'],
  [/帳篷|睡袋|登山(?!鞋)|露營/, '<path d="M82 14l45 63H37z" fill="#e9883a"/><path d="M82 14l16 63H66z" fill="#8a4a24"/><path d="M82 14l-9 63" stroke="#f2d48a" stroke-width="2.500"/><path d="M82 14l-4-6M82 14l4-6" stroke="#6b3a2c" stroke-width="3" stroke-linecap="round"/>'],
  [/吉他|烏克|樂器|guitar/i, '<path d="M99 14l8 7-34 36-7-7z" fill="#8a5a3a"/><path d="M104 7l11 9-7 8-11-9z" fill="#3b3550"/><path d="M60 38c9-5 17 0 17 8 9 0 12 9 6 16-3 4-6 4-7 8-3 10-22 10-28-2-4-9 3-14 6-16 2-4 1-11 6-14z" fill="#d09465"/><circle cx="67" cy="56" r="5.500" fill="#4a2f2a"/><path d="M54 66l9 7" stroke="#6b4a3a" stroke-width="4" stroke-linecap="round"/>'],
];
const shfDots = (s) => s.replace(/\.(\d)00/g, '.$1');
function shfPic(x) {
  const words = x.words || x.what || '', own = SHF_ART.find(([re]) => re.test(words)) || GOAL_ART.find(([re], i) => i < GOAL_ART.length - 1 && re.test(words)); if (own) return shfDots(own[1]);
  const l = catLook(x.category), icon = l && !String(l.icon || '').startsWith('data:') ? l.icon : '';                      // (anything else: a box with the mark of its category)
  return `<path d="M48 36h68v41H48z" fill="#d9a066"/><path d="M48 36l9-13h50l9 13z" fill="#e8bd8a"/><path d="M75 23h14v24H75z" fill="#f4e6cc"/>${icon ? `<text x="82" y="70" font-size="21" text-anchor="middle">${scaleEsc(icon)}</text>` : ''}`;
}
const shfSvg = (x) => h('span', { class: 'shf-pic', 'aria-hidden': 'true' }, scPart(`<svg viewBox="33 5 98 73">${shfPic(x)}</svg>`));
const shfDays = (n) => (n >= 730 ? `${(n / 365.25).toFixed(1).replace(/\.0$/, '')} 年` : `${n.toLocaleString()} 天`), SHF_HOW = { sold: '賣掉了', broke: '壞了', gone: '送人或丟了' };

// from the outside: put a thing there, with a way back
async function shelfPut(id, p, words) {
  const r = await api('POST', `/api/transactions/${id}/shelf`, p);
  toast(words, false, { label: '復原', run: async () => { await api('POST', `/api/transactions/${id}/shelf`, { as: r.was }); if (S.shelfDraw) await S.shelfDraw(); else renderRoute(); } }); return r;
}

async function openShelf() {
  await Promise.all(['app-toys.js', 'app-scenes.js'].map(needScript));
  let r = await api('GET', '/api/shelf'); const box = h('div', { class: 'shf' }), paint = () => { const P = scPal(); box.style.setProperty('--shf-top', P.area(P.d ? 1 : 3)); box.style.setProperty('--shf-front', P.area(P.d ? 3 : 4)); };
  const base = () => r.base, M = (v) => num(v, base()), tail = () => (base() === 'TWD' ? '' : ` ${base()}`); let said = null;
  const draw = async (fresh) => { if (fresh) r = fresh; else { const n = await api('GET', '/api/shelf').catch(() => null); if (n) r = n; } if (box.isConnected || fresh) fill(); };
  // (「復原」 stands in here: a message of the page cannot be tapped while a sheet is open)
  const act = async (id, p, words) => { try { const was = (await api('POST', `/api/transactions/${id}/shelf`, p)).was; said = { words, back: () => api('POST', `/api/transactions/${id}/shelf`, { as: was }) }; await draw(); return true; } catch (e) { fail(e); return false; } };
  const undo = async () => { const b = said.back; try { await b(); said = { words: '已復原' }; await draw(); } catch (e) { fail(e); } };
  const thing = (x) => h('li', null, h('button', { type: 'button', class: 'shf-i', 'data-id': String(x.id), 'aria-label': `${x.name}，用了 ${shfDays(x.days)}，一天 ${M(x.per)}${tail()}`, onclick: () => open(x) }, shfSvg(x), h('span', { class: 'shf-tag' }, h('small', null, '一天'), h('b', { class: 'num' }, M(x.per))), h('b', { class: 'shf-n' }, x.name), h('small', { class: 'shf-d' }, shfDays(x.days))));
  const idea = (x) => h('li', null, shfSvg(x), h('span', { class: 'shf-w' }, h('b', null, x.what), h('small', { class: 'hint' }, `${x.day.replace(/-/g, '/')} 買　${num(x.amount, x.currency)}${ccyTail(x.currency)}`)),
    h('button', { type: 'button', class: 'btn sm', 'aria-label': `把${x.what}放上架子`, onclick: () => act(x.id, { on: true }, `${x.what}放上架子了`) }, '放上去'), h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': `不要放${x.what}`, title: '不要放，以後不再列', onclick: () => act(x.id, { no: true }, `${x.what}不列了`) }, '✕'));
  const fill = () => {
    const on = r.items, first = on.filter((x) => x.next).sort((a, b) => a.next.days - b.next.days)[0];
    box.replaceChildren(...[
      on.length ? h('div', { class: 'shf-top' }, h('span', null, on.length > 1 ? `這 ${on.length} 樣，用到今天一天` : '用到今天，一天'), h('b', { class: 'num' }, `${M(r.day)}${tail()}`), first ? h('small', { class: 'hint' }, `${first.name}再用 ${first.next.days} 天，一天剩 ${M(first.next.per)}`) : null)
        : h('div', { class: 'shf-top' }, h('span', null, '架子還是空的'), h('small', { class: 'hint' }, '會用很久的東西放上來，看它一天多少錢：用得越久，一天越便宜。')),
      said ? h('p', { class: 'trp-said', role: 'status' }, said.words, said.back ? h('button', { type: 'button', class: 'btn sm', onclick: undo }, '復原') : null) : null,
      h('ul', { class: 'shf-rack', 'aria-label': '架子' }, on.map(thing)),
      r.ideas.length ? h('section', { class: 'shf-more' }, h('h4', null, on.length ? '這些也放上來嗎？' : '這些像是會用很久的，要放上來嗎？'), h('ul', { class: 'shf-ideas' }, r.ideas.map(idea)), r.more ? h('p', { class: 'hint' }, `還有 ${r.more} 樣，放完或按 ✕ 以後會排上來。`) : null) : null,
      r.gone.length ? h('details', { class: 'shf-more shf-gone' }, h('summary', null, `不用了的（${r.gone.length}）`), h('ul', null, r.gone.map((x) => h('li', null, h('button', { type: 'button', class: 'shf-g', onclick: () => open(x) }, shfSvg(x), h('span', { class: 'shf-w' }, h('b', null, x.name), h('small', { class: 'hint' }, `用了 ${shfDays(x.days)}，${SHF_HOW[x.how] || '不用了'}${x.got ? ` ${num(x.got, x.currency)}` : ''}`)), h('b', { class: 'num' }, `一天 ${M(x.per)}`)))))) : null,
      h('p', { class: 'hint' }, '沒列到的：打開買它的那一筆，在「更多選項」的保固那裡按「放上架子」。這裡只有你看得到。')].filter(Boolean));
    paint();
  };
  // one of them, taken in the hand
  const open = (x) => {
    const row = (k, v) => h('div', { class: 'shf-row' }, h('span', { class: 'muted' }, k), h('span', null, v)), md = (d) => d.replace(/-/g, '/');
    const pics = x.receipts.length ? h('div', { class: 'shf-pics' }, x.receipts.map((id) => { const im = h('img', { src: `/api/receipts/${id}`, alt: '收據照片', loading: 'lazy' }); im.onerror = () => im.replaceWith(h('span', { class: 'hint' }, '照片在電腦上，電腦開著時才看得到')); return h('button', { type: 'button', 'aria-label': '看大張', onclick: () => openDialog({ title: x.name, wide: true, body: h('div', { class: 'rc-view' }, h('img', { src: `/api/receipts/${id}`, alt: '收據' })) }) }, im); })) : null;
    const name = h('input', { name: 'shf-name', maxlength: 40, autocomplete: 'off', value: x.own || x.name, 'aria-label': '名字', onchange: () => { const v = name.value.trim(); if (v !== (x.own || x.name)) act(x.id, { name: v }, '名字改好了').then(() => dlg.close()); } });
    const go = (ico, words, run) => h('button', { type: 'button', class: 'btn cat-menu-item', onclick: () => { dlg.close(); run(); } }, h('span', { 'aria-hidden': 'true' }, ico), words);
    const dlg = openDialog({ title: x.name, body: h('div', { class: 'shf-one' }, h('div', { class: 'shf-big' }, shfSvg(x), h('div', null, h('span', { class: 'muted' }, x.off ? '最後一天' : '用到今天，一天'), h('b', { class: 'num' }, `${M(x.per)}${tail()}`), x.next ? h('small', { class: 'hint' }, `再用 ${x.next.days} 天，一天剩 ${M(x.next.per)}`) : null)),
      row('買的那天', `${md(x.day)}，${num(x.price, x.currency)}${ccyTail(x.currency)}`), row(x.off ? '用了' : '用了到今天', shfDays(x.days)), x.off ? row(SHF_HOW[x.how] || '不用了', `${md(x.off)}${x.got ? `，拿回 ${num(x.got, x.currency)}${ccyTail(x.currency)}` : ''}`) : null,
      x.warranty ? row('保固', x.covered < 0 ? `${md(x.warranty)} 到期了` : `到 ${md(x.warranty)}，還有 ${x.covered} 天`) : null, pics, h('label', { class: 'field' }, h('span', null, '叫它什麼'), name),
      h('div', { class: 'cat-menu-list' }, go('🧾', '看買它的那一筆', () => openTxDialog(x.tx)), x.off ? go('↩️', '其實還在用', () => act(x.id, { off: '' }, `${x.name}放回架子上了`)) : go('📦', '不用了', () => away(x)), go('✕', '從架子上拿下來', () => act(x.id, { on: false }, `${x.name}拿下來了，那一筆帳還在`)))) });
  };
  // 不用了: sold for how much, broken, given away
  const away = (x) => {
    const m = { how: 'sold', got: '', off: evToday() }, form = h('div', { class: 'rows' });
    const paintAway = () => form.replaceChildren(h('div', { class: 'seg', role: 'group', 'aria-label': '怎麼了' }, Object.entries(SHF_HOW).map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(m.how === k), onclick: () => { m.how = k; paintAway(); } }, l))),
      m.how === 'sold' ? h('label', { class: 'field' }, h('span', null, '拿回多少'), h('span', { class: 'row-inline' }, h('input', { class: 'amt', name: 'shf-got', inputmode: 'decimal', autocomplete: 'off', value: m.got, oninput: (e) => { m.got = e.target.value; } }), h('span', { class: 'ccy' }, x.currency))) : null,
      h('label', { class: 'field' }, h('span', null, '哪一天'), h('input', { type: 'date', name: 'shf-off', value: m.off, max: evToday(), onchange: (e) => { m.off = e.target.value; } })), h('p', { class: 'hint' }, m.how === 'sold' ? '這裡只算一天多少錢。賣掉的錢要另外記一筆收入，餘額才會對。' : '之後就停在那一天的數字，收到「不用了的」裡。'));
    paintAway(); openDialog({ title: `${x.name}，不用了`, body: form, primary: { label: '收起來', run: async () => { if (!(await act(x.id, { off: m.off, how: m.how, got: m.got }, `${x.name}收起來了`))) return false; } } });
  };
  const dlg = openDialog({ title: '買的東西，一天多少錢', wide: true, body: box }); S.shelfDraw = () => (box.isConnected ? draw() : null); dlg.addEventListener('close', () => { S.shelfDraw = null; }, { once: true }); await draw(r);
}
