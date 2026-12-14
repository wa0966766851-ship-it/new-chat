import type { Clause } from '../blocks/model';
import { eventTriggers, recordSkillUse, runClause, snapshotConditions, type RunState } from '../blocks/runtime';
import type { BattleEventContext, DamageComputation } from './types';
import { EffectTiming } from './types';
import { cachedSequenceIssue as sequenceIssue } from './sequenceIssueCache';
import type { KitEntry, Node } from './effectSystem.schema';

/** 狀態只存在於一次definition／node執行中；不寫入隊伍，不能串給下一隻。 */
export function prepareSequenceFrame(entries: KitEntry[], node: Node, ctx: BattleEventContext) {
  const clauses=entries.filter(e=>e.codeId==='effect_sequence'&&!sequenceIssue(e.params.clause,node)).map(e=>e.params.clause as Clause);
  const state: RunState={last:null,lastAmount:0,sourceKind:entries[0]?.source==='skill'?'skill':entries[0]?.source==='soulmark'?'soul':'trait',event:{trig:clauses[0]?.trig || 'custom',data:ctx}};
  snapshotConditions(ctx,clauses,state);
  // 連鎖版技能的「每次使用增加」計數：每次使用技能（附加效果未被封印而實際執行時）記一次。
  if(node==='on_skill_use'&&entries[0]?.source==='skill'&&ctx.skill?.name&&clauses.some(c=>c.trig==='use')) {
    // 「每次使用增加」的遞增動作可位於同一技能的其他時點（例如傷害結算後的附加傷害）：計數仍在使用當下記一次，
    // 讓後續時點讀到的次數與使用時點的句子一致。
    const wholeKit=((ctx.skill as any)?.kit as KitEntry[]|undefined)?.filter(e=>e.codeId==='effect_sequence'&&e.params?.clause).map(e=>e.params.clause as Clause)||[];
    const ramps=[...clauses,...wholeKit].flatMap(c=>c.body.flatMap(b=>[...b.acts,...(b.elseActs||[])])).filter(a=>a.p?.rampInc!==undefined);
    if(ramps.length)recordSkillUse(ctx,ramps.some(a=>a.p.rampReset==='switch'));
  }
  return state;
}
export function runEffectSequence(clause: Clause, ctx: BattleEventContext & {effectNode?: Node;sequenceFrame?: RunState;damageComp?: DamageComputation;damageType?: string;typedSkill?: boolean;effectEntrySource?: KitEntry['source']}) {
  if(ctx.effectNode==='on_opponent_damaged'&&!eventTriggers(ctx,EffectTiming.ON_DAMAGED,(ctx as any).effectEventData).includes(clause.trig))return;
  const issue=sequenceIssue(clause,ctx.effectNode);if(issue)throw new Error(issue);
  if(ctx.effectNode==='modify_power'&&!eventTriggers(ctx,EffectTiming.MODIFY_POWER,(ctx as any).effectEventData).includes(clause.trig))return;
  if(ctx.effectNode==='before_damage'&&!(ctx as any).teamKitObserver&&!eventTriggers(ctx,EffectTiming.BEFORE_DAMAGE,{damageComp:ctx.damageComp}).includes(clause.trig))return;
  if(ctx.effectNode==='on_damaged'&&!eventTriggers(ctx,EffectTiming.ON_DAMAGED,{targetSide:ctx.actor,damageType:ctx.damageType,typedSkill:ctx.typedSkill}).includes(clause.trig))return;
  const category=ctx.skill?.category;
  if(/(?:self|opp)(?:_after|_used|_before)?_attack$/.test(clause.trig)&&(!category||category==='屬性'))return;
  if(/(?:self|opp)(?:_after|_used|_before)?_status$/.test(clause.trig)&&category!=='屬性')return;
  if(clause.trig==='self_after_physical'&&category!=='物理')return;
  if(clause.trig==='self_after_special'&&category!=='特殊')return;
  if(ctx.effectNode==='passive_always'&&!ctx.damageComp)return;
  const state=ctx.sequenceFrame || prepareSequenceFrame([{codeId:'effect_sequence',params:{clause},node:ctx.effectNode!,source:'skill',order:0}],ctx.effectNode!,ctx);
  if(ctx.effectEntrySource)state.sourceKind=ctx.effectEntrySource==='skill'?'skill':ctx.effectEntrySource==='soulmark'?'soul':'trait';
  // 正式事件 payload 由 connectedEffects／teamKitObservers 寫在 ctx.effectEventData。
  // 觀察者路徑原本就直接把 payload 當 event.data（正確，維持物件身分不動）。
  // 非觀察者路徑過去把整個 ctx 當 payload，導致 st.event.data.removed／damage／status／id… 一律讀不到
  // （PP 回響、資源變化、狀態轉化整條靜默失效）；改以原型衍生做「payload 優先、ctx 補位」的唯讀視圖。
  // 注意：視圖唯讀。需要回寫 payload 的原子必須讀 ctx.effectEventData，寫在視圖上不會回到真正的 payload。
  const payload=(ctx as any).effectEventData;
  const eventData=(ctx as any).teamKitObserver ? (payload||ctx)
    : payload ? Object.create(ctx,Object.getOwnPropertyDescriptors(payload)) : ctx;
  if((ctx as any).teamKitObserver&&eventData){
    eventData.eventSide=(ctx as any).eventSide;
    eventData.eventOwnerBattleId=(ctx as any).eventOwnerBattleId;
  }
  state.event={trig:clause.trig,data:eventData};
  runClause(ctx,clause,state);
}
