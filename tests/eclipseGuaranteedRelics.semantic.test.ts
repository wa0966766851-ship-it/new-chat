import assert from 'node:assert/strict';
import { DEFAULT_ELVES } from '../src/data/defaultElvesLoaded';
import * as E from '../src/modes/interstellar/v2/engine';
import { runRelicEffects } from '../src/effects/relicEffectRegistry';
import { EffectTiming } from '../src/effects/types';

for (const actor of ['p1', 'p2'] as const) {
  const targetSide = actor === 'p1' ? 'p2' : 'p1';
  const self: any = { id: 'shared', battleId: 'self', name: '持有者', currentHp: 100, maxHp: 100 };
  const target: any = { id: 'shared', battleId: 'target', name: '對手', currentHp: 100, maxHp: 100 };
  const marks: any[] = [];
  const ctx: any = { actor, targetSide, self, target, addLog: () => {},
    updateAnyElf: (side: string, id: string, patch: any) => Object.assign(side === actor ? self : target, patch),
    setMark: (mark: any, side: string) => marks.push({ ...mark, side }) };
  runRelicEffects([], ctx, EffectTiming.ON_ENTRANCE);
  runRelicEffects(['blake_cloak'], ctx, EffectTiming.ROUND_START);
  assert.equal(marks.length, 0);
  runRelicEffects(['blake_cloak'], ctx, EffectTiming.ON_ENTRANCE);
  assert.deepEqual([self.fatalResistSeal, target.fatalResistSeal], ['armed', 'armed']);
  assert.deepEqual(marks.map(m => [m.side, m.ownerBattleId]), [[actor, 'self'], [targetSide, 'target']]);
  self.fatalResistSeal = 'spent'; target.fatalResistSeal = 'pending';
  runRelicEffects(['blake_cloak', 'blake_cloak'], ctx, EffectTiming.ON_ENTRANCE);
  assert.deepEqual([self.fatalResistSeal, target.fatalResistSeal], ['spent', 'pending']);
  assert.equal(marks.length, 2, '重複藏品／重新登場都不能重置幻滅');
}
const pool = DEFAULT_ELVES;
let run = E.createRun({ pool, equipType: 'suit', equipId: '', modifiers: [], startingShards: 0, seed: 7 });
if (run.scene.kind === 'draft') for (const id of run.scene.offer.slice(0, 3)) run = E.toggleDraft(run, id);
run = E.confirmDraft(run, pool);
for (const kind of ['combat', 'boss'] as const) {
  const before = { ...run, scene: { kind: 'prelude', encounter: { kind, title: '測試', enemies: [{ id: pool[0].id, affixes: [] }], scale: 1 } } } as E.RunV2;
  const battle = E.startBattle(before, pool, `test-${kind}`)!;
  assert.ok(battle);
  const result = E.settleBattleV2(battle.run, `test-${kind}`, 'p1', battle.p1, pool);
  assert.equal(result.scene.kind, 'reward');
  assert.equal(result.relics.includes('blake_cloak'), kind === 'boss');
  if (result.scene.kind === 'reward') {
    assert.deepEqual(result.scene.reward.guaranteedRelics, kind === 'boss' ? ['blake_cloak'] : []);
    assert.ok(!result.scene.reward.relicChoices.includes('blake_cloak'));
  }
  assert.equal(E.settleBattleV2(result, `test-${kind}`, 'p1', battle.p1, pool), result, '重複結算不重複發放');
  const loss = E.settleBattleV2(battle.run, `test-${kind}`, 'exit', battle.p1, pool);
  assert.ok(!loss.relics.includes('blake_cloak'), '放棄首領戰不發獎');
  if (kind === 'boss') run = result;
}
console.log('首領必得入庫、普通戰／撤退隔離、重複結算與雙方幻滅不重填通過');
