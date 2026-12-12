# 開發紀錄（舊的）

1.81.8 以前的紀錄，從 `docs/worklog.md` 搬過來的（1.81.19 起主檔只留「進行中」、最近 10 版和「長期待辦」）。要查舊的決定或做法才讀這份。

## 1.81.8（2026-12-12；頭像縮放與移動、投資手機版的收合條與手勢說明；測試結果見最後一行）
使用者 2026-12-12 00:41 錄影：頭像編輯框拖不出圖片、縮不到更小，看不到整張臉或全身；要上下左右移動，且和縮放互不干擾。00:46 選了方案：圖片色（預設）＋白／黑／透明，先做 A（頭像）和 B 前三項。
- **資料模型**（`app-skin.js` 開頭一段）：`crop = {u, v, z, fill}`；(u,v) 是「畫面中心在整張圖上的位置」（0～1，可到 −0.5～1.5，與 z 無關，所以縮放不會讓中心跑掉）、z 縮放 0.25～3、fill 0 圖片色／1 白／2 黑／3 透明。存在帳本 `prefs.skin.av_crop[id] = [u‰, v‰, z%, fill, 2]`；舊的三個數字 `[x%, y%, z%]` 由 `skinCropNorm()` 依圖片長寬換算（`book.py` `_clean_skin` 兩種都收：三個數字照舊夾 0–100/100–300，五個數字夾 −500..1500／25..300／0..3）。
- **畫在哪**：頭像本身（`skin.css` `.skin-avatar.cropped`）＝ `object-fit: contain` ＋ `transform`（`skinCropCss()`）＋ `clip-path: circle()`，圓外用 `box-shadow: 0 0 0 400px var(--cr-f)` 補成圖片色。**圖片色是平均色**（`skinAvgFor()` 把圖或影片的海報縮成 16×16 取平均、快取在 `SKIN_AVG`），不是真的模糊：頭像是活的 `<video>`，沒辦法每格模糊。錄影（`skinVideoRecord`）用 `skinCropDraw()` 先補色再畫；錄成的影片沒有透明（透明當黑），所以錄影視窗沒有「透明」選項。
- **共用元件** `skinCropKit()`（取代 `skinZoomKit`）：縮放列（− 滑桿 ＋ 輸入百分比 `name-pct`）、方向鈕（← ↑ ↓ →，每按一下 0.04 圓框寬、按住連續）、置中、還原預設、數字讀數 `.skv-crop-read`、空白處按鈕 `.skv-fill`；手勢：單指拖曳只移動、雙指只縮放、滾輪縮放。頭像視窗 `skinAvCropDialog()` 和影片轉檔視窗 `skinVideoPrepare()` 都用它；頭像是照片時也有「⊕ 頭像裡的位置」。
- **投資手機版**（`app-invest.js`）：1.81.7 把整個 `.inv-oneline` 當收合鈕，點數字就買不了；現在 `.inv-oneline` 只剩數字（點＝整列的點一下＝買進），`.inv-more` 是數字下面一整條（`skin`-style 虛線框、40px 高、整列寬）。電腦版不顯示。ⓘ 說明裡的手勢圖 `invGestureHelp()`：純 SVG，手機／電腦文字不同。
- 測試：改寫 `tests/test_zoom_1800.py`（不再有「第一次拖曳自動放大」）、新增 `tests/test_cropkit_1818.py`（伺服器收新舊數字、幾何換算、照片頭像編輯、活的頭像）、`test_folds_1817.py`（收合條寬度、點數字買進、手勢圖手機／電腦）；`test_avatar_crop_1795`／`test_video_1791`／`test_batch_1792`／`test_gif_1798` 為新座標調整（`_edge()`）。
- **影片讀不到的診斷**（使用者 01:18 錄影：iPhone、4G＋VPN，角色圖片影片清單縮圖都在，但頭像／背景播放、頭像位置、上傳轉檔、超過 100 支都說有些讀不到；錄影裡看不出原因）：`app-skin.js` 新增 `SKIN_VWHY`（影片本體沒傳到的原因：`skinVidWhy()`）和 `SKIN_VCODE`（播放器錯誤碼的白話）；`skinVideoUrl()` 的 job 失敗後隔 2.5 秒再要一次；`skinAvStatusPaint()` 多列「影片讀不到（N 支）：「名稱」原因」（`SKIN_VBAD`＋`SKIN_VWHY`）。注意 `SKIN_VBAD` 的意思是「這支別再用播放器放、改靜止畫面」，`SKIN_VWHY` 只是原因紀錄，不影響播放。真正的原因還不知道（猜：4G 下大檔 40 秒傳不完，或 iOS 放不出某些來源的格式），要等使用者裝好後截設定頁那一行。測試 `tests/test_vbad_1818.py`。
- 這一版沒做、留給 1.81.9：全部展開／全部收起、展開狀態跟著帳本、「這版有哪些新功能」總覽頁、小導覽、測試分組。
- **用戶版**：JS 全在 `app-all.js` 打包裡（沒有新檔）；頭像位置存在帳本（那支手機裡）；手勢圖是 SVG，沒有網路請求。

## 1.81.7（2026-12-11；結果見最後一行）
- 起點：1.81.6 已推 pending（使用者收了之後才會發佈）；使用者 22:28 貼回我上一輪的建議清單 ＝ 要做。
- ①收更新先查 GitHub 版本：`tools/receive_update.py` `live_version()`（`raw.githubusercontent.com/Yeep112/tallomi/main/manifest.json`，查不到＝不擋；`--from-zip` 不查；`TALLOMI_LIVE_VERSION` 給測試）；`vtuple(GitHub) >= vtuple(更新包)` 就在套用前停下來（`record("version_taken")`，三個視窗 `ownerpending.py`／`app-update.js`／`app-mode.js` 都加了這個狀態的文字）。
- ②CSV：`reconSim()` 店名相似度、`reconMatch()` 成本 = 日期差 − 2×相似度（備註相似度，類別相似度 ×0.5）；外幣欄位（`外幣金額`／`外幣幣別`）→ 每列 `fx`，顯示在「帳單有、帳本沒有」，補記時寫進備註。
- ③編輯復原含照片：`book._edit_undo_token()`／`_undo_note_photo()`；`update_transaction` 之後 15 秒內（`EDIT_PHOTO_SECONDS`）同一筆的 `add_receipt`／`delete_receipt` 記進同一個 undo（`rcpt_drop`／`rcpt_back`），`undo()` 還原。前端不用改（編輯框儲存後馬上上傳／刪照片）。離線：Pyodide 跑同一份 book.py。
- ⑥（12-12 01:00 使用者電腦收更新時抓到）`test_layout_1814::test_the_record_form_on_a_phone` 跟「幾點跑」有關：帳本種子是今天 08:00–19:00 的帳，測試新增一筆「現在」的帳後用 `limit=1` 讀「最新一筆」，半夜到中午之間新帳排在種子後面 → 讀到舊的（79 娛樂）而失敗；白天晚上跑才會過（我都在晚上跑所以沒抓到）。改成在最近 200 筆裡找 (42, 交通)。這版因此還沒發佈、以修正後的內容重放 pending（版本仍是 1.81.7）。教訓：測試不能假設「最新一筆」＝剛新增的，種子帶時間的測試要在不同時段（半夜、中午）各跑一次或固定時鐘。
- ⑤整條收合（使用者 23:00 影片）：`app.js` document `click` 監聽（點 `<details>` 本身、且高度在 `<summary>` 內＝標題四周的 padding → 切換）；`.skin-part > summary` 高 52；`.tpl-bar.folded .tpl-fold-btn` 滿版；`.inv-oneline` 整行可點（按鈕自己 `stopPropagation`）。`tests/test_folds_1817.py`（3 個；加壓 3 輪穩定）。其他收合（day-row、tile-head、set-group／acc-item／各 details 的 summary）本來就是整列。
- ④改穩偶發測試：先加壓（兩套同時跑＋2 個吃 CPU 的程序）跑過一輪全過（1559）；最終版跑到過午夜，抓到兩個跟「今天」綁死的測試並改掉：`test_report_memory_1773::test_quick_ranges`（比對模組載入時的日期 → 改比頁面自己的今天）、`test_pages_1810::test_what_is_still_coming_and_the_month_end`（定期交易 12-12 到期，真實日期過了就自動入帳 → 整段改用 2036／2037 年）。結果：完整 1561 過＋這兩個改後各自過；cp950 同；沒 Playwright 992 過＋改後過。
- 沒做：iPhone 真機的游標規則（要使用者實測）；雲端額度回來後補跑 `[full]`。

## 1.81.6（2026-12-11；本機三套全過；沒有雲端〔no_cloud〕）
- **為什麼有 1.81.6**：使用者 20:37 不小心按了收更新，舊的 1.81.5 包（有 `test_diag_166` 的離開頁面競態、沒有游標規則）在他電腦第二次跑時碰巧通過，21:02 **已經發佈成 1.81.5**。22:11 他收我重做的 1.81.5 包，電腦測試 1559 通過，但發佈被擋：「GitHub 上已經是 1.81.5」。所以這包內容改叫 1.81.6，只多 `VERSION`、README、release_notes（新的 1.81.5 內容 + 這兩項）。**教訓：使用者說「不小心按了收更新」時，要立刻去看 `Yeep112/tallomi` 的 main 有沒有被發佈（git log），不能假設測試會失敗。** 另外：偶發的測試（那個競態）有機會在使用者電腦通過就發佈，這種「改穩」一定要在發佈前做完。
- 內容：`theme.js` 全程式文字框游標放最後（使用者 2026-12-11 要求、整套軟體）、`app.js` `pwLeaving`（見下面 1.81.5 段落的 20:29／20:37 兩條）。
- 更新包 `base: ["1.81.5"]`，每個檔案 `base_sha256` 收兩種：已發佈的 1.81.5（舊包）和使用者電腦現在套了新 1.81.5 包的樣子。

## 1.81.5（2026-12-11；結果：本機三套全過；沒有雲端（no_cloud））
- 起點：1.81.3 已發佈；1.81.4 在 `Yeep112/tallomi` 的 `pending`（`d235473`）但**使用者沒有收**——因為他電腦閒置時先測的 1.81.4 有 32 個沒過（下面第一項）。所以這一版是**累積版**：基底只接受 1.81.3，內容 = 1.81.4 + 這一版，取代 pending 上的 1.81.4。`release_notes.txt` 的 1.81.5 段落最後寫了「也包含 1.81.4」。
- **閒置測試 32 failed／19 errors 的原因（不是程式錯）**：`tools/pretest.py` 為了不讓私鑰離開電腦，做的副本（`D:\tallomi-pretest`）沒有 `app/owner_profile.json`；`aiconnect.AIConnect.owner()` ＝ `config.HAS_PROFILE and MODE == "owner"`，沒有設定檔就不是「擁有者的電腦」，所有需要擁有者的測試（`test_ai_connect_1750`、`test_publish`…）都失敗（看到的訊息是「這個 Tallomi 的 AI 只能讀取，不能修改。」）。雲端 CI 用 `.github/ci_owner_profile.py` 做臨時假的設定檔所以沒事。修法：`pretest.throwaway_profile(copy)`——在副本裡用 `app.ed25519` 做一份假的 `owner_profile.json`（`update_signing_key`、`sheet_key: PRETEST_…`、`initial_amounts: {}`）和對應的 `update_pubkey.txt`，在算完檔案指紋之後、跑測試之前做；不是使用者的鑰匙，副本刪除時一起刪。重現：沒有設定檔的副本跑 `test_ai_connect_1750` 20 failed；加上假設定檔 36 passed。測試 `tests/test_pretest_1813.py` 新增一個。**以後新增需要擁有者身分的測試時，不要假設副本裡有真的設定檔**（寫進 CLAUDE.md／AGENTS.md）。
- 使用者 18:15 引用上一輪建議清單 ＝ 要做（下面逐項）：
  1. 電腦總覽右欄太短：`app-home.js` `HOME_SIDE_BLOCKS` 加 `'accounts'`（帳戶預設放右欄；自訂首頁仍可移動）。
  2. 「最近的紀錄」精簡：`app.js` `recentList(items)` ＝ `txTable(items, false)` ＋ class `recent-tx`（沒有勾選框、類型欄、年份、完整時間；`table-layout: fixed`＋明確欄寬，金額不被切）。`test_recurring_ui::test_calendar_and_overview_lists_have_tick_boxes` 改成檢查 `recentList(recent.items)`。
  3. 照片外觀卡片間距：`skin.css` `.ov-cols :is(.worth.top, .tiles) { margin-top: 22px }`（手機 16px）。
  4. 手機範本列可收合：`app-advance.js` `templateBar()`（`.tpl-fold-btn`、`m.tplFold`、`localStorage pw_tpl_fold`；矮螢幕 <740px 預設收起）；展開後要叫數字鍵盤重新讓位——`app-tiles.js` `amountPad` 把 `fit` 掛在 `holder.pwFit`，按鈕展開／收起時呼叫（**這是測試 `test_the_pad_never_sits_on_the_day_and_category_rows` 抓到的真 bug：展開範本後鍵盤蓋住類別列**）。`style.css` 1.81.4 的規則 `.dlg-body .rows > .tpl-bar > .tpl-label { display: none }` 把新按鈕也藏掉了，改成 `:not(.tpl-fold-btn)`。
  5. 沒用過的類別磚塊淡化：`app-tiles.js` `categoryTile` 加 class `unused`（這個月沒金額且沒預算）；CSS `.tile.unused`。
  6. 帳戶磚塊幣別：`accountTile` 不再寫帳本自己的幣別，外幣放 `small.tile-ccy` 另起一行；金額字串 ≥10 字加 `.long` 縮小。
  7. 報表圓餅↔長條只重畫圖表：`viewReports` 的 `kindSeg`（pie↔bar 只更新 `aria-pressed` 並 `draw()`）；`headBtns`＋`syncHome()` 動態加／移除「回到首頁」鈕。**踩到的坑：Playwright `page.evaluate("a = ...; b = fn")` 如果最後一個運算式是函式，會被當函式呼叫**（測試裡計 renderRoute 次數時被騙，要寫成 `() => {...}`）。
  8. 用戶版打包：`tools/build_phone_site.py` `bundle_scripts()` 把 `index.html` 裡 deferred 的 `app*.js`（`app-diag.js`、`app-prefetch.js` 另外保留）依序合成 `static/app-all.js`（檔頭 `window.PW_BUNDLE=[[檔名, 起始行]…]` 讓 `app-diag.js` `spot()` 換算回原檔案和行數）；網站 95 → 56 個檔。`tests/test_phone_site.py` 更新並新增 2 個（順序、語法）。PC 版的 `sw.js` SHELL 仍列個別檔案（PC 版不打包）。
  9. 回答只收一半先自動再問一次：`app.js` `apiNetGo(…, again)`（GET 和帶 `client_id` 的 `POST /api/transactions` 先等 0.5 秒再問一次；還是不行才 `gone()`）。`tests/test_cut_answer_1814.py` 沒動、仍過（兩次都被切）。
  10. 診斷紀錄「停住前最後做了什麼」：`app-diag.js` 在記憶體裡留最近 6 筆（點了哪個按鈕——只記不含數字、≤12 字的按鈕文字、換到哪一頁、問了電腦哪個路徑（數字換成 #）），error／freeze／slow-tap 的紀錄後面加「；之前：A→B→C（最後一步 X.X 秒前）」；`note()` 的去重要把這段拿掉再比。`tests/test_diag_166.py` 要 `startswith`＋格式。
  11. 信用卡對帳匯入帳單 CSV：`app-recurring.js`（`csvTable`／`csvAmount`／`csvDate`／`csvColumns`／`reconCsvRows`／`reconMatch`、`openCardRecon` 的 `applyCsv`／`paintCsv`／`addMissing`）。全在頁面裡跑，不經 API → 離線和用戶版自然能用。欄位用標題找（消費日／交易日、臺幣金額／金額、支出／存入、消費明細／摘要…），找不到就猜（日期最多的欄、數字欄）；日期支援 2026/12/05、2026-12-05、20261205、民國年、12/05（用帳單結帳日補年）；金額支援 `1,280`、`(120)`、`-120`、`CR`、`NT$`；UTF-8（有／沒有 BOM）或 Big5；比對＝金額相同、日期差 ≤7 天、各用一次、先比日期近的；只會打勾不會取消；帳單有而帳本沒有的列出（`補記` 開記一筆、預填日期／金額／備註、補完回到對帳）；「帳單金額填入 N」。`style.css` `.recon-csv`、`.recon-row.miss`（截圖發現那一列擠在一起才補）。
  12. 固定扣款提醒：`recurfind.suggest()` 每筆多 `changed_from`（最新一筆和前一筆金額不同）和 `late`（上個月有、這個月平常日子過了 3 天還沒有）；新的 `recurfind.rule_alerts()`（定期交易上次入帳（`last_posted`）之後，又手動記了同帳戶、同備註（沒有備註用類別）但金額不同的一筆，近 75 天；從沒入帳過的規則不提醒；key `chg|規則id|新金額`，「先不用」用同一個 `/api/recurring/suggest/dismiss` `{key}` 存進 `recur_dismissed`）；`GET /api/recurring/suggest` 回 `{items, alerts}`。前端 `recurData()`、`recurSeenKey()`（「先不用」記的是 key＋late 月份／changed 金額，所以又發生會再問）、`recurAlertBanner()`（「改成 N」＝讀 `/api/recurring` 找到規則、整份 PUT 回去只換金額）；總覽的 `todoBox` 多一格「定期交易金額」。離線：兩個寫入的路徑本來就在 `LOC_LOG`。
  13. 編輯一筆後可復原：`book.update_transaction()` 回 undo token（`_edit_all_snap()` 存整列 `_TX_COLS`＋標籤＋指向它的還款列的 `no_stats`／`no_budget`；`undo()` 多一個 `restore` 分支；`PUT /api/transactions/<id>` 回 `undo`）；`app.js` 儲存修改後 toast 帶 `undoAction`。**不會還原照片**（照片在 PUT 之後才上傳／刪）。離線：Pyodide 跑同一份程式，`app-local.js` 的 `/api/undo` 本來就會把還沒送出的紀錄拿掉。
  14. 用戶版備份提醒：`app-onphone.js` `phoneBackupBanner()`／`phoneBackupDownload()`（`pw_backup_at`／`pw_backup_first`／`pw_backup_snooze`；從沒備份過滿 7 天、上次超過 14 天；「晚點」暫停 3 天；只在 `window.PW_PHONE`）；設定頁的「下載備份檔」改用同一個函式；`app.js` 的 `todoBox` 多一格「備份」。
- 新測試：`tests/test_release_1815.py`（CSV 讀取／比對、對帳畫面（手機／電腦）、定期交易金額提醒 3 個後端、編輯復原後端 2 個＋畫面、備份提醒（手機／電腦）、報表圓餅↔長條不重畫、回答切半自動重問、診斷紀錄、磚塊淡化／幣別、最近的紀錄、範本收合）。修改的舊測試：`test_recurring_ui`（最近的紀錄）、`test_diag_166`（診斷多了「之前」）、`test_layout_1814`（報表更多選項的 toggle 競態改成等 `S.rpMoreOpen`；iPhone SE 的鍵盤測試先展開範本）、`test_phone_site`。
- 本機測試經過：第一輪三套（完整 1547 通過 4 失敗、cp950 1548 通過 3 失敗、沒有 Playwright 986 通過 1 失敗）失敗的是上面三個測試的更新（診斷、報表 toggle 競態、iPhone SE 範本收合）和最近的紀錄；其中**報表 toggle 是 1.81.4 就有的競態**（測試點了 summary 就馬上 `renderRoute()`，`toggle` 事件還沒來）。iPhone SE 那個抓到真 bug（見 4）。之後在最後的檔案上重跑：最後的檔案：①「模擬使用者電腦閒置測試」（用 `tools/pretest.py` 同樣方式做的副本、沒有真的設定檔）完整 1550 通過、1 失敗、31 略過——失敗的是 `test_pages_1808::test_transactions_compact_saved_filters_and_split[phone]`（精簡列高 77 > 60），電腦忙的時候切成精簡後馬上量、排版還沒穩；單獨重跑 3 次都過，已改成等到夠矮才量（最多 8 秒，等不到仍然失敗）；②cp950 完整 1551 通過 0 失敗；③沒有 Playwright 987 通過 594 略過。補跑：改動的 `test_pages_1808.py` 整檔 8 通過（沒有再整套重跑，只有測試檔改動、程式沒動）。
- **2026-12-11 20:29 使用者電腦收 1.81.5 的第一個包沒過**：①他電腦已經是 1.81.4（不是 1.81.3），更新包只認 1.81.3，17 個檔案被「先停下來」擋住——重做成 `base: ["1.81.3","1.81.4"]`、每個檔案 `base_sha256` 兩種都收（1.81.4 的雜湊取自 `/tmp/pending75/update.json`）；②收更新先跑「這次改到的部分」，`test_diag_166::test_a_page_cut_off_on_the_screen_is_noted_but_a_normal_leave_is_not` 失敗（`['cut-off','cut-answer']`）：重新整理時還在路上的回答被切斷，`apiNetGo` 把它當成「回答沒收完整」，記一行 `cut-answer` 並自動再問——真的程式問題，只是我的機器上沒踩到。修法：`app.js` 的 `pwLeaving`（`beforeunload`／`pagehide` 設 true、`pageshow` 設 false），離開頁面時被切的回答不記不重問，直接當連不上；新測試 `test_release_1815::test_a_page_that_is_being_left_does_not_note_or_retry_the_answers_it_loses`。**教訓：以後做更新包前先確認他電腦的版本，預設讓更新包同時接受前兩版；有重新整理／離開頁面的測試，要想到還在路上的請求。**
- **2026-12-11 20:37 使用者要求（錄影：編輯交易的金額、備註）**：記帳時所有要輸入文字的框，點進去游標都在最後面。**（20:40 使用者補充「整套軟體都是」→ 規則改放 `theme.js`，index 和配對頁都載入；`type=number` 的 5 個框〔結帳日／繳款日、分期期數、投資目標股票％／誤差〕沒有游標可放，改成 `type=text inputmode=numeric`）** 全頁的 `focusin` 監聽（原本寫在 `app.js` 的 `caretToEnd()`，現在是 `theme.js`）：input／textarea（排除 checkbox、radio、file、range、color、按鈕、日期時間、number、唯讀、停用）取得焦點後 0／40／120／250／400 ms 各把「沒有選取的游標」移到最後（手機會在取得焦點之後才把游標放在手指點的位置，所以要補幾次）；使用者之後自己移動游標或選取的文字不動。測試 `test_release_1815::test_a_text_box_puts_the_cursor_at_the_end_when_tapped_into`（沒有監聽時游標會停在第 2 個字，已驗證測得到）。這是全域行為，所以金額、備註、名稱、備忘……所有文字框都一樣。
- **這個重做的 1.81.5 包（含上面兩項修正／要求）的本機測試**：完整 1554 通過 0 失敗 31 略過、cp950 1554 通過 0 失敗、沒有 Playwright 988 通過 596 略過 0 失敗（前面「最後的檔案」那段是第一版包的數字）。使用者電腦可能是 1.81.3、1.81.4，或已經套了第一個 1.81.5 包又沒還原（再按一次收更新），所以更新包的 `base` 是 `["1.81.3","1.81.4","1.81.5"]`、每個檔案的 `base_sha256` 三種舊樣子都收（第一個 1.81.5 包的雜湊取自當時的 update.json）。
- 沒有雲端測試（GitHub 額度還沒恢復，`no_cloud`）；使用者電腦收更新時一定跑完整測試（閒置先測的副本現在有臨時設定檔）。
- 還沒做／可以再做（其中 CSV 看店名、外幣欄位、編輯復原含照片三項已在 1.81.7 做完）：CSV 比對遇到同金額同日多筆只會一對一配（不看店名）；帳單 CSV 的外幣欄位目前忽略（只用台幣金額欄）；固定扣款「這個月還沒記到」只看自動找到的（還沒變成定期交易的），定期交易本身會自動入帳所以不看；編輯復原不含照片；備份提醒是記在這支手機的瀏覽器裡（清掉瀏覽資料會重新計 7 天）。

