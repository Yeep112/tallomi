# 開發紀錄（給接手的對話 / AI 看）

每次改程式都在這裡記一段：改了什麼、改了哪些檔案、為什麼這樣做、還沒做完的。
**開始改之前先讀這份**，再到 GitHub 看還沒發佈的工作，新的工作要接在它們後面（不然推 pending 會蓋掉別人的）：
- 私人 repo `Yeep112/tallomi-dev`：`main`（雲端 Windows 測試在這裡跑）和 `claude/*` 分支。
- 公開 repo `Yeep112/tallomi`：`pending`（orphan 分支，內容是更新包 `update.json` + 變更的檔案）；`main` 是使用者收更新、簽章後發佈的版本。
  `main` 上最新的 commit「Tallomi x.y.z」就是使用者電腦目前的版本。
使用者看的更新說明在 `release_notes.txt`；這份寫給開發的人，可以寫技術細節。

## 固定做法（摘要，完整規則見 `CLAUDE.md`）
- 改完：本機完整測試 + cp950／\r\n Windows 模擬 → 推 `tallomi-dev` 的 `main` 跑雲端 Windows 測試 → 全過才做更新包推 `tallomi` 的 `pending` → 請使用者雙擊 `D:\pennyworth\receive_update.bat`。
- 更新包從使用者電腦目前的版本做起；使用者還沒收上一版時，讓更新包同時接受兩個版本（從較舊的做起，再加上較新的起點）。
  推之前先在副本上用收更新程式模擬套用，確認結果和 CI 測過的檔案完全一致；推完把 GitHub 上的 pending 抓回來比對。
- 每個新功能都要有離線版（手機「電腦沒開也能用」時也能用；改動記進手機的紀錄，電腦回來再送）。
- 手機（約 390 寬）和電腦（約 1200–1600 寬）都要截圖檢查。

---

## 進行中
（目前沒有）


## 長期待辦（使用者貼過的「可改進」清單；做完就從這裡劃掉，各版的「還沒做」不用再回頭翻）
排版／流暢度
- 記一筆面板三個手機問題：切支出／收入／轉帳重畫後還原焦點和 `.dlg-body` 捲動位置；點範本後把下一個要填的欄位捲到鍵盤上方；展開「存成範本、每月自動記」把新欄位捲進看得到的地方（1.81.15 看到但沒改的）。可做一個「重畫但保留焦點和捲動」的共用小工具，編輯交易視窗也受惠。
- 手機選單釘選可以自己選（總覽不在選的四頁裡就不釘）。
- 電腦版搜尋提示（金額搜尋 `>500`、`100-300`）放一個 ⓘ，點開看範例。
資料安全
- 用戶版備份存到「檔案」／iCloud（`navigator.share({files})`）、可用密碼加密（Web Crypto AES-GCM）、「上次備份時間」也記進帳本設定。
- 電子發票（手機條碼載具）CSV 匯入：用店名套類別規則；同日同金額已由信用卡記過的標成重複（`reconSim`）。財政部 API 要另外申請 appID，先做 CSV。
功能
- 預算結轉：每個類別可選「沒花完的留到下個月」或「超支從下個月扣」（`book.py` budgets、`reports.py`、類別頁預算條）。
效能／體積
- 角色字型 `tallomi-round.woff`（1.48 MB）改 WOFF2＋unicode-range 分兩段（fonttools＋brotli，免費）。
- 報表換圖表種類只重畫圖和圖例，上方總額和篩選不動。
- 前端瘦身：`app.js` 323 KB、`style.css` 225 KB、`app-skin.js` 232 KB；先用 Playwright CSS coverage 找沒用到的規則，再在 `tools/build_phone_site.py` 加壓縮（esbuild 免費）。
- 量用戶版冷啟動（要在真 iPhone 量「點圖示到能記帳」幾秒，超過約 3 秒再考慮延後載入非必要套件，`phone/phone-worker.js`）。
- 打開 App 要讀的 `/api/state` 隨帳本大小線性變慢：2 萬筆 0.17 秒、20 萬筆 2 秒、100 萬筆 12 秒（CPython；Pyodide 再慢 3～6 倍）；用 SQL 聚合取代逐筆算餘額可以大幅改善（`tools/perf_budget.py` 量）。
拆檔案
- `book.py` 還有 2800 行（1.81.19 已拆出 `txlist.py`、`exchange.py`、`txsearch.py`、`errors.py`）；下一批：類別（`category_info`、`rename_category`…）、預算、備份。`server.py` 2000 行、`app.js` 3900 行還沒拆（`ROUTES` 在載入時就引用 `viewReports` 等，拆出去的 view 要改成延後引用）。
還沒解決
- 使用者的「有些影片讀不到」：等他回報設定 → 角色圖片那行狀態的截圖。
- 真手機實測：`docs/真機檢查表.md`（欣賞背景、縮圖沿用、頭像編輯器、記一筆面板、提領表單…）。
- 雲端測試被擋（GitHub 回「recent account payments have failed or your spending limit needs to be increased」，不只是額度用完）：請使用者到 GitHub Billing 頁確認；自己電腦掛 self-hosted runner 是免費的替代方案，要使用者同意才做。重置後的第一版要加 `[full]`。
- 殘留的 `claim/*` 分支：`claim/1.81.15`、`1.81.16`、`1.81.17`（刪除時 remote end hung up）。
- 提領的小缺口：統計只有表格沒有圖、沒有跨年合計；「在哪家領」靠備註裡的銀行名稱，打錯字會分成兩家。

---

