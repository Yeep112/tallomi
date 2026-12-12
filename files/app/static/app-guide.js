/* Tallomi — 使用說明 (1.74.0).
   Two layers, so nobody has to guess what a button does and nobody is interrupted while they do not need it:
   1. 「這頁可以做什麼」: a round "?" next to every page title opens a list of everything that page can do, one line each with the steps, and
      「試試看」 shows the very button or area on the page (it is brought into view and glows for a moment).
   2. 小提示: a tip appears once, at the moment it is useful (the third time the same entry is typed: "save it as a template"), one at a time and
      never while a dialog is open. Each says what to do and can show where. Settings → 外觀 turns tips off or shows them all again.
   The texts live here, in one place, so a new feature adds its line to GUIDE (and, if it is easy to miss, a tip to TIPS).
   Only functions and data here: S, h(), openDialog() and the page builders live in app.js, which loads after this file. */
'use strict';

// ---- 1. what each page can do ------------------------------------------------------------------------------------------------------
// t: name, d: one line, s: steps, at: what 試試看 shows ({ sel, text } = the first element matching sel whose text contains text;
// doc: true looks in the whole document instead of the page; a list = the first of several places that is there),
// only: 'phone' | 'desk' when it exists on one of them only.
const GUIDE = {
  overview: [
    { t: '記一筆', d: '記下一筆支出、收入。', s: ['按「記一筆」', '選類別、輸入金額（備註可以不填）', '按「記下」'], at: { sel: 'button', text: '記一筆' } },
    { t: '點類別直接記', d: '點一個類別磚塊，就用那個類別記一筆。', s: ['在「支出」或「收入」的磚塊中點一個類別', '輸入金額，按「記下」'], at: { sel: '.tile.has-share, .tile:not(.add)' } },
    { t: '編輯或排序磚塊', d: '改類別名稱、圖示，或調整磚塊的順序。', s: ['連點兩下磚塊，可以編輯類別與圖示', '拖曳磚塊換位置（手機先按住一下再拖）'], at: { sel: '.tile.has-share, .tile:not(.add)' } },
    { t: '轉帳', d: '在兩個自己的帳戶之間移錢（例如領錢、繳卡費），不算收入或支出。', s: ['按「轉帳」', '選從哪個帳戶到哪個帳戶、金額', '按「記下」'], at: { sel: 'button', text: '轉帳' } },
    { t: '看其他月份', d: '總覽的收支、磚塊都換成那個月的。', s: ['按標題下方的「上一個月」「下一個月」'], at: { sel: 'button[aria-label="上一個月"], button', text: '上一個月' } },
    { t: '接下來的行程', d: '今天和接下來 7 天的行程與預計花費；點行程可以記這次花費或分帳。', s: ['在「接下來的行程」按「＋ 行程」新增', '點一個行程看詳細'], at: { sel: '.ev-home' } },
    { t: '自訂首頁', d: '決定首頁要顯示哪些區塊、順序。', s: ['按「自訂首頁」', '勾選要顯示的區塊、調整順序'], at: { sel: '.home-edit-btn' } },
    { t: '儲蓄目標', d: '設一個存錢目標，看進度和照目前速度何時達成。', s: ['按「設定目標」', '填目標金額、日期，選要算哪個帳戶'], at: { sel: 'button', text: '設定目標' } },
    { t: '校正餘額', d: '帳戶餘額和銀行對不上時，直接輸入實際餘額，差額會記成一筆調整。', s: ['按「校正餘額」', '選帳戶、輸入現在的實際餘額'], at: { sel: 'button', text: '校正餘額' } },
    { t: '隱藏金額', d: '在別人面前打開時，先把這一頁的金額藏起來。', s: ['按標題旁的眼睛圖示'], at: { sel: '.page-head .eye' } },
  ],
  calendar: [
    { t: '新增行程', d: '記下約會、聚餐、繳費日等行程，可以設時間、和誰、地點、提醒、重複和預計花費。', s: ['按「＋ 行程」（或長按某一天選「新增行程」）', '填要做什麼、日期和時間', '按「新增」'], at: { sel: '.cal-add-ev' } },
    { t: '看某一天', d: '點月曆的某一天，下方列出那天的行程和每一筆收支。', s: ['點月曆上的某一天'], at: { sel: '.cal-cell.today, .cal-cell:not(.out)' } },
    { t: '在某一天記一筆', d: '再點一次已經選好的那一天，就直接記在那一天。', s: ['點某一天（選好）', '再點一次同一天', '輸入金額，按「記下」'], at: { sel: '.cal-cell.sel, .cal-cell.today' } },
    { t: '吃完飯一鍵記帳', d: '點行程，按「記這次花費」，日期和備註都幫你填好，花了多少會算進這個行程。', s: ['點下方或總覽的某個行程', '按「記這次花費」', '輸入金額，按「記下」'], at: [{ sel: '.ev-row' }, { sel: '.cal-add-ev' }] },
    { t: '分帳給朋友', d: '行程裡的朋友會自動填進分帳，朋友要還的錢出現在「代墊」。', s: ['點行程', '按「分帳」', '填每個人的金額'], at: [{ sel: '.ev-row' }, { sel: '.cal-add-ev' }] },
    { t: '看和某人的紀錄', d: '點行程裡的人名，看見過幾次、一起花了多少、他還欠你多少。', s: ['點行程', '點「和誰」裡的名字'], at: [{ sel: '.ev-row' }, { sel: '.cal-add-ev' }] },
    { t: '記收入或轉帳', d: '在某一天記收入或轉帳。', s: ['長按那一天（電腦可按右鍵）', '選「收入」或「轉帳」'], at: { sel: '.cal-cell.today, .cal-cell:not(.out)' } },
    { t: '換月份', d: '看其他月份，或回到今天。', s: ['按「上一個月」「下一個月」', '手機也可以在月曆左右邊緣滑動', '按「今天」回到這個月'], at: { sel: 'button', text: '今天' } },
    { t: '看那天的明細', d: '下方列出選取那天的每一筆，可以直接改。', s: ['點某一天', '在下方的明細按「編輯」'], at: { sel: '#view h2' } },
  ],
  transactions: [
    { t: '找交易', d: '用關鍵字、類別、帳戶、日期篩出想看的交易。', s: ['按「篩選」', '輸入關鍵字或選條件'], only: 'phone', at: { sel: 'button', text: '篩選' } },
    { t: '找交易', d: '用關鍵字、種類、帳戶、日期篩出想看的交易。', s: ['用交易列表上方的搜尋框和選單', '按「清除篩選」回到全部'], only: 'desk', at: { sel: '#view select' } },
    { t: '按日／按月／按年看', d: '把交易依日、月或年分組，看每組的合計。', s: ['按上方的「按日」「按月」「按年」'], at: { sel: 'button', text: '按月' } },
    { t: '改一筆交易', d: '金額、類別、日期記錯了都可以改。', s: ['點那一筆的「編輯」（或點整列）', '改好按「儲存」'], at: [{ sel: '#view button', text: '編輯' }, { sel: '#view .tx, #view tbody tr' }] },
    { t: '刪除或再記一筆', d: '手機上把交易往左滑是刪除（可以復原），往右滑是用同樣內容再記一筆。', s: ['在交易上往左或往右滑'], only: 'phone', at: { sel: '.swipeable, #view .tx' } },
    { t: '一次改很多筆', d: '勾選多筆，一起改類別、加上或移除標籤，或刪除（都可以復原）。', s: ['勾選交易左邊的方框', '在出現的工具列選要做的事'], only: 'desk', at: { sel: '#view input[type=checkbox]' } },
    // (1.81.4: a phone's tick boxes come with a long press)
    { t: '一次改很多筆', d: '選多筆，一起改類別、加上或移除標籤，或刪除（都可以復原）。', s: ['長按一筆（約半秒）開始多選（用滑鼠時直接勾左邊的方框）', '再點其他要選的那幾筆', '在上方出現的工具列選要做的事；按「取消勾選」結束'], only: 'phone', at: [{ sel: '#view .tx-row' }, { sel: '#view input[type=checkbox]' }] },
    { t: '鍵盤快速操作', d: '電腦上用方向鍵選交易，按 D 再記一筆、C 複製一筆。', s: ['在交易頁按方向鍵選一筆', '按「?」看全部快捷鍵'], only: 'desk' },
    { t: '記一筆', d: '在交易頁直接記。', s: ['按右下角的「＋」（電腦在上方的記帳列）'], at: [{ sel: 'body > .fab', doc: true }, { sel: '#view form button[type=submit]' }] },      // (1.81.4: the phone's + is one button for every page, outside the page)
  ],
  advances: [
    { t: '分帳', d: '一桌人吃飯由你先付，一次記下每個人的份。', s: ['按「＋ 分帳」', '輸入總額、勾選一起吃的人', '按「記下」'], at: { sel: 'button', text: '分帳' } },
    { t: '收款', d: '朋友還錢時記下，並選還到哪個帳戶。', s: ['在待收的那一行按「收款」', '選帳戶，按「記下」'], at: { sel: '#view h2', text: '待收' } },
    { t: '幫朋友付和報帳的差別', d: '幫朋友付算成你的支出、收回來算收入；先付款待報帳的兩邊都不算收支。', s: ['記一筆時在「這筆是」選「幫朋友付」或「先付款，之後報帳」'] },
    { t: '報帳到期自動入帳', d: '報帳可以設預計收到錢的日期，到那天自動記成已收款；逾期會提醒。', s: ['記報帳時填「預計收到」的日期'] },
    { t: '篩選', d: '只看待收、已結清、朋友或報帳。', s: ['按上方的「待收」「已結清」「朋友」「報帳」'], at: { sel: 'button', text: '已結清' } },
  ],
  exchange: [
    { t: '換匯', d: '台幣和外幣之間換匯，記成兩個帳戶間的一筆轉帳。', s: ['選銀行和「我要買外幣／我要賣外幣」', '選帳戶、外幣、輸入金額', '按「確認換匯」'], at: { sel: 'button', text: '確認換匯' } },
    { t: '哪家最划算', d: '用你記錄的各銀行牌告匯率，比較換同樣金額哪家最省。', s: ['往下看「哪家最划算」'], at: { sel: '#view h2', text: '最划算' } },
    { t: '更新匯率', d: '從銀行官網抓最新牌告匯率；跟銀行 App 不一樣可以直接改。', s: ['按「立即從官網更新」', '或在牌告匯率表改數字後按「儲存」'], at: { sel: 'button', text: '立即從官網更新' } },
    { t: '匯率走勢', d: '看一家銀行最近 7 天到 1 年的匯率變化。', s: ['往下看走勢圖，選 7 天／1 個月／3 個月／1 年'], at: { sel: 'button', text: '3 個月' } },
  ],
  invest: [
    { t: '買進／賣出', d: '記一筆股票買賣：買進是從帳戶把錢轉進股票帳戶，賣出是把錢轉回來。', s: ['按「買進／賣出」', '選股票、股數、價格，按「記下」'], at: { sel: 'button', text: '買進／賣出' } },
    { t: '更新股價', d: '抓最新股價，看持股現值和損益。', s: ['按「立即更新股價」', '手機上在這頁最上面往下拉也會一起更新股價和匯率'], at: [{ sel: 'button', text: '立即更新股價' }, { sel: 'button', text: '更新中' }] },
    { t: '其他股票・ETF', d: '列出全部上市櫃股票，先看走勢再決定要不要建立帳戶。', s: ['按上方的「其他股票・ETF」'], at: { sel: 'button', text: '其他股票' } },
    { t: '資產配置', d: '看錢分在哪些標的、哪些幣別。', s: ['往下看「資產配置」，選「依標的」或「依幣別」'], at: { sel: '#view h2', text: '資產配置' } },
    { t: '管理股票', d: '新增或修改要追蹤的股票。', s: ['按「管理股票」'], at: { sel: 'button', text: '管理股票' } },
    { t: '每一檔的手勢', d: '點數字＝買進，點兩下＝走勢，向右滑＝買進，向左滑＝賣出，「詳細」那一條展開或收起。', s: ['按「ⓘ 這些數字怎麼算」，裡面有手勢圖'], only: 'phone', at: { sel: '.inv-note-fold' } },
  ],
  accounts: [
    { t: '新增帳戶', d: '銀行、現金、信用卡、股票各自一個帳戶，可以用不同幣別。', s: ['按「新增帳戶」', '填名稱、幣別、期初餘額'], at: { sel: 'button', text: '新增帳戶' } },
    { t: '校正與歸零', d: '餘額和實際對不上時「校正」成實際數字；不用的帳戶可以「歸零」。', s: ['點帳戶打開', '按「校正」或「歸零」'], at: { sel: 'button', text: '校正' } },
    { t: '看某個帳戶的交易', d: '只列出這個帳戶的交易。', s: ['點帳戶打開', '按「看交易」（也可以在「總覽」點那個帳戶的磚塊）'], only: 'phone', at: { sel: 'button', text: '看交易' } },
    { t: '看某個帳戶的交易', d: '只列出這個帳戶的交易。', s: ['到「總覽」點那個帳戶的磚塊', '或到「交易」按「篩選」選帳戶'], only: 'desk' },
    { t: '編輯帳戶', d: '改名稱、幣別、圖示，或封存不用的帳戶。', s: ['點帳戶那一列（手機先點開帳戶再按「編輯」）'], at: [{ sel: '#view tbody tr' }, { sel: 'button', text: '編輯' }] },
    { t: '淨資產走勢', d: '看資產減負債這段時間怎麼變化，也可以分開畫資產與負債。', s: ['在「淨資產走勢」選期間', '按「畫出資產與負債」'], at: { sel: '#view h2', text: '淨資產' } },
    // (1.81.4 信用卡對帳; without a card yet, 試試看 shows where an account is added)
    { t: '信用卡對帳', d: '照信用卡帳單一筆一筆打勾，看記的和帳單差多少。信用卡帳戶會列在「信用卡繳款」。', s: ['在「信用卡繳款」那張卡按「對帳」', '選哪一期，填帳單金額（可不填）', '一筆一筆打勾；帳單上有、這裡沒有的按「＋ 補記一筆」', '按「完成」（關掉也會記住勾到哪裡）'], at: [{ sel: '.card-recon' }, { sel: 'button', text: '新增帳戶' }] },
  ],
  reports: [
    { t: '換圖表', d: '圓餅圖、長條圖、收支趨勢、帳戶餘額、投資占比、月比月。', s: ['按上方的圖表名稱'], at: { sel: 'button', text: '長條圖' } },
    { t: '換期間或分組', d: '選年份、月份，以及依類別、備註或標籤分組。', s: ['用上方的年份、月份、分組選單'], at: { sel: '#view select' } },
    { t: '看某個類別的明細', d: '點圖表下方清單的一列（或圖上那一塊），看那一項的每一筆、平均、和前幾個月比。', s: ['點清單中的一列', '在明細裡點一筆可以編輯'], at: [{ sel: '.lg-open' }, { sel: '.lg-row' }] },
    { t: '先不看某個類別', d: '點清單左邊的色點可以把那個類別藏起來（變成空心圓），總額會扣掉它並註明扣掉多少；長按那一列也可以。', s: ['點清單左邊的色點', '再點一次就顯示回來'], at: [{ sel: '.lg-eye:not(.static)' }, { sel: '.lg-row' }] },
    { t: '看近 30 天、上個月或任選日期', d: '除了某個月或整年，也可以看近 7／30／90 天、上個月、今年到現在、去年同期，或自己選起訖日期。報表會記住你上次的選擇（電腦和手機一樣），按「↺ 回到本月圓餅圖」可以一鍵回去。', s: ['在「期間」選單選一個常用範圍，或「自訂日期…」', '自訂時再選「從」和「到」', '想回到預設時，按標題右邊的「↺ 回到本月圓餅圖」'], at: [{ sel: 'select[name=rp-month]' }, { sel: '.controls' }] },
    { t: '存成常用報表', d: '把常看的組合（例如「長條圖・今年到現在・依標籤」）存起來，之後一鍵切換；電腦和手機都看得到。', s: ['選好圖表、期間和分組', '按「＋ 存成常用報表」，取個名字', '之後點上方的名字就切換過去；按 × 刪除'], at: [{ sel: '#bm-add' }, { sel: '.bm-bar' }] },
    { t: '兩段期間並排比較', d: '「本月到今天」和「去年同期」（或任選兩段）的圓餅圖並排，下面的表列出每一項多花或少花多少。', s: ['按「兩段比較」', '在「比較」「對照」各選一段期間', '點表格的一列看那一項的明細'], at: [{ sel: '.rp-kinds' }, { sel: '.controls' }] },
    { t: '兩段比較選月份', d: '比較和對照都可以選「選月份…」或「選年份…」，例如 2026 年 11 月 vs 2025 年 11 月；點一列的明細卡片上方可以切換兩段。', s: ['按「兩段比較」', '在「比較」選「選月份…」，用年、月選單或 ‹ › 換月份', '對照會自動帶去年同一個月，也可以自己換', '點表格的一列，在卡片上方切換兩段期間'], at: [{ sel: '.rp-kinds' }, { sel: '.controls' }] },
    { t: '明細裡看其他月份', d: '報表明細卡片裡的小長條（近 6 個月）點一下，就換成那個月的明細；點最右邊那條回來。', s: ['點圓餅圖或圖例的一項打開明細', '點卡片裡 7 月、8 月…的長條', '點最右邊那條回到原本的月份'], at: { sel: '.lg-open' } },
    { t: '收支趨勢看某一天', d: '點收支趨勢圖上的某一天（整年時是某一個月），看那天的每一筆收支，‹ › 換一天。', s: ['按「收支趨勢」', '點圖上的某一天', '用 ‹ › 換前一天、後一天，或按「到交易頁看這天」'], at: { sel: 'button', text: '收支趨勢' } },
    { t: '投資占比看一檔的明細', d: '點圓餅的一塊、長條或表格的一列：市值、損益、股利、年化報酬，走勢圖上有你的平均成本和買賣點，可以切成「持有市值」看你手上的股票每天值多少，還有每一批和每一筆買賣。', s: ['按「投資占比」', '點想看的那一檔', '走勢圖上方切「持有市值」'], at: { sel: 'button', text: '投資占比' } },
    { t: '一次改好幾筆的類別', d: '在明細裡勾選幾筆，按「改類別」，例如把 difference 裡其實是吃飯的錢改回 food。', s: ['點清單的一列打開明細', '勾選要改的幾筆', '按上方的「改類別」，選新的類別'], at: [{ sel: '.lg-open' }, { sel: '.lg-row' }] },
    { t: '報表不算餘額調整', d: '像 difference 這種不是真正花費的類別，可以讓報表整個不算它。', s: ['點那個類別看明細', '按「報表不算這個類別」', '想讓總覽的本月收支也不算，勾報表上方的「總覽的本月收支也不算」', '要恢復時，按報表上方「報表不算」旁的 ×'], at: [{ sel: '#rd-ex-suggest' }, { sel: '.rd-exbar' }, { sel: '.lg-open' }, { sel: '.lg-row' }] },
    { t: '點圖表看交易', d: '帳戶餘額圖點某一天，會打開那天的交易。', s: ['選「帳戶餘額」', '點圖上的某一天'], at: { sel: 'button', text: '帳戶餘額' } },
  ],
  categories: [
    { t: '新增類別', d: '先建好常用的類別，記帳時選單會依支出或收入列出。', s: ['選「用在」支出或收入', '輸入名稱，按「新增」'], at: { sel: 'button', text: '新增' } },
    { t: '預算', d: '替類別設每月預算，總覽的磚塊會顯示用了多少。', s: ['在類別那一行按「設預算」（手機先按那一行右邊的「⋯」）'], at: [{ sel: 'button', text: '設預算' }, { sel: '#view .cm-more' }] },
    { t: '改名或合併', d: '改名稱，或把兩個類別合併；舊的紀錄會一起改過去。', s: ['按「改名／合併」（手機先按那一行右邊的「⋯」）'], at: [{ sel: 'button', text: '改名' }, { sel: '#view .cm-more' }] },
    { t: '換圖示', d: '每個類別一個圖示，同類別的交易共用。', s: ['點類別前面的圖示', '搜尋或貼上表情符號，按「儲存」'], at: { sel: '#view .chip-btn' } },
    { t: '刪除', d: '刪除類別不會刪掉紀錄，只是改成「未分類」。', s: ['按「刪除」（手機先按那一行右邊的「⋯」）'], at: [{ sel: '#view .cm-acts button', text: '刪除' }, { sel: '#view .cm-more' }] },
  ],
  tags: [
    { t: '用標籤看一趟旅行或一個專案', d: '標籤可以跨類別，例如「日本旅行」，看總共花多少、哪天花最多、花在哪些類別。', s: ['記帳時打開「更多選項」，在「標籤」填上名稱', '回到這頁選那個標籤'] },
  ],
  settings: [
    { t: '備份', d: '立即備份帳本，也可以設第二份備份位置（例如雲端資料夾）。', s: ['在「備份與同步狀態」按「立即備份」', '或到「資料 → 匯出與備份」設資料夾'], at: { sel: 'button', text: '立即備份' } },
    { t: 'PIN 鎖', d: '開啟帳本或閒置一段時間後要輸入 PIN。', s: ['打開「資料」', '按「設定 PIN」'], at: { sel: 'button', text: '設定 PIN' } },
    { t: '手機連線', d: '手機透過 Tailscale 連到這台電腦，用同一本帳。', s: ['打開「同步」→「手機連線」', '照「第一次設定怎麼做？」的步驟'], at: { sel: '#view h2', text: '手機連線' } },
    { t: '快速記帳網址', d: '做一個捷徑放在手機主畫面，一點就記固定的一筆。', s: ['打開「快速記帳」', '按「建立快速記帳網址…」'], at: { sel: 'button', text: '建立快速記帳網址' } },
    { t: '自動記帳（待確認）', d: 'iPhone 付款或輕敲背面就送一筆到「待確認」，你確認後才記下。', s: ['打開「快速記帳」→「自動記帳（待確認）」', '照說明設定 iPhone 捷徑'], at: { sel: 'button', text: '查看待確認' } },
    { t: '分類規則', d: '備註有某個字就自動帶入類別、標籤或帳戶。', s: ['打開「帳務」', '按「新增分類規則」'], at: { sel: 'button', text: '新增分類規則' } },
    { t: '定期交易', d: '房租、訂閱這類每月固定的，到日子自動記。連續三個月以上、每月差不多同一天的同一筆，會列在最上面讓你一鍵轉成定期交易。', s: ['打開「帳務」', '按「管理定期交易」', '「看起來每月固定的」按「轉成定期交易」；不是的按「不是」'], at: { sel: 'button', text: '管理定期交易' } },
    { t: '匯入其他記帳軟體', d: '把其他記帳軟體匯出的檔案搬進來（匯入前會先備份）。', s: ['打開「資料」', '在「匯入資料」按「選擇檔案…」'], at: { sel: 'button', text: '選擇檔案' } },
    { t: '匯出', d: '匯出成 Excel 可以開的 CSV。', s: ['打開「資料」', '按「匯出 CSV」'], at: { sel: 'button', text: '匯出 CSV' } },
    { t: '行事曆訂閱與 Google 日曆', d: '讓 iPhone 內建行事曆或 Google 日曆也看得到 Tallomi 的行程，並照時間提醒。', s: ['打開「同步」→「行事曆」', '按「打開行事曆訂閱」，在 iPhone 上按「加入 iPhone 行事曆」', '或照步驟設定 Google 日曆'], at: { sel: '#calendar-section' } },
    { t: '外觀與提示', d: '換顏色主題；關掉或重新顯示使用提示。', s: ['打開「外觀」'], at: { sel: '.swatch' } },
    { t: 'AI 連線', d: '讓 Claude 等 AI 讀帳本、看畫面、幫你記帳或分析；權限由你決定，AI 的每個修改都能復原。', s: ['打開「同步」→「AI 連線」', '按「開啟 AI 連線…」並選權限', '按「加入 Claude 桌面版」'], at: { sel: '#view h2', text: 'AI 連線' }, only: 'desk' },
  ],
};
// Things every page has (shown under each page's own list).
const GUIDE_ALL = [
  { t: '左右滑換頁', d: '手機上在頁面中間往左或往右滑，就換到選單上的下一頁或上一頁。', only: 'phone' },
  { t: '往下拉更新', d: '手機上頁面在最上面時往下拉，拉到轉圈開始轉就會重新整理這一頁（不用等放手）。', only: 'phone' },
  { t: '回到頂端', d: '再點一次目前這頁的選單圖示，就回到最上面。' },
  { t: '指令面板', d: '按 Ctrl+K（Mac 按 ⌘K），輸入想做的事或想去的頁面。', only: 'desk' },
  { t: '記一筆（＋）', d: '手機每一頁右下角都有「＋」，點了就記一筆；在月曆會記在選到的那一天。', only: 'phone', at: { sel: 'body > .fab', doc: true } },      // (1.81.4)
  { t: '復原', d: '記下一筆、刪除或大量修改後，提示訊息上有「復原」可以按回來。' },
];
const PAGE_TITLE = { overview: '總覽', calendar: '月曆', transactions: '交易', advances: '代墊與報帳', exchange: '換匯', invest: '投資', accounts: '帳戶',
  reports: '報表', categories: '類別', tags: '標籤', settings: '設定' };

