# 專案檔案地圖

[開發工具](guides/project-hub.md) · [歷程](HISTORY.md) · [多人與來源](design/battle-targeting.md) · [GitHub](REPOSITORY.md)

- 多目標與個體判定集中在 src/battle/battleTargeting.ts。傷害投影在 targetedDamage.ts，轉移在 damageTargeting.ts。
- 資料編碼共用 scripts/lib/databaseCodec.ts，解碼沿用 src/data/packedReviewedKits.ts。
- 建置中繼目錄由 scripts/lib/buildWorkspace.mjs 約束。日常用 scripts/portable_release.mjs，完整發布用 scripts/package_electron.mjs。

## 2026-12-10 權威目錄分工

| 區域 | 唯一用途 |
|---|---|
| docs/README.md、現行工作清單、即時缺口 | 開工、未完成及語義驗收 |
| docs/guides/、docs/rules/ | 現行流程與契約；新增精靈先看精靈建立與動畫整合流程 |
| docs/audits/、docs/verification/ | 測試證據與時點快照，不當作指令 |
| docs/archive/ | 一個歷史 ZIP 及清單、完整舊 registry 規範；一般 AI 搜索排除 |
| docs/custom-anim/、docs/art-drafts/、docs/art-references/ | 素材原稿及草稿，與正式動畫分離 |
| src/data/、src/blocks/ops/、src/effects/ | 正式 Kit、通用運算及登錄；舊專屬 registry 僅供追溯或現有待遷移機制 |
| src/battle/、src/engine/、src/components/ | 共用戰鬥規則、引擎、呈現 |
| public/elf-anim/、public/elf-fx/ | 通過驗收的動畫素材；草稿只放 build/ |
| tests/、scripts/、tools/ | 可重現測試、建置、稽核與產生器 |
| .desktop-releases/、dist/、dist-electron/ | 正式桌面成品及建置快照；不視為原始碼、不提交 |

為避免破壞引用，保留執行期資料及原稿的既有物理路徑。歷史文檔已集中；詳細建置不搬動私有存檔。


## 2026-12-03 接續開發入口

實際開發根目錄為本文件上層的「對戰模擬器」。外層同名來源副本不作建置輸入。

| 路徑 | 目前用途 |
|---|---|
| `src/battle/traitTaxonomy.ts`、`exclusiveTraitPresentation.ts` | 五類特性／特質的固定分類，只有專屬特性單字，22個指定徽章 |
| `docs/guides/trait-taxonomy.md` | 歷史資料欄位對照、完整名稱保留與混稱修正 |
| `src/effects/hathawayRegistry.ts`、`src/data/hathaway.ts` | 海瑟薇、套裝與血光；原文另存hathawaySource.json，避免專屬邏輯進主引擎 |
| `src/battle/damageTargeting.ts`、`damageBatch.ts` | 通用傷害目標轉移與多目標無放回抽取 |
| `src/blocks/ops/consecutivePower.ts` | D-155連續威力與最終威力上限，換招／下場重置 |
| `scripts/pack_codex_runtime.ts`、`src/data/codex.compressed.json` | 百科字典無損壓縮與逐值驗證，保留原始JSON |
| `src/effects/registryMetadata.ts`、`src/blocks/programs.ts` | 唯讀能力／解析來源；查詢頁不再載入實際戰鬥執行器 |
| `src/effects/tacticalRelicRegistry.ts` | 逆災魔盒、羅盤、羽衣的一次性戰鬥機制 |
| `src/effects/relicEffectRegistry.ts`、`src/battle/fatalSeal.ts` | 收藏品登錄與既有幻滅共用操作 |
| `src/modes/interstellar/v2/` | 星蝕迴廊資料、章末必得入庫與選擇獎勵 |
| `src/data/legacyCorrectionData.ts` | 舊存檔相容資料的無損封裝讀取；原始 JSON 保留作對照 |
| `scripts/pack_legacy_corrections.ts` | 重建／`--check` 深比較相容封裝；已納入 `data:kit-pack` |
| `scripts/retired/` | 不再執行的單次遷移腳本，保留還原與歷史查對 |
| `scripts/lib/damageClassification.ts`、`src/utils/opSearch.ts` | 傷害類型稽核與積木搜尋同義詞 |
| `src/components/OfficialEffectCatalogPanel.tsx` | 官方原文、傷害分類、契約狀態與待補搜尋；按需載入、36筆分頁 |
| `src/data/officialEffectCatalog.ts`、`officialEffects.packed.json` | 完整官方效果的無損搜尋索引與延後載入入口 |
| `src/blocks/officialSkillProperties.ts` | 官方先制／必中描述產生既有技能屬性積木，拒絕未知條件 |
| `src/blocks/ops/formulaDamageFloor.ts` | D-154公式最低傷害；個體／行動身分隔離，防護前計算 |
| `docs/audits/codex-recovery-20261203.json` | 接手狀態、驗證與尚未解決的項目 |
| `build/diagnostics/` | 可重建的建置、測試與分包診斷輸出 |

