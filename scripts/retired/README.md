# 已退役腳本

保存歷史單次工具供核對與還原，不列入建置、CI 或日常維護流程，不要直接執行來修正目前資料。

| 檔案 | 退役原因 | 現行入口 |
|---|---|---|
| `20261203/migrate_effects.cjs` | 僅掃描舊 BattleScreen 的 useState 計時器；現行戰鬥在獨立引擎與 Registry，結果會漏報。 | `audit_effect_implementation.ts`、`audit_block_migration.ts` |
| `20261203/repair_skill_semantics.ts` | 單次改寫描述並操作已搬遷的 `brinkkRegistry.ts`，重跑會修改錯誤資料層。 | 修改正式來源後執行 `data:pack`／`data:kit-pack` 與語意回歸 |

移入時保留原始內容並核對 SHA256。若需重用，先以目前來源與路徑重寫成可預覽、可驗證的工具。
