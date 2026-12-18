// heal_overflow_damage（X-174）語義驗收：
// 1) 代號與合約；2) 讀 heal 寫入的 st.lastHealOverflow × ratio 造成真傷；
// 3) 固定/百分比類型；4) 無溢出不造成傷害；5) W5 條目已接此 op。
import assert from 'node:assert/strict';
import { opCode } from '../src/data/opCatalog';
import { sequenceIssue } from '../src/effects/sequenceContract';
import { WEIERSHI_SOUL_KIT, WEIERSHI_NEEDS_NEW_BLOCKS } from '../src/data/weiershiKits';

assert.equal(opCode('heal_overflow_damage', 'action'), 'X-174');
// 合約：有效
const okIssue = sequenceIssue({ raw: '溢出', trig: 'use', parsed: true, body: [{ acts: [{ op: 'heal_overflow_damage', p: { ratio: 0.26, type: '真實' } }] }] } as any);
assert.equal(okIssue, null, '合法合約需通過');
const badIssue = sequenceIssue({ raw: '溢出', trig: 'use', parsed: true, body: [{ acts: [{ op: 'heal_overflow_damage', p: { ratio: -1 } }] }] } as any);
assert.ok(badIssue, '負比例需被擋');

// W5 條目已接 X-174，NEEDS 標明已解決
const w5 = WEIERSHI_SOUL_KIT.filter((e: any) => JSON.stringify(e).includes('heal_overflow_damage'));
assert.equal(w5.length, 1, 'W5 魂印條目接 heal_overflow_damage');
assert.ok(WEIERSHI_NEEDS_NEW_BLOCKS.some((s: string) => s.includes('已解決') && s.includes('heal_overflow_damage')), 'NEEDS 標明已解決');

// 直接驗證 op 行為（從 runtime OPS 取，stub ctx）
const { OPS } = await import('../src/blocks/runtime');
const op = (OPS as any).heal_overflow_damage;
assert.ok(typeof op === 'function', 'OPS 需含 heal_overflow_damage');
function ctxWith() {
  const damages: any[] = [];
  return {
    ctx: {
      targetSide: 'p2', actor: 'p1',
      applyTrueDamage: (_s: string, n: number) => { damages.push(['真實', n]); return n; },
      applyPinkDamage: (_s: string, n: number, _a: any, _b: any, _c: any, kind: string) => { damages.push([kind, n]); return n; },
      addLog: () => {},
    } as any, damages,
  };
}
{
  const { ctx, damages } = ctxWith();
  const st: any = { lastHealOverflow: 1000, lastAmount: 0 };
  assert.equal(op(ctx, { ratio: 0.26, type: '真實' }, st), true);
  assert.deepEqual(damages[0], ['真實', 260], '溢出 1000 ×26% = 260 真傷');
}
{
  const { ctx, damages } = ctxWith();
  const st: any = { lastHealOverflow: 0 };
  assert.equal(op(ctx, { ratio: 0.26, type: '真實' }, st), false, '無溢出不造成傷害');
  assert.equal(damages.length, 0);
}
{
  const { ctx, damages } = ctxWith();
  const st: any = { lastHealOverflow: 500 };
  op(ctx, { ratio: 0.5, type: '固定' }, st);
  assert.deepEqual(damages[0], ['fixed', 250], '固定類型');
}

console.log('heal_overflow_damage 驗收：代號/合約/W5接入/溢出換算/無溢出/類型，全數通過');
