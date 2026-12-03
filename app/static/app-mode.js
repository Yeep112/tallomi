// Switching between my own book and the preview of what other people get (owner's copy only).
// The preview is a completely separate, empty book (only Cash); nothing of mine is in it and nothing from it reaches mine.
// Going back to my own book can be guarded with an account + password that only I know.
'use strict';

function appMode() { return (S.st && S.st.app_mode) || { mode: 'owner', can_switch: false }; }

// The strip above every page while the preview is open, and the small tag under the name.
function updateModeTag() {
  const m = appMode(), preview = m.mode === 'public';
  document.body.classList.toggle('preview-mode', preview);
  const brand = document.querySelector('.brand small');
  if (brand) brand.textContent = preview ? '用戶版預覽' : '個人帳本';
  let bar = document.getElementById('modebar');
  if (!preview) { if (bar) bar.remove(); return; }
  if (!bar) {
    bar = h('div', { id: 'modebar', class: 'modebar', role: 'status' });
    const main = document.querySelector('main.main');
    if (main) main.prepend(bar);
  }
  bar.replaceChildren(
    h('span', null, h('b', null, '用戶版預覽'), '　這是其他人第一次打開看到的全新帳本，和你自己的帳本完全分開。'),
    h('button', { class: 'btn sm', onclick: () => switchMode('owner') }, '回到我的帳本'));
}

// After the request went through: wait until the program is back in the other mode, then reload.
async function waitSwitched(mode) {
  const to = mode === 'public' ? '用戶版預覽' : '你的帳本';
  const note = h('p', { style: 'padding:40px;text-align:center' }, `正在切換到${to}…`);
  document.body.replaceChildren(note);
  const t0 = Date.now();
  for (;;) {
    await new Promise((r) => setTimeout(r, 700));
    try {
      const j = await (await fetch('/api/ping', { cache: 'no-store' })).json();
      if (j && j.mode === mode) { location.reload(); return; }
    } catch (e) { /* the program is restarting */ }
    if (Date.now() - t0 > 45000) {
      note.textContent = '切換花的時間比預期久。請稍等，或把 Tallomi 完全結束後再用蜂巢 T 捷徑開啟。';
      return;
    }
  }
}

async function switchMode(mode, reset = false) {
  if (mode === 'owner' && appMode().lock_set) {            // back to the real book: account + password first
    const acc = h('input', { type: 'text', autocomplete: 'off', 'aria-label': '帳號' });
    const pw = h('input', { type: 'password', autocomplete: 'off', 'aria-label': '密碼' });
    let done = false;
    const dlg = openDialog({
      title: '回到你的帳本', body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
        h('p', { class: 'muted', style: 'margin:0' }, '請輸入你設定的帳號與密碼。'),
        h('label', { class: 'field' }, h('span', null, '帳號'), acc), h('label', { class: 'field' }, h('span', null, '密碼'), pw)),
      primary: { label: '切換', run: async () => { await api('POST', '/api/app-mode', { mode, account: acc.value, password: pw.value }); done = true; } },
    });
    await new Promise((resolve) => dlg.addEventListener('close', resolve));
    if (done) waitSwitched(mode);
    return;
  }
  const ok = await confirmBox({
    title: mode === 'public' ? '切換到用戶版預覽？' : '回到你的帳本？',
    message: h('div', null,
      h('p', null, mode === 'public'
        ? '程式會重新啟動（約 5～10 秒），然後顯示一個全新的空白帳本，只有 Cash，就像其他人第一次開啟。'
        : '程式會重新啟動（約 5～10 秒），然後回到你自己的帳本。'),
      h('p', { class: 'muted' }, '兩邊的資料完全分開，切換不會動到任何一邊的紀錄。' + (reset ? '預覽裡目前的紀錄會被清空，從頭開始。' : ''))),
    confirmLabel: '切換',
    danger: !!reset,
  });
  if (!ok) return;
  try { await api('POST', '/api/app-mode', { mode, reset }); } catch (e) { fail(e); return; }
  waitSwitched(mode);
}

