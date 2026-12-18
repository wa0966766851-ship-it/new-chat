// 效能重構護欄（黃金比對）：固定種子的重量級 6v6 整場，逐回合完整狀態雜湊必須與重構前錄製的基準完全一致。
// 基準檔 tests/fixtures/perfGolden.json 錄自效能重構（perf-1106）之前的 fix-1106 程式碼。
// 2026-11-14 重錄：11/06 之後已確認的行為修正（預設抗性、異常回合、存活窗口、符文激活等）使舊基準失效；以目前行為重錄，之後的效能重構仍以此為護欄。
// 2026-11-20 整合重錄：符文選招、珀妮額外行動與攻擊無效／抵擋改變對戰；測試內統一種子及時鐘。
// 2026-11-21 重錄：道具庫存新增共生循環／純粹暗影兩鍵、下次攻擊增傷計時器補顯示名稱；日誌雜湊、回合數與勝負皆不變，只有狀態形狀改變。
// 2026-11-21 第二次重錄：異常附加日誌改寫實際結果（被抗性擋下時寫「抵抗了【X】」，不再寫成陷入）；回合數、勝負與行為不變，只有該類日誌文字改變。
// 2026-11-22 重錄：無極聖武【威怯】統一為回合型印記並實際減傷 60%（heavy-B：雷伊受威怯後傷害 110→44、吸取相應下降）；武誅不再於同一次攻擊附加即消除。其餘日誌不變。
// 2026-11-22 第二次重錄：亮節改為 3 回合回合型印記，到期時新增「【亮節】結束了」日誌；其餘日誌、回合數、勝負不變。
// 2026-12-11：以 df461fa 匯出原始碼重現原黃金基準（3 場指紋逐值相同），實查首個日誌差異為山神守護魂印計數不享有回合類效果後手補償（A 第278筆、B 第173筆）；卡修斯先／後手對照通過。C 日誌完全一致；三場新增藥劑庫存、明確技能來源旗標、五招重新接上Kit等使狀態指紋變化。新舊完整回放核對後重錄，不以重錄替代語義測試。
// 2026-12-12 重錄（原因逐項記錄，皆有對照實驗支撐）：
//  1. 克塔亞特節點汲取：使用者裁定「任意戰鬥階段節點」＝官方每個節點（1.1–6.6）都結算一次，
//     實作 node:'battle_node'（src/blocks/ops/brinkk.ts）；汲取對象為己方在場精靈當前體力¼。
//  2. 克塔亞特條款改為單一註冊：舊基準每次登場記下兩筆完全相同的【漸凍】，併成一份 Kit 後只剩一筆。
//  3. 克塔亞特致命條款依原文改為「失去自身當前體力上限⅛」，並補上 battle_end 消逝條款。
//  4. 回放驅動修正（tests/helpers/seededBattle.ts）：PP 全耗盡時 legalActions 只回 wait，原本沒有送出空過，
//     階段停在 p2_select 讓整場提早結束；死亡換人後直接進 p2_select 時原本也不補 P2。此項只改測試驅動。
// 2026-12-12 逐節點汲取改在佇列實際結算前讀取體力，避免相鄰節點沿用舊值；P1/P2 逐筆扣除與途中回滿另由 cthyaatLifecycle 驗證。
// 2026-12-13 與 49c47ec 對照三組共 90 回合。排除傷害詞條更名後日誌相同。
// 狀態差異限於異常的 statusOrigin、凍傷不計入受害者輸出，以及凍傷致死不再
// 給在場對手 ON_KILL（B 第 7、C 第 5 回合）。逐回合 HP、行動、勝負皆一致。
// 更新基準：UPDATE_PERF_GOLDEN=1 node --import tsx tests/perfGolden.semantic.test.ts（只有確定「戰鬥行為本來就該改變」時才可更新）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SEEDED_SCENARIOS, createSeededRunner } from './helpers/seededBattle';

const baselinePath = new URL('./fixtures/perfGolden.json', import.meta.url);
const runner = await createSeededRunner();
const results: any[] = [];
for (const sc of SEEDED_SCENARIOS) results.push((await runner.run(sc)).result);
await runner.close();

if (process.env.UPDATE_PERF_GOLDEN === '1') {
  fs.writeFileSync(baselinePath, JSON.stringify(results, null, 2) + '\n');
  console.log('已更新黃金基準', results.map(r => `${r.name}:${r.turnsPlayed}回合`).join(' '));
} else {
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  assert.equal(baseline.length, SEEDED_SCENARIOS.length, '基準與情境數量一致');
  for (const [i, sc] of SEEDED_SCENARIOS.entries()) {
    assert.ok(results[i].turnsPlayed >= 10, `${sc.name} 至少打滿 10 回合（實際 ${results[i].turnsPlayed}），否則基準沒有代表性`);
    assert.deepEqual(results[i], baseline[i], `${sc.name}：整場結果（逐回合完整狀態雜湊、日誌、勝負）必須與重構前一致`);
    console.log(`✓ ${sc.name}：${results[i].turnsPlayed} 回合、${results[i].logCount} 筆日誌，逐回合狀態雜湊與基準一致`);
  }
}
process.exit(0);
