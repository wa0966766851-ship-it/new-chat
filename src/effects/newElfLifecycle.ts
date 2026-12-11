import { runWeightEffectLifecycle } from './weightEffectLifecycle';
import { recordStatusApplication, runPairedSkillFollowup } from '../blocks/ops/statusAndPairedMarks';
import {portableSkillCapabilities} from '../battle/portableSkillMarks';
import type { BattleEventContext } from './types';
import { EffectTiming } from './types';
import { active, alive, constraint, identity, timersFor, uses, changePp, restorePp, drain, timed } from './newElfOperations';
import { activeConstraints, timedInnateDisabled } from '../battle/timedConstraints';
import { getStatuses } from '../utils/battleHelpers';
import { StatusRegistry } from './statusRegistry';
import { isSkillDamageType } from '../battle/damageSemantics';
import { addDamageReduction, multiplyDamageReduction } from '../battle/damageReduction';
import { combineSettlementCallbacks } from '../battle/settlementReceipt';
import { queueActionDamageModifier } from '../battle/actionDamageModifiers';
import { endIllusion } from '../battle/illusion';
import { skillSlot } from '../battle/skillSlot';
import { bypassesAttackDefense } from '../battle/attackDefense';
import { getMaxPp } from '../utils/battleHelpers';
import { applyKitPpOperation } from './ppOperations';
import {queueHpDrain} from '../battle/hpDrain';
import {repeatAgainst} from '../battle/repeatSettlement';
import {teamForcedHitLifecycle} from '../battle/forcedHitRules';
import { sameBattleType } from '../utils/typeQuery';

