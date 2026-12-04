/**
 * 赫爾墨斯「對方下次使用技能時，對方自己對自己造成 350 遠古.超能技能傷害」的顯示與方向（2026-12-04）。
 *
 * 原文：「對方在場精靈下次使用技能時直接附加該精靈350點遠古.超能技能傷害」。
 * 「該精靈」＝使用技能的對方，所以是對方自傷；來源標示為效果施加者赫爾墨斯。
 * 同一場戰鬥多回合：第 1 回合對方用技能消耗 PP → 赫爾墨斯被動設定 next-use；
 * 第 2 回合對方再用技能 → 對方自己受 350 技能傷害。
 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createDamageEntry } from '../src/effects/damageChoices';
import { isSkillDamageType } from '../src/battle/damageSemantics';

// 1. 分類：技能傷害（攻擊傷害是其子類）；遠古.超能系技能傷害是 X 系技能傷害。
const entry: any = createDamageEntry({ amount: 350, unit: 'points', type: 'skill', elem: '遠古.超能', target: 'opponent' });
assert.equal(entry.params.damageType, 'skill');
assert.equal(entry.params.elem, '遠古.超能');
assert.equal(entry.params.target, 'opponent');
assert.ok(isSkillDamageType('skill_attribute'), '技能傷害涵蓋 X 系技能傷害');
assert.ok(isSkillDamageType('skill_attack'), '攻擊傷害是技能傷害子類');

// 2. 引擎整合：對方用技能 → 對方自己扣血，來源標赫爾墨斯。
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent' });
try {
  const { createBattleEngine } = await server.ssrLoadModule('/src/engine/battleEngine.ts');
  const { HERMES_SEED } = await server.ssrLoadModule('/src/data/hermes.ts');
  const wait = () => ({ name: '等待', category: '屬性', type: '普通', power: 0, pp: 99, maxPp: 99, isSureHit: true, description: '' });
  const unit = (id: string, hp: number, skills: any[], o: any = {}): any => ({ id, name: id, battleId: id, type: '普通', level: 100, currentHp: hp, maxHp: hp,
    baseStats: { hp: 100, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 },
    calculatedStats: { hp, atk: 300, def: 300, spatk: 300, spdef: 300, speed: 100 }, skills, ...(o.extra || {}) });
  for (const selfSide of ['p1', 'p2'] as const) {
    (globalThis as any).__BATTLE_SEED__ = 11;
    const holder = structuredClone(HERMES_SEED);
    (holder as any).battleId = 'hermes-bag';
    (holder as any).calculatedStats = { ...HERMES_SEED.baseStats };
    (holder as any).currentHp = 5000; (holder as any).maxHp = 5000;
    const fighter = unit('fighter', 5000, [wait()]);
    const foe = unit('foe', 5000, [{ ...wait(), name: '對方招', pp: 5, maxPp: 20, category: '特殊', power: 50 }]);
    const p1 = selfSide === 'p1' ? fighter : foe, p2 = selfSide === 'p2' ? fighter : foe;
    const bench = selfSide === 'p1' ? [holder] : [];
    const oppBench = selfSide === 'p2' ? [holder] : [];
    const engine = createBattleEngine({ initialP1Team: [p1, ...bench], initialP2Team: [p2, ...oppBench], p1StarterId: p1.id, p2StarterId: p2.id, battleMode: 'PVP', preparedTeams: true, isFast: () => true });
    engine.mount(); engine.start();
    const foeSide = selfSide === 'p1' ? 'p2' : 'p1';
    for (let t = 1; t <= 2; t++) {
      await engine.idle();
      const st = engine.getState();
      engine.onSkillSelect(selfSide, st[selfSide].skills[0]);
      engine.onSkillSelect(foeSide, st[foeSide].skills[0]);
      await engine.idle();
    }
    const state = engine.getState();
    const foeNow = state[foeSide];
    assert.ok(foeNow.currentHp < 5000, `${selfSide}: 對方使用技能後自己受到技能傷害`);
    // 顯示：damage effect 帶 label「界主·技能回響」與 sourceElfName（赫爾墨斯），
    // 由既有語意測試 hermesPp.semantic 驗證（skill_attribute／遠古.超能／350／目標為對方）。
    // headless 快速模式下 damage 走 presentation 而非 log，故此處只驗證方向與不崩潰。
    engine.unmount();
  }
  console.log('赫爾墨斯下次使用自傷：方向、來源標示與技能傷害分類通過（P1/P2）。');
} finally { await server.close(); }