## 1.81.20（2026-12-13；使用者 02:10「影片照片以後會越來越多…只下載縮圖、點進去再抓完整檔能不能減少負擔，或更好的方法」、02:12–02:17 問用戶版會不會受影響、02:17「統整起來」→ A＋B，D 也一起做；測試結果見最後一行）
- **為什麼**：縮圖早就只下載小的（1.80.1／1.81.11），真正變重的是帳本本身（`skin_images.data`，100 支影片約 100 MB）。用戶版更嚴重：`phone/phone-worker.js` 用 IDBFS，每次寫入後 `syncfs(false)` 把有改過的檔案寫回 IndexedDB——帳本是一個檔，所以每記一筆都重寫整本（含所有影片）。
- **A：media 資料夾**（`book.py`）：`media_dir = data_dir/"media"`；`_skin_put(c, id, data)` 先寫檔（`.part`→fsync→replace）再插一列 `data=x''`；`_skin_drop` 刪列、把檔案搬到 `backups/skin`（舊備份可能還列著它；`_skin_prune_later()`→`prune_skin_store` 沒有備份用到才刪）；`skin_image()` 先看列裡的 data（還沒搬的），再看 media 檔；列不在就 404（手機的工作副本只有名單、沒有 media → 照舊 404）。`skin_out_of_book()` 開帳本和還原後執行：逐張寫檔、讀回比對相同才把那列清空並 commit，全部完再 `VACUUM`；寫檔失敗那張留在帳本裡，下次再搬；`self.media_moved` 記搬了幾張（`phone-worker.js` 開機後看到 >0 就 `save()` 一次，不然每次開機都重搬）。`_skin_files_into_book()`：「有」改成「列裡有 data 或 media 有檔」，缺的從 `data/skin`、`backups/skin`、第二備份資料夾的 skin 補回 media。
- **備份**：`make_backup_file(slim)` 先 `media_to_store(backups/skin)`（`os.link` 硬連結，不行才複製；用戶版不做，避免手機裡多一份），其餘照 1.78.4；自動備份的第二資料夾照舊從 `backups/skin` 拿。「下載備份檔」（`phonefile`，不 slim）用 `_pictures_into()` 把圖片放回那份檔案裡；`/api/phone/backup` 下載後把這份暫存的刪掉（以前留在手機的 backups 裡，又多一份）。
- **B**：`/api/phone/backup?pictures=0`（檔名加 `-nopics`）；下載時把 `{at, pictures}` 記在帳本設定 `phone_backup_at`，`GET /api/phone/backup-info` 讀；手機設定「備份與匯出」兩顆按鈕＋「上次下載備份」一行（`phoneBackupLast()`）；只有含圖片的下載會讓 14 天提醒消失。
- **D**：`Book.media_usage()`／`GET /api/media-usage`（張數、總計、照片、影片和動圖、帳本大小、最大的 8 個）；`app-skin.js` `skinMediaUsage()` 在「角色圖片」數量下面，點整列展開，點名稱打開那張的編輯。
- **用戶版的保護**（使用者 02:15 問「定期開啟頁面讓它不被移除？」）：查過 WebKit：從主畫面開的 web app 不吃 Safari 的「7 天沒用就清」（有自己的計數，只算有開的日子），所以不需要定期開；已經有的 `navigator.storage.persist()`、「請從主畫面開」提示照舊。
- 改了的舊測試：`test_skin_1784`（「1.78.2 做的胖備份」要自己用 `_pictures_into` 放圖進去）、`test_ui_1786`（手機工作副本＝列空＋沒有 media 檔）。
- 新測試：`tests/test_media_18120.py`（6：新圖存檔＋帳本只留名單、開帳本自動搬出＋VACUUM＋再開不重搬、寫檔失敗那張留在帳本下次再搬、備份旁有圖＋刪掉的等在 backups/skin＋還原回 media、下載含／不含圖片＋另一支手機還原、佔多少空間）；`test_phone_pics_1812` 在真的用戶版網站上確認圖片是 IDBFS 裡獨立的 `/data/media/<id>`、帳本 < 600 KB、新 API 回 200。
- 還沒做（排 1.81.21）：C（手機連電腦時的完整檔暫存上限、最久沒用的副本先清；用戶版不清）；記一筆面板的手機問題。
- 測試結果（本機）：完整 1684 過／31 略過／0 沒過、cp950＋\r\n 模擬同樣（各約 45 分鐘）；沒有 Playwright 1037 過／676 略過。用戶版（Pyodide）在真的手機網站上確認圖片是 IDBFS 裡獨立的 media 檔（`test_phone_pics_1812`）。雲端：GitHub 帳務擋住（no_cloud）。

## 1.81.19（2026-12-13；使用者 01:05–01:18 貼的「可改進」清單的第一批：⚡ 小改進、效能預算、拆檔、分層測試；測試結果見最後一行）
- **顏色**（`app.js`）：`PALETTE_MORE` 再 10 色（逐色用 CIELAB ΔE≥20、淺色底 3:1、深色底 2.5:1 挑的）；`catSlot(label)`＝在「沒自己選色的類別」依 A–Z（`catCmp`）排序的順序＝顏色編號；備註／標籤用圖上的順序；`colorsFor` 與比較圖都傳編號；沒見過的名稱退回雜湊。同一個類別在同一本帳裡每張圖顏色一樣（依字母順序，不依金額）。
- **手機儲存空間**（`app-onphone.js` `phoneStorageBanner()`）：`navigator.storage.estimate()` 用量／配額 ≥ 0.8（只在 `PW_PHONE`）；「現在下載備份」「晚點」（3 天）；`pw_stor_ack`＝{at, ratio}，再多 5 個百分點或 14 天才再出現。總覽提醒清單多一格「儲存空間」。
- **自動備份**（`autobackup.py`）：`keep_set()`＝最近 `KEEP_AUTO=5` 份＋最近 7 天每天最新＋接下來 4 個 ISO 週每週最新＋12 個月每月最新；第二個資料夾同樣修剪。寫完立刻 `db.is_valid_book`，沒過＝狀態 error「檢查沒過」、**不修剪舊的**、不複製到第二個資料夾；過了記 `ab_last_verified`。`info()` 多 `keep_days/weeks/months`、`last_verified`、`same_drive`（`st_dev` 比對）。
- **搜尋 ⓘ**（`app.js` `txQHelp()`）：電腦版交易頁的搜尋標籤旁；開著時重畫頁面會維持（`S.txQHelp`）；點提示整塊或再按 ⓘ 收起。手機本來就有一行說明，沒動。
- **被蓋住的版面**（使用者 01:38 報表錄影）：`style.css` 手機 `.main` 底部留白 150→200（🖼 `.peek-btn` 在離底 142–182 px，最後一列捲不出來）；`.yr-grid` 的 `minmax(min(280px,100%),1fr)`、`.yr-list` 長字換行；`app.js` `scrollHints()`：`#view`／`dialog[open]` 裡可以左右捲、而且放不下的盒子加 `sx-l`／`sx-r`（`style.css` 用 mask 在有更多內容的那側淡出），重畫（MutationObserver）、resize、捲動時更新。`tests/test_overflow_18119.py`：390 寬每一頁＋每個 `.seg` 按鈕（兩層）切過去，檢查沒有東西超出畫面（不在可捲動盒子裡）、沒有被 overflow:hidden 切掉、捲到底沒有文字／按鈕在 ＋ 或 🖼 底下；360 寬跑報表、投資、總覽；另一個測試檢查淡出標記。
- **影片長度**（使用者 01:47：2 秒變 10 秒）：某些手機不發 `ended`、事先也不知道長度 → 錄滿要的 10 秒。`skinVideoRecord` 加 `watchStill()`（rVFC tick 和 250 ms interval 都看）：影片 `ended`、時間倒退（繞回開頭）或 0.8 秒沒前進就結束；`dur` 用走到最遠的時間。已經做壞的：`skinVideoSet` 把 `im.dur` 放進 `data-dur`，`skinDurGuard` 在 loop 的影片超過 dur＋0.1 秒（檔案比 dur 長 0.6 秒以上）時跳回 0；放大看的 `vlen()` 用 dur。測試用把 `ended` 擋掉的影片模擬那種手機。
- **空白縮圖**：同一支影片轉兩次（id 不同、poster 相同），`skinThumbImg(poster)` 回傳同一個 `<img>`，放進第二格就從第一格被搬走。改成 `skinThumbImg(still, owner)`，key＝`owner|still`；縮圖本身（blob URL）仍共用，不會多抓。
- **頭像預設只放影片**（使用者 01:55）：新設定 `avatar_add`（`book.py` `_clean_skin` 一起清）；`skinAvatarIn(sk, im)`：帳本有影片／動圖時，照片要在 `avatar_add` 裡才參與，影片／動圖看 `skip_avatar`；沒有影片時照舊；`skinAvatarPool()` 全空時退回所有影片（再沒有就全部）。格子的「頭像」勾選、「只勾這幾張…」對話框、輪播列計數（影片和動圖 N、手動加的照片 M）、「全選／全不選／只放影片」都改用它。`test_pool_photos_1801` 的預設期望跟著改（4/4 → 2/4）。
- **拆檔**（`book.py` 3200→2850 行）：`errors.py`（`BookError`，`book.py` 重新匯出）、`txsearch.py`（`parse_tx_query`、`tx_query_hit`）、`txlist.py`（`TxListMixin`：`list_transactions`、`_tally`）、`exchange.py`（`ExchangeMixin`：銀行匯率／換匯板）。`class Book(InvestMixin, RecurringMixin, WithdrawMixin, TxListMixin, ExchangeMixin, …)`；用 AST 檢查沒有未定義的名稱。`server.py`、`app.js` 還沒拆（見「長期待辦」）。
- **效能預算**：`tools/perf_budget.py [--rows N] [--factor F] [--json]` 建一本 N 筆的帳（批次寫入），量 8 個讀取（`/api/state`、列表、搜尋、篩選、月／年／比較報表、提領統計）**第一次**的時間，和 `tests/perf_budget.json` 的 `seconds_20000`（依筆數放大、乘 `--factor`）比；超過 exit 1。`tests/test_perf_budget.py` 在 2 萬筆上用 6 倍寬限跑。**量到的重點**：打開 App 讀的 `/api/state` 隨筆數線性變慢（2 萬筆 0.17 秒、20 萬 2 秒、100 萬 12 秒；之後再讀 1.3 ms）→ 候選優化：用 SQL 聚合算餘額。用戶版（Pyodide）約慢 3–6 倍。
- **快速測試**：`python3 tools/test_fast.py`（用假的 `playwright` 讓所有畫面測試略過，約 1 分半～2 分鐘、約 1028 個測試）；開發中用它加上 `tools/test_changed.py`；交付仍跑完整三套。
- **真機檢查表** `docs/真機檢查表.md`；使用者回報結果後記在本檔「真機結果」。
- **開發紀錄瘦身**：舊的（1.81.8 以前）搬到 `docs/worklog-archive.md`；主檔留「進行中」、最近 10 版、「長期待辦」（把各版散在各處的「還沒做」收在一起）。
- 文件：`CLAUDE.md`／`AGENTS.md` 加了快速測試、效能預算、真機檢查表三條（兩檔要同步）；`README.md` 加一列；`release_notes.txt`、`app-guide.js`（`gen_whatsnew`）；`tests/deps_map.json` 補記。
- 測試：`tests/test_video_18119.py`（4：同一張靜止畫面兩格都顯示、不發 ended 的短影片不會變 10 秒、做壞的長檔案在真正長度重播、頭像預設只放影片＋手動加照片）、`tests/test_overflow_18119.py`（3）、`tests/test_release_18119.py`（3：顏色依序且不重複、儲存空間提醒流程、電腦版搜尋 ⓘ）、`tests/test_autobackup.py` +4（分層保留、驗證沒過不修剪、第二資料夾、同硬碟提醒）、`tests/test_perf_budget.py`（2）。
- 還沒做：見「長期待辦」；用戶版冷啟動要在真 iPhone 量；`/api/state` 的 SQL 聚合。
- 測試結果（本機）：第一輪跑到 29% 時兩套在同一個地方各有 1 個沒過——`test_layout_1814`（1366 寬筆電的篩選列要一行）：我在電腦版搜尋框加了 `min-width: 210px`，篩選列被擠成兩行 → 拿掉（ⓘ 本身不佔寬），因為改到 `style.css` 就停掉重開整套。重開後：完整 1678 過／30 略過／0 沒過、cp950＋\r\n 模擬同樣（各約 44 分鐘）；沒有 Playwright 1032 過／674 略過。雲端：GitHub 帳務擋住（no_cloud）。