`npm run test:recovery` 驗證本輪修正；`npm run lint` 與建置後的 `npm run audit:bundle` 仍為獨立門檻。
官方效果的「已有／部分已有／待歸類」只代表解析與分類狀態，不代表每條遊戲機制皆已驗收。

`.local-archives/20261029/`為本機歷史封存區：`browser-profiles/`保存完整測試profile ZIP、`experiments/`保存舊實驗ZIP、`releases/<版本>/`保存歷史交付檔，`INDEX.json`記錄原位置與還原對照。排除Git與分享副本；`dist-electron/`目前只保留1.2.0與1.1.0的有版本成品，其他通用發佈資訊保留原處。

後續存放與保留政策見[六個檔案分區](guides/storage-layout.md)：原始碼、正式素材、開發證據、單次工作、正式發佈、快取／測試資料。

2026-10-29 補充：[完整紀錄索引](<archive/README.md>)、[截圖與空間整理](guides/project-housekeeping.md)。下列歷史模組數量保留原驗證日期，不代表本次重新驗收遊戲效果。

## 目前補充路徑

| 路徑 | 用途與維護方式 |
|---|---|
| `src/engine/`、`src/shell/` | 共用引擎與應用外殼；不是建置輸出 |
| `server/` | 啟動識別、偏好與動畫資源服務 |
| `.desktop-releases/active.json` | 桌面目前與上一版的指標；整理時同時保護兩版 |
| `.desktop-releases/<版本>/` | 完整桌面建置副本；不要手改其中的遊戲資料。2026-11-16 起每次自動更新後只保留目前、上一版與最新3份（scripts/desktop_release.mjs pruneReleases）；玩家存檔在 %LOCALAPPDATA%\SeerBattleSim，不受影響 |
| `.seer-cache/` | 真實遊戲素材與隔離測試快取混存，須按用途清理 |
| `shots/`、`_shots/` | 本機開發截圖；正式報告只連結需要保留的證據 |
| `.cleanup-audit/` | 本機空間盤點、壓縮與刪除回執，不加入 Git |

本次採用入口與用途整理，保留程式及舊報告路徑，避免搬移破壞匯入、打包與交接連結。

## 核心與資料來源

| 路徑 | 用途 | 整理邊界 |
|---|---|---|
| `src/components/` | 畫面、主戰鬥協調器 | 專屬精靈邏輯禁止繼續堆入BattleScreen |
| `src/battle/` | 傷害、回復、PP、作用域、演出、藥劑等通用契約 | 各精靈共用，不能搬進某隻精靈資料夾 |
| `src/effects/elves/<模組名>/` | 精靈專屬handler及helper | 34個一般／家族模組由elves/index顯式註冊；競技場5隻位於staged-arena並保留獨立index |
| `src/effects/*Registry.ts` | 異常、技能石、套裝、模式、傷害公式及描述資料等共同登錄 | 保留頂層glob；不遞迴掃描精靈資料夾或備份 |
| `src/effects/newElf*.ts` | 新精靈共用生命週期／操作 | 多隻共用，避免重複複製 |
| `src/data/` | 遊戲卡片、描述、分類、技能石等資料 | `defaultElves.ts`為目錄入口，不代表已逐句驗收 |
| `src/blocks/` | 積木模型、解析、執行、模式登記、編輯器 | 已解析不等於已實裝正確 |
| `src/modes/` | 命運之輪、星際探索 | 模式專用結算與庫存，避免混入普通戰 |
| `elf_source_files/elf_files/` | 使用者TXT原文（唯一來源；測試不再讀外層 `../elf_source_files`） | 保留原位置；未命名檔案也須看首行，不只猜檔名 |
| `docs/audits/` | 模式統計及人工對應的部分語意證據 | 報告可重建，證據不能自動冒充驗收 |
| `docs/guides/`、`docs/archive/2026-10/` | 現行操作指南、歷史階段報告 | 開發日誌為單一入口；歸檔不刪待驗原文 |
| `tests/`、`src/tests/` | 語意、正式戰鬥入口、UI、打包回歸 | 指令分類以package.json為準 |

## 程式與產物

