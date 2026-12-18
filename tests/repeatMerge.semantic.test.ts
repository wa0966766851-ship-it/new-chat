/**
 * 重複結算分流（2026-12-05 第二版）：次數無上限、成本固定。
 * 連續 3 次結算值相同＝穩態，剩下的份數合併成一次 k 倍（傷害帶 hits、恢復 ×k）；效果落地與反應不再倍乘。
 */
import assert from 'node:assert/strict';
import { repeatSettle, repeatHits, withRepeatHits, suspendRepeatHits, scaleEffectForRepeat, effectHits, STEADY } from '../src/battle/repeatSettlement';
// 一、天量次數：只呼叫 STEADY+1 次，合併那次看到剩餘份數
{
  const seen: number[] = []; const t0 = performance.now();
  const r = repeatSettle(1e12, () => { seen.push(repeatHits()); return 7; });
  assert.ok(performance.now() - t0 < 50, '一兆次不卡');
  assert.equal(r.ran, STEADY + 1); assert.equal(r.copies, 1e12); assert.deepEqual(seen, [1, 1, 1, 1e12 - STEADY]);
  assert.equal(r.total, 7 * 1e12);
}
// 二、結算值變動（隨機／逐次遞減）不合併；merge:false 一律逐次
{
  let i = 0; const r = repeatSettle(50, () => (i++ % 2) + 1); assert.equal(r.ran, 50, '交替值不是穩態');
  let hp = 100; const r2 = repeatSettle(10, () => { hp -= 5; return 5; }, { merge: false }); assert.equal(r2.ran, 10); assert.equal(hp, 50);
}
// 三、倍乘範圍：只作用在 step 自己推入的效果；效果結算期間（suspend）為 1；巢狀相乘
{
  withRepeatHits(5, () => { assert.equal(repeatHits(), 5); suspendRepeatHits(() => assert.equal(repeatHits(), 1)); withRepeatHits(3, () => assert.equal(repeatHits(), 15)); });
  suspendRepeatHits(() => withRepeatHits(7, () => assert.equal(repeatHits(), 7, '效果結算中的反應自己合併照常倍乘')));
  assert.equal(repeatHits(), 1);
  const dmg = scaleEffectForRepeat({ type: 'damage', data: { amount: 40, hits: 2 } }, 5); assert.equal(dmg.data.amount, 40, '單次值不變'); assert.equal(effectHits(dmg.data), 10);
  assert.equal(scaleEffectForRepeat({ type: 'heal', data: { amount: 33 } }, 4).data.amount, 132);
  assert.equal(scaleEffectForRepeat({ type: 'adjust_hp', data: { amount: -3 } }, 4).data.amount, -12);
  const log = { type: 'log', data: { text: 'x' } }; assert.equal(scaleEffectForRepeat(log, 9), log);
  assert.equal(effectHits({}), 1); assert.equal(effectHits({ hits: 0 }), 1);
}
// 四、合併後目標陣亡、剩餘不再呼叫；陣亡前的穩態照常合併
{
  let hp = 1e9, calls = 0;
  const r = repeatSettle(1e15, () => { calls++; hp = Math.max(0, hp - 10 * repeatHits()); return 10; }, { alive: () => hp > 0, signature: () => String(hp) });
  assert.equal(hp, 0); assert.equal(calls, STEADY + 1); assert.equal(r.ran, STEADY + 1);
}
console.log('重複結算分流：無上限次數固定成本、變動值不合併、倍乘範圍正確通過');