---

## 1.81.4（2026-12-11；本機完整 1527 通過 1 失敗（`test_report_range_1772::test_last_30_days_and_custom_days[computer]`：測試看整份文件、剛好碰到畫面外正在重建的那一份，改成只看 `#view` 後補跑通過）、cp950 1528 通過 0 失敗、沒有 Playwright 976 通過 582 略過 0 失敗；之後只改了那個測試檔和 `release_notes.txt` 一句話，補跑讀到它們的 4 個測試檔：完整 35 通過、cp950 35 通過、沒有 Playwright 27 通過 9 略過；沒有雲端測試（額度用完——推 dev 之後確認，見這段最後）；更新包接受 1.81.3／1.81.2；這版改到測試工具（`tools/mobile_audit.py`、`tests/conftest.py`）和 `tools/build_phone_site.py`，commit 加 `[full]`）
- 1.81.3 已發佈（`Yeep112/tallomi` main，2026-12-11 11:40）。
- 使用者問「現在軟體有甚麼能改善的地方：排版、美觀、功能、操作流暢度」→ 做了一次稽核（工具都在雲端環境的 `/tmp/dev`、`/tmp/smooth_tools`，不在 repo）。量到的數字（1800 筆假資料、角色背景＋花瓣；手機 = 390 寬、CPU 放慢 4 倍）：
  - 換頁（手機，第一次／第二次）：大部分 65～250 ms／40～175 ms；最慢的是 標籤 248 ms（最長單一工作 130 ms）、報表 226 ms（107 ms）、月曆 198 ms，而且月曆第二次還是 175 ms（100 ms）。電腦全部 110 ms 以內、沒有長工作。捲動沒有掉格。開記帳視窗 35～54 ms。
  - 互動（手機）：交易「篩選」打開 99 ms（一個 102 ms 的長工作）；報表換圖表種類 100～180 ms（長條圖最慢）；標籤圖表切「兩者」342 ms。
  - 用戶版（Pyodide）：整個網站 21 MB，第一次打開下載約 19 MB（之後存在手機）；這裡第一次打開 6.7 秒、再打開 0.6～0.8 秒就有畫面、程式約 3.4 秒起來；換頁 40～180 ms；記一筆 15 ms。啟動畫面只有文字（載入程式…），沒有下載進度。
  - 排版（430×932）：報表的圖在 y=792（幾乎要捲一個畫面才看到；上面依序是標題、存成常用報表、圖表種類、年／期間／依、轉帳也算收支、摘要卡）；總覽 3.4 個畫面長，快速記帳磚塊在 y≈1400；手機只有交易頁有「＋」記一筆（`.fab` 在 app.js 的交易頁裡）。交易列一筆三行約 107 px，日期分組裡每筆還重複整個日期。頁首的三個圓鈕（隱藏金額／ⓘ／?）30×30、交易列勾選框 22×22、月份箭頭 33×36，都小於 36。記一筆視窗高 770 px、一欄一列；「支出／收入／轉帳」第三格被拉到最右邊。
  - 電腦 1366×768：交易頁要到 y≈690 才出現第一筆（記帳列＋篩選＋摘要佔掉約 85% 的畫面）。1920 寬：內容最寬約 1100～1440 px，右邊空 500 px 左右，表格的帳戶名稱卻被截斷。換匯頁、投資頁的說明文字各有 400～500 字。
- 稽核時發現的實際問題（已修，在這個版本）：用戶版的頁面如果在程式還在啟動時被重新整理（「立即更新」、往下拉、手機重新打開），新頁面的 worker 用 `ifAvailable` 要帳本的 Web Lock，舊頁面的 worker 還沒放開（多等 0.5～1.5 秒才放）→ 直接顯示「Tallomi 已經在另一個視窗開著」。實測 1.81.3：啟動中重新整理 6 次有 5 次出現；程式起來後才重新整理 5 次都正常。修法：`phone/phone-worker.js`、`app/static/local-worker.js`（電腦沒開也能用的那份，同樣寫法）要不到鎖時改成等（`AbortController`，最多 `LOCK_WAIT` = 10 秒，畫面寫「等上一個視窗關閉…」），還是要不到才 `BUSY`；不用 `steal`。修正後 6 次都正常（比平常啟動多 0.5～1.5 秒）。
- 測試：`tests/test_phone_reload_1814.py`（兩個 worker 的寫法；真的手機網站上啟動中重新整理 4 次＋閒置重新整理 1 次都要起來——用 1.81.3 的 worker 跑會失敗；真的開第二個視窗仍然被擋、第一個照常）。補跑有讀到這兩個檔案的測試（16 個檔）：完整 109 通過、cp950 109 通過、沒有 Playwright 71 通過 47 略過（第一次補跑時我在測試中途改了版本號，`test_publish_git_171` 因此失敗 6 個，檔案不動之後重跑 11 個都過——測試在跑的時候不要改 `app/config.py`）。（那時還沒跑三種模式的完整測試；全部做完後跑的結果在這一段的標題。）
- 使用者 13:05「好 都做 並給我更多建議」（上面稽核後列的清單全部做）、13:47 再貼 12 項（用新使用者的角度看公開版之後的建議；引用＝要做）、15:00 貼手機的診斷紀錄。三批都在這一版。
- **手機診斷紀錄（12/11 14:30 `error@transactions TypeError: null is not an object (evaluating 'S.st.cat_icons')（app-icons.js:63）`）**
  - 原因：`app.js` 的 `apiNetGo` 收到 2xx、但內容讀不完整（連線在前幾個位元組後斷掉：手機剛醒來、Tailscale 重新連線）時 `r.json()` 丟錯，舊寫法把它當成 `null` 回傳；`refreshNow` 就把 `S.st = null`。這時留著的交易頁還在畫面上，虛擬列表一捲動要畫新的列 → `catLook` 讀 `S.st.cat_icons` 出錯，之後每一下都錯，要關掉重開。
  - 重現：一般的慢／斷線重現不出來，要「回答說 OK 但內容被切掉」才會；`tests/test_cut_answer_1814.py` 用 `route.fulfill` 給切掉的內容，對 1.81.3 的程式 4 個都失敗（`S.st` 變 null、同一則錯誤訊息），改完都過。
  - 修法：`apiNetGo`：內容不完整（不是 204）→ 診斷紀錄記一則 `cut-answer`；GET 和帶 `client_id` 的 `POST /api/transactions`（重送不會重複）當成連不上（`gone()`，照原本的路走：顯示存好的畫面、之後再問）；其他修改丟 `err.unsure`（「已經送出，但電腦的回答沒有收完整…」）並在 0.4 秒後 `refresh()`，不自動重送。`refreshNow`：不是完整的 state（物件、有 `version`、`accounts` 是陣列）就丟 network 錯誤，不取代正在用的。開機那段吞掉的錯誤改成記進診斷紀錄；真的要清掉 `S.st` 時先丟掉虛擬列表、圖表並清空 `#view`。`app-icons.js` `catLook` 改成 `S.st` 沒有時不出錯。
  - 紀錄裡其他幾則：12/11 12:29 `remote-late 13.0 秒` 是電腦 12:24 才剛收完更新重開（PC log「Tallomi 1.81.3 serving」），手機用上次的畫面等到電腦起來——正常；12/7～12/10 的 `freeze@settings`／`slow-nav`／`cut-off` 都是 1.80.1 之前的版本留下的（1.80.1 已處理）。12/10 12:08 `slow-nav 11.0 秒…停住 4.3 秒（沒有在等電腦）` 沒有重現（那時是 1.80.9）；這版的「先顯示留著的畫面」「列表只畫看得到的」會讓這種情況更短，但沒有證據說完全解決，之後紀錄再出現要再看。
- **新功能（稽核清單的功能項）**
  - 信用卡對帳：`app/recon.py`（`statements(close_day, today, n=7)` 依結帳日切帳單週期、沒設結帳日用月份；`state()` 那一期的交易＋勾選＋帳單金額；`save()` 存在設定 `card_recon` = `{account_id: {statement_key: {ids, statement}}}`，每張卡只留最新 24 期 `KEEP_STATEMENTS`；「對完」是從交易算的，不另外存；`latest()` 給 `/api/cards` 的 `recon` 欄位）。`GET/PUT /api/card-recon`。前端 `openCardRecon(a, key)` 放在 `app/static/app-recurring.js`（一開始是新檔 `app-cards.js`，完整測試擋下來：用戶版網站的檔案數到 96，`test_phone_site`／`test_phone_stale_166` 要求少於 96——GitHub 網頁上傳一次約 100 個檔——所以併進「每月固定的事」這個檔；以後新功能也不要隨手加新的 static 檔，或先做「用戶版把 app-*.js 打包成一個檔」）；帳戶頁信用卡繳款每列的 `.card-recon` 按鈕（`reconButtonLabel`）。離線：`LOC_LOG` 加 `PUT /api/card-recon`，`locRemap` 把 `recon_ids` 裡手機暫時的交易 id 換成電腦的。
  - 自動找固定扣款：`app/recurfind.py` `suggest()`：同帳戶／類型／類別／備註，最近連續 ≥3 個月每月一筆、日期差 ≤6 天、金額最大／最小 ≤1.15（沒備註時要完全一樣）、最後一筆在 45 天內、沒有被現有定期交易涵蓋、不是代墊／繳卡費、不是封存帳戶，最多 8 筆；`dismiss()` 存設定 `recur_dismissed`。`GET /api/recurring/suggest`（`book.kept` 快取）、`POST /api/recurring/suggest/dismiss`（進 `LOC_LOG`）。前端 `recurSuggestBanner()`（總覽待處理的一行，不等這個請求：先畫，有新的才在頁面靜止時重畫；「先不用」記 `pw_recur_seen`）、`recurSuggestList()`（定期交易管理視窗裡，「轉成定期交易」開 `openRecurringEditor(null, onDone, seed)`）。
  - 用戶版股價：`app/pricefetch.py` `in_browser()`／`browser_online()`、`describe_net_error` 在瀏覽器裡分「沒有網路」和「瀏覽器擋住了」（`BROWSER_BLOCKED`）；`with_closing_table(market)`：台股抓不到即時報價時用 `market` 清單的收盤價（來源 `close`，畫面寫「收盤表」，`app-invest.js` 的 `OFFICIAL` 含 `close`）；只有瀏覽器版（`server.py` 的 `price_fetcher` 預設）用，電腦不變。**這裡的環境連不到 TWSE／Yahoo／github.io（proxy 403），真的手機上能不能讀到沒有驗證**（TWSE OpenAPI 的 CORS 也沒驗證）。
- **排版／美觀（第一批，`tests/test_layout_1814.py`）**
  - 手機報表：年／期間／依 一列（`app.js` 約 2611 行），圖表在第一個畫面。
  - 手機交易列：兩行（`table.by-day` 的 grid），日期分組下只顯示時間（年／月日／時間分開的 span）；勾選框的 label 填滿格子。
  - 記一筆（手機）：`app-tiles.js` `txFormPairs()`（欄位兩個一列）、`catQuickRow()`（常用類別一列）、`amountPad()`（內建數字鍵盤，`padWanted()`＝觸控且 `pw_keypad` 不是 0；設定 → 外觀 可關）；電腦沒有鍵盤和類別列。
  - 手機每頁的「＋」：`ensureFab()`（放在頁面外，一顆）。
  - 電腦交易頁：篩選一列、合計一行；`.main:has(> #view > .period-bar)` 在 1500px 以上放寬到 1520px。
  - 小按鈕的可點範圍（頁首圓鈕、月份箭頭、勾選框）、最小字 11 px（`test_nothing_is_smaller_than_11_px_and_small_buttons_take_a_finger` 跑 7 頁）。
  - 類別頁：每個類別的佔比條、手機新增表單收合（`app-categories.js`）；長說明 `hintFold()`（換匯、投資；`details.hint-fold`）；標籤操作一列（`.tag-acts`，`app-tags.js`）；月曆金額不超出格子。
- **流暢度**
  - `renderRoute()`：有留著的畫面（`routeSnaps`）時先放上去、`await painted()` 之後才換成新建的；第一次建的頁面在畫面外（`buildStage`，class `stage-build`、`data-first`），圖表等「上了畫面再做」的工作用 `onceShown(el, fn)`／`stageAfter(stage, my)`。
  - `app-list.js`：虛擬列表在畫面外不量高度；第一次只畫螢幕上的列（`eager`），緩衝的列等閒下來再畫。
  - `app-tags.js`：圖表在數字之後一個畫格畫。月曆的格子改成 flex 直排（畫面一樣，排版計算約 1/3）。`openDialog` 先 `lockScroll()` 再把視窗放進頁面。
  - A/B 量測（`/tmp/smooth_tools/bench2.py`，手機 390 寬、CPU 放慢 4 倍、各頁第一次打開的中位數 ms，1.81.4 對 1.81.3）：總覽 93／96、月曆 89／104、交易 87／126、帳戶 52／55、報表 110／126、類別 49／44、標籤 110／140、投資 83／92、換匯 92／92、代墊 54／54。中途量到退步（兩行的交易列讓一開始多畫約 50% 的列：交易 108～126 → 137～142；標籤 +15），所以才有上面列表和標籤的改法。
  - 量了但沒改好的：交易「篩選」第一次打開仍約 93 ms（一次強制排版）；報表換圖表種類是整頁重畫（100～180 ms）沒動；`digitsCache` 預先放常用幣別沒有實際幫助（成本移到第一次 `numFmt`），留著無害。
- **第二批 12 項（`tests/test_newuser_1814.py`）**
  1. 預設類別：`config.DEFAULT_CATEGORY_KINDS`（餐飲、交通、購物、居住、水電、娛樂、醫療、教育＝支出，薪資＝收入，投資／其他＝兩者）；`book.Book.__init__`：設定 `cat_defaults` 還沒有時，帳本沒有任何交易和類別才把預設放進 `categories`，並記 `cat_defaults` = "1"／"0"（舊帳本記 "0"、不動）；`app.book.SEED_DEFAULT_CATEGORIES`（`tests/conftest.py` 的 autouse 把它關掉，測試的帳本維持空的類別）。圖示：`app-emoji.js` 補關鍵字（🏠 居住、💡 水電、🎮 娛樂、💊 醫療…）。
  2. 類別磚塊不消失：`app-tiles.js` `STARTER_CATS`＋`tileOrder` 的 rank（用過的排前面，沒用過的預設類別照預設順序留著）。
  3. `dayPick(m)`：金額下面「今天／昨天／選日期」（`.day-pick`；和 `input[name=time]` 同步，時刻不變）；電腦記帳列也有。
  4. 復原：「已記下…」的 toast 帶「復原」（DELETE 剛記的那筆，「已收回剛剛記的那一筆」）。
  5. 第一次打開：`openDialog({ noFoot, headAct })`；`app-onboard.js` 不要底部那排、右上「之後再說」；`phoneStartup({ later })`＋`phoneInstallHint()`（`app-onphone.js`）讓加到主畫面的橫幅等新手設定關掉。
  6. 手機勾選：`holdSelect()`／`rowHold(t, sel)`／`selModePaint()`（`table.hold-sel`、`.selecting`；長按一筆進入多選，`.sel-slot { display: contents }` 讓 `.sel-bar` 仍然黏在上面）；類型欄在手機不顯示。「清除篩選」`clearBtn` 一開始就建、在 `load()` 裡切 `hidden`（篩選不重畫頁面）。
  7. 電腦磚塊 `minmax(112px, 1fr)`（1366 寬一列 5 個）；設定頁本來就是兩欄，使用者看到的「右邊全空」是視窗從手機寬度拉寬後沒重畫 → `PHONE_Q` 變化時重畫目前頁面（對話框開著或正在打字時不重畫）。
  8. `.seg.type-seg` 三格等寬。 9. `zeroTone`（MutationObserver：`.pos`／`.neg` 的字是 0 就加 `.zero`，灰色）。 10. 數字字型統一 `var(--sans)`（tabular-nums 留著）。
  11. `usageHint(key, text, cls)`：每行說明在這台裝置前 5 次打開 App 時顯示（`pw_hint_seen`），`tipsOff()` 時不顯示；用在帳戶磚塊、類別磚塊、交易長按提示。
  12. 用戶版載入進度：`phone/phone-worker.js` `say(type, m, p)` 回報已下載的比例和「已下載 x／y MB」，`phone/phone-boot.js` 畫進度條，`phone/splash.html` 的 `__BOOT_BYTES__`／`__BOOT_MB__` 由 `tools/build_phone_site.py` 填。
- **測試時學到的**：Playwright 的 `pg.evaluate("…")` 最後一個運算式如果是函式會被呼叫，要包成 IIFE；`renderRoute()` 在第一次建頁面途中被呼叫會讓 `#view.loading` 留著（已修：同頁換畫面時拿掉 `loading`，建議列等頁面靜止才重畫）；手機規則 `label:has(> input[type=checkbox]) { min-height: 32px }` 會蓋過自己的列高，要用更具體的選擇器（`.recon-list > label.recon-row`）。
- **先跑一輪完整測試找被影響的舊測試（15:26～16:03，18 個失敗，全部處理）**
  - `test_categories::test_built_in_suggestions_only_until_something_exists`：內建建議改中文 → 測試改成 薪資／餐飲／投資。
  - `test_guide_1740[phone]`：手機的「＋」現在在頁面外（`body > .fab`），`guideFind` 只在 `#view` 裡找 → `at` 可以寫 `doc: true`（整份文件裡找）；「這頁可以做什麼」同時補上：手機「一次改很多筆」改成長按的說法（電腦版另一條）、每一頁都有的「記一筆（＋）」、帳戶頁「信用卡對帳」、定期交易的「看起來每月固定的」；小提示 `select` 在長按模式下換說法（`textOf`）。
  - `test_look_1807[computer]`（總覽字級不超過 5 種）：電腦磚塊我用了 14.5／17／11.5 px 三個新字級 → 改回總覽原本的 13／16／12（和手機磚塊一樣）。
  - `test_mobile_audit` 兩個：記一筆視窗裡縮成 1 px、只給螢幕閱讀器讀的欄位名稱被當成「字被切掉」→ `tools/mobile_audit.py` 的 clip 檢查略過 1×1 px 的元素。
  - `test_phone_site`／`test_phone_stale_166`：用戶版網站 96 個檔（上限 95）→ `app-cards.js` 併進 `app-recurring.js`（見上）。
  - `test_readability_1790[anime]`、`test_views_1775::test_saved_reports[phone]`：手機報表的「更多選項」在照片背景上沒有底 → `skin.css` 給 `#view > .rp-more` 玻璃底（裡面的 `.tr-switch` 不再疊一層）；測試在手機先點開「更多選項」再按「＋ 存成常用報表」。
  - `test_recurring_ui` 兩個、`test_ui_149／150／151／152／153`：對帳的手機規則寫成 `@media (max-width: 720px) {`，沒走共用的手機條件 → 改成共用的；`rowOpen` 的接線斷言改成新的寫法（`sel && holdSelect() ? rowHold(t, sel) : rowOpen(t)`）。
  - `test_report_range_1772[phone]` 兩個：手機要長按才有勾選框 → 新的 `tests/hold.py`（`tick_rows(pg, rows, n)`：需要長按的地方用長按＋點，其他地方直接勾；`needs_hold`／`press_and_hold`／`tap`），報表明細裡那行說明在手機改成「長按一筆可以多選…」（`app-extras.js`）。
