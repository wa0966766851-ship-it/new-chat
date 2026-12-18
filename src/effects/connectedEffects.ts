import { activeAlienTrait } from '../data/elfGroups';
import { resolveGeneralTrait } from '../data/generalTraitKits';
import {runInscriptionGems} from './inscriptionGems';
import type { Elf, Skill } from '../types';
import type { BattleEventContext } from './types';
import { EffectTiming } from './types';
import type { KitEntry, Node } from './effectSystem.schema';
import { effectRoute, kitEntryIssue, type EffectDefinition } from './effectConnection';
import { runNode } from './effectRunner';
import { eventEffectNode } from './effectNodes';
import { checkElfDead } from '../battle/elfAlive';
import { innateAllowed } from './additionalGate';
import {hasForcedHitEffects} from '../battle/forcedHitRules';
import { isPpConsumption, claimPpCarriedSlot } from './ppConsumptionChain';
import { TEAM_KIT_TRIGGERS } from './teamKitContract';
import { soulDefinition } from './soulDefinitionSource';
import {usesAuthoredSoul,usesAuthoredSkill} from './effectDefinitionPolicy';
export {usesAuthoredSoul,usesAuthoredSkill} from './effectDefinitionPolicy';
export { soulDefinition } from './soulDefinitionSource';
let skillHandlerProvider: (name: string) => boolean = () => false;
export function setConnectedSkillHandlerProvider(provider: (name: string) => boolean) { skillHandlerProvider = provider; }
export function hasConnectedSkillHandler(name: string) { return skillHandlerProvider(name); }

export function hasOpponentDamageObserver(elf:Elf):boolean{
  const definitions=[soulDefinition(elf),elf.trait,elf.alienTraits?.gen2Trait,elf.alienTraits?.exclusiveTrait,...(elf.alienTraits?.exclusiveTraits||[]),activeAlienTrait(elf),elf.alienTraits?.generalTrait];
  return definitions.some(d=>d?.effectMode==='kit'&&d.kit?.some(e=>e.node==='on_opponent_damaged'&&!kitEntryIssue(e)))||elf.skills.some(s=>s.effectMode==='kit'&&s.kit?.some(e=>e.node==='on_opponent_damaged'&&e.role==='carried'&&!kitEntryIssue(e)));
}
export function runConnectedKit(node: Node, definition: EffectDefinition, ctx: BattleEventContext) {
  const runnable: KitEntry[] = [];
  for (const entry of definition.kit || []) {
    if (entry.node !== node) continue;
    // 失敗出招只補「已使用後」條款；成功級收尾及其他原子不得跟著重播。
    if((ctx as any).failedUseOnly&&(entry.codeId!=='effect_sequence'||entry.params?.clause?.trig!=='self_after_use'))continue;
    if (!!TEAM_KIT_TRIGGERS[entry.params?.clause?.trig] !== !!(ctx as any).teamKitObserver) continue;
    if (entry.source === 'skill') {
      const forcedOwn = entry.role!=='carried'&&((ctx as any).forcedHitEffects||(['before_skill','modify_power','on_skill_use','on_hit'].includes(node)&&hasForcedHitEffects(ctx)));
      if (entry.role === 'innate' && !forcedOwn && !innateAllowed(ctx)) continue;
      // 技能無效時的附加效果：技能本身無效不等於附加效果失效（仍受附加效果失效／封印限制）。
      if ((entry.role || 'attached') === 'attached' && !forcedOwn && (((ctx as any).additionalEffectsEnabled === false && entry.node !== 'on_invalid') || ctx.self.isAdditionalInvalid || ctx.getPlayerState?.('additionalEffectsSealed') || ctx.getPlayerState?.(`${ctx.actor}_sealSkillAdditionalEffects`))) continue;
    }
    const issue = kitEntryIssue(entry);
    if (issue) ctx.addLog(`【效果待接通】${definition.name}：${entry.customText || entry.codeId}；${issue}`, 'effect');
    else runnable.push(entry);
  }
  if (!runnable.length) return false;
  const namedContext=Object.create(ctx);namedContext.effectDefinitionName=definition.name;
  return runNode(node, runnable, {}, namedContext) === true;
}

