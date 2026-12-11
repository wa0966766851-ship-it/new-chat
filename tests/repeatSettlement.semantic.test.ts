/**
 * 重複結算不卡頓（2026-12-05）：「每 X% 傷害／每層／每回合異常」重跑 N 次，N 可達上億。
 * 目標陣亡或連續無變化即停止；結果與逐次跑完相同（剩下的次數不可能再改變任何東西）。
 */
import assert from 'node:assert/strict';
import { repeatSettle, repeatHits, IDLE_STOP } from '../src/battle/repeatSettlement';
import { settlementChainOperations } from '../src/blocks/ops/settlementChains';
// 一、死亡即停、無變化即停、仍在變化（次數免疫逐次消耗）就不停
{
  let hp = 1000, calls = 0;
  const r = repeatSettle(1e9, () => { calls++; const d = Math.min(hp, 100); hp -= d; return d; }, { alive: () => hp > 0, signature: () => String(hp), merge: false });
  assert.equal(r.ran, 10); assert.equal(calls, 10); assert.equal(r.total, 1000);
  let blocked = 0; const s2 = repeatSettle(1e9, () => { blocked++; return 0; }, { signature: () => 'same' });
  assert.equal(s2.ran, IDLE_STOP, '全被擋下：連續無變化即停');
  let immune = 5, hp2 = 1000; const s3 = repeatSettle(20, () => { if (immune > 0) { immune--; return 0; } hp2 -= 10; return 10; }, { alive: () => hp2 > 0, signature: () => `${hp2}:${immune}`, merge: false });
  assert.equal(s3.ran, 20, '次數免疫逐次消耗屬於變化，不提前停止'); assert.equal(hp2, 850);
}
// 二、天量傷害觸發「每 10% 最大體力」：不再跑上億次，且收尾照常執行
for (const side of ['p1', 'p2'] as const) {
  const other = side === 'p1' ? 'p2' : 'p1';
  const self: any = { id: 'S', battleId: 'S', currentHp: 1000, maxHp: 1000 }, opp: any = { id: 'O', battleId: 'O', currentHp: 1000, maxHp: 1000 };
  let pink = 0, finale = 0;
  const ctx: any = { actor: side, targetSide: other, self, target: opp, activeP1: side === 'p1' ? self : opp, activeP2: side === 'p2' ? self : opp,
    getFullTeam: (s: string) => s === side ? [self] : [opp], sideSignature: (s: string) => JSON.stringify((s === side ? self : opp).currentHp),
    applyPinkDamage: (_s: string, amount: number, _l: any, _a: any, _b: any, _t: string, opts: any) => { pink++; const d = Math.min(opp.currentHp, amount * repeatHits()); /* 引擎：合併那次的傷害落地為單次值 ×份數 */ opp.currentHp -= d; opts?.onSettled?.({ targetBattleId: 'O', settledAmount: d }); return d; },
    applyHeal: (_s: string, _a: number, opts: any) => opts?.onSettled?.({ hpGained: 0 }) };
  const ops = settlementChainOperations({ runStmts: () => { finale++; }, addTimer: () => {} });
  const t0 = Date.now();
  ops.damage_steps_drain(ctx, { step: 0.1, ratio: 0.1, belowBody: [{}], belowRatio: 10 }, { last: null, lastAmount: 0, event: { trig: 'self_attack', data: { settledDamage: 1e12, sourceSide: side } } } as any);
  assert.ok(Date.now() - t0 < 1000, `${side} 天量傷害不卡住`);
  assert.equal(opp.currentHp, 0); assert.equal(pink, 4, `${side} 3 次穩態後剩餘份數合併為一次（原本會跑 ${1e10} 次）`);
  assert.equal(finale, 1, `${side} 剩餘份數視為完成，收尾照常執行一次`);
}
console.log('重複結算：陣亡停止、無變化停止、次數免疫不誤停、天量傷害不卡住通過');
