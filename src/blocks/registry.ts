import {battleUsesKitFact,elfUsesKitFact,KIT_FACT} from './kitFactUsage';
import {recordPhaseAttackUse} from './ops/combatStatScalars';
import {recordRoundDamageReceipt} from './ops/receiptUtilities';
import {recordActionDamageKind} from './ops/cappedSkillReceipt';
import { activeAlienTrait } from '../data/elfGroups';
// 積木程式快取與戰鬥接點
import type { Program, Trigger } from "./model";
import type { BattleEventContext, ActionResultInfo } from "../effects/types";
import { EffectTiming } from "../effects/types";
import { parseSkill, parseSoulMark, matchCond } from "./parse";
import { CUSTOM } from "./custom";
import { eventTriggers, runSideTimers, runSkillProgram, runSoulProgram, runAct, runStmts, passiveEvade, runHolderMarks, setSoulProgramProvider, findBlockTimer, evalCond, statusTriggers, settleNoDmgFollowUps, surviveAt1, addBlockTimer } from "./runtime";
import { isSkillDamageType } from "../battle/damageSemantics";
import {hasForcedHitEffects} from '../battle/forcedHitRules';
export { blockStatusGuard, statusInClass } from "./runtime";
import { SKILL_MODE, SOUL_MODE } from "./specs";
import { BoundedCache } from '../utils/boundedCache';
import { acquiredEffectContext } from '../battle/acquiredEffectContext';
import { compileEffectPlan, effectRoute } from '../effects/effectConnection';
import { runConnectedKit, runConnectedLifecycle, usesAuthoredSkill, usesAuthoredSoul, soulDefinition, hasConnectedSkillHandler } from '../effects/connectedEffects';
import { readSkillProperty, readAttachedSureHit, readListedPriority } from '../effects/skillProperty';
import { recordConsecutiveUse } from '../effects/sequenceClosureOperations';
import { readSoulEvade } from '../effects/soulProperty';
import { checkElfDead } from '../battle/elfAlive';
import {portableMarkLifecycle} from '../effects/portableSkillMarkLifecycle';
import {runClause} from './runtime';
import {portableSkillCapabilities} from '../battle/portableSkillMarks';
import {runPortableSkillMarkPrograms,resistFatalFromWindow} from './ops/finalOdinDeluBeliente';
import {runDeferredAllyEntry} from '../effects/deferredEntryEffects';
import {runConditionalRebirth} from '../effects/conditionalRebirth';
import {getMaxPp} from '../utils/battleHelpers';
import {skillSlot} from '../battle/skillSlot';

const skillCache = new BoundedCache<string, Program>(1024);
setSoulProgramProvider((elf) => getSoulProgram(elf));
const soulCache = new BoundedCache<string, Program>(128);
let soulHandlerProvider: (elf: any) => boolean = () => false;
export function setSoulHandlerProvider(provider: (elf: any) => boolean) { soulHandlerProvider = provider; }

export function getSkillProgram(skill: { name: string; description?: string }): Program {
  const key = skill.name + "\u0000" + (skill.description || "");
  let p = skillCache.get(key);
  if (!p) { p = parseSkill(skill.name, skill.description || ""); skillCache.set(key, p); }
  return p;
}

/** 魂印描述（不含命運之輪段） */
export function soulText(elf: any): string {
  return String(elf?.soulMark?.description || "").split(/\n\s*\n?【命運之輪/)[0];
}
export function getSoulProgram(elf: any): Program {
  const text = soulText(elf);
  const key = (elf?.name || "") + "\u0000" + text;
  let p = soulCache.get(key);
  if (!p) { p = parseSoulMark(elf?.soulMark?.name || "魂印", text); soulCache.set(key, p); }
  return p;
}

/** 技能積木執行模式：handler＝專屬程式、blocks＝全部積木、number[]＝專屬程式＋指定子句積木 */
export function skillMode(name: string, hasHandler: boolean): "handler" | "blocks" | number[] {
  const m = SKILL_MODE[name];
  if (m) return m;
  return hasHandler ? "handler" : "blocks";
}

