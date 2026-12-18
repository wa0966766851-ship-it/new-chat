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
const idOf = (ctx: BattleEventContext) => String(ctx.self?.battleId || ctx.self?.id || '');
const outgoingAttack = (event: EffectTiming, extra: any) => event === EffectTiming.BEFORE_DAMAGE && extra?.damageComp && !extra.damageComp.isIncoming
  && (!extra.damageComp.damageCategory || extra.damageComp.damageCategory === 'skill_attack') ? extra.damageComp : null;
export const TacticalRelicRegistry: Record<string, Handler> = {
  // ── 2026-12-05 第二批：每隻精靈每場一次（同上 spend）；王冠為條件增傷不限次 ──
  box_key: (ctx, event, extra) => {
    const key = `relicBoxKeyHits:${idOf(ctx)}`;
    if (event === EffectTiming.BATTLE_PHASE_END && extra?.killedOpponent && ctx.self.currentHp > 0) {
      if (!spend(ctx, 'box_key')) return;
      ctx.setPlayerState(key, 2);
      ctx.addLog('🗝️ 【魔盒之匙】：下 2 次攻擊傷害 +50%！', 'effect');
      return;
    }
    const comp = outgoingAttack(event, extra), left = Number(ctx.getPlayerState(key)) || 0;
    if (comp && left > 0) { comp.increasePercent += .5; ctx.setPlayerState(key, left - 1); }
  },
  time_hourglass: (ctx, event) => {
    if (event !== EffectTiming.ROUND_END || ctx.self.currentHp <= 0 || ctx.self.currentHp >= ctx.self.maxHp / 2 || !spend(ctx, 'time_hourglass')) return;
    changePp(ctx, ctx.actor, ctx.self, skill => Math.max(skill.pp, skill.maxPp ?? skill.pp), true);
    ctx.applyHeal(ctx.actor, Math.max(1, Math.floor(ctx.self.maxHp * .3)));
    ctx.addLog('⏳ 【時空沙漏】：恢復所有技能 PP 與 30% 最大體力。', 'heal');
  },
  fairy_crown: (_ctx, event, extra, param) => { const comp = outgoingAttack(event, extra); if (comp && param > 0) comp.increasePercent += .35; },
  eternal_hourglass: (ctx, event, extra) => {
    const comp = extra?.damageComp;
    if (event !== EffectTiming.BEFORE_DAMAGE || !comp?.isIncoming || comp.damageCategory !== 'skill_attack' || ctx.self.currentHp <= 0) return;
    const estimate = (Number(comp.base) || 0) * (Number(comp.multiplier) || 1) * (1 + (Number(comp.increasePercent) || 0)) * (1 - (Number(comp.decreasePercent) || 0));
    if (!(estimate >= ctx.self.maxHp * .5) || !spend(ctx, 'eternal_hourglass')) return;
    addDamageReduction(comp, .5);
    ctx.addLog('⌛ 【永恆沙漏】：這次攻擊傷害減半！', 'effect');
  },
  sky_king_crown: (ctx, event, extra) => { const comp = outgoingAttack(event, extra); if (comp && (ctx.target as any)?.fatalResistSeal) comp.increasePercent += .4; },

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
