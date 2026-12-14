/** 2026-12-12：異常資料庫的神話／免疫原本只有顯示——免疫異常與必中沒有讀取端。真實引擎驗證。 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent', root });
const quiet = console.error; console.error = () => {};
try {
  const { createBattleEngine } = await server.ssrLoadModule('/src/engine/battleEngine.ts');
  const { getStatuses } = await server.ssrLoadModule('/src/utils/battleHelpers.ts');
  const sk = (name: string, over: any = {}) => ({ name, category: '物理', type: '普通', power: 10, pp: 30, maxPp: 30, description: '', ...over });
  const { authoredSkill, authoredEntry, actions, operation } = await server.ssrLoadModule('/src/data/authoredKitTools.ts');
  const para = authoredSkill('麻痺打擊', '普通', '物理', 10, 30, 0, [authoredEntry('令對手麻痺', 'attack_hit', [actions(operation('status', { side: 'opp', status: '麻痺', turns: 2, chance: 100 }))], 1)]);
  const miss = sk('必失手', { accuracy: 1 });
  const mk = (id: string, o: any = {}): any => ({ id, battleId: id, name: id, type: '普通', level: 100, currentHp: 1e6, maxHp: 1e6,
    baseStats: { hp: 100, atk: 100, def: 100, spatk: 100, spdef: 100, speed: o.speed ?? 100 }, calculatedStats: { hp: 1e6, atk: 100, def: 100, spatk: 100, spdef: 100, speed: o.speed ?? 100 },
    statStages: {}, skills: o.skills ?? [sk('打')], effects: o.status ? [{ id: o.status, name: o.status, duration: 999, stacks: 1 }] : [], battleStatuses: o.status ? { [o.status]: 999 } : {} });
  async function duel(p1: any, p2: any) {
    const engine = createBattleEngine({ initialP1Team: [p1], initialP2Team: [p2], p1StarterId: p1.id, p2StarterId: p2.id, battleMode: 'PVP', preparedTeams: true, isFast: () => true, randomSeed: 3 });
    engine.mount(); engine.start(); await engine.idle();
    const round = async () => { const st = engine.getState(); engine.onSkillSelect('p1', st.p1.skills[0]); engine.onSkillSelect('p2', st.p2.skills[0]); await engine.idle(); };
    return { engine, round, close: () => engine.unmount() };
  }
  for (const guard of ['神話', '免疫']) {
    const d = await duel(mk('A', { skills: [para], speed: 200 }), mk('B', { status: guard }));
    await d.round(); assert.ok(!getStatuses(d.engine.getState().p2)['麻痺'], `${guard}：免疫對手附加的異常`); d.close();
  }
  { const d = await duel(mk('A', { skills: [para], speed: 200 }), mk('B')); await d.round(); assert.ok(getStatuses(d.engine.getState().p2)['麻痺'], '對照：沒有神話時會麻痺'); d.close(); }
  let hits = 0;
  for (let i = 0; i < 5; i++) { const d = await duel(mk('A', { skills: [miss], status: '神話' }), mk('B', { speed: 1 })); await d.round(); if (d.engine.getState().p2.currentHp < 1e6) hits++; d.close(); }
  assert.equal(hits, 5, '神話：命中率 1 的技能也必中');
  console.log('神話／免疫：免疫異常、必中通過');
} finally { console.error = quiet; await server.close(); }
process.exit(0);
