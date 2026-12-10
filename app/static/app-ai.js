// 1.75.0 — AI 連線 (app/aiconnect.py). 設定 → AI 連線 turns it on (only on this computer) and chooses what an AI may do; Claude 桌面版 can be set up
// with one button. Whatever an AI asks for that needs the person — a change at 「提議修改」, a suggestion for the people who make Tallomi — waits
// here: a dialog shows it in full, with 同意 / 不要 (and 送出 / 不要 for a suggestion). The list of everything an AI did is in the section,
// each change with 復原.
const AI = { on: false, timer: 0, checked: 0, shown: new Set(), open: false };
const AI_LEVEL_HELP = {
  read: '讀帳本、看頁面、回答問題、給建議；不能改任何東西。',
  propose: '也可以提出修改；每個修改都會跳出來，你按「同意」才寫入。',
  write: '也可以直接新增、修改、刪除交易和新增類別；每個修改都列在下面，可以一筆一筆復原。',
};
// Reading the AI connection's state is not reading the book: a plain fetch, so the answer (which carries the book's current version) never makes
// the page believe it already has a change made somewhere else, and nothing of it is kept for the next opening.
async function aiGet(path) {
  const r = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error((d && d.error) || `請求失敗（${r.status}）`);
  return d;
}
function aiShot() { return /[?&]shot=1/.test(location.search); }        // the picture an AI asked for: nothing pops up over it
// The picture is taken when the page has "loaded": hold that back (a tiny picture the computer answers once we say the page is drawn).
(() => {
  const k = (location.search.match(/[?&]k=([0-9a-f]{8,32})/) || [])[1];
  if (!aiShot() || !k) return;
  const img = document.createElement('img');                            // (plain DOM: app.js, with h(), comes after this file)
  img.alt = ''; img.width = img.height = 1; img.style.cssText = 'position:fixed;left:-9px;top:-9px;opacity:0';
  img.src = `/api/ai/shot-wait?k=${k}`;
  document.body.appendChild(img);
  const t0 = Date.now();
  let size = -1, same = 0;
  const look = setInterval(() => {
    const v = document.getElementById('view');
    const n = v ? v.innerHTML.length : 0;
    same = n === size ? same + 100 : 0; size = n;                        // drawn = shown, nothing still on its way, and the page has stopped changing
    const drawn = typeof S !== 'undefined' && S.st && S.route && S.tipRoute === S.route && !(S.netWaiting > 0) && !(S.refreshing > 0)
      && !document.querySelector('#view.loading, #view > .skeleton') && same >= 500;
    if (drawn || Date.now() - t0 > 9000) { clearInterval(look); fetch(`/api/ai/shot-ready?k=${k}`).catch(() => {}); }
  }, 100);
})();

function aiLevelPicker(cur, onPick) {
  const st = S.aiStatus || {};
  const box = h('div', { class: 'ai-levels', role: 'radiogroup', 'aria-label': 'AI 的權限' });
  for (const k of ['read', 'propose', 'write']) {
    const id = 'ai-lv-' + k;
    const input = h('input', { type: 'radio', name: 'ai-level', id, value: k, onchange: () => onPick(k) });
    input.checked = k === cur;
    box.append(h('label', { class: 'ai-level', for: id }, input,
      h('span', null, h('b', null, (st.levels || {})[k] || k), h('span', { class: 'muted' }, AI_LEVEL_HELP[k]))));
  }
  return box;
}

