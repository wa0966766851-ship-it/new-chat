/** 遠航出航設定：航道等級、禁用池、首領數值與特性（2026-12-12）。 */
import assert from 'node:assert/strict';
import * as V from '../../src/modes/interstellar/legacy/voyageSetup';
import { settleBattle } from '../../src/modes/interstellar/legacy/runState';
const base = { hp: 100, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 } as any;
// 等級
assert.equal(V.voyageLevelInfo(0).enemy, 1); assert.equal(V.voyageLevelInfo(99).level, 10); assert.equal(V.clampLevel(-3), 0);
assert.deepEqual([V.voyageBanCap(0), V.voyageBanCap(6), V.voyageBanCap(10)], [3, 5, 6]);
assert.deepEqual(V.voyageStart(0, 3), { diamonds: 3, beans: 200, fuel: 10, maxFuel: 10 }, '開局燃料滿格');
assert.equal(V.voyageStart(10, 3).fuel, 8); assert.ok(V.voyageStart(10, 3).beans < 200);
// 禁用：池剔除、全禁回原池、超量截斷
const pool = [{ id: '1' }, { id: '2__x' }, { id: '3' }] as any;
assert.deepEqual(V.voyagePool(pool, ['2']).map((e: any) => e.id), ['1', '3']);
assert.equal(V.voyagePool(pool, ['1', '2', '3']).length, 3);
assert.equal(V.sanitizeBans(['a', 'b', 'c', 'd', 'a', 'x y'], 0).length, 3);
// 首領：比一般敵人硬、層數越深越硬、最終層額外、HP 下限
const c1 = V.voyageEnemyStats(base, { kind: 'combat', layer: 1, level: 0 }), b1 = V.voyageEnemyStats(base, { kind: 'boss', layer: 1, level: 0 });
assert.equal(c1.atk, 100); assert.equal(b1.atk, 100, "首領第 1 層只靠 120 級");
assert.deepEqual([V.voyageEnemyLevel('combat', 6), V.voyageEnemyLevel('elite', 1), V.voyageEnemyLevel('elite', 6), V.voyageEnemyLevel('boss', 1)], [100, 100, 115, 120]);
const b5 = V.voyageEnemyMultiplier('boss', 5, 0, false), b6 = V.voyageEnemyMultiplier('boss', 6, 0, false);
assert.ok(b6 > b5 * 1.2, '最終首領額外加成');
assert.ok(V.voyageEnemyMultiplier('boss', 3, 5, false) > V.voyageEnemyMultiplier('boss', 3, 0, false), '航道等級加成');
assert.ok(V.voyageEnemyStats(base, { kind: 'boss', layer: 2, level: 0, playerTopHp: 160 }).hp >= V.bossHpFloor(160, 2, 0));
// 特性：0 級前 3 層首領不帶；2 級起帶；一般戰不帶
assert.deepEqual(V.voyageTraits('boss', 1, 0, 1, 'n', 0), []);
assert.ok(V.voyageTraits('boss', 1, 2, 1, 'n', 0).length > 0);
assert.deepEqual(V.voyageTraits('combat', 6, 10, 1, 'n', 0), []);
assert.deepEqual(V.voyageTraits('boss', 3, 4, 7, 'n', 0), V.voyageTraits('boss', 3, 4, 7, 'n', 0), '同種子同結果');
// 結算：航道等級提高經驗與賽爾豆
const run = (lv: number) => ({ runElves: [], warehouse: [], layers: [{ id: 1, nodes: [{ id: 'n' }] }], currentLayer: 1, fuel: 5, saerBeans: 0, earnedExp: 0, vouchers: {}, collectibles: [], selectedModifiers: [], voyageLevel: lv,
  pendingBattle: { id: 'b', type: 'boss', layer: 1, nodeId: 'n', rolls: [1, 0, 1, 0] } });
