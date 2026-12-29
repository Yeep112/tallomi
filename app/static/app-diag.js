/* Tallomi — 診斷紀錄 (1.66.0). A short note, kept on this device only, of the things that go wrong or run slowly: a script error, a page that was cut off
   while it was on the screen (a crash, or the phone running out of memory), a freeze of half a second or more, a slow start.
   It is read in 設定 → 診斷紀錄 and copied by hand if wanted. 1.79.3: a phone also sends it to its own computer (nowhere else), where receiving an
   update lists it. No amount, note or account is ever read for it:
   only the error's own text, the file and line, the page, and timings. Loaded first (not deferred) so that errors of the other files are caught too. */
'use strict';
(() => {
  const KEY = 'pw_diag', ALIVE = 'pw_alive', MAX = 80, T0 = Date.now();
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v.slice(-MAX))); } catch { /* storage full or blocked */ } };
  const clean = (t) => String(t == null ? '' : t)
    .replace(/https?:\/\/[^\/\s)]*\/?/g, '')                 // the address of the computer is dropped; the path stays (static/app.js, api/transactions)
    .replace(/(\/[^\s?)]*)\?[^\s)]*/g, '$1')                // and so is a query string: it may hold what was typed into a search box
    .replace(/\s+/g, ' ').slice(0, 240);
  let longs = 0, made = 0;
  // 1.81.124 (his log, 2026-12-29: 「你按了立即更新 ×25」 read as 25 times in one second; it is one press for each of 25 updates): a count says since when
  const times = (e) => (e.n > 1 ? ` ×${e.n}（${e.a ? `${new Date(e.a).getMonth() + 1}/${new Date(e.a).getDate()} 起` : '累計'}）` : '');
  const note = (kind, text, extra) => {
    if (made >= 200) return;                                                                   // a page stuck in an error loop does not turn the log into the thing that slows it down
    made += 1;
    const v = read(), t = clean(text);
    let hit = -1;
    const base = (x) => String(x).replace(/；之前：.*$/, '');                                   // (1.81.5: what was done before it differs every time, the thing itself does not)
    for (let i = v.length - 1; i >= 0 && i >= v.length - 12; i -= 1) if (v[i].k === kind && base(v[i].t) === base(t)) { hit = i; break; }          // the same thing again: one line with a count
    if (hit >= 0) { const e = v.splice(hit, 1)[0]; if (!e.n) e.a = e.at; e.n = (e.n || 1) + 1; e.at = Date.now(); e.t = t; v.push(e); } else v.push({ at: Date.now(), k: kind, t, ...(extra || {}) });
    write(v);
  };
  // 1.81.5 (asked: 停住前最後做了什麼): the last few things done — a tap (the button's own words, never one with digits), a page change, a question to the
  // computer (its path, digits taken out) — kept in memory only; a freeze, a slow tap, a slow page change or an error says the last of them, so the
  // note says what was happening and not only that the screen stood still. Nothing the person typed is ever in it.
  const trail = [];
  const mark = (s) => { trail.push({ at: performance.now(), s: String(s).slice(0, 40) }); if (trail.length > 6) trail.shift(); };
  window.pwTrail = mark;
  const lastDone = () => {
    if (!trail.length) return '';
    const now = performance.now(), ago = (x) => `${Math.max(0, (now - x.at) / 1000).toFixed(1)} 秒前`;
    const l = trail.slice(-3);
    return `；之前：${l.map((x) => x.s).join('→')}（最後一步${ago(l[l.length - 1])}）`;
  };
  const where = () => (location.hash.match(/^#\/([a-z-]+)/) || [])[1] || '';
  const build = () => ((document.querySelector('meta[name="pw-build"]') || {}).content || '').replace(/^__.*/, '');
  // The state of THIS window (sessionStorage: another window or tab never mixes in): on the screen, in the background, or closed.
  const alive = (state) => { try { sessionStorage.setItem(ALIVE, JSON.stringify({ s: state, at: Date.now(), v: build() })); } catch { /* ignore */ } };

  // A page that was on the screen and then simply ended (no "hidden", no "closed" before it) was cut off: a crash, or no memory left. One that went to the
  // background first is normal: the phone may throw such a page away at any time.
  try {
    const prev = JSON.parse(sessionStorage.getItem(ALIVE) || 'null');
    if (prev && prev.s === 'visible') note('cut-off', `上次在畫面上時被中斷（最後一次確認在 ${new Date(prev.at).toLocaleString('zh-TW', { hour12: false })}）：可能是閃退，或手機記憶體不足`);
  } catch { /* ignore */ }
  alive(document.visibilityState === 'visible' ? 'visible' : 'hidden');
  const beat = setInterval(() => { if (document.visibilityState === 'visible') alive('visible'); }, 5000);
  document.addEventListener('visibilitychange', () => alive(document.visibilityState === 'visible' ? 'visible' : 'hidden'));
  window.addEventListener('pagehide', () => { clearInterval(beat); alive('closed'); });

  // the phone version loads all its files as one (app-all.js): the file and line are told by the list at its top
  const spot = (file, line) => {
    if (file === 'app-all.js' && Array.isArray(window.PW_BUNDLE)) {
      let hit = null;
      for (const [name, start] of window.PW_BUNDLE) if (line >= start) hit = [name, start];
      if (hit) return `${hit[0]}:${line - hit[1] + 1}`;
    }
    return `${file}:${line}`;
  };
  window.addEventListener('error', (e) => { if (e && (e.message || e.filename)) note('error', `${e.message || '錯誤'}（${spot((e.filename || '').split('?')[0].split('/').pop(), e.lineno || 0)}）${lastDone()}`, { p: where() }); });
  window.addEventListener('unhandledrejection', (e) => { const r = e && e.reason; note('error', `未處理的失敗：${(r && r.message) || r || ''}`, { p: where() }); });
  // 1.81.30 (使用者 2026-12-15 00:32：手機上 lsGet、isPhone、S 都「找不到」): app.js had not arrived (the computer was busy running the tests of the
  // runner; the biggest file timed out over Tailscale while the small ones came), so the page had the other files but not the program itself.
  // A file that did not arrive is noted; the page then loads itself again once, and if the program is still missing says so with a button.
  const missed = [];
  window.addEventListener('error', (e) => { const t = e && e.target; if (t && t.tagName === 'SCRIPT' && t.src) missed.push(t.src.split('?')[0].split('/').pop()); }, true);
  const RELOAD = 'pw_reload_missing';
  document.addEventListener('DOMContentLoaded', () => {             // (after every deferred file ran or failed)
    const wants = [...document.scripts].some((x) => /\/(app|app-all)\.js(\?|$)/.test(x.src || ''));
    // eslint-disable-next-line no-undef
    const here = typeof lsGet === 'function' && typeof renderRoute === 'function';
    if (!wants || here) { if (here) { try { sessionStorage.removeItem(RELOAD); } catch { /* blocked */ } } return; }
    let tried = ''; try { tried = sessionStorage.getItem(RELOAD) || ''; } catch { /* blocked */ }
    note('script-missing', `程式檔沒有載到：${missed.length ? [...new Set(missed)].join('、') : 'app.js'}${tried ? '（重新載入後還是一樣）' : '（自動重新載入一次）'}`, { p: where() });
    if (!tried) { try { sessionStorage.setItem(RELOAD, '1'); } catch { /* blocked */ } setTimeout(() => location.reload(), 400); return; }
    const bar = document.createElement('div');
    bar.className = 'script-missing';
    bar.setAttribute('role', 'alert');
    bar.style.cssText = 'position:fixed;left:12px;right:12px;top:calc(12px + env(safe-area-inset-top));z-index:9999;padding:12px 14px;border-radius:14px;'
      + 'background:#7a2e2e;color:#fff;font-size:15px;line-height:1.5;box-shadow:0 6px 20px rgba(0,0,0,.3);display:flex;gap:10px;align-items:center;flex-wrap:wrap';
    const say = document.createElement('span'); say.style.flex = '1 1 200px';
    say.textContent = '程式沒有載完整（電腦可能太忙或連線斷了），帳本沒事。';
    const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = '重新載入';
    btn.style.cssText = 'min-height:40px;padding:6px 14px;border-radius:10px;border:0;background:#fff;color:#7a2e2e;font:inherit;font-weight:600';
    btn.addEventListener('click', () => { try { sessionStorage.removeItem(RELOAD); } catch { /* blocked */ } location.reload(); });
    bar.append(say, btn);
    document.body.append(bar);
  });
  let longTasks = false;
  try {
    new PerformanceObserver((list) => {
      for (const en of list.getEntries()) if (en.duration >= 600 && longs < 25) { longs += 1; note('freeze', `畫面停住 ${Math.round(en.duration)} 毫秒${lastDone()}`, { p: where() }); }
    }).observe({ type: 'longtask', buffered: false });
    longTasks = (PerformanceObserver.supportedEntryTypes || []).includes('longtask');
  } catch { /* the browser has no long-task timing */ }
  // 1.73.3 — Safari (the iPhone) has no long-task timing, so a stuck page left no trace there. A light beat every quarter second notices when
  // it came late (the page was busy and could not react) — not while the page is in the background or just coming back (paused on purpose).
  // And a tap that waited before the page could even look at it (the time from the finger to the handler) is noted with what was tapped.
  let beatAt = performance.now(), backAt = 0, freezes = 0, slowTaps = 0;
  const back = () => { beatAt = performance.now(); backAt = performance.now(); };
  document.addEventListener('visibilitychange', back);
  for (const ev of ['pageshow', 'focus', 'resume']) window.addEventListener(ev, back);           // (iPhone: back from the app switcher)
  document.addEventListener('resume', back);
  const tick = () => {
    const now = performance.now(), gap = now - beatAt;
    beatAt = now;
    // (1.76.3: up to 20 s — a longer "gap" is the phone pausing the page, e.g. the app switcher or the lock screen, which iPhone does not always announce)
    if (!longTasks && gap > 1200 && gap < 20000 && document.visibilityState === 'visible' && now - backAt > 3000 && freezes < 25) {
      freezes += 1;
      note('freeze', `畫面停住 ${(gap / 1000).toFixed(1)} 秒${window.pwBusy ? `（當時：${window.pwBusy()}）` : ''}${lastDone()}`, { p: where() });
    }
    setTimeout(tick, 250);
  };
  setTimeout(tick, 250);
  // what was tapped, without reading anything the person wrote: a button's own words (only if they hold no digits, so never an amount), else its kind
  const label = (t) => {
    const btn = t && t.closest ? t.closest('button, a, [role=button]') : null;
    if (btn) {
      const w = String(btn.getAttribute('aria-label') || btn.textContent || '').replace(/\s+/g, ' ').trim();
      return w && w.length <= 12 && !/\d/.test(w) ? w : '按鈕';
    }
    const el = t && t.nodeType === 1 ? t : (t && t.parentElement) || null;
    return el ? `${el.tagName.toLowerCase()}${el.classList && el.classList[0] ? '.' + el.classList[0] : ''}` : '?';
  };
  document.addEventListener('click', (e) => {
    if (e.isTrusted) mark(`點「${label(e.target)}」`);
    const waited = performance.now() - (e.timeStamp || performance.now());
    if (e.isTrusted && waited > 800 && waited < 60000 && performance.now() - backAt > 1500 && slowTaps < 25) {
      slowTaps += 1;
      note('slow-tap', `點「${label(e.target)}」等了 ${(waited / 1000).toFixed(1)} 秒才有反應${window.pwBusy ? `（當時：${window.pwBusy()}）` : ''}${lastDone()}`, { p: where() });
    }
  }, true);

  // 1.79.7 換頁: how long a page change took until the new page was on screen, and the longest the screen stood still meanwhile (a page
  // change slower than 0.7 s, or one with a stop over 0.3 s, is noted, with whether an avatar video was playing), so the effect of the
  // avatar videos on changing pages can be read from the notes the phone sends
  let navRun = 0;
  window.addEventListener('hashchange', () => {
    const run = ++navRun, t0 = performance.now(), route = where();
    mark(`換到「${route || '?'}」頁`);
    let last = t0, gap = 0, netMs = 0, netMax = 0, skel = false;   // 1.80.1: how long it waited for the computer, how many questions at most, and
    // whether the page had to be made from scratch (grey blocks) rather than drawn at once from what the phone kept
    const watch = (now) => {
      const w = (typeof S === 'object' && S && S.netWaiting) || 0;
      if (w) { netMs += now - last; netMax = Math.max(netMax, w); }
      const v = document.getElementById('view');
      if (v && v.querySelector(':scope > .skeleton')) skel = true;
    };
    const shown = () => { const v = document.getElementById('view'), a = document.querySelector('.nav a[aria-current]');
      return v && v.firstElementChild && !v.querySelector(':scope > .skeleton') && !v.classList.contains('loading') && (!a || a.dataset.route === route); };
    const tick = (now) => {
      if (run !== navRun || document.visibilityState !== 'visible') return;
      watch(now);
      gap = Math.max(gap, now - last); last = now;
      if (!shown() && now - t0 < 10000) { requestAnimationFrame(tick); return; }
      // a few frames more: the stop right after the page is put in (a video starting) belongs to the change too
      let more = 6;
      const after = (n2) => {
        if (run !== navRun) return;
        gap = Math.max(gap, n2 - last); last = n2;
        if ((more -= 1) > 0) { requestAnimationFrame(after); return; }
        const took = last - t0, vid = [...document.querySelectorAll('video.skin-avatar')].some((x) => !x.paused);
        if (took > 700 + 6 * 17 || gap > 300) {
          const why = [netMs > 100 ? `等電腦 ${(netMs / 1000).toFixed(1)} 秒、最多 ${netMax} 個問題沒回來` : '沒有在等電腦',
            skel ? '這頁沒有存好的畫面，從頭做' : '', vid ? '頭像影片播放中' : ''].filter(Boolean).join('、');
          note('slow-nav', `換頁到這頁用了 ${(took / 1000).toFixed(1)} 秒${took >= 10000 ? '以上' : ''}${gap > 300 ? `，畫面最久停住 ${(gap / 1000).toFixed(1)} 秒` : ''}（${why}）`, { p: route });
        }
      };
      requestAnimationFrame(after);
    };
    requestAnimationFrame(tick);
  });

  // 1.79.3: a phone sends its notes to the computer it uses (only to that computer: freezes, slow starts, cut-offs, errors, with their page
  // and timings; never an amount, a note or a name), quietly, now and then; receive_update lists them, so no screenshot is needed.
  const SENT = 'pw_diag_sent', BOOT_SENT = 'pw_boot_sent';
  const send = () => {
    try {
      if (window.PW_PHONE || document.visibilityState !== 'visible' || navigator.onLine === false) return;
      if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;                // the computer's own window: nothing to send
      if (typeof LOC === 'object' && LOC && LOC.mode && LOC.mode !== 'pc') return;               // working from the phone's copy: the computer is away
      const after = Number(localStorage.getItem(SENT)) || 0;
      const fresh = read().filter((e) => e && e.at > after && ['freeze', 'slow-start', 'cut-off', 'error', 'jank', 'slow-tap', 'slow-nav', 'layout'].includes(e.k));
      // 1.81.56 (使用者 2026-12-18：開啟時間也送到電腦): the starts not sent yet (also those made while the computer was away), sent with the notes
      const bootAfter = Number(localStorage.getItem(BOOT_SENT)) || 0, boots = bootRead().filter((x) => x.at > bootAfter && Date.now() - x.at > 60000);     // (a minute old: its 程式好 is in)
      if (!fresh.length && !boots.length) return;
      fetch('/api/diag', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Pennyworth': '1' }, priority: 'low',
        body: JSON.stringify({ ua: navigator.userAgent.slice(0, 160), notes: fresh.slice(-100), boots: boots.slice(-40) }) })
        .then((r) => {
          if (!r.ok) return;
          if (fresh.length) localStorage.setItem(SENT, String(Math.max(...fresh.map((e) => e.at))));
          if (boots.length) localStorage.setItem(BOOT_SENT, String(Math.max(...boots.map((x) => x.at))));
        }).catch(() => {});
    } catch { /* next time */ }
  };
  setTimeout(send, 20000);
  setInterval(send, 180000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(send, 15000); });

  // 1.81.55 (使用者 2026-12-18：先在診斷紀錄量開啟的每個階段): every start of the app on this device — where it ran (用戶版／電腦沒開／連到電腦／電腦),
  // when the page arrived, when the first page was drawn (and whether from the answers kept last time), and on a phone when its own program was
  // ready with each of its steps (the worker's laps: 等前一個視窗, Pyodide, 套件與帳本, 程式檔, 解壓, 載入程式, 建立) — the last 15, this device only.
  const BOOT = 'pw_boot_runs', BOOT_MAX = 15;
  const bootRead = () => { try { const v = JSON.parse(localStorage.getItem(BOOT) || '[]'); return Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []; } catch { return []; } };
  const bootRun = (rec, more) => {
    try {
      const v = bootRead();
      if (more) { const last = v[v.length - 1]; if (!last || Date.now() - last.at > 180000) return; Object.assign(last, rec); }
      else v.push({ at: Date.now(), ...rec });
      localStorage.setItem(BOOT, JSON.stringify(v.slice(-BOOT_MAX)));
    } catch { /* storage full or blocked */ }
  };
  const s1 = (ms) => (ms == null ? '—' : `${(Math.max(0, ms) / 1000).toFixed(1)}`);
  const W_STEPS = [['lock', '等前一個視窗'], ['pyodide', 'Pyodide'], ['pkgs', '套件與帳本'], ['files', '程式檔'], ['app', '啟動程式'], ['done', '整理']];
  const bootLine = (x) => {
    const parts = [`${new Date(x.at).toLocaleString('zh-TW', { hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}　${x.kind || ''}`];
    parts.push(`網頁 ${s1(x.html)}`, `看到畫面 ${s1(x.first)} 秒${x.stale ? '（先用上次的畫面）' : ''}`);
    if (x.b) parts.push(`程式 ${x.b}${x.pcb && x.pcb !== x.b ? `（電腦已經是 ${x.pcb}${x.ver ? `・${x.ver}` : ''}，要換版）` : ''}`);      // 1.81.68: which build this start ran
    if (x.engine != null) parts.push(`程式好 ${s1(x.engine)} 秒`);
    const w = x.w;
    if (w && typeof w === 'object') {
      let prev = 0; const seg = [];
      W_STEPS.forEach(([k, name]) => { if (typeof w[k] === 'number') { const d = w[k] - prev; prev = w[k]; if (d >= 50 || k === 'pyodide' || k === 'app') seg.push(`${name} ${s1(d)}`); } });
      const inner = ['unzip', 'import', 'create'].filter((k) => typeof w[k] === 'number').map((k) => `${{ unzip: '解壓', import: '載入', create: '建立' }[k]} ${s1(w[k])}`);
      if (seg.length) parts.push(`（${seg.join('・')}${inner.length ? `；啟動程式裡：${inner.join('・')}` : ''}${w.mb ? `；讀了 ${w.mb} MB${w.bundle ? '、預先編譯' : ''}` : ''}）`);
    }
    return parts.join('　');
  };
  const bootText = (n) => { const v = bootRead().slice(-(n || BOOT_MAX)).reverse(); return v.length ? ['開啟時間（最近的在上面，秒）：', ...v.map(bootLine)] : []; };

  window.pwDiag = { times,
    send,
    read, note, bootRun, bootRead, bootLine, bootText,
    // 1.81.49: drop = only the notes it says yes to (one kind); none = everything
    clear(drop) {
      try {
        if (!drop) { localStorage.removeItem(KEY); return; }
        localStorage.setItem(KEY, JSON.stringify(read().filter((e) => !(e && drop(e)))));
      } catch { /* ignore */ }
    },
    start(ms, why) { if (ms > 3500) note('slow-start', `開啟到看見畫面用了 ${(ms / 1000).toFixed(1)} 秒${why ? `（${why}）` : ''}`); },       // called by app.js once the first page is drawn; 1.72.1: with where the time went
    // 1.81.47 (使用者 2026-12-17：診斷紀錄舊的很多行，只看最近 3 天): days = only what happened in the last N days (copied the same way)
    text(days, keep) {
      const v = (days ? read().filter((e) => e && e.at > Date.now() - days * 864e5) : read()).filter((e) => e && (!keep || keep(e))), ua = navigator.userAgent.replace(/\s+/g, ' ').slice(0, 160);
      // 1.81.48: in the safe area, the colour given to the window behind the status bar (to compare with what the phone shows)
      const tb = document.documentElement.getAttribute('data-ios-fit') === 'safe' && window.pwTopBar ? `　頂端 ${window.pwTopBar.colour}（${window.pwTopBar.from}${window.pwTopBar.words ? '、' + window.pwTopBar.words : ''}）` : '';
      // 1.81.70 (使用者 2026-12-22：選單在 App 重開後又變深色): what the look and the program files are made of — the style file's version (?v=),
      // whether it has the anime bar's colour, the bar's colour now, and the service worker (its version, files of another version it gave out)
      let lk = '';
      try {
        const de = document.documentElement, css = [...document.styleSheets].find((x) => /skin\.css/.test(x.href || '')), side = document.querySelector('.side');
        const rgbOf = (c) => { const o = typeof barColour === 'function' && barColour(c); return o ? `rgb(${Math.round(o.r)}, ${Math.round(o.g)}, ${Math.round(o.b)})` : c; };
        const v = css ? ((css.href.match(/[?&]v=([^&]+)/) || [])[1] || '-').slice(0, 6) : '沒有';
        const sw = window.pwSwInfo, swt = !sw ? '還沒問' : sw.none ? '沒回答（1.81.70 以前的）' : `${sw.version}・${String(sw.build || '').slice(0, 6)}${sw.old && sw.old.length ? `・給了舊版本的 ${sw.old.length} 個檔` : ''}`;
        lk = `\n外觀 ${de.dataset.skin || '-'}・按鈕質感 ${de.dataset.gloss || '無'}・背景圖 ${de.dataset.art || '-'}・skin.css ${v}・動漫風選單規則 ${typeof barRuleKept === 'function' ? barRuleKept() : '?（舊的 app.js）'}${side ? `・選單底色 ${rgbOf(getComputedStyle(side).backgroundColor)}${side.dataset.barFix ? '（自動改過）' : ''}・選單位置 ${(() => { const c = getComputedStyle(side), r = side.getBoundingClientRect(); return c.display === 'none' ? '沒有顯示' : `${Math.round(r.top)}～${Math.round(r.bottom)}／頁面高 ${innerHeight}${c.visibility === 'hidden' ? '（藏起來）' : ''}`; })()}` : ''}・service worker ${swt}`;
      } catch { lk = ''; }
      return [`Tallomi ${build()}　${new Date().toLocaleString('zh-TW', { hour12: false })}${tb}${lk}`, ua, ...v.map((e) => `${new Date(e.at).toLocaleString('zh-TW', { hour12: false })}　${e.k}${e.p ? '@' + e.p : ''}${times(e)}　${e.t}`),
        ...(keep ? [] : bootText(8))].join('\n');              // (1.81.55: the last starts, so a copy of the log carries them)
    },
  };
  void T0;
})();

