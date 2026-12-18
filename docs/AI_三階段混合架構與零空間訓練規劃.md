# 對戰模擬器 AI 三階段混合架構與零空間百萬場規劃

> **制定日期**：2026-12-14  
> **目標**：以個人開發者可承受的算力與儲存成本，透過「引擎精算 + 外部決策模型戰術引導 + 零空間串流調參」，實現具備 6v6 套路展開與關鍵變招能力的混合型 AI。

---

## 一、總體混合架構（Hybrid Architecture）

將對戰決策拆分為三層，避免「純神經網路燒卡訓練」與「純手工寫死全部邏輯」的雙重極端：

1. **安全網層（Local Search + Engine Rules）**：
   - 由 `src/battle/ai/legalActions.ts` 與 `src/battle/ai/search.ts` 執行真實無頭模擬，確保傷害、屬性克制、藥劑先後手（`lethalPotion`）與不死機制（`repeatableFatalSurvival`）100% 精準，新精靈實裝即可用。
2. **戰術引導層（Playbook + Decision AI）**：
   - 由 `src/battle/ai/gamePlan.ts` 自動推導原型，搭配 `src/battle/ai/decisionContext.ts` 與 `server/battleAI/geminiDecision.ts`（`gemini-decision-1`，0 output token 選擇題模型）依據戰局階段與變招觸發條件做大局觀判斷。
3. **否決防呆層（Safety Veto）**：
   - `src/battle/ai/assistedClient.ts` 保留 `VETO_WORST_GAP = 120` 門檻：若外部模型建議的行動被本地引擎算出會直接導致致命虧損，自動否決並退回本地最優解。

---

## 二、短期規劃（立即可用，免訓練）

重點在於消除 `gemini-decision-1` 的「視覺盲區」與「無記憶短板」：

1. **分桶保底候選篩選（`src/battle/ai/decisionContext.ts`）**：
   - 從原本單純取前 6 高分改為「分桶保底制（上限 8 席）」：保證 **本地首選、最佳攻擊技、最佳屬性／控場技、最佳換人、最佳回復／解除藥劑、最佳干擾／特殊藥劑** 各至少佔 1 席，剩餘名額再依分數補滿。
   - 解決藥劑種類多時，關鍵解控／干擾藥劑被擠出前 8 名而讓模型完全看不見的問題。
2. **無記憶補償狀態（`tacticalState`）**：
   - 在送往決策模型的 `context` 加入 `battlePhase`（`opening | midgame | endgame`）、`stalledSameMove`（是否重複同招受阻）、`ownHpRatio`、`lowHpFodder`（是否為低價值殘血炮灰），協助無狀態模型做出止損與變招。
3. **6v6 戰術準備文檔（`server/battleAI/geminiDecision.ts`）**：
   - 將「開局鋪場／中盤聯防抓免疫空檔／殘局 50 回合保存活數」與「破局／反斬殺／藥劑止損」鐵律寫入 `DECISION_INSTRUCTIONS`（壓縮在 ~1,000 tokens 內），無須任何 RL 訓練即可直接套用高玩戰術邏輯。

---

## 三、零空間佔用「百萬場腳本」數據處理方案

### 1. 問題與解法
若將 100 萬場 6v6 完整狀態與文字 Log 存成 JSONL Replay，磁碟消耗將達數十至上百 GB。本專案採用**「無狀態串流聚合（Stateless Streaming Aggregation）」**：
- 每場在無頭 `createBattleEngine`（`simulation: true, isFast: () => true`）跑完後，**只更新記憶體內固定上限的計數器**，隨即釋放 `BattleState`。
- 實作原型位於 `scripts/ai_selfplay_bench.ts`。

### 2. 記憶體與磁碟控制機制
1. **Welford 線上統計**：只保留場數 `n`、平均回合數 `mean`、變異數累計 `m2` 與勝場數，空間複雜度 $O(1)$。
2. **有限情境桶（Bounded Bucket Stats）**：以 `phase|hpTier|actionKind` 為鍵（上限 4,096 桶，超出歸入 `__overflow__`），統計各類動作在該情境下的勝率貢獻。
3. **產出體積保證 `< 100 KB`**：跑完無論 1 萬場或 100 萬場，最終僅輸出一份精簡 JSON 統計摘要，硬碟零 Replay 殘留。

---

## 四、中期規劃（演算法升級，免 GPU 訓練）

* **參考專案**：[`pmariglia/foul-play`](https://github.com/pmariglia/foul-play/)（Root-Parallelized MCTS + 啟發式評估）。
* **改造重點**：
  1. 升級 `src/battle/ai/search.ts`，以 **UCB1 蒙地卡羅樹搜尋（MCTS）** 取代均勻展開，將 `600ms` 思考預算集中深挖前 2～3 條關鍵路線至 3～5 回合，自然形成長程佈局。
  2. 以 `scripts/ai_selfplay_bench.ts` 搭配 **SPSA（同步擾動隨機逼近）或遺傳演算法**，透過百萬場零空間自我對戰自動調優 `src/battle/ai/evaluation.ts` 的 `POSITION_WEIGHTS`。

---

## 五、長期規劃（離線蒸餾，徹底去 API 化）

* **參考專案**：[`UT-Austin-RPL/metamon`](https://github.com/UT-Austin-RPL/metamon)（Offline RL）與 [`hsahovic/poke-env`](https://github.com/hsahovic/poke-env)（Action Masking 與特徵向量化）。
* **改造重點**：
  1. 定義固定維度數值狀態向量與 `legalActions` 動作遮罩介面。
  2. 收集「`gemini-decision-1` + MCTS」對局的數值特徵與機率分布（僅存緊湊 float32 向量，不存文字），離線訓練極輕量 MLP／決策網，匯出至前端 Worker 取代手寫權重，達成**零 API 費用、零網路延遲、保留真實引擎精準度**的終極形態。
