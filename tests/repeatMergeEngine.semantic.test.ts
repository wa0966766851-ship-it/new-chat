/**
 * 重複結算分流（真實引擎）：合併那一次推入的傷害以 hits 落地＝單次值 ×份數；
 * 在效果結算中（受擊反應）建立的合併同樣生效；次數放大到上億也不卡。
 */
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h = await createHarness();
try {
  const { repeatAgainst } = await h.server.ssrLoadModule('/src/battle/repeatSettlement.ts');
  const { EffectTiming } = await h.server.ssrLoadModule('/src/effects/types.ts');
  for (const selfSide of ['p1', 'p2'] as const) {
    let fired = false, reflected = false;
    h.S['測A'] = (ctx: any, ev: string) => {
      if (ev !== EffectTiming.ACTION_END || fired) return; fired = true;
      repeatAgainst(ctx, ctx.targetSide, 30000, () => ctx.applyTrueDamage(ctx.targetSide, 1));
    };
    h.S['測B'] = (ctx: any, ev: string, data: any) => {
      if (ev !== EffectTiming.ON_DAMAGED || reflected || data?.reaction) return; reflected = true;
      repeatAgainst(ctx, ctx.targetSide, 20000, () => ctx.applyTrueDamage(ctx.targetSide, 1));
    };
    const t0 = performance.now();
    const [r] = await h.play(selfSide, { self: h.unit('測A', 100000, [h.wait()], { speed: 200 }), opp: h.unit('測B', 100000, [h.wait()]) });
    assert.ok(fired && reflected, `${selfSide} 兩段重複結算都有觸發`);
    assert.equal(r.opp.currentHp, 70000, `${selfSide} 30000 份 1 點真實傷害合併後總量不變`);
    assert.equal(r.self.currentHp, 80000, `${selfSide} 受擊反應內的 20000 份同樣完整落地`);
    assert.ok(performance.now() - t0 < 20000);
  }
  // 次數上億：目標陣亡即止，不卡
  let fired = false;
  h.S['測A'] = (ctx: any, ev: string) => { if (ev !== EffectTiming.ACTION_END || fired) return; fired = true; repeatAgainst(ctx, ctx.targetSide, 1e12, () => ctx.applyTrueDamage(ctx.targetSide, 3)); };
  delete h.S['測B'];
  const t0 = performance.now();
  const [r] = await h.play('p1', { self: h.unit('測A', 100000, [h.wait()], { speed: 200 }), opp: h.unit('測B', 1e9, [h.wait()]) });
  assert.ok(fired); assert.equal(r.opp.currentHp, 0, '一兆份 3 點真實傷害：十億體力歸零');
  assert.ok(performance.now() - t0 < 20000, '一兆份不卡');
  console.log('重複結算分流（引擎）：合併份數完整落地、受擊反應內合併生效、一兆份不卡通過');
} finally { await h.close(); }