## 真機結果
（使用者回報後記在這裡：日期、版本、項目、通過／有問題、截圖說明。）

## 1.81.18（2026-12-12；使用者 21:23 要求「提領」功能，23:43 回答：手續費從卡的帳戶扣、要記每月免費次數、預設 5 元；測試結果見最後一行）
- **記法**：一次提領 = 兩筆普通交易，不改資料庫：①轉帳 卡帳戶→現金，備註「提領（本行）」或「提領（他行・銀行）」＋使用者備註；②支出，卡帳戶，類別「手續費」，備註「提領手續費」，時間和①完全一樣。本行 / 免費時只有①。兩筆靠「同帳戶＋同時間＋備註」認成一對（`withdraw.py` `withdraw_mates()`），`delete_transaction`／`bulk_transactions(delete)` 刪一筆就一起刪、同一個 undo token 一起回來；編輯其中一筆的時間／帳戶會連動另一筆（`update_transaction`）。選這個做法是因為不用新欄位：備份、手機副本、舊帳本都不用動。
- **手續費**：**預設 15 元（使用者 2026-12-13 00:37 要求；金管會的跨行提款標準是 5 元，所以預設金額可在對話框裡改）**，設定 `withdraw` = {fee, banks: {銀行名: 手續費}, free: {帳戶id: 每月免費次數}}（`/api/settings` PUT、`prefs.withdraw`、`app-local.js` `LOC_SETTINGS`）。`GET /api/withdraw-info?account_id=&place=own|other&time=` → fee／quota／used／free_left；「已用幾次」= 該帳戶當月備註開頭是「提領（他行」的轉帳數。
- **畫面**：`app-withdraw.js`（新檔，已加進 `index.html` 和 `sw.js` 的 SHELL）：`withdrawField()` 接在 `txFields()` 的轉入帳戶後面（只在新增、不跨幣別時）；`recordEntry()` 開頭遇到 `m.withdraw` 就走 `recordWithdrawal()`（兩次普通 `POST /api/transactions`，所以離線／本機副本／用戶版都沿用原本的路）。轉入帳戶自動換成名叫「現金」（其次 cash）的帳戶。
- 測試：`tests/test_withdraw_18118.py`（7 個：手續費規則、免費次數按月按卡算、刪除連動＋復原、手續費算支出／轉帳不算、手機 390 與電腦 1280 兩種寬度記下一對、本行只記轉帳／自填手續費、從表單設定免費次數）；`test_phone_pics_1812.py` 的 API 清單加 `/api/withdraw-info`。
- **併進同一版的後續（使用者 2026-12-13 01:01 貼的「可改進」）**：
  - 各銀行手續費：`withdraw_info(..., bank)`；`fee` 順序＝免費次數 > 該銀行的設定 > 預設；設定對話框有銀行清單（新增／移除）；表單的銀行欄有 datalist（設定過的＋最近用過的，記在 localStorage `pw_wd_banks`）。
  - 手續費類別：記第一筆手續費時若帳本還沒有「手續費」類別就建立（支出）；配對不再看類別（`withdraw_mates` 只看帳戶＋時間＋備註），所以改名／合併類別不會讓兩筆分家。
  - 編輯連動：`update_transaction` 取出另一半（改之前找），改完後把新的 time／account_id 套上去（金額、類別、備註不動）；改成不是「提領（」開頭的轉帳／不是「提領手續費」的支出就不連動（`withdraw_still_pair`）；復原快照包含另一半。
  - 範本：`templatePayload` 對勾了提領的轉帳存 `withdrawNote(m)`（「提領（他行・銀行） 備註」）；`applyTemplate` 遇到這種備註就 `withdrawFromNote()` 勾回提領、帶回銀行和備註（沒有改資料庫欄位）。
  - 提領統計：`GET /api/withdraw-report?year=` → 每種幣別的 total／months／cards／banks（次數、領出、手續費、免費次數、他行／本行）；畫面 `openWithdrawReport()`（表單裡「看提領統計」）。`test_phone_pics_1812.py` 的 API 清單加了它。
  - 勾「提領」後欄位捲到畫面中間（`m.w_show`），避免被手機數字鍵盤蓋住。
  - 測試：`tests/test_withdraw_18119.py`（7 個）；`test_withdraw_18118.py`、`test_import_sheets_api.py` 的設定預期加 `banks`。