/** 技能效果（使用時／傷害結算後） */
export function runSkillBlocks(ctx: BattleEventContext, phase: "use" | "after_hit" | "on_invalid", hasHandler: boolean, invalid = false, role?: "innate" | "attached"): { unparsedLines: string[] } {
  // 失敗入口也涵蓋未命中、閃避、免疫；invalid＝真正技能無效。
  // failed：本次出手屬於「技能無效時」場景（技能無效／未命中／閃避／攻擊免疫／BOSS 技能無效），供「技能無效」條件統一判定。
  if (phase === 'on_invalid') ctx = Object.assign(Object.create(ctx), { invalid, failed: true });
  else if (hasForcedHitEffects(ctx)) ctx = Object.assign(Object.create(ctx), { forcedHitEffects: true });
  const sk = ctx.skill;
  const useRole = role ?? (ctx.innateSkillUseHandled ? 'attached' : undefined);
  if (!sk) return { unparsedLines: [] };
  if (useRole !== 'innate' && (phase === 'use' || phase === 'on_invalid')) recordConsecutiveUse(ctx);
  if (usesAuthoredSkill(sk, hasHandler, ctx.self)) {
    const plan = compileEffectPlan(sk, 'skill', hasHandler);
    if (plan.route === 'kit') {
      const definition = phase === 'use' && useRole ? { ...sk, kit: sk.kit?.filter(e => useRole === 'innate' ? e.role === 'innate' : e.role !== 'innate') } : sk;
      runConnectedKit(phase === 'use' ? 'on_skill_use' : phase === 'after_hit' ? 'on_hit' : 'on_invalid', definition, ctx);
      return { unparsedLines: [] };
    }
    if (useRole === 'innate') return { unparsedLines: [] };
    if (plan.route === 'registry') return { unparsedLines: [] };
    const program = (ctx as any).additionalEffectsEnabled === false ? { ...plan.program, clauses: plan.program.clauses.filter(c => c.marker === '■' || c.marker === '◇') } : plan.program;
    runSkillProgram(ctx, program, phase);
    if (phase === 'use') for (const issue of plan.issues) ctx.addLog(`【效果待接通】${sk.name}：${issue.text}；${issue.reason}`, 'effect');
    return { unparsedLines: [] };
  }
  if (useRole === 'innate' || (ctx as any).additionalEffectsEnabled === false) return { unparsedLines: [] };
  const mode = skillMode(sk.name, hasHandler);
  if (mode === "handler") return { unparsedLines: [] };
  const prog = getSkillProgram(sk);
  runSkillProgram(ctx, prog, phase, Array.isArray(mode) ? mode : undefined);
  // 未解析的子句交回舊的通用文字執行器
  const unparsedLines = mode === "blocks" ? prog.clauses.filter(c => !c.parsed && c.trig === phase).map(c => c.raw) : [];
  return { unparsedLines };
}

const ACTIVE_ONLY = new Set<string>([EffectTiming.ROUND_START, EffectTiming.ROUND_END, EffectTiming.BATTLE_PHASE_END]);