async function aiEnable() {
  const st = S.aiStatus || {};
  let level = st.level || (st.owner ? 'write' : 'read');
  const body = h('div', { class: 'rows', style: 'padding:0;max-width:none' },
    h('p', { style: 'margin:0' }, '開啟後，你電腦上的 AI 程式（例如 Claude 桌面版）可以連到 Tallomi：'),
    h('ul', { class: 'ai-facts' },
      h('li', null, 'AI 讀到的帳目（金額、備註、帳戶）會送到那個 AI 的公司處理，就像你把內容貼給它一樣。'),
      h('li', null, '一開始只有這台電腦上的程式連得進來；手機和網頁版 Claude 要另外開放（下一步會說明）。'),
      h('li', null, '不管哪個權限，AI 都不能發佈或安裝更新、不能動 PIN 鎖、手機配對、備份，也不能改這裡的設定。'),
      h('li', null, 'AI 想寫給 Tallomi 開發者的建議，會先給你看全文，你按「送出」才寄出。')),
    st.can_choose
      ? h('div', { class: 'field' }, h('span', null, 'AI 可以做到哪裡'), aiLevelPicker(level, (k) => { level = k; }))
      : h('p', { style: 'margin:0' }, h('b', null, 'AI 只能讀：'), '可以讀帳本、看畫面、回答問題、給你建議，不能新增、修改或刪除任何東西。'),
    h('p', { class: 'hint', style: 'margin:0' }, st.can_choose ? '之後隨時可以在這裡改權限或關掉。' : '之後隨時可以在這裡關掉。'));
  openDialog({ title: '開啟 AI 連線', wide: true, body, primary: { label: '同意並開啟', run: async () => {
    S.aiStatus = await api('PUT', '/api/ai/settings', st.can_choose ? { enabled: true, level } : { enabled: true });
    aiStart(true); aiRepaint();
    toast('AI 連線已開啟');
  } } });
}

function aiWhen(iso) {
  if (!iso) return '';
  const d = new Date(iso), now = new Date();
  const same = d.toDateString() === now.toDateString();
  return same ? iso.slice(11, 16) : iso.slice(5, 10).replace('-', '/') + ' ' + iso.slice(11, 16);
}
const AI_STATUS_TEXT = { done: '已完成', waiting: '等你決定', approved: '你同意了', rejected: '你沒同意', expired: '已過期', sent: '已送出', dropped: '沒有送',
  failed: '沒有成功', cancelled: '已取消', undone: '已復原' };

function aiLogList(items) {
  if (!items || !items.length) return h('p', { class: 'muted', style: 'margin:0' }, '還沒有任何 AI 的動作。');
  return h('ul', { class: 'ai-log' }, items.map((e) => h('li', { class: 'ai-log-item' },
    h('span', { class: 'ai-log-when muted' }, aiWhen(e.at)),
    h('span', { class: 'ai-log-what' }, e.via === 'internet' ? h('span', { class: 'ai-via' }, '手機/網頁') : null, e.kind === 'suggestion' ? '建議：' : '', e.summary,
      e.note && e.status !== 'approved' ? h('span', { class: 'muted' }, `（${e.note}）`) : null),
    h('span', { class: 'ai-log-st ai-st-' + e.status }, AI_STATUS_TEXT[e.status] || e.status),
    e.can_undo ? h('button', { class: 'btn sm ai-log-undo', type: 'button', onclick: async (ev) => {
      ev.target.disabled = true;
      try { await api('POST', `/api/ai/undo/${e.id}`); toast('已復原'); await refresh(); await aiLoad(); aiRepaint(); }
      catch (x) { fail(x); ev.target.disabled = false; }
    } }, '復原') : null)));
}

async function aiLoad() {
  try { S.aiStatus = await aiGet('/api/ai'); } catch { S.aiStatus = S.aiStatus || null; }
  return S.aiStatus;
}
let aiPaintFn = null;
function aiRepaint() { if (aiPaintFn) aiPaintFn(); }