- 還沒做／可以再改：統計只有表格、沒有圖；統計頁沒有跨年合計；「在哪家領」靠備註裡的銀行名稱，打錯字會分成兩家；沒填銀行的他行提款歸在「（沒填銀行）」；真的 iPhone 上勾提領後的捲動沒試過。
- 測試結果（本機）：完整 1654 過／31 略過／3 沒過、cp950＋\r\n 模擬同樣（兩套同時跑約 53 分鐘）。沒過的 3 個都修了：`test_withdraw_18118` 兩個——表單多了「看提領統計」按鈕（也是 `.wd-free`），舊測試的選擇器碰到兩顆 → 統計按鈕加 `wd-stats`、測試改成指定「改手續費」那顆；`test_readability_1790[anime]`——兩套同時跑、電腦很忙時量到還在畫的「自訂首頁」（surface 0.00），單獨跑會過 → `tools/readability_audit.py` 要求問題隔 0.9 秒再量兩次都還在才算（真的問題會一直在）。修完補跑受影響的 10 個測試檔（`test_changed.py` 挑的）兩種模式各 60 過；`tests/deps_map.json` 補記後 `test_changed_1810` 過。沒有 Playwright：1025 過／661 略過。雲端：GitHub 帳務擋住（no_cloud）。

## 1.81.17（2026-12-12；使用者 20:33 貼的「可改進」五項；接在別的對話的 1.81.16 後面；測試結果見最後一行）
- **ⓘ 開關記住**：`app-invest.js` `noteFold` 的初始狀態 = 畫面上舊的那個（重畫時）→ `S.invNoteOpen` → `localStorage pw_inv_note`（`lsGet`/`lsSet`；用戶版、離線版都一樣用頁面自己的 localStorage）；`ontoggle` 兩邊都寫。
- **所有測試瀏覽器擋外網**：`tests/conftest.py` 把 Playwright 的 `BrowserType.launch` 包起來，給一個不存在的 proxy（127.0.0.1:9），只有本機和測試自己假的名字（`localhost`、`127.0.0.1`、`*.test`、`*.ts.net`）繞過，所以外網一律立刻失敗（`TALLOMI_TESTS_NET=1` 例外）。一開始用 `route()` 擋，結果 21 個測試出錯：`route()` 會關掉瀏覽器的 HTTP 快取，「第二次開用保留的檔案」那類測試就壞了，所以改成 proxy。`tests/test_pages_1811.py` 自己的擋法保留。
- **失敗過的測試先跑**：`tests/watch_first.txt`（pytest node id，# 註解）；`tools/receive_update.py` `watch_tests()` 併進第一步「先跑這次有改到的部分」（已在清單裡的整個檔案不重複列）。pretest 背景完整測試不排序。
- **每天抽籤的測試**：把會碰 `rotate: daily`／`skinDailyPage` 的 12 個檔、以及影片頭像相關的 7 個檔各連跑 4 輪（隨機編號每輪不同）都過；只有 1.81.14 修的影片背景那個要看運氣，已固定。沒有再改別的測試。
- 新測試：`tests/test_net_1816.py`（2 個）、`tests/test_receive_1793.py` 加 1 個（watch_tests）。
- 沒做：真手機實測（你要裝好後自己點一輪：欣賞背景、縮圖沿用、1.81.15 面板）。