/** 魂印事件：側邊持續效果 + 精靈魂印積木（依 SOUL_MODE） */
export function runBlockEvent(ctx: BattleEventContext, event: string, data: any, elf: any, hasHandler = false): boolean {
  portableMarkLifecycle(ctx,event,data,runAct);
  const trigs:Trigger[]=event===EffectTiming.SKILL_SELECTED?['skill_selected']:eventTriggers(ctx,event,data);
  const current=ctx.actor==='p1'?ctx.activeP1:ctx.activeP2;
  if((ctx.self.battleId||ctx.self.id)===(current.battleId||current.id))runPortableSkillMarkPrograms(ctx,trigs,data,runClause);
  runConditionalRebirth(ctx,event);
  if(event===EffectTiming.ON_ENTRANCE)runDeferredAllyEntry(ctx,runStmts);
  if (event === EffectTiming.ON_ENTRANCE) runBenchOnOppEntrance(ctx);
  recordBattleFacts(ctx, event, data);
  if(event===EffectTiming.BATTLE_START&&!trigs.length)return false;
  const connectedSurvived=!!elf && runConnectedLifecycle(ctx, event as EffectTiming, data, elf, hasHandler, trigs.includes('battle_start'));
  if (!trigs.length) return connectedSurvived === true;
  const active = (ctx.actor === "p1" ? ctx.activeP1 : ctx.activeP2) as any;
  const isActive = !!elf && !!active && (elf === active || (elf.battleId || elf.id) === (active.battleId || active.id));
  if (event === EffectTiming.ROUND_START && !isActive && elf && elf.currentHp > 0) {
    // 「存活於背包內或在場」：場下也觸發
    const mode = SOUL_MODE[String(elf.id)] ?? SOUL_MODE[elf.name];
    if (mode) runSoulProgram(ctx, getSoulProgram(elf), ["team_round_start"], data, Array.isArray(mode) ? mode : undefined);
    return false;
  }
  if (ACTIVE_ONLY.has(event) && !isActive) return false;
  if (isActive) {
    runSideTimers(ctx, trigs, data);
    if (runHolderMarks(ctx, trigs, data, event === EffectTiming.ROUND_END) && event === EffectTiming.FATAL_RESIST) return true;
  }
  if (event === EffectTiming.FATAL_RESIST) {
    if(resistFatalFromWindow(ctx))return true;
    // 重生／致死存活屬於持有者本身：場下（背包）也生效、下場後保留，且不可被同側其他精靈誤用。
    const ownerId = String(ctx.self?.battleId || ctx.self?.id || '');
    const timers = ((ctx as any).ownTimers?.() ?? (ctx.actor === "p1" ? ctx.p1Timers : ctx.p2Timers))
      .filter((t: any) => t.scope === 'team' || !t.ownerBattleId || String(t.ownerBattleId) === ownerId);
    const rb = findBlockTimer(timers, b => b.rebirth);
    if (rb) {
      ctx.consumeTimer?.(ctx.actor, rb.id);
      // 重生是致死節點的同步生命轉移，不是會被禁療或排隊的普通恢復。
      ctx.updateElf(ctx.actor, { currentHp: ctx.self.maxHp,
        ...(rb.payload?.block?.rebirthRestorePp ? {skills:ctx.self.skills.map(s=>({...s,pp:getMaxPp(s,ctx.self)}))}:{}),
      });
      ctx.addLog(`✨ 【${ctx.self?.name}】重生了！`, "effect"); return true;
    }
    const t = findBlockTimer(timers, b => b.survive);
    if (t) { if(t.kind==='use_counter')ctx.consumeTimer?.(ctx.actor,t.id);surviveAt1(ctx); ctx.addLog(`💀 【${ctx.self?.name}】強制存活，保留 1 點體力！`, "effect");
      // 「下次死亡時強制存活，直到當回合結束每次受到致死傷害保留1點體力」
      if(t.payload?.block?.thenRound)addBlockTimer(ctx,ctx.actor,'當回合致死保留1體力',1,'turns',{survive:true},false,undefined,true);
      return true; }
  }
  return emitSoul(ctx, trigs, data, elf, isActive || event === EffectTiming.FATAL_RESIST) || connectedSurvived === true;
}