- **截圖檢查後再改的**
  - 電腦磚塊：`minmax(112px, 1fr)` 在照片外觀 1366 寬只排得下 4 個（格線 596 px，差 4 px）→ `minmax(max(104px, calc((100% - 50px) / 6)), 1fr)`：1280／1366 一列 5 個、1500 以上 6 個、最多 6 個（`test_the_tiles_of_a_new_book` 量 1280／1366／1920）。兩欄剛出現的寬度（1180～1270，照片外觀到 1340）還是 4 個。
  - 記一筆（矮的手機）：375×667 時數字鍵盤蓋住一鍵類別那一列（360×640 整列蓋住）→ `amountPad` 的 `fit()`：鍵盤出現時把表單往上捲剛好夠的距離（最上面的範本列先出去），而且不會把金額捲出畫面；600 px 以下按鍵 36 px。`test_the_pad_never_sits_on_the_day_and_category_rows`（390×844 不動、375×667、360×640、375×553）。
  - 對帳視窗上面兩格在手機本來就是一格一列（`.dlg-body .grid2` 的規則），拿掉沒有作用的 `1fr 1fr`。
- **沒做／要留意**：報表換圖表種類仍是整頁重畫；交易「篩選」第一次打開約 93 ms；用戶版即時股價沒有在真的手機上驗證；用戶版網站檔案數 95（上限 95），再加 static 檔之前要先把 `app-*.js` 打包；12/10 那則「停住 4.3 秒（沒有在等電腦）」沒有重現。
- **三種模式同時跑時抓到的互相干擾（已從根本修掉）**：第一次三套同時跑（16:26），沒有 Playwright 那套的 `test_remove_download_1766::test_a_download_copy_the_shortcut_still_opens_is_not_offered` 回 200（要 404）。原因：Windows 上每個測試有自己的 `%APPDATA%`（`conftest._never_touch_this_pc`），其他系統的安裝資料夾卻是 `~/.pennyworth`——同一台機器上每一套測試共用，而且就是跑測試那個人真的資料夾（這裡 `/root/.pennyworth/pennyworth.db` 每次測試都被寫到）。另一套的 `test_autostart` 剛好在這個測試寫完 `program_location.txt`、還沒發請求之前改寫了它。修法：`tests/conftest.py` 新的 session fixture `_a_data_folder_for_this_run`：不是 Windows、也沒有指定 `PENNYWORTH_DATA_DIR` 時，這一輪用 pytest 這輪資料夾裡的 `installation…`（跑完一起刪）。改完後跑測試不再動到 `~/.pennyworth`（比對 mtime 確認）。那一輪另外兩套跑到 18% 時停掉（還沒有失敗），改完三套重新從頭跑，結果在標題。
- 最後一輪完整測試唯一的失敗 `test_last_30_days_and_custom_days[computer]`：`select[name=rp-month] option:checked` 找到 2 個。換期間會整頁重畫，新的一頁先在畫面外（`buildStage` 的那一份，還在同一份文件裡）建好再換上；測試等「任何一個 `.chart-box .total` 出現 6,160」，等到的是畫面外那一份，下一行就同時看到兩個選單。三輪裡出現一次（cp950 那套和先跑的那一輪都沒有）。這個測試檔的選擇器全部改成只看 `#view`；再同時跑三次都通過。寫新的畫面測試時，換頁／重畫後的檢查一律加 `#view`。
- 用戶版手動檢查（真的手機網站、程式在 Pyodide 裡跑，390×844）：新帳本是中文預設類別；`PUT /api/card-recon` 存得進去、對帳視窗打得開；`/api/recurring/suggest` 找得到連續四個月的房租。網站 95 個檔。
- 發佈狀態（17:22）：`tallomi-dev` main `e85126c`（`[full]`）；雲端 run 48752932525 沒有開跑（GitHub 回付款／spending limit，job 沒有任何步驟）→ 更新包的 ci 寫 `no_cloud`。更新包（46 個檔，只接受 1.81.3——使用者電腦確定是 1.81.3：公開 repo 的 main 是它 11:40 發佈的 `Pennyworth-1.81.3.zip`，內容和 `/tmp/sim1813` 逐檔相同）推到 `Yeep112/tallomi` 的 `pending`（`d235473`）；抓回來比對相同；用 GitHub 給的 zip 在 1.81.3 的副本上模擬收更新，結果和 dev HEAD 的檔案完全一致（`([], [], [])`）。等使用者雙擊 `D:\pennyworth\receive_update.bat`（會問一次「沒有雲端測試」要按 Y）。這一段是推 pending 之後才補的，更新包裡的開發紀錄沒有這一條。

## 1.81.3（2026-12-11 11:40；本機完整 1456 通過 1 失敗 → 修好補跑、cp950 1457 通過 0 失敗、沒有 Playwright 957 通過 530 略過 0 失敗；完整那輪 `test_ui_153::test_page_swipe` 收到一則「字串當 JavaScript 執行違反 CSP」的 page error（測試自己用 `pg.evaluate("…")` 輪詢、剛好碰到換頁；程式本身沒有任何 eval），改成忽略這一則、另加 `test_no_string_is_ever_run_as_code` 確保程式和手機網站的 JS 都不把字串當程式跑，補跑三種模式都通過；沒有雲端測試（額度用完）；更新包接受 1.81.0／1.81.1／1.81.2；1.81.2 在使用者電腦收更新時「先跑上次沒過的」就沒過 → 沒有發佈（檔案已套用），使用者按 N）
- 使用者電腦 10:01：`test_pages_1810::test_overview_todo_week_and_month_end_and_the_calendar[phone/computer]` 第 159 行 `'房租' in ''`：點月曆的日子後，那天的清單 `.cal-up-list` 在 `.cal-day` 裡，`.cal-day` 有 `content-visibility: auto`，在畫面外（電腦版本來就在下面；手機版會平滑捲動，還沒捲到）時 `inner_text()` 是空的。我這裡剛好過。改成 `text_content()`（不管捲到哪都讀得到頁面裡的字），同一個測試裡其他讀總覽卡片／月曆的地方也一起改。
- 同時發現：26 個測試檔把截圖存到固定的 `/tmp/xxx.png`（我自己看畫面用的），在 Windows 上就是 `D:\tmp\xxx.png`，跑完留在使用者電腦，違反「測試暫存用完就刪」。新增 `tests/shots.py` 的 `shot(name)`（存在這輪 pytest 的 basetemp/shots，整輪結束跟著刪；`conftest.py` 的 `pytest_configure` 把 config 放在 `sys._tallomi_pytest_config` 讓它找得到），所有 `path="/tmp/…"`／`path=f"/tmp/…"` 改成 `path=shot(…)`；1808～1811 的幾個「只為了截圖」的 `if pg.phone: pg.screenshot(...)` 直接刪掉。規則寫進 CLAUDE.md／AGENTS.md。
- 使用者引用建議「不靠雲端額度的測試：讓 Windows 完整測試改在你電腦閒置時自己跑，不用等 GitHub」→ 閒置時先測試（新檔 `tools/pretest.py`；`app/ownerpending.py` 的 `idle_seconds()`／`on_mains()`／`pretest_due()`／`pretest_tick()`／`watch_pretest()`／`_pretest_brief()`（status 多了 `pretest`）；`run.py` 啟動；`receive_update.pretest_result()`／`_tests_here()`；book `pretest_idle`／`set_pretest_idle`，prefs `pretest_idle`（預設開），PUT settings；設定 → 發佈新版本 顯示背景測試狀態＋開關）。副本放程式資料夾旁的 `tallomi-pretest`（不放 `tallomi-update-backups`，那裡會被其他測試讀到）；同時只跑一個（`tallomi-pretest.lock`，3 小時算殘留）；暫存 `TEMP`／`--basetemp` 都指到那個資料夾、跑完整個刪。沒有 Playwright 不跑（畫面測試會略過，等於沒測）。收更新時：指紋相同且通過 → 直接發佈；沒過 → 立刻列出、問要不要在這裡重跑（N 就停）；指紋不同 → 照常跑。測試：`tests/test_pretest_1813.py`。
- 這版改到收更新（照規則該雲端 `[full]`，額度用完；每天 14:13 的排程會補測）。

## 雲端補測（2026-12-11 10:05）
- 使用者引用建議「雲端測試要補」。10:03 手動觸發一次 full（run 48695173104）：GitHub 仍回付款／spending limit，job 沒有開跑 → 額度還沒重置。
- 設了每天 14:13（台北）的排程「Tallomi 雲端完整測試補測」：每天觸發一次 main 的 full；還沒重置就只回一行；開跑了就等結果、回報（失敗只分析不改）並把排程關掉。額度重置後發的第一版 commit 仍要加 `[full]`。

## 1.81.2（2026-12-11 02:40；本機完整 1447 通過 0 失敗、cp950 1447 通過 0 失敗、沒有 Playwright 947 通過 530 略過 0 失敗（第一輪沒有 Playwright 抓到新測試用了 Pillow，改成標準函式庫做 PNG）；這輪跑到一半加了「收更新預計還要幾分鐘」和規則文字，照新規則補跑收更新相關與讀 CLAUDE.md 的 17 個測試檔＋`test_eta_1812`：完整 116 通過、cp950 116 通過、沒有 Playwright 85 通過 34 略過；沒有雲端測試（額度用完，這版改到收更新照規則該跑 `[full]`，額度重置後的第一版補）；使用者電腦 1.81.1 測試沒過、沒有發佈（檔案已套用），更新包接受 1.80.8／1.81.0／1.81.1；使用者引用 1.81.1 的五項建議＋用戶版頭像、下方選單左右滑、整列展開、預計時間）
- 到價每小時：`fxalerts` 多 `hourly_on`／`set_hourly`／`watched`；`FxAuto.run_if_due` 之後呼叫 `alert_hour_if_due()`：打開才做、`status["alert_at"]` 記上次，最多每小時一次，只讀有提醒的幣別（`fetch_web_rates` 存好就比對），然後 `tell_alerts()`。換匯頁提醒區多「每小時檢查」勾選。
- 0050 含配息與期間：`market.parse_yahoo_history` 存 Yahoo 的 `adjclose`（`adj`；舊的快取沒有就退回收盤價並寫明沒算配息）。`invBenchBox()` 改寫成可選期間：期間開始晚於第一次買進時，用那天以前的買賣算出各股持股，再用各股自己的走勢（`/api/market/history`）取那天收盤價當期初市值，兩邊都當作那天投入；期間內的股利也算進你這邊。
- 報表圖片：`reportImage()` 讀圖例列的 `.cico`（底色、`img.emo` 或文字表情）和 `.lg-dot`，畫在每一行前面；文字用 `txt()`（拿掉 ⓘ 缺匯率之類的小按鈕、幣別前加空格）。先試 `navigator.clipboard.write`（電腦的 WebView2 和手機瀏覽器大多可以），電腦再存到匯出資料夾，toast 附「打開資料夾」不再自動打開。
- 分期付款：`app/installments.py`（新檔）。一筆分期＝一個每月、到最後一期結束的定期交易（所以每期自己入帳，月曆、月底預估也看得到）；整數金額用整數元分（銀行也是），零頭另外記成第一期、定期交易從第二期開始。設定 `installments` 記住哪些定期交易是分期；`left()` 算每個分期還剩幾期、多少錢，`book.cards()` 的 `installments_left` 算進 `used_pct`。帳戶頁信用卡列多「＋ 分期」（`openInstallment()`，即時算每期多少）和「分期中：… 還有 N 期」。
- 使用者電腦收 1.81.1 時 4 個測試沒過（沒有發佈）：`test_pages_1810` 讀「月底預估」的文字時那一塊在畫面外，`content-visibility: auto` 沒畫的內容 `innerText` 是空的（使用者電腦字比較高，區塊被擠到畫面外）→ 先捲到那一塊再讀；`test_report_detail_1771` 按「長條圖」後只等「不能隱藏的色點」出現，但圓餅圖只有一項時（1.80.9）本來就有這種色點，慢一點的電腦在長條圖畫好前就檢查了 → 改成等圖表真的變成長條圖。
- 報表圖片：抓到 `reportImage()` 裡讀文字的小工具 `txt` 被同名的變數（表情文字的元素）蓋掉，存圖會失敗（「txt is not a function」）→ 改名 `readText`；複製到剪貼簿最多等 2 秒（會跳權限詢問或卡住的瀏覽器就跳過）。
- 使用者：另一支 iPhone 15 Plus（iOS 27.2.1）看不到頭像、版面要改。電腦的 phone_diag.json 裡只有使用者自己的 iPhone（iOS 18.7），沒有那支手機的紀錄 → 那支手機不是透過這台電腦在用（很可能是用戶版，帳本在手機裡，電腦上傳的照片本來就不在）。已問使用者是哪一種。這版先在 設定 → 角色圖片 加一行頭像狀態（`skinAvStatusPaint()`：顯示中哪一張／還沒有照片（用戶版要在手機上傳）／電腦沒開手機沒存／目前用的放法沒有頭像／哪幾張讀不到和原因），截圖那一行就知道原因。430×932 各頁截圖：每週摘要「平常一週」的金額取整數。
- 使用者回答：那支 iPhone 15 Plus 是「從網站加到主畫面的用戶版，帳本存在她自己手機裡」。找到原因：用戶版的角色圖片存在手機帳本（頁面裡的 Pyodide 程式）裡，頁面的 `fetch('/api/…')` 有 `phone-boot.js` 轉給程式，但 `<img src="/api/skin/images/…">`、`<video>` 不經過頁面的 fetch，直接去 GitHub Pages 要 → 404，所以用戶版從來沒顯示過任何角色圖片（不分機型）。修法：`phone/phone-sw.js` 的 `pic()` 接住這種請求，用 `postMessage({type:'pw-pic'})`＋`MessageChannel` 請頁面用自己的程式回答（等最多 60 秒，程式在開機），答案存進 `tallomi-phone-skin`（圖片名稱就是內容的 hash，不會變；`activate` 只清 `pennyworth-phone-*`，所以更新版本不會清掉），下次打開不用等程式；影片的 Range 從存好的那份切。帳本有 PIN 鎖時程式回 401，不存。`phone-boot.js` 的文字答案快取原本會把圖片當文字存、程式還沒起來時當 JSON 回答 → 圖片不進快取（`isPic`）。第一次打開時 service worker 還沒接手，那時要的圖會失敗：`controllerchange`（第一次）發 `pw-pics-ready`，`app-skin.js` 清掉「讀不到」的紀錄、重設壞掉的 `<img>`、重新套用。測試 `tests/test_phone_pics_1812.py` 用真的手機網站（Pyodide）上傳一張圖再用 `<img>` 讀：1.81.1 的 service worker 是 `error`，新的是 40x30，重開後從存好的那份讀。
- 使用者（截圖是自己的手機，頭像正常）：「下面介面僅顯示5個外 左右滑要能看到全部的介面」。1.80.7 把下方選單改成 4 頁＋更多、其他頁藏起來；這版其他頁接在 4 頁後面（`applyNav()` 給 `--nav-order`，CSS `order`），每格 20% 寬可以左右捲，「更多」`position: sticky; right: 0` 固定在最右邊（底色不透明，頁面從它下面滑過），右邊的「›」淡出移到「更多」左邊；`navReveal()` 扣掉「更多」的寬度把目前這頁捲進畫面；目前這頁的分頁自己亮，「更多」不再一起亮。「所有頁面」說明改寫。`test_look_1807` 跟著改（看得到的是 總覽／月曆／交易／報表／更多，選單可以捲；在帳戶頁時帳戶分頁亮起、在「更多」左邊）。電腦版不變。
- 使用者錄影（設定頁）＋「展開可以做成點整列都可以展開或收起嗎」「所有功能都要能讓用戶版使用」「以後都要記得檢查」（規則寫進 CLAUDE.md／AGENTS.md）：
  - 錄影裡 設定 → 外觀「跟著系統的深色模式」下面有「null」：`paintLook()` 的 `replaceChildren(…, lk.auto_dark ? … : null, …)`。這類問題已出現好幾次，改成在 `app.js` 開頭把 `replaceChildren`／`append`／`prepend`／`before`／`after`／`replaceWith` 包一層（和 `h()` 一樣去掉 null／undefined／false、展開陣列；沒有這些時直接呼叫原本的，不多花時間）。
  - 整列可點：交易的日期列 `dayHeadRow()` 的 `tr` 點任何地方都等於按日期（列裡的其他按鈕不算）；投資「已清空的標的」按鈕整列寬；`.inv-note-fold`／`.cm-quiet` 的 summary 從小膠囊改成整列。其他 `details` 的 summary 本來就是整列。
  - 用戶版稽核（`/tmp/dev/phone_audit.py`，不在 repo）：真的手機網站上開每一頁、讀 1.80.9 起新增的 API，都正常；另外找到收據照片 `/api/receipts/<id>` 也是 `<img>`／新分頁直接去網站要 → `phone-sw.js` 一起轉給頁面（收據的編號不是 hash，不存）；用戶版點收據不開新分頁（新分頁沒有程式）。股價、走勢在這個環境沒有網路，沒辦法確認用戶版能不能讀到（瀏覽器直接讀 Yahoo／證交所可能被 CORS 擋），列在待確認。
  - 新的固定檢查：`tests/test_phone_pics_1812.py::test_every_page_and_the_new_answers_work_on_the_phone_version`（每頁沒有錯誤、沒有 null／undefined；新 API 都回 200）。
- 使用者：「過程中會增加新功能，已經跑過的測試是不是可以跳過」→ 規則寫進 CLAUDE.md／AGENTS.md：跑到一半又改程式時不整套重跑，這輪跑完後只補跑改到的部分（三種模式），開發紀錄寫明哪些是補跑。
- 使用者引用建議「收更新可以顯示預計還要幾分鐘」：`receive_update.run_logged()` 讀 pytest 進度行結尾的 `[ 14%]`，畫面上那一行後面加 `eta_text()`（已跑時間 × 剩下 ÷ 已完成；10% 以前以上次這台電腦跑完整測試的時間為主，之後逐漸改看這次的速度）；報告檔照舊只寫 pytest 原本的內容（失敗原因從報告讀）。整套跑完（通過或有失敗）把花的秒數存在 `tallomi-update-backups/test-times.json`（`updatestore.prune` 不認得的檔案不會刪）。改到收更新：照規則這版要雲端 `[full]`，但雲端額度用完。
- 測試：`tests/test_pages_1812.py`、`tests/test_phone_pics_1812.py`、`tests/test_rows_1812.py`、`tests/test_eta_1812.py`。

## 1.81.1（2026-12-11 00:40；本機完整 1429 通過＋2 個、cp950 1429 通過＋2 個、沒有 Playwright 941 通過 519 略過＋1 個，都是新測試或舊測試要改穩：`test_rate_alerts` 在 23 點後用「再過一小時」測同一天會跨到隔天（測試寫錯，改成清掉當天紀錄再測）；手機的到價橫幅測試從換匯頁用同一頁改網址到總覽，忙的時候頁面還在用舊的狀態，改成重新打開；`test_pages_1809` 的角色圖片收合要等存進 localStorage 再重新整理，「打開後不重畫」不算另一個設定頁在畫面外載入的區塊（行事曆段落的「讀取中…」）。改完三套同時重跑 3 次都通過。完整測試跑到一半時改了類別 12 個月視窗的顯示（平均取整數、長條上的數字用「千／萬」、拿掉多出來的 null）和換匯提醒空清單的 null（新增測試抓這兩個），之後在三種模式重跑受影響的測試（版面稽核、可讀性、1808～1811、類別、ui_149～151、save_nowait：完整 91 通過、cp950 91 通過；沒有 Playwright 整套 942 通過 520 略過）；沒有雲端測試（額度用完）；使用者引用的新建議第二批：到價提醒、換匯比成本、投資比 0050、手機持股一行、信用卡額度、報表存圖、類別走勢、標籤外幣合計）
- 到價提醒：`app/fxalerts.py`（新檔）。提醒存在設定 `fx_alerts`（最多 20 個，`clean()` 驗證幣別、方向、匯率）；`book.fetch_web_rates` 有存到新匯率就 `check()`：「低於」看最近一天各銀行最新的**賣出價**取最低（你買外幣的價），「高於」看**買入價**取最高；同一個提醒一天只記一次，記在 `fx_alert_hits`（最多 30 筆）。總覽「待處理」裡的 `fxAlertBanner()` 顯示兩天內沒按「知道了」的；電腦上 `FxAuto.tell_alerts()` 用 tray 跳 Windows 通知（`run.py` 在 tray 起來後設 `fxauto.notify`；手動「立即從官網更新」後也會叫一次）。
- 換匯比平均成本：`paintCostCmp()`，用 1.80.8 的 `/api/fx/cost`；買外幣顯示比平均成本便宜／貴多少，賣外幣再用填的金額算這次大約賺賠。抓到的 bug：`replaceChildren()` 收到陣列會變成文字 `[object HTMLElement]`，改成展開。
- 跟大盤比：`invBenchBox()`。每筆用台幣付款的買賣都複製成同一天、同金額的 0050（`/api/market/history`，第一次買進在一年內用 1y、更早用 5y），兩邊投入和拿回的錢一樣，只比較現在：你的庫存市值（已扣預估賣出費用）＋股利 vs 0050 單位數 × 現價。0050 的配息沒算（價格走勢不含配息）。走勢在頁面裡留 10 分鐘（頁面上方常重畫）。
- 手機持股一行：`tr.inv-pos` 的名稱格多一行 `.inv-oneline`（市值、報酬率、「詳細」），沒展開時手機 CSS 藏起其他格；展開狀態 `pw_inv_wide`。
- 信用卡額度：`card_cycles` 每張卡可多 `limit`（> 0），`cards()` 用現在的餘額算 `owed_now`、`used_pct`；帳戶頁卡片多額度條，`cardsBanner()` 90% 以上提醒。
- 報表存成圖片：`reportImage()` 把報表的重點數字、每個圖表的標題、canvas 和圖例文字畫到一張 1080 寬的 canvas；電腦 `POST /api/export/image`（檢查 PNG 開頭、最大 20 MB，存到匯出資料夾，然後打開資料夾），手機或連線的手機用 `navigator.share`，不支援就下載。
- 類別平均每月：`reports.category_history()`（最近 12 個月，含子類別；平均只算第一次使用之後、而且不含還沒過完的這個月），類別列的名稱可以點（`openCatHistory()`）。
- 標籤外幣合計：`tag_summary` 多 `foreign`（每種外幣的支出原幣合計、換算本位幣、筆數），標籤頁顯示在預算下面。
- 測試：`tests/test_pages_1811.py`。