| 路徑 | 用途 |
|---|---|
| `server.ts`、`index.html`、`src/main.tsx` | 伺服器與前端入口 |
| `electron/`、`launcher/`、`packaging/` | 桌面啟動、更新與打包 |
| `scripts/` | 資料生成、稽核、發佈流程；`scripts/lib/`為稽核共用工具 |
| `tools/` | 開發及整理工具；日誌整理預設只預覽 |
| `public/`、`pet/`、`images/`、`assets/`、`系/`、`異常圖標/`、`印記圖標/` | 有API／打包引用的素材，這輪不搬不刪 |
| `dist/`、`build/`、`dist-electron/`、`release/`、`node_modules/`、`.seer-cache/` | 生成或快取，不是需要手改的精靈實裝檔 |
| `_修正前備份/`、`_備份_20250927_還債前/`、`_asset_backup/` | 原有備份，保留不動 |
| `logs/legacy/20261008/` | 從根目錄歸檔的舊log及可逆搬移清單 |
| `build/.work/exe-*/source/` | 一次打包專用的乾淨原始碼副本與node_modules；成功／失敗皆清理，`--keep-work`才保留 |
| `build/electron-app/`、`dist-electron/win-unpacked/` | Electron中繼封裝；正常打包結束清理，檢查模式保留 |
| `dist-electron/*.exe`、`dist-electron/nsis-web/` | 正式成品及網路安裝必要payload；不得當暫存刪除 |
| `dist-electron/*-exe.zip` | 本版最後生成的EXE壓縮檔；不含來源或中繼副本 |
| `dist_release/<版本>/`、`release/*.zip` | 版本工具或舊免安裝流程的正式成品，與中繼副本分開 |
| `docs/開發日誌.md` | 最新開發紀錄與歷史索引的統一入口；舊原文證據不重複複製 |

## 專屬註冊表收斂（2026-10-08，歷史）

> **2026-12-09 註記**：本章是 2026-10 的 registry 時代紀錄。現行做法已改為「積木優先」，新精靈一律寫 kit，registry 僅為表達力不足時的最後手段（見 AGENTS.md）。

實際結構為 `src/effects/elves/<模組名>/`：多隻共用的家族模組（例如astral-twins、wuxu）不強行複製成多份ID目錄。單隻模組內含registry及專屬helper；帝辛天陣搬到dixin/formation.ts，投石者魂印搬到wuxu/stoneThrowerSoul.ts。共用newElfLifecycle/newElfOperations、傷害分類、PP、狀態引擎不搬入某一隻。

`elves/modules.json`記錄34個舊檔名到新位置；`elves/index.ts`採明確匯入。正式註冊仍按舊頂層鍵字典序合併，保留歷史同名匯出的勝出者，不偷偷變更優先序。競技場仍由自己的index合併。原文留在data／TXT，不複製第二份描述。

`tests/elfRegistryModules.semantic.test.ts`用搬移前正式Vite入口的318個技能鍵、155個魂印別名、命中後及無效分支快照驗證新入口；同時核對handler函式身分。這是路徑／註冊相容契約，不是逐句效果驗收。Node描述解耦、去重清單生成器及各SSR測試引用一起更新。

資料、美術、既有備份、打包／更新檔案不搬動。這輪一般建置與測試不能冒稱重新產出Electron安裝包。

## 2026-11-10：動畫效能與證據分工

| 路徑 | 用途 |
|---|---|
| `src/battle/petAnimation/` | 分批準備、共用幾何與 GPU 掛載，不參與戰鬥結算 |
| `src/battle/petAnimationLoader.ts` | 既有載入入口，下載、解碼與準備共用同一份租約 |
| `shots/skin-switch/` | 換皮實測數據與截圖，不混入原始碼 |
| `shots/archive/2026-11-10/from-workspace-root/` | 29 張外層散落截圖與可還原 manifest |
| `scripts/archive_workspace_screenshots.mjs` | 散落截圖唯讀盤點／明確 apply 封存 |

父目錄有舊版本與其他工作副本；本輪建立入口說明，不以檔名相同直接合併或搬移原始碼。

## 2026-11-17：本機備份與研究分工

- `docs/audits/2026-11-17_decision-classification-and-performance.md`：決策模型分類的可行性、邊界及效能／大小量測。
- `.local-archives/maintenance-20261117/`：本輪壓縮的 `_backup*`、舊修正備份、動畫備份與舊建置輸出。原本的鬆散目錄已封存時，從 ZIP 內清單核對舊相對路徑。
- `.cleanup-audit/maintenance-20261117-result.json`：逐批壓縮大小、逐檔驗證與移除回執；此目錄不進 Git。
- `scripts/maintain_local_workspace.py`：固定範圍的預覽、壓縮及還原入口。保留現行程式碼、正在執行的版本、玩家資料及動畫來源，不依「沒有 import」就刪除資源。
