import type {BattleEventContext as C,BattleSkillHandler,DamageComputation} from './types';
import {EffectTiming as E} from './types';
import {active,alive,identity,changePp,restorePp} from './newElfOperations';
import {getMaxPp} from '../utils/battleHelpers';
import {clearStatuses} from './semanticOperations';
import {armFatalSeal} from '../battle/fatalSeal';
import {reportFatalResult} from '../battle/fatalHold';
import {innateAllowed} from './additionalGate';
import {isSkillDamageType} from '../battle/damageSemantics';
const FIRST='神殞.無終奇談',SECOND='神殞.碎夢無疆';
const field=(c:C)=>identity(active(c,c.actor))===identity(c.self);
// 最小描述／註冊表工具 context 不一定有 getFullTeam（sharedSoulLifecycle 只保證 self.skills／activeP1／P2／
// playerState 讀寫）。沒有全隊查詢時退回 ctx.self，不要讓整條生命週期在傷害鉤子裡拋錯。
const current=(c:C)=>(typeof c.getFullTeam==='function'?c.getFullTeam(c.actor).find(e=>identity(e)===identity(c.self)):undefined)||c.self;
function clearNightmares(c:C){for(const side of ['p1','p2'] as const)clearStatuses(c,side,active(c,side),n=>n==='噩夢');}
function prioritySuccess(c:C){
 if(c.getPlayerState('hermesPriorityAppliedRound')===c.roundNumber)return;
 c.setPlayerState('hermesPriorityAppliedRound',c.roundNumber);
 clearNightmares(c);for(const side of [c.actor,c.targetSide])c.applyStatusWithImmunityCheck(side,'驚醒',3);
}
function reductionSuccess(c:C){
 if(c.getPlayerState('hermesReductionAppliedAction')===c.actionId)return;
 c.setPlayerState('hermesReductionAppliedAction',c.actionId);
 clearNightmares(c);c.applyStatusWithImmunityCheck(c.targetSide,'夢囈',3);
}
function restoreFifths(c:C){
 let restored=0;
 for(const side of [c.actor,c.targetSide]){
  const elf=active(c,side);restored+=changePp(c,side,elf,s=>s.isFifthSkill?getMaxPp(s,elf):s.pp,true).restored;
 }
 if(restored>0)for(const side of [c.actor,c.targetSide])c.applyStatusWithImmunityCheck(side,'沉默',3);
}
export const HERMES_FIFTH_SKILLS:Record<string,BattleSkillHandler>={
 [FIRST]:c=>{if(c.getPlayerState('hermesPriorityIgnoredRound')===c.roundNumber)prioritySuccess(c);},
 [SECOND]:c=>{c.setPlayerState('hermesIgnoreReductionAction',c.actionId);},
};
export function runHermesFifths(c:C,event:E,data:any={}){
 const elf=current(c),first=elf.skills.find(s=>s.name===FIRST),second=elf.skills.find(s=>s.name===SECOND);
 if(event===E.ON_SWITCH_OUT){
  if(second)c.updateAnyElf(c.actor,identity(elf),{skills:elf.skills.map(s=>s.name===SECOND?{...s,ppRecoveryLockedUntilSwitch:undefined,zeroPpGrantsUnrestricted:undefined}:s)});
  c.setPlayerState('hermesPrioritySelection',undefined);return;
 }
 if(elf.isVanished)return;
 if(event===E.ACTION_PHASE_ENTER&&data.actingSide===c.actor&&data.skill?.isFifthSkill&&c.getPlayerState('hermesFifthBlockedRound')===c.roundNumber){
  c.setPlayerState('actionPreventedRound',c.roundNumber);
 }
 if(!field(c))return;
 if(event===E.SKILL_SELECTED||event===E.BEFORE_TURN_RESOLVE){
  const selected=event===E.SKILL_SELECTED?data.skill:c.skill;
  c.setPlayerState('hermesPrioritySelection',selected?.name===FIRST&&innateAllowed(c)?{round:c.roundNumber,id:identity(elf)}:undefined);
 }
 if(event===E.FINALIZE_PRIORITY){
  const comp=data.priorityComp,own=c.getPlayerState('hermesPrioritySelection'),enemy=c.getOpponentState('hermesPrioritySelection');
  if(own?.round===c.roundNumber&&own.id===identity(elf)&&innateAllowed(c)&&(comp.base<0||comp.bonus<0)){
   comp.base=Math.max(0,comp.base);comp.bonus=Math.max(0,comp.bonus);c.setPlayerState('hermesPriorityIgnoredRound',c.roundNumber);prioritySuccess(c);
  }
  if(enemy?.round===c.roundNumber&&enemy.id===identity(active(c,c.targetSide))&&(comp.base>0||comp.bonus>0)){
   const owner=c.contextForElf?.(c.targetSide,active(c,c.targetSide));
   if(owner&&innateAllowed(owner)){comp.base=Math.min(0,comp.base);comp.bonus=Math.min(0,comp.bonus);owner.setPlayerState('hermesPriorityIgnoredRound',c.roundNumber);prioritySuccess(owner);}
  }
 }
 if(!innateAllowed(c))return;
 if(event===E.ON_ENTRANCE){
  if(first)restoreFifths(c);
  if(second){
   c.updateAnyElf(c.actor,identity(elf),{skills:current(c).skills.map(s=>s.name===SECOND?{...s,ppRecoveryLockedUntilSwitch:true,zeroPpGrantsUnrestricted:true}:s)});
   for(const side of [c.actor,c.targetSide])changePp(c,side,active(c,side),s=>s.isFifthSkill?0:s.pp,false,'clear');
   c.setOpponentState('hermesFifthBlockedRound',c.roundNumber);
  }
 }
 if(event===E.FATAL_RESIST&&first&&first.pp>=getMaxPp(first,elf)&&alive(elf)){
  // Spend before restoration; rebirth is not a fatal-HP hold and opens no same-round hold window.
  for(const side of [c.actor,c.targetSide])changePp(c,side,active(c,side),s=>s.isFifthSkill?0:s.pp,false,'normal_cost');
  const latest=current(c);c.updateAnyElf(c.actor,identity(latest),{currentHp:latest.maxHp});restorePp(c,c.actor,current(c));
  reportFatalResult(c,'rebirth');
  const ownId=identity(elf),enemyId=identity(active(c,c.targetSide));
  c.afterDamageChain?.(settled=>{
   if(identity(active(settled,c.actor))===ownId)settled.expel?.(c.actor);
   if(identity(active(settled,c.targetSide))===enemyId)settled.expel?.(c.targetSide);
  });
  c.addLog('神殞.無終奇談：消耗雙方第五技能PP後重生，重置體力與PP，驅逐雙方在場精靈。','effect');
  return true;
 }
 if(event===E.ACTUAL_SKILL_USE&&data.skill?.name===SECOND)c.setPlayerState('hermesIgnoreReductionAction',c.actionId);
 if(event===E.BEFORE_DAMAGE){
  const comp:DamageComputation&{isIncoming?:boolean}=data.damageComp||data;
  if(!comp.isIncoming&&isSkillDamageType(comp.damageCategory)&&c.skill?.name===SECOND&&c.getPlayerState('hermesIgnoreReductionAction')===c.actionId){
   comp.beforeFinalDamage??=[];
   comp.beforeFinalDamage.push(()=>{
    // Damage immunity / zero outgoing damage is separate from ordinary reduction.
    const percent=comp.decreasePercent>0&&comp.decreasePercent<1,product=comp.multiplierReductionProduct??1;
    const factor=product>0&&product<1,flat=(comp.flatReduction||0)>0;
    if(!percent&&!factor&&!flat)return;
    if(percent)comp.decreasePercent=0;
    if(factor){comp.multiplier/=product;comp.multiplierReductionProduct=1;}
    if(flat)comp.flatReduction=0;
    reductionSuccess(c);
   });
  }
 }
 if(event===E.ON_KILL)c.setPlayerState('hermesKilledRound',c.roundNumber);
 if(event===E.ROUND_END&&second?.pp===0&&alive(elf)&&alive(active(c,c.targetSide))&&c.getPlayerState('hermesKilledRound')!==c.roundNumber){
  const target=active(c,c.targetSide);
  if(target.currentHp<elf.maxHp*.3)c.applyInstantKill?.(c.targetSide,SECOND);
  else armFatalSeal(c,c.targetSide,target,SECOND);
 }
}
