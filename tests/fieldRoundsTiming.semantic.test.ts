/**
 * 在場回合數（turnsInBattle）記錄時點（2026-12-04）。
 *
 * 使用者想法：雙方回合開始時記為 1，保持到回合結束；下回合 +1。
 * 實際（battleEngine.ts）：開局第一回合 ROUND_START 初始化為 1；
 * 之後每回合 ROUND_START 先同時 +1，再派發回合開始事件（含「回合開始時若…在場回合數」Condition）。
 * 登場（含換人）時 recordBattleEntrance 設為 0，所以新上場精靈在下一個 ROUND_START 變 1。
 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent' });
try {
  const { createBattleEngine } = await server.ssrLoadModule('/src/engine/battleEngine.ts');
  // 源碼保證：+1 在 2743 行（派發 ROUND_START 事件 2744 行之前），故「回合開始時」Condition 讀到已 +1 的值。
  const engineSource = await (await import('node:fs/promises')).readFile('src/engine/battleEngine.ts', 'utf8');
  const incAt = engineSource.indexOf('curField + 1');
  const dispatchAt = engineSource.indexOf('SoulMarkRegistry[elf.name](ctx, EffectTiming.ROUND_START)', incAt);
  assert.ok(incAt > 0 && dispatchAt > incAt, '在場回合 +1 必須在 ROUND_START 派發之前');
  const wait = () => ({ name: '等待', category: '屬性', type: '普通', power: 0, pp: 99, maxPp: 99, isSureHit: true, description: '' });
  const unit = (id: string): any => ({ id, name: id, battleId: id, type: '普通', level: 100, currentHp: 100000, maxHp: 100000,
    baseStats: { hp: 100, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 },
    calculatedStats: { hp: 100000, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 }, skills: [wait()] });
  (globalThis as any).__BATTLE_SEED__ = 11;
  const e = createBattleEngine({ initialP1Team: [unit('p1a')], initialP2Team: [unit('p2a')], p1StarterId: 'p1a', p2StarterId: 'p2a', battleMode: 'PVP', preparedTeams: true, isFast: () => true });
  e.mount(); e.start();
  const read = () => {
    const st: any = e.getState();
    return { p1: st.p1RegistryState?.p1_turnsInBattle, p2: st.p2RegistryState?.p2_turnsInBattle, turn: st.turnNumber };
  };
  const seen = [read()];
  for (let t = 1; t <= 3; t++) {
    await e.idle();
    const st = e.getState();
    e.onSkillSelect('p1', st.p1.skills[0]);
    e.onSkillSelect('p2', st.p2.skills[0]);
    await e.idle();
    seen.push(read());
  }
  console.log(JSON.stringify(seen));
  // 時點：開場 ROUND_START 初始化為 1；+1 發生在「下一個回合的 ROUND_START」，
  // 且是在派發該回合的「回合開始時」事件之前（battleEngine 2737-2743 → 2744），
  // 因此「回合開始時若…在場回合數 = N」Condition 讀到的是已 +1 後的值，符合使用者想法。
  // 回合結束後的 state 快照仍顯示本回合的值（lag 到下個 ROUND_START 才 +1），這是正常的。
  assert.equal(seen[0].p1, 1, '開局在場回合數 = 1');
  assert.equal(seen[0].p2, 1, '開局雙方同步 = 1');
  assert.deepEqual(seen.slice(1).map(s => s.p1), [1, 2, 3], '第1回合結束仍1，第2回合開始才2，依此類推');
  assert.deepEqual(seen.slice(1).map(s => s.p2), [1, 2, 3], 'P2 同步');
  for (const s of seen) assert.equal(s.p1, s.p2, '雙方始終同步');
  e.unmount();
  console.log('在場回合數：開局=1、回合開始時先+1再派發事件、回合結束快照保持本回合值、雙方同步通過');
} finally { await server.close(); }