## 1.81.0（2026-12-10 23:10；本機完整 1420 通過＋2 個（`test_ui_149` 檢查舊的 `summary: () => overviewTop` 寫法，這版改成 async 加月底預估；`test_save_nowait_1793` 三套同時跑時「同步中」小圓標消失後馬上查還沒寫進帳本——小圓標不算正在送的那筆，改成等它送到再確認只有一筆，三套同時重跑通過）、cp950 1420 通過＋2 個（同一個 `test_ui_149`；`test_pages_1809` 的「打開後不重畫」在忙的機器上從切換頁面就開始計時，改成從頁面畫好才開始算），重跑通過；沒有 Playwright 936 通過 515 略過＋1 個（`test_ui_149`），重跑通過；沒有雲端測試（額度用完）；使用者引用的新建議第一批：全站算式／每週摘要／先畫看得到的、總覽月底預估／待處理 N 件、月曆未來淡色；第二批（到價提醒、換匯比成本、投資比 0050、手機一行、信用卡額度、報表存圖、類別走勢、標籤外幣合計）排 1.81.1。1.80.9 的開發紀錄時間原本寫 23:10，實際約 22:00，已更正）
- 金額算式：伺服器 `money.eval_amount()`（遞迴下降，只認數字、+ − × ÷ 和括號，全形也認；除以 0 給清楚的錯誤；`Decimal` 直接讀不了才試，所以原本的數字、`1e3` 都照舊），所以算式就算直接送到電腦也會算好。前端 `amountExpr()` 一樣的規則，`isAmountBox()`＝`inputmode=decimal` 或名稱是 amount 的欄位；`change`／Enter 在捕捉階段先換成結果並發 `input` 事件，欄位自己的處理看到的就是結果，另外跳一個「120+35 = 155」的提示。手機數字鍵盤沒有運算符號：`calcKeys()` 在觸控裝置上、金額欄有焦點時，於畫面底部（`visualViewport`）放一列按鍵；在對話框裡時放進對話框（對話框在最上層，放在 body 會看不到）；`pointerdown` 時 `preventDefault` 讓欄位不失焦。
- 每週摘要：`reports.week_summary()`（上週一到週日 vs 前 4 週平均；類別比平常多 10% 以上或平常沒有的才算「多在」；子類別算進上層；轉帳、代墊不算）。總覽最上面的 `weekCard()`，和其他區塊同時問；`pw_week_seen` 記這週已看過，`pw_week_off` 關掉（設定 → 外觀「每週摘要」）。上週沒花錢就不出現。
- 月底預估：`app/forecast.py`（新檔）`upcoming()` 用定期交易的 `next_due`／`freq`／`anchor_day`（`recurring.next_date`）展開每一次，加上信用卡：這期的繳款日和還差的金額，之後幾個月的同一天（金額不知道，`known: false`）；`month_end()` 加總明天到月底，轉帳不算、刷卡付的定期支出不算（帳戶在 `card_cycles` 或名稱像信用卡）。前端 `monthEndCard()` 用總覽本來就有的「現金與銀行」（`wealthParts().cash`）減掉、加上，放在 summary 區塊下面；沒有預計的就不出現。
- 待處理 N 件：`todoBox()`，兩個以上的提醒合成 `details.todo-box`（預設收起，列出種類；有 `.late` 的用紅邊），一個時照舊。
- 月曆：`calFetch` 多問 `/api/upcoming`（明天起到這個月格子的最後一天），跟著月份快取；沒有交易的未來日子格子裡放 `.cal-up`（淡色虛線框，支出／收入合計，金額未知的信用卡寫「繳」），點那天在明細上方列「預計（還沒發生）」，月曆合計下方 `calUpSum()`。
- 先畫看得到的：用 CDP Tracing 看長任務，總覽和月曆都是把整頁放進畫面後的那一次排版最久（總覽約 190 ms／4× CPU），所以總覽第 3 個以後的區塊和 `.cal-day` 用 `content-visibility: auto`（`contain-intrinsic-size: auto 320px`，看過就記住大小）。同一頁冷開 6～8 次取中位數（`/tmp/smooth_tools/bench.py`，不在 repo）：總覽最長卡頓 67～113 → 0～69 ms，月曆 71 → 62 ms；交易的長任務在虛擬列表第一次量位置（`offsetY` 的 `getBoundingClientRect`），本來就只畫看得到的列，數字在雜訊範圍內沒有變。
- 測試：`tests/test_pages_1810.py`。

## 1.80.9（2026-12-10 22:00；本機完整 1410 通過＋2 個要跟著改的舊測試（`test_phone_smoothness` 原本規定有圖表的頁面不能保留畫面；`test_pull_refresh_1730[reports]` 從 y=230 往下拉，手機報表的圖表種類改成一列後那裡變成「月」的選單，選單上的拉不算重新整理：改成找一個空白處開始拉），兩套重跑都通過；cp950 一樣 1410＋同樣 2 個，重跑通過；沒有 Playwright 931 通過 510 略過＋1 個（同一個 `test_phone_smoothness`），重跑通過；沒有雲端測試（額度用完）；使用者電腦 1.80.8 已在 20:57 發佈（1403 通過），更新包從 1.80.8 做起；整份介面建議的第三批（報表／類別／標籤／設定）＋使用者引用的「常用篩選拖曳排序」「報表／標籤第一次打開太慢」。使用者又引用了一批新建議：排 1.81.0（全站算式、每週摘要、先畫看得到的、總覽月底預估、待處理 N 件、月曆未來淡色）和 1.81.1（到價提醒、換匯比成本、投資比 0050、手機一行、信用卡額度、報表存圖、類別走勢、標籤外幣合計））
- 報表：圖表頁也保留畫面：`snapCanvases()` 離開時把每個 canvas 用 `drawImage` 複製成 `canvas.snap-pic`（原本有圖表的頁面 `routeSnaps` 一律不存，回來要重等）。圖表種類 8 個分三組（`.rp-gap`），手機改成一列左右滑（`rpKindInView()` 把選中的捲進畫面）。只有一項時 `.one-group` 一行字（`legendList(..., null, ...)`）。年度回顧：`reports.year_review()`（今年和去年 1/1 到同一天比；轉帳、代墊不算；`GET /api/reports/year`），前端 `drawYearReview()` 放在 `app-compare.js`（不新增檔案，免得改 service worker 清單）。
- 首開速度（手機 CPU 4×、1500 筆）：用 CDP Profiler／Tracing 看，JS 本身不多，主要是排版：`viewEnter()` 讀 `offsetWidth` 強迫整頁排版（約 40 ms），改成切換兩個一樣的動畫名稱（`v-alt`）；`css()` 的顏色快取因 `window.scrollTo(0,0)` 觸發 `is-scrolling` class 而每次換頁都失效，改成不看暫時的 class（`CSS_MEMO_SKIP`）。報表最長卡頓 0.22 → 0.12 秒、標籤 0.19 → 0.17 秒；第一次畫好仍約 0.30～0.35 秒（主要是 Chart.js 建圖和排版），回來時有保留畫面。
- 類別：`GET /api/categories/month`（`reports.month_by_category()`，不合併子類別、不限 8 項），每列「本月支出 X」＋預算條（`tile-bud`）；資料存在 `pw_cat_month`，下次先顯示再更新；還沒到時預算條先留位置。子類別：`book.cat_parents()`／`set_cat_parent()`（設定 `cat_parents`，一層；`_follow_category` 讓改名、合併、刪除跟著走），`breakdown(roll=True)` 把子類別算進上層（`members`＋`subs`，詳細頁的成員列表標題改成「X 和它的子類別」；總覽磚塊和預算也跟著算進上層），`year_review` 也是。`category_info` 多 `last_used`（`MAX(time)`）和 `parents`；半年（183 天）沒用、沒預算、沒子類別的收進 `details.cm-quiet`。
- 抓到的 bug：類別頁一開始用 `view.querySelectorAll` 找列來更新數字，但 `view` 是建頁面的暫存盒子，頁面搬到畫面上後就找不到；改成保留列的參照。
- 標籤：筆數改 `.tag-n` 小圓標；選中的標籤原本沒有任何樣式，加上亮起；`tagSpan()` 日期分兩段 `nowrap`；標籤預算 `book.tag_budgets()`／`set_tag_budget()`（`PUT /api/tag-budgets`、state `tag_budgets`），`tagBudgetBox()`；`pw_tag_sel` 記住上次的標籤；平均每天取整數。
- 設定：開頁 0.45 秒後的重畫是「最近改過」在電腦回答後整個重畫，改成內容一樣就不動（`painted` key，`hidden` 也只在改變時設）；搜尋 0.2 秒 debounce（清空立刻恢復）；「有地方要留意」在四種外觀對比都已 ≥ 4.96（1.80.7 修過），再加一圈細框；角色圖片分成四段 `details.skin-part`（`pw_skin_parts` 記住），`guideShow()` 本來就會打開收起的 details，所以「最近改過」和使用說明的跳轉仍然找得到。
- 常用篩選：`sfDrag()` 左右拖曳（移動 8 px 以上才算拖、`touch-action: pan-y` 不擋上下捲、放開後那一下不算點），鍵盤 Alt＋左右鍵。
- 手機副本可改：`LOC_LOG` 加 `PUT /api/categories/parent`、`PUT /api/tag-budgets`（手機副本跑的是同一套 server，新的 GET 也能離線用）。
- 測試：`tests/test_pages_1809.py`；舊測試 `test_settings_pages_1804`、`test_recent_1805`、`test_ui_149`（搜尋後等 0.35 秒）、`test_skin_178`／`test_daily_bg_1789`／`test_skin_1781`（打開角色圖片的收合段落）。`test_ui_150` 檢查 `app-tags.js` 沒有 `y1`，日期變數改名。

## 1.80.8（2026-12-10 21:30；本機完整 1397 通過＋1 個（`test_nav_kept_1801` 三套同時跑時「等電腦 0.6 秒」和「停住 0.6 秒」四捨五入後一樣：改成相等也算，三套同時重跑通過）、cp950 1398 通過 0 失敗、沒有 Playwright 928 通過 500 略過；沒有雲端測試（額度用完）；使用者電腦還在 1.80.6（16:29 發佈），1.80.7 在 pending 還沒收，所以更新包接受 1.80.6 和 1.80.7；這版是整份介面建議的第二批：交易／代墊／換匯／投資／帳戶）
- 交易：精簡列表（`txCompactCls()`，`pw_tx_compact` 存在這台裝置，手機標題列「精簡」按鈕；隱藏 `c-kind`、時間、帳戶、動作和小標籤，虛擬列表估計列高 50）；電腦帳戶欄截斷＋`title`；日期列的收入／支出數字和字色混一點讓對比到 4.5 以上。
- 常用篩選：`savedFilterBar()`，存在帳本（`prefs.tx_filters`，`book.set_tx_filters()` 最多 12 個、只留認得的欄位），手機副本可改。
- 拆成多個類別：`openSplitDialog(tx)`，只對一般支出／收入（不是代墊、收回代墊、帳單）；原筆改成第一列，其他列新增同時間、同帳戶的交易，金額合計必須等於原金額。
- 背景照片捲動卡頓：`scrollingMark()` 捲動時加 `html.is-scrolling`，CSS 暫停 `#skin-petals` 動畫。
- 代墊／帳單：`metaLine()` 每段 `white-space:nowrap`，只在段落之間斷行；電腦版頁面說明 `pageIntro(text, {fold:true})` 收進 ⓘ。
- 換匯：`app-prefetch.js` `pfWarmSoon(['exchange','invest'])`（開程式 4 秒後、閒置時在背景問；`PF_WARM` 180 秒、`S.rev` 一樣才用）；`apiNetGo` 先 `pfTake` 再 `pfWarmTake`；`pfRoute` 跳過已在背景問好的（`pfWarmHas`，不然進頁面又重問一次——測試抓到的）。沒有任何銀行匯率時表格收進 `details.ex-board-none`。外幣平均成本：`book.fx_cost()`（移動平均；賣出時算已實現，剩下的用記錄的匯率估未實現），`GET /api/fx/cost`。匯率走勢圖本來就有（右邊「銀行賣出匯率走勢」），回覆使用者時說明。
- 投資：`viewInvest` 的 invest 和 auto 同時問（手機 4× 慢 CPU 第一次打開最長卡頓 0.20 → 0.17 秒）；說明收進 `details.inv-note-fold`；`invAllocBox()` 資產配置目標（`prefs.alloc_target {stocks 0–100, band 1–30}`），超出範圍寫出大約要買／賣多少（整數）。
- 帳戶：淨資產圖的位置先留好高度（電腦 300、手機 282），圖到了不再推下面；「現金」→「現金與銀行」；信用卡繳款：`book.cards()` 依 `prefs.card_cycles`（每張卡結帳日、繳款日）重算上次結帳那期要繳、已繳、還差、還有幾天、結帳後又刷多少；`GET /api/cards`；帳戶頁 `cardsSection()`（沒設定的卡直接畫，有設定的先留高度再填，避免跳動）、總覽提醒 `cardsBanner()`（3 天內到期還沒繳清）。淨資產圖本來就能拖曳看那天的資產負債，這版在圖下說明。
- 測試：`tests/test_pages_1808.py`；舊測試 `test_import_sheets_api`（prefs 多三個欄位）、`test_home_160`（`reminders` 區塊可以是 `async`）、`test_ui_150`（`pageIntro(text, {fold})`）、`test_ui_151`（「現金與銀行」）、`test_ui_149`（手機「篩選」前面多了「精簡」，改用文字找按鈕）。第一輪完整測試抓到：代墊卡片的說明行在 320／390 寬撐破卡片（每段改 `inline-block`＋最大 100%，整段一起換行、太長才在段內換；分隔「・」放在段尾，換行後不會在行首）、投資「這些數字怎麼算」按鈕太矮又沒有底色（改成 40px 高的圓角按鈕）。
- 平順度（手機 CPU 4×，1500 筆）：交易冷開 0.30 秒、換匯 0.20、投資 0.25（最長卡頓 0.17）、帳戶 0.13；電腦每頁 0.10 秒內。
- 截圖看過：手機交易精簡、帳戶信用卡、手機深色投資配置目標、電腦換匯。

## 1.80.7（2026-12-10 19:00；本機完整 1389 通過＋1 個（`test_pull_refresh_1730` 三套同時跑時「重新整理中」一閃而過沒看到：改成一出現就記下，三套同時重跑通過）、cp950 1390 通過 0 失敗、沒有 Playwright 926 通過 494 略過；沒有雲端測試（額度用完）；使用者電腦 1.80.6 已在 16:29 發佈（1380 通過）；使用者引用整份介面建議，分三版做：這版是全站配色排版＋總覽＋月曆，1.80.8 交易／代墊／換匯／投資／帳戶，1.80.9 報表／類別／標籤／設定）
- 決定（先用預設，使用者可在設定改）：漲跌顏色預設台股（紅漲綠跌）；手機下方選單預設總覽、月曆、交易、報表＋更多。
- 深色主題：`theme.js` 新增 `--warn-wash`／`--warn-ink`／`--rise`／`--fall`／`--late-wash`，CSS 的代墊標籤、到期、狀態標籤、`.tw-up/.tw-down` 改用它們（深色下對比從 1.8～3.1 變成 4.5 以上；用 tools 外的對比掃描確認 dark 0 處）。背景照片模式原本寫死的深綠／深紅只在淺色主題（`[data-dark="0"]`）用。
- 手機下方選單：`applyNav()`，其他頁 `.nav-off`（手機隱藏）、`.nav-more` 開「所有頁面」；左右滑仍經過每一頁。動漫風手機選單底色 97% 不透明。
- 跟系統變暗：`look.auto_dark`，`Theme.applyLook()`，`matchMedia` 變化時重套＋`renderRoute()` 讓圖表換色；`pw_look` 讓開頁前就套好。
- 缺匯率：總覽橫幅保留；帳戶（總資產旁）、報表（第一個重點數字旁）、月比月／年比年改成 `rateMiss()` 小按鈕；總覽磚塊、淨資產走勢裡的重複說明拿掉。
- `axisNum()`：座標軸 40萬／3,500。
- 總覽：`.ov-cols` 內字級 12／13／16／20（＋標題 27、總資產 40）；兩欄從 1180px；`budDays()` 每天還能花；`reviewSortOther()`。
- 月曆：`CAL_KEEP` 快取＋`calWarm()` 背景先問前後月；熱度；電腦這週欄；手機每格一個數字（CSS `:has`）。
- 說錯的一項：上一輪說「動漫風電腦版只用一半寬度」是我看縮小一半的拼圖時看錯，實際是全寬；所以沒有改，寬螢幕的空間改由總覽兩欄來用。
- 使用者影片（17:20）：另一支手機的「標籤」頁下拉重新整理時，標題旁頭像只閃一下空白圓圈。查不到那支手機的資料（電腦的 phone_diag.json 沒有相關紀錄），三種可能都檢查：另一支手機（照片在那台讀不到／手機副本模式沒存那張／影片放不出來）、用戶版（它是另一本帳本，主人版上傳的照片本來就不在裡面，設計如此）、某一張照片壞掉。修法：`app-skin.js` `SKIN_IMGBAD`＋`skinAvBad()`，頭像 img 讀不到、影片放不出來又沒有靜止畫面時，這次不再選它、改用下一張（`skinApply` 先濾掉），並寫一行 `error` 進診斷紀錄（會送回電腦的 phone_diag.json，下次收更新時看得到是哪一張）；網路恢復時清掉重試。測試 `tests/test_avatar_fallback_1807.py`。
- 測試：`tests/test_look_1807.py`；舊測試 `test_ui_1786`（兩欄改 1180 起）、`test_import_sheets_api`（prefs 多 look）、`test_theme`（`:root` 預設值加新變數）、`test_ui_1787`（失敗訊息多寫字和大小）。

## 1.80.6（2026-12-10 16:20；本機完整 1375 通過 31 略過 0 失敗、cp950 1375 通過 0 失敗、沒有 Playwright 924 通過 481 略過；沒有雲端測試（額度用完）；使用者電腦 1.80.5 已在 15:18 發佈（1369 通過，收更新第一次寫了 temp-cleaned-total.json：上次清理＝收 1.80.5、沒有要清的）；使用者引用 1.80.5 的五項建議）
- 改回去：`app.js` `setRecentNote()` 記改之前的值（只在這台裝置），`setRecentUndo()` 找回控制項像點一下那樣改回去（存檔交給控制項自己的處理）。改回去本身也是一筆，所以可以再改回來。
- 手機和電腦互看：`POST /api/set-recent`（`server.py`，`set_recent.json` 放帳本資料夾，最多 30 筆，不存值）。`setRecentSync()` 打開設定時、改了 1.5 秒後、`online` 時送；用直接 `fetch`，避免連不上時觸發「切到手機副本」。手機副本／離線模式／手機版不送，留在本機標「還沒送到電腦」。
- 清理資料：已配對的手機本來就問得到電腦（`S.st.phone` 只有獨立手機版才是 true）；這版把電腦的回答存在手機（`pw_temp_total`），連不上時顯示存的並寫出時間。
- 上次清理超過 30 天：`.temp-old` 提醒色＋「已經超過 N 天，可以清一次」。
- 設定連結檢查：指令面板的分類規則／定期交易 → `settings/money`；`setJump()` 讓提示裡的「設定 → …」可以點（使用說明、行事曆的 Google 日曆）；缺匯率 toast 加「去填匯率」；Python 和 pair.html 的錯誤訊息都寫分組；發現「電腦沒開也能用」段落被分到「關於」，改到「同步」。
- 測試：`tests/test_recent_sync_1806.py`（含掃描所有「設定 → X」都寫分組，排除 Windows／iPhone／Claude 自己的設定）。
- 手機（390）和電腦截圖看過：改回去按鈕、提醒色。

