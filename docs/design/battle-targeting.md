# 共鬥、接力和雙打的目標模型

## 世界首領與坍縮級

兩套大廳的原天梯入口開啟世界首領。巔峰按 6V6／3V3 和規則分別計分，原天梯紀錄保留在 6V6 競技。世界首領不寫入天梯。

- `src/components/WorldBoss.tsx` 在進入時才載入。P1 和 P2 各有六隻，預設手動和 AI，兩席均可隨時切換。背景分頁與暫停時不排程。首領為靜態圖，替換只作用於當次挑戰，預設蝕日之眼。替換首領使用原版技能及魂印，無招式沿用預設。
- `src/components/battle/WorldBossBattle.tsx` 是開戰後的獨立全螢幕。原有精靈動作、第五技能、時間軸與命中標記由 WorldBossStage 接入。沿用離線 PVP 的選招順序與操作席判斷，P1 選完後左側原地切到 P2，跳過 AI 與全滅隊伍。兩隊共用左側播放器，右側固定為 P3 首領。正式結算只執行一次，播放可跳過，AI 試算不產生播放紀錄。
- `src/battle/worldBoss.ts` 保留編成與分數規則。正式對戰由 `src/battle/raidEngine.ts` 依 P1、P2 順序建立原版引擎交手快照，將同一 P3 的體力、技能、異常、印記與計時器傳給下一席。P3 的開局與首發僅派發一次。第一隊開始首領回合，最後一隊負責首領的回合末事件與計時器。補位不額外耗行動。單席撤退後退出選招及鎖定，後續輪次仍觀戰。
- `src/battle/eclipse.ts` 定義四組坍縮因子，每組八項。每項只選一級，四組每項最高分依序為 20、25、30、40，合計 920。十二輪依已擊破輪數比例給分，無盡核心須完成時限並擊破至少一次才得分。兩種玩法分別保存本機最高分，同一種玩法的不同首領共用紀錄。
- `src/battle/ai/worldBossAI.ts` 將共鬥合法招式和實際傷害交給原有 scoreActions。首領先決定並公開目標，兩席依原版合法行動與共鬥估值評分。開啟對戰設定的決策模型時，每個決策階段至多送一次請求，雙方友軍共用一份候選。手動指令固定，暫停或接手會取消等待。無模型或無法取用時採本機評分。以 `node --import tsx tests/worldBossAI.test.ts` 測試候選及回退，不使用真實金鑰。
- 驗證指令為 `node --import tsx tests/worldBoss.test.ts` 、`node --import tsx tests/worldBoss.engine.test.ts` 和 `node --import tsx tests/worldBoss.ui.test.tsx`。

## 單場位接力規劃

| 階段 | 部署與操作 | 下一步驗收 |
|---|---|---|
| 同機共鬥 | 兩席各帶三隻，合用一隊，每次只在場一隻。首領沿用模式資料 | 首發、主動切換、強制補位和全滅。原操作者選擇換人，換入完成才轉交操作權 |
| 接力 | 每邊兩席，各自擁有隊伍子集，每邊一次只行動一隻 | 隊友取得操作權、無可用替補、AI 接手、隊伍限制與個體限制 |
| 真雙打 | 每邊兩個場位，各自在場者下指令 | 選取個體與位置、範圍傷害、速度同值、死亡順序、回放一致性 |

目前可在自由戰 6V6 對 AI 的場地／火焰設定勾選「同屏共鬥接力」。己方須有六隻，前後三格分屬玩家一和玩家二，依 battleId 辨認同名個體。首次操作和跨席換入後須由接手者確認，同席切換不重複提示。共用道具，停用自動戰鬥及倒數。雙邊接力、多人房間與同時在場雙打仍待開發。

## 單場位接力的操作交接

`src/battle/relaySelection.ts` 只依可信的引擎快照判斷指令，並以 `tests/battleTargeting.test.ts` 驗證。兩人共鬥時，兩席各三隻合成一隊，對側首領使用獨立 AI 席位。接力 2V2 則把同一套席位表套用在兩側。不增加同時在場數，不變更技能的對手語義。

