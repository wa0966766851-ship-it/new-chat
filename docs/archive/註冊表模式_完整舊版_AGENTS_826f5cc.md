> ⚠️ 歷史文件：完整舊版 AGENTS.md，來源 commit 826f5cc；僅供緊急追溯，非現行指令。不得以此恢復雙軌。

# 專案開發規範：精靈實裝與重構指南

## 獨立精靈圖鑑內容工作

使用者要求新增／整理獨立圖鑑的精靈、技能、魂印、圖片或自訂屬性時，先閱讀 `encyclopedia/AGENTS.md` 與 `encyclopedia/CONTENT_WORKFLOW.md`，依內容範本產生可驗證的匯入檔。保留原文階層、來源及未確認事項，不猜測缺失數值；從介面預覽後加入新圖鑑，不直接覆寫私人存檔。圖鑑展示內容與對戰機制實裝分別驗證。

## ⚠️ 精靈總數（AI 必讀，避免誤判）

**精靈總數以權威清單自動產生的統計為準。**

- **權威事實源**：`docs/精靈清單_權威事實源.md`（自動產生，含完整清單與統計）
- **交叉驗證**：`docs/audits/block-migration.json` 的 `summary.elves`
- **執行期來源**：`src/data/defaultElves.ts` 的 `DEFAULT_ELVES`

**如果其他文件寫的數字不是 57（例如 31、32、46、47、48、49、50、54、55、56），那是歷史文件，反映當時的資料集，不代表現在。**

已知過期文件（僅供歷史核對，**不得作為清單依據**）：
- `docs/31隻總體檢.md`（2026-09-27，當時 31 隻）
- `docs/技能文義與替代實裝盤點_20261002.md`（當時 32 隻）
- `docs/implementation-audit.md`（2026-09-27 的覆蓋率數字）

**新增／刪除精靈後**，執行 `npx tsx arena-test/gen_elf_manifest.mts` 重建權威清單。

## ⚠️ 檔案搜尋規則（避免讀到舊資料）

1. **先看 `.aiignore`**：建置產物（`build/`、`dist/`、`.desktop-releases/`）、備份（`_修正前備份/`）、
   歷史文件（`docs/archive/`）都在排除清單裡。用 `grep -r` 或檔案搜尋前先排除這些路徑，
   否則會讀到舊程式碼（例如 `dist/assets/*.js` 裡還有已修正的舊字串）。

2. **同名檔案要確認是不是「轉發殼」**：
   - `src/data/wuxuRegistry.ts`（137 B）是殼 → 實際內容在 `src/data/elfProfiles/wuxuRegistry.ts`
   - `src/data/defaultElvesLoaded.ts` 是殼 → 實際內容在 `src/data/defaultElves.ts`
   - `registry.ts` 在專案裡有 35 份，改之前先確認路徑

3. **文件開頭有 `> ⚠️ 歷史文件（日期）` 標記的，只作歷史參考**，不代表現況。
   目前有效的是沒有此標記的文件，以及 `docs/精靈清單_權威事實源.md`。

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
3. **註冊表生成**：基於分詞結果自動生成註冊表代碼，並掛鉤至 `BattleContext`。
4. **禁止直接修改主控台**：嚴禁繞過此步驟直接修改 `BattleScreen.tsx` 的邏輯。

## 實裝模式：註冊表模式 (Registry Pattern)

### 1. 專屬註冊表檔案
每個複雜精靈應在 `src/effects/` 目錄下擁有自己的註冊表檔案（例如 `deluRegistry.ts`）。
- **技能效果**：匯出 `Record<string, (ctx: BattleContext) => void>`。
- **魂印效果**：匯出專門的處理函數或生命週期掛鉤。

### 2. BattleContext 介面
所有外部化的邏輯必須透過 `BattleContext` 與主狀態互動。該介面定義在 `src/effects/battleEventRegistry.ts` 中，包含：
- `getPlayerState / setPlayerState`: 訪問動態回合狀態（如 `p1DeluFatalResistTurns`）。
- `addLog`: 輸出戰鬥日誌。
- `applyPinkDamage / applyTrueDamage`: 處理各類傷害。
- `applyStatusWithImmunityCheck`: 處理異常狀態。

### 3. 註冊流程
1. 在 `src/effects/` 建立精靈註冊表。
2. 在 `src/effects/battleEventRegistry.ts` 中匯入並使用展開運算子 `...` 加入 `BattleSkillRegistry`。
3. 在 `BattleScreen.tsx` 中，透過 `BattleSkillRegistry[skill.name]?.(context)` 來觸發邏輯。

### 4. 複雜精靈實裝指南 (範例：蟲后·奧佩婭)
對於機制極其複雜的精靈，應遵循以下邏輯拆解：

- **多時點監控**：奧佩婭的魂印涉及「登場時」、「對手使用技能時」、「自身使用技能時」。
- **代碼組織**：
  ```typescript
  // src/effects/opeiaRegistry.ts
  export const handleOpeiaSoulMark = (ctx: BattleContext, event: EffectTiming, extraData?: any) => {
    switch(event) {
      case EffectTiming.ON_ENTRANCE:
        // 處理屬性加成與連擊次數
        break;
      case EffectTiming.BEFORE_ACTION:
        // 判定對手技能類型 (攻擊/屬性) 並觸發封印邏輯
        break;
      case EffectTiming.BEFORE_SKILL:
        // 處理自身技能不消耗 PP 與強制異常
        break;
    }
  };
  ```
- **動態狀態管理**：使用 `setPlayerState("opeiaComboBonus", n)` 來管理跨回合的計數器，避免在 `BattleScreen.tsx` 中定義過多單一用途的 `useState`。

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
- **命名規範**：註冊表鍵值必須與 `Elf.name` 或 `Skill.name` 完全一致。
- **類型安全**：優先使用 `src/effects/types.ts` 中定義的類型。

## 永久性防範與開發自我檢查規則 (Permanent Anti-Hardcoding Rule)
以後在實裝或重構任何新增機制、魂印、技能或異常時，**必須進行自我檢查**：
1. **去特定名稱化**：所使用的 State 鍵名（如 `puniXuWuActiveTurns` 應設計為 `globalSkillInvalidTurns`）、Log 提示文字等，是否僅有某一隻特定精靈才會用到？
2. **優先進行抽象與通用化**：如果該屬性、狀態或行為只針對某一隻精靈，則**嚴格禁止**寫在 `BattleScreen.tsx` 的核心流程中：
   - 必須搬遷至該精靈的專屬 effects 註冊表（Registry）中。
   - 或將該屬性設計為通用的參數化配置/狀態（例如藉由 `RegistryState` 的通用鍵與通用 Reason 屬性傳遞），由 `BattleScreen.tsx` 進行統一、數據驅動的核心行為判定與處理。
3. **單步搬移與驗證**：每次只重構或新增一個機制，並在修改後立即進行 `compile_applet` 和 `lint_applet` 驗證，確保機制 100% 正常運作、無代碼膨脹且完全向後相容。
