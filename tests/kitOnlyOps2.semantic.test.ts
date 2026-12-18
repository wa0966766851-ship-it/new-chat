// 全面 kit-only 第二批 op 語義驗收：
// 1) damage_complement_from_last（X-172）：依本次傷害反推互補傷害；
// 2) prevented_damage_to_heal（H-085）：減免收據實際擋下量轉自身回血。
import assert from 'node:assert/strict';
import { opCode } from '../src/data/opCatalog';
import { astralOperations } from '../src/effects/astralOperations';
import { astralActionIssue } from '../src/effects/astralContract';
import { combatReceiptIssue, combatReceiptOperations } from '../src/blocks/ops/combatReceipts';
import { kitEntryIssue } from '../src/effects/effectConnection';

// ── (0) 代號與合約 ────────────────────────────────────────────────────
assert.equal(opCode('damage_complement_from_last', 'action'), 'X-172');
assert.equal(opCode('prevented_damage_to_heal', 'action'), 'H-085');
assert.equal(astralActionIssue('damage_complement_from_last', { cap: 600, ratio: 1.2, type: 'true' }, 'use', false), null);
assert.ok(astralActionIssue('damage_complement_from_last', { cap: 0 }, 'use', false), '基數需正');
assert.equal(combatReceiptIssue('prevented_damage_to_heal', { ratio: 0.5, cap: 300 }, 'incoming_nontrue'), null);
assert.ok(combatReceiptIssue('prevented_damage_to_heal', { ratio: 0.5 }, 'use'), '需非真實受傷時點');
const kitEntry: any = { codeId: 'effect_sequence', node: 'on_skill_use', source: 'skill', role: 'attached', order: 0,
  customText: '反推', params: { clause: { raw: '反推', trig: 'use', parsed: true,
    body: [{ acts: [{ op: 'damage_complement_from_last', p: { cap: 600, ratio: 1.2, type: 'true' } }] }] } } };
assert.equal(kitEntryIssue(kitEntry), null, 'Kit 引用需通過完整合約');

// ── (1) damage_complement_from_last 計算 ──────────────────────────────
{
  const dealt: any[] = [];
  const ops = astralOperations({ liveElf: () => ({}), run: () => {} });
  const ctx: any = {
    targetSide: 'p2', actor: 'p1', self: { id: 'a', battleId: 'a' },
    applyTrueDamage: (_side: string, amount: number) => { dealt.push(['true', amount]); return amount; },
    applyPinkDamage: (_side: string, amount: number, _a: any, _b: any, _c: any, kind: string) => { dealt.push([kind, amount]); return amount; },
  };
  const st: any = { lastAmount: 200, last: false };
  const ok = ops.damage_complement_from_last(ctx, { cap: 600, ratio: 1.2, type: 'true' }, st);
  assert.equal(ok, true);
  assert.deepEqual(dealt[0], ['true', 480], '(600−200)×1.2 = 480 真傷');
  assert.equal(st.lastAmount, 480);
  // 本次傷害已達／超過基數 → 不造成傷害
  const st2: any = { lastAmount: 650 };
  assert.equal(ops.damage_complement_from_last(ctx, { cap: 600, ratio: 1.2, type: 'true' }, st2), false);
  // 固定傷害類型
  const st3: any = { lastAmount: 100 };
  ops.damage_complement_from_last(ctx, { cap: 300, ratio: 1, type: 'fixed' }, st3);
  assert.deepEqual(dealt[dealt.length - 1], ['fixed', 200]);
}

// ── (2) prevented_damage_to_heal 收據轉回血 ───────────────────────────
{
  // damageReductionReceipt 由 comp 還原：product=1 → beforeReduction=base=1000；
  // decreasePercent=0.6 → afterReduction=400；reduced=600。
  // 收據 settledAmount=400 → reachedHp=400 → prevented=600 → heal=min(600×0.5,400)=300。
  const healed: number[] = [];
  const ctx: any = {
    actor: 'p1', targetSide: 'p2', self: { id: 'a', battleId: 'a' },
    getPlayerState: () => undefined, setPlayerState: () => {},
    applyHeal: (_side: string, amount: number) => healed.push(amount),
  };
  const comp: any = { isIncoming: true, beforeFinalDamage: [], trackReduction: true,
    multiplierReductionProduct: 1, base: 1000, increasePercent: 0, multiplier: 1,
    decreasePercent: 0.6, floor: 0, flatReduction: 0, binaryExponent: 0 };
  const st: any = { event: { data: { damageComp: comp } } };
  const ops = combatReceiptOperations({ liveElf: () => ({}), ops: () => ({}), addTimer: () => {} });
  assert.equal(ops.prevented_damage_to_heal(ctx, { ratio: 0.5, cap: 400 }, st), true);
  for (const hook of comp.beforeFinalDamage) hook();
  comp.afterDamage({ targetBattleId: 'a', settledAmount: 400, shieldAbsorbed: 0, barrierAbsorbed: 0, resistedFatal: false, hpLost: 400 });
  assert.deepEqual(healed, [300], '實際擋下 600 ×0.5=300，低於 cap 400');
  // cap 生效：ratio=0.5 但 cap=100 → 只回 100（用獨立 ctx 避免共用 healed）
  const healed2: number[] = [];
  const ctx2: any = { ...ctx, applyHeal: (_side: string, amount: number) => healed2.push(amount) };
  const comp2: any = { isIncoming: true, beforeFinalDamage: [], trackReduction: true,
    multiplierReductionProduct: 1, base: 1000, increasePercent: 0, multiplier: 1,
    decreasePercent: 0.6, floor: 0, flatReduction: 0, binaryExponent: 0 };
  const st2: any = { event: { data: { damageComp: comp2 } } };
  ops.prevented_damage_to_heal(ctx2, { ratio: 0.5, cap: 100 }, st2);
  for (const hook of comp2.beforeFinalDamage) hook();
  comp2.afterDamage({ targetBattleId: 'a', settledAmount: 400, shieldAbsorbed: 0, barrierAbsorbed: 0, resistedFatal: false, hpLost: 400 });
  assert.deepEqual(healed2, [100], 'cap 上限生效');
}

console.log('kit-only 第二批 op 驗收：代號/合約/互補傷害/減免回血，全數通過');