const guideFits = (it) => !it.only || (it.only === 'phone' ? isPhone() : !isPhone());

// The element 試試看 points at, or null (it may be inside a closed group of Settings, which is opened first).
function guideFind(at, root = document.getElementById('view')) {
  if (Array.isArray(at)) { for (const one of at) { const el = guideFind(one, root); if (el) return el; } return null; }      // the first of several places that is there
  if (!at || !root) return null;
  if (at.doc) root = document;                                 // (1.81.4: something that is not inside the page — the phone's + button)
  let found = null;
  for (const sel of String(at.sel || '*').split(/,\s*(?![^[]*\])/)) {
    for (const el of root.querySelectorAll(sel)) {
      const txt = (el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '');
      if (at.text && !txt.includes(at.text)) continue;
      if (!el.getClientRects().length && !el.closest('details:not([open])') && !el.closest('.set-group[hidden]')) continue;      // (1.80.4: or on another page of 設定)
      found = el; break;
    }
    if (found) break;
  }
  return found;
}

// Bring an element into view and make it glow for a moment (a ring that does not move anything around it).
function guideShow(el, label) {
  if (!el) return false;
  const grp = el.closest('.set-group[hidden]');                                     // 1.80.4: on another page of 設定: go there first
  if (grp && grp.dataset.key) { location.hash = `#/settings/${grp.dataset.key}`; setTimeout(() => guideShow(el, label), 80); return true; }
  for (let d = el.closest('details:not([open])'); d; d = d.parentElement && d.parentElement.closest('details:not([open])')) d.open = true;
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  document.querySelectorAll('.guide-spot').forEach((n) => n.classList.remove('guide-spot'));
  el.classList.add('guide-spot');
  setTimeout(() => el.classList.remove('guide-spot'), 2600);
  if (label) toast(label);
  return true;
}