/** 效果綁持有者：施加者下場後仍由受方執行，不依賴特定精靈 handler。 */
export function runNewElfLifecycle(ctx: BattleEventContext, event: EffectTiming, data?: any): void {
  teamForcedHitLifecycle(ctx,event,data);
  const onField = identity(ctx.self) === identity(active(ctx, ctx.actor));
  if(onField&&[EffectTiming.ON_SWITCH_OUT,EffectTiming.AFTER_DEFEATED].includes(event)&&(ctx.self as any).transferOnDeparture){
    ctx.setPlayerState('nextElfTransferredStates',{stages:{...ctx.self.statStages},statuses:{...getStatuses(ctx.self)},...(ctx.self as any).transferOnDeparture});
    ctx.updateElf(ctx.actor,{transferOnDeparture:undefined} as any);
  }
  if (onField) {
    runPairedSkillFollowup(ctx, event, data);
    runWeightEffectLifecycle(ctx, event, data);
  }
  if(onField&&event===EffectTiming.SKILL_SELECTED)for(const t of timersFor(ctx,ctx.actor))if(t.remaining>0&&t.payload?.consumeOnSelection&&(!t.ownerBattleId||t.ownerBattleId===identity(ctx.self)))ctx.consumeTimer(ctx.actor,t.id);
  if (event === EffectTiming.ON_SWITCH_OUT) {
    if((ctx.self as any).statusDurationLink)ctx.updateElf(ctx.actor,{statusDurationLink:undefined} as any);
    if((ctx.self as any).ppLimitIgnoredUntilSwitch)ctx.updateElf(ctx.actor,{ppLimitIgnoredUntilSwitch:false} as any);
    endIllusion(ctx); ctx.setPlayerState('fieldPpChanged', false); ctx.setPlayerState('fieldOutgoingAttackHits', 0);
    if (ctx.getPlayerState('timedInherentWasActive')) {
      ctx.updateElf(ctx.actor, { isInherentInvalid: ctx.getPlayerState('timedInherentOriginal') });
      ctx.setPlayerState('timedInherentWasActive', false);
    }
  }
  if (event === EffectTiming.ON_ENTRANCE) {
    const transfer=ctx.getPlayerState('nextElfTransferredStates');
    if(transfer){
      ctx.setPlayerState('nextElfTransferredStates',undefined);
      ctx.applyStatChange(ctx.actor,transfer.stages);
      const source=ctx.getFullTeam(transfer.sourceSide).find(e=>identity(e)===transfer.sourceBattleId);
      const frame=source&&ctx.contextForElf?.(transfer.sourceSide,source);
      for(const [name,n] of Object.entries(transfer.statuses))if((n as number)>0)(frame||ctx).applyStatusWithImmunityCheck(ctx.actor,name,n as number);
    }
    const program=ctx.getPlayerState('nextElfEntryProgram');
    if(program){
      ctx.setPlayerState('nextElfEntryProgram',undefined);
      const source=ctx.getFullTeam(program.sourceSide).find(e=>identity(e)===program.sourceBattleId);
      const frame=source&&ctx.contextForElf?.(program.sourceSide,source);
      if (frame) {
        for (const name of program.statuses) frame.applyStatusWithImmunityCheck(ctx.actor, name, program.duration);
        repeatAgainst(ctx, ctx.actor, program.drainCount ?? 1, () => queueHpDrain(frame, ctx.actor, Math.floor(ctx.self.maxHp * program.drainRatio), 'percent'));
      }
    }
    const trap=ctx.getPlayerState('nextElfBothFixed');
    if(trap){
      ctx.setPlayerState('nextElfBothFixed',undefined);
      const source=ctx.getFullTeam(trap.sourceSide).find(e=>identity(e)===trap.sourceBattleId);
      const sourceCtx=source&&ctx.contextForElf?.(trap.sourceSide,source);
      const damageCtx=sourceCtx||ctx;
      damageCtx.applyPinkDamage(ctx.actor,trap.amount,undefined,undefined,undefined,'fixed');
      damageCtx.applyPinkDamage(ctx.targetSide,trap.amount,undefined,undefined,undefined,'fixed');
    }
    ctx.setPlayerState('fieldPpChanged', false);
    ctx.setPlayerState('fieldPpSnapshot', ctx.self.skills.map(s => s.pp));
    ctx.setPlayerState('fieldDamageCounts', {});
    ctx.setPlayerState('fieldStatusCount', 0);
    ctx.setPlayerState('fieldOutgoingAttackHits', 0);
    const actionSeal = ctx.getPlayerState('nextElfActionSeal');
    if (actionSeal && actionSeal.turns > 0) {
      ctx.setPlayerState('nextElfActionSeal', undefined);
      timed(ctx, ctx.actor, `next_entry_action_seal:${identity(ctx.self)}`, actionSeal.turns, {
        ...(actionSeal.statusInflictGuardKind ? { statusInflictGuard: { kind: actionSeal.statusInflictGuardKind } } : {}),
        ...(actionSeal.nonTrueDealtZero ? { block: { dir: 'out', damageCap: 0, kind: '非真實' } } : {}),
      }, false, 'skill', false);
    }
    const nextInvalid = ctx.getPlayerState('nextElfInvalidCategory');
    if (nextInvalid) {
      ctx.setPlayerState('nextElfInvalidCategory', undefined);
      uses(ctx, ctx.actor, 'next_entry_invalid_category:' + identity(ctx.self), 1, { block: { invalid: nextInvalid } }, true, '首次使用' + nextInvalid + '技能無效');
    }
    const nextPp=ctx.getPlayerState('nextElfPpZero');
    if(nextPp){
      ctx.setPlayerState('nextElfPpZero',undefined);
      const source=ctx.getFullTeam(nextPp.sourceSide).find(e=>identity(e)===nextPp.sourceBattleId)||active(ctx,nextPp.sourceSide);
      const sourceCtx=ctx.contextForElf?.(nextPp.sourceSide,source);
      applyKitPpOperation(sourceCtx || ctx,ctx.actor,'zero');
    }
    const nextStatus = ctx.getPlayerState('nextElfStatus');
    if (nextStatus) {
      ctx.setPlayerState('nextElfStatus', undefined);
      // 下一隻的異常仍由敵方來源附加；不能以受方「自己附加」繞過其免疫／反彈。
      const sourceSide=nextStatus.sourceSide||ctx.targetSide;
      const source=ctx.getFullTeam(sourceSide).find(e=>identity(e)===nextStatus.sourceBattleId)||active(ctx,sourceSide);
      const sourceCtx=ctx.contextForElf?.(sourceSide,source);
      if(sourceCtx)sourceCtx.applyStatusWithImmunityCheck(ctx.actor,nextStatus.status,nextStatus.duration);
      else ctx.applyStatusWithImmunityCheck(ctx.actor, nextStatus.status, nextStatus.duration);
    }
    const priority = ctx.getPlayerState('nextElfAstralPriority');
    const entryPriority=ctx.getPlayerState('nextElfPriorityConstraint');
    if(entryPriority){
      ctx.setPlayerState('nextElfPriorityConstraint',undefined);
      timed(ctx,ctx.actor,'next_entry_priority',entryPriority.turns,{disablePriority:true},!!ctx.currentPhase?.startsWith('forced_switch')&&ctx.roundNumber===entryPriority.sourceRound,'skill',false);
    }
    if (priority !== undefined) {
      timed(ctx, ctx.actor, 'astral_next_entry', 2, priority === 'disabled' ? { disablePriority: true } : { block: { prio: -2 } }, false, 'skill', false);
      ctx.setPlayerState('nextElfAstralPriority', undefined);
    }
  }
  if (onField) {
    if (event === EffectTiming.ON_PP_CONSUME || event === EffectTiming.PP_CHANGED && (data?.changed || data?.removed > 0)) ctx.setPlayerState('fieldPpChanged', true);
    const before: number[] | undefined = ctx.getPlayerState('fieldPpSnapshot');
    if (before && before.some((n, i) => n !== ctx.self.skills[i]?.pp)) ctx.setPlayerState('fieldPpChanged', true);
    ctx.setPlayerState('fieldPpSnapshot', ctx.self.skills.map(s => s.pp));
  }
  const ownBlockTimers=timersFor(ctx,ctx.actor).filter(t=>t.remaining>0&&!t.pendingActivation&&(!t.ownerBattleId||t.ownerBattleId===identity(ctx.self)));
  const payloads = activeConstraints(timersFor(ctx, ctx.actor), ctx.self);
  if(onField&&event===EffectTiming.BEFORE_STATUS_APPLY&&data?.status){
    const anchor=(ctx.self as any).statusDurationLink,turns=anchor&&getStatuses(ctx.self)[anchor];
    if(turns>0&&data.status!==anchor)data.duration=turns;
  }
  if (event === EffectTiming.OPPONENT_ACTION && onField) {
    ctx.setPlayerState('blockedSkillDamageThisAction', false);
    // 記錄正式使用事件；回合末的上下文不保證仍帶著對手所選技能。
    if (data?.skill) ctx.setPlayerState('opponentSkillUsedRound', ctx.roundNumber ?? 0);
  }
  if (event === EffectTiming.ON_KILL) {
    const next = ctx.getPlayerState('nextKillStatus');
    if (next) {
      ctx.setPlayerState('nextKillStatus', undefined);
      ctx.setOpponentState('nextElfStatus', next);
    }
  }
  // invalidFollowup 由 addBlockTimer 寫入 payload.block（舊 uses() 寫 payload 頂層）——兩種都認。
  // invalidFollowup：技能無效成功後追加「同類型附加效果失效」。
  // 舊 uses() 寫在 payload 頂層；新 addBlockTimer 寫在 payload.block——兩種位置都認（DSH 20261019）。
  if (event === EffectTiming.SKILL_INVALID && !data?.isIncoming) {
    const followup = data?.consumedInvalidation?.payload?.block?.invalidFollowup
      || data?.consumedInvalidation?.payload?.invalidFollowup;
    if (followup) {
      timed(ctx, ctx.actor, 'invalid_same_category_followup', followup.rounds,
        { block: { addInvalid: followup.sameCategory ? data.skill.category : 'all' } }, true);
    }
    const sub = data?.kind === 'invalid' ? data?.consumedInvalidation?.payload?.block?.onInvalidSubtractMark : undefined;
    if (sub && sub.id && sub.amount > 0) {
      const marks = ctx.getAllMarks?.(sub.side) || ctx.getMarks?.(sub.side) || [];
      const targetMark = marks.find((m: any) => m.id === sub.id && (m.ownerBattleId || null) === (sub.ownerBattleId || null));
      if (targetMark && targetMark.count > 0) {
        const nextCount = Math.max(0, targetMark.count - sub.amount);
        if (nextCount === 0) ctx.clearMark(targetMark.id, sub.side, targetMark.ownerBattleId || null);
        else ctx.setMark({ ...targetMark, count: nextCount }, sub.side);
        ctx.addLog(`🔖 【${targetMark.name}】觸發無效效果後減少 ${targetMark.count - nextCount} 道（剩餘 ${nextCount}）。`, 'effect');
      }
    }
  }
  if ([EffectTiming.ENFORCE, EffectTiming.ROUND_START, EffectTiming.BEFORE_SKILL].includes(event) && onField) {
    const disabled = payloads.some(p => p.inherentInvalid === true);
    if (disabled && !ctx.getPlayerState('timedInherentWasActive')) {
      ctx.setPlayerState('timedInherentOriginal', ctx.self.isInherentInvalid);
      ctx.setPlayerState('timedInherentWasActive', true);
      ctx.updateElf(ctx.actor, { isInherentInvalid: true });
    } else if (!disabled && ctx.getPlayerState('timedInherentWasActive')) {
      ctx.updateElf(ctx.actor, { isInherentInvalid: ctx.getPlayerState('timedInherentOriginal') });
      ctx.setPlayerState('timedInherentWasActive', false);
    }
    if (payloads.some(p => p.preventAction)) ctx.setPlayerState('actionPreventedRound', ctx.roundNumber);
  }
  if (event === EffectTiming.BEFORE_SKILL && onField) {
    for (const p of payloads) if (p.skillUseReaction && ctx.skill) {
      const reaction = p.skillUseReaction;
      if (ctx.skill.category === '屬性') {
        timed(ctx, ctx.actor, 'attack_skill_restriction', reaction.utilityNextAttackInvalidRounds,
          { block: { dmgOutMult: 0, kind: '攻擊', addInvalid: '攻擊' } }, true);
      } else {
        const names = Object.keys(StatusRegistry).filter(name => StatusRegistry[name].categories?.some(category =>
          ['CONTROL', 'WEAKENING', 'RESTRICTIVE', 'EVOLUTIONARY'].includes(category)));
        for (const name of ctx.shuffleArray(names).slice(0, reaction.attackRandomStatuses)) ctx.applyStatusWithImmunityCheck(ctx.actor, name, 3);
      }
    }
    ctx.setPlayerState('soulSureHitThisAction', false);
    ctx.setPlayerState('sourceSkillThisAction', ctx.skill);
    ctx.setPlayerState('zeroSelectedPpAfterUse',ctx.skill&&ownBlockTimers.some(t=>{const p=t.payload?.block;return p?.ppZeroAfterUse&&(!p.notMatchingType||!sameBattleType(ctx.self.type, ctx.skill?.type));}));
    if(ctx.skill?.category!=='屬性')for(const timer of ownBlockTimers){
      const prop=timer.payload?.block?.attackProperty;
      if(!prop||timer.payload.block.startAfterActionId===ctx.actionId)continue;
      if(prop.sureHit)ctx.setPlayerState('soulSureHitThisAction',true);
      if(prop.ignoreBlocking){ctx.setPlayerState('blkIgnoreBlock',true);ctx.setPlayerState('ignoreAttackImmunityThisAction',true);}
      if(prop.type)ctx.setPlayerState('attackTypeOverride',prop.type);
      if(prop.type)ctx.setPlayerState('attackTypeOverrideUses',1);
    }
    if (ctx.skill?.category !== '屬性') for (const timer of timersFor(ctx, ctx.actor)) {
      if (timer.ownerBattleId && timer.ownerBattleId !== identity(ctx.self) || timer.pendingActivation || timer.remaining <= 0) continue;
      if (timer.payload?.nextAttackSkillBoost) {
        queueActionDamageModifier(ctx, timer.payload.nextAttackSkillBoost, '技能');
        ctx.consumeTimer(ctx.actor, timer.id);
      }
      const modifier=timer.payload?.nextAttackDamageModifier;
      if(modifier){
        queueActionDamageModifier(ctx,modifier.multiplier,modifier.kind);
        ctx.consumeTimer(ctx.actor,timer.id);
      }
    }
  }
  if (event === ('SELF_STATUS_APPLIED' as EffectTiming)) {
    if (onField) {
      recordStatusApplication(ctx);
      ctx.setPlayerState('fieldStatusCount', (ctx.getPlayerState('fieldStatusCount') || 0) + 1);
    }
    if (getStatuses(ctx.self)['平靜']) {
      const clone = { ...ctx.self, effects: (ctx.self.effects || []).filter(e => e.name !== '狂暴'),
        battleStatuses: { ...getStatuses(ctx.self) } };
      delete clone.battleStatuses['狂暴'];
      if (clone.battleStatus === '狂暴') { clone.battleStatus = 'normal'; clone.battleStatusDuration = 0; }
      ctx.updateElf(ctx.actor, clone);
    }
  }
  if (event === EffectTiming.AFTER_DAMAGE && data?.isIncoming) {
    const category = data.damageType, receipt = data.receipt;
    const settled = receipt?.settledAmount ?? data.damage ?? 0;
    if (settled > 0) {
      const key = isSkillDamageType(category) ? 'skill' : category;
      for (const name of onField ? ['battleDamageCounts', 'fieldDamageCounts'] : ['battleDamageCounts']) {
        const counts = ctx.getPlayerState(name) || {};
        ctx.setPlayerState(name, { ...counts, [key]: (counts[key] || 0) + 1 });
      }
    }
    for (const p of payloads) {
      if (p.reflectSkillQuarter && isSkillDamageType(category) && settled > 0 && !data.reaction) {
        const recipient = ctx.getFullTeam(p.reflectToSide).find(e => identity(e) === p.reflectToId);
        if (recipient) ctx.applyDamageToElf?.(p.reflectToSide, p.reflectToId, Math.max(0, Math.min(recipient.maxHp - 1, Math.floor(settled / 4))), 'fixed', { reaction: true });
      }
      if (p.sleepOnFixed && category === 'fixed' && settled > 0) {
        ctx.setPlayerState('fixedReceivedThisRound', true);
        ctx.applyStatusWithImmunityCheck(ctx.targetSide, 'sleep', 3);
      }
      if (p.damageStatusReaction && settled > 0) {
        const status = category === 'true' ? '詛咒' : '害怕';
        if (!ctx.applyStatusWithImmunityCheck(ctx.targetSide, status, 3).success) ctx.clearTurnEffectsOf(ctx.targetSide);
      }
    }
  }
  if (event === EffectTiming.BEFORE_DAMAGE) {
    const comp = data?.damageComp || data;
    if (!comp) return;
    if (comp.isIncoming && comp.damageCategory === 'skill_attack' && comp.skillCategory === '物理') {
      for (const timer of timersFor(ctx, ctx.actor)) {
        if (timer.remaining <= 0 || timer.pendingActivation || (timer.ownerBattleId && timer.ownerBattleId !== identity(ctx.self))) continue;
        if (timer.payload?.incomingPhysicalSkillMultiplier) {
          const factor=timer.payload.incomingPhysicalSkillMultiplier;
          if(factor<1)multiplyDamageReduction(comp,factor);else comp.multiplier*=factor;
          if (timer.kind === 'use_counter') ctx.consumeTimer?.(ctx.actor, timer.id);
        }
      }
    }
    if (comp.isIncoming) for (const p of payloads) {
      if (p.blockSkillDamage && isSkillDamageType(comp.damageCategory) && !bypassesAttackDefense(comp, 'block')) {
        if (comp.multiplier > 0 && comp.base > 0) ctx.setPlayerState('blockedSkillDamageThisAction', true);
        comp.multiplier = 0;
      }
      if (p.halveNonTrue && comp.damageCategory !== 'true') addDamageReduction(comp, .5);
      if (p.halveReflectSkill && isSkillDamageType(comp.damageCategory)) {
        let raw = 0;
        // 在其他普通修正完成後、此來源減半前取值；不能快照未套增傷的基礎值。
        (comp.beforeFinalDamage ||= []).push(() => {
          raw = Math.max(0, Math.floor(comp.base * (1 + comp.increasePercent) * Math.max(0, 1 - comp.decreasePercent) * comp.multiplier - (comp.flatReduction || 0)));
          addDamageReduction(comp, .5);
        });
        comp.afterDamage = combineSettlementCallbacks(comp.afterDamage, () => ctx.applyTrueDamage(ctx.targetSide, raw));
      }
    }
    if (comp.isIncoming && comp.damageCategory === 'skill_attack') {
      const halves = constraint(ctx, ctx.actor, 'nextAttackHalves');
      if (halves) { for (let i = 0; i < halves; i++) addDamageReduction(comp, .5); ctx.consumeTimer(ctx.actor, 'mogos_next_halves'); }
    }
    if (!comp.isIncoming) {
      if (comp.damageCategory !== 'true') for (const p of payloads) if (p.nonTrueOutputLimit) comp.outgoingLimit = Math.min(comp.outgoingLimit ?? Infinity, p.nonTrueOutputLimit);
      if (comp.damageCategory === 'skill_attack' && ctx.skill?.name === '王·墮落絕語') comp.afterDamage = combineSettlementCallbacks(comp.afterDamage, r => {
        ctx.applyHeal(ctx.actor, r.settledAmount);
        if (ctx.getPlayerState('mogosPercentOnAttackThisAction')) ctx.applyPinkDamage(ctx.targetSide, r.settledAmount, undefined, undefined, undefined, 'percent');
      });
    }
  }
  if (onField && event === EffectTiming.ON_SKILL_HIT && data?.skill?.category !== '屬性' && (data?.settledDamage ?? data?.damage ?? 0) > 0) {
    ctx.setPlayerState('fieldOutgoingAttackHits', (Number(ctx.getPlayerState('fieldOutgoingAttackHits')) || 0) + 1);
  }
  if (event === EffectTiming.ON_SKILL_HIT && ctx.skill?.category !== '屬性') for (const p of payloads) if (p.attackAdditionalTruePercent) ctx.applyTrueDamage(ctx.targetSide, Math.floor(ctx.target.maxHp * p.attackAdditionalTruePercent));
  if ([EffectTiming.AFTER_ACTION, EffectTiming.ACTION_FAILED].includes(event) && onField) {
    if(ctx.skill?.category!=='屬性')for(const timer of ownBlockTimers)if(timer.payload?.block?.attackProperty&&timer.payload.block.startAfterActionId!==ctx.actionId)ctx.consumeTimer(ctx.actor,timer.id);
    if(ctx.getPlayerState('zeroSelectedPpAfterUse')){const e=active(ctx,ctx.actor),slot=skillSlot(e,ctx.getPlayerState('sourceSkillThisAction')||ctx.skill);changePp(ctx,ctx.actor,e,(s,i)=>i===slot?0:s.pp);ctx.setPlayerState('zeroSelectedPpAfterUse',false);}
    for (const p of payloads) {
      if (p.afterUseDrainRatio) {
        const spec = p.afterUseDrainRatio;
        drain(ctx, ctx.target.maxHp * spec.ratio * (spec.doubleBelowHalf && ctx.self.currentHp < ctx.self.maxHp / 2 ? 2 : 1), 'percent');
      }
      if (p.afterUseDamage) {
        const spec = p.afterUseDamage;
        ctx.applyPinkDamage(ctx.targetSide, spec.amount, undefined, undefined, undefined, spec.type, { onSettled: r => {
          if (spec.trueIfNoLoss && r.hpLost === 0) ctx.applyTrueDamage(ctx.targetSide, spec.trueIfNoLoss);
        } });
      }
      if (p.afterUseHealEqualPercent) {
        const requested = Math.floor(ctx.self.maxHp * p.afterUseHealEqualPercent);
        ctx.applyHeal(ctx.actor, requested);
        ctx.applyPinkDamage(ctx.targetSide, requested, undefined, undefined, undefined, 'percent');
      }
      if (p.afterUseDrain) {
        const spec = p.afterUseDrain;
        drain(ctx, spec.amount * (spec.doubleLower && ctx.self.currentHp < ctx.target.currentHp ? 2 : 1), 'fixed', lost => {
          if (spec.trueIfNoLoss && lost === 0) ctx.applyTrueDamage(ctx.targetSide, spec.amount);
        });
      }
      if (p.afterUsePercent) {
        const n = Math.floor((ctx.self.calculatedStats.spatk + ctx.self.calculatedStats.speed) * .4);
        ctx.applyPinkDamage(ctx.targetSide, n, undefined, undefined, undefined, 'percent', { onSettled: r => {
          if (r.hpLost === 0) ctx.applyTrueDamage(ctx.targetSide, 300);
        } });
      }
    }
    for (const name of Object.keys(getStatuses(ctx.target))) if (StatusRegistry[name]?.mechanics?.some(m => m.params?.sureHitPPToOne)) {
      if (data?.skill?.isSureHit && !ctx.self.isInherentInvalid) {
        const source = ctx.getPlayerState('sourceSkillThisAction') || data.skill;
        const slot = skillSlot(ctx.self, source);
        changePp(ctx, ctx.actor, ctx.self, (s, i) => i === slot ? 1 : s.pp);
      }
    }
  }
  if (event === EffectTiming.ROUND_END && onField && alive(ctx.self)) {
    for (const p of payloads) {
      if (p.roundHealEqualPercent) {
        const n = Math.floor(ctx.self.maxHp / 3 * (ctx.self.currentHp < ctx.self.maxHp / 2 ? 2 : 1));
        ctx.applyHeal(ctx.actor, n);
        ctx.applyPinkDamage(ctx.targetSide, n, undefined, undefined, undefined, 'percent');
      }
      if (p.roundDrainThird) drain(ctx, ctx.target.maxHp / 3 * (ctx.self.currentHp < ctx.self.maxHp / 2 ? 2 : 1), 'percent');
      if (p.roundDrainSpec) {
        const spec = p.roundDrainSpec;
        drain(ctx, ctx.target.maxHp * spec.ratio * (spec.doubleBelowHalf && ctx.self.currentHp < ctx.self.maxHp / 2 ? 2 : 1), 'percent', lost => {
          if (lost === 0 && spec.benchHealIfNoLoss) for (const elf of ctx.getFullTeam(ctx.actor)) {
            if (identity(elf) !== identity(active(ctx, ctx.actor)) && alive(elf)) ctx.applyHealToElf?.(ctx.actor, identity(elf), spec.benchHealIfNoLoss);
          }
        });
      }
      if (p.roundPpAbsorb) {
        const own = ctx.self, spec = p.roundPpAbsorb;
        const doubled = spec.doubleWhenLostHalf && own.skills.reduce((n, s) => n + getMaxPp(s, own) - s.pp, 0) > own.skills.reduce((n, s) => n + getMaxPp(s, own), 0) / 2;
        const amount = spec.amount * (doubled ? 2 : 1);
        changePp(ctx, ctx.targetSide, ctx.target, s => Math.max(0, s.pp - amount));
        changePp(ctx, ctx.actor, own, s => Math.min(getMaxPp(s, own), s.pp + amount), true);
      }
      if (p.sleepOnFixed && !ctx.getPlayerState('fixedReceivedThisRound')) ctx.applyStatusWithImmunityCheck(ctx.targetSide, '沉睡', 3);
    }
    ctx.setPlayerState('fixedReceivedThisRound', false);
  }
  if (event === EffectTiming.MODIFY_PRIORITY) {
    for (const p of payloads) {
      if (p.disablePriority) { data.priorityComp.base = 0; data.priorityComp.bonus = 0; data.priorityComp.forcedFirst = false; }
    }
  }
}

export function innateDisabled(ctx: BattleEventContext): boolean {
  return portableSkillCapabilities(ctx.self,ctx.skill).innateDisabled===true||timedInnateDisabled(ctx.actor === 'p1' ? ctx.p1Timers : ctx.p2Timers, ctx.self, ctx.skill);
}