// 設定 → AI 連線 (this computer only: the phone route cannot turn it on or see the key)
function aiSection() {
  if (!S.st || S.st.remote || S.st.phone) return null;
  const box = h('div', { class: 'rows' }, h('p', { class: 'muted', style: 'margin:0' }, '讀取中…'));
  const sec = h('section', { class: 'section', id: 'ai-section' }, h('div', { class: 'section-head' }, h('h2', null, 'AI 連線')), box);
  const paint = () => {
    const st = S.aiStatus;
    box.replaceChildren();
    if (!st) { box.append(h('p', { class: 'neg', style: 'margin:0' }, '讀不到 AI 連線的狀態。')); return; }
    if (!st.enabled) {
      box.append(
        h('p', { style: 'margin:0' }, '讓 Claude 等 AI 直接讀你的帳本、看 Tallomi 的畫面，幫你整理、分析、記帳，或對 Tallomi 提出建議。'),
        h('p', { class: 'muted', style: 'margin:0' }, '目前關閉。只有你開啟後才會啟用；手機和網頁版 Claude 要再另外開放。'),
        h('div', { class: 'row-inline' }, h('button', { class: 'btn primary', type: 'button', onclick: aiEnable }, '開啟 AI 連線…')));
      return;
    }
    box.append(
      h('p', { style: 'margin:0' }, h('b', null, '已開啟'), ' · 權限：', (st.levels || {})[st.level] || st.level,
        st.last_used ? h('span', { class: 'muted' }, ` · 上次使用 ${aiWhen(st.last_used)}${st.client ? `（${st.client}）` : ''}`) : h('span', { class: 'muted' }, ' · 還沒有 AI 連進來')),
      st.can_choose ? h('details', { class: 'ai-sub' }, h('summary', null, '改權限'),
        aiLevelPicker(st.level, async (k) => {
          try { S.aiStatus = await api('PUT', '/api/ai/settings', { level: k }); toast('權限已改成「' + (S.aiStatus.levels || {})[k] + '」'); paint(); }
          catch (x) { fail(x); }
        })) : h('p', { class: 'muted', style: 'margin:0' }, 'AI 只能讀取，不能修改帳本。'),
      h('div', { class: 'ai-sub' }, h('h3', null, '連到 Claude 桌面版'),
        h('p', { class: 'muted', style: 'margin:0' }, '按下面的按鈕，Tallomi 會把自己加進 Claude 桌面版的設定（原本的設定會保留，並另存一份 .bak）。然後完全結束 Claude 桌面版再打開，在對話的「+ → 連接器」就會看到 tallomi。'),
        h('div', { class: 'row-inline' },
          h('button', { class: 'btn', type: 'button', onclick: async (ev) => {
            ev.target.disabled = true;
            try { const r = await api('POST', '/api/ai/claude-desktop'); toast('已加入 Claude 桌面版，請重新開啟 Claude'); ev.target.textContent = '已加入 ✓'; void r; }
            catch (x) { fail(x); ev.target.disabled = false; }
          } }, '加入 Claude 桌面版'),
          h('button', { class: 'btn', type: 'button', onclick: aiManual }, '手動設定…'))),
      aiRemoteBlock(st, paint),
      h('div', { class: 'ai-sub' }, h('h3', null, 'AI 做過的事'), aiLogList(st.log)),
      h('div', { class: 'row-inline' },
        h('button', { class: 'btn', type: 'button', onclick: async () => {
          if (!await confirmBox({ title: '換一把新的連線鑰匙？', message: '舊的鑰匙立刻失效。Claude 桌面版不用重新設定（它每次都讀最新的鑰匙），其他用舊鑰匙連進來的程式會被擋下。', confirmLabel: '換新鑰匙' })) return;
          try { S.aiStatus = await api('PUT', '/api/ai/settings', { new_key: true }); toast('已換新鑰匙'); paint(); } catch (x) { fail(x); }
        } }, '換新鑰匙'),
        h('button', { class: 'btn danger', type: 'button', onclick: async () => {
          try { S.aiStatus = await api('PUT', '/api/ai/settings', { enabled: false }); aiStart(false); toast('AI 連線已關閉'); paint(); } catch (x) { fail(x); }
        } }, '關閉 AI 連線')),
      ...(st.browser ? [] : [h('p', { class: 'hint', style: 'margin:0' }, '這台電腦找不到 Edge 或 Chrome，AI 看不到頁面的畫面（其他功能照常）。')]));
  };
  aiPaintFn = paint;
  aiLoad().then(paint);
  return sec;
}