function openGuide(route = S.route, focusTitle = '') {
  const items = (GUIDE[route] || []).filter(guideFits), all = GUIDE_ALL.filter(guideFits);
  const card = (it) => {
    const target = it.at ? guideFind(it.at) : null;
    const try1 = target ? h('button', { class: 'btn sm', type: 'button', onclick: () => { dlg.close(); setTimeout(() => guideShow(guideFind(it.at), `在這裡：${it.t}`), 120); } }, '試試看') : null;
    return h('li', { class: 'guide-item' + (focusTitle && it.t === focusTitle ? ' focus' : '') },
      h('div', { class: 'guide-top' }, h('b', null, it.t), try1),
      h('p', null, it.d),
      it.s && it.s.length ? h('ol', { class: 'guide-steps' }, it.s.map((x) => h('li', null, x))) : null);
  };
  const dlg = openDialog({ title: `${PAGE_TITLE[route] || '這一頁'}可以做什麼`, wide: true,
    body: h('div', { class: 'guide' },
      items.length ? h('ul', { class: 'guide-list' }, items.map(card)) : h('p', { class: 'hint' }, '這一頁沒有特別的操作。'),
      h('h4', { class: 'guide-sub' }, '每一頁都可以'),
      h('ul', { class: 'guide-list small' }, all.map(card)),
      h('p', { class: 'hint' }, '按「試試看」會帶你到那個按鈕；想再看到使用提示，到', setJump('設定 → 外觀', 'look', '外觀'), '按「重新顯示全部提示」。')) });
  if (focusTitle) setTimeout(() => { const f = dlg.querySelector('.guide-item.focus'); if (f) f.scrollIntoView({ block: 'center' }); }, 60);
  return dlg;
}

