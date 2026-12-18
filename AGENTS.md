# 專案開發規範：精靈實裝與重構指南

## AI 專案工作指引

讀完下列入口後，執行 `npm run dev:hub -- status` 核對工作樹，`npm run dev:hub -- elf <ID或名稱>` 定位原文、Kit 及測試。工具搜尋、封裝驗證、歷程與多目標盤點見 [開發工作台](docs/guides/project-hub.md)。歷史命中只供追溯。

接手先讀 [實作注意事項](docs/skills/new-chat-implementation/SKILL.md)；設計、實裝及圖鑑內容讀 [設計精靈](docs/skills/elf-design/SKILL.md)，圖片、皮膚、朝向及播放讀 [精靈動畫](docs/skills/elf-animation/SKILL.md)。以原文與最新裁定為準，不從摘要重新翻譯規格。

## 獨立精靈圖鑑內容工作

使用者要求新增／整理獨立圖鑑的精靈、技能、魂印、圖片或自訂屬性時，先閱讀 `encyclopedia/AGENTS.md` 與 `encyclopedia/CONTENT_WORKFLOW.md`，依內容範本產生可驗證的匯入檔。保留原文階層、來源及未確認事項，不猜測缺失數值；從介面預覽後加入新圖鑑，不直接覆寫私人存檔。圖鑑展示內容與對戰機制實裝分別驗證。

## 精靈建立與動畫統一入口

- 新增、重製、修正精靈一律先讀 [精靈建立與動畫整合流程](docs/guides/精靈建立與動畫整合流程.md)，將原文、Kit、皮膚、動畫及驗收併為同一 ID 任務。舊註冊表流程完整保留在 docs/archive，僅備查，不得當現行指示。

## 精靈總數與任務入口

- 本目錄才是現行對戰模擬器開發根。外層同名 src/docs/scripts/tests 或封裝副本不是本專案現況。
- 先看 [docs/README.md](docs/README.md) 與 [現行工作清單](docs/現行工作清單.md)；改動 5058–5062 的 Kit 後請執行 `node --import tsx tools/gen_kit_needs.ts` 檢查動態過濾清單，不可只看靜態 NEEDS 字串。
- 精靈總數與模式分布以 [權威清單](docs/精靈清單_權威事實源.md) 為準：基礎名冊、載入匯入精靈後的完整名冊分開，禁止硬編碼總數。
- `docs/audits/block-migration.json` 只代表產生時點，不是權威名冊。新增／刪除精靈或修改 effectMode 後執行 `node tools/gen_elf_facts.mjs`；舊 manifest 命令只轉呼叫同一產生器。

## ⚠️ 檔案搜尋規則（避免讀到舊資料）

1. **先看 `.aiignore`**：建置產物（`build/`、`dist/`、`.desktop-releases/`）、備份（`_修正前備份/`）、
   歷史文件（`docs/archive/`）都在排除清單裡。用 `grep -r` 或檔案搜尋前先排除這些路徑，
   否則會讀到舊程式碼（例如 `dist/assets/*.js` 裡還有已修正的舊字串）。

2. **同名檔案要確認是不是「轉發殼」**：
   - `src/data/wuxuRegistry.ts`（137 B）是殼 → 實際內容在 `src/data/elfProfiles/wuxuRegistry.ts`
   - `src/data/defaultElvesLoaded.ts` 是殼 → 實際內容在 `src/data/defaultElves.ts`
   - `registry.ts` 在專案裡有 35 份，改之前先確認路徑

3. **文件開頭有 `> ⚠️ 歷史文件（日期）` 標記的，只作歷史參考**，不代表現況。
   未標記不代表仍有效；以 docs/README.md 的現行入口及當前程式、測試為準。

4. **描述資料有兩層**：改了 `elfSourceText.json` 等源檔不會立即生效，
   執行期讀的是 `src/data/descriptions.compressed.json`（gzip）。
   改完要跑 `npx tsx scripts/pack_effect_data.ts` 重新打包。

---

## 戰鬥引擎位置（2026-10-10 起）
- 回合結算已從 `src/components/BattleScreen.tsx` 抽到 `src/engine/battleEngine.ts`（`createBattleEngine`），不依賴 React；BattleScreen 只負責輸入、訂閱狀態與播放。
- 官方節點順序定義在 `src/engine/nodes.ts`（1.1–6.6），引擎以 `onNode` 回報實際順序；`tests/battleEngine.headless.test.ts` 鎖定順序。改動流程必須同步更新該測試。
- 下文所有「禁止寫在 BattleScreen.tsx」的規則同樣適用於 `src/engine/battleEngine.ts`。

## 核心原則：避免檔案臃腫 (Anti-Bloat)
為了保持 `src/components/BattleScreen.tsx` 的可維護性，所有精靈的專屬邏輯（技能效果、魂印被動、特殊判定）**嚴格禁止**直接硬編碼在主檔案中。

