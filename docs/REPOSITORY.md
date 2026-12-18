# 倉庫導覽

## 版本與發布

| 要確認的版本 | 從哪裡查 | 不代表什麼 |
| --- | --- | --- |
| GitHub 主線 | [main 的提交](https://github.com/wa0966766851-ship-it/new-chat/commits/main/) 與 [同一提交的 CI](https://github.com/wa0966766851-ship-it/new-chat/actions) | 已推送不代表完整測試通過，也不代表已發布 |
| 待驗收版本 | [開啟中的非草稿 PR](https://github.com/wa0966766851-ship-it/new-chat/pulls?q=is%3Apr+is%3Aopen+-is%3Adraft)，核對 PR 的提交 SHA | 不用舊備份、草稿或只標套件版本號的 ZIP 取代主線 |
| 網站 | [預覽站的版本資訊](https://seer-battle-preview.worry0487.chatgpt.site/version.json)，登入後核對 `commit` 和 `buildId` | CI 通過、網站建置成功、網站實際切版是三個不同結果 |
| 桌面 | 已啟用成品的版本、提交、建置 ID，按 [桌面驗收流程](guides/desktop-packaging.md) 核對 | `version.ts` 的套件版本號相同，不代表載入了相同提交 |

先在乾淨工作樹跑型別檢查、完整測試、正式建置與容量稽核。通過結果只適用於那個提交。新主線合妥後，網站和桌面各自驗證。舊 `backup/`、`publish/`、歷史 `release/` 和標為封存／暫勿合併的 PR 保留供追溯，不作為更新安裝來源。歷史文件保留原日期；精靈數以待查提交重新產生的 [名冊](精靈清單_權威事實源.md) 為準，不手填另一套數字。

| 目的 | 修改位置 | 驗證 |
|---|---|---|
| 精靈資料與技能 | src/data、elf_source_files | 先核對 AGENTS.md、docs/README.md、原文及名冊，再建置與測試 |
| 共用戰鬥邏輯 | src/battle、src/blocks、src/effects | tests 內的雙側語義和整合測試 |
| 節點與狀態 | src/engine | battleEngine.headless |
| 介面與播放 | src/components | 版面與播放測試 |
| 建置與診斷 | scripts、tools、electron | npm run lint、npm run build |
| 遠端驗證 | .github/workflows | PR 檢查與手動發布分開 |

## 同步

從專案根執行 `git fetch origin`、`git status -sb`、`git rev-list --left-right --count origin/main...HEAD`。確認落後及領先提交後再整合。依任務建立分支，只暫存核對過的檔案。提交前檢查 `git diff --cached --stat` 和 `git diff --cached --check`。

執行 `node tools/repository_audit.mjs` 可查看 HEAD 的展開體積，傳入基準提交的完整 SHA 可檢查變更。相同 blob 在 Git 物件庫內已共用，工作目錄中仍可能佔多份空間。避免把建置副本、實驗輸出和個人設定放進提交。EXE 和網站套件使用發佈產物。已追蹤的歷史檔案保留，不改寫提交歷史。