// 1.76.0 — 手機和網頁版 Claude: through the internet (Tailscale Funnel → Tallomi's separate AI door, which answers only the secret address)
async function aiCopy(text, done = '已複製') {
  try { await navigator.clipboard.writeText(text); }
  catch { const ta = h('textarea', { style: 'position:fixed;left:-9999px' }); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
  toast(done);
}
function aiRemoteBlock(st, paint) {
  const ts = st.tailscale || {};
  const set = async (body, msg) => { try { S.aiStatus = await api('PUT', '/api/ai/settings', body); if (msg) toast(msg); paint(); } catch (x) { fail(x); } };
  if (!st.remote) {
    return h('div', { class: 'ai-sub', id: 'ai-remote' }, h('h3', null, '手機和網頁版 Claude'),
      h('p', { class: 'muted', style: 'margin:0' }, '讓手機上的 Claude App 和 claude.ai 也能連到 Tallomi（經過網路），權限和上面一樣。目前關閉。'),
      h('div', { class: 'row-inline' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
        const ok = await confirmBox({ title: '開放手機和網頁版 Claude？', confirmLabel: '開放',
          message: h('div', null,
            h('p', { style: 'margin-top:0' }, 'Tallomi 會給你一個專用網址，貼到 Claude 的「自訂連接器」就能用。'),
            h('ul', { class: 'ai-facts' },
              h('li', null, h('b', null, '這個網址就是鑰匙：'), '拿到網址的人就能用跟你一樣的權限連進來，不要給別人。外流時按「換新網址」，舊的立刻失效。'),
              h('li', null, '網路上只連得到這個網址；Tallomi 本身的頁面和帳本檔案都不會放到網路上。'),
              h('li', null, '電腦要開著 Tallomi，手機的 Claude 才連得到。'))) });
        if (ok) await set({ remote: true }, '已開放，照下面的步驟設定');
      } }, '開放手機和網頁版 Claude…')));
  }
  const step1 = !ts.installed ? h('span', { class: 'neg' }, '這台電腦沒有 Tailscale：先安裝並登入（tailscale.com）')
    : ts.funnel ? h('span', { class: 'pos' }, '已設定 ✓') : h('span', { class: 'muted' }, '還沒設定');
  return h('div', { class: 'ai-sub', id: 'ai-remote' }, h('h3', null, '手機和網頁版 Claude'),
    h('p', { style: 'margin:0' }, h('b', null, '已開放'), h('span', { class: 'muted' }, '（權限和上面一樣）')),
    h('ol', { class: 'steps ai-steps' },
      h('li', null, '在這台電腦雙擊 Tallomi 資料夾裡的 ', h('code', null, 'enable_ai_internet.bat'), '（只要做一次；Tailscale 第一次會請你在網頁上允許 Funnel）。目前：', step1),
      h('li', null, '按「複製網址」。',
        st.remote_url ? h('div', { class: 'ai-url' }, st.remote_url.replace(/\/mcp\/.+$/, '/mcp/••••••••')) : h('div', { class: 'neg' }, '找不到這台電腦的 Tailscale 名稱（Tailscale 有開著並登入嗎？）')),
      h('li', null, '在手機的 Claude App（或 claude.ai）：設定 → 連接器 → 新增自訂連接器，貼上網址，登入方式選「不需登入（No sign-in）」。'),
      h('li', null, '開一個新對話，在「+ → 連接器」打開 tallomi，就能說「幫我記一筆午餐 120」或「看一下這個月的報表」。')),
    st.public_ok === false ? h('p', { class: 'neg', style: 'margin:0' }, `連接埠 48766 被別的程式佔用，手機的 Claude 連不進來。請關掉那個程式後重新開 Tallomi。`) : null,
    h('div', { class: 'row-inline' },
      h('button', { class: 'btn primary', type: 'button', disabled: !st.remote_url, onclick: () => aiCopy(st.remote_url, '已複製網址，貼到 Claude 的自訂連接器') }, '複製網址'),
      h('button', { class: 'btn', type: 'button', onclick: async () => { try { S.aiStatus = await aiGet('/api/ai?fresh=1'); paint(); toast('已重新檢查'); } catch (x) { fail(x); } } }, '重新檢查'),
      h('button', { class: 'btn', type: 'button', onclick: async () => {
        if (await confirmBox({ title: '換一個新網址？', message: '舊網址立刻失效。之後要把新網址重新貼到 Claude 的自訂連接器（先移除舊的）。', confirmLabel: '換新網址' }))
          await set({ new_remote: true }, '已換新網址');
      } }, '換新網址'),
      h('button', { class: 'btn danger', type: 'button', onclick: () => set({ remote: false }, '手機和網頁版 Claude 已關閉') }, '關閉')));
}

