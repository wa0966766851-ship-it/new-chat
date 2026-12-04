import { addDamageReduction } from '../battle/damageReduction';
import { canonicalStatusName } from './statusIdentity';
import { StatusRegistry } from './statusRegistry';
import { changePp } from './newElfOperations';
import { EffectTiming, type BattleEventContext } from './types';

type Handler = (ctx: BattleEventContext, event: EffectTiming, extra: any, param: number) => void;
/** RegistryState 是個體銀行，換人後保留，重開戰鬥重置；先記使用再派發，阻斷反彈遞迴。 */
function spend(ctx: BattleEventContext, id: string): boolean {
  const key = `relicOnce:${id}`;
  if (ctx.getPlayerState(key)) return false;
  ctx.setPlayerState(key, true);
  return true;
}
export const TacticalRelicRegistry: Record<string, Handler> = {
  pandora_box: (ctx, event) => {
    if (event !== EffectTiming.ROUND_START || ctx.self.currentHp <= 0 || !spend(ctx, 'pandora_box')) return;
    const rules = (ctx.self as any).stageViewRules || {};
    ctx.updateAnyElf(ctx.actor, String(ctx.self.battleId || ctx.self.id), {
      stageViewRules: { ...rules, selfDownAsUpMult: Math.max(2, Number(rules.selfDownAsUpMult) || 0) },
    } as any);
    ctx.setMark({ id: 'relic_inverse_calamity', name: '逆災', displayChar: '逆', count: 1,
      description: '本場自身能力下降在計算能力值時視為2倍同等級提升（提升視圖仍以+6為上限）；仍算能力下降。',
      source: '逆災魔盒', scope: 'elf', ownerBattleId: String(ctx.self.battleId || ctx.self.id),
      persistsOffField: true, clearable: false, polarity: 'positive' });
    const changes = { atk: -1, def: -1, spatk: -1, spdef: -1, speed: -1, accuracy: -1 };
    ctx.applyStatChange(ctx.actor, changes);
    ctx.applyStatChange(ctx.targetSide, changes);
    ctx.addLog('📦 【逆災魔盒】：雙方全屬性−1，自身開啟逆災，能力下降改以雙倍提升視圖計算。', 'effect');
  },
  breach_compass: (ctx, event, extra) => {
    const comp = extra?.damageComp;
    if (event !== EffectTiming.BEFORE_DAMAGE || !comp?.isIncoming || comp.damageCategory !== 'skill_attack' || ctx.self.currentHp <= 0) return;
    if (!spend(ctx, 'breach_compass')) return;
    if (ctx.clearTurnEffectsOf(ctx.actor, undefined, 'negative')) {
      addDamageReduction(comp, .5);
      ctx.addLog('🧭 【破陣羅盤】：清除自身負面回合類效果，本次攻擊傷害減半。', 'effect');
    }
  },
  dawn_mantle: (ctx, event, extra) => {
    if (event !== EffectTiming.BEFORE_STATUS_APPLY || !extra?.status || extra.prevented || ctx.self.currentHp <= 0) return;
    const status = canonicalStatusName(extra.status);
    const def = StatusRegistry[status];
    if (!def || def.categories?.includes('BOSS_ONLY') || !spend(ctx, 'dawn_mantle')) return;
    extra.prevented = true;
    extra.immunized = true;
    changePp(ctx, ctx.actor, ctx.self, skill => Math.max(0, skill.pp - 1));
    const reflected = ctx.applyStatusWithImmunityCheck(ctx.targetSide, status, extra.duration ?? 1);
    if (reflected?.success) ctx.emitElfEvent?.(ctx.actor, ctx.self, EffectTiming.STATUS_REFLECTED, {
      status, sourceSide:ctx.actor, targetSide:ctx.targetSide, targetBattleId:ctx.target.battleId || ctx.target.id,
    });
    ctx.addLog(`🪽 【破曉羽衣】：抵擋並反彈${status}，自身所有技能各消耗1 PP。`, 'effect');
  },
};
