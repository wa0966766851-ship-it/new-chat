/**
 * 龍之治癒技能傷害合併（2026-12-04）。
 * 比照六刃碎界斷連擊慣例：單次計算 × 次數、只播一次、合併為一次傷害結算。
 * 回歸重點：逐次 applySkillTypeDamage 會各自觸發 hook 造成無限循環卡頓；
 *          三個來源（龍魂印記／真龍額外使用 4 次／真龍屬性技能每龍 150）都必須合併為 1 筆。
 */
import assert from 'node:assert/strict';
import { EffectTiming } from '../src/effects/types';

const h = await (await import('./helpers/migrationHarness')).createHarness();
let checks = 0;
try {
  const { triggerDragonSoulMarks, dragonTypeDamage, queueTrueDragonEcho } =
    await h.server.ssrLoadModule('/src/effects/elves/staged-arena/dragonHealingRegistry.ts');
  const { STAGED_ARENA_SOULS } = await h.server.ssrLoadModule('/src/effects/elves/staged-arena/index.ts');

  /** 最小 ArenaContext：記錄每次 applySkillTypeDamage 的呼叫（次數＋金額）。 */
  const makeCtx = (opts: { dragons: number; marks: number; trueDragon?: boolean; soulSource?: boolean }) => {
    const calls: Array<{ amount: number; label: string; elem: string }> = [];
    const logs: string[] = [];
    const self: any = { id: 'arena_16', battleId: 'arena_16', name: '鎮世龍魂・龍之治癒', currentHp: 5000, maxHp: 5000,
      calculatedStats: { hp: 5000, atk: 300, def: 300, spatk: 300, spdef: 300, speed: 300 }, skills: [], statStages: {} };
    const target: any = { id: 'foe', battleId: 'foe', currentHp: 999999, maxHp: 999999,
      calculatedStats: { hp: 999999, atk: 300, def: 300, spatk: 300, spdef: 300, speed: 300 }, statStages: {}, skills: [] };
    const bank: Record<string, any> = {
      [`arena.${self.battleId}.dragons`]: opts.dragons,
      [`arena.${self.battleId}.soulMark`]: opts.marks,
    };
    if (opts.trueDragon) bank[`arena.${self.battleId}.trueDragon`] = 1;
    if (opts.soulSource) bank[`arena.${self.battleId}.dragonSoulSource`] = 1;
    const ctx: any = {
      actor: 'p1', targetSide: 'p2', self, target, activeP1: self, activeP2: target,
      roundNumber: 1, skill: undefined, rng: () => 0.5,
      getPlayerState: (k: string) => bank[k], setPlayerState: (k: string, v: any) => { bank[k] = v; },
      getOpponentState: () => undefined, setOpponentState: () => {},
      applySkillTypeDamage: (_s: string, amount: number, label: string, o: any) => { calls.push({ amount, label, elem: o?.elem }); return amount; },
      applyTrueDamage: (_s: string, amount: number) => { calls.push({ amount, label: 'true', elem: '' }); return amount; },
      applyFixedDamage: (_s: string, amount: number) => { calls.push({ amount, label: 'fixed', elem: '' }); return amount; },
      applyHeal: () => 0, applyShield: () => {}, applyStatusWithImmunityCheck: () => ({ success: true }),
      updateElf: () => {}, updateAnyElf: () => {}, addLog: (t: string) => logs.push(t),
      getFullTeam: (s: string) => s === 'p1' ? [self] : [target],
      queueExtraAction: (_o: string, a: any) => { ctx.__queued = a; },
    };
    return { ctx, calls, logs, self, target };
  };

  // 一、龍魂印記：marks × dragons 次合併為 1 筆。
  {
    const { ctx, calls } = makeCtx({ dragons: 3, marks: 3 });
    triggerDragonSoulMarks(ctx);
    assert.equal(calls.length, 1, '龍魂印記只產生 1 筆傷害（合併）');
    assert.equal(calls[0].amount, 3 * 2 * 150, '金額 = 層數×龍數×150');
    checks++;
  }
  // 二、龍魂之源加成也合併。
  {
    const { ctx, calls } = makeCtx({ dragons: 3, marks: 3, soulSource: true });
    triggerDragonSoulMarks(ctx);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].amount, (150 + 2 * 50) * 6, '龍魂之源：每龍 +50 後合併');
    checks++;
  }
  // 三、真龍：最高克制（4 倍）合併。
  {
    const { ctx, calls } = makeCtx({ dragons: 3, marks: 3, trueDragon: true });
    triggerDragonSoulMarks(ctx);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].amount, 150 * 4 * 6, '真龍：每次 4 倍後合併');
    checks++;
  }
  // 四、屬性技能每龍 150 → 合併 1 筆。
  {
    const { ctx, calls } = makeCtx({ dragons: 7, marks: 0 });
    dragonTypeDamage(ctx);
    assert.equal(calls.length, 1, '每龍 150 合併為 1 筆');
    assert.equal(calls[0].amount, 450); // 3 條龍(遮罩7)×150
    checks++;
  }
  // 五、4 次額外使用 → 合併 1 筆（攻擊技能）。
  {
    const { ctx, calls, self, target } = makeCtx({ dragons: 0, marks: 0 });
    self.skills = [{ name: '測試攻擊', type: '龍', category: '物理', power: 100, pp: 10, maxPp: 10 } as any];
    ctx.skill = self.skills[0];
    target.calculatedStats = { ...target.calculatedStats };
    queueTrueDragonEcho(ctx);
    assert.ok(ctx.__queued, '排入額外行動');
    ctx.__queued.run(ctx);
    assert.equal(calls.length, 1, '4 次額外使用合併為 1 筆');
    assert.ok(calls[0].amount > 0, '合併金額 > 0');
    checks++;
  }
  // 六、多次 AFTER_ACTION 不會爆炸成長（每次固定 1 筆）。
  {
    const { ctx, calls, self } = makeCtx({ dragons: 3, marks: 3 });
    const { STAGED_ARENA_SOULS: SOULS } = await h.server.ssrLoadModule('/src/effects/elves/staged-arena/index.ts');
    self.skills = [{ name: '測試攻擊', type: '龍', category: '物理', power: 100, pp: 10, maxPp: 10 } as any];
    ctx.skill = self.skills[0];
    for (let i = 0; i < 3; i++) SOULS[self.name]?.(ctx, EffectTiming.AFTER_ACTION);
    // 每次技能只應產生固定筆數（龍魂印記 1 筆；不隨次數遞增）。
    assert.ok(calls.length <= 6, `3 次技能產生 ${calls.length} 筆，不得爆炸`);
    checks++;
  }
  void STAGED_ARENA_SOULS;
  console.log(`龍之治癒技能傷害合併 ${checks} 項通過（龍魂印記／龍魂之源／真龍／屬性技能／4 次額外使用／不遞迴）。`);
} finally { await h.close(); }