## 1.80.5（2026-12-10 15:20；本機完整 1364 通過 31 略過 0 失敗、cp950 1364 通過 0 失敗、沒有 Playwright 921 通過 473 略過；沒有雲端測試（額度用完）；使用者電腦 1.80.4 已在 14:20 發佈（1359 通過）；使用者引用 1.80.4 的四項建議）
- 設定「最近改過」：`app.js` `setRecentNote()`／`setRecentBox()`，存在 `localStorage`（離線也能用），電腦在分類列表下、手機在首頁；點一下 `settingsGo(k, 段落, 控制項)` 跳回並用 `guideShow()` 亮起。只記「改了值」（change）和按下的選項（`button[aria-pressed]`：顏色、風格），不記開關段落或一般按鈕。
- 清理暫存的「上次清理」：`tempclean.total()` 多 `last`／`history`，`add_total()` 沒清到東西也記成上次清理（累計和 log 不變），`GET /api/temp/total`（不掃資料夾）。收更新每次都會更新上次清理。
- 診斷紀錄「每次清掉的暫存」小圖：`app-diag.js` `tempChart()`，純 HTML 長條（不用 Chart.js），最近 20 次，點長條看那一次。
- 「結束 Tallomi」段落改字（不再含「匯率」）；「去填匯率」連到 `#/settings/money`（`app.js` 兩處、`app-compare.js` 兩處）。
- 段落可以有 `onShown`：設定在分組間切換只切換顯示、不重建，暫存資料和診斷紀錄用它在每次顯示時重讀。
- 測試：`tests/test_recent_1805.py`；`test_settings_pages_1804` 的搜尋「匯率」改成只列帳務。
- 手機（390）和電腦截圖看過：最近改過、診斷紀錄小圖。

## 1.80.4（2026-12-10 13:40；本機完整 1353 通過＋1 個（`test_save_nowait_1793` 三套同時跑時表單直接送成功、沒有「同步中」：測試改成等頁面真的開好（不是存好的畫面、沒有第一次載入）再裝慢電腦替身，三套同時重跑 9 次通過）、cp950 1354 通過 31 略過 0 失敗、沒有 Playwright 917 通過 467 略過；沒有雲端測試（額度用完）；使用者：設定加「清理暫存」按鈕、清理累計小檔、設定介面要不要分頁 → 問了，使用者選「分成子頁面」）
- 版面：見 README 1.80.4 列。手機（約 390）和電腦截圖看過：首頁列表＋狀態面板、外觀頁、角色圖片頁、資料頁。
- 測試：`tests/test_settings_pages_1804.py`（列表、分頁、角色圖片打開才建、切換不重建、搜尋、goThen／settingsGo、清理暫存找到／刪除／累計／沒有可清）；舊測試改成走分頁：`_open_skin_settings`（`#/settings/skin`）、`test_ui_149`、`test_quick_link_160`、`test_diag_166`、`test_owner_pending_1722`、`test_update_record_171`、`test_events_1770`／`test_housekeeping_1765`／`test_settings_1764`（「全部打開」改成把每組都顯示）、`test_inbox_ui_170`／`test_skin_178`（等 attached）。
- 另外改：使用說明的「試試看」目標在另一個設定分頁時，先跳到那一頁再亮起（`app-guide.js` guideFind／guideShow）；整頁背景時設定列表、分頁標題也放在毛玻璃上（`skin.css`，readability 稽核抓到）。
- 再改的舊測試：`test_ai_connect_1750`（`settings/sync`）、`test_daily_bg_1789`／`test_skin_1781`／`test_readability_1790`（`settings/skin`）、`test_guide_1740`（`_go` 支援 `settings/look`）、`test_perf_161`（hashchange 字串）。
- 發現：關於組裡沒有標題的「結束 Tallomi」段落文字含「匯率」，所以搜尋「匯率」會同時列出帳務和關於（以前就這樣）。

## 1.80.3（2026-12-10 11:33；本機完整 1346 通過 31 略過 0 失敗、cp950 1345 通過＋1 個（`test_nav_kept_1801` 1.80.2 起第一畫面也從存好的畫，之後的預熱可能先把換匯的答案更新；測試改成慢答案從重新載入前就設好，cp950 三份同時重跑通過）、沒有 Playwright 917 通過 459 略過；使用者引用 1.80.2 的兩項建議）
- **狀態（2026-12-10 11:34）**：使用者 10:56 開始收 1.80.2，11:31 還沒有結果（可能在等按 Y 或測試中）。已推 pending（base 1.80.1／1.80.2、ci `no_cloud`、被擋的 run 48465065654（付款／額度）、616 個檔案、digest f5c16596cf87）；兩個起點模擬套用一致，`/tmp/sim1803`。沒跑雲端：1.78.9～1.80.3（15 版）→ 額度回來第一版 `[full]`。
- 換頁慢：讀了 `1.80.1-to-1.80.2-…\phone_diag.txt`：1.80.1（10:38 發佈）之後沒有新的換頁慢、也沒有新的畫面停住（01:43 那幾筆是 1.80.1 修掉的只勾這幾張）。新欄位要等手機多用幾天。
- 清單：見 README 1.80.3 列。收更新時跑的是舊的 receive_update，所以從收完 1.80.3 之後的下一次開始寫清單。測試 `tests/test_cleaned_list_1803.py`。

## 1.80.2（2026-12-10 10:41；本機完整 1345 通過 31 略過 0 失敗、cp950 1344 通過＋1 個在負載下失敗（`test_diag_nav_1797` 影片從手機存的副本讀、沒有網路紀錄；測試改成也接受這種，單獨兩種模式重跑通過）、沒有 Playwright 916 通過 459 略過；使用者引用 1.80.1 的建議＋要求清暫存）
- **狀態（2026-12-10 10:42）**：使用者電腦 10:38 已發佈 1.80.1（1344 passed）→ 更新包起點 1.80.1；已推 pending（ci `no_cloud`、被擋的 run 48458273627（GitHub：付款／額度）、615 個檔案、digest 24932c8eb215）；模擬套用一致，`/tmp/sim1802`。沒跑雲端：1.78.9～1.80.2（14 版）→ 額度回來第一版 `[full]`。
- 使用者 09:59 開始收 1.80.1（`pytest-of-User\pytest-59` 正在用）→ 1.80.2 起點 1.80.1（也接受 1.79.9／1.80.0）。`/tmp/sim1799` 之前被我清掉，用 tallomi-dev 的 922cafb 匯出重建（tree 指紋 5add9bd4671b，和當時一致）。
- 第一個畫面也用存好的：見 README 1.80.2 列。測試 `tests/test_first_screen_1802.py`（舊 build 的答案、/api/state 要 4 秒：3.5 秒內畫好、更新中…、之後換新）。
- 圖片庫格子：見 README。同一個測試檔（勾一格不重做、計數跟著變；全選只重做變了的那格）。
- 暫存（使用者電腦 `%TEMP%` 實際查看）：`pytest-of-User`（56–59）、341 個 `tmp_…`（空的或只有 `EBWebView`）、80 個 `pip-*`、115 個 Python 安裝 log、Playwright 暫存、`…_pennyworth.zip.d91`；`D:\tallomi-update-backups\incoming-1.72.1`。`tmp_…` 的來源：使用者 venv 的 pywebview（`winforms.init_storage`：私密模式 `tempfile.TemporaryDirectory().name`；`edgechromium.clear_user_data` 關視窗時 Dispose 後等 3 秒就 rmtree，常失敗）→ 是 Tallomi 視窗（也可能有其他用 pywebview 的程式，同樣是私密模式用完就該丟的資料）。改法見 README。Claude 這邊沒有在使用者電腦執行指令的工具，不能直接刪；收 1.80.2 時會自動清 Tallomi 相關的，其他（pip、安裝 log、Windows 暫存）教使用者用「設定 → 系統 → 儲存空間 → 暫存檔案」。
- 測試 `tests/test_tempclean_1802.py`；`test_receive_1793`／`test_temp_clean_1801` 的 `clean_test_temp()` 改用暫時的 STORE（不碰真的更新資料夾）。

## 1.80.1（2026-12-10 03:23；本機完整 1339 通過 31 略過 0 失敗、cp950 1339/31/0、沒有 Playwright 913 通過 456 略過 0 失敗；使用者引用 1.80.0 的三項建議）
- **狀態（2026-12-10 03:24）**：使用者 00:31 收 1.80.0 失敗（`test_skin_1793` 的日期問題，見下）→ 電腦是 1.80.0 已套用未發佈（或還原成 1.79.9）。已推 pending（base 1.79.9／1.80.0、ci `no_cloud`、被擋的 run 48385059230、612 個檔案、digest 5cf75116af86）；兩個起點模擬套用一致，`/tmp/sim1801`。沒跑雲端：1.78.9～1.80.1（13 版）→ 額度回來第一版 `[full]`。本機同時跑三套測試時要各給 `--basetemp`（一套結束會刪到別套的資料夾，1239 個 FileNotFoundError）。
- 換頁慢的原因（查證）：`lsLoaded` 在 IndexedDB 的 build 和現在不同時把存好的答案整個丟掉，所以每次更新後，每頁第一次都要等電腦。報表 19:12（電腦正在收 1.79.7、套用新檔、跑測試）、換匯 22:12（1.79.9 22:02 剛發佈）都符合。用 `test_unchanged_warm_1728` 的手機環境實測：有存好的答案時報表、換匯都 0.03 秒畫出來。改法見 README 1.80.1 列。安全：鎖（PIN）開著時 `lsKeep('/api/state')` → `lsDrop()`，`lsCanDraw` 也要 `lsKeepOn()`；舊格式畫不出來時 `buildStage` 的失敗會退回骨架。
- 換頁慢紀錄：見 README。
- 01:05 使用者錄影「沒作用的樣子」（背景輪播：只勾這幾張，切到「照片」按「全選這裡的」→ 210／210 沒變）：背景本來就只用照片，清單卻列出影片／動圖，按鈕只會「加選」看到的。改成背景清單只列照片＋「只選這裡的」。測試 `tests/test_pool_photos_1801.py`。
- 01:08 使用者錄影「長按 會選取到旁邊文字」（長按頭像選到「設定」「標籤」標題）：見 README。測試 `tests/test_no_select_1801.py`。
- 01:11 使用者錄影「切換到不同介面時 看要不要都會回到最上方」：`routeSnaps` 拿回的頁原本回到 `snap.y`，改成一律 0。測試 `tests/test_page_top_1801.py`（舊程式會失敗）。
- 01:43 手機紀錄：`freeze@settings` 1.3–7.9 秒（開著對話框）×5、接著 `cut-off`（被中斷）。原因：只勾這幾張／整理分類每格都是原圖（約 200 張），每點一下 `grid.replaceChildren` 全部重做。改法 `skinPickTiles`（見 README）。測試 `tests/test_pick_tiles_1801.py`（縮圖是 blob、點一下格子元素不變）。
- 01:22 使用者：「以前做測試會有暫存資料 記得用完後要刪除 可以寫進repo」：規則寫進 `CLAUDE.md`／`AGENTS.md`（共用的固定規則）；`conftest.py` 跑完把整個 basetemp 刪掉（每個測試的資料夾和 session 的 `mktemp` 資料夾約 400 MB 原本留著；不用 pytest.ini，更新包不帶最上層的 ini）；收更新清以前留下的 `pytest-of-*\pytest-N`；`tests/test_temp_clean_1801.py`。Claude 雲端環境：`/tmp/pytest-of-root` 累積了 4.8 GB（舊的 pytest 執行），已連同舊的模擬資料夾一起清掉（/tmp 7.5 GB → 約 2 GB）。
- 股票視窗：見 README。
- 跨過午夜跑測試時發現兩個測試本身的問題：`test_skin_1793` 算「明天」的頭像時，一邊用今天的背景、一邊用明天的背景（頭像會避開背景，某些日子結果不同）→ 兩邊都用明天的背景；`test_trade_box_1800` 的「對話框 grid 手機一欄」排除新的 `.inv-nums`。（`test_report_memory_1773` 在午夜那一刻失敗一次，重跑通過。）
- 測試 `tests/test_nav_kept_1801.py`（舊 build 存的答案：開 App 不用、換匯頁 3.5 秒內先畫（答案要 4 秒）、之後換新；換頁慢的兩種文字；手機並排／電腦不變）。舊程式跑第一個測試會失敗（確認有抓到）。

## 1.80.0（2026-12-09 23:40；本機完整 1321 通過 31 略過 0 失敗、cp950 1321/31/0、沒有 Playwright 910 通過 441 略過 0 失敗；使用者傳螢幕錄影（買進／賣出股票視窗在 iPhone 上捲動）：「介面優化一下」）
- **狀態（2026-12-09 23:42）**：使用者電腦 22:02 已發佈 1.79.9 → 更新包起點 1.79.9（`/tmp/sim1799`）；已推 pending（ci `no_cloud`、被擋的 run 48339299804、606 個檔案、digest c488fcaebe28）；模擬套用一致，`/tmp/sim1800`。沒跑雲端：1.78.9～1.80.0（12 版）→ 額度回來第一版 `[full]`。版本照慣例 1.79.9 之後是 1.80.0。
- 手機診斷（使用者 23:17 貼上）：`slow-nav@reports` 10.1 秒（19:12，電腦正在收 1.79.7、跑 25 分鐘測試）、`slow-nav@exchange` 1.5 秒（22:12）。兩筆都**沒有**「畫面最久停住」→ 畫面沒卡，是在等資料（頁面骨架顯示中），不是頭像影片拖慢。下一步：slow-nav 記下當時在等電腦的請求數／等了多久，報表和換匯頁也先存一份畫面（像其他頁一樣先顯示上次的資料）。
- 錄影看到的問題：整個表單左右偏移（標籤左邊被切掉）、「成交時間」「備註」比其他框寬且超出右邊、「確認買進」在表單最後面（要捲到底）、空白的成交時間框比較矮。原因：iPhone Safari 的 `datetime-local`（appearance 預設）以內容決定最小寬度，`grid2` 手機版 `1fr`（= minmax(auto, 1fr)）被撐寬；`.dlg-body` 是 `overflow-x: auto`，於是可以左右滑。
- 22:20 起使用者又傳三段錄影，一起放進 1.80.0：
  - 「頭像裡的位置」（電腦）：在圓圈裡拖曳沒反應。原因：頭像影片是 320×320 正方形，`paint()` 在 z=1 時把 x、y 夾在 0.5，沒有空間移動。改法 `skinZoomKit`（見 README）。測試 `tests/test_zoom_1800.py`。
  - 「這個也有排版問題」（交易清單，手機）：被點過／捲動經過的列，動漫風格 `tr:hover td` 讓每個 td 各自上色（卡片版面是 flex，td 之間有縫，最後一個圓角）。改成觸控裝置不吃 hover、`:active` 整列。測試 `tests/test_touch_rows_1800.py`（手機用 has_touch／is_mobile 的 context；舊 CSS 會失敗）。
  - 測試：`test_save_nowait_1793` 在三套同時跑的 cp950 上失敗一次（找 `#outbox-pill` 時電腦的 6 秒回應已經到了、小框消失）；改成電腦等測試看過「同步中」才回答（至少 6 秒）。
  - 「翻轉介面介面會跑掉」：轉向後整頁放大約 1–2 秒、有時轉回直的還停在放大。iOS 的轉向自動縮放；viewport 加 `maximum-scale=1`。Chromium 重現不了，測試只檢查 meta。若之後還會跑掉，下一步是轉向時暫停頭像影片／花瓣／毛玻璃，讓重新排版快一點。
- 改法見 README 1.80.0 列。Chromium 不會照內容撐寬日期框，所以測試 `tests/test_trade_box_1800.py` 檢查規則本身（日期框 block、min-width 0、和欄一樣寬、觸控時 appearance none、對話框 grid 欄數、`overflow-x: hidden`）＋沒有東西超出、按鈕在底部、買賣切換按鈕字、錯誤顯示在視窗、Enter 送出、成功關閉。用舊的 style.css 跑，這個測試會失敗（確認有抓到）。

## 1.79.9（2026-12-09 21:17；本機完整 1309 通過 31 略過 0 失敗、cp950 1309/31/0、沒有 Playwright 910 通過 429 略過 0 失敗；使用者引用 1.79.8 的四項建議：背景轉檔、透明改顏色、大動圖預覽、換頁卡頓紀錄）
- **狀態（2026-12-09 21:18）**：已推 pending（取代沒收的 1.79.8；base 1.79.7／1.79.8、ci `no_cloud`、被擋的 run 48310409837、603 個檔案、digest 5add9bd4671b）；兩個起點模擬套用一致，`/tmp/sim1799`。沒跑雲端：1.78.9～1.79.9（11 版）→ 額度回來第一版 `[full]`。
- 1.79.8 還在 pending 沒收 → 1.79.9 取代它，更新包起點 1.79.7（收了 1.79.8 的話也接受 1.79.8）。
- 背景轉檔：`app-skin.js` `skinToBackground()`、`#skin-conv`（`skin.css`）；單支與一次轉的對話框轉檔中顯示「到背景繼續」。注意：瀏覽器在 App 被切到背景時會停止畫面更新，所以仍是「App 內背景」，離開 App 會照舊在回來後重轉該支（1.79.2 的邏輯）。一次轉的「停止」改用 `stopAfter`（原本 `stopped` 會丟掉正在轉的那支）。
- 透明顏色：`SKIN_GIF_BGS`、`skinGifBgPick()`、`skinGifBgColour()`、對話框 `.skv-gifbg`（radio `skin-gif-bg`，只有 `hasAlpha` 才顯示）；一次轉的「調整」帶 `opts.bg`、回傳 `r.bg`。
- 大動圖：`skinGifClip` 合成時直接在縮小的畫布上做（LZW 仍要整張解，但合成、putImageData、drawImage 都變小）。本機用使用者 800×807 的 GIF 和 Pillow NEAREST 縮小逐格比對，誤差 0。
- 換頁卡頓：還沒有資料（1.79.7 收更新時手機紀錄只有早上的舊紀錄），等手機用過 1.79.7 後下次收更新看 `phone_diag.txt`。
- 測試 `tests/test_gif_bg_1799.py`（1000×700 讀成 914×640 且顏色邊界正確、透明選黑色／介面色並記住、單支到背景轉完、一次轉到背景按停止只留第一支）。

## 1.79.8（2026-12-09 20:19；本機完整 1301 通過 31 略過 0 失敗、cp950 1301/31/0、沒有 Playwright 910 通過 421 略過 0 失敗；使用者傳 3 個 GIF（7–10 MB）：「這種gif也想放進去 可以在軟體裡先轉檔嗎」）
- **狀態（2026-12-09 20:20）**：已推 pending（base 1.79.7、ci `no_cloud`、被擋的 run 48300223353、602 個檔案、digest 52050debbce0、6 個變更檔）；模擬套用一致，套用後 `/tmp/sim1798`。使用者電腦 19:43 已發佈 1.79.7（1296 passed, 26 skipped）。沒跑雲端：1.78.9～1.79.8（10 版）→ 額度回來第一版 `[full]`。
- 1.79.7 收更新時的手機紀錄（phone_diag.txt）只有早上的舊紀錄，還沒有「換頁慢」：手機要先開到 1.79.7 用一陣子才會有。
- 使用者電腦 19:43 已發佈 1.79.7 → 更新包只接受 1.79.7（`/tmp/sim1797`）。
- 原本 GIF 超過 3 MB 直接拒絕（「先轉成影片再上傳」）。現在能錄 MP4 的瀏覽器把 GIF 當影片：`app-skin.js` 新增 `skinGifParse()`、`skinGifLzw()`、`skinGifClip(file)`（像 `<video>` 的 canvas，見 README 1.79.8 列）、`skinIsGif()`。`skinVideoPrepare`（`gifIn`：沒有聲音選項、標題「動圖轉頭像影片」、錯誤文字）、`skinVideoBatch`（`it.gif`／`it.clip`、`readGif()`、錄的時候用 `it.clip` 而不是共用的 `<video>`）、上傳的 `isVideo` 加上 `canMp4 && skinIsGif(f)`。不能錄 MP4 時沿用舊路徑（≤ 3 MB 存 GIF；更大的 toast 說改用手機或 Chrome、Edge）。
- 為什麼自己解 GIF：`<img>` 畫到 canvas 的動畫進度各瀏覽器不同（不在畫面上會停），WebCodecs `ImageDecoder` iPhone Safari 沒有；自己解可以精準照 GIF 的時間錄、也能跳到指定秒數（超過 10 秒的 GIF 可選開始秒數）。
- 本機用使用者的 3 個 GIF 和 Pillow 逐格比對（每格抽樣像素誤差 0、總長一致）；這些 GIF 沒有放進測試或 repo。
- 測試 `tests/test_gif_1798.py`：測試自己寫 GIF89a（純 Python LZW，不用 Pillow）；讀取器逐格正確（透明、disposal 2／3、interlace、字典滿了重來、往回跳）、> 3 MB 的 GIF 轉成 MP4 且小很多、同一個 GIF 再選會問、拖曳保留右半邊、GIF＋影片一起進一次轉視窗、沒有 MP4 時小 GIF 照舊／大 GIF 提示。