/** 積木條件需要的戰鬥事實：本次攻擊實際傷害、當回合是否受到技能／攻擊傷害、待決的「體力未減少」追加 */
function recordBattleFacts(ctx: BattleEventContext, event: string, data: any) {
  if(event===EffectTiming.ON_DAMAGED&&isSkillDamageType(String(data?.damageType||''))&&battleUsesKitFact(ctx,KIT_FACT.roundDamage)) recordRoundDamageReceipt(ctx,event,data);
  if(event===EffectTiming.OPPONENT_DAMAGE&&elfUsesKitFact(ctx.self,KIT_FACT.actionDamage)) recordActionDamageKind(ctx,data);
  if(event===EffectTiming.OPPONENT_DAMAGE&&data&&Number(data.amount)>0&&isSkillDamageType(String(data.damageType||''))&&
    (data.sourceSide===undefined||data.sourceSide===ctx.actor)&&
    (data.sourceBattleId?String(data.sourceBattleId)===String(ctx.self.battleId||ctx.self.id):data.sourceElfName===ctx.self.name))
  {
    ctx.setPlayerState('lastSkillDamageDealtRound',ctx.roundNumber??0);
    const previous=ctx.getPlayerState('skillDamageDealtThisAction');
    ctx.setPlayerState('skillDamageDealtThisAction',{actionId:ctx.actionId,amount:(previous?.actionId===ctx.actionId?Number(previous.amount)||0:0)+Number(data.amount)});
  }
  if (event === EffectTiming.AFTER_ATTACK_HIT && data && (data.hitIndex ?? 0) === 0) ctx.setPlayerState("blkLastHitDamage", Number(data.totalDamage ?? data.damage ?? 0));
  if (event === EffectTiming.OPPONENT_DAMAGE) settleNoDmgFollowUps(ctx, data);
  if(event===EffectTiming.ON_DAMAGED&&data&&(!data.targetSide||data.targetSide===ctx.actor)&&Number(data.amount)>0){
    const previous=ctx.getPlayerState('receivedDamageThisRound'),round=ctx.roundNumber??0,ownerBattleId=ctx.self.battleId||ctx.self.id;
    if (data.damageType === 'skill_attack') ctx.setPlayerState('receivedAttackDamageRound', round);
    ctx.setPlayerState('receivedDamageThisRound',{round,ownerBattleId,amount:(previous?.round===round&&previous.ownerBattleId===ownerBattleId?Number(previous.amount)||0:0)+Number(data.amount)});
  }
  if (event === EffectTiming.ON_DAMAGED && data && (!data.targetSide || data.targetSide === ctx.actor) && (data.amount ?? 0) > 0 && isSkillDamageType(String(data.damageType || ""))) {
    const previous=ctx.getPlayerState('receivedSkillDamageThisRound'),round=ctx.roundNumber??0,ownerBattleId=ctx.self.battleId||ctx.self.id;
    ctx.setPlayerState('receivedSkillDamageThisRound',{round,ownerBattleId,
      amount:(previous?.round===round&&previous.ownerBattleId===ownerBattleId?Number(previous.amount)||0:0)+Number(data.amount)});
    ctx.setPlayerState("blkSkillDmgTakenRound", ctx.roundNumber ?? 0);
    if (!data.typedSkill) ctx.setPlayerState("blkAttackDmgTakenRound", ctx.roundNumber ?? 0);
  }
  // 當回合固定／百分比受傷事實（殞星衝擊「未受到固定傷害」判定；與 blkSkillDmgTakenRound 同模式）。
  if (event === EffectTiming.ON_DAMAGED && data && (!data.targetSide || data.targetSide === ctx.actor) && (data.amount ?? 0) > 0) {
    const dt = String(data.damageType || "");
    if (dt === "fixed") ctx.setPlayerState("blkFixedDmgTakenRound", ctx.roundNumber ?? 0);
    if (dt === "percent") ctx.setPlayerState("blkPercentDmgTakenRound", ctx.roundNumber ?? 0);
  }
}

function emitSoul(ctx: BattleEventContext, trigs: Trigger[], data: any, elf: any, isActive: boolean): boolean {
  if (!elf || !isActive) return false;
  let result = false;
  for (const trait of [elf.trait, elf.alienTraits?.gen2Trait, elf.alienTraits?.exclusiveTrait, ...(elf.alienTraits?.exclusiveTraits || []), activeAlienTrait(elf), elf.alienTraits?.generalTrait]) {
    if (trait?.effectMode === 'description') result = runSoulProgram(ctx, compileEffectPlan(trait, 'soul').program, trigs, data) || result;
  }
  if (usesAuthoredSoul(elf, soulHandlerProvider(elf)) && elf.soulMark?.effectMode !== 'registry') {
    const definition = soulDefinition(elf);
    if (effectRoute(definition) === 'description') return runSoulProgram(ctx, compileEffectPlan(definition, 'soul').program, trigs, data) || result;
    return result;
  }
  const mode = SOUL_MODE[String(elf.id)] ?? SOUL_MODE[elf.name];
  if (!mode) return result;
  return runSoulProgram(ctx, getSoulProgram(elf), trigs, data, Array.isArray(mode) ? mode : undefined) || result;
}