async function aiManual() {
  let r;
  try { r = await aiGet('/api/ai/claude-desktop'); } catch (x) { return fail(x); }
  const text = JSON.stringify(r.snippet, null, 2);
  const pre = h('pre', { class: 'ai-snippet' }, text);
  openDialog({ title: '手動加入 Claude 桌面版', wide: true, cancelLabel: '關閉',
    body: h('div', null,
      h('p', { style: 'margin-top:0' }, '在 Claude 桌面版的「設定 → 開發者 → 編輯設定」打開設定檔，把下面的 "tallomi" 這段放進 "mcpServers" 裡（已經有其他連線的話，加在它們旁邊），存檔後重新開啟 Claude。'),
      pre, h('p', { class: 'hint' }, `設定檔位置：${r.path}`)),
    primary: { label: '複製', run: async () => {
      try { await navigator.clipboard.writeText(text); toast('已複製'); }
      catch { const ta = h('textarea', { style: 'position:fixed;left:-9999px' }); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('已複製'); }
      return false;
    } } });
}

// ---- what waits for the person: one dialog at a time
function aiShowWaiting(e) {
  AI.open = true; AI.shown.add(e.id);
  const isSug = e.kind === 'suggestion';
  const body = isSug
    ? h('div', null,
        h('p', { style: 'margin-top:0' }, 'AI 想幫你送一則建議給 Tallomi 的開發者（送到公開的意見回饋表單）。以下是會送出的全部內容：'),
        h('pre', { class: 'ai-snippet ai-suggestion' }, `${e.tag || ''}\n${e.text || ''}`),
        h('p', { class: 'hint', style: 'margin:0' }, '不會附上你的帳本資料。不想送就按「不要」。'))
    : h('div', null,
        h('p', { style: 'margin-top:0' }, 'AI 想要修改你的帳本：'),
        h('p', { class: 'ai-proposal' }, e.summary),
        h('p', { class: 'hint', style: 'margin:0' }, '按「同意」才會寫入；寫入後也可以在「設定 → 同步 → AI 連線」復原。'));
  let decided = false;
  const dlg = openDialog({ title: isSug ? 'AI 想送出一則建議' : 'AI 想修改帳本', wide: isSug, body, cancelLabel: '不要',
    primary: { label: isSug ? '送出' : '同意', run: async () => {
      await api('POST', `/api/ai/decide/${e.id}`, { yes: true });
      decided = true;
      toast(isSug ? '建議已送出，謝謝！' : '已寫入');
      if (!isSug) await refresh();
    } } });
  dlg.addEventListener('close', async () => {
    AI.open = false;
    if (!decided) { try { await api('POST', `/api/ai/decide/${e.id}`, { yes: false }); } catch { /* already decided elsewhere */ } }
    aiLoad().then(aiRepaint);
    setTimeout(aiCheck, 300);
  });
}

async function aiCheck() {
  if (!AI.on || AI.open || aiShot() || document.hidden || document.querySelector('dialog[open], .lockscreen')) return;
  let r;
  try { r = await aiGet('/api/ai/waiting'); } catch { return; }
  const next = (r.items || []).find((e) => !AI.shown.has(e.id));
  if (next && !AI.open && !document.querySelector('dialog[open]')) aiShowWaiting(next);
}

function aiStart(on) {
  AI.on = !!on;
  clearInterval(AI.timer); AI.timer = 0;
  if (AI.on && !aiShot()) { AI.timer = setInterval(aiCheck, 4000); setTimeout(aiCheck, 500); }
}

// at start: is the connection on? (looked at again every few minutes: it can be turned on from the computer while the phone is open)
async function aiBoot() {
  if (aiShot() || (S.st && S.st.phone)) return;
  const st = await aiLoad();
  aiStart(st && st.enabled);
  setTimeout(aiBoot, 180000);
}
document.addEventListener('DOMContentLoaded', () => setTimeout(() => { if (typeof S !== 'undefined') aiBoot(); }, 2500));