## 1.79.7（2026-12-09 17:48；本機完整 1291 通過 31 略過 0 失敗、cp950 1291/31/0、沒有 Playwright 910 通過 411 略過 0 失敗；使用者引用三項：開啟 1.5 秒才讀影片、換頁卡頓要能量到、計時測試在忙碌時超時）
- 使用者電腦 17:48 時仍是 1.79.4（1.79.6 在 pending 還沒收）→ 更新包接受 1.79.4 和 1.79.6。
- 18:14 使用者收 1.79.6 失敗（新的「先跑改到的測試」8 秒就停）：`test_avatar_crop_1795` 用 `from PIL import Image`，使用者的 `D:\pennyworth\.venv` 沒有 Pillow（這裡有，所以沒抓到）。使用者應按 N（不還原）→ 電腦是「1.79.6 已套用、未發佈」，更新包起點仍接受 1.79.4／1.79.6。修正：`_png_pixels()`（zlib＋struct 解 PNG、處理 5 種 filter）；新增 `tests/test_test_imports_1797.py`（AST 掃 tests/*.py 的 import，只准標準函式庫、本程式的模組、requirements 套件、pytest、Playwright；`try … except ImportError` 裡的除外）。
- 開啟：手機存好的影片（`tallomi-skin`）原本就不等；沒存好的，這一頁自己的影片（非 quiet）也不再等 `skinSettle`，直接以低優先讀。測試 `tests/test_diag_nav_1797.py::test_the_pages_own_video_is_read_at_once_on_opening`。
- 換頁紀錄：`app-diag.js` 在 `hashchange` 後用 requestAnimationFrame 量到新頁出現（沒有 skeleton、不是 loading、分頁標記對）的時間和最長畫格間隔，出現後再多看 6 個畫格；超過 0.7 秒（＋6 格）或停住 > 0.3 秒記 `slow-nav`（文字含「頭像影片播放中」），送電腦、`/api/diag` 允許、收更新顯示「換頁慢」、診斷頁顯示「換頁慢」。測試同檔。
- 計時測試：`test_perf_161` 的 `_Slow` 記開始／結束（monotonic），改成檢查兩個慢問題有重疊（原本整頁 < 1.45 秒，1.79.6 的 cp950 跑在三套同時跑時 1.55 秒）。`test_save_nowait_1793`（電腦 6 秒才回、視窗 4.5 秒內關）、`test_unchanged_warm_1728`（5 秒／4 秒）、`test_video_play_1792`（1.7 秒；1.79.6 前要 1.85 秒以上）放寬。`test_kept_page_1727`、`test_last_screen_1726` 沒動（門檻要小於 sw.js 的 3 秒備援，放寬會失去意義）。

## 1.79.6（2026-12-09 16:30；本機完整 1286 通過 31 略過 0 失敗；cp950 1285 通過＋1 個計時測試在三套測試同時跑時超時（`test_perf_161` 兩個問題同時問：1.55 秒＞1.45 秒），機器空下來後重跑 3 次全過、1.79.5 上也一樣；沒有 Playwright 909 通過 407 略過 0 失敗；使用者：「切換到該介面的時候 影片就會自動播放 不延遲」）
- **狀態（2026-12-09 17:09）**：已推 pending（取代還沒收的 1.79.5；base 1.79.4／1.79.5、ci `no_cloud`、被擋的 run 48267609678、599 個檔案、digest db6b0eeaee92）；兩個起點模擬套用一致，`/tmp/sim1796`。沒跑雲端：1.78.9～1.79.6（8 版）→ 額度回來第一版 `[full]`。
- 使用者電腦 16:30 時仍是 1.79.4（1.79.5 還沒收）→ 更新包接受 1.79.4 和 1.79.5。
- 1.79.2 為了換頁不卡，讓影片「頁面畫好＋350 ms＋`lsWaitQuiet(1500)`」才播；點完分頁 `lsLastInput` 還很新，所以實際要等 1.5 秒以上。改成 `skinVidSoon()` 下一個畫格就播。
- `skinVideoWarm()`：`tallomi:refreshed` 後 2 秒，把今天各頁的頭像影片（最多 20 支）排隊讀成 blob（先看 `tallomi-skin` 手機存的）。`skinVideoUrl(id, quiet)`：背景預讀（quiet）排隊；看得到的那頁（非 quiet）直接讀，排隊中的同一支會被搶先（`SKIN_VSTARTED` 記已開始的）。`skinSettle(quiet)`：非 quiet 不等 `lsWaitQuiet`，開啟後只等 1.5 秒（原本 2.5 秒）。
- 從待機回來的延遲（700 ms＋`lsWaitQuiet(5000)`）沒有改（不是換頁）。
- 測試 `tests/test_video_play_1792.py::test_a_pages_video_plays_at_once_when_the_page_opens`（先點一下再換頁，1.5 秒內開始播）。

## 1.79.5（2026-12-09 14:48；本機完整 1284 通過 31 略過 0 失敗、cp950 1284/31/0、沒有 Playwright 909 通過 405 略過 0 失敗；使用者：「我想調整頭像的位置」→「是指頭像中的影片位置」）
- **狀態（2026-12-09 15:25）**：已推 pending（base 1.79.4、ci `no_cloud`、被擋的 run 48251595608、599 個檔案、digest b68b529ae57d、8 個變更檔）；模擬套用一致，套用後 `/tmp/sim1795`。沒跑雲端：1.78.9～1.79.5（7 版）→ 額度回來第一版 `[full]`。
- 使用者電腦 14:42 已發佈 1.79.4（1286 passed, 26 skipped）→ 從 1.79.4（`/tmp/sim1794`）做起。
- 帳本 `skin.av_crop = {id: [x, y, zoom]}`（`Book._clean_skin`：x、y 0–100，zoom 100–300，只留帳本裡的圖片）。
- 前端：`skinAvCrop()`、`skinAvCropApply(el, c)`（`.cropped`＋`--cr-t` transform＋`--cr-c` clip-path，影片不重新轉檔、版面大小不變；邊框和外圈陰影在裁切時拿掉，因為 clip-path 會切掉）；`skinAvatar` 新建、重用（`SKIN_VPOOL`）、沒換人時都套用；`skinAvCropDialog(im)`；入口：放大看「⊕ 頭像裡的位置」（目前是影片時）、圖片庫影片編輯畫面。`.page-head:has(> .skin-avatar.cropped) { overflow-x: clip }` 避免放到右上角時頁面可以左右捲。
- 只做影片（正方形）；照片頭像仍用原本的 `object-position`。
- 測試 `tests/test_avatar_crop_1795.py`（紅藍兩半的影片：拖到右邊後頭像中間多是藍色、回到預設後兩色都有、頭像版面位置不變、右上角時不能左右捲）。
- 先前一度做了「頭像自由拖到任何位置」（`avatar_xy`），使用者說明要的是影片在圈裡的位置後拿掉了。

## 1.79.4（2026-12-09 12:58 起；本機完整 1280 通過＋1 個修好的測試（`test_ui_153::test_page_swipe`：小提示泡泡蓋住手指起點，5 次約錯 1 次，在 1.79.3 也會；測試關掉小提示後 8 次全過、兩種模式都過）、cp950 同上、沒有 Playwright 908 通過 403 略過 0 失敗；使用者要求：頭像位置可調（擋住背景照片的臉）、帳戶頁停住、開啟 5 秒、測試不連外網）
- **狀態（2026-12-09 14:07）**：已推 pending（取代還沒收的 1.79.3；base 1.79.1／1.79.2／1.79.3、ci `no_cloud`、被擋的 run 48240979298、598 個檔案、digest d276adea0258、39 個變更檔）；三個起點都模擬套用一致，套用後狀態 `/tmp/sim1794`（從 1.79.2）。使用者電腦 14:06 時仍是 1.79.2 已套用未發佈。沒跑雲端：1.78.9～1.79.4（6 版）→ 額度回來第一版 `[full]`。
- 1.79.3 使用者還沒收（13:00）；1.79.4 的更新包要接受 1.79.2（已套用未發佈）、1.79.3。
- 頭像擋臉：帳本 `skin.avatar_pos`（`left`／`right`）、`skin.bg_pos = {id: [x, y]}`（`Book._clean_skin` 驗證，只留帳本裡的圖片、0–100）。前端 `skinBgPos(sk, id)`（有拖過用自己的，沒有用 `sk.x/y`）；`skinApply` 背景、標題區背景、頭像（`mode === 'avatar'` 時用照片自己的 y）都用它；頭像 `.pos-right`（`order: 99; margin-left: auto`）。`skinBgDrag(id)`：全螢幕 `.skin-drag-layer` 接手指（`touch-action: none`），依照片實際畫出的大小換算 %（cover／contain、`--bg-zoom`），`.skin-drag-bar`「回到預設／取消／完成」，完成存 `bg_pos`。入口：放大看「↕ 調整背景位置」（頁面有背景時）、設定「↕ 在頁面上拖曳背景」。設定新增「頭像位置」。測試 `tests/test_skin_1794.py`。
- 帳戶頁停住 1.5 秒（重新整理＋先拿其他頁）：`lsWarmPages` 在 `S.refreshing` 時等（最多 30 秒）、`priority: 'low'`、用 `r.text()` 直接 `lsKeepText()` 存（不再 JSON.parse 再 JSON.stringify）。（試寫的瀏覽器測試抓不穩，沒有放；`test_unchanged_warm_1728`、`test_standby_smooth_1733` 照常通過。）
- 開啟 5 秒（載入網頁 4.4 秒）：原因是開了「電腦沒開也能用」時 sw.js 不用存著的網頁，先等電腦最多 3 秒（`raceKept(req, 3000, keptShell)`）。`app.js` 的 `remote-page` 去掉 `!locOn()`，所以也先用 `/__page`。測試 `test_kept_page_1727::test_with_the_phones_own_copy_on_the_kept_page_opens_at_once_too`。
- 免責聲明（使用者 13:31）：`SKIN_DISCLAIMER`（設定 → 外觀圖片庫下方 `#skin-disclaimer`）、`SKIN_DISCLAIMER_SHORT`（單支和批次上傳影片的視窗）、README「角色圖片與影片的免責聲明」一節。內容：來源由使用者決定與上傳、請確認有權使用、只存在自己的帳本／備份／裝置、Tallomi 不提供不審查不散布、責任由使用者自負、與開發者無關。不是法律意見。
- 測試不連外網：`tests/conftest.py` 換掉 `socket.getaddrinfo`／`connect`／`connect_ex`／`create_connection`，只准 127.*、localhost、::1；清掉 `HTTP(S)_PROXY`；`TALLOMI_TESTS_NET=1` 可以關掉。測試 `tests/test_no_internet_1794.py`。

## 1.79.3（2026-12-09 11:28 起；本機完整 1271 通過 31 略過 0 失敗、cp950 1271/31/0、沒有 Playwright 905 通過 396 略過 0 失敗；使用者要求：啟動畫面先出來、交易列表分批畫、記帳不用等、卡頓紀錄收更新時列出、省電模式、小縮圖、今天已存好 N/N、手動換頭像不影響每天隨機）
- **狀態（2026-12-09 12:58）**：已推 pending（base 1.79.1 或 1.79.2、ci `no_cloud`、被擋的 run 48232151508、596 個檔案、digest 0d17e1e17e5e、34 個變更檔）；兩個起點都模擬套用一致，套用後狀態 `/tmp/sim1793`。沒跑雲端：1.78.9～1.79.3（5 版）→ 額度回來第一版 `[full]`。
- 下一版（1.79.4）待做：頭像位置可以調（使用者 12:55 影片：頭像擋住背景照片的臉）；帳戶頁 1.5 秒停住（重新整理＋先拿其他頁同時跑）；開啟 5 秒（載入網頁 4.4 秒，手機先用存著的網頁）；測試全部不連外網（股價網站）。
- 先查過：「上次的畫面先出來」(`lsCanDraw`) 本來就涵蓋每一頁（條件：沒有 PIN 鎖、從手機連電腦）；交易列表 ≥ 30 列本來就只畫看得到的（`virtualBody`）。這兩項先前的建議講錯了，不重做。
- 收更新時跳出 Explorer（使用者 11:32 截圖 `…\Temp\tmpeogje8v6\exports\tag_報帳_….csv`）：`tools/mobile_audit.py` 會點「匯出」開頭的按鈕，電腦版匯出後 `exported()` 會呼叫 `/api/open-folder` → `server._reveal()` → `os.startfile`，在使用者螢幕打開資料夾；暫存帳本也沒刪。修正：`_reveal()` 在 `TALLOMI_NO_REVEAL` 時不動作；`tests/conftest.py` 一開始就設；`mobile_audit` 用 `_audit_env()`／`_audit_env_done()`（`tallomi-audit-` 暫存資料夾、結束刪掉、環境變數還原）。測試 `tests/test_no_reveal_1793.py`。
- 1.79.2 在使用者電腦收更新失敗（11:46 截圖）：`test_mobile_audit::test_iphone_notch_keyboard_and_landscape_are_clean` → `iPhone14Pro-landscape invest › keyboard kb-focus-lost`。原因：投資頁一進來 `invFetch` 去網路抓股價，回來就 `S.invRepaint()` 整頁重畫；使用者電腦有網路，股價剛好在測試打字時回來（這裡沒網路，一下就失敗，所以沒抓到）。真的 bug：打股數／價格時股價更新會把框弄掉。修正：`invRepaintFree()`（有輸入框在打字就等 blur 才重畫，狀態列照常更新）；`mobile_audit` 的 app 設 `price_fetcher` 替身。測試 `tests/test_invest_typing_1793.py`。使用者電腦現在是「1.79.2 已套用、未發佈」，所以 1.79.3 的更新包起點是 1.79.2（也接受 1.79.1，萬一他還原）。
- 注意：完整測試在這裡會嘗試連 yahoo／stooq／sinotrade 等股價網站（被代理擋下），使用者電腦上會真的連網；之後可以把測試全部改成不連外網。
- 收更新（使用者 11:40）：`receive_update.py` `changed_tests()` 先跑本次的測試（`-x`，失敗就停、報告 `-quick.txt`）；`clean_test_temp()`；`phone_diag()`（手機透過新的 `POST /api/diag` 送到電腦 `phone_diag.json`，`app-diag.js` 每 3 分鐘／回到前景時送新的）。測試 `tests/test_receive_1793.py`。
- 記帳不用等：`recordEntry(m, {bg: true})`（快速記帳視窗、記帳列、範本問金額）；1.2 秒沒回或連不上 → 關視窗、`#outbox-pill`「⟳ 同步中 N 筆」、`OUTBOX_BG` 讓 `api()` 在網路錯誤時保留在 `pw_outbox`；`outboxRetry()`（online、回前景、每 20 秒）。測試 `tests/test_save_nowait_1793.py`。
- 省電：`skinCalm()` 加 `pw_skin_calm`（設定的「省電」勾選，每台裝置）和 `SKIN_LOWPOWER`（靜音影片 `play()` 被拒 NotAllowedError＝低耗電模式；回前景重試）；`skinAvatar` 依 `wantTag` 換成靜止畫面；櫻花等 3 秒（首頁先畫）。小縮圖 `skinThumbMake()`（240 px webp、`tallomi-thumb`、看得到才做、一次兩張）。`skinKeptRow()`／`skinKeptPaint()`。測試 `tests/test_skin_1793.py`。
- 手動換頭像只換今天：帳本 `skin.avatar_today = {day, all, pages}`（`Book._clean_skin` 驗證）；`skinAvatarFor` 先看今天的；放大看「今天頭像用這張」只改這一頁、圖片庫「★ 今天頭像用這支」改每一頁；「頭像改回隨機」清掉 `avatar_image` 和 `avatar_today`。設定裡「頭像用哪張」的下拉選單仍是固定。

## 1.79.2 裁切位置、電腦上傳影片給 iPhone、一次轉很多支影片、整理分類修正（2026-12-09）
- 使用者 09:25 已收並發佈 1.79.1（電腦 `config.py` 和 `/tmp/sim1791` 一致）→ 這版從 1.79.1 做起。
- 要求：「裁切位置…可以讓你拖曳選要保留哪一塊，例如把臉放在中間」；「電腦也要能上傳影片 讓iPhone 也能使用」；「分類功能無法使用？」（影片：整理分類勾了 111 張，按「放進分類」沒反應）。
- `app/static/app-skin.js`：
  - `skinVideoPrepare()`：裁切框 `.skv-crop`（正方形＝頭像範圍、圓圈 `.skv-crop-ring`＝看得到的地方），拖曳改 `crop.fx/fy`，「放大」滑桿 `skin-vid-zoom` 100–300%；`skinVideoEncode(v, start, len, sound, crop, onTick)` 照裁切取 `side=min(vw,vh)/zoom`。
  - `skinVideoFormat()`：只錄 MP4（avc1＋AAC → avc1＋opus → 只有畫面的 avc1），沒有 MP4 就 `SKIN_NO_MP4`，不存 webm（iPhone 播不了）；讀不了的影片（電腦上的 HEVC .MOV）顯示 `SKIN_NO_READ`（用手機上傳／傳到電腦選「最相容」／相機格式改「最相容」）。
  - 整理分類 `groupDialog`：原因是分類名稱欄在照片框下面，照片多時在手機上被按鈕蓋住，沒填名稱按「放進分類」的錯誤訊息在畫面外（量到：欄位 774–818、按鈕列從 786 開始、錯誤 899，畫面高 860）。改成名稱欄 `.skin-gname` 放最上面、已有分類做成 `.skin-gquick` 按鈕、沒填名稱在欄位旁 `.skin-gname-msg` 提示並聚焦（`return false` 不關視窗）。
- 一次轉很多支影片（使用者 09:50「可以一次轉大量圖片嗎」，影片是一支一支選、一支一支按轉檔）：選 2 支以上影片 → `skinVideoBatch(files, upload)`：
  - 每列：照裁切畫的縮圖（`.skv-crop-ring` 圈圈）、長度、「調整」（`skinVideoPrepare(file, {only:true, crop, start})` 只回傳裁切和起點）、✕。
  - 共用「保留聲音」；按一次「全部轉成頭像影片（N 支）」依序錄，轉好一支就上傳（`upload` = 上傳流程裡的 `addVideo`），中途關閉時轉好的保留。
  - 只用一個 `<video>`（`.skv-batch-work`，轉檔時看得到，iPhone 才會畫影格）：第一次 `play()` 和聲音接線都在點擊裡做，之後換 src 繼續播；WebAudio 一個元素只能接一次，所以接線存在元素上 `skinAudioRig(v)`，元素用完 `skinAudioDone(v)` 才關（單支轉檔也改用這個）。
  - `skinAwake()`：Screen Wake Lock 讓螢幕不暗（單支也用）；轉到一半離開畫面（`visibilitychange`）而且長度不足，回來後重轉一次。
  - 重複：影片的 `ph` 存原檔指紋 `skinVideoSourceId()`（檔案大小＋前後各 256 KB 的 sha256 前 22 碼），`skinVideoKnown()`；批次裡標「已經上傳過」並略過（「照樣轉」可以改），單支會先問。`skinDuplicateOf` 的「看起來一樣」比對略過影片／動圖。
  - 測試 `tests/test_batch_1792.py`。原本打算當 1.79.3，因為 1.79.2 還沒發佈就併進 1.79.2 一起發。
- 頭像影片播放（使用者 10:01「影片上傳完 顯示異常」：放大看是 300×150 黑框、頭像空白；10:04「顯示較慢 且會有卡頓」：能播的那支播到 7.3 秒畫面消失）：
  - 黑框＝`loadedmetadata` 一直沒來（沒有尺寸）。沒有那支檔案（在使用者帳本裡，不能拿），推測是 iPhone 錄的分段 MP4 用 Range 一段一段讀時卡住，或那次轉檔沒錄到畫面；兩種都處理。
  - `skinVideoUrl(id)`：整支 fetch 成 blob URL 再交給 `<video>`（≤ 1 MB；HTTP 快取 immutable，第二次很快）；`skinVideoSet(vid, id, {play, bad})` 用在頭像、放大看、`skinMotionEditor`；播不了（`error`、`videoWidth` 0、20 秒沒資料）→ 頭像換成靜止畫面 `<img>`、放大看顯示靜止畫面＋`.skv-vid-msg`（原因，建議刪掉重傳）；`SKIN_VBAD` 記住，之後頭像直接用靜止畫面。
  - 放大看開著時頭像影片暫停（`skinVidPlay` 也檢查 `dialog.skv-dlg[open]`），關掉再播。
  - 轉檔：`skinVideoRecord()`（原本的錄影）把 canvas 放在畫面上（`host`：單支在進度旁、批次在工作影片旁；WebKit 對不在頁面上的 canvas 可能錄不到畫面）、每畫一格 `requestFrame()`、700 kbps；`skinVideoEncode()` 錄完 `skinVideoCheck(blob)`（blob 播放看 `videoWidth`），沒畫面就不帶聲音重錄一次，還是沒有就丟出「沒有畫面，所以沒有上傳」。
  - 測試 `tests/test_video_play_1792.py`。
- 每天隨機、各頁不重複（使用者 10:09）：`skinDailyPage(n, route, kind, now, ids)`：圖片固定洗牌（種子＝圖片清單），頁面依 `SKIN_PAGE_NAMES` 的順序發牌，整副牌每天位移 `skinDaily(n, kind|all)`（不會連兩天一樣的位移）→ 同一天各頁不同（圖片 ≥ 頁數時）、同頁不連兩天、少於頁數時平均分。背景和頭像各自一副。測試 `tests/test_daily_pages_1792.py`。
- 順暢度（使用者 10:12 待機回來、網路不穩；10:14 換頁卡頓）：
  - 找到的主要原因：頁面重畫時舊的頭像 `<video>` 被直接丟掉，沒暫停（可能在背後繼續解碼），每換一頁又新建一個並馬上播。
  - `SKIN_AV_EL` 記住目前的頭像，被頁面重畫丟掉時 `skinAvatarOff()` 暫停並放進 `SKIN_VPOOL`（最多 4 個），回到同一支影片就直接拿回來用；`skinVidSoon()` 等兩個畫格＋350 ms＋`lsWaitQuiet(1500)` 才播。
  - 回到前景：先全部暫停，700 ms 後等 `lsWaitQuiet(5000)` 再播，掉了資料的播放器 `load()`。
  - 讀影片：`skinVideoFetch()` 先看 Cache Storage `tallomi-skin`；沒有就等 `skinSettle()`（頁面開好 2.5 秒且安靜），`SKIN_VQ` 一次一支，`priority: 'low'`，40 秒放棄；讀到存進 `tallomi-skin`。讀不到不再改成邊讀邊播，保留靜止畫面，`online` 時再試。
  - 背景照片換頁：新照片用 `new Image().decode()` 解碼好才換 `src`（`img.dataset.want`）。
  - 測試在 `tests/test_video_play_1792.py`（換頁重用、暫停、只有一個播放器）。
- 每天的照片和影片先存在手機（使用者 10:24：每天第一次打開時下載當天會用到的，隔天只刪沒被選到的、下載新的）：
  - `skinKeep()` 不再限「電腦沒開也能用」，所有手機都做；`skinWanted()` 只算今天（原本今天＋明天）。
  - 先 `skinSettle()`，檔案之間 `lsWaitQuiet(3000)`，`priority: 'low'`，讀不到就跳過。
  - **全部存好才刪**今天用不到的；沒存齊就保留舊的，並把存到的併進 `pw_skin_kept`。
  - `SKIN_KEEP_MAX` 30 → 40（11 頁背景＋11 頁頭像影片＋靜止畫面）；`skinNewDay()` 換日和 `online` 事件時再跑一次。
  - 測試 `tests/test_keep_today_1792.py`；`test_skin_1784` 的背景檢查改成等待（背景現在先解碼才換）。
- `app/static/app.js`：`openDialog()` 的錯誤訊息 `scrollIntoView({block:'nearest'})`（所有視窗）。
- `app/static/skin.css`：裁切框樣式；`dialog.skin-pickdlg` 改 flex，照片框 `flex:1`、`min-height:170px` 吃剩下的高度（手機、電腦都一樣）。
- `app/static/app-local.js`：離線 `PUT`／`DELETE /api/skin/images/<id>` 也接受 `.mp4`／`.webm`（之前影片離線不能改名、刪除）。
- 測試：`tests/test_video_1791.py` 加裁切（紅藍兩半的影片拖曳後顏色對）、沒有 MP4 的瀏覽器、讀不了的 .MOV；新增 `tests/test_group_1792.py`（手機／電腦：名稱欄看得到、沒填名稱的提示看得到、點已有分類、錯誤訊息捲到看得到、離線影片路由）。
- 本機（最後一版）：完整 1251 通過、31 略過、0 失敗；cp950 1251 通過、31 略過、0 失敗；沒有 Playwright 897 通過、384 略過、0 失敗。中途抓到一個自己的錯：整理分類的名稱欄被誤加進「只勾這幾張」視窗（`test_skin_1785` 抓到），已移除。
- **狀態（2026-12-09 11:20）**：已推 pending（base 1.79.1、ci `no_cloud`、被擋的 run 48219846956、591 個檔案、digest 70c9e4d57813、15 個變更檔）；套用模擬一致，套用後狀態 `/tmp/sim1792`。
- 雲端：額度用完（沒開跑），照 2026-12-08 的同意用 `no_cloud`。沒跑雲端的版本：1.78.9、1.79.0、1.79.1、1.79.2 → 額度回來第一版 `[full]`。

## 1.79.1 頭像影片（2026-12-09 07:28「做影片頭像」，播放方式：「一直循環」）
- 1.79.0 還沒收（還在 pending）→ 1.79.1 包含 1.79.0；更新包從發佈的 1.78.9（`/tmp/sim1789f`）做起，也接受 1.79.0 套用後的狀態（`/tmp/sim1790`）。
- 決定（使用者）：只給頭像用、背景維持照片；最長 10 秒；頭像無聲、**一直循環**（不做其他播放方式）；放大看時才有聲音，有暫停和拖曳進度條；照常每天隨機換；Pinterest 連結不做直接抓。
- `app/book.py`：`SKIN_ID_RE`／`SKIN_MIME` 加 mp4、webm；`_skin_ext(video=True)`（ftyp → mp4、1A45DFA3 → webm，上限 6 MB）；`add_skin_image(..., kind, poster, dur, audio)`：影片或 GIF 一定要有靜止畫面（也存進 `skin_images`），entry 多 `kind`、`poster`、`dur`、`audio`；`_clean_skin` 保留這些（靜止畫面不在帳本的影片整個拿掉）；刪除時連靜止畫面一起刪（沒有別張用的話）；`backup_skin_ids` 和 `_skin_files_into_book` 也算靜止畫面；`edit_skin_image` 不能換影片的內容。
- `app/server.py`：上傳收 `data:video/...;codecs=...` 和 `poster`、`kind: "gif"`；影片的 GET 支援 Range（`make_conditional(..., accept_ranges=True)`）；CSP 加 `media-src 'self' blob:`（上傳前的預覽是 blob）。
- `app/static/app-skin.js`：`skinMotion()`／`skinStill()`；`skinImageFor(sk, route, now, motion)`（背景類只用照片）；`skinApply` 頭像用 `anyId`（可以是影片），只有影片時改成頭像；`skinAvatar()` 影片用 `<video muted loop playsinline>`，`SKIN_VID_SEEN`（IntersectionObserver）＋ visibilitychange 看不見就停，減少動態效果時用靜止畫面；`skinViewer()` 影片：`.skv-vid`、`.skv-vbar`（播放／暫停、`.skv-seek` 0–1000、時間、🔇，有聲音的才顯示）；`skinVideoPrepare()`（預覽、超過 10 秒選起點、保留聲音）→ `skinVideoEncode()`（在按鈕的點擊裡 `play()`，canvas 320 px 正方形＋`captureStream`＋`MediaRecorder`，優先 mp4、退回 webm，900 kbps；聲音用 WebAudio 接進錄影、不接喇叭；第一格附近當靜止畫面）；MediaRecorder 錄的 webm 長度未知時先跳到最後取得長度；`skinGifPrepare()`（3 MB 內原樣保存）；`skinMotionEditor()`（看、改名、★ 設為頭像、配色、刪除）；圖片庫 `skin-kinds`（全部／照片／影片／動圖，`st.k`）、縮圖用靜止畫面＋`▶ 2″`／`GIF`；「每一頁用哪張」只列照片；`skinWanted` 連靜止畫面一起存到手機。
- `app/static/sw.js`：存著的影片遇到 Range 請求回 206（iPhone 播影片一定要）。
- `skin.css`「1.79.1 頭像影片」。測試：`tests/test_video_1791.py`（瀏覽器裡用 canvas 錄一支測試影片上傳、轉檔、當頭像循環播放、放大看的暫停／進度條／🔇、GIF、Range、備份清單）。`test_ui_1786`（sw.js 文字）、`test_ui_153`（滑動重試用 arrow function、先看是否已經換頁）跟著改。
- **狀態（2026-12-09 08:15）**：已推 pending（base 1.78.9 或 1.79.0、ci `no_cloud`、被擋的 run 48194084309、586 個檔案）；套用後狀態 `/tmp/sim1791`。沒跑雲端的版本：1.78.9、1.79.0、1.79.1 → 額度回來第一版 `[full]`。
- 本機：完整 1226 全過；cp950 1225＋1（`test_page_swipe` 的重試寫法有問題，修好後該檔兩種模式都過）；沒有 Playwright 895 通過、360 略過、0 失敗。

## 1.79.0（2026-12-09，使用者 02:20「接著做之後的更新」）
- 1.78.9 已發佈（使用者電腦 02:16，完整測試 1208 通過）。起點 = `/tmp/sim1789f`（01:57 那包套用後）。
- **背景上的字看得清楚**（使用者：既要看到背景也要能看到文字；「其他有優點就直接使用」）：
  - `prefs.skin.read`：`"auto"` 或 40–100（`Book._clean_skin`；舊 `cards_alpha` ≠ 92 且沒有 `read` 時沿用）。設定畫面的「經典風卡片的不透明度」換成「背景和文字」（自動勾選＋滑桿，`readRow()`）。
  - `app-skin.js`：`skinMeasure()` 在這台裝置量背景照片（96 px：平均亮度、明暗差 sd、相鄰差 edge；存 `pw_skin_read`，`v: 2`），`skinReadOf()` → 卡片 82–96%、淡底 0.10–0.36；還沒量好時先用 94%／0.3（偏安全）。`skinReadLevel()` 設 `--glass-p`（動漫風的 `--glass`）、`--cards-p`（經典風卡片）、`--veil`。
  - `skin.css`「1.79.0 背景上的字看得清楚」：動漫風整頁背景的 `::after` 淡底（上方 16% 清楚，往下加深）；交易明細 `table.ledger`、`.filters`、`.fold-btns`、月曆 `.cal-nav`、設定 `.set-group > summary`、頁面 `p.hint`、頁面上的 ghost 按鈕都上 `--glass`；背景模式下 `.pos/.neg/.cal-in/.cal-out` 直接給深一點的顏色（主題把 `--income/--expense` 設在 html 的 style 上，用變數蓋不過）；今天格子的數字深色；側欄「指令面板」對比。
  - `tools/readability_audit.py`：每頁 × 手機 390／電腦 1280，背景用程式產生的黑白格子＋粉紅斜紋（沒有真人照片），檢查每段字「有沒有底」與「疊在全黑／全白照片上的對比」；漸層底的按鈕不量；故意淡化（opacity < 0.6，例如月曆別月的日子）不量；`--style classic` 量經典風卡片。第一次 400 多處，現在動漫風、經典風都 0。測試：`tests/test_readability_1790.py`（含自動調整：花的照片 ≥92%、素的 ≤86%；設定的自動／固定）。
- **圖片庫**（使用者 01:26～01:36）：
  - 點照片開編輯畫面：`skinEditor(im, { onSaved, actions })`，`actions` 是「★ 設為預設」「🎨 配色」「刪除」（刪除後關閉編輯畫面）；縮圖只留名稱和背景／頭像勾選；預設用 `.is-default` 框＋★。
  - 不閃：`skinThumbImg(id)` 每張圖整個 session 只建一個 `<img>`（`SKIN_IMGS`），重畫時搬同一個元素；重畫前後保留 `scrollTop`。
  - `.skin-gallery .skin-add` 改成整列寬、`position: sticky; bottom: 0` 的上傳列。
  - `SKIN_NEW`：剛上傳的 id（到重新開 app 前）排最前面、`.skin-badge.new`「新」；上傳完把框捲回最上面。
  - 上傳前比對：`skinShrink()` 多回 `ph`（9×8 差異雜湊 16 碼＋平均色 6 碼）；`skinDuplicateOf()`：sha256 前 16 碼和帳本 id 一樣 → 直接略過不上傳；`ph` 差 ≤3 位元且平均色每色差 ≤10 → 這一批問一次（照樣上傳／略過）。舊照片沒有 `ph` 的，縮圖載入時這台裝置算好存 `pw_skin_ph`。`Book.add_skin_image(..., ph)` 存 `ph`（`_clean_skin` 保留）。`confirmBox` 多了 `cancelLabel`。
  - 測試：`tests/test_gallery_1790.py`。
- 「照片／影片」兩大分頁改到影片頭像那一版（現在沒有影片，分頁會是空的），已告訴使用者。
- **狀態（2026-12-09 03:17）**：已推 pending（base 1.78.9、13 個檔案、ci `no_cloud`、被擋的 run 48139916827、585 個檔案；已核對使用者電腦是發佈的 1.78.9）。套用後的狀態存在 `/tmp/sim1790`。沒跑雲端的版本：1.78.9、1.79.0。
- 本機：完整 1215 通過＋2 個（舊的 `test_ui_1787::test_cards_see_through_on_the_page` 還在用 `cards_alpha`，改成用 `read`）改完該檔兩種模式都 27 通過；cp950 同樣；沒有 Playwright 892 通過、354 略過、0 失敗。

## 1.78.9 第二次（修正＋額度用完先不跑雲端＋櫻花順暢，同一個版本號，因為 1.78.9 沒有發佈）
- 2026-12-08 使用者收 1.78.9 時在他電腦上的完整測試失敗 1 個：`test_tiers_1789.py::test_quick_leaves_out_only_the_slow_files`。
  - 原因：使用者電腦**沒有裝 Playwright**（他的收更新完整測試是 883 通過、321 略過，約 6 分鐘），`test_mobile_audit.py` 在 import 時整個模組略過，
    快速測試沒有東西可拿掉、也不會印 `deselected`，測試就判錯。程式本身沒問題。
  - 修法：直接用替身 item 呼叫 `conftest.pytest_collection_modifyitems`（不用瀏覽器）；真的收集改挑一個沒有在模組層 importorskip 的慢檔案。
- `test_pull_refresh_1730.py::test_every_page_can_be_pulled`：三組測試同時跑時偶爾看不到短暫的 `.ptr.busy`，改用 MutationObserver 從下拉前就記錄。
- **新的本機檢查（之後每版照做）**：除了完整與 cp950，再跑一次「沒有 Playwright」：`/tmp/noplay/playwright/__init__.py` 只寫
  `raise ModuleNotFoundError("No module named playwright", name="playwright")`，用 `PYTHONPATH=/tmp/noplay TALLOMI_TESTS=full` 跑全部（約 2 分鐘）。
  這次：879 通過、326 略過、0 失敗。
- 更新包同時接受 1.78.8（使用者選 Y 還原）和失敗的 1.78.9（選 N 保留）。
- **安全網的漏洞也一起補**：使用者電腦沒有 Playwright，所以「收更新時一定跑完整測試」其實不會跑到那些慢的畫面測試。
  - `tools/receive_update.py` 加 `screens_testable()`（有 Playwright 而且有 Chromium；`TALLOMI_SCREENS=1/0` 給測試用）。
  - `ci_check`：雲端是 quick、這台電腦又不能跑畫面測試 → 停下來，不套用（要雲端跑過 `[full]` 的版本）；雲端是 full 時只印一句說明。
  - 所以：使用者裝 Playwright 之前，**每一版雲端都要跑 `[full]`**，不然收更新會被擋下。
  - 測試：`test_tiers_1789.py::test_a_computer_without_playwright_needs_a_fully_tested_version`。
- `test_details_1776.py`：圓餅圖還在長大時點下去會點空，改成等 `Chart.animator.running` 結束。
- 本機（改完收更新後重跑）：完整 1176 通過＋1 個偶發（已修、單獨重跑 3 次都過）、cp950 1177 全過、沒有 Playwright 880 通過 326 略過 0 失敗。
- 2026-12-08 18:19 使用者已在 `D:\pennyworth\.venv`（Python 3.14.5，收更新用的就是它）裝好 `playwright 1.65.3` 和 Chromium（`%LOCALAPPDATA%\ms-playwright\chromium-1255`）。
  - 所以之後他電腦收更新時會真的跑畫面測試（預估二十多分鐘），雲端恢復「預設 quick、每 3 版 `[full]`」的規則即可。
  - 注意：先前他在 conda 的 `qcodes` 環境也裝了一份，那份 Tallomi 用不到。
- **雲端額度用完 → 先不跑雲端（使用者 2026-12-08 同意；額度重置後照常跑）**：
  - 更新包的 ci 寫 `result: "no_cloud"`、`reason: "actions_quota"`、`blocked_run`（被擋的那次 run）、`files`／`digest`（本機測過的檔案）、`local`（本機三種結果）。
    產生方式：`/tmp/tests/local_record.py <被擋的 run id> <meta.json> <本機結果…>`（會確認 run 是 HEAD、GitHub 訊息是額度／付款、沒有任何 step 開跑）。
  - `tools/receive_update.py` `no_cloud_check()`：印出警告和本機結果 → 這台電腦要能跑畫面測試（`screens_testable()`）→ 一定親自問一次（連從 Tallomi 按鈕開的也問）。
  - `app/ownerpending.py` `ci_summary` 回 `state: "no_cloud"`、`local`；`app-update.js` `ciBlock` 顯示橘色警告（`.pend-ci.pend-warn`），`ciShort` 寫「沒有雲端測試（額度用完）」。
  - 「查看並發佈」的說明改成「有 Playwright 時包含畫面測試，約二十多分鐘」（原本寫 3～5 分鐘）。
  - 規則寫進 `CLAUDE.md`、`AGENTS.md` 的「Tallomi 專用」。測試：`tests/test_no_cloud_1789.py`。
  - **沒跑雲端的版本**：1.78.9（第二次）。額度重置後的第一版一定 `[full]`。
  - 第一次要使用者手動換上新的 `tools/receive_update.py`（舊的收更新程式一定要雲端紀錄），指令在回覆裡：
    `curl -L -o D:\pennyworth\tools\receive_update.py https://raw.githubusercontent.com/Yeep112/tallomi/pending/files/tools/receive_update.py`。
- **櫻花飄落卡頓**（使用者錄影：飄的時候約每秒 20 格；原本路線是之字形、一次落下急轉 4 次）：
  - `app-skin.js`：每片 `<i>`（平穩往下）裡面加 `<b>`（左右擺動、ease-in-out、alternate，各自節奏 `--sway`，大小 `--s`）；容器放在 `#skin-art` 後面（飄在照片前、`.app` 後）。
  - `skin.css`：`@keyframes skin-fall` 只有 `translate3d(0,0,0)`→`translate3d(0,112vh,0)`；`skin-sway` 只有 translate3d＋rotate；keyframes 裡不用 CSS 變數；`will-change: transform`。
  - 我這邊沒有 iOS Safari 可以量；Chromium（手機寬、CPU 4 倍慢）開關花瓣都穩定 60 格。使用者若還覺得卡：減少花瓣、捲動時暫停。
  - 測試：`tests/test_petals_1789.py`。
- 本機（全部改完）：完整 1188、cp950 1188 全過；沒有 Playwright 885 通過、332 略過、0 失敗。
- **使用者電腦第一次跑畫面測試（19:25～19:45）：5 個失敗、1188 通過**（`test_details_1776` 手機、`test_failures_1732[390]`、`test_swipe_1601`、`test_ui_149` 手機清單、`test_ui_153::test_page_swipe`）。
  - 原因：`app/ownerpending.py` 的 `STORE`（程式資料夾旁的 `tallomi-update-backups`）在使用者電腦是真的；裡面 19:24 的 `last-result.json`（no_ci）讓每個測試頁面上方多出結果提示條。
    我這邊在 `/tmp/tallomi-update-backups` 放一樣的檔案就重現。
  - 修法：`tests/conftest.py` 加 autouse `_never_this_pcs_update_results`，每個測試把 `ownerpending.STORE` 換成自己的 `tmp_path/_update_store`。測試：`tests/test_isolation_1789.py`。
  - 讀使用者電腦的 `D:\tallomi-update-backups`（使用者同意的唯讀權限）看 `last-result.json` 和 `test-report-1.78.9.txt`。
  - 本機（有那個 no_ci 檔案在）：完整 1190、cp950 1190 全過；沒有 Playwright 887 通過、332 略過、0 失敗。
- **第三輪（2026-12-09 凌晨）**：
  - 使用者 21:13 收的是舊包（只重跑上次沒過的 4 個，還是沒過）；01:10 收了 21:20 那包，只重跑上次沒過的，剩 2 個沒過：
    `test_details_1776`（手機：圓餅圖被分頁列蓋住，改成先捲到畫面中間、不在分頁列下面再點）、`test_ui_153::test_page_swipe`（月曆下方的條要先捲進畫面；太快的滑動在忙的電腦上會被吃掉，像上面一樣再滑一次）。
  - **收更新的黑色視窗直接列出沒過的測試和第一行原因**（使用者要求）：`tools/receive_update.py` 加 `reasons_of()`（從每個測試自己那段報告讀第一行 `E `、還在等的元素、停在測試的哪一行）、`show_failures()`；`failures_of()` 的 why 用比較完整的那個並附 `— tests/x.py:行號`。Tallomi「看是哪些」也一樣（`.fail-list li` 加 `overflow-wrap: anywhere`）。測試：`tests/test_failure_reasons_1789.py`（用使用者電腦真實報告的格式）。
  - **背景每天隨機換**（使用者：背景照片也要每天隨機更換）：指定了固定圖的頁面不會跟著換，以前沒提示。`app-skin.js`：「換圖」下面 `#skin-pin-note` 列出固定的頁面＋「全部改回每天隨機換」（保留「這頁不顯示圖片」）；只有 1 張勾「背景」時提醒；放大看圖的按鈕在輪播模式叫「固定這一頁用這張」，固定的頁面多「這一頁改回每天隨機」。測試：`tests/test_daily_bg_1789.py`。
  - **「＋ 上傳圖片」移到圖片框最後**（使用者要求）。測試：`tests/test_upload_last_1789.py`；`test_skin_1783` 改看 `lastElementChild`。
  - 本機：完整 1203 全過；cp950 1202 過、1 個（`test_page_swipe` 那一步，忙的時候滑動被吃掉）改成再滑一次後，該檔在兩種模式都過；沒有 Playwright 890 通過、342 略過、0 失敗。
- **下一版（使用者 2026-12-09 01:30～01:44 說的，全部放下一版）**：
  1. 背景上的文字看得清楚：每張照片自動算亮度和花不花決定遮多少、內容後面的閱讀底（手機上方露出照片）、卡片外文字加柔邊、灰字加深、按鈕和輸入框實心底、一個「看得到背景 ←→ 文字清楚」滑桿（預設自動）、用很花的測試圖量每頁文字對比的自動檢查。（使用者：「其他有優點就直接使用」）
  2. 圖片庫：點縮圖不要整框重畫（現在 111 張全部重載會閃、捲動位置會跳）；點照片直接進編輯畫面，「設為預設／配色／刪除」移進編輯畫面；「＋ 上傳」在很多張時固定在框底；剛上傳的先排最前面標「新」；上傳前在手機上比對重複的照片（同一張就不再上傳）。
  3. 兩大類「照片」「影片／動圖」分頁（圖片庫和「只勾這幾張」都有）。
  4. 下下版：頭像可以用影片／動圖。**只給頭像用，背景維持照片；最長 10 秒**；上傳時在手機縮成約 320px、去聲音、存封面；縮圖不播只顯示封面＋▶；頭像看不見、切頁、減少動態效果時暫停；手機存今天和明天的。Pinterest 連結不做直接抓取（條款和穩定性），從相簿選。
     - 使用者 02:02 給的範例：iPhone 螢幕錄影 .mov，884×884、HEVC 60fps、有聲音、6.6 秒、12.4 MB → 上傳時要能處理 HEVC（iPhone 的 Safari 可以解；Windows 的瀏覽器不一定能解 HEVC，解不了就說「請用手機上傳」），轉成 H.264 約 320px、24～30fps、無聲，約 0.5～1 MB。
     - 聲音（使用者 02:10 決定）：**頭像永遠無聲；放大看時才有聲音**。上傳時保留一條小的聲音（約 64 kbps，10 秒約 80 KB；上傳畫面可以取消勾「保留聲音」）。
       放大看是點頭像開的（算使用者手勢），所以能直接出聲，並有 🔊／🔇 按鈕。Safari 沒有 video.captureStream：轉檔時聲音用 WebAudio（createMediaElementSource → MediaStreamDestination）接進 MediaRecorder。
     - 放大看影片：暫停／播放按鈕、可拖曳的進度條（停在想看的畫面），手機和電腦都要好按。
     - 使用者：同一支一直循環播放太重複 → 加「播放方式」：播一次停在漂亮的一格（切頁或點一下再播，預設）／每隔一陣子再播一次／一直循環；仍保留每天隨機換（影片和照片一起照「換圖」規則輪）。
- **狀態（2026-12-09 01:57）**：重新推 pending（26 個檔案、ci `no_cloud`、被擋的 run 48123893356、582 個檔案）。接受 1.78.8 和三種 1.78.9（01:10 套用的那包已核對使用者電腦）。
- （舊）**狀態（2026-12-08 21:20）**：重新推 pending（20 個檔案、ci `no_cloud`、被擋的 run 48068440960、579 個檔案）。接受 1.78.8、第一次的 1.78.9、19:25 套用的 1.78.9（已核對使用者電腦的檔案）。等使用者收更新。
- （舊）**狀態（2026-12-08 19:20）**：已推 pending（base 1.78.8 或 1.78.9、19 個檔案、ci `no_cloud`，被擋的 run 48048427003，`tallomi-dev` 的 commit 是這次 [full] 那個）。兩種起點都模擬套用過，結果和本機測過的 578 個檔案一致。等使用者先換收更新程式、再收更新。

## 1.78.9（已推 pending，給 1.78.8；`tallomi-dev` ded042d；本機 1176、cp950 1176、雲端 Windows 完整 1169（41 分鐘）全過，更新包模擬套用一致；等使用者收更新）— 雲端測試分兩級（使用者要求：慢的畫面測試累積幾版才跑一次）
- 量測（本機 `--junitxml`，總共 1234 秒）：最慢的 23 個檔案約占 76%，`test_mobile_audit` 一個就占 22%。
  - 這 23 個列在 `tests/slow_files.txt`。
  - 本機快速測試 4 分 52 秒（906 個通過、276 個略過），完整測試 20 分 46 秒。
- `tests/conftest.py` 加 `pytest_collection_modifyitems`：`TALLOMI_TESTS=quick` 時略過清單裡的檔案（新檔案不在清單裡，所以新版本自己的測試一定跑）。
- 雲端 workflow（`tallomi-dev` 的 `.github/workflows`）：
  - 推送預設 quick；commit 訊息有 `[full]` 或手動執行（預設 full）時跑完整。
  - log 會印 `Tallomi test tier: …`；我的 `ci_record.py` 會把 `tier`、`skipped_slow` 寫進 update.json 的 ci 紀錄。
- `tools/receive_update.py`：
  - `run_logged` 一律帶 `TALLOMI_TESTS="full"`，所以使用者電腦收更新時一定跑完整測試，這是安全網。
  - `ci_check` 會印出雲端跑的是快速測試、略過幾個。
- 顯示：`app/ownerpending.py` 的 `ci_summary` 多了 `tier`、`skipped_slow`；`app-update.js` 加 `ciTierNote()`，`ciShort` 加註「（快速）」。
- 規則（之後每一版照做）：
  - 雲端 quick 是預設。每 3 版，或改到收更新、CI、測試工具、`tests/conftest.py`、`slow_files.txt` 時，commit 加 `[full]`。
  - 本機和 cp950 模擬每版仍跑完整（和雲端同時跑，不多花時間）。
  - 上一次雲端 full：1.78.8。本版改到收更新工具，所以用 `[full]`。
- 測試：`tests/test_tiers_1789.py`。
- 2026-12-08 17:00：`tallomi-dev` 的 Actions 不能再跑了，GitHub 回「recent account payments have failed or your spending limit needs to be increased」。私人 repo 的免費分鐘數用完了，Windows 算 2 倍，今天跑了十幾次。
  - 1.78.9 的 pending 用的是在這之前通過的完整 CI，可以收。
  - 之後的版本要等使用者決定：等下個月額度重置、提高花費上限（要付費）、或改在免費的地方跑。
  - workflow 加了 `paths-ignore`（`docs/**`、`*.md`），只改紀錄的 commit 不再跑測試。

## 1.78.8（已發佈；給 1.78.7）— 卡片不透明度、每天換在午夜換、離線只看手機存的圖、放大縮小排版不跑掉
- 原本想併進 1.78.7、重做 pending，但使用者在這之間已經收了第一版 1.78.7（main deb5e63），所以改成 1.78.8。
  - `skin.cards_alpha`（40–100，預設 92）會設成 `--cards-p`，`html[data-cards]` 的 `--glass` 用它。
  - 每天換：`skinDaily` 本來就用本地日期。新增 `skinAtMidnight()`（排到下一個本地 00:00:02，最長 6 小時重新檢查一次）、`skinNewDay()`（`visibilitychange`／`focus` 時日期變了就 `skinApply()`）。
  - 離線看圖：`skinViewer()` 在 `skinAway()` 時只列 `skinKeptIds()` 裡的圖；圖片庫沒存的加 `.not-kept`（顯示「未存到手機」）。
  - 放大縮小：
    - 721–960 px 時，動漫風 `.side` 改成 static／auto 高度（原本 `height: calc(100vh - 24px)` 蓋滿畫面）。
    - 手機規則一律用共用的 media query（舊測試要求）；`.rp-kinds` 按鈕可以換行、`.cm-add` 輸入框可以縮、`.tally-val .ccy` 不換行、`.controls select` 不超寬。
    - ≤360：`.tally-val` 16px、月曆金額 10px（手機檢查工具最小只允許 10px）、`.field`／日期欄可以縮、`.cal-nav` 可以換行。
  - 雲端 Windows 偶發失敗：`test_pull_refresh_1730` 投資頁下拉要等股價網站，等待時間 15→45 秒；`test_the_hue_goes_into_the_book` 的等待條件先確認 `S.st` 已載入。
  - `test_ui_153::test_page_swipe` 在雲端 Windows 偶發失敗（太快的滑動被慢機器漏掉）：改成先等回彈結束，滑一次沒換頁就再滑一次。
  - 測試：`test_zoomed_in_screens_keep_their_layout`（960×600、820×514、312、260；11 頁，也會把 `<details>` 全打開再查）。Chrome 裡收起的 `<details>` 內容仍有大小，所以要排除；`.tablewrap` 本來就能左右捲。
- 雲端 CI 的時間上限從 45 分鐘放寬到 75 分鐘（測試超過 1200 個，慢的機器跑到 89% 就被取消）。
- 測試：新的放在 `tests/test_ui_1787.py`（這個檔案現在共 27 個）。

## 1.78.7（已發佈；給 1.78.6）
- 經典風卡片：
  - `skin.classic_cards`（`SKIN_DEFAULT` 加上、bool 清理）。
  - `skinApply()` 只在經典風加 `html[data-cards]`。
  - `skin.css`：1.78.6「照片背景上的字加淡色底」那段選擇器改成 `html:is([data-skin="anime"], [data-cards])[data-art="background"]`；`html[data-cards] .section` 卡片；經典風的紗從 68% 降到 38%。
- 圖片分類／搜尋：
  - 圖片清單的項目多了 `group`、`hue`（只在有值時出現，舊測試比對整個 entry 不受影響）。
  - `Book.set_skin_group(ids, group)` ＋ `PUT /api/skin/groups`；`edit_skin_image(..., group, hue)`：換圖時 `hue` 清掉，複本保留分類。
  - `app-local.js`：`LOC_LOG` 加 `PUT /api/skin/groups`（離線可做）。
  - `app-skin.js` `skinSettings()`：
    - `filterBar(st, changed, extra)` 是搜尋框加分類按鈕（全部、各分類、未分類）。
    - 圖片庫（`galState`，選的分類記在 `localStorage pw_skin_group`）、`pickDialog`（「全選這裡的」）、`groupDialog()`（整理分類）都用它。
    - 選著分類時上傳的圖片會放進那個分類（`newIds`）。
- 自訂首頁左右欄：
  - `home_layout.side`（`_clean_home` 只在有給時輸出，所以「還原預設」照樣什麼都不存）。
  - `app-home.js`：`homeSide()`、每列「左欄／右欄」按鈕（≤1100 px 時隱藏）。
- 主色存帳本：
  - `skinPalette()` 先用 `entry.hue`；1.78.6 存在 `localStorage` 的值第一次會搬進帳本（`skinSaveHue()` 送 `PUT /api/skin/images/<id> {hue}`）。
  - 灰階圖只記在本機（`'none'`）。
- 使用者影片（1.78.6 手機）：
  - 放大圖片是空框：`skinViewer()` 的 `.skv-stage[data-state=loading|ok|missing]`；載入中有圓點、讀不到寫一句話。說明改成名稱加「第 n 張，共 N 張」加分類（null 先濾掉，`replaceChildren` 會把 null 變成字）。
  - 手機投資頁 `.worth:not(.top) > .month` 改兩欄。
  - `#stale-note` 加陰影。
  - 空框的原因推測是手機在「電腦沒開也能用」時，放大畫面列出所有圖、但手機只存了一部分；電腦的 log 沒有圖片請求紀錄，無法確認。
- 使用者已收 1.78.6（電腦 log：00:54 起是 1.78.6），更新包只接 1.78.6。
- 測試：`tests/test_ui_1787.py`（16 個）。

## 1.78.6（已發佈；給 1.78.5）— 介面修正與美化（使用者看了 1.78.5 的介面檢查清單，A／B／C 與加碼全部要做）
- A 修正：
  - 手機總覽四格固定 2×2（`style.css`；拿掉 `toggleParts` 左右滑；`test_ui_152` 跟著改）。
  - `app.js` `num()` 四捨五入後是 0 就顯示 0（不會有 −0）。
  - 換匯：`.ex-line > .ex-ccy-pick` 不縮（之前被金額欄擠成一個字）；`.ex-swap` 改成放在兩個框中間（grid 裡 `margin: -14px 0`），不壓「可用餘額」。
  - 動漫風＋整頁背景時，直接在圖上的字加淡色底（`skin.css`：`.worth`、`.inv-note`、`.page-head .sub`、`.charts`、`.tiles`、`#view > .empty-rich`、`.tr-switch`）。
  - 截圖裡的星星是示範圖片自己的，不是介面裝飾，所以處理方式是加淡色底。
- B 美化：
  - `app-skin.js` `skinPalette()`：動漫風改 `PALETTE`（原地 splice，所有圖表、圖例共用）。顏色從這頁圖片的主色相展開 8 色（`skinHueOf()` 用 40 px 軟圖，算過的存 `localStorage tallomi:skin-hue:<id>`）；經典風還原。
  - `app.js` 在畫頁面前呼叫 `skinPaletteNow()`；換色時只重畫目前這頁（`S.route === currentRoute()`）。
  - `skinFadeEdges()`：完整顯示的背景依 object-fit／object-position 算出圖片實際範圍，用兩層 mask（intersect）淡出邊緣；視窗改大小時重算。
  - 動漫風月曆「今天」用 `--brass-wash` 加框；手機選單 `.side::before/::after` 改淡色漸層加 ‹ ›。
- C 版面：
  - `emptyState()`（Twemoji 圖、說明、按鈕；離線也有圖）：代墊、投資、標籤。
  - 手機類別清單的動作收進「⋯」（`.cm-row.open .cm-acts` 下拉選單）。
  - 總覽 `.ov-cols`：≥1520 px 兩欄（`HOME_SIDE_BLOCKS`＝events、reminders、budget、goals、networth 在右）。較窄時 `.ov-col { display: contents }`，加上每個區塊的 `order`，維持自訂首頁的順序；電腦版總覽上方數字 `space-between`。
  - 「知道了」記在帳本：設定 `hints_done`（`book.add_hints_done` 取聯集、名稱限 `[a-z0-9_-]`），`LOC_SETTINGS` 加 `hints_done` 讓離線也能記；`hintDone()`／`markHintDone()`，交易頁滑動提示改用它。
- 加碼：
  - 總覽「本月／今年」切換：`summary.year`（`book.py` 同一個迴圈順便加總），`spanBits()`，記在 `localStorage pw_ov_span`。
  - 換頁淡入 `viewEnter()`（`#view.v-enter`，只動透明度，0.14 秒，有 reduced-motion 例外）。
  - 圓角共用 `--r-1/2/3`：`style.css` 把 6／8／10／12／14／16 px 換成變數；動漫風在 `skin.css` 設得更圓。
- 使用者影片（1.78.5 手機）：
  - 角色圖片變「?」：手機副本 `skin_images` 的內容是空的，`/api/skin/images/<id>` 回了空的 200，而且帶 `immutable`，瀏覽器和 `tallomi-skin` 快取就一直留著空圖。修法：
    - `Book.skin_image` 遇到空內容回 404；
    - `skinUrl` 加 `?v=2` 換網址，避開瀏覽器已經記住的舊網址；
    - `sw.js` 和 `skinKeep()`／`skinBlob()` 比對時用 `ignoreSearch`，空的副本刪掉；
    - 全域 `error`／`load` 監聽：壞掉的 `/api/skin/images/` 圖加 `.skin-broken`，父元素加 `.skin-missing`（縮圖顯示「電腦連線後顯示」）。
  - 暗的照片背景：`h1` 加光暈、👁 ⓘ ? 加淺色圓底，標籤頁的 `.chart-box`、`.bm-bar`、`#view > .controls` 加淡色底。
  - 圖片庫 `.skin-gallery` 加框線；手機縮圖改 84 px，一排三張。
- 圖片依名稱排：`skinByName()`（`Intl.Collator` numeric）。用在圖片庫、`pickDialog`、`skinViewer` 的 ‹ ›、兩個下拉選單；`skinDaily` 的輪換順序不變。
- 手機上傳：`skinShrink()` 在不能編 WebP 的瀏覽器（iPhone Safari）把照片存成 JPEG 0.9，有透明的才用 PNG（`skinHasAlpha()`）。
  多張依序傳：按鈕顯示「上傳中 n／N」，最後一個提示；預設圖只在有變時才 PUT 一次。
- 跟著改的舊測試：`test_ui_152`（手機 2×2）、`test_home_160`（區塊在 `.ov-col` 裡）、`test_import_sheets_api`（prefs 多了 `hints_done`）。
  `app-guide.js` 類別頁的三個「試試看」在手機上指向「⋯」。
- 測試：`tests/test_ui_1786.py`（35 個）。
- 沒做的：
  - 經典風卡片陰影維持扁平（經典風本來就沒有卡片）。
  - 「其他股票・ETF」頁的空白狀態沒改。

## 1.78.5（已發佈；`tallomi-dev` 636bac3）
- 離線（手機「電腦沒開也能用」）能做的更多：`app/static/app-local.js` `LOC_LOG` 加收據照片 POST/DELETE、目標、股利、`invest/auto`、`fx/auto`、
  `advances/count-friends`；`LOC_SETTINGS` 加 `base_currency`、`onboarded`。收據照片的內容不是 JSON：`LOC_RAW` + `locB64`／`locUnB64`，
  紀錄裡存 `{__raw, type}`，補送時用 Blob 傳。手機編號在補送時換成電腦的：`LOC_KIND` 加 `goals:'goal'`、`receipts:'rcpt'`，`locPathInfo` 認得
  `invest/dividends`（`div`）；補送後記下 `rcpt` 的對照。
- 離線拍的照片：`locKeepPhoto()` 放進 Cache Storage `tallomi-skin`，`sw.js` 對 `/api/receipts/<id>` 先問電腦、不通才用手機存的；補送完
  `locForgetPhotos()` 清掉（手機副本的照片編號和電腦的不同，留著可能對到別張）。
- 沒做離線的（刻意）：匯入、備份、Google 試算表（`server.py` `LOCAL_ONLY`：手機本來就不能做）、改 PIN（`PUT /api/lock`）、配對、`calendar/feed`、
  用編號刪收件匣（手機編號不可靠，改用 `/api/inbox/remove`）。
- 離線清單：`locLabel()`／`locDesc()` 每種變更都寫成文字；`locReplay()` 補送完的提示列出各類幾筆（`tally`）。
- 輪播清單批次勾選：`app/static/app-skin.js` `paintPoolBar()`、`pickDialog()`、`setSkip()`；`skin.css` `.skin-poolbar`、`.skin-pick*`。
- 測試：`tests/test_skin_1785.py`。本機 1110、cp950 模擬 1110、雲端 Windows 1103 全過；更新包模擬套用一致。等使用者收更新。

## 1.78.4（已發佈）
- 備份瘦身：`Book.make_backup_file()`（所有備份都經過它；「下載備份檔」用 `slim=False` 保留圖片）把圖片寫到 `backups/skin/<id>` 一次，
  從備份檔刪掉並 VACUUM；之前含圖的備份在下一次備份時一起瘦身；`prune_skin_store()` 刪掉沒有備份再列出的圖。
  第二份存放處另有自己的 `skin/`（`autobackup.py` `_copy_second`）。還原時 `_skin_files_into_book()` 依清單從 `backups/skin`、第二份的 `skin/`、舊的 `data/skin` 補回。
- 輪播清單：`prefs.skin.skip_bg` / `skip_avatar`（`_clean_skin` 只留存在的圖）；`app-skin.js` `skinPool()`；縮圖下「背景」「頭像」勾選框。
- 手機離線圖片：`localcopy.snapshot` 保留 `skin_images` 的名字、清空內容；`skinKeep()` 在手機連得到電腦時把今天和明天要用的圖（`skinWanted()`，最多 30 張）
  存進 Cache Storage `tallomi-skin`；`sw.js` 對 `/api/skin/images/` 先找這個快取；`LOC.mode === 'local'` 時 `skinApply()` 只用存好的圖。
- 離線改外觀與圖片：`app-local.js` `LOC_SETTINGS` 加 `skin`、`LOC_LOG` 加 `/api/skin/images` 的 POST/PUT/DELETE（圖片 id 是內容雜湊，兩邊一致）；
  `skinKeepNow()` 讓離線新增的圖立刻顯示（data URL 自己解碼，頁面不能 fetch data:）；`skinBlob()` 先讀手機存的圖。
- 測試：`tests/test_skin_1784.py`。
- 狀態：本機 1091、cp950 模擬 1091、雲端 Windows 1084 全過；更新包在副本上模擬套用和 CI 測過的檔案一致。等使用者收更新。

## 1.78.3（已發佈）
- 背景與標題旁頭像同時顯示：`avatar_too`、`avatar_image`；`skinAvatarFor()`（照換圖規則、撞到背景那張就換下一張）；放大畫面「頭像用這張／頭像改回隨機」。
- 圖片不限張數（拿掉 40 張上限），`#skin-gallery` 是可捲動的框。測試 `tests/test_skin_1783.py`。

## 1.78.2（已發佈，併在 1.78.3 一起收）
- 角色圖片存進帳本的 `skin_images` 表；`/api/skin/images/<id>` 從帳本讀並長期快取（`server.py` 的 no_cache 例外）。
- 順暢度：卡片與手機選單不用 `backdrop-filter`；網點改在固定的 `#skin-bg`（不用 `background-attachment: fixed`）；整頁背景補滿用 `skinSoft()` 40 px 縮圖；縮圖 lazy。
  量法：`perf.py`（Playwright、CPU 慢 4 倍、量換頁時間與捲動畫格）。

## 1.78.0–1.78.1（已發佈）
- 動漫風外觀（`skin.css` 全部包在 `html[data-skin="anime"]`）、背景漸層、角色圖片、圖片編輯器（`skinEditor()`）、頭像大小、點頭像放大（`skinViewer()`）、標題區背景、整頁背景大小與縮放、每天隨機換（`skinDaily()`）、經典風圖片不蓋字。

## 還沒做 / 之後
- 影片裡「Tallomi 這一輪」的項目（`tallomi:` 前綴、Service Worker 範圍、publish.bat 發佈前檢查、更完整的 docs）等使用者說開始。
- 圖片庫分類／搜尋、輪播清單的批次勾選。