// The "?" next to every page title (put in by buildStage, so each page gets it without its own code knowing).
function guideButton(stage, route) {
  if (!GUIDE[route]) return;
  const h1 = stage.querySelector('.page-head h1');
  if (!h1 || h1.querySelector('.guide-btn')) return;
  h1.appendChild(h('button', { class: 'guide-btn', type: 'button', 'aria-label': '這頁可以做什麼', title: '這頁可以做什麼', onclick: () => openGuide(route) }, '?'));
}

// ---- 2. tips at the moment they help -------------------------------------------------------------------------------------------------
// when: 'page' (a page is on screen; ctx = { route }) or 'saved' (an entry was just recorded; ctx = the entry, before the form is cleared).
// ok(ctx) decides; go(ctx) is 「帶我做一次」 (shows where, or opens the right dialog). Each tip shows once.
const TIP_SEEN = 'pw_tips_seen', TIP_OFF = 'pw_tips_off', TIP_COUNT = 'pw_tip_counts';
const tipRead = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || '') || d; } catch { return d; } };
const tipWrite = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };
const tipKey = (s) => { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x.toString(36); };     // counters keep a fingerprint, never the text
function tipCount(name, key, add = 0) {
  const all = tipRead(TIP_COUNT, {});
  const k = `${name}:${tipKey(key)}`;
  if (add) { all[k] = (all[k] || 0) + add; const keys = Object.keys(all); if (keys.length > 400) keys.slice(0, keys.length - 400).forEach((x) => delete all[x]); tipWrite(TIP_COUNT, all); }
  return all[k] || 0;
}
const RECUR_WORDS = /房租|租金|訂閱|月費|會費|電話費|網路費|保費|保險|管理費|學費|Netflix|Spotify|YouTube|iCloud/i;
const FRIEND_WORDS = /代墊|代付|幫.{0,4}付|朋友|請客|分帳|AA/;
const TIPS = [
  { id: 'tpl', when: 'saved', ok: (m) => !m.save_tpl && m.type !== 'transfer' && tipCount('same', `${m.type}|${m.category}|${m.note}|${m.amount}`) >= 3,
    text: '這筆已經記第 3 次了。存成範本，下次點一下就帶入（可以設成每次問金額）。', act: '帶我做一次',
    go: (m) => { if (typeof openQuickAdd !== 'function') return; openQuickAdd({ seed: { ...m, amount: '' }, title: '記一筆' });
      setTimeout(() => { const d = document.querySelector('dialog[open] .tpl-more'); if (d) { d.open = true; guideShow(d.querySelector('.tpl-save') || d, '勾選「記下後存成範本」再按「記下」'); } }, 250); } },
  { id: 'rule', when: 'saved', ok: (m) => !!m.note && !!m.category && m.type !== 'transfer' && tipCount('notecat', `${m.note}|${m.category}`) >= 3,
    text: '同一個備註又選了同一個類別。設一條分類規則，以後備註有這個字就自動分好。', act: '帶我去設定',
    textOf: (m) => `備註「${String(m.note).slice(0, 12)}」又選了「${m.category}」。設一條分類規則，以後備註有這個字就自動分到這類。`,
    go: () => guideGo('settings/money', { sel: 'button', text: '新增分類規則' }, '按這裡新增分類規則') },
  { id: 'recurring', when: 'saved', ok: (m) => !m.repeat && RECUR_WORDS.test(String(m.note || '') + ' ' + String(m.category || '')),
    text: '看起來是每月固定的支出。勾「之後每月自動記」，到日子就自動記下，不用每次手動記。', act: '帶我做一次',
    go: (m) => { if (typeof openQuickAdd !== 'function') return; openQuickAdd({ seed: { ...m, amount: '' }, title: '記一筆' });
      setTimeout(() => { const d = document.querySelector('dialog[open] .tpl-more'); if (d) { d.open = true; const l = [...d.querySelectorAll('.tpl-save')].find((x) => x.textContent.includes('每月')); guideShow(l || d, '勾選「之後每月自動記」'); } }, 250); } },
  { id: 'friend', when: 'saved', ok: (m) => !m.advance && FRIEND_WORDS.test(String(m.note || '')),
    text: '幫朋友付錢？在「這筆是」選「幫朋友付」，或到代墊頁用「分帳」一次記每個人的份，朋友還錢時按「收款」。', act: '帶我去代墊頁',
    go: () => guideGo('advances', { sel: 'button', text: '分帳' }, '一桌人吃飯用「分帳」') },
  { id: 'tiles', when: 'page', ok: (c) => c.route === 'overview' && !!guideFind({ sel: '.tile.has-share' }) && tipCount('visit', 'overview') >= 2,
    text: '點一下類別磚塊就能直接記一筆；連點兩下可以編輯類別與圖示；按住一下再拖曳可以換位置。', act: '指給我看', go: () => guideShow(guideFind({ sel: '.tile.has-share' })) },
  { id: 'calendar', when: 'page', ok: (c) => c.route === 'calendar',
    text: '點某一天會在下方列出那天的行程和收支，再點一次同一天就直接記一筆；按「＋ 行程」可以記約會、聚餐、繳費日。', act: '指給我看', go: () => guideShow(guideFind({ sel: '.cal-add-ev' }) || guideFind({ sel: '.cal-cell.today, .cal-cell:not(.out)' })) },
  { id: 'select', when: 'page', ok: (c) => c.route === 'transactions' && document.querySelectorAll('#view input[type=checkbox]').length >= 5 && tipCount('visit', 'transactions') >= 3,
    text: '要一次改很多筆？勾選交易左邊的方框，就能一起改類別、加上或移除標籤，或刪除。',
    // (1.81.4: where the tick boxes come with a long press, the tip says that and points at a line)
    textOf: () => (typeof holdSelect === 'function' && holdSelect() ? '要一次改很多筆？長按一筆（約半秒）開始多選，再點其他筆，就能一起改類別、加上或移除標籤，或刪除。' : '要一次改很多筆？勾選交易左邊的方框，就能一起改類別、加上或移除標籤，或刪除。'),
    act: '指給我看', go: () => guideShow(guideFind(typeof holdSelect === 'function' && holdSelect() ? { sel: '#view .tx-row' } : { sel: '#view input[type=checkbox]' })) },
  { id: 'legend', when: 'page', ok: (c) => c.route === 'reports' && !!guideFind({ sel: '.lg-row' }),
    text: '點圖表下方清單的一列看那一項的明細；點左邊的色點可以先不看它，總額會扣掉。', act: '指給我看', go: () => guideShow(guideFind({ sel: '.lg-open' }) || guideFind({ sel: '.lg-row' })) },
  { id: 'swipe', when: 'page', phone: true, ok: () => tipCount('navtap', 'all') >= 3,
    text: '換頁也可以在頁面中間往左或往右滑，不用每次點下面的選單。', act: '知道了', go: null },
  { id: 'pull', when: 'page', phone: true, ok: () => tipCount('visit', 'any') >= 12,
    text: '頁面在最上面時往下拉，拉到轉圈開始轉就會重新整理；在投資頁還會一起更新股價和匯率。', act: '知道了', go: null },
  { id: 'quickurl', when: 'saved', phone: true, ok: () => tipCount('saved', 'phone') >= 10,
    text: '常記的那一筆可以做成「快速記帳網址」放在手機主畫面，一點就記。', act: '帶我去設定',
    go: () => guideGo('settings/quick', { sel: 'button', text: '建立快速記帳網址' }, '按這裡建立') },
];