/** 幻化取得的魂印以目標資料ID選模式，但結算持有者仍是ctx.self。
 * 不能再呼叫runBlockEvent：側邊timer／印記已由原持有者結算一次。 */
export function runCopiedSoulEvent(ctx: BattleEventContext, event: string, data: any, source: any): boolean {
  const survived=runConnectedLifecycle(ctx, event as EffectTiming, data, source, soulHandlerProvider(source), false, true);
  return emitSoul(ctx, eventTriggers(ctx, event, data), data, source, true) || survived === true;
}

function emitCurrentSouls(ctx: BattleEventContext, trigs: Trigger[], data: any): void {
  runPortableSkillMarkPrograms(ctx,trigs,data,runClause);
  emitSoul(ctx, trigs, data, ctx.self, true);
  const source = ctx.self?.illusion?.target;
  if (source) emitSoul(acquiredEffectContext(ctx), trigs, data, source, true);
}

/** 「自身位於背包時：對方切換登場…」：登場方 ctx，檢查對方背包內（非在場、存活）精靈 */
function runBenchOnOppEntrance(ctx: BattleEventContext) {
  // 「切換登場」：戰鬥開始時的首發登場不算（尚未發生過任何換人）。
  if (!ctx.getPlayerState?.("previousActiveElfId")) return;
  const other = ctx.actor === "p1" ? "p2" : "p1";
  const team: any[] = (ctx.getFullTeam ? ctx.getFullTeam(other) : []) || [];
  const active = (other === "p1" ? ctx.activeP1 : ctx.activeP2) as any;
  for (const e of team) {
    if (!e || checkElfDead(e) || e === active || (e.battleId && e.battleId === active?.battleId)) continue;
    const definition=soulDefinition(e);
    if(usesAuthoredSoul(e,soulHandlerProvider(e))&&effectRoute(definition,soulHandlerProvider(e))==='kit') {
      const ownerCtx=ctx.contextForElf?.(other,e);
      if(ownerCtx)runConnectedKit('opponent_entered',definition,ownerCtx);
      // 完整Kit已替換該魂印，不能再重跑舊文字的場下攔截。
      continue;
    }
    const mode = SOUL_MODE[String(e.id)] ?? SOUL_MODE[e.name];
    if (!mode) continue;
    const prog = getSoulProgram(e);
    for (const c of prog.clauses) {
      if (c.trig !== "bench" || !c.parsed) continue;
      for (const b of c.body) for (const a of b.acts) if (a.op === "bench_entrance_status") runAct(ctx, a, { last: null, lastAmount: 0 });
    }
  }
}

