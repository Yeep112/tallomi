# Tallomi — 給 AI（Codex 等）的固定規則（和 CLAUDE.md 相同）

## 共用的固定規則（所有 Yeep 的軟體都一樣）

- **開始改之前先讀 `docs/worklog.md`**（開發紀錄），再看 GitHub 上還沒發佈的工作（`Yeep112/tallomi-dev` 的 `main` 與 `claude/*` 分支、`Yeep112/tallomi` 的 `pending`），新的工作接在它們後面；改完把這次改了什麼、改哪些檔案、為什麼、還沒做完的記進 `docs/worklog.md`，讓其他對話看得到。
- 回覆用繁體中文、條列式（技術名詞可以保留英文）；每次回答最後附上「目前版本可改進的地方」。
- 開發中（還在做一批功能、還沒要交付）可以用 `python3 tools/test_changed.py --base <ref> --run -- -q` 只跑改到的檔案碰得到的測試（拿不準就全部）；交給使用者的版本照舊跑完整測試（本機三種、雲端、收更新），不能用它代替。 若有 `tests/deps_map.json`（`tools/record_test_deps.py` 記錄每個測試檔實際用到哪些檔案；**每版程式都改完後跑 `python3 tools/record_test_deps.py --stale`**，只重記新的／改過的測試檔，一兩分鐘，測試會擋沒補記的；整張重記約 15–20 分鐘，很少需要），python 模組／工具／資料會先用它挑測試。
- **快速層**（1.81.19）：`python3 tools/test_fast.py`（可加 pytest 參數，例如 `-k withdraw -x`）= 整個測試但不開瀏覽器（把 playwright 藏起來，要開瀏覽器的測試會自己略過），約 100 秒；開發中每改一點先跑它，畫面測試只跑改到的畫面（`test_changed.py`）。交付前仍要完整測試。
- **效能預算**（1.81.19）：`python3 tools/perf_budget.py`（預設 2 萬筆；`--rows 200000` 更大）量畫面讀取的時間，預算在 `tests/perf_budget.json`；`tests/test_perf_budget.py` 每版都會跑。改到帳本讀取、報表、交易列表的程式後先跑它；用戶版（手機上的 Pyodide）約慢 3～6 倍。
- **真機檢查表**：`docs/真機檢查表.md`；使用者在真的 iPhone 上點過的結果記在 `docs/worklog.md` 的「真機結果」。
- 寫完 `release_notes.txt` 後跑 `python3 tools/gen_whatsnew.py`（設定 → 關於 →「這版有哪些新功能」由它從更新說明產生，不要手改 `app-guide.js` 的 WHATS_NEW 區塊；測試會擋沒同步的）。
- 發佈前一定要實際測試：本機完整測試、cp950／\r\n Windows 模擬、雲端 Windows 測試（`tallomi-dev`）；手機（約 390 寬）和電腦寬度都截圖檢查，介面切換不能卡頓。測試沒過不交付。
- 每個新功能都要做離線版：手機開「電腦沒開也能用」時也要能用（改動記進手機的紀錄，電腦回來再送）。
- 每個功能也都要能在「用戶版」用（從網站加到主畫面、帳本存在那支手機裡；程式在頁面裡的 Pyodide 跑）：每版都要檢查（使用者 2026-12-11 要求）。特別注意不經過頁面 fetch 的請求（`<img>`／`<video>`／新分頁開 `/api/…`）要靠 `phone/phone-sw.js` 轉給頁面；`tests/test_phone_pics_1812.py` 在真的手機網站上開每一頁、讀新的 API、讀上傳的圖片，新功能的 API 要加進去。
- 「展開／收起」做成點整列都可以，不要只有文字能點；展開後也要能用同樣的方式收起（使用者 2026-12-11 要求）。
- 每個文字輸入框（電腦版、手機、用戶版都一樣）點進去時游標放在文字最後、不要全選，方便接著改或補字（使用者 2026-12-11 要求；`app/static/theme.js` 的 `focusin`，`index.html`、`pair.html` 都有載入）。
- 交付時告訴使用者版本號；commit 第一行（GitHub Desktop 的 Summary）格式「Tallomi <版本>：<重點>」。
- 版本號以 repo 目前的狀態為準（`Yeep112/tallomi` 的 `main` 上最新的；已經發佈就往下一個號碼做），不照舊文件寫的目標版本。
- 發佈走 pending 流程：Claude 只推 `Yeep112/tallomi` 的 `pending`，雲端測試沒通過不算完成；雲端額度用完的例外見下面「Tallomi 專用」；推完提醒使用者雙擊 `D:\pennyworth\receive_update.bat`。不要直接推 main、不要在 GitHub 按 Merge。
- 簽章私鑰（`app/owner_profile.json`）永遠不離開使用者電腦；不上傳 `owner_profile.json`、`credentials.json`、`token.json`、帳本（`.db`）、備份。不向使用者要密碼。
- 測試不能碰使用者真的 Tailscale 或正在跑的 Tallomi（用 `TALLOMI_TAILSCALE` 替身、`TALLOMI_API_PORT`）；在使用者電腦上只讀 log 和狀態檔。
- 要付費的東西先問使用者，以免費的做法為主。
- 測試用的暫存資料用完就刪（使用者 2026-12-10 要求；同一台機器同時跑好幾套測試時，每套給自己的 `--basetemp`，不然一套結束會刪到另一套的資料夾）：測試只把檔案放在 pytest 的 `tmp_path`／`tmp_path_factory`（`tests/conftest.py` 的 `pytest_sessionfinish` 在整輪跑完、不論過不過，把這輪的 pytest 暫存資料夾整個刪掉）；不要用 `tempfile.mkdtemp`／`mkstemp`／`NamedTemporaryFile(delete=False)`（`tests/test_temp_clean_1801.py` 會擋）；自己開的資料夾要在 `finally` 刪（例如 `mobile_audit` 的 `tallomi-audit-…`）。收更新跑完測試後 `clean_test_temp()` 會再清 `%TEMP%` 裡舊的 Tallomi 測試資料夾（含以前留下的 `pytest-of-*\pytest-N`，只清裡面有測試帳本的）。Tallomi 視窗（pywebview）的瀏覽器暫存放在固定的 `%TEMP%\tallomi-window`、關視窗就刪，舊的 tmp…（只有 `EBWebView`）在開視窗和收更新時清（`app/tempclean.py`，先改名確認沒在用）。Claude 自己在雲端環境的模擬資料夾（`/tmp/simwork*`、舊的 `pending*`、`pytest-of-*`）也在每版發佈後清掉。