## 1.81.16（2026-12-12；整合第 1 階段：⚡ 小改進＋兩條規則＋多對話規則；本來佔 1.81.15，別的對話 20:39 先推了 1.81.15（記一筆面板）到 pending，所以接在它後面改成 1.81.16；測試結果見最後一行）
主對話轉來的整合任務（使用者：「開始整合 確認一下都發到最新檔」）。
- **規則**：`CLAUDE.md`／`AGENTS.md` 加「好幾個對話同時更新」整節（照 `multichat_rules.md` 原文，放在共用規則後面）；「展開／收起」那條加「展開後也要能用同樣的方式收起」；新增「每個文字輸入框點進去游標在最後」那條（程式 1.81.5 就有：`app/static/theme.js` 的 `focusin`，`index.html`、`pair.html` 都有載入，用戶版也是同一份）。本 worklog 開頭加「## 進行中」。
- **游標／整列收合檢查**：既有的都已經做好（`theme.js` focusin、`app.js` document click 切 `<details>`、日期列、範本收合、投資更多）；補一個漏的：投資頁「已出清」表頭那一列（`app-invest.js` `inv-cleared-head` 整列可點）。新測試會在帳戶／報表／交易／類別／投資各頁把每個 `<details>` 點標題列的右側空白處打開、再點一次收起（手機 390、電腦 1280）。
- **交易搜尋支援金額**（`book.py`）：`parse_tx_query()`（NFKC、小寫；`"…"` 片語、`-字` 排除、`>500`／`<100`／`>=`／`<=`、`100-300` 範圍、純數字＝金額剛好相等或文字裡有）＋`tx_query_hit()`；`list_transactions` 和 `_tally`（轉帳的「哪一邊」只看文字詞）都用它。金額用 `to_major()`，轉帳另看 `to_amount`。用戶版／電腦沒開也能用跑同一份 `book.py`（Pyodide），不用另外寫。提示放在電腦版搜尋框的 title、手機篩選對話框裡的小字。
- **定期交易合計**（`recurring.py` `recurring_summary()`；`GET /api/recurring` 多 `summary`）：只算啟用中的；沒有結束日的支出＝固定支出（每週×52/12、每年/12），有結束日的支出＝分期（剩幾期、還要付多少），收入另列；外幣用 `get_rates()` 換成主幣別，缺匯率的列出來。`app-recurring.js` `recurSumBox()`。
- **類別固定顏色**（`app.js` `groupColor()`／`colorsFor()`）：類別圖示有選顏色就用它，沒有就用名稱雜湊挑 `PALETTE`（10 色，可能撞色）；「其他」固定灰。只在依類別分組的圖用，依帳戶等其他分組照舊。
- **手機選單總覽釘左**（`applyNav()` 給總覽 `.nav-pin`、`--nav-order:-1`；`style.css` sticky `left:0`，`skin.css` 動漫風用 `--surface` 底色——第一版用經典的深色 `--side`，可讀性測試抓到 1.36:1；`navReveal()` 扣掉釘住的寬度）。只有總覽是選的四頁之一時才釘。
- **dvh**：`.app`、`.side`、`dialog`、`.dlg-body` 和動漫風的 `.side` 都先寫 `vh` 再寫 `dvh`（舊瀏覽器照舊）。
- **存不進手機要說**（`phone/phone-worker.js`、`app/static/local-worker.js` 的 `save()`）：以前 `syncfs` 失敗被吞掉；現在回報 `savefail`（回應加 `X-Pw-Unsaved: 1`），`phone-boot.js` 轉成 `pw-savefail` 事件，`app-local.js` `pwSaveFail()` 在畫面上方顯示「沒存進手機，請先下載備份」（可直接下載備份、可關掉；下一次存成功自動消失）；設定（用戶版的備份區、電腦沒開也能用那節）加 `storageUseLine()`（`navigator.storage.estimate()`）。
- **電腦版 sw.js 沿用沒改的檔案**（`server.py` `_shell_hashes()` 把每個 static 檔的指紋寫進 `/sw.js` 的 `__HASHES__`；`sw.js` 新版本從舊的 cache 複製指紋相同的檔案，其他 8 個一組下載，最後寫 `/__fingerprints`），同 `phone-sw.js` 的做法。手機網站不受影響（`build_phone_site.py` 本來就不帶 `sw.js`）。
- **zeroTone**：MutationObserver 只看新加進來的節點（Set 去重）＋被改的那個元素往上找，不再每次掃整個被改的區塊。
- **可讀性**：`.set-link[aria-current] .set-sub-t` 改 `--ink-2`（設定頁目前那一列的副標在忙碌背景圖上 4.46:1，1.81.14 在這邊的 Chromium 160 就沒過，使用者電腦的 Chromium 較舊所以剛好 ≥4.5）。
- 新測試 `tests/test_quick_18116.py`（19 個）。`tests/deps_map.json`：先 `--stale` 重記（`recurring.py` 改過，180 個檔），接上 1.81.15 之後 `recurring.py` 只改了註解裡的版本號，所以只補記新測試檔、其餘 `--adopt`。
- 沒做：WOFF2 字型（任務說不做）；類別雜湊色 10 色可能撞色；總覽不在四頁裡就不釘；電腦版搜尋提示只有 tooltip。
- 本機測試環境備註：`/opt/pw-browsers` 是空的、`cdn.playwright.dev` 被擋，用 storage.googleapis.com 的 Chrome for Testing 160（`PLAYWRIGHT_BROWSERS_PATH` 指過去）；cp950 模擬＝複本把文字檔換成 `\r\n`、`localedef` 做 `zh_TW.BIG5`、`LC_ALL=zh_TW.BIG5 PYTHONIOENCODING=cp950`；三套都在複本裡跑 `.github/ci_owner_profile.py`（不動 dev repo）。
- 測試結果（本機）：第一輪（1.81.15 合併前開的兩套，剛開始約 3% 就停掉、在合併後的程式上重開，沒浪費到已跑完的部分）。合併後：**完整 1616 過／55 略過／0 沒過**；**cp950＋\r\n 模擬** 1594 過／22 沒過——16 個是我第一次多設了 `PYTHONIOENCODING=cp950`（真的 Windows 沒有這個；子程式設了 `PYTHONUTF8=1` 也被它蓋掉，印「✓」就錯），6 個是 `node -e "<含中文的程式>"`：Linux 的 Big5 locale 會把參數轉成 Big5（Windows 是 UTF-16，不會），`test_release_1815`／`test_skin_1785` 的 `_node` 改成從 stdin 用 UTF-8 送進去（`_node` 也指定 `encoding="utf-8"` 讀輸出，沒有 `PYTHONUTF8` 的 cp950 Windows 原本就會亂碼）；24 個略過是這邊沒有 Pyodide（`phone_runtime/`、`../release_site/app/pyodide`）→ 用 `build_phone_site.ensure_runtime()` 下載、`publish_release.py /tmp/release_site` 做出用戶版網站。**補跑**：完整模式補跑有略過的 16 個檔＋改過的 2 個測試檔 200 過／13 略過（都是 Windows／手機限定）；cp950 模式（只設 `LC_ALL=zh_TW.BIG5`）補跑那 22 個沒過的＋上面那些 247 過／2 沒過／13 略過，剩下的 2 個是 `國泰帳單.csv`（中文檔名，Big5 檔名給 Node 的 Playwright 讀不到，Windows 不會），同一個複本（\r\n）用 UTF-8 locale 跑 2 過；**沒有 Playwright** 1015 過／655 略過／0 沒過（在最後的檔案上跑）。最後的 `deps_map.json`／文件改動後補跑讀到文件或對應表的 10 個測試檔（含 `test_quick_18116`，三種模式）：完整 95 過、cp950 95 過、沒有 Playwright 66 過／29 略過。雲端：GitHub 額度用完沒有開跑（`no_cloud`），blocked run：https://github.com/Yeep112/tallomi-dev/actions/runs/48981523197（`b7ef265`，0 個步驟，註記「The job was not started because recent account payments have failed or your spending limit needs to be increased」）。更新包 base 收 1.81.13／1.81.14／1.81.15。

## 1.81.15（2026-12-12；使用者 19:53 螢幕錄影：手機「記一筆」面板的各種問題；測試結果見最後一行）
使用者傳 iPhone 螢幕錄影（`ScreenRecording_12-12-2026_19-53-06_1.mp4`，22 秒，884×1920，「再記一筆」面板：改金額、點範本、切轉帳／收入、展開「存成範本、每月自動記」、清除帶入資料）說「有各種 bug」，沒說是哪些。逐格看（`ffmpeg` 抽格）＋在 390×847 觸控模擬重現，確定的：
- **鍵盤底下露字**：`.dlg-body` 手機版有 `padding-bottom: 6px`，sticky 的 `.amt-pad`（`bottom: 0`）貼在 padding 之上，那 6px 的縫讓最後一行（「更多選項…」）從鍵盤和按鈕之間露出來。修：`.dlg-body:has(.amt-pad:not([hidden])) { padding-bottom: 0 }`。
- **空白金額的 0 和游標疊成「b」**：`input.amt:focus::placeholder { color: transparent }`。
- **頭像影片蓋在面板上**（錄影裡面板右上的灰圓圈，蓋住範本列最後一顆）：iOS 把 `<video>` 畫在 top-layer 的 `<dialog>` 之上；`html:has(dialog[open]) #view video.skin-avatar { visibility: hidden }`（頁面上的頭像在 `#view` 裡，視窗不在；編輯頭像的視窗不受影響）。這一項在 Claude 的環境用 `<video>` 元素的 computed style 測，沒有真的 iPhone。
- 新測試 `tests/test_sheet_1815.py`（2 個）；拿掉修正兩個都會沒過（已驗證）。
- **看到但沒改（要你決定或需要真機）**：①金額欄在 iPhone 上有時游標畫在「今天」那一排（偏下約 60px；清除帶入資料、切收入後出現），是 iOS 的游標畫面殘影，沒有真機沒辦法確認怎麼修；②展開「存成範本、每月自動記」會把下面的欄位全推到鍵盤後面，要捲動才看得到（設計上鍵盤固定在底部、表單在後面捲）；③切 支出／收入／轉帳 時表單會重畫，焦點掉到 body、內容跳 5px；④點了範本之後備註／帳戶欄位只露一半在鍵盤上面。
- 測試結果（本機，改到 style.css 所以整套）：完整 1621 過／31 略過／0 沒過；cp950＋\r\n 模擬 1621 過／31 略過／0 沒過；沒有 Playwright 1010 過／641 略過。雲端：額度用完沒有開跑（`no_cloud`）。

