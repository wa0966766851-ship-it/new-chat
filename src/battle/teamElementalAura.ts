import { teamElementalAuraIssue, tokens, type AuraConfig } from '../effects/combatUtilityContract';
import type { BattleState, EffectItem } from '../components/BattleManager';
import type { BattleEventContext, DamageComputation } from '../effects/types';
import type { Elf } from '../types';
import { isSkillDamageType, normalizeDamageType } from './damageSemantics';
import { addDamageIncrease } from './damagePipeline';
import { checkElfDead } from './elfAlive';
import type { Timer } from './timers';
import { restorePp } from '../effects/newElfOperations';

type Side = 'p1' | 'p2';

const auraKey = (id: string) => 'teamAuraChanges:' + id;
const timerId = (id: string) => 'team_elemental_aura:' + id;
const activeAuras = (timers: readonly Timer[] = []): AuraConfig[] =>
  timers.flatMap(t => t.scope === 'team' && t.remaining > 0 && !t.pendingActivation &&
    t.payload?.teamElementalAura ? [t.payload.teamElementalAura as AuraConfig] : []);
const matches = (p: AuraConfig, element: string) => tokens(element).some(e => p.elements.includes(e));
const isOutBag = (e: Elf) => e.initialBagGroup === 'standby' || e.isExtra || !!e.summonerId;
const sameElf = (a: Elf, b: Elf) => (a.battleId || a.id) === (b.battleId || b.id);

/** 獲得、每次成功刷新（同值亦算）及回合遞減各記 1 次，整場保留。 */
export function teamAuraChanges(ctx: Pick<BattleEventContext, 'getPlayerState'>, id: string): number {
  return Number(ctx.getPlayerState(auraKey(id))) || 0;
}
export function teamElementalAuraEvalCond(ctx: BattleEventContext, c: { c: string; p?: any }): boolean | undefined {
  const p = c.p || {};
  const own = p.side !== 'opp';
  if (c.c === 'team_aura_changes') {
    const n = own ? teamAuraChanges(ctx, p.id) : Number(ctx.getOpponentState(auraKey(p.id))) || 0;
    return n >= p.min && (p.max === undefined || n <= p.max);
  }
  if (c.c === 'team_aura_active') {
    const s = own ? ctx.actor : ctx.targetSide;
    const active = activeAuras(s === 'p1' ? ctx.p1Timers : ctx.p2Timers).some(aura => aura.id === p.id);
    return p.neg ? !active : active;
  }
}
export const teamElementalAuraOperations = {
  team_elemental_aura: (ctx: BattleEventContext, p: AuraConfig): boolean => {
    if (teamElementalAuraIssue(p)) return false;
    ctx.addTimerTo(ctx.actor, {
      id: timerId(p.id), name: p.name, kind: 'round_counter', tickAt: 'round_end', source: 'soulmark',
      presentation: { semanticId: timerId(p.id), label: p.name, description: p.description, iconTag: p.name, durationAsTurns: true },
      description: p.description, scope: 'team', clearable: false, remaining: p.turns,
      stackRule: 'refresh', payload: { teamElementalAura: p },
    }, false);
    ctx.setPlayerState(auraKey(p.id), teamAuraChanges(ctx,p.id)+1);
    return true;
  },
};

export function onTeamElementalAuraTick(ctx: BattleEventContext, timer: Timer): void {
  const p: AuraConfig | undefined = timer.payload?.teamElementalAura;
  if (!p || timer.scope !== 'team') return;
  ctx.setPlayerState(auraKey(p.id),teamAuraChanges(ctx,p.id)+1);
  if (p.ppPerSkill > 0 && !checkElfDead(ctx.self)) restorePp(ctx,ctx.actor,ctx.self,p.ppPerSkill);
}

export function teamRejectsMaxHpLoss(state: BattleState, source: Side, target: Side): boolean {
  return source !== target && activeAuras(state[`${target}Timers`]).some(a => a.protectMaxHp);
}
export function protectTeamMaxHpPatch(state: BattleState, source: Side, target: Side,
  elf: Elf, patch: Partial<Elf>): Partial<Elf> {
  const wanted = patch.maxHp ?? patch.calculatedStats?.hp;
  const lowering=wanted!==undefined&&wanted<elf.maxHp;
  const vanishing=patch.isVanished===true&&!elf.isVanished;
  if ((!lowering&&!vanishing) || !teamRejectsMaxHpLoss(state,source,target)) return patch;
  return { ...patch, ...(vanishing?{isVanished:elf.isVanished,currentHp:elf.currentHp}:{}), ...(patch.maxHp !== undefined ? { maxHp: elf.maxHp } : {}),
    ...(patch.calculatedStats ? { calculatedStats: { ...patch.calculatedStats, hp: elf.calculatedStats.hp } } : {}),
    // HP clamp attached to a blocked cap loss must not apply. Keep independent HP adjustments.
    ...(wanted!==undefined&&patch.currentHp === Math.min(elf.currentHp,wanted) ? { currentHp: elf.currentHp } : {}),
  };
}

const outgoing = (state: BattleState, source: Side | undefined, target: Side, element: string, sourceBattleId?: string): number => {
  if (!source || source === target || !state[source] || isOutBag(state[source]) ||
      (sourceBattleId && sourceBattleId !== (state[source].battleId || state[source].id))) return 0;
  return activeAuras(state[`${source}Timers`]).filter(a => matches(a,element)).reduce((n,a) => n+a.damageIncrease,0);
};
const incoming = (state: BattleState, side: Side, elf: Elf, element: string): AuraConfig | undefined =>
  sameElf(state[side],elf) ? activeAuras(state[`${side}Timers`]).find(a => a.convertRatio > 0 && !matches(a,element)) : undefined;

const queueRecovery = (push: (effect: EffectItem) => void, target: Side, p: AuraConfig, amount: number, elf: Elf): void => {
  const heal = Math.floor(amount*p.convertRatio);
  if (heal > 0) push({type:'heal',side:target,data:{amount:heal,targetId:elf.battleId||elf.id,label:p.name}});
};
export function applyTeamElementalAuraToSkill(state: BattleState, source: Side, target: Side,
    comp: DamageComputation, push: (effect: EffectItem) => void): void {
  const category=normalizeDamageType({damageType:comp.damageCategory});
  const element=comp.skillType;
  if (!element || !isSkillDamageType(category)) return;
  const increase=outgoing(state,source,target,element,comp.sourceBattleId);
  if (increase) addDamageIncrease(comp,increase);
  const elf=state[target], p=incoming(state,target,elf,element);
  if (!p) return;
  comp.damageConversions ??= new Map();
  comp.damageConversions.set(timerId(p.id),amount=>queueRecovery(push,target,p,amount,elf));
}
export function settleElementalEnvironmentAura(state: BattleState, source: Side | undefined, target: Side,
    elf: Elf, amount: number, element: unknown, push: (effect: EffectItem) => void, sourceBattleId?: string): number {
  if (typeof element !== 'string' || !element || !amount) return amount;
  const scaled = Math.floor(amount * (1 + outgoing(state,source,target,element,sourceBattleId)));
  const p=incoming(state,target,elf,element);
  if (!p) return scaled;
  queueRecovery(push,target,p,scaled,elf);
  return 0;
}

export { TEAM_ELEMENTAL_AURA_FIELDS,TEAM_ELEMENTAL_AURA_CONDITION_FIELDS,teamElementalAuraIssue,teamElementalAuraConditionIssue } from '../effects/combatUtilityContract';
