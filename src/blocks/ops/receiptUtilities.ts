import type { BattleEventContext } from '../../effects/types';
import { EffectTiming } from '../../effects/types';
import type { RunState } from '../runtime';
import { reportFatalResult } from '../../battle/fatalHold';
import { teamAuraChanges } from '../../battle/teamElementalAura';
import { isNonTrueDamageType, isSkillDamageType } from '../../battle/damageSemantics';
import { multiplyDamageReduction } from '../../battle/damageReduction';
import { checkElfDead } from '../../battle/elfAlive';
import { getMaxPp } from '../../utils/battleHelpers';
import { changePp } from '../../effects/newElfOperations';

const cmp = (a:number,op:string,b:number) => op === '高於' ? a > b : op === '不小於' ? a >= b : op === '等於' ? a === b : op === '不高於' ? a <= b : a < b;
const id = (e: any) => String(e?.battleId || e?.id || '');
const guardKey = (ctx:BattleEventContext,key:string) => 'roundDamageAllowance:'+id(ctx.self)+':'+key;
const boostKey = (ctx:BattleEventContext,key:string) => 'battleDamageAccumulated:'+id(ctx.self)+':'+key;
type Side = 'p1'|'p2';
const current = (ctx:BattleEventContext,side:Side)=>side==='p1'?ctx.activeP1:ctx.activeP2;
const live = (ctx:BattleEventContext,side:Side)=> (ctx.getFullTeam(side)||[]).find(e=>id(e)===id(current(ctx,side)))||current(ctx,side);
const pink = { '固定':'fixed','百分比':'percent' } as const;

