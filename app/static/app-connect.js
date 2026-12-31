'use strict';
/* 1.81.63 (使用者 2026-12-18 18:43「全部都做，軟體盡量輕一點」) — 整合：設定 → 同步 →「Telegram 提醒與記帳」、設定 → 資料 →「電子發票」.
   Read only when one of those is opened (needScript in app.js). The computer does the sending and the reading (app/connect.py); here are
   the switches, a test message, and the e-invoice file's preview. Uses helpers from app.js at run time. */

async function tgSection(box) {
  let d;
  try { d = await api('GET', '/api/telegram'); } catch (e) { box.replaceChildren(h('p', { class: 'hint' }, e.message)); return; }
  const b = d.bot;
  const save = async (patch) => { try { d = await api('PUT', '/api/telegram', patch); paint(); } catch (e) { fail(e); } };
  const paint = () => {
    const ready = d.bot.ready;
    const hide = d.phone ? { hidden: true } : null;                       // (用戶版: nothing here would ever be sent)
    box.replaceChildren(h('div', { class: 'rows' },
      h('p', { class: 'tg-state' + (ready ? ' ok' : '') }, ready
        ? [h('b', null, `已連上 @${b.bot || 'bot'}`), b.name ? `（傳給 ${b.name}）` : '', b.queued ? h('span', { class: 'muted' }, `　${b.queued} 則等網路回來再傳`) : null]
        : [h('b', null, d.phone ? '用戶版不會傳 Telegram。' : '還沒設定 Telegram。'), b.problem ? ` ${b.problem}` : '']),
      d.phone ? h('p', { class: 'hint' }, '這是只存在這支手機裡的帳本（用戶版），電腦讀不到，所以不會傳 Telegram。在電腦的 Tallomi 打開這裡才會傳。')
        : ready ? null : h('p', { class: 'hint' }, '在「低溫量測分析 → ▾ 工具 → Telegram 通知」設定一次（貼上 @BotFather 給的 token、按「找我的帳號」），Tallomi 會用同一個「Yeep 助手」bot；token 只存在你的電腦上，Tallomi 不會讀出來或傳到別的地方。手機上看到的開關一樣，傳送和讀訊息都由電腦做。'),
      h('label', { class: 'row-inline tg-row', ...hide }, h('input', { type: 'checkbox', name: 'tg-remind', checked: d.remind, onchange: (e) => save({ remind: e.target.checked }) }),
        h('span', null, h('b', null, '每天提醒'), '：信用卡繳款和定期支出（3 天內）、預算用到 8 成、代墊到期、保固快到期、每月結帳，有的話傳一則')),
      h('label', { class: 'field row-inline tg-hour', ...hide }, h('span', null, '幾點以後傳'),
        h('select', { name: 'tg-hour', disabled: !d.remind, onchange: (e) => save({ hour: Number(e.target.value) }) },
          Array.from({ length: 24 }, (_, k) => h('option', { value: k, selected: k === d.hour }, `${k}:00`)))),
      h('label', { class: 'row-inline tg-row', ...hide }, h('input', { type: 'checkbox', name: 'tg-entry', checked: d.entry, onchange: (e) => save({ entry: e.target.checked }) }),
        h('span', null, h('b', null, '傳訊息記帳'), '：對 bot 傳「午餐 120」或「昨天 早餐 45、午餐 120」，會進「待確認」，選好類別才記下')),
      h('div', { class: 'row-inline', ...hide }, h('button', { class: 'btn sm', type: 'button', disabled: !ready, onclick: async (e) => {
        e.target.disabled = true;
        try { const r = await api('POST', '/api/telegram/test'); toast(r.how === 'queued' ? '現在沒有網路：測試訊息等網路回來再傳' : '已傳測試訊息，看一下 Telegram'); } catch (er) { fail(er); }
        e.target.disabled = false;
      } }, '傳一則測試訊息'),
        d.last_day ? h('span', { class: 'hint' }, `上次檢查提醒：${d.last_day}`) : null)));
  };
  paint();
}

// ------------------------------------------------------------------ 電子發票
function einvoiceDialog() {
  const input = h('input', { type: 'file', accept: '.csv,text/csv,text/plain', name: 'einvoice-file', hidden: true });
  const out = h('div', { class: 'inv-out' });
  const pick = h('button', { class: 'btn', type: 'button', onclick: () => input.click() }, '選消費明細檔（CSV）');
  let items = [];
  const paint = () => {
    const todo = items.filter((v) => !v.tx && !v.inbox), done = items.filter((v) => v.tx), wait = items.filter((v) => !v.tx && v.inbox);
    out.replaceChildren(
      h('p', null, `${items.length} 張發票：`, h('b', null, `${done.length} 張已經記了`), `、${wait.length} 張在待確認、`, h('b', { class: todo.length ? 'neg' : '' }, `${todo.length} 張還沒記`)),
      todo.length ? h('ul', { class: 'inv-list' }, todo.slice(0, 200).map((v) => h('li', null, h('label', { class: 'row-inline' },
        h('input', { type: 'checkbox', checked: true, 'data-no': v.no }), h('span', { class: 'muted' }, `${+v.date.slice(5, 7)}/${+v.date.slice(8, 10)}`),
        h('span', { class: 'inv-shop' }, v.shop || '（沒有店名）', v.guess ? h('small', { class: 'muted' }, `　→ ${v.guess}`) : null),      // (1.81.64: by the 分類規則) h('b', { class: 'num' }, num(v.amount, S.st.base)),
        v.items.length ? h('small', { class: 'muted inv-items' }, v.items.slice(0, 3).join('、')) : null)))) : h('p', { class: 'hint' }, '每一張都記過了。'),
      h('p', { class: 'hint' }, '「已經記了」= 同一天（前後一天）有一筆同樣金額的支出。還沒記的加到「待確認」，日期是發票那天，店名和品項寫在備註，選好類別才會記下。'));
    dlg.querySelector('button[type=submit]').disabled = !todo.length;
  };
  input.addEventListener('change', async () => {
    const f = input.files && input.files[0]; if (!f) return;
    out.replaceChildren(h('p', { class: 'hint' }, '讀取中…'));
    try {
      if (f.size > 5e6) throw new Error('檔案太大了（超過 5 MB），請在平台選短一點的期間再下載');
      const bytes = new Uint8Array(await f.arrayBuffer());
      let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      // as base64 JSON (not a form): the phone's own copy of the book (電腦沒開也能用) reads it the same way
      items = (await api('POST', '/api/einvoice/preview', { b64: btoa(bin) })).items; paint();
    } catch (e) { out.replaceChildren(h('p', { class: 'neg' }, e.message)); }
  });
  const dlg = openDialog({ title: '匯入電子發票',
    body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
      h('p', { style: 'margin:0' }, '到「財政部電子發票整合服務平台」登入 → 載具 → 消費明細 → 選日期 → 下載 CSV，再在這裡選那個檔。'),
      h('div', { class: 'row-inline' }, pick, input, lotteryButton('btn sm ghost')), out),
    primary: { label: '把勾選的加到待確認', run: async () => {
      const want = new Set([...out.querySelectorAll('input[type=checkbox][data-no]:checked')].map((x) => x.dataset.no));
      const r = await api('POST', '/api/einvoice/add', { items: items.filter((v) => want.has(v.no)) });
      toast(`已加 ${r.added} 張到待確認`);
      if (typeof refresh === 'function') await refresh();
    } } });
  dlg.querySelector('button[type=submit]').disabled = true;
  return dlg;
}