// Set / change / remove the account + password that guard the way back.
function ownerLockDialog() {
  const m = appMode();
  const acc = h('input', { type: 'text', autocomplete: 'off', value: m.lock_account || '', 'aria-label': '帳號' });
  const cur = m.lock_set ? h('input', { type: 'password', autocomplete: 'off', 'aria-label': '目前的密碼' }) : null;
  const pw = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': '新密碼' });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': '再輸入一次新密碼' });
  const apply = (info) => { S.st.app_mode.lock_set = info.set; S.st.app_mode.lock_account = info.account; renderRoute(); };
  openDialog({
    title: m.lock_set ? '變更切回帳本的帳號密碼' : '設定切回帳本的帳號密碼',
    body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
      h('p', { class: 'muted', style: 'margin:0' }, '設定後，從「用戶版預覽」回到你自己的帳本時要輸入。至少 6 個字的密碼；忘記時請在電腦上刪除資料夾裡的 owner_lock.json。'),
      h('label', { class: 'field' }, h('span', null, '帳號'), acc),
      cur ? h('label', { class: 'field' }, h('span', null, '目前的密碼'), cur) : null,
      h('label', { class: 'field' }, h('span', null, '新密碼'), pw), h('label', { class: 'field' }, h('span', null, '再輸入一次'), pw2)),
    primary: { label: '儲存', run: async () => {
      if (pw.value !== pw2.value) throw new Error('兩次輸入的密碼不一樣');
      apply(await api('PUT', '/api/owner-lock', { account: acc.value, password: pw.value, current_password: cur && cur.value }));
      toast('已儲存');
    } },
  });
}

function removeOwnerLockDialog() {
  const cur = h('input', { type: 'password', autocomplete: 'off', 'aria-label': '目前的密碼' });
  openDialog({
    title: '移除帳號密碼', body: h('div', { class: 'rows', style: 'padding:0;max-width:none' },
      h('p', { class: 'muted', style: 'margin:0' }, '移除後，任何人都能從用戶版預覽直接回到你的帳本。'), h('label', { class: 'field' }, h('span', null, '目前的密碼'), cur)),
    primary: { label: '移除', danger: true, run: async () => {
      const info = await api('PUT', '/api/owner-lock', { remove: true, current_password: cur.value });
      S.st.app_mode.lock_set = info.set; S.st.app_mode.lock_account = info.account; renderRoute(); toast('已移除');
    } },
  });
}

// Settings page card. Only the owner's copy has it.
function modeSection() {
  const m = appMode();
  if (!m.can_switch) return null;
  const preview = m.mode === 'public';
  return h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', null, '切換版本')),
    h('div', { class: 'rows' },
      h('p', { style: 'margin-top:0' }, preview
        ? h('span', null, h('b', null, '目前：用戶版預覽'), h('br'), h('span', { class: 'muted' }, '這是給其他人用的全新帳本，只有 Cash，沒有你的帳戶、持股或試算表連結。這裡記的資料和你的帳本完全分開，不會同步到你的帳本。'))
        : h('span', null, h('b', null, '目前：我的帳本'), h('br'), h('span', { class: 'muted' }, '想看其他人第一次打開 Tallomi 會看到什麼，可以切到「用戶版預覽」：一個全新的空白帳本，和你的帳本完全分開，隨時可以切回來。'))),
      h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' },
        preview
          ? [h('button', { class: 'btn primary', onclick: () => switchMode('owner') }, '回到我的帳本'),
             h('button', { class: 'btn danger', onclick: () => switchMode('public', true) }, '清空預覽，重新開始')]
          : h('button', { class: 'btn', onclick: () => switchMode('public') }, '切換到用戶版預覽')),
      preview ? null : h('div', { style: 'margin-top:16px' },
        h('p', { style: 'margin:0 0 8px' }, h('b', null, '切回帳本的帳號密碼：'), m.lock_set ? `已設定（帳號 ${m.lock_account}）` : '未設定',
          h('br'), h('span', { class: 'muted' }, '設定後，從預覽回到你的帳本要輸入帳號密碼，別人拿到預覽畫面也進不了你的帳本。')),
        h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' },
          h('button', { class: 'btn', onclick: ownerLockDialog }, m.lock_set ? '變更帳號密碼' : '設定帳號密碼'),
          m.lock_set ? h('button', { class: 'btn danger', onclick: removeOwnerLockDialog }, '移除') : null))));
}