1. 對戰開始時將每隻精靈的陣營、battleId 和席位綁定。後備順序、同種精靈或外觀改變都不影響歸屬。席位由本機輸入裝置或已驗證的連線決定。
2. 在 BattleEngine.getState 讀取目前行動方。選招與送出前都核對回合、階段和在場者，過期指令直接退回。一般行動由當前席位呼叫 onSkillSelect、onUseItem 或 onPass，仍須跑原有合法性檢查。AI 的 performAIAction 在等待期間也須用 stillEnabled 重驗操作權。
3. 主動切換由在場者決定，依 switchRestrictions、switchTargetRestriction 和存活狀態產生合法目標。傳給 onSwitchElf 前重新由 battleId 取得隊伍索引。按下切換只送出請求，若被阻止或在結算前失效，不能提早移交席位。
4. 原型先讓陣亡者所屬席位選擇補位。僅當引擎進入 forced_switch 且當前精靈已陣亡，才使用 forcedReplace。沒有存活後備時交回勝負結算。雙方同時陣亡沿用原本的補位順序。
5. 以換入後的最新快照決定下一個操作席位。換入立即陣亡時重新判定補位，不能繼承舊選招。換人前附加的異常與印記仍保留原來的施加者，席位交接不改寫傷害歸屬。

`src/battle/relaySnapshot.ts` 讀取真實 BattleState，核對回合、階段、在場者與存活狀態，並使用 legalActions 產生換人候選。`tests/battleEngine.headless.test.ts` 驗證主動換人交接、舊回合拒絕及陣亡補位資格。`src/components/battle/useLocalRelay.tsx` 在送出技能、道具、換人及跳過前核對操作席位與播放狀態。以 `node --import tsx tests/localRelay.ui.test.tsx` 驗證交接視窗與指令。確認按鈕只供同屏交接，連線仍需要伺服器授權。

## 目標與歸屬

- 陣營、battleId 構成個體身分。隊伍資料只在缺 battleId 時相容舊 ID，同側重複時拒絕歧義。席位、持有者、施加者、複製定義和實際受方分開。
- 個體指令跟隨該個體，是否允許後備由技能規則決定。位置指令在執行時重新取該位置。目標離場不自動切到另一隻。範圍指令先建立穩定排序且去重的快照，再按段檢查存活與合法性。
- 轉移只換受方。沿用 damageTargeting 與 targetedDamage 的轉向、隔離、投影、原施加者及回執。範圍技需分別結算護盾、上限、免疫、實扣與擊敗，不以合計替代每個事件。
- 異常來源放在 statusOrigin。印記的 ownerBattleId 表示持有者，origin 表示來源。getMarks 可依目標與來源篩選。現行同持有者同 ID 仍覆蓋，未裁定前不把不同來源強行改為疊加。第三方傷害不歸屬任何席位。
- 共鬥的裝備、藥劑庫、場地和隊伍加成是否共用，雙打「對手」一詞預設指選中個體還是全體，以及同時死亡時的勝負，都須在開放前裁定。

## 改造邊界

`npm run dev:hub -- targeting` 搜尋 ctx/context 的 opp、target、targetSide 和兩個 ActiveIndex。首次掃描涵蓋 122 個候選檔、977 次命中，主要集中於 blocks、effects。這是排查範圍，並非缺陷數。另查動態索引、AI、回放及 UI。

1. 先用 src/battle/battleTargeting.ts 的 Formation、UnitRef 和 canCommand 將單一場位映射到索引 0，保留既有單挑快照。引擎生成操作清單時和執行前都驗證操作者。
2. 共鬥只改組隊、操作權與首領適配。強制補位沿用 actionRestrictions 的 forcedReplace。AI 只看授權席位可用指令。
3. 真雙打需將效果上下文分成施加者、選定目標、實際受方、觀察者。依次遷移技能、異常、印記、計時器、死亡、播放與 AI。每批保留單挑固定種子回歸。
4. src/online/protocol.ts 仍是 1v1 v6，host/guest 不等於陣營。擴充時另開協定版本。roomConnection 和 PeerRoom 需同步席位表，commitReveal、lockstep 應將席位、回合、行動者、目標種類、目標值與隨機種子納入承諾和結果核對。房間需處理掉線、重連、逾時與重複指令。
5. 先測兩側同 ID、替補、已死目標、位置換人、重複場位及錯席，再測同速、連擊、噩夢、反彈、場地、來源離場及雙方同步。
