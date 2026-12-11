---
name: elf-animation
description: 在本專案新增或修正精靈立繪、官方 pet、Spine、皮膚、自製動畫、朝向或額外行動播放時使用；區分素材證據、數值結算與真實播放驗收。
---

# 精靈立繪與動畫

1. 從 `docs/動畫_權威索引.md` 與 `docs/guides/精靈建立與動畫整合流程.md` 開始；舊驗收表只代表當時版本。登記數以當前程式重數，不把固定數字當規則。
2. 官方 `.pet` 查 `src/battle/petAnimationAssets.ts`；Spine 查 `src/battle/spinePetAssets.ts`；自製按 `docs/guides/自製精靈立繪與動畫工作流.md` 製作。不要強制所有精靈使用同一素材路線。
3. 核對實際 URL、hash、大小、序列與命中幀。立繪可讀不等於動畫可播；Spine 的移動與收招依自身時間軸，不抄 SWF 的朝向或時長。
4. 以畫面座標判斷：P1 面右、P2 面左。靜態圖與動畫各自查看頭、眼與武器；未知或未驗證保留未核對，不能把靜態方向填作動畫證據。
5. 靜態圖由 `seerAssets.ts` → `shouldMirrorBattleSprite` → `ElfAvatar` 翻轉一次；動畫由共用 Canvas／Spine 播放層依其登記翻轉。父容器、文字與頭像不疊加翻轉。
6. 自製原畫、零件、姿勢與版本放 `docs/custom-anim/drafts/`，草稿放 `build/custom-animation/`；經逐幀與視覺驗收才發布正式素材。不以下載大小推論解碼記憶體。
7. 驗證待機、蓄勢、出招、命中、收勢、受擊、屬性、第五與額外行動。追查真正派發路徑：`extraActionQueue` 與 `pendingSkillRepeats` 不同；保留各次效果，經共用 `extraWindow`／`BattlePresentation` 合併演出。
8. 驗證 P1/P2、原皮／皮膚、幻化、自訂與備用 URL、切換保存重載、正常與加速播放。執行朝向、動畫整合及相關播放器測試；畫面結論須有真實 DOM／播放器或截圖證據。
9. 交付時分列素材完整、接線、數值語義與美術驗收。未核對項附實際資產 ID 與原因，不宣稱全部朝向通過。

機制與素材合流時使用 [設計精靈](../elf-design/SKILL.md)；一般交付檢核使用 [實作注意事項](../new-chat-implementation/SKILL.md)。
