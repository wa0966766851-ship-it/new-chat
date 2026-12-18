import type { Elf, Skill } from '../types';
import type { BattleEventContext } from './types';
import { abilityKeys, clearStatuses } from './semanticOperations';
import { getMaxPp, getStatuses, clampSkillPp } from '../utils/battleHelpers';
import { activeConstraints } from '../battle/timedConstraints';
import { settlePpChanges, withPp } from '../battle/ppTransitions';
import { isAliveBySurvivalRule } from '../battle/survivalRules';
import type { Timer } from '../battle/timers';
import { makeEffectPresentation } from '../battle/effectPresentation';
import { EffectTiming } from './types';
import type { PpTransitionReason } from '../battle/ppTransitions';
import { markAppliesToElf } from '../battle/marks';

export type Side = 'p1' | 'p2';
export const identity = (elf: Pick<Elf, 'id' | 'battleId'>): string => elf.battleId || elf.id;
export const alive = (elf: Elf): boolean => !elf.isVanished &&
  (isAliveBySurvivalRule(elf.currentHp, elf.survivalRule) || (elf.deathImmunity?.deathImmuneTurns || 0) > 0);
export const active = (ctx: BattleEventContext, side: Side): Elf => side === 'p1' ? ctx.activeP1 : ctx.activeP2;
export const hasStatus = (elf: Elf): boolean => Object.keys(getStatuses(elf)).length > 0;
export const boosted = (elf: Elf): boolean => abilityKeys.some(k => (elf.statStages?.[k] || 0) > 0);
export const weakened = (elf: Elf): boolean => abilityKeys.some(k => (elf.statStages?.[k] || 0) < 0);
export const allStages = (n: number): Record<string, number> => Object.fromEntries(abilityKeys.map(k => [k, n]));
export const STAR_STATUSES = ['星賜', '星哲', '星贖', '星佑', '星護'] as const;

export function clearStages(ctx: BattleEventContext, side: Side, positive: boolean): boolean {
  const elf = active(ctx, side), before = { ...elf.statStages };
  const stages = { ...before };
  for (const k of abilityKeys) if ((stages[k] || 0) * (positive ? 1 : -1) > 0) stages[k] = 0;
  ctx.updateElf(side, { statStages: stages as Elf['statStages'] });
  return abilityKeys.some(k => (before[k] || 0) !== (active(ctx, side).statStages?.[k] || 0));
}

export function purge(ctx: BattleEventContext, side: Side): boolean {
  const elf = active(ctx, side), had = hasStatus(elf);
  clearStatuses(ctx, side, elf, () => true);
  return had && !hasStatus(active(ctx, side));
}

export function timersFor(ctx: BattleEventContext, side: Side): Timer[] {
  return (side === 'p1' ? ctx.p1Timers : ctx.p2Timers) || [];
}
export function constraint(ctx: BattleEventContext, side: Side, key: string): any {
  return activeConstraints(timersFor(ctx, side), active(ctx, side)).find(p => p[key] !== undefined)?.[key];
}

export function timed(ctx: BattleEventContext, side: Side, id: string, rounds: number,
    payload: Timer['payload'], next = false, source: 'skill' | 'soulmark' = 'skill', missed = true, kind?:'turn_effect'|'round_counter', label?: string): void {
    const presentation = makeEffectPresentation(payload, source === 'skill' ? ctx.skill?.name || ctx.self.soulMark?.name || ctx.self.name : ctx.self.soulMark?.name || ctx.self.name, label);
  ctx.addTimerTo(side, { id, name: presentation.label, presentation, description: presentation.description, remaining: rounds, tickAt: 'round_end',
    kind: kind??(source === 'skill' ? 'turn_effect' : 'round_counter'), source, scope: 'elf',
    persistsOffField: false, pendingActivation: next, payload }, ctx.goesFirst === false && missed);
}
export function uses(ctx: BattleEventContext, side: Side, id: string, count: number, payload: Timer['payload'],
  preserve = false, label?: string): void {
  const presentation = makeEffectPresentation(payload, ctx.skill?.name || ctx.self.soulMark?.name || ctx.self.name, label);
  ctx.addTimerTo(side, { id, name: presentation.label, presentation, description: presentation.description, remaining: count, tickAt: 'never',
    kind: 'use_counter', source: 'skill', scope: 'elf', persistsOffField: preserve, payload }, false);
}