## 1.81.14（2026-12-12；1.81.13 完整測試在使用者電腦最後 1 個沒過：`test_peek_1811::test_a_video_can_be_looked_at_as_the_background_and_is_gone_with_the_layer`；只改測試；結果見最後一行）
使用者 18:44 貼收更新畫面：1.81.13 快速測試過，完整測試 1623 過／1 沒過，`#peek-media` count 0。
- **原因（這邊重現）**：測試新增影片後，當天頭像由隨機編號（uuid）決定，影片有 1/5 左右的機會被抽成頭像；`peekNext()` 設計上頭像和背景不會是同一張（`both` 時跳過 `other`），所以影片永遠換不出來。隨機編號每次不同 → 我這邊約 3～4 次有 1 次會遇到，之前剛好都沒遇到；使用者電腦剛好遇到。強制 `avatar_image` = 影片就能必現。
- **修正**：只改測試——影片存在後先 `PUT /api/settings {skin:{avatar_image: <照片>}}` 再 `pg.reload()`（不 reload 的話頁面還是用舊的抽籤；第一版修正就是漏了這步，還是 4/10 沒過），然後才換背景。修好後連跑 24 次（影片測試）、整個檔案 8 次都過。
- 教訓：測試裡「新增資料 → 靠亂數編號的抽籤」的行為不能假設；凡是有 `skinDailyPage()`（用編號雜湊抽）的測試，要先固定抽的結果。其他欣賞背景的測試用的是「現在畫面是哪張就換到下一張」，不受影響。
- 程式沒有改動（app/ 底下只有版本號）。
- 測試結果（本機）：只改測試，所以不重跑整套：1.81.13 在使用者電腦完整 1623 過／1 沒過（就是這個）；本版補跑 test_peek／whatsnew／changed／ci_gate／license／no_cloud／public_build／publish_git／receive／temp_clean／test_imports／thumb／folds 共 94 個：完整 93 過／1 略過、cp950 93 過／1 略過；沒有 Playwright 整套 1010 過／639 略過。雲端：額度用完沒有開跑（`no_cloud`）。

## 1.81.13（2026-12-12；1.81.12 在使用者電腦同一個測試還是沒過：`bounding_box()` 回 None；測試結果見最後一行）
使用者 16:41 貼收更新畫面：1.81.12 快速測試 27 個檔、`test_the_investment_help_shows_the_gestures_for_a_phone_and_for_a_computer` 在 `box["width"]` 處 `TypeError: 'NoneType' object is not subscriptable`（svg 不見了）。
- **原因**：1.81.12 用 `toggle` 事件把開關記進 `S.invNoteOpen`，但 `toggle` 事件是非同步、晚一個工作才來；測試點開後重畫來得太快（使用者電腦上，點開和重畫幾乎同時），重畫時 `S.invNoteOpen` 還沒設 → 新的那一條是關著的 → svg 被藏起來 → 量不到。我上一版的新測試在點開和重畫之間等了 `svg.wait_for()`，剛好躲過這個競爭，所以沒測到。
- **修正**：`paintTop()` 建新的 `noteFold` 時先 `top.querySelector('.inv-note-fold')` 讀畫面上舊的那條現在是不是 `open`（同步、不會漏），沒有舊的才用 `S.invNoteOpen`（換頁再回來）。新測試把「點開」和「`S.invRepaint()`」放在同一個 `evaluate` 裡（同一瞬間），再重畫一次。
- 教訓：測試裡凡是「做動作 → 等一下 → 驗證」，要想有沒有「動作和另一個非同步事件剛好同時」的情形；這裡我自己的修正測試因為多等了一步而沒抓到競爭。
- 測試結果（本機）：1.81.12 的完整＋cp950 各 1619 過；這版改到 `app-invest.js`，補跑所有碰到投資頁的 32 個測試檔＋新功能清單／對應表／ci_gate：完整 441 過、cp950 441 過（含對應表補記後重跑 27＋13 過）；沒有 Playwright 整套 1010 過／639 略過。雲端：額度用完沒有開跑（`no_cloud`）。

## 1.81.12（2026-12-12；1.81.11 在使用者電腦又有一個測試沒過：投資頁 ⓘ 說明重畫後縮回去；測試瀏覽器不連外網；測試結果見最後一行）
使用者 15:48 貼收更新畫面：1.81.11 快速測試 1 個沒過，`test_folds_1817::test_the_investment_help_shows_the_gestures_for_a_phone_and_for_a_computer`，手勢圖 `width 111 < 150`（x=272、高 34）。
- **原因（已在這邊重現）**：投資頁收到股價會呼叫 `S.invRepaint()` → `paintTop()` 重畫，重畫出來的「ⓘ 這些數字怎麼算」`<details>` 是關著的；測試點開後量到的是關著的那個（關著的 `<details>` 裡的 svg 被略過版面，量到 111×34）。使用者電腦連得到 TWSE／Yahoo 所以會重畫，Claude 環境連不到所以從來沒重現；用 `S.invRepaint()` 手動呼叫就能重現。**這不只是測試問題**：手機有網路時，打開 ⓘ 之後股價一回來說明就縮回去。
- **修正**：`app-invest.js` 的 `noteFold` 用 `S.invNoteOpen` 記開關（`open` 屬性＋`toggle` 事件），重畫後維持。新測試 `test_the_open_how_it_is_worked_out_fold_stays_open_when_the_page_is_redrawn`（手機＋電腦，開著重畫仍開著、手動關掉重畫仍關著）。
- **測試不再跟網路綁死（根本做法）**：`tests/test_pages_1811.py` 的 `_browser()` 用 `ctx.route(...)` 把非 127.0.0.1／localhost 的 http(s) 請求全部 abort（本機請求不經過 handler，不變慢），所以使用者電腦和 Claude 環境的測試瀏覽器行為一致；各測試自己的 `pg.route` 仍然優先。其他自己開瀏覽器的測試檔沒動。
- 還沒做：自己開瀏覽器、沒經過 `_browser()` 的測試檔（`grep -l sync_playwright tests`）還沒統一擋外網，之後可抽成共用的 `offline_context()`。
- 測試結果（本機，沒有補跑）：完整 1619 過／31 略過／0 沒過；cp950＋\r\n 模擬 1619 過／31 略過／0 沒過；沒有 Playwright 1010 過／639 略過。雲端：GitHub 額度用完沒有開跑（`no_cloud`，同 1.81.8 起）。手機 390 寬和電腦 1280 寬由 `test_folds_1817` 的新舊兩個測試量過手勢圖寬度（>150，不超出）。