/** 同義事件只採一個正式時點，避免入場／致死／行動結束各觸發多次。 */
export function connectedEventNodes(event: EffectTiming, data: any, battleStart = false): Node[] {
  if (event === EffectTiming.ON_DAMAGED && data?.targetSide && data.targetSide !== data.holderSide) return /^skill_/.test(data.damageType||'')?['on_opponent_damaged']:[];
  const node = eventEffectNode(event);
  const nodes: Node[] = node ? [node, 'any_battle_node'] : [];
  if(event===EffectTiming.ACTION_FAILED)nodes.push('after_action');
  if (event === EffectTiming.PP_CHANGED && isPpConsumption(event,data)) nodes.push('pp_consumed');
  if(event===EffectTiming.PP_CHANGED&&data?.reason==='clear'&&data.emptied?.length)nodes.push('pp_cleared');
  // PP 實際減少（含消耗／清除／削PP；回復 removed=0 不觸發）→ 在場／場下持有者皆可收，供 PP 回響被動。
  if(event===EffectTiming.PP_CHANGED&&Number(data?.removed)>0)nodes.push('pp_changed');
  if (event === EffectTiming.ON_PP_CONSUME && !isPpConsumption(event,data)) return [];
  if (battleStart&&!nodes.includes('battle_start')) nodes.unshift('battle_start');
  if (event === EffectTiming.BEFORE_DAMAGE) nodes.push('passive_always');
  return nodes;
}