## 好幾個對話同時更新（2026-12-12 起，所有 Yeep 軟體都一樣）

使用者常同時開好幾個對話改不同的軟體或同一個軟體的不同地方。為了不互相蓋掉：

- **先佔版本號**：開工前從最新的 `main`（`pending` 上有還沒收的版本就從 `pending`）推一個 `claim/<版本>` 分支（例如 `claim/v0.64.0`，內容不用改），
  別的對話看到這個分支就知道這個號碼有人在做，自己用下一個號碼或接在後面；推上 `pending` 之後把自己的 `claim/<版本>` 刪掉。
- **`pending` 只往上疊，不覆蓋**：推之前一定先 `git fetch` 最新的 `pending`，接在它後面做；別人剛推了新的，就把自己的改動接上去、
  版本號往上加（或併進同一版的更新說明）、重新跑受影響的測試再推。不要 `--force` 推 `pending`。
- **`docs/worklog.md` 最上面的「進行中」**：開工時寫一行「誰（哪個對話／主題）、佔了哪個版本、正在改哪些檔案、開始時間」，
  做完（推上 `pending`）就移掉。開工前先看這一節；要改的檔案別人正在改，就接在對方後面做或先問使用者。
- **共用的程式只在 `Yeep112/yeep-core` 改**：各軟體裡複製來的 yeep_core 檔案（旁邊的 `_yeep_core.json` 有列）不能直接改，測試會擋；
  要改先到 yeep-core 改、發新版本號，再用 yeep-core 的 `tools/vendor.py` 重新複製到每個有用到的軟體，各軟體的 worklog 都記一筆。
- **收更新一次收一個軟體**：提醒使用者一次雙擊一個收更新（收完、`pending` 清空再收下一個）；有軟體的 `pending` 還沒收，
  需要它最新 `main` 的工作（例如整合、共用程式）就先等。