// 1.76.3 — 程式位置: which program folder is running, and whether it is the owner's own copy (app/handoff.py). On the owner's computer a copy
// installed from the download page once took over the shortcut and the owner's updates never ran; this makes that visible, with the way back.
function programSection() {
  if (!S.st || S.st.remote || S.st.phone) return null;
  const box = h('div', { class: 'rows' }, h('p', { class: 'muted', style: 'margin:0' }, '讀取中…'));
  const sec = h('section', { class: 'section', id: 'program-section' }, h('div', { class: 'section-head' }, h('h2', null, '程式位置')), box);
  fetch('/api/program', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json()).then((p) => {
    const rows = [
      h('p', { style: 'margin:0' }, '正在執行：', h('code', { class: 'prog-path' }, p.folder), `（${p.version}${p.owner ? '，你自己的版本' : ''}）`),
    ];
    if (p.owner_folder) {
      rows.push(h('div', { class: 'prog-warn' },
        h('b', null, '這不是你自己的版本。'), ` 你的版本在 `, h('code', { class: 'prog-path' }, p.owner_folder),
        '，更新都裝在那裡；這一份沒有你的擁有者身分（AI 只能讀、收更新後不會自動換新）。',
        h('div', { class: 'row-inline' }, h('button', { class: 'btn primary', type: 'button', onclick: async (ev) => {
          ev.target.disabled = true;
          try {
            await api('POST', '/api/program/use-owner');
            document.body.replaceChildren(h('p', { style: 'padding:40px;font-size:18px' }, '正在改用你自己的版本…這個視窗會關掉，Tallomi 會從你的資料夾重新打開。'));
          } catch (x) { fail(x); ev.target.disabled = false; }
        } }, '改用我自己的版本'))));
    } else if (p.shortcut_elsewhere) {
      rows.push(h('p', { class: 'hint', style: 'margin:0' }, `桌面捷徑目前指向 ${p.shortcut}。下次從這裡打開 Tallomi 就會改回這一份。`));
    } else {
      rows.push(h('p', { class: 'hint', style: 'margin:0' }, '桌面捷徑、開機啟動和收更新用的都是這一份 ✓'));
    }
    const lu = programLastUpdate(p);
    if (lu) rows.push(lu);
    const bk = programBackups(p);
    if (bk) rows.push(bk);
    const st = programStale(p);
    if (st) rows.push(st);
    box.replaceChildren(...rows);
  }).catch(() => box.replaceChildren(h('p', { class: 'muted', style: 'margin:0' }, '讀不到程式位置。')));
  return sec;
}

