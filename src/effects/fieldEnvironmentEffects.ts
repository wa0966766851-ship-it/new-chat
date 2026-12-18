import { getTypeMatchup } from '../utils/statCalculator';
import { EffectTiming, type BattleEventContext } from './types';
import { damageTakenMultiplier, hazardsFor, lightningStrikes, powerMultiplier, shiftStatus, type FieldEnvironment } from '../battle/fieldEnvironment';
import { resolveTypeQuery } from '../utils/typeQuery';

/**
 * 場地環境的戰鬥接點（2026-12-05）：戰況帶有環境快照（state.fieldEnvironment，開戰時由場地 id 解析）時生效。
 * - 傷害：攻方技能威力倍率、受方受傷倍率，各套一次（獨立乘區）。
 * - 回合結束：環境危害必定附加（回合數依濃度）；雷暴合併為一筆 k 倍傷害。
 * - 附加異常時：環境把異常轉成強化版本（contextBuilders 在免疫判定前呼叫 shiftEnvironmentStatus）。
 */
const SKILL_DAMAGE = new Set(['skill_attack', 'skill_attribute', 'skill_extra_action']);
const OUT = Symbol('fieldEnvOut'), IN = Symbol('fieldEnvIn');
export function runFieldEnvironmentEffects(ctx: BattleEventContext, event: EffectTiming, extra?: any): void {
  const env = (ctx as any).fieldEnvironment as FieldEnvironment | undefined;
  if (!env) return;
  if (event === EffectTiming.BEFORE_DAMAGE) {
    const comp = extra?.damageComp ?? extra;
    if (!comp || typeof comp !== 'object') return;
    if (!comp.isIncoming && !comp[OUT] && SKILL_DAMAGE.has(comp.damageCategory)) { comp[OUT] = true; comp.multiplier *= powerMultiplier(env, comp.skillType); }
    if (comp.isIncoming && !comp[IN] && comp.damageCategory !== 'true') { comp[IN] = true; comp.multiplier *= damageTakenMultiplier(env, ctx.self?.type); }
    return;
  }
  if (event === EffectTiming.ROUND_END) {
    const self = ctx.self;
    if (!self || !(self.currentHp > 0)) return;
    for (const h of hazardsFor(env, self.type)) ctx.applyStatusWithImmunityCheck(ctx.actor, h.status, h.turns, false, self.battleId || self.id, {kind:'environment'});
    const k = lightningStrikes(env);
    if (k > 0) {
      const amount = Math.floor(self.maxHp / 16) * k;
      if ((resolveTypeQuery(self.type) ?? [self.type]).includes('電')) { ctx.applyHeal(ctx.actor, amount, {recoveryOrigin:{kind:'environment'}}); ctx.addLog(`⚡ 【${env.name}】雷暴 ${k} 次：【${self.name}】吸收落雷恢復 ${amount}。`, 'heal'); }
      else {
        const element = '電';
        const total = amount * getTypeMatchup(element, self.type) * damageTakenMultiplier(env, self.type);
        ctx.applyEnvironmentDamage?.(ctx.actor, total, `【${env.name}】雷暴×${k}`, element, self.battleId || self.id);
      }
    }
  }
}
/** 附加異常前（免疫判定前）：依環境轉化異常與回合數。 */
export function shiftEnvironmentStatus(env: FieldEnvironment | undefined, data: { status: string; duration: number }): string | undefined {
  if (!env) return;
  const r = shiftStatus(env, data.status, data.duration);
  if (r.status === data.status && r.turns === data.duration) return;
  data.status = r.status; data.duration = r.turns;
  return r.reason;
}