## 1.81.11（2026-12-12；縮圖抓過一次就沿用、欣賞背景上一張／存起來／影片、1.81.10 在使用者電腦沒過的測試改穩、對應表自己補記；測試結果見最後一行）
使用者 14:15 貼回 1.81.10 回覆裡的五條建議（＝照做），14:16 另外要求「只要抓過一次縮圖就直接沿用，不用一直重複抓取，只有新上傳的需要」；14:30 貼收更新畫面：**1.81.10 在使用者電腦快速測試 1 個沒過**（`test_hiding_the_page_keeps_the_scroll_place…`：scrollY 397≠400），沒有發佈（GitHub main 仍是 1.81.8），已請使用者按 N（電腦上的檔案可能是 1.81.10，也可能還原成 1.81.8）。
- **沒過的原因**：測試用投資頁，那一頁在股價從網路（TWSE／Yahoo）回來時會自己重畫、頁面高度會變（Claude 的環境連不到這些網站、使用者電腦連得到），隱藏期間剛好重畫就移了 3 px；不是 `peekBg` 造成的。測試改成用帳戶頁（不抓東西）、自己把頁面撐高、隱藏前後當場量，而且同時看 scrollY 和頁面上元素在螢幕上的位置（兩者都動才算被移動）。**教訓：畫面測試要量位置／高度時，不要用會自己從網路重畫的頁面（投資、總覽的匯率）；測試在使用者電腦上連得到真的股價網站，Claude 的環境連不到，兩邊行為不同**（待辦：測試時一律擋掉對外連線，讓兩邊一致）。
- **縮圖抓過一次就沿用**（`app-skin.js` 的 `SKIN_THUMB_*`）：以前縮圖雖然有存（Cache Storage `tallomi-thumb`），但 (1) 已存的和要下載的排同一條 2 格的隊，被慢的下載卡在後面；(2) 每個 `<img>`（圖片庫、只勾這幾張、整理分類、每次重開對話框）都各自再讀一次；(3) 1.81.10 的重試會把存好的刪掉重抓。現在：`skinThumbUrl(id)` 每張圖一個工作（`SKIN_THUMB_JOBS`），先走「已存」那條（6 格、不碰網路），沒有才走網路那條（2 格、25 秒逾時、最多 3 次）；做好的網址整個工作階段留著（`SKIN_THUMB_URLS`），所有 `<img>` 直接用；`skinThumbNow(id, dataUrl)` 在上傳成功後直接用剛選的檔案做縮圖（影片用它的靜止畫面）；讀不到 3 次就進 `SKIN_THUMB_BAD`、不再自動抓，圖片庫上方 `#skin-thumb-bad` 一行「有 N 張縮圖沒讀到」＋「重試」；顯示不出來的已存縮圖先重讀一次、再不行才重做一次（`SKIN_THUMB_ERRS`）；`skinThumbSweep()` 每個工作階段清一次已刪除圖片的縮圖；手機第一次存縮圖時 `navigator.storage.persist()`。`SKIN_THUMB_STAT {kept, made, net}` 給測試和診斷看。
- **欣賞背景**：`peekNext(kind, dir)` 可往回；`.peek-pair`（‹ ＋ 換背景／換頭像）；圖層上左右滑（`no-page-swipe`，不會觸發換頁）和 ← →；`peekKeep('bg'|'av')` =「這頁用這張」（同放大檢視的「固定這一頁用這張」：`pages[route]` 或 `image`）／「今天頭像用這張」（`skinAvatarTodayPatch`），用 `PUT /api/settings {skin}`（離線時照舊進手機的紀錄）；`peekList('bg')` 含影片和動圖，選到時由 `peekMedia()` 在 `#skin-art` 後面放一個全螢幕 `#peek-media`（`html.peek-playing` 把 `#skin-art` 藏起來），頁面自己的背景不變、離開就拿掉；影片放不出來（`skinVideoSet` 的 `bad`）自動換下一張；省電／減少動態不列影片。注意：根元素的 class 不能叫 `peek-media`（和播放器自己的 class 同名，整頁會吃到 `pointer-events:none`）。
- **對應表自己補記**（`tools/record_test_deps.py`）：表裡多了 `sigs`（每個測試檔的指紋）和 `seen`（它用到的檔案的指紋，不含核心檔、`app/static/`、`phone/`、文件）；`--stale` 只重記新的／改過的／用到的檔案改過或不見的測試檔（`--stale --list` 只列出）；`--adopt` 把現在的表當成最新。`tests/test_changed_1810.py::test_the_real_map_is_up_to_date_for_this_version` 會擋沒補記的版本。**每版發佈前（程式都改完後）跑 `python3 tools/record_test_deps.py --stale`**。沒有照原本建議放到使用者電腦閒置測試時做：表是程式檔案之一，在使用者電腦改了就和測過的指紋不同，收更新會擋。
- `tests/test_whatsnew_1819.py`：新功能清單的測試不再寫死版本號和「第一行是欣賞背景」（清單只留最新三版，行會進進出出）。
- 測試：`tests/test_thumb_1811.py`（4 個）、`tests/test_peek_1811.py`（3 個，手機＋電腦）、`tests/test_changed_1810.py`（補記 2 個）。
- 還沒做完／待觀察：使用者「有些影片讀不到」仍等設定 → 角色圖片那行狀態的截圖；iPhone 實機還沒試頭像編輯器；測試時擋掉對外連線（見上）。
- 測試結果：本機完整 1616 過／31 略過／2 沒過、cp950 模擬同樣（兩套同時跑，各約 37 分鐘）；沒過的 2 個是舊測試 `test_skin_1781::test_nothing_is_re_blurred_or_repainted_while_scrolling`（手機、電腦）：新的縮圖寫法把圖片庫 `<img>` 的 `loading=lazy` 拿掉了→加回去。之後補跑（使用者 2026-12-11 的規則，不整套重跑）：改到 `app-skin.js` 會影響的 36 個測試檔，cp950 298 過；完整那套 297 過、1 個沒過＝`test_thumb_1810` 的「卡住的讀取」在 `pg.goto` 等 load 逾時（測試把預設那張圖的讀取卡住，頁面剛好在 load 前用 `<img>` 畫它就永遠載不完；是 1.81.10 的測試本身不穩）→改成卡第 3、4 張並用 `wait_until="domcontentloaded"`，兩種模式各連跑 3 次都過；再補跑讀到改過檔案的測試（對應表、讀全部測試檔的、讀文件的），最後跑沒有 Playwright 的整套。數字見發佈訊息。雲端：GitHub 額度仍用完、沒有開跑（`no_cloud`）。更新包同時接受 1.81.7／1.81.8／1.81.9／1.81.10（使用者電腦可能停在套用了但沒發佈的 1.81.10）。