type ById = Record<string,number>;
export function recordRoundDamageReceipt(ctx:BattleEventContext,event:string,data:any) {
  if(event!==EffectTiming.ON_DAMAGED||!data||(data.targetSide&&data.targetSide!==ctx.actor))return;
  const amount=Number(data.receipt?.settledAmount??data.settledDamage??data.amount);
  const owner=id(ctx.self);
  if(!(amount>0)||!Number.isFinite(amount)||!owner||!isSkillDamageType(data.damageType))return;
  if(data.damageType==='skill_attack'&&!data.typedSkill){
    const prev=ctx.getPlayerState('roundAttackDamageReceipt') as {round:number;byId:ById}|undefined;
    const byId=prev?.round===ctx.roundNumber?prev.byId:{};
    ctx.setPlayerState('roundAttackDamageReceipt',{round:ctx.roundNumber,byId:{...byId,[owner]:(byId[owner]||0)+amount}});
  }
  // Only the attacker action that actually caused this damage may satisfy "after the opponent uses a skill".
  if(data.sourceSide===ctx.targetSide&&ctx.actionId!==undefined){
    const prev=ctx.getPlayerState('receivedActionSkillDamageReceipt') as {actionId:number;byId:ById}|undefined;
    const byId=prev?.actionId===ctx.actionId?prev.byId:{};
    ctx.setPlayerState('receivedActionSkillDamageReceipt',{actionId:ctx.actionId,byId:{...byId,[owner]:(byId[owner]||0)+amount}});
  }
}
export function receiptUtilityEvalCondition(ctx:BattleEventContext,c:Record<string,any>):boolean|undefined {
  const p=c.p||{};
  if(c.c==='round_attack_receipt'){
    const sides:Side[]=p.who==='either'?[ctx.actor,ctx.targetSide]:[p.who==='self'?ctx.actor:ctx.targetSide];
    return sides.some(side=>{
      const record=side===ctx.actor?ctx.getPlayerState('roundAttackDamageReceipt'):ctx.getOpponentState('roundAttackDamageReceipt');
      const elf=current(ctx,side);
      return !!elf&&cmp(record?.round===ctx.roundNumber?record.byId[id(elf)]||0:0,p.op,p.amount);
    });
  }
  if(c.c==='received_action_skill_damage'){
    const record=ctx.getPlayerState('receivedActionSkillDamageReceipt');
    return cmp(ctx.actionId!==undefined&&record?.actionId===ctx.actionId?record.byId[id(ctx.self)]||0:0,p.op,p.amount);
  }
}
export function receiptUtilityOperations(h:{runAct:typeof import('../runtime').runAct;addBlockTimer:typeof import('../runtime').addBlockTimer}) {
  return {
    round_damage_guard_enable:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const key=guardKey(ctx,p.key), state=ctx.getPlayerState(key);
      const round=ctx.roundNumber, action=ctx.actionId;
      if(action===undefined)return false;
      if(st.event?.trig==='opp_used_skill'){
        ctx.setPlayerState(key,{round,armedAction:action,active:state?.round===round&&state.active,used:state?.round===round?state.used:0});
        return true;
      }
      if(state?.round!==round||state.armedAction!==action)return false;
      ctx.setPlayerState(key,{...state,active:true});
      return true;
    },
    round_damage_guard_apply:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const comp=st.event?.data?.damageComp||st.event?.data;
      if(!comp?.isIncoming||!isNonTrueDamageType(comp.damageCategory)||comp.pure||!(comp.base>0)||!(comp.multiplier>0))return false;
      const key=guardKey(ctx,p.key),state=ctx.getPlayerState(key);
      const limit=Math.min(p.max,p.base+(p.aura?teamAuraChanges(ctx,p.aura):0));
      if(!state?.active||state.round!==ctx.roundNumber||state.used>=limit)return false;
      if(!(multiplyDamageReduction(comp,1-p.ratio)>0))return false;
      ctx.setPlayerState(key,{...state,used:state.used+1});
      return true;
    },
    turn_ignore_opp_boost_now:(ctx:BattleEventContext)=>{
      ctx.setPlayerState('ignoreOppBuffThisAction',true);
      h.addBlockTimer(ctx,ctx.actor,'當回合無視能力提升',1,'turns',{
        trig:'self_skill',body:[{acts:[{op:'ignore',p:{what:'能力提升'},label:'無視對手能力提升'}]}],sourceKind:'soul',
      },false,'round_counter',true,'elf','turn-ignore-boost:'+ctx.actor+':'+id(ctx.self));
      return true;
    },
    turn_attachment_lock_now:(ctx:BattleEventContext)=>{
      h.addBlockTimer(ctx,ctx.targetSide,'附加失效',1,'turns',{addInvalid:'all'},false,'round_counter',true);
      return true;
    },
    drain_flat_hp_threshold:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const holder=live(ctx,ctx.actor);
      const mult=holder.currentHp<holder.maxHp*p.doubleBelow?2:1;
      return h.runAct(ctx,{op:'drain',p:{flat:p.amount*mult},label:'吸取固定體力'},st);
    },
    heal_with_receipt:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const recipient=ctx.self,target=ctx.target, owner=id(recipient),targetId=id(target);
      const mult=p.doubleBelow&&recipient.currentHp<recipient.maxHp*p.doubleBelow?2:1;
      const amount=Math.floor(recipient.maxHp*p.ratio*mult);
      if(!amount||checkElfDead(recipient))return false;
      const onSettled=(receipt:import('../../battle/settlementReceipt').SettlementReceipt)=>{
        if(receipt.targetBattleId!==owner||!(receipt.hpGained>0)||id(current(ctx,ctx.actor))!==owner)return;
        const gained=receipt.hpGained;
        if(p.shield)ctx.applyShield(ctx.actor,gained);
        if(p.barrier)h.runAct(ctx,{op:'barrier_add',p:{side:'self',flat:gained},label:'恢復量等值護罩'},st);
        if(p.damageType&&id(current(ctx,ctx.targetSide))===targetId){
          if(p.damageType==='真實')ctx.applyTrueDamage(ctx.targetSide,gained);
          else ctx.applyPinkDamage(ctx.targetSide,gained,undefined,undefined,undefined,pink[p.damageType as keyof typeof pink]);
        }
      };
      if(ctx.applyHealToElf)ctx.applyHealToElf(ctx.actor,owner,amount,{onSettled});
      else ctx.applyHeal(ctx.actor,amount,{onSettled});
      return true;
    },
    bench_hp_damage_per_receipt:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const count=st.lastAmount;
      if(!(Number.isSafeInteger(count)&&count>0)||!ctx.applyDamageToElf)return false;
      const sides:Side[]=p.side==='both'?[ctx.actor,ctx.targetSide]:[p.side==='self'?ctx.actor:ctx.targetSide];
      const targets=sides.flatMap(side=>(ctx.getFullTeam(side)||[]).filter(e=>!checkElfDead(e)&&id(e)!==id(current(ctx,side))).map(elf=>({side,elf})));
      // Each untriggered effect is a separate damage request, not one combined hit.
      for(let i=0;i<count;i++)for(const {side,elf} of targets){
        const now=(ctx.getFullTeam(side)||[]).find(e=>id(e)===id(elf));
        if(!now||checkElfDead(now)||id(now)===id(current(ctx,side)))continue;
        const amount=Math.floor(now.maxHp*p.ratio);
        if(amount>0)ctx.applyDamageToElf(side,id(now),amount,p.type==='真實'?'true':pink[p.type as keyof typeof pink],{label:'場下傷害',applyTypeMatchup:false});
      }
      return targets.length>0;
    },
    pp_zero_highest_capacity:(ctx:BattleEventContext)=>{
      const elf=live(ctx,ctx.targetSide);
      if(!elf?.skills.length)return false;
      const caps=elf.skills.map(s=>getMaxPp(s,elf));
      const index=caps.indexOf(Math.max(...caps));
      if(index<0||elf.skills[index].pp<=0)return false;
      changePp(ctx,ctx.targetSide,elf,(s,i)=>i===index?0:s.pp,false,'clear');
      return true;
    },
    entry_fatal_rebirth:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const elf=ctx.self,owner=id(elf),key='enteredRebirth:'+owner+':'+p.key;
      if(!owner||elf.isVanished||!(elf.maxHp>0))return false;
      const state=ctx.getPlayerState(key);
      if(st.event?.trig==='entrance'){
        if(state!==undefined)return false;
        ctx.setPlayerState(key,'ready');
        return true;
      }
      if(st.event?.trig!=='fatal'||state!=='ready')return false;
      ctx.setPlayerState(key,'spent');
      ctx.updateAnyElf(ctx.actor,owner,{currentHp:Math.max(1,Math.floor(elf.maxHp*p.hpRatio))});
      if(p.restorePp){
        const latest=(ctx.getFullTeam(ctx.actor)||[]).find(e=>id(e)===owner)||elf;
        changePp(ctx,ctx.actor,latest,s=>getMaxPp(s,latest),true,'restore');
      }
      reportFatalResult(ctx,'rebirth');
      st.survived=true;
      ctx.addLog('✨ 【'+elf.name+'】重生了！','effect');
      return true;
    },
    battle_damage_accumulate:(ctx:BattleEventContext,p:any)=>{
      const key=boostKey(ctx,p.key);
      ctx.setPlayerState(key,(Number(ctx.getPlayerState(key))||0)+p.ratio);
      return true;
    },
    battle_damage_apply:(ctx:BattleEventContext,p:any,st:RunState)=>{
      const comp=st.event?.data?.damageComp||st.event?.data;
      const boost=Number(ctx.getPlayerState(boostKey(ctx,p.key)));
      if(!comp||comp.isIncoming||comp.pure||!(boost>0)||!p.types.includes(comp.damageCategory))return false;
      comp.increasePercent+=boost;
      return true;
    },
  };
}

export { RECEIPT_UTILITY_ACTION_FIELDS,RECEIPT_UTILITY_CONDITION_FIELDS,receiptUtilityActionIssue,receiptUtilityConditionIssue } from '../../effects/combatUtilityContract';
