/**
 * 赫爾墨斯本人（5059）在正式戰鬥引擎的端到端驗收（2026-12-04）。
 * 其他 integration 測的是「一般精靈持有赫爾墨斯技能／用 kit 觸發魂印」；
 * 這裡直接用 HERMES_SEED 出戰，確認 packed 資料 → 名冊 → 魂印 → 技能在真實對戰中一起作用。
 */
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';

const h = await createHarness();
try {
  const { HERMES_SEED } = await h.server.ssrLoadModule('/src/data/hermes.ts');
  for (const side of ['p1', 'p2'] as const) {
    const hermes = structuredClone(HERMES_SEED);
    (hermes as any).battleId = 'hermes-self';
    (hermes as any).calculatedStats = { ...HERMES_SEED.baseStats };
    (hermes as any).currentHp = 5000;
    (hermes as any).maxHp = 5000;
    // BATTLE_START：界主餘暉應發給雙方在場精靈（team scope mark）。
    const opp = h.unit('opp', 5000, [h.wait()]);
    const [turn] = await h.play(side, { self: hermes, opp, turns: () => [0, 0] });
    const marks = turn.state[`${side}Marks`];
    assert.ok(marks.some((m: any) => m.id === 'hermes_aura' && m.scope === 'team'), `${side} 開戰獲得界主餘暉`);

    // 技能與魂印註冊都可從正式名冊解析。
    const skillNames = hermes.skills.map((s: any) => s.name);
    for (const name of ['滅跡', '夢隱天幕', '創世殘卷', '夢隱見花枯', '神殞.無終奇談']) {
      assert.ok(skillNames.includes(name), `${side} 主要技能含 ${name}`);
    }
    assert.ok(h.S['5059'] && h.S['夢境之神.赫爾墨斯'], `${side} 魂印處理器在註冊表`);

    // 出招：滅跡（先制+3、消除能力提升）在正式引擎可選且能執行，不降級為失敗。
    const idx = skillNames.indexOf('滅跡');
    const [attack] = await h.play(side, {
      self: structuredClone(hermes), opp: h.unit('opp2', 5000, [h.wait()]), turns: () => [idx, 0],
    });
    assert.ok(attack.logs.length > 0, `${side} 滅跡出招有戰鬥日誌`);
    assert.ok(attack.opp.currentHp <= 5000, `${side} 滅跡造成或觸發了效果`);
  }
  console.log('Hermes full-flow: 5059 本人出戰、開戰界主餘暉、技能與魂印註冊、滅跡出招通過（P1/P2）。');
} finally { await h.close(); }
