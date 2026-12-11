// mark_count_reduce_exponential（X-175）語義驗收：
// 1) 代號與合約；2) 依在場印記層數 n 做 ratio^(1+n) 乘性減傷；
// 3) 非受傷時點不生效；4) Q5 條目已接此 op。
import assert from 'node:assert/strict';
import { opCode } from '../src/data/opCatalog';
import { combatReceiptIssue, combatReceiptOperations } from '../src/blocks/ops/combatReceipts';
import { sequenceIssue } from '../src/effects/sequenceContract';
import { QILING_SOUL_KIT } from '../src/data/qilingKits';

assert.equal(opCode('mark_count_reduce_exponential', 'action'), 'X-175');
assert.equal(combatReceiptIssue('mark_count_reduce_exponential', { ratio: 0.5, markId: 'x', side: 'opp' }, 'incoming_nontrue'), null);
assert.ok(combatReceiptIssue('mark_count_reduce_exponential', { ratio: 1.2, markId: 'x' }, 'incoming_nontrue'), '比例需小於1');
assert.equal(sequenceIssue({ raw: '減傷', trig: 'incoming_nontrue', parsed: true, body: [{ acts: [{ op: 'mark_count_reduce_exponential', p: { ratio: 0.5, markId: 'x' } }] }] } as any), null, '合約需過');

// 先看 Q5 條目能通過完整 kit 合約（先前 __autoDowngrade 曾因 damageTypes 移除，現已修）
const q5 = QILING_SOUL_KIT.filter((e: any) => JSON.stringify(e).includes('mark_count_reduce_exponential'));
assert.equal(q5.length, 1, 'Q5 魂印條目接 mark_count_reduce_exponential');
assert.ok(q5[0].params.clause.body.some((s: any) => s.acts?.some((a: any) => a.op === 'mark_count_reduce_exponential')), '條目未被降級');

// 直接跑 op：multiplyDamageReduction 把 retained 乘入 comp.multiplier（L78）
function run(n: number) {
  const marks = Array.from({ length: n }, () => ({ id: 'm', count: 1 }));
  const comp: any = { isIncoming: true, damageCategory: 'non_true', decreasePercent: 0, multiplier: 1, pure: false };
  const ctx: any = { actor: 'p1', targetSide: 'p2', getMarks: (side: string) => (side === 'p2' ? marks : []) } as any;
  const st: any = { event: { data: { damageComp: comp } } };
  const ops = combatReceiptOperations({ liveElf: () => ({}), ops: () => ({}), addTimer: () => {} });
  const ok = ops.mark_count_reduce_exponential(ctx, { ratio: 0.5, markId: 'm', side: 'opp' }, st);
  return { ok, retained: comp.multiplier };
}
// n=0 → ratio^1=0.5；n=2（兩層）→ 0.5^3=0.125
assert.ok(Math.abs(run(0).retained - 0.5) < 1e-9, 'n=0 → multiplier 0.5');
assert.ok(Math.abs(run(2).retained - 0.125) < 1e-9, 'n=2 → multiplier 0.125');
// 非受傷時點不生效
{
  const comp: any = { isIncoming: false, multiplierReductionProduct: 1 };
  const ctx: any = { actor: 'p1', targetSide: 'p2', getMarks: () => [] } as any;
  const st: any = { event: { data: { damageComp: comp } } };
  const ops = combatReceiptOperations({ liveElf: () => ({}), ops: () => ({}), addTimer: () => {} });
  assert.equal(ops.mark_count_reduce_exponential(ctx, { ratio: 0.5, markId: 'm', side: 'opp' }, st), false);
}

console.log('mark_count_reduce_exponential 驗收：代號/合約/Q5接入/指數減傷/時 point，全數通過');
