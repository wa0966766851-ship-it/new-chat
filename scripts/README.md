# 維護腳本分類

現行專案根目錄為 `對戰模擬器/`。父目錄的舊 `src/` 與網站副本不能直接覆蓋目前來源。

## 現行維護入口

| 工作 | 指令／檔案 | 說明 |
|---|---|---|
| 接手修正驗證 | `npm run test:recovery` | 保命分類、模式隔離、刻印與收藏品等回歸 |
| 海瑟薇／噩夢 | `npm run test:hathaway` | 原文、套裝、血光、雙側目標轉移與外觀；完整名稱與圖片不改精靈身分 |
| 五類特性／特質 | `node --import tsx tests/traitTaxonomy.semantic.test.ts`、`node --import tsx tests/traitTaxonomy.ui.test.tsx` | 只有專屬特性單字；其餘四類全名，分類與實際篩選、22個指定徽章核對 |
| 連續技能威力 | `npm run test:consecutive-power` | D-155：首次原威力、第二次起累加、換招或下場重置，所有倍率後的最終威力上限 |
| 百科執行壓縮 | `node --import tsx scripts/pack_codex_runtime.ts` | 共用資料封裝器比較直接與字典壓縮，逐值比對原始 JSON，`--check`檢查過期，已納入建置 |
| 註冊表唯讀索引 | `node --import tsx scripts/pack_effect_registry_metadata.ts` | 從實際256個技能／114個魂印入口產生索引；`--check`驗證一致，已納入建置 |
| 唯讀來源一致性 | `node --import tsx tests/effectRegistryMetadata.semantic.test.ts` | 比對每個內建效果的處理器與執行來源，不以空白索引省略功能 |
| 海瑟薇原文匯入 | `node scripts/import_hathaway_source.mjs` | 使用父目錄提供的原文，或版本庫內已核對的原文；逐位元比對與SHA-256，不改技能內容 |
| 正式包大小 | `npm run build`、`npm run audit:bundle` | 核對首頁、所有 JS／Worker 預算與靜態循環，不提高預算掩蓋問題 |
| 模組大小分析 | `node --import tsx scripts/profile_bundle.ts` | 隔離輸出至 `build/diagnostics/bundle-profile/`；此報告不是壓縮後驗收 |
| 拆包循環研究 | `node --import tsx scripts/analyze_module_graph.ts` | 分析轉譯後靜態相依；正式分塊仍須通過包大小稽核 |
| 官方效果稽核 | `audit_seerapi_effect_catalog.ts <來源.json> <輸出.json>` | 傷害範圍、原文證據、推定及待判讀標記；解析成功不等於實戰驗收 |
| 官方查詢資料 | `npm run data:official-catalog` | 重建契約狀態、家族摘要與無損搜尋封裝；已納入建置 |
| 官方句型回歸 | `npm run test:official-followup` | 語序、技能屬性、機率翻倍及P1/P2正式引擎 |
| 查詢介面回歸 | `npm run test:official-catalog` | 跨頁搜尋、類型篩選、36／48筆掛載與封裝深比較 |
| 公式最低傷害 | `npm run test:formula-floor` | 確認防護仍有效、附加傷害及跨行動隔離 |
| 歷史工具 | [retired/README.md](retired/README.md) | 單次修補與舊架構掃描器保留原文，不進日常流程 |

本機封存：`archive_workspace_artifacts.py`先預覽，`--apply`才壓縮、核對並移除已備份來源，`--restore`還原到新的測試目錄，`--apply --resume`接續中斷批次；`archive_historical_releases.py`核對ZIP再去除舊EXE副本，保留目前版與上一版；`index_local_archives.mjs`生成本機復原索引。本次固定批次與保護邊界見[執行報告](../docs/audits/2026-10-29_第三輪封存與瘦身執行.md)，不要盲目重跑已完成批次。

空間研究：`node scripts/audit_workspace_storage.mjs`唯讀盤點，`--hash --budget-mib=64`加上限量內容比對，輸出在`.cleanup-audit/storage-analysis.json`。不刪除檔案。範圍與不完整核對的判讀見[檔案分區指南](../docs/guides/storage-layout.md)。

2026-10-29 新增：`cleanup_development_artifacts.mjs` 預覽指定舊快取與桌面副本；`compress_development_screenshots.py` 無損壓縮開發截圖（兩者加 `--apply` 才寫入）；`index_development_records.mjs` 重建文件日期索引。範圍及保留規則見[整理指南](../docs/guides/project-housekeeping.md)。

保留既有腳本路徑，避免破壞package指令、CI與外部接續工具。從專案根目錄執行，正式指令以`package.json`為準。

`pack_legacy_corrections.ts` 將歷史相容 JSON 合併為無損 gzip，原文與型別來源保留；
建置透過 `data:kit-pack` 自動重建，`--check` 對照九份來源逐欄深比較。
不把已壓縮資料直接當作人工維護來源。

官方搜尋來源為 `docs/audits/2026-12-01_seerapi_skill_effect_source_tw.json`，經稽核產生 catalog／summary／groups。
`pack_official_catalog.ts` 再生成 `src/data/officialEffects.packed.json`；`--check` 深比較完整內容。
查詢入口只在打開「官方效果與待補」時載入；更改解析器或契約後須重新生成，不能手改封裝或只改摘要數字。

| 類別 | 入口 | 用途 |
|---|---|---|
| 積木資料 | `pack_reviewed_kits.ts`、`pack_effect_data.ts`、`gen-handled-skills.ts` | 重建有正式消費端的生成資料 |
| 戰鬥稽核 | `audit_block_migration.ts`、`audit_migration_readiness.ts`、`audit_effect_implementation.ts` | `docs/audits`報告；不能推算全文正確率 |
| 語意回歸 | `check_migration_release.mjs` | 正式引擎測試及結果紀錄 |
| 桌面封裝 | `package_electron.mjs`、`prepare_electron_app.mjs` | 正式成品與中間副本管理 |
| 舊ZIP封裝 | `package_portable.ps1` | 舊版相容流程 |
| 網站套件 | `prepare_web_package.mjs`、`publish_site_package.mjs` | 套件準備與發布分離 |
| 空間維護 | `cleanup_build_artifacts.mjs`、`cleanup_legacy_portable.ps1` | 預設預覽，只清理已界定來源 |
| 共用工具 | `lib/` | 路徑邊界及獨立工作區 |
| 原始資料匯入 | `import_*`、`generate_*`、`build_*codex*`等 | 核對資料來源後使用，不屬於日常打包 |

臨時診斷資料放`build/diagnostics/`，避免新增根目錄散檔。詳見[結構](../docs/PROJECT_STRUCTURE.md)與[桌面指南](../docs/guides/desktop-packaging.md)。

## 散落截圖封存

`npm run housekeeping:screenshots` 預覽工作區父目錄的散落 `_*.png/jpg/webp`；`npm run housekeeping:screenshots -- --apply` 才搬移。搜尋到引用的圖片保留，目的地已有回執時拒絕覆寫；每張圖片的原位置與 SHA256 存在 shots/archive 的 manifest.json。來源、正式圖像與舊專案副本不在此工具的搬移範圍。
