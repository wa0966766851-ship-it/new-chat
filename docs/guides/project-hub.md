# 開發工作台

唯一工作根為對戰模擬器。先閱讀 AGENTS.md、docs/README.md 和現行工作清單。以下命令均在這一層執行。

| 任務 | 命令 | 產出或副作用 |
|---|---|---|
| 確認分支 | `npm run dev:hub -- status` | 工作樹、未提交數、與本機 origin/main 差距。沒有自動抓取或推送 |
| 盤點本機 | `npm run dev:hub -- storage` | 唯讀統計備份、工作樹快取、安裝依賴和輸出，略過連結，列出讀取錯誤。邏輯大小不代表可釋放容量 |
| 查單隻 | `npm run dev:hub -- elf 3994` | 名冊、候選原文雜湊、Kit、共用模組、測試位置 |
| 找能力 | `npm run dev:hub -- tools animation` | 搜尋 npm 指令與 scripts、tools 程式。省略關鍵字可列全部 |
| 查舊裁定 | `npm run dev:hub -- history 汲取` | 驗證 ZIP、搜尋歷史原文、文件及 Git 提交 |
| 開發驗收 | `npm run dev:hub -- check glaurui` | 測試檔名篩選、資料重建、還原比對、逐項測試與型別檢查，失敗即停 |
| 只驗證封裝 | `npm run dev:hub -- verify` | 不改資料。檢查歷史雜湊、百科、積木、種子、相容資料及效果查詢 |
| 多目標盤點 | `npm run dev:hub -- targeting` | 分模組盤點，補上檔名片段可看明細 |
| 倉庫容量 | `npm run dev:hub -- inventory` | HEAD 的檔案展開體積及重複 blob，不含未提交項 |
| 基礎回歸 | `npm run test:foundation` | 封裝生命週期、桌面回退、多目標及資料還原 |
| 完整回歸與續跑 | `node tools/regression.mjs` | 依 package.json 展開 npm test。封裝改用 --check，稽核另寫測試目錄再深比較。各項獨立記錄，失敗仍繼續，最後以非零結束 |
| 本機可攜版 | `npm run exe` | [單檔與多版本](desktop-packaging.md) |

回歸可用 `node tools/regression.mjs tests/battleSpriteFacing.semantic.test.ts 2` 從指定檔案開始，兩項並行。預設循序，適合低記憶體電腦。每次在 .tmp-testlogs 下建立獨立目錄，plan.json 是完整清單，results.log 按完成時間記錄，編號對應各自的 log。起點之前的項目須另有通過紀錄。涉及時間或共用資源的失敗應單獨重測。

## 新增或修正精靈

1. 依 [精靈工作流](精靈建立與動畫整合流程.md) 鎖定原文和 ID，檔名搜尋命中須核對。未列名冊的新精靈以正式原稿建檔，未確認條款單列。
2. 把觸發、條件、施加者、持有者、受方、數值、期限、作用域及失敗分支逐項對照。技能、魂印、被動和圖鑑展示分開驗證。
3. Kit 優先。從 src/blocks/ops、src/effects/sequenceContract.ts、src/data/opCatalog.ts 及對應派發點查共用能力。缺口補通用能力，保留原文與 NEEDS。
4. 同一 ID 查靜態圖、原生動畫、備用圖及朝向。以實際 URL 驗證 P1/P2。獨立圖鑑依其內容流程匯入，不能直接覆寫存檔。
5. 執行 check。名冊或模式有變動再執行 `node tools/gen_elf_facts.mjs`，相關動態缺口執行 `node --import tsx tools/gen_kit_needs.ts`。正式交付再跑完整回歸，列明失敗和未跑項。

## 資料分層

手寫來源 → scripts/pack_effect_data.ts 與其他 pack 腳本 → src/data 的封裝 → 執行端解碼。百科和積木庫先去除重複欄位，再比較 JSON 直接 gzip 和字典 gzip。兩種格式沿用 schemaVersion 1、2。顯示描述維持自己的版本。共用壓縮器只在建置端執行，不變更玩家私人資料。禁止將解壓後資料另存成第二套來源。