export function runConnectedLifecycle(ctx: BattleEventContext, event: EffectTiming, data: any, elf: Elf, hasSoulHandler: boolean, battleStart: boolean, acquired = false) {
  const active = ctx.actor === 'p1' ? ctx.activeP1 : ctx.activeP2;
  if (!active) return;
  const bench=!acquired && (active.battleId || active.id)!==(elf.battleId || elf.id);
  const teamRound=bench && event===EffectTiming.ROUND_START && !checkElfDead(elf);
  const teamStart=event===EffectTiming.BATTLE_START&&!checkElfDead(elf)&&!elf.isVanished&&!elf.isExtra;
  const instantGuard=event===EffectTiming.BEFORE_INSTANT_KILL&&!checkElfDead(elf);
  // 場下不能出招／跑普通回合被動，但真正被指定受擊、致死、死亡或附加異常仍屬該持有者。
  const ppConsumed=isPpConsumption(event,data);
  const resourceChanged=event===EffectTiming.RESOURCE_CHANGED&&data?.side===ctx.actor&&data?.targetBattleId===(elf.battleId||elf.id)&&data.after!==data.before;
  const recipientEvent=[EffectTiming.FATAL_RESIST,EffectTiming.DEATH_NODE_1,EffectTiming.ON_DAMAGED,EffectTiming.BEFORE_STATUS_APPLY,EffectTiming.SHIELD_BROKEN,EffectTiming.ON_PP_CONSUME,EffectTiming.PP_CHANGED,EffectTiming.ON_STATUS_ENDED,EffectTiming.SELF_STATUS_APPLIED,EffectTiming.ON_STATUS_IMMUNIZED,EffectTiming.BEFORE_STATUS_TICK].includes(event)
    && (!data?.targetSide || data.targetSide===ctx.actor);
  const incomingToOwner=event===EffectTiming.BEFORE_DAMAGE && (data?.damageComp?.isIncoming || data?.isIncoming);
  if(event===EffectTiming.RESOURCE_CHANGED&&!resourceChanged)return;
  if(bench && !teamRound && !teamStart && !recipientEvent && !incomingToOwner && !instantGuard && !resourceChanged)return;
  if(!bench&&!acquired)runInscriptionGems(ctx,event,data);
  const nodes = connectedEventNodes(event, { ...data, holderSide: ctx.actor }, battleStart);
  if (!nodes.length) return false;
  // ActionResultInfo.actor 是原行動方，不是事件持有方；不可蓋掉 ctx.actor／即時 self getter。
  const nodeCtx = Object.create(ctx);
  nodeCtx.effectEventData = data;
  for (const key of ['skill','damageComp','priorityComp','powerComp','amount','damage','hpReduced','settledDamage','damageDealt','damageType','typedSkill','hit','invalid','killed']) {
    if (data?.[key] !== undefined) Object.defineProperty(nodeCtx, key, { value: data[key], writable: true, configurable: true });
  }
  const definition = soulDefinition(elf);
  const soulKit = usesAuthoredSoul(elf, hasSoulHandler) && effectRoute(definition, hasSoulHandler) === 'kit';
  const teamDefinition = (entry: EffectDefinition) => teamRound
    ? { ...entry, kit: entry.kit?.filter(e => e.codeId === 'effect_sequence' && e.params.clause.trig === 'team_round_start') }
    : entry;
  const soul = soulKit ? teamDefinition(definition) : undefined;
  const traitKits: EffectDefinition[] = [];
  // 同一持有者在同一事件內只納入一次相同定義，雙方同序號各自執行。
  const seenTraits = new Set<string>();
  const holderKey = String(elf.battleId || elf.id);
  for (const trait of [resolveGeneralTrait(elf.trait), elf.alienTraits?.gen2Trait, elf.alienTraits?.exclusiveTrait,
    ...(elf.alienTraits?.exclusiveTraits || []), activeAlienTrait(elf), resolveGeneralTrait(elf.alienTraits?.generalTrait)]) {
    if (!trait) continue;
    const identity = JSON.stringify([holderKey, trait.name, trait.description]);
    if (seenTraits.has(identity)) continue;
    seenTraits.add(identity);
    if (trait.effectMode === 'kit' && trait.kit?.length) traitKits.push(teamDefinition(trait));
  }
  let survived = false;
  for (const node of nodes) {
    nodeCtx.failedUseOnly = event === EffectTiming.ACTION_FAILED && node === 'after_action';
    if (soul) survived = runConnectedKit(node, soul, nodeCtx) || survived;
    for (const trait of traitKits) survived = runConnectedKit(node, trait, nodeCtx) || survived;
    // 取得魂印／特質不等於取得目標的整套技能（技能由幻化槽另行轉化）。
    if (acquired || bench && !ppConsumed && !teamStart && !resourceChanged) continue;
    const selected = data?.skill || ctx.skill;
    for (const [slot, skill] of elf.skills.entries()) {
      const hasSkillHandler = skillHandlerProvider(skill.name);
      if (!usesAuthoredSkill(skill, hasSkillHandler, elf) || effectRoute(skill, hasSkillHandler) !== 'kit') continue;
      if(node==='pp_consumed') {
        const kit=skill.kit?.filter(e=>e.node===node&&e.role==='carried');
        if(!ppConsumed||!data.consumedSlots.includes(slot)||!kit?.length||!claimPpCarriedSlot(ctx,slot))continue;
        const carriedCtx=Object.create(nodeCtx);
        Object.defineProperty(carriedCtx,'skill',{value:{...skill,battleSlot:slot},configurable:true});
        survived=runConnectedKit(node,{...skill,kit},carriedCtx)||survived;
        continue;
      }
      const selectedSlot = skill === selected || (skill.name === selected?.name && (selected?.battleSlot == null || slot === selected.battleSlot));
      // 轉化保留原槽的固有行動後效果；不能把原技能的附加效果一併重播。
      const transformedInnateSlot = node === 'after_action' && !!elf.illusion &&
        Number.isInteger(selected?.battleSlot) && slot === selected.battleSlot && skill.name !== selected.name;
      // 本次使用槽命中由 runSkillBlocks(after_hit) 執行，這裡只補其他槽的攜帶監控。
      if ((node === 'on_hit' || node === 'on_invalid') && selectedSlot) continue;
      // 攜帶效果可監控裝備中的技能；固有／附加只屬於本次使用槽，不能因裝備就每回合觸發。
      // 本次出手失敗（技能無效／未命中等）時，本次使用槽的附加效果不在「未擊敗對手」節點補觸發。
      const failedAttached = (e: any) => node === 'on_not_killed' && data?.actionFailed === true && (e.role || 'attached') === 'attached';
      const kit = skill.kit?.filter(e => e.role === 'carried' || (node !== 'on_hit' && !data?.damageComp?.isIncoming && !data?.isIncoming &&
        (selectedSlot || transformedInnateSlot && e.role === 'innate') && !failedAttached(e)));
      survived=runConnectedKit(node, { ...skill, kit }, nodeCtx)||survived;
    }
  }
  return survived;
}