/** 技能使用／使用後（引擎直接呼叫，雙方各一次） */
export function emitSkillUse(actorCtx: BattleEventContext, oppCtx: BattleEventContext, skill: any, after: boolean, result?: ActionResultInfo) {
  const cat = skill?.category;
  const kind = cat === "屬性" ? "status" : "attack";
  const selfT = (after ? [`self_after_use`, `self_after_skill`, `self_after_${kind}`, ...(cat === "物理" ? ["self_after_physical"] : cat === "特殊" ? ["self_after_special"] : [])] : [`self_skill`, `self_${kind}`]) as Trigger[];
  const oppT = (after ? [`opp_after_skill`, `opp_after_${kind}`] : [`opp_skill`, `opp_${kind}`]) as Trigger[];
  const data = { ...result, skill };
  if (!after) {
    if(cat!=='屬性'&&battleUsesKitFact(actorCtx,KIT_FACT.phaseAttack))recordPhaseAttackUse(actorCtx,cat);
    actorCtx.emitElfEvent?.(actorCtx.actor, actorCtx.self, EffectTiming.ACTUAL_SKILL_USE, data);
    const slot = skillSlot(actorCtx.self, skill);
    if (slot >= 0) actorCtx.setPlayerState('lastUsedSkillSlotThisRound', {
      round: actorCtx.roundNumber, battleId: actorCtx.self.battleId || actorCtx.self.id, slot,
    });
    // 共用戰鬥事實：只在真正出招時記錄；選招順序、排序或受控都不算。
    for(const ctx of [actorCtx,oppCtx]) {
      const saved=ctx.getPlayerState('roundSkillUseOrder');
      if(saved?.round!==ctx.roundNumber)ctx.setPlayerState('roundSkillUseOrder',{round:ctx.roundNumber,first:actorCtx.actor});
    }
    const opponentUseCtx=Object.create(oppCtx);
    Object.defineProperty(opponentUseCtx,'skill',{value:skill,configurable:true});
    const opponentDefinition=soulDefinition(oppCtx.self);
    if(usesAuthoredSoul(oppCtx.self,soulHandlerProvider(oppCtx.self))&&effectRoute(opponentDefinition)==='kit')runConnectedKit('on_opponent_skill_use',opponentDefinition,opponentUseCtx);
    for(const trait of [oppCtx.self.trait,oppCtx.self.alienTraits?.gen2Trait,oppCtx.self.alienTraits?.exclusiveTrait,...(oppCtx.self.alienTraits?.exclusiveTraits||[]),activeAlienTrait(oppCtx.self),oppCtx.self.alienTraits?.generalTrait])
      if(trait?.effectMode==='kit')runConnectedKit('on_opponent_skill_use',trait,opponentUseCtx);
    for(const equipped of oppCtx.self.skills){
      const handler=hasConnectedSkillHandler(equipped.name);
      if(usesAuthoredSkill(equipped,handler,oppCtx.self)&&effectRoute(equipped,handler)==='kit')
        runConnectedKit('on_opponent_skill_use',{...equipped,kit:equipped.kit?.filter(e=>e.role==='carried')},opponentUseCtx);
    }
    const definition = soulDefinition(actorCtx.self);
    if (usesAuthoredSoul(actorCtx.self, soulHandlerProvider(actorCtx.self)) && effectRoute(definition) === 'kit') runConnectedKit('on_skill_use', definition, actorCtx);
    for (const trait of [actorCtx.self.trait, actorCtx.self.alienTraits?.gen2Trait, actorCtx.self.alienTraits?.exclusiveTrait, ...(actorCtx.self.alienTraits?.exclusiveTraits || []), activeAlienTrait(actorCtx.self), actorCtx.self.alienTraits?.generalTrait])
      if (trait?.effectMode === 'kit') runConnectedKit('on_skill_use', trait, actorCtx);
    for (const [slot, equipped] of actorCtx.self.skills.entries()) {
      const selected = equipped === skill || equipped.name === skill?.name && (skill.battleSlot == null || slot === skill.battleSlot);
      const handler = hasConnectedSkillHandler(equipped.name);
      if (!selected && usesAuthoredSkill(equipped, handler, actorCtx.self) && effectRoute(equipped, handler) === 'kit')
        runConnectedKit('on_skill_use', { ...equipped, kit: equipped.kit?.filter(e => e.role === 'carried') }, actorCtx);
    }
  }
  runSideTimers(actorCtx, selfT, data);
  emitCurrentSouls(actorCtx, selfT, data);
  runSideTimers(oppCtx, oppT, data);
  emitCurrentSouls(oppCtx, oppT, data);
}

/** 魂印完全改由積木執行（不跑手寫 handler） */
export function isSoulBlocksOnly(elf: any): boolean {
  return (SOUL_MODE[String(elf?.id)] ?? SOUL_MODE[elf?.name]) === "blocks";
}