function guideGo(route, at, label) {
  const show = () => setTimeout(() => guideShow(guideFind(at), label), 350);
  if (S.route === route) show(); else { if (typeof goThen === 'function') goThen(route, show); else { location.hash = '#/' + route; setTimeout(show, 900); } }
}

let tipShownThisRun = 0;
function tipsOff() { try { return localStorage.getItem(TIP_OFF) === '1'; } catch { return false; } }
function tipCheck(when, ctx) {
  try {
    if (/[?&]shot=1/.test(location.search)) return;                 // 1.75.0: a picture an AI asked for (app-ai.js) shows the page as it is, no tips over it
    if (when === 'page') { tipCount('visit', ctx.route, 1); tipCount('visit', 'any', 1); }
    if (when === 'saved') {
      tipCount('same', `${ctx.type}|${ctx.category}|${ctx.note}|${ctx.amount}`, 1);
      if (ctx.note && ctx.category) tipCount('notecat', `${ctx.note}|${ctx.category}`, 1);
      if (isPhone()) tipCount('saved', 'phone', 1);
    }
    if (tipsOff() || tipShownThisRun || !S.st) return;
    const route = S.route;
    let tries = 0;
    const pick = () => {                                       // after the dialog the entry was typed in has closed, and the page has settled
      if (tipsOff() || tipShownThisRun || S.route !== route) return;
      if (document.querySelector('dialog[open], .lockscreen, #tip-card')) { if (++tries < 8) setTimeout(pick, 700); return; }
      const seen = tipRead(TIP_SEEN, []);
      const tip = TIPS.find((t) => t.when === when && !seen.includes(t.id) && (!t.phone || isPhone()) && (() => { try { return t.ok(ctx); } catch { return false; } })());
      if (tip) showTip(tip, ctx);
    };
    setTimeout(pick, when === 'page' ? 1200 : 900);
  } catch { /* a tip never breaks the page */ }
}
function showTip(tip, ctx) {
  if (tipShownThisRun || tipsOff() || document.querySelector('dialog[open], .lockscreen, #tip-card')) return;
  tipShownThisRun = Date.now();
  const seen = tipRead(TIP_SEEN, []); seen.push(tip.id); tipWrite(TIP_SEEN, seen);
  const close = () => card.remove();
  const card = h('div', { id: 'tip-card', role: 'status', 'aria-live': 'polite' },
    h('div', { class: 'tip-text' }, h('b', null, '小提示　'), tip.textOf ? tip.textOf(ctx) : tip.text),
    h('div', { class: 'tip-btns' },
      tip.go ? h('button', { class: 'btn sm primary', type: 'button', onclick: () => { close(); try { tip.go(ctx); } catch (e) { fail(e); } } }, tip.act) : null,
      h('button', { class: 'btn sm', type: 'button', onclick: close }, tip.go ? '知道了' : tip.act),
      h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { close(); try { localStorage.setItem(TIP_OFF, '1'); } catch { /* ignore */ } toast('不會再出現提示；到「設定 → 外觀」可以重新打開'); } }, '不要再提示')));
  card.dataset.tip = tip.id;
  document.body.appendChild(card);
  setTimeout(() => { if (card.isConnected) card.remove(); }, 20000);
}
// counts the taps on the main menu (the "swipe to change page" tip waits for three)
document.addEventListener('click', (e) => { const a = e.target && e.target.closest ? e.target.closest('.nav a[data-route]') : null; if (a && isPhone()) tipCount('navtap', 'all', 1); }, true);