// The settings section. (Only functions here: the page builders live in app.js, which loads after this file.)
function diagSection() {
  const KIND = { 'copy-start': '離線啟動', error: '錯誤', 'cut-off': '被中斷', freeze: '停住', 'slow-start': '慢啟動', 'remote-late': '更新慢', jank: '卡頓', 'slow-tap': '點了沒反應', 'slow-nav': '換頁慢', layout: '排版', 'cut-answer': '回答不完整', 'script-missing': '程式沒載到', update: '換版', web: '連不上網站' };
  // 1.81.48 (使用者 2026-12-17：診斷紀錄加一個只看某一類的篩選): 全部／排版／錯誤／同步／慢 (pw_diag_kind, this device); 複製 copies what is shown
  const GROUPS = [['', '全部'], ['layout', '排版'], ['error', '錯誤'], ['sync', '同步'], ['slow', '慢']];
  const GROUP_OF = { layout: 'layout', 'copy-start': 'sync', error: 'error', 'cut-off': 'error', 'script-missing': 'error', web: 'error', 'remote-late': 'sync', 'cut-answer': 'sync', update: 'sync',
    freeze: 'slow', jank: 'slow', 'slow-start': 'slow', 'slow-tap': 'slow', 'slow-nav': 'slow' };
  const DIAG_KIND = 'pw_diag_kind';
  const kind = () => { const k = lsGet(DIAG_KIND) || ''; return GROUPS.some(([g]) => g === k) ? k : ''; };
  const inKind = (e) => !kind() || GROUP_OF[e.k] === kind();
  const list = h('div', { class: 'rows' });
  // 1.81.47: 最近 3 天 (the default) or 全部; a long line shows its first part and opens with a tap on the row (and closes the same way)
  const DIAG_DAYS = 'pw_diag_days';
  const days = () => (lsGet(DIAG_DAYS) === 'all' ? 0 : 3);
  const paint = () => {
    const allV = window.pwDiag.read().slice().reverse();
    const recent = days() ? allV.filter((e) => e && e.at > Date.now() - days() * 864e5) : allV;
    const v = recent.filter(inKind);
    const count = (g) => recent.filter((e) => !g || GROUP_OF[e.k] === g).length;
    // 1.81.68 (使用者 2026-12-21 20:42「手機看不到版本？」): which version this screen runs, and the computer's; a phone left on an older one
    // says so, with a button that takes the computer's at once
    const myB = typeof PW_BUILD === 'string' && !PW_BUILD.startsWith('__') ? PW_BUILD : '', pcB = S.pcBuild || '';
    const pcV = (S.st && S.st.version) || '', myV = (typeof PW_VERSION === 'string' && PW_VERSION) || (S.st && !S.st.remote ? pcV : '');
    const behind = !!(S.st && S.st.remote && myB && pcB && myB !== pcB);
    const verBox = h('div', { class: 'diag-ver' + (behind ? ' behind' : ''), 'data-behind': behind ? '1' : '0' },
      h('div', null, h('span', { class: 'muted' }, '這個畫面：'), h('b', null, myV ? `Tallomi ${myV}` : '—'), myB ? h('small', { class: 'muted' }, `（程式 ${myB.slice(0, 6)}）`) : null),
      S.st && S.st.remote ? h('div', null, h('span', { class: 'muted' }, '電腦：'), h('b', null, pcV ? `Tallomi ${pcV}` : '—'), pcB ? h('small', { class: 'muted' }, `（程式 ${pcB.slice(0, 6)}）`) : null) : null,
      behind ? h('p', { class: 'diag-ver-warn' }, '這支手機還在用舊的畫面。') : null,
      behind && typeof hardUpdate === 'function' ? h('button', { class: 'btn primary sm', type: 'button', name: 'diag-take-pc', onclick: () => hardUpdate('你按了「換成電腦的版本」') }, '換成電腦的版本') : null);
    list.replaceChildren(
      verBox,
      h('div', { class: 'seg diag-days', role: 'group', 'aria-label': '診斷紀錄的範圍' }, [[3, '最近 3 天'], [0, '全部']].map(([d, l]) => h('button', { type: 'button', 'aria-pressed': String(days() === d),
        onclick: () => { lsSet(DIAG_DAYS, d ? '' : 'all'); paint(); } }, d ? l : `${l}（${allV.length}）`))),
      h('div', { class: 'seg diag-kinds', role: 'group', 'aria-label': '診斷紀錄的類別' }, GROUPS.map(([g, l]) => h('button', { type: 'button', 'aria-pressed': String(kind() === g), 'data-kind': g,
        onclick: () => { lsSet(DIAG_KIND, g); paint(); } }, `${l}${count(g) ? ` ${count(g)}` : ''}`))),
      h('p', { class: 'hint', style: 'margin:0' }, '程式遇到錯誤、畫面被中斷（閃退或記憶體不足）、停住超過半秒，或開啟太慢時，會在這支裝置上留一行記錄，方便找出原因。只存在這支裝置上、不會傳出去；只記錄錯誤訊息、發生的頁面和時間，不會主動記金額或備註。'),
      v.length ? h('ul', { class: 'diag-list' }, v.slice(0, 40).map((e) => h('li', { class: e.t && e.t.length > 70 ? 'diag-long' : null, onclick: (ev) => { const li = ev.currentTarget; if (li.classList.contains('diag-long')) li.classList.toggle('open'); } },
        h('span', { class: 'diag-when' }, new Date(e.at).toLocaleString('zh-TW', { hour12: false, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })),
        h('b', { class: 'diag-kind ' + e.k }, KIND[e.k] || e.k), e.p ? h('span', { class: 'muted' }, ` ${e.p}`) : null, e.n > 1 ? h('span', { class: 'muted' }, pwDiag.times(e)) : null, h('span', null, `　${e.t}`))))
        : h('p', { class: 'muted', style: 'margin:0' }, kind() && recent.length ? `這段時間沒有「${GROUPS.find(([g]) => g === kind())[1]}」的紀錄（其他類別 ${recent.length} 筆）。`
          : days() && allV.length ? `最近 ${days()} 天沒有紀錄（更早的 ${allV.length} 筆在「全部」）。` : '目前沒有紀錄，一切正常。'),
      h('div', { class: 'row-inline' },
        h('button', { class: 'btn', type: 'button', disabled: !v.length, onclick: async () => { try { await navigator.clipboard.writeText(window.pwDiag.text(days(), kind() ? (e) => GROUP_OF[e.k] === kind() : null)); toast(`已複製${days() ? `最近 ${days()} 天的` : ''}${kind() ? `「${GROUPS.find(([g]) => g === kind())[1]}」` : ''}診斷紀錄`); } catch { toast('這個瀏覽器不讓程式複製，請手動選取文字', true); } } }, '複製'),
        h('button', { class: 'btn ghost', type: 'button', disabled: !v.length, onclick: () => {
          // 1.81.49 (使用者 2026-12-17：「清除」只清目前這一類): with a kind chosen only that kind goes (every day of it, not only those shown)
          const g = kind(), name = g ? GROUPS.find(([x]) => x === g)[1] : '';
          window.pwDiag.clear(g ? (e) => GROUP_OF[e.k] === g : null); paint(); toast(g ? `已清除「${name}」的診斷紀錄` : '已清除診斷紀錄');
        } }, kind() ? `清除「${GROUPS.find(([g]) => g === kind())[1]}」` : '清除')));
  };
  paint();
  const chart = tempChart();
  // 1.81.46 (使用者 2026-12-16 22:59：上次排版檢查不用等收更新也看得到): the computer's last 真帳本排版檢查 (pages, widths and kinds of element
  // only); kept on this device, so a phone away from the computer shows what it said last (and when); nothing at all on the 用戶版
  const lay = h('p', { class: 'hint lay-audit', style: 'margin:0', hidden: true });
  const layText = (r) => {
    if (!r || !r.state || r.state === 'none') return '';
    const head = `上次排版檢查：${r.when || '-'}（${r.version || ''}）`;
    if (r.state === 'clean') return `${head}，沒有發現問題`;
    if (r.state === 'found') return `${head}，${r.count} 個地方要看：` + r.problems.map((x) => `${x.page} ${x.width}${x.touch ? '（觸控）' : ''} ${x.what}`).join('；');
    return `${head}，沒有跑（${r.why || ''}）`;
  };
  const LAY_KEPT = 'pw_layout_audit';
  const layShow = (r) => { const t = layText(r); lay.textContent = t; lay.hidden = !t; };
  try { layShow(JSON.parse(lsGet(LAY_KEPT) || 'null')); } catch { /* nothing kept */ }
  const layLoad = () => { if (window.PW_PHONE) return; api('GET', '/api/layout-audit').then((r) => { lsSet(LAY_KEPT, JSON.stringify(r)); layShow(r); }).catch(() => {}); };
  // 1.81.49 (使用者 2026-12-17：每週慢 4 倍的結果在設定 → 關於也看得到): the runner's weekly run (every screen test on a CPU slowed 4×)
  // leaves its report next to the update backups; the computer answers /api/slow-check; kept on this device like the line above
  const slow = h('p', { class: 'hint slow-check', style: 'margin:0', hidden: true });
  const slowText = (r) => {
    if (!r || !r.state) return '';
    if (r.state === 'none') return '上次慢 4 倍檢查：還沒有跑過（你電腦上的 runner 每週日清晨跑一次）';
    const short = (t) => String(t).split(' - ')[0].replace(/^tests\//, '');
    const head = `上次慢 ${r.rate || 4} 倍檢查：${r.when || '-'}，${r.files || 0} 個畫面測試檔`;
    return r.state === 'clean' ? `${head}，全部通過` : `${head}，${r.count || '有'} 個沒過：${(r.failed || []).map(short).join('、')}${r.count > (r.failed || []).length ? '…' : ''}`;
  };
  const SLOW_KEPT = 'pw_slow_check';
  // 1.81.80 (使用者 2026-12-23 00:19 錄影後): the tests that failed are folded — one short line 「N 個沒過」; tapping anywhere on the line opens
  // the names (one a line) and tapping it again closes them. (The names, 檔名::測試名, are long words: they made the whole page wide in 1.81.78.)
  const slowShow = (r) => {
    const t = slowText(r), bad = !!(r && r.state === 'failed');
    slow.hidden = !t; slow.classList.toggle('slow-bad', bad); slow.replaceChildren();
    if (!bad) { slow.textContent = t; return; }
    const cut = t.indexOf('：', t.indexOf('個沒過')), names = (r.failed || []).map((x) => String(x).split(' - ')[0].replace(/^tests\//, ''));
    const list = h('span', { class: 'slow-names', hidden: true }, names.map((n) => h('span', { class: 'slow-name' }, n)).concat(r.count > names.length ? [h('span', { class: 'slow-name' }, '…')] : []));
    const row = h('button', { type: 'button', class: 'slow-row', 'aria-expanded': 'false', title: '點一下列出沒過的測試；再點一下收起',
      onclick: () => { const open = list.hidden; list.hidden = !open; row.setAttribute('aria-expanded', String(open)); } },
      h('span', { class: 'slow-tri', 'aria-hidden': 'true' }), cut > 0 ? t.slice(0, cut) : t);
    slow.append(row, list);
  };
  try { slowShow(JSON.parse(lsGet(SLOW_KEPT) || 'null')); } catch { /* nothing kept */ }
  const slowLoad = () => { if (window.PW_PHONE) return; api('GET', '/api/slow-check').then((r) => { lsSet(SLOW_KEPT, JSON.stringify(r)); slowShow(r); }).catch(() => {}); };
  // 1.81.52 (使用者 2026-12-17：設定 → 關於顯示最近幾次完整測試花了多久、用了幾個核心): 收更新 and the idle 先測試 keep how long each whole run took
  // (tools/receive_update.py keep_history, beside the update backups); the computer answers /api/test-history; kept on this device
  const runs = h('div', { class: 'hint test-runs', hidden: true });
  const mins = (x) => (x >= 45 ? `${Math.max(1, Math.round(x / 60))} 分鐘` : '不到 1 分鐘');
  const runsShow = (r) => {
    const list = (r && r.runs) || [];
    runs.hidden = !list.length;
    if (!list.length) return;
    const one = list.find((x) => x.workers === 1), many = list.find((x) => x.workers > 1);
    const fast = one && many && many.secs > 0 && one.secs / many.secs >= 1.3 ? `（同時跑比一次一個快約 ${Math.round(one.secs / many.secs * 10) / 10} 倍）` : '';
    runs.replaceChildren(h('div', null, `最近幾次完整測試${fast}：`), h('ul', { class: 'test-runs-list' }, list.slice(0, 5).map((x) => h('li', null,
      `${x.when ? x.when.slice(5).replace('-', '/') + '　' : ''}${x.version}　${x.by}　${x.workers > 1 ? `${x.workers} 個核心` : '一次一個'}　${mins(x.secs)}`))));
  };
  const RUNS_KEPT = 'pw_test_runs';
  try { runsShow(JSON.parse(lsGet(RUNS_KEPT) || 'null')); } catch { /* nothing kept */ }
  const runsLoad = () => { if (window.PW_PHONE) return; api('GET', '/api/test-history').then((r) => { lsSet(RUNS_KEPT, JSON.stringify(r)); runsShow(r); }).catch(() => {}); };
  // 1.81.52: the phone bar's recoveries of the last 7 days, and whether sliding now starts only from its upper part
  const navN = typeof navDrops === 'function' ? navDrops().length : 0;
  const navLine = navN ? h('p', { class: 'hint nav-drops', style: 'margin:0' }, `下方選單最近 7 天自動恢復 ${navN} 次${typeof navCareful === 'function' && navCareful() ? '：已把「按住滑動選頁」的起點避開選單下緣（靠近底部橫線那一半只當點一下）' : `（${NAV_CAREFUL_AT} 次以上會把按住滑動的起點避開選單下緣）`}`) : null;
  // 1.81.55 開啟時間: the last starts on this device, with the median of each part (the slow part of a start is what gets fixed first)
  const bootBox = (() => {
    const v = (window.pwDiag && pwDiag.bootRead) ? pwDiag.bootRead() : [];
    if (!v.length) return null;
    const med = (xs) => { const a = xs.filter((x) => typeof x === 'number').sort((p, q) => p - q); return a.length ? a[Math.floor((a.length - 1) / 2)] : null; };
    const kinds = [...new Set(v.map((x) => x.kind))];
    const sums = kinds.map((k) => { const mine = v.filter((x) => x.kind === k), f = med(mine.map((x) => x.first)), e = med(mine.map((x) => x.engine));
      return `${k}：看到畫面中位數 ${(f / 1000).toFixed(1)} 秒${e != null ? `、程式好 ${(e / 1000).toFixed(1)} 秒` : ''}（${mine.length} 次）`; });
    return h('details', { class: 'boot-times hint' }, h('summary', null, `開啟時間（最近 ${v.length} 次）`),
      h('p', { style: 'margin:4px 0' }, sums.join('；')),
      h('ul', { class: 'boot-list' }, v.slice().reverse().slice(0, 10).map((x) => h('li', null, pwDiag.bootLine(x)))));
  })();
  // 1.81.81 (使用者 2026-12-23 02:04): what is for whoever develops the program — the layout check, the slow check, the full test runs, the
  // start times, the cleared temporary files — sits in one fold under the notes, shut until it is opened (remembered on this device)
  const dev = h('details', { class: 'dev-info', open: lsGet('pw_dev_info') === '1', ontoggle: () => lsSet('pw_dev_info', dev.open ? '1' : '0') },
    h('summary', null, '開發資訊（排版檢查、慢 4 倍、完整測試、開啟時間、暫存）'), lay, navLine, slow, runs, bootBox, chart);
  const sec = h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', null, '診斷紀錄')), list, dev);
  sec.onShown = () => { if (chart.load) chart.load(); layLoad(); slowLoad(); runsLoad(); };
  return sec;
}

// 1.80.4 設定 → 資料 → 暫存資料（清理暫存）: Tallomi's own leftovers in this computer's temporary folder (test runs, the window's old browser
// profiles, old update folders). 清理暫存 looks first (how many, how big), then clears and says how many went, how many were in use and
// left for next time, and the running total. The same rules as receiving an update (app/tempclean.py). The phone's own version has no
// such folder: there the button says so; a phone connected to the computer clears the computer's.
// read 上次清理 / the running total each time a section is shown; one question at a time (shown again meanwhile: asked once more after)
function tempAsk(done, failed, may = () => true) {
  let busy = false, again = false;
  const ask = () => {
    if (!may()) return;
    if (busy) { again = true; return; }
    busy = true;
    api('GET', '/api/temp/total').then((t) => { lsSet(TEMP_KEPT, JSON.stringify({ at: Date.now(), t })); done(t, 0); },
      (e) => { const k = tempKept(); if (k) done(k.t, k.at); else failed(e); })                 // 1.80.6: away from the computer: what it said last time
      .finally(() => { busy = false; if (again) { again = false; ask(); } });
  };
  return ask;
}
// 1.80.6: the computer's answer is kept on this device, so a phone shows 上次清理 and the chart with no connection (saying when it was)
const TEMP_KEPT = 'pw_temp_total';
function tempKept() { try { const v = JSON.parse(lsGet(TEMP_KEPT) || 'null'); return v && v.t && v.at ? v : null; } catch { return null; } }
const tempKeptNote = (at) => (at ? `（電腦現在連不上，這是 ${new Date(at).toLocaleString('zh-TW', { hour12: false, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 從電腦拿到的）` : '');
const TEMP_OLD_DAYS = 30;
const tempAgeDays = (when) => { const t = Date.parse(String(when || '').replace(' ', 'T')); return Number.isFinite(t) ? (Date.now() - t) / 86400000 : 0; };
const tempMB = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b >= 1e5 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);
// 1.80.5: 「上次清理」 under the button, without looking through the folder (the computer keeps it next to the update backups)
const tempLastText = (last) => (last ? `上次清理：${last.when}（${last.how}），${last.n ? `清掉 ${last.n} 個、空出 ${last.size || tempMB(last.bytes)}` : '沒有要清的'}`
  + (tempAgeDays(last.when) > TEMP_OLD_DAYS ? `。已經超過 ${Math.floor(tempAgeDays(last.when))} 天，可以清一次。` : '') : '還沒有清理過。');
function tempSection() {
  const out = h('div', { class: 'temp-out', role: 'status', 'aria-live': 'polite' });
  const lastEl = h('p', { class: 'hint temp-last', style: 'margin:0' });
  const line = (r) => (r.total && r.total.count ? `到目前總共清掉 ${r.total.count} 個、${r.total.size}（從 ${r.total.since} 起，${r.total.times} 次）` : '');
  const showLast = (t, keptAt) => {
    lastEl.textContent = t ? tempLastText(t.last) + tempKeptNote(keptAt) : '';
    lastEl.classList.toggle('temp-old', !!(t && t.last && tempAgeDays(t.last.when) > TEMP_OLD_DAYS));      // 1.80.6: over a month: a reminder colour
  };
  const load = tempAsk((t, keptAt) => showLast(t, keptAt), () => { lastEl.textContent = ''; },
    () => { if (S.st && S.st.phone) { lastEl.textContent = '手機版沒有電腦的暫存資料夾；手機連到電腦時可以清電腦的。'; return false; } return true; });
  const btn = h('button', { type: 'button', class: 'btn', id: 'temp-clean' }, '清理暫存');
  btn.onclick = async () => {
    if (S.st && S.st.phone) { out.textContent = '這是電腦上的暫存資料夾：手機連到電腦時再按。'; return; }
    btn.disabled = true; out.textContent = '查看中…';
    try {
      const s = await api('GET', '/api/temp');
      if (!s.found) {
        const r = await api('POST', '/api/temp/clean');                       // (nothing to remove, but it is still 「上次清理」)
        showLast(r.total, 0);
        out.replaceChildren(h('span', null, '找到 0 個，沒有要清的。'), h('br'), h('span', { class: 'hint' }, line(r))); return;
      }
      const kinds = Object.entries(s.kinds).map(([k, n]) => `${k} ${n} 個`).join('、');
      const ok = await confirmBox({ title: '清理暫存', message: `找到 ${s.found} 個暫存資料夾（${kinds}），共 ${s.size}。都是 Tallomi 自己留下的，刪掉不影響帳本和備份；正在用的會跳過。要清掉嗎？`, confirmLabel: '清掉' });
      if (!ok) { out.textContent = `找到 ${s.found} 個（${s.size}），這次沒有清。`; return; }
      out.textContent = '清理中…';
      const r = await api('POST', '/api/temp/clean');
      showLast(r.total, 0);
      out.replaceChildren(h('b', null, `找到 ${r.found} 個，刪了 ${r.removed} 個，空出 ${r.size}`),
        r.skipped ? h('span', null, `；${r.skipped} 個正在使用，下次再清`) : null, h('br'),
        h('span', { class: 'hint' }, [r.kinds_text, line(r)].filter(Boolean).join('　')));
    } catch (e) { out.textContent = `沒有清成：${e.message || e}`; } finally { btn.disabled = false; }
  };
  const sec = h('section', { class: 'section', id: 'temp-section' }, h('div', { class: 'section-head' }, h('h2', null, '暫存資料')),
    h('div', { class: 'rows' },
      h('p', { class: 'hint', style: 'margin:0' }, '測試、視窗和更新留在電腦暫存資料夾的東西。收更新時會自動清；這裡可以隨時清一次，先看找到幾個再決定。'),
      h('div', { class: 'row-inline' }, btn), lastEl, out));
  sec.onShown = load;
  return sec;
}

// 1.80.5 設定 → 診斷紀錄: a small chart of how much each clearing removed (receiving an update and 清理暫存), the newest 20; a tap on a bar
// says when, which and how much. Only the computer has these (the phone's own version says nothing here).
function tempChart() {
  const box = h('div', { class: 'temp-chart-box', id: 'temp-chart' });
  if (S.st && S.st.phone) return box;
  box.load = tempAsk((t, keptAt) => {
    const hist = (t.history || []).slice(-20);
    const head = h('h3', { class: 'diag-sub' }, '每次清掉的暫存');
    if (!hist.length) { box.replaceChildren(head, h('p', { class: 'hint', style: 'margin:0' }, '收更新或按「清理暫存」清掉東西後，這裡會畫出每次清了多少。')); return; }
    const max = Math.max(1, ...hist.map((x) => x.bytes));
    const say = h('p', { class: 'hint temp-chart-say', style: 'margin:0' }, `最近 ${hist.length} 次，最多一次 ${tempMB(max)}；累計 ${t.count} 個、${t.size}（從 ${t.since} 起）。點長條看那一次。${tempKeptNote(keptAt)}`);
    const bars = hist.map((x) => h('button', { type: 'button', class: 'tc-bar', style: `height:${Math.max(6, Math.round((x.bytes / max) * 100))}%`,
      title: `${x.when}　${x.how}：${x.n} 個、${tempMB(x.bytes)}`, 'aria-label': `${x.when} ${x.how}：${x.n} 個、${tempMB(x.bytes)}`,
      onclick: (e) => { bars.forEach((b) => b.classList.toggle('on', b === e.currentTarget)); say.textContent = `${x.when}　${x.how}：清掉 ${x.n} 個、空出 ${tempMB(x.bytes)}`; } }));
    box.replaceChildren(head, h('div', { class: 'tc-bars', role: 'group', 'aria-label': '每次清掉的暫存' }, bars),
      h('div', { class: 'tc-axis' }, h('span', null, hist[0].when.slice(5, 10)), h('span', null, hist[hist.length - 1].when.slice(5, 10))), say);
  }, () => box.replaceChildren());
  return box;
}