const r0 = settleBattle(run(0), 'b', 'p1'), r5 = settleBattle(run(5), 'b', 'p1');
assert.ok(r5.earnedExp > r0.earnedExp && r5.saerBeans > r0.saerBeans);
// 敵方池跟著圖鑑：依命運之輪等級，不再用種族值門檻
{
  const { DEFAULT_ELVES, loadImportedElves } = await import('../../src/data/defaultElves');
  const { getElfDisplayRank } = await import('../../src/utils/elfDisplayRank');
  await loadImportedElves();
  const combat = V.voyageEnemyPool(DEFAULT_ELVES, 'combat', 1), elite = V.voyageEnemyPool(DEFAULT_ELVES, 'elite', 1), boss = V.voyageEnemyPool(DEFAULT_ELVES, 'boss', 1);
  assert.ok(combat.length >= 10 && combat.every(e => ['B', 'C'].includes(getElfDisplayRank(e))), `一般池 ${combat.length}`);
  assert.ok(elite.length >= 10 && elite.every(e => getElfDisplayRank(e) === 'A'), `精英池 ${elite.length}`);
  assert.ok(boss.length >= 10 && boss.every(e => getElfDisplayRank(e) === 'S'), `首領池 ${boss.length}`);
  assert.ok(combat.every(e => Object.values(e.baseStats).every(n => (n as number) > 0)), '排除 0 種族值的資料');
  assert.ok(V.voyageEnemyPool(DEFAULT_ELVES, 'elite', 4).some(e => getElfDisplayRank(e) === 'S'), '第 4 層精英混入 S');
}
// 燃料：拖航取代失敗
{
  const { rescueRun, isFuelStranded } = await import('../../src/modes/interstellar/legacy/runState');
  const { generateLayerMap } = await import('../../src/modes/interstellar/legacy/map');
  const nodes = generateLayerMap(1).map((n: any) => n.id === 'L1-2a' ? { ...n, status: 'current', occupied: true } : { ...n, status: 'unvisited' });
  const run = { currentLayer: 1, layers: [{ id: 1, nodes }], fuel: 0, saerBeans: 400, runElves: [], chronicle: [] };
  assert.equal(isFuelStranded(run), true);
  const r = rescueRun(run);
  assert.notEqual(r.runOver, true, '不再判定失敗'); assert.equal(r.saerBeans, 300, '收 25%');
  assert.equal(r.layers[0].nodes.find((n: any) => n.status === 'current').type, 'heal', '拖到補給站');
  assert.equal(isFuelStranded(r), false);
  assert.equal(rescueRun({ ...run, saerBeans: 10 }).saerBeans, 0, '賽爾豆不夠就收光');
}
// 進階：100 → 120，每次 +5，花豆；滿級不能再進階；體力上限增加的量補進目前體力
{
  const M = await import('../../src/modes/interstellar/legacy/management');
  const { DEFAULT_ELVES } = await import('../../src/data/defaultElves');
  const { buildExplorationSnapshot } = await import('../../src/modes/interstellar/legacy/battleSnapshot');
  const e = { ...buildExplorationSnapshot({ ...DEFAULT_ELVES[5], level: 100 }, DEFAULT_ELVES[5].baseStats), battleId: 'x' };
  let run: any = { runElves: [e], warehouse: [], saerBeans: 2000, collectibles: [], selectedModifiers: [], chronicle: [] };
  const hp0 = run.runElves[0].maxHp;
  run = M.advanceRunMember(run, { zone: 'team', index: 0 });
  assert.equal(run.runElves[0].level, 105); assert.equal(run.saerBeans, 1850);
  assert.ok(run.runElves[0].maxHp > hp0 && run.runElves[0].currentHp === run.runElves[0].maxHp, '體力上限提升並補滿差額');
  for (let i = 0; i < 3; i++) run = M.advanceRunMember(run, { zone: 'team', index: 0 });
  assert.equal(run.runElves[0].level, 120); assert.equal(run.saerBeans, 2000 - 150 - 200 - 300 - 400);
  assert.equal(M.advanceRunMember(run, { zone: 'team', index: 0 }), null, '滿級');
  assert.equal(M.advanceCost(run.runElves[0]), null);
  const free = M.advanceRunMember({ ...run, runElves: [e], saerBeans: 0 }, { zone: 'team', index: 0 }, true);
  assert.equal(free.runElves[0].level, 105, '成長艙免費');
  assert.equal(M.advanceRunMember({ ...run, runElves: [e], saerBeans: 0 }, { zone: 'team', index: 0 }), null, '豆不夠');
  // 開局自選：點數上限
  const byRank = (r: string) => DEFAULT_ELVES.find(x => x.name && (M.legacyGrade(x) === r))!;
  assert.deepEqual(M.startTeamIssues([byRank('B'), byRank('B'), byRank('B')]), []);
  assert.ok(M.startTeamIssues([byRank('S')]).some(t => t.includes('點數')));
  assert.ok(M.startTeamIssues([]).length);
}
console.log('遠航出航設定通過');