## 1.81.10（2026-12-12；欣賞背景可藏頭像／換圖、縮圖卡住修正、新功能清單自動產生、測試對應表；測試結果見最後一行）
使用者 2026-12-12 12:13 貼回上一版回覆裡的五條建議（＝照做），12:14 回報「中間影片還是圖片縮圖消失」。
- **欣賞背景選項**（`app-skin.js` 檔尾、`style.css`）：隱藏後的 `.peek-back` 下方有小按鈕 `.peek-tools`：換背景／換頭像／顯示頭像（藏起頭像）／回來（都 `stopPropagation`，點畫面其他地方照舊回來）。頭像留著 = `html.peek-av`（`.app` 仍 `visibility:hidden`，只有 `.skin-avatar`、`.skin-banner` 設 `visible`）；選擇記在 localStorage `pw_peek_av`（每台裝置自己）。
- **換圖不動到隨機播放**：`SKIN_PEEK {on,bg,av}` 只放在記憶體；`skinApply()` 用 `pk.bg || skinImageFor(...)`、`pk.av || …`（`mode` 還是照原本算的 `anyId` 決定）；`SKIN_SHOWN` 記最後畫的。`peekNext(kind)` 在 `skinUsable()`（跟 skinApply 同樣的離線／壞圖過濾）的圖裡取下一張，背景只取照片、頭像與背景不會同一張；離開欣賞背景就清掉再 `skinApply()`。不 PUT、不碰 `avatar_today`、不影響輪播（輪播本來就是日期＋頁面算出來的，沒有狀態）。
- **縮圖整格空白**（`app-skin.js`）：以前載入縮圖是 2 格的佇列、沒有逾時也沒有重試，網路慢卡住一張後面全排隊。現在 `skinBlob(id, ms)` 有逾時（`SKIN_THUMB_MS` 25 秒）、`skinThumbOne()` 重試 3 次（1.5、6、13.5 秒後）、最後失敗淡出 `thumb-bad` 並改直接用原圖網址；`SKIN_THUMB_WATCH`（IntersectionObserver）把畫面裡還是空白的格子再排一次（`fresh` 時刪掉 Cache Storage 裡可能壞掉的縮圖）。
- **手機捲動時縮小**：`html.fab-away body > .peek-btn { transform: scale(.55); opacity: .45 }`（手機媒體查詢內），回到最上面恢復。
- **WHATS_NEW 自動產生**：`tools/gen_whatsnew.py` 讀 `release_notes.txt` 最新三版，改寫 `app-guide.js` 的 `// WHATS_NEW:begin … end` 區塊（`--check` 不同步就 exit 1）；手寫的只有 `WHATS_NEW_GO`（哪句話配哪個「帶我去看」，以關鍵字比對，電腦／手機專屬用 `only`）。**每版寫完 release_notes 後要跑 `python3 tools/gen_whatsnew.py`**，`tests/test_whatsnew_1819.py` 會擋。
- **測試對應表**：`tools/record_test_deps.py` 每個測試檔在全新的 python 裡跑、用 audit hook 記它實際開過哪些檔案／列過哪些資料夾、再加上 import 的模組，存成 `tests/deps_map.json`（約 15–20 分鐘，2 個同時）；`tools/test_changed.py` 對 python 模組、工具、資料先用它（看過用到的測試＋表裡還沒有的測試檔），`app/static/`、`phone/` 因為每頁都載入所有 script 仍用名稱規則；沒人用到的檔案照舊往下走名稱規則，核心檔仍是全部。**加了功能、改了測試讀的檔案後重新記錄**（過期的表只會少選、不會選錯；交付前完整測試不看這張表）。
- 測試：`tests/test_whatsnew_1819.py`（新增 欣賞背景選項、只有一張圖不給換、捲動縮小、清單自動產生；重寫兩個舊的）、`tests/test_thumb_1810.py`（2 個：卡住的請求會重試補齊、壞掉的縮圖會自己恢復）、`tests/test_changed_1810.py`（對應表）。
- 還沒做完／待觀察：使用者的「有些影片讀不到」要等 1.81.8 以上設定 → 角色圖片那行狀態的截圖；iPhone 實機測頭像編輯器的游標（編輯交易的游標在最後面已由使用者影片確認）。
- 測試結果：本機完整 1609 過／31 略過、cp950 Windows 模擬 1609 過／31 略過（兩套同時跑，各約 36 分鐘）、沒有 Playwright 1008 過／631 略過；開發中先各別跑過新／改的測試檔。雲端：GitHub 額度仍用完、沒有開跑（`no_cloud`，使用者 2026-12-08 同意），這是連續沒跑雲端的版本之一（1.81.x 這幾版），額度恢復後第一版加 `[full]`。更新包同時接受 1.81.7／1.81.8／1.81.9（從 1.81.7 做起）。

## 1.81.9（2026-12-12；欣賞背景、投資全部展開、這版有哪些新功能、第一次使用的小導覽、測試分組；測試結果見最後一行）
使用者 2026-12-12 11:07 同意上一版回覆裡列的建議（全部展開／收起、新功能總覽、小導覽、測試分組），11:13 另外要求「每個介面都做一個功能，可以隱藏該頁面所有資訊，欣賞背景圖，也要能關掉」。
- **欣賞背景**（`app-skin.js` 檔尾、`style.css`、`app.js` 的 `renderRoute` 呼叫 `ensurePeek()`）：電腦在側欄 `#peek-open`、手機在「＋」上方 `body > .peek-btn`（用 `body > .peek-btn` 選擇器是因為基本規則在媒體查詢之後，同權重會蓋掉）。`peekBg(on)` 切換 `html.peek-bg`：`.app`、`.fab`、`.peek-btn`、`#toasts` 淡出（opacity＋visibility，捲動位置保留），背景 `#skin-bg` 不動；`body > .peek-back` 是全螢幕層，點、Enter、Esc、換頁（hashchange）、開對話框都還原；開著對話框時進入會先關掉。不存檔、不經網路，電腦／手機／用戶版共用。
- **全部展開／全部收起**（`app-invest.js`）：`invAllBar()`（只有手機、兩檔以上持股才有；`section .inv-allbar` 只在手機媒體查詢內 `display:flex`）。展開狀態改存 `view_state.inv.wide`（`book.py` `VIEW_STATE_KEYS` 加 `inv`、`VIEW_STATE_LEN = {"inv": 400}`）；帳本裡沒有答案（沒有 `wide` 字串）時才把舊的 localStorage `pw_inv_wide` 搬進去、再刪掉；帳本裡是空字串也算答案。`view_state` 本來就在離線佇列（`LOC_SETTINGS`），所以離線版和用戶版不用另外處理。
- **這版有哪些新功能**（`app-guide.js` 的 `WHATS_NEW`／`whatsNewSection()`，加在電腦版 `app.js` 的 `updateSection()` 前、用戶版 `app-onphone.js` 的 `feedbackSection()` 前；`SETTINGS_GROUPS` 的「關於」多了這個標題）。以後每版把新功能加在 `WHATS_NEW` 最上面（只留最近 3 版左右）；`tests/test_whatsnew_1819.py` 會檢查最上面的版本就是 `VERSION`。`only: 'phone'` 的行在電腦版沒有「帶我去看」。
- **小導覽**（`tourCard(key, text)`）：投資頁的手勢（`inv-gestures`）和頭像位置對話框（`avatar-crop`）各一張，「知道了」記進 `hints_done`；設定 → 外觀 關提示或網址帶 `shot=1` 時不出現。
- **測試分組**（`tools/test_changed.py`、`tests/test_changed_1819.py`）：開發中 `python3 tools/test_changed.py --base <ref> --run -- -q` 只跑改到的檔案碰得到的測試（測試檔本身、頁面腳本／模組名稱出現在哪些測試、共用的 app.js／style.css → 所有開瀏覽器的測試、核心檔和不認識的檔 → 全部）。**只用在開發中；交出去的版本、雲端測試、收更新照舊跑完整。**
- 測試：`tests/test_whatsnew_1819.py`（10 個：帳本記住展開的幾檔＋搬家、全部展開／收起、換裝置還原、小卡只出現一次、一檔時沒有按鈕、新功能清單電腦＋手機、版本檢查、欣賞背景每頁＋Esc＋換頁、捲動位置與對話框）。
- 還沒做完／待觀察：使用者的「有些影片讀不到」要等他回報 1.81.8 設定 → 角色圖片的那行狀態才能診斷。
- 測試結果：本機完整 1598 過（第一輪 1596 過、2 個舊測試要跟著新行為改：`test_guide_1740` 的「試試看」找不到只有一檔時沒有的按鈕→拿掉那一條 GUIDE；`test_pages_1811` 讀 localStorage 的展開狀態→改讀帳本；這段期間改到 `app-guide.js`／`test_pages_1811.py`，只補跑 guide／pages／whatsnew 三個檔案，完整與 cp950 各 31 過）、cp950 同上；沒有 Playwright 1002 過 626 略過。雲端額度仍用完（GitHub 付款封鎖、沒開跑）→ `no_cloud`，收更新時要在黑色視窗按 Y。

（1.81.8 以前的紀錄在 `docs/worklog-archive.md`。）
