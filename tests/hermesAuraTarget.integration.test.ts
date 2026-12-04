/**
 * 界主標記能力值削減的目標（2026-12-04）。
 * 原文：「己方被界主標記精靈本次戰鬥累計附加對手3次被界主餘暉紀錄的異常狀態後，
 *        界主餘暉清除該項異常紀錄且該被標記精靈所有能力值下降當前總和的30%」。
 * 正確：只砍「被界主標記 + 實際附加成功」的施加者本人；被施加者（對手）不被砍。
 */
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';

const h = await createHarness();
try {
  const { HERMES_SEED } = await h.server.ssrLoadModule('/src/data/hermes.ts');
  for (const side of ['p1', 'p2'] as const) {
    const other = side === 'p1' ? 'p2' : 'p1';
    const holder = structuredClone(HERMES_SEED);
    (holder as any).battleId = 'hermes-bag';
    (holder as any).calculatedStats = { ...HERMES_SEED.baseStats };
    (holder as any).currentHp = 5000; (holder as any).maxHp = 5000;
    // 施加者（在場）用技能對對手附加「噩夢」（界主餘暉有記錄）。施加者速度較快，確保先手附加。
    const inflict = h.kitSkill('噩夢注入', [{ op: 'status', p: { side: 'opp', status: '噩夢', turns: 3, chance: 100 } }]);
    const self = h.unit('caster', 5000, [inflict], { speed: 200 });
    const opp = h.unit('target', 100000, [h.wait()], { speed: 50 });
    const before = Object.values(self.calculatedStats).reduce((n: number, v: any) => n + v, 0);
    // 赫爾墨斯永遠在施加者（self）那一側的背包。
    const [r1, r2, r3] = await h.play(side, {
      self, opp, selfBench: [holder],
      turns: () => [0, 0],
    }, 3);
    const after = Object.values(r3.self.calculatedStats).reduce((n: number, v: any) => n + v, 0);
    const oppAfter = Object.values(r3.opp.calculatedStats).reduce((n: number, v: any) => n + v, 0);
    const oppBefore = Object.values(opp.calculatedStats).reduce((n: number, v: any) => n + v, 0);
    // 3 次附加成功 → 施加者（被標記者）被砍 30% 六項總和。
    assert.ok(after < before, `${side}: 施加者（被標記）能力值被削減`);
    // 對手（被施加者）能力值不變 — 不應「兩邊都砍」。
    assert.equal(oppAfter, oppBefore, `${side}: 對手（被施加者）能力值不被削減`);
  }
  console.log('Hermes aura target: only the marked inflictor is penalized, the opponent is untouched (P1/P2).');
} finally { await h.close(); }