## 立繪朝向固定基準（2026-10-12）
- 座標一律以玩家看到的畫面為準：左側P1朝右（→），右側P2朝左（←），面向中央對手，不是以角色自身左右判斷。
- 先查看實際載入的原始全身素材，再依頭／眼／口／武器指向判斷；不依檔名、尾巴或「官方大多朝左」猜測。真正正面圖標front，不能為了左右不同硬翻。
- 只在 `src/battle/seerAssets.ts` 登記原圖的left/right/front，實際素材URL優先於精靈名稱；多個備用圖須分別核對。同名換圖必須重驗，不繼承舊圖方向。
- 翻轉只能由 `mirrorSourceFacing` → `shouldMirrorBattleSprite` → `ElfAvatar` 全身圖執行一次；禁止在父容器、動畫、P1/P2頁面疊加scaleX。頭像與文字不跟著翻。
- 原圖left：P1翻、P2不翻；原圖right：P1不翻、P2翻；front／未核對：兩邊不猜。未知圖列待核，不能宣稱朝向驗收通過。
- 每次新增／換圖必須加P1/P2、實際URL、備用／自訂路徑測試，執行 `tests/battleSpriteFacing.semantic.test.ts`；需要確認呈現時再測真實 `ElfAvatar` 的DOM樣式，不能只核對方向表就宣稱畫面正確。

## 皮膚與備用立繪驗收補充
- 原生動畫同樣在 `seerAssets.ts` 以素材 URL 分別登記朝向，不能繼承靜態圖方向。Canvas 播放器透過同一個 `shouldMirrorBattleSprite` 判斷，在自身根節點執行一次翻轉；外層容器、首頁、P1/P2 不得再反轉。靜態圖片仍只由 ElfAvatar 執行翻轉。
- 皮膚只以 `skinId` 選擇外觀，不改精靈名稱、ID、能力值、技能、魂印或通用特性；原始外觀、自訂圖址與皮膚分開保存。
- 每張新圖在 `src/battle/seerAssets.ts` 依實際 URL 登記方向。未知 URL 不得繼承同名精靈的舊方向，備用圖也須各自登記。
- 新增皮膚須測舊版選單切換、回復原圖、保存重載、P1／P2實際 ElfAvatar DOM，以及幻化使用目標皮膚、頭像不鏡射。
- 預覽保留原始長寬比並使用 object-contain；不得為修方向而翻轉整張卡片、文字、頭像或父動畫容器。

## 語義分詞與實裝協定 (Semantic Tokenization Protocol)

為了確保「精靈描述」與「戰鬥邏輯」完美同步，所有新機制與精靈必須遵循以下實裝流程：
1. **文本拆解**：將自然語言描述拆解為「觸發 (Trigger)」、「條件 (Condition)」、「目標 (Target)」、「行為 (Action)」等結構化 Tokens。
2. **語義對齊**：由 AI 代理與使用者確認分詞結構，確保機制無歧義。
3. **積木生成**：按分詞形成 KitEntry；缺通用能力先擴充 op、condition、trigger。
4. **禁止直接修改主控台**：嚴禁繞過此步驟直接修改 `BattleScreen.tsx` 的邏輯。

## 實裝模式：積木模式優先（Kit First）

> **現行規則：新實裝一律 Kit。** 2026-12-10 四隻曾雙軌的精靈已切 Kit 路由，但缺口及全局 lifecycle 尚需逐條驗收；不能據此恢復 handler 或宣稱機制完整。

### 0. 預設答案：積木（kit）

新增或重構任何精靈效果，**一律先寫積木**：

- 魂印：`soulMark.effectMode = 'kit'`，條目放 `src/data/*SoulKit.ts`
- 技能：`skill.kit`，條目放 `src/data/migrated*SkillKits.ts` 或 `reviewed*Kits`
- 條目結構：`{ codeId:'effect_sequence', source, role, node, order, params:{ clause:{ raw, trig, parsed, body } } }`
- 節點（node）對應時點：`on_entered`／`round_start`／`before_skill`／`on_attacked`／
  `self_fatal`／`battle_phase_end`／`ally_entered`／`before_damage`／`on_kill` 等
- 動作（op）查 `src/data/opCatalog.ts`（現有 700+ 個），條件查 `CONDITION_CATALOG`

**參考樣板（按機制選擇，不以日期代替驗收）**：
- `src/data/monikaKits.ts`：多層印記、複合技能；只參考結構，仍需核對原文及測試。
- `src/data/migratedMogosSoulKit.ts`、`migratedMogosSkillKits.ts`：魂珠生命週期與技能積木。
- `src/data/migratedOpeiaSoulKit.ts`、`migratedOpeiaSkillKits.ts`：複合魂印和技能。
- `src/data/migratedGroup5HolyPuniSoulKit.ts`：常駐魂印與免疫相關結構。
上述樣板不等於各句均已驗收；先查現有 op 與語義測試，禁止盲目複製。

### 1. 積木表達不了時：先造新積木，不要退回 registry

