// stat_ratio_share（A-059）語義驗收：六項總和比例分攤、逐項下限、方向、排除命中/閃避。
import assert from 'node:assert/strict';
import { opCode } from '../src/data/opCatalog';
import { astralActionIssue } from '../src/effects/astralContract';
import { astralOperations } from '../src/effects/astralOperations';
import { HERMES_SOUL_KIT } from '../src/data/hermesKits';

assert.equal(opCode('stat_ratio_share', 'action'), 'A-059');
assert.equal(astralActionIssue('stat_ratio_share', { ratio: 0.5, direction: 'add', floor: 1 }, 'use', false), null);
assert.ok(astralActionIssue('stat_ratio_share', { ratio: 2 }, 'use', false), '比例需 0~1');
assert.ok(astralActionIssue('stat_ratio_share', { ratio: 0.5, stats: ['accuracy'] }, 'use', false), '不得含命中/閃避');

const h3 = HERMES_SOUL_KIT.filter((e: any) => JSON.stringify(e).includes('stat_ratio_share'));
assert.equal(h3.length, 2, 'H3 兩條條目接 A-059');

const ops = astralOperations({ liveElf: (c: any, side: string) => (side === 'p1' ? c.activeP1 : c.activeP2), run: () => {} });
const makeCtx = (stats: any) => {
  const updated: any[] = [];
  return {
    actor: 'p1', targetSide: 'p2',
    activeP1: { id: 'a', battleId: 'a', calculatedStats: { ...stats } },
    activeP2: { id: 'b', battleId: 'b', calculatedStats: { ...stats } },
    updateElf: (side: string, patch: any) => updated.push(patch),
    addLog: () => {}, _updated: updated,
  } as any;
};
// 預設 5 項（不含 hp）總和 500 → share = floor(500*0.5/5) = 50
{
  const ctx = makeCtx({ hp: 100, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 });
  const st: any = {};
  assert.equal(ops.stat_ratio_share(ctx, { ratio: 0.5, direction: 'add', floor: 1 }, st), true);
  const s = ctx._updated[0].calculatedStats;
  for (const k of ['atk', 'def', 'spatk', 'spdef', 'speed']) assert.equal(s[k], 150, `${k} 應 +50`);
  assert.equal(s.hp, 100, 'hp 不在預設分攤清單');
  assert.equal(st.lastAmount, 250, '五項×50=250');
}
// 下降 30%：share = floor(500*0.3/5)=30
{
  const ctx = makeCtx({ hp: 100, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 });
  ops.stat_ratio_share(ctx, { ratio: 0.3, direction: 'sub', floor: 1 }, {} as any);
  const s = ctx._updated[0].calculatedStats;
  assert.equal(s.atk, 70, '100-30');
}
// 下限生效：原值 2、五項總和 10 → share=floor(10*0.5/5)=1；2-1=1 不低於 floor，改驗 floor=5 時被抬升
{
  const ctx = makeCtx({ hp: 2, atk: 2, def: 2, spatk: 2, spdef: 2, speed: 2 });
  ops.stat_ratio_share(ctx, { ratio: 0.5, direction: 'sub', floor: 5 }, {} as any);
  const s = ctx._updated[0].calculatedStats;
  for (const k of ['atk', 'def', 'spatk', 'spdef', 'speed']) assert.equal(s[k], 5, `${k} 抬升至下限 5`);
}
console.log('stat_ratio_share 驗收：代號/合約/H3接入/提升/下降/下限，全數通過');
