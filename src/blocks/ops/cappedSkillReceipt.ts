import type { BattleEventContext, DamageComputation } from '../../effects/types';
import type { RunState } from '../runtime';
import { combineSettlementCallbacks } from '../../battle/settlementReceipt';
import { isSkillDamageType } from '../../battle/damageSemantics';
import { queueHpDrain } from '../../battle/hpDrain';
import { checkElfDead } from '../../battle/elfAlive';

type Side = BattleEventContext['actor'];
type Category = 'skill' | 'attack' | 'percent' | 'fixed' | 'true';
type Limit = {cap:number;ratio:number;sourceSide:Side;sourceId:string};
type DamageTotals = Partial<Record<Category,number>>;
type RecordEntry = {round:number;actionId:number;sourceId:string;amounts:DamageTotals};
const key='actionDamageTotals';
const id = (pet: BattleEventContext['self']) => String(pet.battleId || pet.id);

function actionDamageTotal(ctx:BattleEventContext,kind:Category):number {
  const last=ctx.getPlayerState(key) as RecordEntry | undefined;
  return last&&last.round===ctx.roundNumber&&last.actionId===ctx.actionId&&last.sourceId===id(ctx.self)
    ? last.amounts[kind]??0 : 0;
}
export function recordActionDamageKind(ctx:BattleEventContext,data:any):void {
  if(ctx.actionId===undefined||data?.sourceSide!==ctx.actor||
    data.sourceBattleId===undefined||String(data.sourceBattleId)!==id(ctx.self))return;
  const amount=Number(data.receipt?.settledAmount??data.amount);
  const kind=data.damageType;
  if(!Number.isFinite(amount)||amount<=0||!isSkillDamageType(kind)&&!['fixed','percent','true'].includes(kind))return;
  const last=ctx.getPlayerState(key) as RecordEntry|undefined;
  const amounts={...(last?.round===ctx.roundNumber&&last?.actionId===ctx.actionId&&last?.sourceId===id(ctx.self)?last.amounts:undefined)};
  if(isSkillDamageType(kind)){
    amounts.skill=(amounts.skill??0)+amount;
    if(kind==='skill_attack')amounts.attack=(amounts.attack??0)+amount;
  } else {
    const cat=kind as Category;
    amounts[cat]=(amounts[cat]??0)+amount;
  }
  ctx.setPlayerState(key,{round:ctx.roundNumber,actionId:ctx.actionId,sourceId:id(ctx.self),amounts});
}
export function cappedSkillCondition(ctx:BattleEventContext,c:any):boolean|undefined {
  if(c.c!=='action_damage_kind_cmp')return undefined;
  const {kind,op,amount}=c.p, v=actionDamageTotal(ctx,kind);
  if(op==='低於')return v<amount;
  if(op==='不高於')return v<=amount;
  if(op==='高於')return v>amount;
  return v>=amount;
}

export function cappedSkillOperations(addTimer:typeof import('../runtime').addBlockTimer) {
  return {
    outgoing_skill_cap_retaliation: (ctx:BattleEventContext,p:any,st:RunState) => {
      const effect:Limit={cap:p.cap,ratio:p.ratio,sourceSide:ctx.actor,sourceId:id(ctx.self)};
      addTimer(ctx,ctx.targetSide,`技能傷害上限${p.cap}（超過時承受真實傷害）`,p.turns,'turns',
        {outgoingCappedStrike:effect},false,st.sourceKind==='skill'?'turn_effect':'round_counter',true,
        'elf',`outgoingSkillCapStrike:${ctx.targetSide}:${id(ctx.target)}:${ctx.actor}:${id(ctx.self)}:${ctx.skill?.name??''}`);
      return true;
    },
    drain_action_kind: (ctx:BattleEventContext,p:any,st:RunState) => {
      const amount=actionDamageTotal(ctx,p.kind)*p.ratio;
      if(!(amount>0))return false;
      st.lastAmount=queueHpDrain(ctx,ctx.targetSide,amount,p.type,'按技能傷害汲取');
      return st.lastAmount>0;
    },
  };
}

/**
 * 「原始傷害」為套用輸出封頂前同一筆技能傷害，不是 HP 差或超出量。
 * 計時效果掛在原施加時的對手；即使施加者換下也保留來源。反擊是真傷，
 * 沒有再開新行動，不會再被這個技能傷害封頂和反擊遞迴處理。
 */
export function settleOutgoingSkillCap(ctx:BattleEventContext,comp:DamageComputation,raw:number,otherwise=raw):number {
  if(!ctx?.self||!isSkillDamageType(comp.damageCategory)||!(raw>0))return otherwise;
  const offender=id(ctx.self);
  const timer=ctx.actor==='p1'?ctx.p1Timers:ctx.p2Timers;
  const rules=(timer??[]).flatMap(t=>{
    if(!(t.remaining>0)||t.pendingActivation||t.ownerBattleId&&t.ownerBattleId!==offender)return [];
    const rule=t.payload?.block?.outgoingCappedStrike as Limit|undefined;
    return rule?[rule]:[];
  }).sort((x,y)=>x.cap-y.cap||y.ratio-x.ratio);
  const rule=rules[0];
  if(!rule||raw<=rule.cap)return otherwise;
  comp.afterDamage=combineSettlementCallbacks(comp.afterDamage,()=>{
    const offenderElf=ctx.getFullTeam(ctx.actor).find(e=>id(e)===offender);
    if(!offenderElf||checkElfDead(offenderElf))return;
    const source=ctx.getFullTeam(rule.sourceSide).find(e=>id(e)===rule.sourceId);
    const retaliator=source?ctx.contextForElf?.(rule.sourceSide,source):undefined;
    const amount=Math.floor(raw*rule.ratio);
    if(!retaliator||!(amount>0))return;
    if(retaliator.applyTrueDamageToElf)retaliator.applyTrueDamageToElf(ctx.actor,offender,amount,'技能傷害反擊');
    else retaliator.applyTrueDamage(ctx.actor,amount,'技能傷害反擊');
  });
  return Math.min(otherwise,rule.cap);
}

export { CAPPED_SKILL_FIELDS,CAPPED_SKILL_COND_FIELDS,cappedSkillIssue,cappedSkillConditionIssue } from '../../effects/combatUtilityContract';