/** 欄位按slot改PP；同名技能不可互相覆寫。削PP也必須通過星護耗盡處理。 */
export function changePp(ctx: BattleEventContext, side: Side, elf: Elf,
  change: (skill: Skill, index: number) => number, recovery = false, reason: PpTransitionReason = recovery ? 'restore' : 'drain'): { removed: number; restored: number; emptied: number[] } {
  const current = ctx.getFullTeam(side).find(e => identity(e) === identity(elf)) || elf;
  const beforePp=current.skills.map(s=>s.pp);
  const reductions = activeConstraints(timersFor(ctx, side), current).reduce((n, p) => n + (p.ppRecoveryReductionPercent || 0), 0);
  const activeSideMarks = (ctx.getMarks?.(side) || []).filter(m => markAppliesToElf(m, current) && m.count > 0);
  const clearFloor = reason === 'clear'
    ? Math.max(
        activeConstraints(timersFor(ctx, side), current).reduce((n, p) => Math.max(n, Number(p.ppClearFloor) || 0), 0),
        activeSideMarks.reduce((n, m) => Math.max(n, Number(m.effects?.ppClearFloor) || 0), 0),
      )
    : 0;
  const preservedFromClear = new Set<'屬性' | '攻擊'>();
  let removed = 0;
  const skills = current.skills.map((skill, i) => {
    let pp = change(skill, i);
    if (clearFloor > 0 && skill.pp > 0 && pp < clearFloor) {
      pp = Math.min(skill.pp, clearFloor);
      preservedFromClear.add(skill.category === '屬性' ? '屬性' : '攻擊');
    }
    if (recovery && pp > skill.pp) pp = clampSkillPp(skill, skill.pp + Math.floor((pp - skill.pp) * Math.max(0, 1 - reductions)), current);
    removed += Math.max(0, skill.pp - pp);
    return withPp(skill, pp);
  });
  const result = settlePpChanges(current, skills);
  const consumedSlots = current.skills.flatMap((s, i) => skills[i].pp < s.pp ? [i] : []);
  const changed = current.skills.some((s, i) => s.pp !== result.patch.skills?.[i]?.pp) || removed > 0;
  ctx.updateAnyElf(side, identity(current), result.patch);
  if (preservedFromClear.size > 0) {
    const followupMark = activeSideMarks.find(m => m.effects?.ppClearFollowup);
    if (followupMark) {
      const oppSide: Side = side === 'p1' ? 'p2' : 'p1';
      const kind = preservedFromClear.size > 1 ? 'all' : ([...preservedFromClear][0] || 'all');
      const label = kind === 'all' ? '所有' : kind;
      ctx.addTimerTo(oppSide, {
        id: `pp_clear_followup:${identity(current)}:${followupMark.id}`,
        name: `${followupMark.name}反制`,
        kind: 'turn_effect',
        source: 'soulmark',
        remaining: 1,
        pendingActivation: true,
        tickAt: 'round_end',
        scope: 'elf',
        stackRule: 'refresh',
        description: `下回合${label}技能無效且 PP 消耗翻倍`,
        payload: {
          block: {
            invalid: kind,
            kind,
            ppMult: 2,
            src: followupMark.name,
            onInvalidSubtractMark: { side, ownerBattleId: identity(current), id: followupMark.id, amount: 1 },
          },
        },
      }, false);
      ctx.addLog?.(`🛡️ 【${followupMark.name}】：保留【${current.name}】技能至少 ${clearFloor} 點 PP，對手下回合${label}技能無效且 PP 消耗翻倍！`, 'effect');
    }
  }
  const settled=ctx.getFullTeam(side).find(e=>identity(e)===identity(current))||current;
  const restored=beforePp.reduce((n,pp,i)=>n+Math.max(0,(settled.skills[i]?.pp??pp)-pp),0);
  if (changed) ctx.emitElfEvent?.(side, current, EffectTiming.PP_CHANGED, { reason, emptied: result.emptied, removed, consumedSlots, changed: true, sourceSide: ctx.actor });
  const after = ctx.getFullTeam(side).find(e => identity(e) === identity(current)) || current;
  return { removed, restored, emptied: result.emptied.filter(i => (after.skills?.[i]?.pp || 0) <= 0) };
}
export function restorePp(ctx: BattleEventContext, side: Side, elf: Elf, amount = Infinity): void {
  changePp(ctx, side, elf, skill => Math.min(getMaxPp(skill, elf), skill.pp + amount), true);
}
export const lostPp = (elf: Elf): number => elf.skills.reduce((n, skill) => n + Math.max(0, getMaxPp(skill, elf) - skill.pp), 0);
export const nonFullPp = (elf: Elf): number => elf.skills.filter(skill => skill.pp < getMaxPp(skill, elf)).length;

/** 固定／比例吸取讀傷害結算值恢復；失敗條件才讀hpLost。 */
export function drain(ctx: BattleEventContext, amount: number, type: 'fixed' | 'percent' | 'true',
  onResult?: (hpLost: number, healed: number) => void): void {
  const targetId = identity(ctx.target);
  const sourceId = identity(ctx.self);
  const finish = (receipt: import('../battle/settlementReceipt').SettlementReceipt) => {
    if (receipt.targetBattleId !== targetId) return;
    const opts = { onSettled: (heal: import('../battle/settlementReceipt').SettlementReceipt) => onResult?.(receipt.hpLost, heal.hpGained) };
    if (ctx.applyHealToElf) ctx.applyHealToElf(ctx.actor, sourceId, receipt.settledAmount, opts);
    else ctx.applyHeal(ctx.actor, receipt.settledAmount, opts);
  };
  if (type === 'true') ctx.applyTrueDamage(ctx.targetSide, Math.floor(amount), undefined, undefined, undefined, { onSettled: finish });
  else ctx.applyPinkDamage(ctx.targetSide, Math.floor(amount), undefined, undefined, undefined, type, { onSettled: finish,...(type==='percent'&&ctx.target.maxHp>0?{percentBasis:{base:ctx.target.maxHp,ratio:amount/ctx.target.maxHp}}:{}) });
}
