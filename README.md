# pending — 待發佈的 Tallomi 更新

這個分支只放 Claude 測試好、還沒簽章的更新，網站不會用到它。
在你的電腦雙擊 Tallomi 程式資料夾裡的 `receive_update.bat` 就會下載、套用，並交給 `publish.bat --tests` 簽章發佈。

內容：`update.json`（版本、說明、測試紀錄、每個檔案的雜湊）＋ `files/`（新版檔案）。