// Settings → 外觀: tips on/off and show them all again.
function tipSettingsRow() {
  const box = h('input', { type: 'checkbox', checked: !tipsOff(), onchange: (e) => { try { if (e.target.checked) localStorage.removeItem(TIP_OFF); else localStorage.setItem(TIP_OFF, '1'); } catch { /* ignore */ } } });
  return h('div', { class: 'tip-settings' },
    h('label', { class: 'row-inline' }, box, h('span', null, h('b', null, '顯示使用提示'), '（每則只出現一次）')),      // 1.76.4: same column as the other checkboxes
    h('button', { class: 'btn sm', type: 'button', onclick: () => { try { localStorage.removeItem(TIP_SEEN); localStorage.removeItem(TIP_OFF); } catch { /* ignore */ } box.checked = true; tipShownThisRun = 0; toast('全部提示會在用到時再出現一次'); } }, '重新顯示全部提示'),
    h('p', { class: 'hint', style: 'margin:4px 0 0' }, '每一頁標題旁的「?」列出那一頁可以做的所有事。'));
}


// ---- 3. 這版有哪些新功能 (1.81.9) and the first-time cards ------------------------------------------------------------------------------
// A small card said once the first time a new thing is on screen (the avatar's 頭像裡的位置, the investment page's gestures). 知道了 closes it
// for good — on this device at once and in the book (hints_done), so no other device or cleared browser brings it back; 設定 → 外觀 → 提示 off
// keeps them all away. Returns null when it has been seen (or tips are off), so a page just puts it where it goes.
function tourCard(key, text) {
  if (typeof hintDone !== 'function' || hintDone(key, 'pw_tour_' + key)) return null;
  if (typeof tipsOff === 'function' && tipsOff()) return null;
  if (/[?&]shot=1/.test(location.search)) return null;
  return h('div', { class: 'swipe-hint tour-card', role: 'note', 'data-tour': key }, h('span', null, text),
    h('button', { class: 'btn sm ghost', type: 'button', onclick: (e) => {
      markHintDone(key, 'pw_tour_' + key);
      const card = e.target.closest('.tour-card'), bar = card.parentElement;
      card.remove();
      if (bar && bar.classList.contains('inv-allbar') && !bar.children.length) bar.remove();
    } }, '知道了'));
}