若現有 op／trigger 不足，**正確做法是新增通用積木**，而不是為該精靈寫 registry：

1. 在 `src/effects/astralOperations.ts`（或對應 ops 檔）新增 **通用參數化 op**
   —— op 只提供機制（集合、計數、容器、轉化），**數值與條件一律由 Kit 條目給**
2. 在 `src/effects/astralContract.ts` 白名單註冊參數
3. 在 `src/data/opCatalog.ts` 補 `code`／`family`／`kind`
4. 在 `src/battle/opDisplayNames.ts` 補中文顯示名（積木工作室要看得到）
5. 在 Kit 條目中引用新 op
6. **重新打包**：`npm run data:kit-pack`（否則 runtime 看不到新條目）

判準：新 op 必須能被**其他精靈**重用。若只有一隻用得到，先確認是不是條件寫錯了。

### 2. 舊 registry 只供歷史對照

禁止新增精靈專屬 registry、雙軌維生或為通過測試而把 Kit 條目改成 noop。無法精確表達時保留原文並列入 NEEDS；先以通用 op／trigger／condition 或參數化引擎機制解決。舊 handler 的存在不代表可執行，移除前須以真實戰鬥隔離測試確認無行為遺失。全局 lifecycle 不受 effectMode 保護的風險須獨立驗證。

### 3. 檢查清單（每次實裝前後）

- [ ] 新精靈的魂印／技能 `effectMode` 是 `'kit'`？（包括新技能與魂印）
- [ ] 舊 handler 即使仍存在也不能被 Kit 路由呼叫？全局 lifecycle 有沒有雙重結算？
- [ ] 條目的 `raw` 與遊戲原文逐字一致（`descriptionPolicy: 'verbatim'`）？
- [ ] PP／威力／先制／命中寫在 Skill 欄位，**不寫進描述文字**？
- [ ] 新增 op 有跑 `npm run data:kit-pack` 重新打包？
- [ ] `node tools/gen_elf_facts.mjs` 重跑，確認權威清單反映現況？

## 行動限制（切換／藥劑）注意事項（2026-11-07）
- **一律讀 `src/battle/actionRestrictions.ts`**：`switchRestrictions`／`itemRestrictions`／`potionBacklash`。引擎、AI、畫面共用同一份判斷，不要各自重寫。
- **作用域要分清楚**：
  - `scope: 'elf'`＝只鎖目前在場那一隻（癱瘓、決鬥、個體計時器）；換人規則仍以「在場者能否離場」判定。
  - `scope: 'team'`＝整個陣營（「對手無法主動切換精靈 N 回合」、全隊計時器、`noItemTurns`）；換誰上場都一樣。
  - 新增「無法切換／無法用藥」效果時，計時器要帶正確的 `scope`（積木 `switch_lock_scoped`／`item_lock` 的 `scope` 欄位），畫面才會顯示「個體」或「全隊」。
- **陣亡後強制換人不受任何切換限制**（`forcedReplace`）。
- **畫面不鎖按鈕**：不能用的技能、藥劑、精靈照樣可點開看資訊，只擋下動作並顯示原因（`aria-disabled`＋原因文字），不要改回 `disabled`。
- **打包／交接**：改動上述判斷後，跑 `npm run test:potion-backlash`、`npm run test:game-layout`，再雙擊 `_claude_desktop_update.cmd` 重新打包。

## 注意事項
- **機制優先**：實裝邏輯必須嚴格對齊精靈技能/魂印的文本描述。
- **命名規範**：積木條目的 `raw` 必須與遊戲原文逐字一致；op／trigger 名稱使用通用語意（不可帶精靈名）。
- **類型安全**：優先使用 `src/effects/types.ts` 中定義的類型。

## 永久性防範與開發自我檢查規則 (Permanent Anti-Hardcoding Rule)
以後在實裝或重構任何新增機制、魂印、技能或異常時，**必須進行自我檢查**：
1. **去特定名稱化**：所使用的 State 鍵名（如 `puniXuWuActiveTurns` 應設計為 `globalSkillInvalidTurns`）、Log 提示文字等，是否僅有某一隻特定精靈才會用到？
2. **優先進行抽象與通用化**：如果該屬性、狀態或行為只針對某一隻精靈，則**嚴格禁止**寫在 `BattleScreen.tsx` 的核心流程中：
   - 必須改寫為積木（kit）條目，或新增通用 op 後以積木表達（**不要**退回專屬 registry，見「實裝模式」章）。
   - 或將該屬性設計為通用的參數化配置／狀態（例如藉由 `RegistryState` 的通用鍵與通用 Reason 屬性傳遞），由 `BattleScreen.tsx` 進行統一、數據驅動的核心行為判定與處理。
3. **單步搬移與驗證**：每次只重構或新增一個機制，並在修改後立即進行相應語義測試、`npm run lint` 與必要建置驗證，確保機制 100% 正常運作、無代碼膨脹且完全向後相容。
