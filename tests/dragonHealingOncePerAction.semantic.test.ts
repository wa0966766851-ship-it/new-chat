/**
 * 龍之治癒「一次出手只結算一次」回歸（2026-12-05）。
 *
 * 背景：先前兩輪修復只合併了「單一函式內的迴圈」（把 for 迴圈加總），
 * 但真正的重複來源是**兩個不同函式各自結算同一件事**：
 *   triggerTrueDragonEffects() 在屬性技能時呼叫 dragonTypeDamage()
 *   而 queueTrueDragonEcho() 的額外行動內也呼叫 dragonTypeDamage()
 *   → 同一招的「每條龍 150 龍系」被算兩次。
 *
 * 本測試鎖定：每個傷害來源在一次出手內只出現一次，且符合六刃連擊合併慣例
 * （單次計算 × 次數、合併為一次顯示）。
 */
import assert from 'node:assert/strict';
import { EffectTiming } from '../src/effects/types';

const h = await (await import('./helpers/migrationHarness')).createHarness();
try {
  const { handleDragonHealingSoulMark } = await h.server.ssrLoadModule(
    '/src/effects/elves/staged-arena/dragonHealingRegistry.ts');

  const makeCtx = (opts: any) => {
    const calls: Array<{ label: string; amount: number; category?: string }> = [];
    const extras: any[] = [];
    const self: any = {
      id: 'arena_16', battleId: 'me', name: '鎮世龍魂・龍之治癒', currentHp: 5000, maxHp: 5000,
      calculatedStats: { hp: 5000, atk: 300, def: 300, spatk: 300, spdef: 300, speed: 300 },
      statStages: {}, skills: [
        { name: 'S0', type: '龍', category: '物理', power: 100, pp: 10, maxPp: 10, currentPp: 10 },
        { name: 'S1', type: '龍', category: '屬性', power: 0, pp: 10, maxPp: 10, currentPp: 10 },
        { name: 'S2', type: '龍', category: '物理', power: 100, pp: 10, maxPp: 10, currentPp: 10 },
        { name: 'S3', type: '龍', category: '物理', power: 100, pp: 10, maxPp: 10, currentPp: 10 },
        { name: 'S4', type: '龍', category: '物理', power: 160, pp: 5, maxPp: 5, currentPp: 5, isFifthSkill: true },
      ],
    };
    const target: any = {
      id: 'foe', battleId: 'foe', currentHp: 999999, maxHp: 999999,
      calculatedStats: { hp: 999999, atk: 300, def: 300, spatk: 300, spdef: 300, speed: 300 }, statStages: {}, skills: [],
    };
    const bank: Record<string, any> = {
      'arena.me.dragons': opts.dragons, 'arena.me.soulMark': opts.marks,
    };
    if (opts.trueDragon) bank['arena.me.trueDragon'] = 1;
    const ctx: any = {
      actor: 'p1', targetSide: 'p2', self, target, activeP1: self, activeP2: target,
      roundNumber: 1, skill: self.skills[opts.slot ?? 0], rng: () => 0.5,
      getPlayerState: (k: string) => bank[k], setPlayerState: (k: string, v: any) => { bank[k] = v; },
      getOpponentState: () => undefined, setOpponentState: () => {},
      applySkillTypeDamage: (_s: string, amount: number, label: string, o: any) => {
        calls.push({ label, amount, category: o?.category }); return amount;
      },
      applyTrueDamage: (_s: string, n: number, label: string) => { calls.push({ label: label || 'true', amount: n }); return n; },
      applyFixedDamage: (_s: string, n: number, label: string) => { calls.push({ label: label || 'fixed', amount: n }); return n; },
      applyPinkDamage: (_s: string, n: number, label: string) => { calls.push({ label: label || 'percent', amount: n }); return n; },
      applyHeal: () => 0, applyShield: () => {}, applyStatusWithImmunityCheck: () => ({ success: true }),
      updateElf: () => {}, updateAnyElf: () => {}, addLog: () => {},
      getFullTeam: (s: string) => s === 'p1' ? [self] : [target],
      queueExtraAction: (_o: string, a: any) => { extras.push(a); },
      clearTurnEffectsOf: () => {}, setMark: () => {}, getMarks: () => [], getAllMarks: () => [],
    };
    return { ctx, calls, extras };
  };

  const run = (opts: any) => {
    const { ctx, calls, extras } = makeCtx(opts);
    handleDragonHealingSoulMark(ctx, EffectTiming.AFTER_ACTION, {});
    const afterAction = calls.length;
    for (const ex of extras) ex.run(ctx);
    return { calls, afterAction, extras: extras.length };
  };

  // 一、屬性技能（真龍）：龍系傷害只能出現一次（先前會重複成 2 筆）。
  {
    const { calls } = run({ dragons: 15, marks: 0, slot: 1, trueDragon: true });
    const dragonHits = calls.filter(c => c.category === 'skill_extra_action');
    assert.equal(dragonHits.length, 1, `屬性技能龍系傷害只結算 1 次（實際 ${dragonHits.length}）`);
    // 4 龍 × 150 × 額外 4 次 = 2400
    assert.equal(dragonHits[0].amount, 2400, '金額 = 每龍150 × 4龍 × 額外4次');
    // 不得出現獨立的「真龍・治癒」typed 傷害（那是重複來源）
    assert.equal(calls.filter(c => c.label === '真龍・治癒').length, 0, '不再有重複的獨立龍系傷害');
  }

  // 二、攻擊技能（真龍）：4 次額外使用合併為 1 筆。
  {
    const { calls } = run({ dragons: 15, marks: 0, slot: 0, trueDragon: true });
    assert.equal(calls.filter(c => c.category === 'skill_extra_action').length, 1, '攻擊技能額外使用合併為 1 筆');
  }

  // 三、龍魂印記：層數 × 龍數 合併為 1 筆。
  {
    const { calls } = run({ dragons: 15, marks: 3, slot: 0 });
    const seal = calls.filter(c => c.label === '龍魂印記');
    assert.equal(seal.length, 1, '龍魂印記只結算 1 筆');
    // 3 層 × 4 龍 × 150 = 1800
    assert.equal(seal[0].amount, 1800);
  }

  // 四、無龍：不產生任何龍系傷害。
  {
    const { calls } = run({ dragons: 0, marks: 0, slot: 0 });
    assert.equal(calls.length, 0, '未喚醒任何龍時不造成傷害');
  }

  console.log('龍之治癒單次結算：屬性技能不重複、額外使用合併、龍魂印記合併通過');
} finally { await h.close(); }