/** 常駐閃避（僅限登記為積木魂印的精靈） */
export function soulPassiveEvade(elf: any, skill: any): number {
  if (!elf) return 0;
  // 沿用正式命中入口既有的max優先規則，不擅自把多個閃避百分比相加。
  return Math.max(0, ...[elf, elf.illusion?.target].filter(Boolean).flatMap(source => {
    const definition = soulDefinition(source);
    const authored = usesAuthoredSoul(source, soulHandlerProvider(source));
    const prog = authored ? effectRoute(definition, soulHandlerProvider(source)) === 'description' ? compileEffectPlan(definition, 'soul').program : null
      : (SOUL_MODE[String(source.id)] ?? SOUL_MODE[source.name]) ? getSoulProgram(source) : null;
    return [passiveEvade(prog, skill), ...(authored && effectRoute(definition,soulHandlerProvider(source))==='kit'?[readSoulEvade(definition.kit,skill)]:[]), ...[source.trait, source.alienTraits?.gen2Trait, source.alienTraits?.exclusiveTrait,
      ...(source.alienTraits?.exclusiveTraits || []), activeAlienTrait(source), source.alienTraits?.generalTrait]
      .filter(Boolean).map(t => t.effectMode==='kit'?readSoulEvade(t.kit,skill):t.effectMode==='description'?passiveEvade(compileEffectPlan(t, 'soul').program, skill):0)];
  }));
}

function authoredSkillProgram(skill: any, elf: any): Program | null {
  const has = hasConnectedSkillHandler(skill?.name);
  if (usesAuthoredSkill(skill, has, elf)) return effectRoute(skill, has) === 'description' ? compileEffectPlan(skill, 'skill', has).program : null;
  return SKILL_MODE[skill?.name] === 'blocks' ? getSkillProgram(skill) : null;
}

/** 積木模式（覆寫手寫程式）的技能：條件式先制「…時先制+N」 */
export function blockCondPriority(skill: any, self: any, opp: any, getStatuses: (e: any) => Record<string, number>, conditionalOnly = false): number {
  if (!skill) return 0;
  if(skill.effectMode==='kit')return readListedPriority(skill,{self,target:opp,getStatuses,getPlayerState:()=>undefined,getMarks:(side:string)=>side==='p1'?(self.marks||[]):(opp.marks||[]),actor:'p1',targetSide:'p2',skill},conditionalOnly);
  const prog = authoredSkillProgram(skill, self);
  if (!prog) return 0;
  const ctxLike: any = { self, target: opp, getStatuses, getPlayerState: () => undefined, getMarks: () => [], actor: "p1", targetSide: "p2", skill };
  let bonus = 0;
  for (const c of prog.clauses.filter(c => c.parsed && c.marker !== '§' && !(self?.isInherentInvalid && c.marker === '■') && !(self?.isAdditionalInvalid && c.marker === '🎯'))) for (const b of c.body) {
    for (const a of b.acts) {
      if (a.op === "custom" && CUSTOM[a.p.key]?.prio) { bonus += CUSTOM[a.p.key].prio!(self, opp); continue; }
      const m = a.op === "noop" && String(a.p.tag || "").match(/^(.+?時)?(?:額外)?先制\s*([+＋-])\s*(\d+)/);
      if (!m) continue;
      const conditions = [...(c.cond || []), ...(b.cond || [])];
      if (!conditions.length && m[1]) {
        const inferred = matchCond(m[1].replace(/時$/, ""));
        if (!inferred) continue; // 不認得的條件不能變無條件。
        conditions.push(inferred);
      }
      if (conditionalOnly && !conditions.length) continue;
      if (conditions.every(cond => evalCond(ctxLike, cond, { last: null, lastAmount: 0 }) === true)) bonus += (m[2] === "-" ? -1 : 1) * Number(m[3]);
    }
  }
  return bonus;
}

