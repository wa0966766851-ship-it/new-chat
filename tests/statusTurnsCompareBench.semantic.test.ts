// status_turns_compare_reduce_bench（X-177）語義驗收：
// 異常回合比較成立→削對手場下精靈體力上限；額外精靈上限≤門檻令其消逝；比較不成立不動作。
import assert from 'node:assert/strict';
import { opCode } from '../src/data/opCatalog';
import { combatReceiptIssue, combatReceiptOperations } from '../src/blocks/ops/combatReceipts';
import { HERMES_SOUL_KIT } from '../src/data/hermesKits';

assert.equal(opCode('status_turns_compare_reduce_bench', 'action'), 'X-177');
assert.equal(combatReceiptIssue('status_turns_compare_reduce_bench', { cmp: 'gt', maxHpRatio: 0.01 }, 'before_status'), null);
assert.ok(combatReceiptIssue('status_turns_compare_reduce_bench', { cmp: 'x', maxHpRatio: 0.01 }, 'before_status'), '方向需合法');
assert.ok(combatReceiptIssue('status_turns_compare_reduce_bench', { cmp: 'gt', maxHpRatio: 2 }, 'before_status'), '比例需 0~1');

const h6 = HERMES_SOUL_KIT.filter((e: any) => JSON.stringify(e).includes('status_turns_compare_reduce_bench'));
assert.equal(h6.length, 1, 'H6 條目接 X-177');

const ops = combatReceiptOperations({ liveElf: (c: any, side: string) => (side === 'p1' ? c.activeP1 : c.activeP2), ops: () => ({}), addTimer: () => {} });
function run(selfStatuses: any, oppStatuses: any, bench: any[], p: any = { cmp: 'gt', maxHpRatio: 0.01, includeExtra: true, vanishAtMost: 1 }) {
  const updates: any[] = [];
  const active = { id: 'b', battleId: 'b', currentHp: 500, maxHp: 800, battleStatuses: oppStatuses };
  const ctx: any = {
    actor: 'p1', targetSide: 'p2',
    activeP1: { id: 'a', battleId: 'a', battleStatuses: selfStatuses },
    activeP2: active,
    getFullTeam: (side: string) => (side === 'p2' ? [active, ...bench] : []),
    getStatuses: (elf: any) => elf.battleStatuses || {},
    updateAnyElf: (_s: string, id: string, patch: any) => updates.push({ id, patch }),
    addLog: () => {},
  };
  const st: any = {};
  const ok = ops.status_turns_compare_reduce_bench(ctx, p, st);
  return { ok, updates, st };
}
// 比較成立（己方異常回合 3 > 對手 1）：削 1% 上限
{
  const bench = [{ id: 'c', battleId: 'c', currentHp: 400, maxHp: 400 }];
  const r = run({ 睡眠: 3 }, { 燒傷: 1 }, bench);
  assert.equal(r.ok, true);
  assert.equal(r.updates.length, 1, '削一隻場下');
  assert.equal(r.updates[0].patch.maxHp, 396, '400×0.99=396');
  assert.equal(r.updates[0].patch.currentHp, 396);
}
// 比較不成立（己方 1 < 對手 3，op=gt）：不動作
{
  const bench = [{ id: 'c', battleId: 'c', currentHp: 400, maxHp: 400 }];
  const r = run({ 睡眠: 1 }, { 燒傷: 3 }, bench);
  assert.equal(r.ok, false);
  assert.equal(r.updates.length, 0);
}
// 額外精靈上限 ≤1 令其消逝
{
  const bench = [{ id: 'x', battleId: 'x', currentHp: 1, maxHp: 1, isExtra: true }];
  const r = run({ 睡眠: 3 }, {}, bench);
  assert.equal(r.ok, true);
  assert.equal(r.updates[0].patch.isVanished, true, '額外精靈消逝');
}
console.log('status_turns_compare_reduce_bench 驗收：代號/合約/H6接入/比較成立/不成立/額外消逝，全數通過');
