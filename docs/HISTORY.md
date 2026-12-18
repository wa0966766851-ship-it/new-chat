# 開發歷程統一入口

查現況先讀 [現行工作清單](現行工作清單.md) 和 [開發工作台](guides/project-hub.md)。下表按主題整合歷程，保留原檔、舊路徑及雜湊。歷史決定須與最新裁定、正式程式、測試交叉確認。

| 範圍 | 如何查證 | 現行取代或延續方式 |
|---|---|---|
| 初期技能、魂印註冊表與搬移 | `npm run dev:hub -- history 註冊表` | 僅作行為對照。新增機制走 Kit、共用 op、契約與測試 |
| 2026 年 10 月戰鬥、動畫及封裝拆分 | `npm run dev:hub -- history 戰鬥引擎` | 引擎位於 src/engine，BattleScreen 負責互動與播放 |
| 11 月桌面啟用、資源與備份 | `npm run dev:hub -- history 桌面` | 以 completion 和 active.json 確認桌面啟用版本。安裝程式獨立建置 |
| 12 月精靈缺口與來源 | `npm run dev:hub -- history 格勞瑞` | 以權威名冊、實際封裝和雙側測試判定。保留來源與定義持有者的差異 |
| 第三方傷害、目標和多人 | [傷害規則](傷害定義正典.md) · [目標模型](design/battle-targeting.md) | 舊雷暴百分比分類已被電系環境傷害取代，現有單挑和多人原型分開 |

## 追溯範圍

- `npm run dev:hub -- history` 直接比對 [原始清單](archive/history-manifest.json) 與歷史 ZIP 內每份檔案的位元組和 SHA-256。搜尋時合併 docs 的 Markdown、文字、日誌及 CHANGELOG，排除 4 MB 以上的大檔，內容完全相同只列一筆。日期來自路徑，未標日期不推測。
- 關鍵字模式列出每份檔案的第一個命中行，另列所有本機分支最近 15 筆相關提交。需要完整時間線時使用 `git log --all --date=short --format="%ad %h %s" -- <路徑>`。歷史 ZIP 僅在記憶體解讀，不覆寫工作區。
- [封存說明](archive/README.md) 管理原始開發紀錄。影音、瀏覽器資料、二進位備份、私人存檔與其他 Git 倉庫不匯入文字索引。
