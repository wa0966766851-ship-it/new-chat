import { attackKinds, type AttackKind } from '../../effects/combatUtilityContract';
import type { BattleEventContext } from '../../effects/types';
import type { Elf } from '../../types';

type PhaseUse = { round: number; mask: number };
type AttackSnapshot = { battleId: string; sum: number };
type DualAttackView = AttackSnapshot & { actionId: number; mult: number };
const PHASE_USE_KEY = 'teamPhaseAttackUse';
const ATTACK_SNAPSHOT_KEY = 'dualAttackStartSnapshot';
export const DUAL_ATTACK_VIEW_KEY = 'dualAttackFormulaThisAction';
const identity = (elf: Pick<Elf,'id'|'battleId'>) => elf.battleId || elf.id;

/** Record actual usage before hit calculation; selection and blocked action never call this. */
export function recordPhaseAttackUse(actorCtx: BattleEventContext, category: unknown): void {
  const idx = attackKinds.indexOf(category as AttackKind);
  const round = actorCtx.roundNumber;
  if (idx < 0 || round === undefined) return;
  const prev = actorCtx.getPlayerState(PHASE_USE_KEY) as PhaseUse | undefined;
  const mask = (prev?.round === round ? prev.mask : 0) | (1 << idx);
  if (prev?.round !== round || prev.mask !== mask) actorCtx.setPlayerState(PHASE_USE_KEY, { round, mask });
}
export function combatStatEvalCond(ctx: BattleEventContext, c: {c:string;p?:Record<string,unknown>}): boolean | undefined {
  if (c.c !== 'phase_attack_used') return undefined;
  const idx = attackKinds.indexOf(c.p?.kind as AttackKind);
  return idx >= 0 && ctx.roundNumber !== undefined && [ctx.getPlayerState(PHASE_USE_KEY),ctx.getOpponentState(PHASE_USE_KEY)].some(
    (record: PhaseUse | undefined) => record?.round === ctx.roundNumber && Boolean(record.mask & (1 << idx)));
}

export function combatStatOperations() {
  return {
    dual_attack_snapshot(ctx: BattleEventContext): boolean {
      const { atk, spatk } = ctx.self.calculatedStats;
      const sum = atk + spatk;
      if (!(Number.isFinite(sum) && sum > 0)) return false;
      ctx.setPlayerState(ATTACK_SNAPSHOT_KEY, { battleId: identity(ctx.self), sum } satisfies AttackSnapshot);
      return true;
    },
    dual_attack_formula(ctx: BattleEventContext, p: {mult:number}): boolean {
      const start = ctx.getPlayerState(ATTACK_SNAPSHOT_KEY) as AttackSnapshot | undefined;
      if (ctx.actionId === undefined || !start || start.battleId !== identity(ctx.self)) return false;
      ctx.setPlayerState(DUAL_ATTACK_VIEW_KEY, { ...start, actionId: ctx.actionId, mult: p.mult } satisfies DualAttackView);
      return true;
    },
    shield_per_positive_stage(ctx: BattleEventContext, p: {flat:number}): boolean {
      const elf = ctx.getFullTeam(ctx.actor)?.find(e => identity(e) === identity(ctx.self)) ?? ctx.self;
      const stages = Object.values(elf.statStages ?? {}).filter(v => v > 0).length;
      if (stages === 0) return false;
      ctx.applyShield(ctx.actor, stages * p.flat);
      return true;
    },
  };
}

/** Applies only to this owner's stamped action; no stale state leaks across turns, actions or switching. */
export function readDualAttackFormula(
  registry: Record<string, unknown> | undefined,
  elf: Pick<Elf,'id'|'battleId'>,
  actionId: number | undefined,
  physicalAttack: number,
  specialAttack: number,
): number | undefined {
  const formula = registry?.[DUAL_ATTACK_VIEW_KEY] as DualAttackView | undefined;
  if (actionId === undefined || formula?.actionId !== actionId || formula.battleId !== identity(elf)) return undefined;
  if (![physicalAttack,specialAttack,formula.sum,formula.mult].every(Number.isFinite)) return undefined;
  return Math.max(formula.sum, physicalAttack + specialAttack) * formula.mult;
}

export { COMBAT_STAT_ACTION_FIELDS,COMBAT_STAT_CONDITION_FIELDS,combatStatActionIssue,combatStatConditionIssue } from '../../effects/combatUtilityContract';
