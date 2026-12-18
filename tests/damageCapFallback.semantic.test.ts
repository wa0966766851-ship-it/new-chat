// damage_cap_with_fallback（D-157）語義驗收：上限生效；被無視限制時改減半。
import assert from 'node:assert/strict';
import { opCode } from '../src/data/opCatalog';
import { missingHpScalingIssue } from '../src/blocks/ops/missingHpScaling';
import { WEIERSHI_SOUL_KIT } from '../src/data/weiershiKits';

assert.equal(opCode('damage_cap_with_fallback', 'action'), 'D-157');
assert.equal(missingHpScalingIssue('damage_cap_with_fallback', { cap: 260, types: ['skill'], fallbackRatio: 0.5 }, 'incoming_skill'), null);
assert.ok(missingHpScalingIssue('damage_cap_with_fallback', { cap: 260, types: ['skill'], fallbackRatio: 1 }, 'incoming_skill'), '比例需 <1');

const w4 = WEIERSHI_SOUL_KIT.filter((e: any) => JSON.stringify(e).includes('damage_cap_with_fallback'));
assert.equal(w4.length, 2, 'W4 兩條條目接 D-157');

const { OPS } = await import('../src/blocks/runtime');
const op = (OPS as any).damage_cap_with_fallback;
assert.ok(typeof op === 'function', 'OPS 需含 damage_cap_with_fallback');

// 正常：上限生效
{
  const comp: any = { isIncoming: true, damageCategory: 'skill_attack', limit: Infinity, multiplier: 1 };
  const ctx: any = { getOpponentState: () => undefined };
  const st: any = { event: { data: { damageComp: comp } } };
  assert.equal(op(ctx, { cap: 260, types: ['skill'], fallbackRatio: 0.5 }, st), true);
  assert.equal(comp.limit, 260, '上限 260 生效');
  assert.equal(comp.multiplier, 1, '未被無視時不減傷');
}
// 被無視：改減半
{
  const comp: any = { isIncoming: true, damageCategory: 'skill_attack', limit: Infinity, multiplier: 1 };
  const ctx: any = { getOpponentState: () => undefined, ignoreDamageLimitThisAction: true };
  const st: any = { event: { data: { damageComp: comp } } };
  assert.equal(op(ctx, { cap: 260, types: ['skill'], fallbackRatio: 0.5 }, st), true);
  assert.ok(Math.abs(comp.multiplier - 0.5) < 1e-9, '被無視時乘 0.5');
}
// 類型不符不生效
{
  const comp: any = { isIncoming: true, damageCategory: 'true', limit: Infinity, multiplier: 1 };
  const ctx: any = { getOpponentState: () => undefined };
  const st: any = { event: { data: { damageComp: comp } } };
  assert.equal(op(ctx, { cap: 260, types: ['skill'], fallbackRatio: 0.5 }, st), false);
}
console.log('damage_cap_with_fallback 驗收：代號/合約/W4接入/上限生效/被無視減半/類型過濾，全數通過');
