# 倉庫導覽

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