/** 積木技能：條件式「…時先制+N且必定命中」→ 條件成立時本次視為必中（引擎於命中判定前轉換技能） */
export function blockSkillTransform(ctx: BattleEventContext, skill: any): any {
  const replacement=((ctx.actor==='p1'?ctx.p1Timers:ctx.p2Timers)||[]).find(t=>t.remaining>0&&!t.pendingActivation&&(!t.ownerBattleId||t.ownerBattleId===(ctx.self.battleId||ctx.self.id))&&t.payload?.block?.statusSkillReplacement);
  if(skill?.category==='屬性'&&replacement)return {...skill,name:'屬性反轉',type:'無屬性',power:0,accuracy:100,isSureHit:true,effectMode:'kit',effectType:'none',effectDetail:'',description:'交換雙方當前屬性',kit:[{codeId:'effect_sequence',node:'on_skill_use',source:'skill',role:'attached',order:0,customText:'交換雙方當前屬性',params:{clause:{raw:'交換雙方當前屬性',trig:'use',parsed:true,body:[{acts:[{op:'exchange_types',p:{record:false},label:'交換雙方當前屬性'}]}]}}}]};
  if(portableSkillCapabilities(ctx.self).sureHit)return {...skill,isSureHit:true,isSureHitByAttached:true};
  if(readAttachedSureHit(skill,ctx))return {...skill,isSureHit:true,isSureHitByAttached:true};
  if (!skill || skill.isSureHit || ctx.self?.isInherentInvalid) return skill;
  if(readSkillProperty(skill,'sure_hit',ctx)===true)return {...skill,isSureHit:true};
  const prog = authoredSkillProgram(skill, ctx.self);
  if (!prog) return skill;
  for (const c of prog.clauses.filter(c => c.parsed && c.marker !== '§' && !(ctx.self?.isAdditionalInvalid && c.marker === '🎯'))) for (const b of c.body) for (const a of b.acts) {
    const tag = String(a.p.tag || '');
    const m = a.op === "noop" && tag.match(/^(.+?時)?.*且必定命中/);
    const conditions = [...(c.cond || []), ...(b.cond || [])];
    if (a.op === 'noop' && /^(?:該技能(?:為)?)?必中$/.test(tag) && conditions.every(cond => evalCond(ctx, cond, { last: null, lastAmount: 0 }) === true)) return { ...skill, isSureHit: true };
    if (!m) continue;
    if (!conditions.length && m[1]) {
      const inferred = matchCond(m[1].replace(/時$/, ""));
      if (!inferred) continue;
      conditions.push(inferred);
    }
    if (conditions.every(cond => evalCond(ctx, cond, { last: null, lastAmount: 0 }) === true)) return { ...skill, isSureHit: true };
  }
  return skill;
}

/** 異常附加成功後（由 applyStatusWithImmunityCheck 呼叫；雙方各自的 ctx） */
export function emitStatusApplied(ctxs: [BattleEventContext, BattleEventContext], data: { side: string; status: string; duration: number }) {
  for (const c of ctxs) {
    const trigs = statusTriggers(c, data);
    emitCurrentSouls(c, trigs, data);
  }
}

/** 自身技能無效（含未命中）時：側邊持續效果 */
export function emitSelfInvalid(ctx: BattleEventContext, invalid = false) { runSideTimers(ctx, ["self_invalid" as Trigger], { skill: ctx.skill, invalid, failed: true }); }

/** 已使用技能但無效／未命中的收尾；未出手不呼叫，重算只在最終結果呼叫一次。 */
export function emitFailedSkillUse(ctx: BattleEventContext, oppCtx: BattleEventContext, result: ActionResultInfo) {
  const data={...result,skill:ctx.skill};
  // 自身成功級AFTER_ACTION不補發；既有使用級收尾保留。
  runSideTimers(ctx, ["self_after_use"], data);
  emitCurrentSouls(ctx,["self_after_use"],data);
  const trigs:Trigger[]=['opp_after_skill',ctx.skill?.category==='屬性'?'opp_after_status':'opp_after_attack'];
  runSideTimers(oppCtx,trigs,data);
  emitCurrentSouls(oppCtx,trigs,data);
}
