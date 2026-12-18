# 文件入口（現行對戰模擬器）

> 先從 [版本與發布入口](REPOSITORY.md#版本與發布) 確認主線、待驗收 PR、網站或桌面。開發以含 `package.json` 的 Git 工作樹為根，不混用舊預覽站副本。

## 現行入口

- [工作台與開發流程](guides/project-hub.md) · [歷程總覽](HISTORY.md) · [多人目標設計](design/battle-targeting.md) · [GitHub 協作](REPOSITORY.md)

- [現行工作清單](現行工作清單.md)：待辦、未完成事項與驗收；歷史條目不代表目前已發布。
- [專案開發規範](../AGENTS.md)：Kit-only、通用 op、禁止雙軌。
- [精靈清單權威事實源](精靈清單_權威事實源.md)：基礎／完整名冊及宣告模式，由 node tools/gen_elf_facts.mjs 產生，稽核 JSON 只是時點快照。
- [Kit 缺口即時清單](Kit缺口_即時清單.md)：讀取實際 Kit 模組所登記的 NEEDS（含動態過濾），每批修正後重新產生。
- [精靈建立與動畫整合流程](guides/精靈建立與動畫整合流程.md)：新增或修正精靈的唯一現行操作入口。
- [專案檔案地圖](PROJECT_STRUCTURE.md)、[現行指南](guides/)、[現行規則](rules/)、[傷害定義正典](傷害定義正典.md)、[動畫權威索引](動畫_權威索引.md)、[桌面打包與驗收](guides/desktop-packaging.md)。

## 信任順序

最新使用者裁定 → AGENTS.md → 現行原文、程式與測試 → 權威名冊 → 時點稽核與歷史文件。未標記不代表現行；docs/plans/、docs/design/ 是規劃稿，docs/audits/ 是快照；docs/archive/ 不參與一般搜索。

## 歷史追溯（不是待辦）

- [單一歷史壓縮檔、索引與舊註冊表完整規範](archive/README.md)。

## 維護規則

1. 原文與技能框數值分離；先複用積木，不足才補通用 op/condition/trigger。
2. 不用 noop、雙軌、近似冒充完成；缺口列 NEEDS。
3. 驗收成功／失敗、P1／P2、時點、作用域、傷害分類；路由及契約通過不代表語義通過。
4. 改 Kit 或 op 後 npm run data:kit-pack；改名冊或模式後重建權威清單。
5. 測試證據須對應實際斷言，不用更新 hash 或舊稽核數字宣稱完成。
6. 桌面更新先核對 launcher 實際目標，禁止覆寫真實使用者存檔來重現問題。
