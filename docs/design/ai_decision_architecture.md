# AI 決策架構與分工契約（2026-12-08）

## 目的
記錄本地引擎、大局觀（gamePlan）、Gemini Decision 1 三層的分工與資料流，
避免「右腳扯左腳」——模型和本地引擎在不同資料上判斷，再靠一堆門檻事後調和。

## 現況（調整前）
```
① heuristic (legacyScoring.scoreActions)
      │ 候選分數 + 初步排序 → draft
      ▼
② search.ts planDecision (one-ply expectimax)
      │ 對 (候選 × 對手回應 × 種子) 跑真實引擎模擬
      │ evaluatePosition → mean/worst/best → 最終 report.action
      ▼
③ Gemini Decision 1 (Choice 題型)
      │ 取 draft 的 shortlist（≠ ② 的最終 ranked）當候選
      │ 輸入含雙方 Kit 結構摘要（kitBriefForModel）+ gamePlan 打法先驗
      │ 回傳 choice + confidence + probabilities
      ▼
④ assistedClient 仲裁
      confidence 門檻 + comparable 限制 + veto（本地驗算擋模型）
      → 最終出手
```
**問題點**：③ 模型看的是 draft，④ 本地用最終 report，兩邊不同源，
才需要 confidence 門檻／veto 事後彌補。

## 三層職責（調整後目標）

| 層 | 職責 | 輸入 | 輸出 | 不做 |
|---|---|---|---|---|
| heuristic + gamePlan | 快速列的合法候選，加大局觀加分 | 公開 BattleState + Kit 結構 | 候選分數 + 打法先驗 | 不算精確傷害 |
| search (本地引擎) | 對候選做 one/two-ply 真實引擎模擬 | 候選 + 對手回應 + 種子 | 唯一 ranked report（mean/worst/best/致命風險） | 不做語意判斷 |
| Gemini Decision 1 | 在**已驗證候選**中做最後語意/大局仲裁 | 同一份 ranked + 雙方 Kit + gamePlan | choice + confidence | 不重算傷害、不生成文字 |

## 資料流契約（單一資料源）
1. heuristic 產生候選（含 gamePlanBonus 策略加分）
2. planner 模擬 → **唯一 ranked report**（後續模型與仲裁都讀這份）
3. buildDecisionContext 用**最終 ranked** 建立 candidates（不再用 draft shortlist）
4. Decision 1 在候選中選；它的價值是語意/大局，不是重算引擎已算過的傷害
5. 仲裁簡化：
   - 模型選 ranked 前段 → 直接採用
   - 選後段但 confidence 高 → 本地核對 worst 不明顯變壞才採
   - 本地有致命風險（losesToLethalPotion / worst 差距過大）→ 否決（保留 veto）

## 公平性約定
- 對手隱匿／幻化只按可見形態推演（decisionKnowledge 已做遮罩）
- 模型與本地 AI 拿到**同一份公開 DTO**，模型不讀隱藏選招／PRNG／金鑰
- 不為「鎖死人類對手」給 AI 全知；提升的是決策品質，不是資訊不對稱

## 失誤學習
- gamePlan.mistakePenalty 從 state.logs 找最近同招壞結果（重複無效／陣亡），衰減式降權
- 冷卻/衰減避免永久鎖死某招
- 與 search.ts 既有 stalled 判斷（-5 分）互補，不衝突

##  staged 計畫
- (C) 本文檔：分工契約（完成）
- (B) 同源化（完成）：heuristic 與 search 共用 gamePlan 大局觀先驗（strategyBonus 欄位，不重複計分）；模型 context 收到 strategyBonus 與 gamePlan 理由；仲裁本來就用 actionKey 映射回最終 candidates（不同源風險已消除）。
- (A) 重構 assistedClient 仲裁，落實簡化流程（待做，風險中）

## 檔案索引
- heuristic: src/battle/ai/legacyScoring.ts, heuristic.ts
- 大局觀: src/battle/ai/gamePlan.ts（kitSignals / deriveGamePlan / mistakePenalty / targetWeaknessPlan）
- 搜尋: src/battle/ai/search.ts, simulation.ts, evaluation.ts
- 模型上下文: src/battle/ai/decisionContext.ts
- 模型呼叫: server/battleAI/geminiDecision.ts, src/battle/ai/providerApi.ts
- 仲裁: src/battle/ai/assistedClient.ts