// 1.76.4 — 上次收更新: how the last receive_update.bat run ended (tools/receive_update.py writes last-result.json), so a glance
// tells whether the update went through: version, when, and whether the tests passed.
const PROG_RESULT = {
  published: (r) => ['ok', `✓ ${r.version} 已發佈`, `測試全部通過${r.summary ? `（${r.summary}）` : ''}`],
  tests_failed: (r) => ['bad', `✗ ${r.version} 測試沒通過，沒有發佈`, `${(r.failures || []).length ? `${r.failures.length} 個測試沒過` : '有測試沒過'}${r.summary ? `（${r.summary}）` : ''}；把測試報告傳給 Claude`],
  publish_failed: (r) => ['bad', `✗ ${r.version} 發佈沒有成功`, `測試都通過了${r.summary ? `（${r.summary}）` : ''}，是推上網站時出了問題`],
  conflict: (r) => ['bad', `✗ ${r.version} 沒有套用`, `有檔案跟 Claude 拿到的不一樣：${r.detail || ''}`],
  wrong_base: (r) => ['bad', `✗ ${r.version} 沒有套用`, r.detail || '版本對不上'],
  no_ci: (r) => ['bad', `✗ ${r.version} 沒有套用`, r.detail || '沒有雲端測試通過的紀錄'],
  no_pytest: (r) => ['bad', `✗ ${r.version} 沒有發佈`, `沒辦法先測試：${r.detail || '這台電腦沒有 pytest'}`],
};
function progNewer(a, b) {
  const x = String(a).split('.').map((n) => parseInt(n, 10) || 0), y = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
function programLastUpdate(p) {
  const r = p && p.last_update;
  if (!r || !r.state) return null;
  const f = PROG_RESULT[r.state] || ((x) => ['warn', `${x.version || ''} ${x.state}`, x.detail || '']);
  const [tone, title, more] = f(r);
  let when = String(r.when || '');
  if (r.at) {
    const d = (Date.now() / 1000 - Number(r.at)) / 86400;
    when += d < 1 / 24 ? '（剛剛）' : d < 1 ? `（${Math.floor(d * 24)} 小時前）` : `（${Math.floor(d)} 天前）`;
  }
  const stale = r.state === 'published' && r.version && p.version && progNewer(r.version, p.version)      // 1.76.5: only when the published one is newer than this window
    ? h('span', { class: 'hint' }, `　目前執行的是 ${p.version}，重新開啟 Tallomi 就會換成 ${r.version}。`) : null;
  return h('div', { class: 'prog-last ' + tone, id: 'prog-last' },
    h('span', { class: 'prog-last-head' }, '上次收更新'),
    h('div', null, h('b', null, title), h('span', { class: 'muted' }, `　${when}`)),
    h('div', { class: 'hint' }, more, stale));
}

// 1.76.5 — 更新備份 (tallomi-update-backups): how much room receive_update's backups and reports take, and a button that keeps only the
// newest 5 (receive_update now does the same after every run). And old Tallomi folders next to the program that nothing uses any more.
function progMB(n) {
  const b = Number(n) || 0;
  return b >= 1073741824 ? `${(b / 1073741824).toFixed(1)} GB` : b >= 1048576 ? `${(b / 1048576).toFixed(b >= 104857600 ? 0 : 1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
}
function progOpen(path) {
  api('POST', '/api/program/open', { path }).then((r) => toast(`已開啟：${r.path}`)).catch(fail);
}
function programBackups(p) {
  const b = p && p.backups;
  if (!b || !b.exists) return null;
  const line = h('div', null, h('b', null, `更新備份：${b.backups} 個`), `，共 ${progMB(b.bytes)}`,
    b.reports ? h('span', { class: 'muted' }, `（含 ${b.reports} 份測試／發佈報告）`) : null);
  const btns = h('div', { class: 'prog-btns' });
  if (b.old > 0) {
    btns.append(h('button', { class: 'btn', id: 'prog-prune', onclick: async (e) => {
      const ok = await confirmBox({ title: '清掉舊的更新備份？',
        message: `會刪掉 ${b.old} 個比較舊的備份和報告（約 ${progMB(b.old_bytes)}）。最近 ${b.keep} 次的備份和報告、上次收更新的紀錄都會留著，還是可以還原最近的更新。`,
        confirmLabel: '清掉舊的', danger: true });
      if (!ok) return;
      e.target.disabled = true;
      try {
        const r = await api('POST', '/api/program/prune-backups', {});
        toast(r.removed ? `已清掉 ${r.removed} 個，空出 ${progMB(r.freed)}` : '沒有需要清的');
        p.backups = r.backups;
        const fresh = programBackups(p);
        e.target.closest('.prog-backups').replaceWith(fresh || h('span'));
      } catch (err) { fail(err); e.target.disabled = false; }
    } }, `清掉舊的（保留最近 ${b.keep} 次）`));
  }
  btns.append(h('button', { class: 'btn', onclick: () => progOpen(b.folder) }, '開啟資料夾'));
  return h('div', { class: 'prog-backups', id: 'prog-backups' }, line,
    h('div', { class: 'hint' }, b.old > 0 ? `其中 ${b.old} 個是比較舊的（約 ${progMB(b.old_bytes)}）。收更新時會自動只留最近 ${b.keep} 次。`
      : `收更新時會自動只留最近 ${b.keep} 次，目前沒有需要清的。`), btns);
}
const PROG_STALE = {
  site: (x) => ['舊的網站複製', '發佈現在用旁邊的 tallomi-site，這個資料夾沒有用到。'],
  program: (x) => [`另一份 Tallomi 程式${x.version ? `（${x.version}）` : ''}`, '桌面捷徑、開機啟動和收更新都不是用它，裡面的檔案不會再更新。'],
  download: (x) => [`從下載頁安裝的舊版本${x.version ? `（${x.version}）` : ''}`, '可以直接按「移除這個舊版本」：會關掉它、拿掉它的捷徑和「設定 → 應用程式」裡的項目，再刪除資料夾。你的帳本和你自己的版本都不會動。'],
};
function programStale(p) {
  const list = (p && p.stale) || [];
  if (!list.length) return null;
  return h('div', { class: 'prog-stale', id: 'prog-stale' },
    h('div', null, h('b', null, `沒在用的舊資料夾：${list.length} 個`)),
    h('div', { class: 'hint' }, 'Tallomi 不會用到它們，留著只會讓人以為還在用。確定裡面沒有你自己的東西後，可以手動刪除。'),
    ...list.map((x) => {
      const [what, why] = (PROG_STALE[x.kind] || (() => ['舊資料夾', '']))(x);
      return h('div', { class: 'prog-stale-item' },
        h('code', { class: 'prog-path' }, x.path),
        h('div', null, h('b', null, what), x.when ? h('span', { class: 'muted', style: 'white-space:nowrap' }, `　最後更動 ${x.when}`) : null),
        why ? h('div', { class: 'hint' }, why) : null,
        h('div', { class: 'prog-btns' }, h('button', { class: 'btn', onclick: () => progOpen(x.path) }, '開啟位置'),
          x.kind === 'download' ? h('button', { class: 'btn danger', id: 'prog-remove-download', onclick: (e) => progRemoveDownload(e, x) }, '移除這個舊版本') : null));
    }));
}

// 1.76.6 — the copy installed from the download page is removed right here (the server runs remove_download_copy.ps1 -Yes)
async function progRemoveDownload(e, x) {
  const ok = await confirmBox({ title: '移除從下載頁安裝的舊版本？',
    message: h('div', null,
      h('p', { style: 'margin:0 0 8px' }, '會移除：', h('code', { class: 'prog-path' }, x.path)),
      h('p', { class: 'muted', style: 'margin:0' }, '如果它正在執行會先關掉，也會拿掉它的捷徑和「設定 → 應用程式」裡的項目。你的帳本和你自己的版本都不會動，桌面捷徑會開你自己的版本。')),
    confirmLabel: '移除', danger: true });
  if (!ok) return;
  const btn = e.target;
  btn.disabled = true;
  const was = btn.textContent;
  btn.textContent = '移除中…';
  try {
    const r = await api('POST', '/api/program/remove-download', {});
    toast(r.gone ? '已移除從下載頁安裝的舊版本' : '已移除；還有幾個檔案正在使用，幾秒後會自動刪掉');
    const item = btn.closest('.prog-stale-item'), box = btn.closest('.prog-stale');
    item.remove();
    const left = box.querySelectorAll('.prog-stale-item').length;
    if (!left) box.remove();
    else box.querySelector('b').textContent = `沒在用的舊資料夾：${left} 個`;
  } catch (err) {
    fail(err);
    btn.disabled = false;
    btn.textContent = was;
  }
}