// What is new: the newest versions' lines of release_notes.txt (made by tools/gen_whatsnew.py, which tests/test_whatsnew_1819.py runs with --check
// so it cannot be forgotten). 帶我去看 is not in the notes: WHATS_NEW_GO says which line (by a word in it) goes where ({ route, at, label } as guideGo takes them).
// WHATS_NEW:begin (made by tools/gen_whatsnew.py from release_notes.txt: do not edit by hand)
const WHATS_NEW = [
  { v: "1.81.20", items: [
    { k: "改善", t: "圖片和影片不再塞在帳本裡，改成存在帳本旁邊的「media」資料夾，一張一個檔案。帳本會從上百 MB 變回幾 MB，開 App、存檔、備份都比較快。用戶版改善最多：以前每記一筆，手機都要把整本帳本（連同所有影片）重新寫一次，現在只寫那個小小的帳本。" },
    { k: "", t: "第一次開這一版時會自動搬一次。每張圖都會先寫成檔案、讀回來確認一模一樣，才從帳本裡拿掉；中途關掉或空間不夠也不會遺失，下次開啟會接著搬。用戶版會顯示「整理圖片…」，幾秒到幾十秒。" },
    { k: "備份照舊", t: "自動備份每張圖只存一次（電腦上用硬連結，不會多佔一份空間）；刪掉的圖片會先留在備份資料夾，等沒有任何備份用到它才清掉，所以還原舊備份時圖片也會回來。" },
    { k: "新增", t: "用戶版的「備份與匯出」多了「只備份帳（不含圖片）」，檔案很小，適合常常備份；換手機時請用「下載備份檔（含圖片）」。下面多一行「上次下載備份：日期時間（含／不含圖片）」，這個時間記在帳本裡。只有含圖片的備份才會讓「該備份了」的提醒消失。" },
    { k: "新增", t: "設定 → 角色圖片多一行「N 張圖片和影片共 X MB（照片、影片和動圖各多少）；帳本本身 Y MB」，點開看最大的幾個，點名稱就能打開那張（要刪就刪）。" },
  ] },
  { v: "1.81.19", items: [
    { k: "改善", t: "沒有自己選顏色的類別，現在依序分配顏色（原本是用名字算，只有 10 種顏色，兩個類別很容易撞色）。顏色擴成 20 種，挑成彼此看得出差別、在淺色和深色背景上都看得清楚；同一個類別在每張圖都還是同一個顏色。自己選過顏色的類別不受影響。" },
    { k: "新增", t: "用戶版（加到主畫面的手機網站）手機儲存空間用到大約 80% 時，總覽會提醒「先下載備份」，有「現在下載備份」和「晚點」（晚點會 3 天後再提醒；提醒過之後要多用 5 個百分點或過 14 天才會再出現）。" },
    { k: "改善", t: "自動備份保留得更聰明：最近 5 份都留，另外每天留最新一份（7 天）、每週一份（4 週）、每月一份（12 個月），所以幾個月前的帳也找得到，不再只剩最近幾份。" },
    { k: "改善", t: "自動備份寫完會馬上打開檢查一次（確認是一本完整的帳本）；沒過就不刪舊備份、也不複製到第二個資料夾，並且告訴你「檢查沒過」。設定 → 備份會顯示「上次檢查通過的時間」，第二個備份資料夾如果跟主資料夾在同一顆硬碟，會用 ⚠ 提醒（硬碟壞掉兩份會一起不見）。" },
    { k: "修正", t: "手機上被蓋住的地方都看得到了：頁尾多留空間，最後一列可以捲到右下角的「＋」和「🖼」按鈕上方；年度回顧「最常記的」很長的備註不再超出畫面；可以左右滑的地方（報表種類、選項列等），還有內容的那一側會淡出，一看就知道可以滑。每一頁、每種報表和選項在 390 和 360 寬都自動檢查過。" },
    { k: "修正", t: "只有 2 秒的影片不會再被轉成 10 秒：影片停住或繞回開頭時轉檔就結束。以前已經被轉成 10 秒的，頭像會在真正的長度就從頭重播（不會停在最後一個畫面），放大看時也只顯示真正的長度。比 10 秒短的影片頭像會一直重播。" },
    { k: "修正", t: "角色圖片裡有幾支影片沒有縮圖：同一支影片轉兩次時兩個格子共用同一張靜止畫面，以前只有後面那格顯示得出來，現在每一格都有。" },
    { k: "改變", t: "頭像預設只輪播影片和動圖，沒有影片時才用照片；照片在格子上勾「頭像」就會加入；頭像輪播那一列多了「只放影片」一鍵回到預設。" },
    { k: "新增", t: "電腦版交易頁「搜尋」旁多了一個 ⓘ，點開看怎麼寫（金額 >500、<100、100-300、-不要的字、用引號包含空白的詞）；點一下提示或再按 ⓘ 就收起來。" },
    { k: "內部", t: "把 book.py 的搜尋、列表、換匯拆成獨立檔案（txsearch.py、txlist.py、exchange.py、errors.py），功能不變；新增效能預算（tools/perf_budget.py：2 萬筆帳每個畫面讀資料的時間，每版比對，變慢很多測試會擋）、快速測試（tools/test_fast.py：不跑畫面的測試約 2 分鐘）、真機檢查表（docs/真機檢查表.md）；開發紀錄舊的搬到 docs/worklog-archive.md，主檔多了「長期待辦」。" },
  ] },
  { v: "1.81.18", items: [
    { k: "新增「提領」", t: "記帳的「轉帳」表單多一個勾選「🏧 這是提領（用提款卡領現金）」，勾了就多出：在哪裡領（他行的提款機／本行的提款機或櫃檯）、哪一家銀行（可不填）、手續費（留空＝自動）" },
  ] },
];
// WHATS_NEW:end
const WHATS_NEW_GO = [
  { m: '欣賞背景', route: 'overview', at: [{ sel: 'body > .peek-btn', doc: true }, { sel: '#peek-open', doc: true }], label: '按這裡把畫面藏起來' },
  { m: '全部展開', only: 'phone', route: 'invest', at: { sel: '.inv-all' }, label: '按這裡一次展開或收起全部' },
  { m: '這版有哪些新功能', route: 'settings/about', at: { sel: '.whats-new' }, label: '就是這裡' },
  { m: '頭像裡的位置', route: 'settings/skin', at: { sel: 'button', text: '頭像裡的位置' }, label: '按這個編輯頭像的位置' },
  { m: '這些數字怎麼算', only: 'phone', route: 'invest', at: { sel: '.inv-note-fold' }, label: '按 ⓘ 看手勢圖' },
  { m: '影片讀不到', route: 'settings/skin', at: { sel: '#skin-av-status' }, label: '看這一行' },
  { m: '縮圖', route: 'settings/skin', at: { sel: '#view .skin-thumb' }, label: '縮圖在這裡' },
];
function whatsNewGo(text) { return WHATS_NEW_GO.find((g) => text.includes(g.m) && guideFits(g)) || null; }
function whatsNewSection() {
  const cur = (S.st && S.st.version) || '';
  const vt = (x) => String(x).split('.').map(Number);
  const le = (a, b) => { const x = vt(a), y = vt(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return true; };
  const list = WHATS_NEW.filter((w) => !cur || le(w.v, cur));
  if (!list.length) return null;
  return h('section', { class: 'section whats-new' }, h('div', { class: 'section-head' }, h('h2', null, '這版有哪些新功能')),
    h('div', { class: 'rows' }, ...list.map((w, i) => h('details', { class: 'whats-new-v', open: i === 0 },
      h('summary', null, h('b', null, `Tallomi ${w.v}`), i === 0 ? h('span', { class: 'muted' }, '　目前的版本') : null),
      h('ul', { class: 'whats-new-list' }, ...w.items.map((it) => { const go = whatsNewGo(it.t);
        return h('li', null, h('span', null, it.k ? h('b', { class: 'wn-k' }, it.k + '　') : null, it.t),
          go ? h('button', { class: 'btn sm ghost', type: 'button', onclick: () => guideGo(go.route, go.at, go.label) }, '帶我去看') : null); }))))));
}