## Tallomi 專用
- 測試也不能跟「連不連得到網路」綁死（1.81.10 在使用者電腦沒過：測試在投資頁量捲動位置，那一頁在股價從 TWSE／Yahoo 回來時會自己重畫；使用者電腦連得到、Claude 的環境連不到）：要量位置、高度、捲動的畫面測試，用不會自己抓東西的頁面（帳戶、交易、設定），頁面高度由測試自己撐（`document.body.style.minHeight`），動作前後當場量。
- 測試不能跟「現在幾點／今天幾號」綁死（1.81.7 在使用者電腦半夜收更新時失敗：帳本種子帳是今天 08:00–19:00，測試新增一筆「現在」的帳後用 `limit=1` 當「最新一筆」讀，半夜讀到種子帳）：新增資料後用金額等特徵去找那一筆，不要假設它排第一；要用日期的測試固定一個遠離今天的日期（例如 2036 年）。凌晨（00:00–08:00）和下午各跑一次相關測試。
- 使用者說「不小心按了收更新」（或任何不確定有沒有發佈的情況）：先看 `Yeep112/tallomi` 的 `main`（`git log`／`manifest.json`）有沒有被發佈、再決定版本號（1.81.5 就是這樣在 21:02 被舊內容發佈，後來的修正只好改成 1.81.6）。偶發失敗的測試有機會在使用者電腦碰巧通過就發佈，所以失敗過一次就要在發佈前改穩，不能當成「再跑就好」。做更新包前先確認使用者電腦現在的版本，預設讓更新包同時接受前兩版（1.81.7 起收更新自己也會先查 GitHub 版本，重複就在套用前停下來）。
- 閒置時先測試（`tools/pretest.py`）的副本沒有 `app/owner_profile.json`（私鑰不離開使用者電腦），所以它自己做一份臨時假的設定檔和對應的 `update_pubkey.txt`（`throwaway_profile()`，同雲端 CI 的 `.github/ci_owner_profile.py`），否則所有要「擁有者」的測試都會失敗（1.81.4 在使用者電腦 32 個沒過就是這個原因）。新增需要擁有者身分的測試時，不要假設副本裡有真的設定檔。
- 雲端 Windows 測試分兩級（1.78.9 起）：
  - 預設跑快速測試（`TALLOMI_TESTS=quick`，略過 `tests/slow_files.txt`）。
  - 每 3 版，或改到收更新、CI、測試工具時，commit 訊息加 `[full]` 跑完整測試；上一次雲端 full 記在 `docs/worklog.md`。
  - 本機完整測試和 cp950 模擬每版都跑完整。
  - 跑到一半又加了新功能或改了程式（使用者 2026-12-11 要求）：不要整套從頭重跑——讓這輪跑完，已經通過的就不再跑，只補跑這段期間改到的部分：新測試、有讀到改過檔案的測試（改到 `app/static` 共用的檔案如 `app.js`／`style.css` 就補跑所有畫面測試，改到 `phone/` 就補跑手機網站測試），三種模式都補；開發紀錄寫清楚哪些是補跑的。使用者電腦收更新時仍然跑完整測試。
  - 使用者電腦收更新時一定跑完整測試。
  - 1.81.3 起使用者電腦閒置時會先在背景跑完整測試（`tools/pretest.py`，副本在 `D:\tallomi-pretest`）；收更新時檔案指紋相同且通過就不再跑，這也算「使用者電腦跑過完整測試」。測試不要寫到固定的 `/tmp/…`（Windows 上是 `D:\tmp`，會留在使用者電腦）：截圖用 `tests/shots.py` 的 `shot()`。
  - 本機每版另跑一次「沒有 Playwright」：`PYTHONPATH=/tmp/noplay`（`playwright/__init__.py` 只寫 `raise ModuleNotFoundError(...)`）。
  - 使用者電腦的 `D:\pennyworth\.venv` 已裝 Playwright 和 Chromium；收更新時若沒有，只收雲端跑過完整測試的版本。
- 雲端額度用完時（使用者 2026-12-08 同意）：
  - 只有 GitHub 明說「額度／付款」而**沒有開跑**才算；雲端開跑但失敗，一律不能發佈。
  - 這時可以不跑雲端：更新包的 ci 寫 `result: "no_cloud"`（`files`／`digest` 用本機測過的檔案，`local` 列本機三種測試結果）。
  - 收更新會要求使用者電腦能跑畫面測試，並在黑色視窗親自按 Y；開發紀錄記下哪幾版沒跑雲端。
  - 額度重置後就照常跑雲端測試；重置後的第一版加 `[full]`，把這段期間的改動一起補測。
- 用戶版網站的檔案數（1.81.4 發現）：`tests/test_phone_site.py` 要求整個網站少於 96 個檔（GitHub 網頁上傳一次約 100 個）。1.81.5 起 `tools/build_phone_site.py` 把所有 `app*.js`（`app-diag.js`、`app-prefetch.js` 除外）打包成 `static/app-all.js`，現在 56 個，新的 `app-*.js` 可以自由新增（要出現在 `index.html` 的 script 清單裡，打包照 index.html 的順序）；診斷紀錄裡 `app-all.js:行` 用檔頭的 `PW_BUNDLE` 換算成原檔案和行數。
- 手機（觸控）的交易列表要長按一筆才出現勾選框（1.81.4，`holdSelect()`／`rowHold()`）：測試在手機寬度勾選用 `tests/hold.py` 的 `tick_rows()`；講到「勾選」的說明文字要分手機和電腦。手機的「＋ 記一筆」是頁面外的同一顆（`body > .fab`，`ensureFab()`），不在各頁的 `#view` 裡。
