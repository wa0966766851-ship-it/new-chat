import type {BattleEventContext as C,BattleSkillHandler} from './types';
import {EffectTiming as E} from './types';
import {OPS,type RunState} from '../blocks/runtime';
import {active,alive,identity,clearStages,boosted,purge,drain,timed,uses,timersFor,restorePp,allStages} from './newElfOperations';
import {getStatuses} from '../utils/battleHelpers';
import {canonicalStatusName} from './statusIdentity';
import {resetHermesStay} from './hermesAura';
import {requestSkillRecalculation} from '../battle/skillRecalculation';
import {claimPpCarriedSlot,isPpConsumption} from './ppConsumptionChain';
import {innateAllowed} from './additionalGate';
const VEIL='hermes_veil_evasion',REACT='hermes_veil_reaction',USE='hermes_veil_use',REGEN='hermes_scroll_regen';
const op=(c:C,name:string,p:any={})=>OPS[name](c,p,{last:null,lastAmount:0,sourceKind:'skill'} as RunState);
function resetFull(c:C){const current=c.getFullTeam(c.actor).find(e=>identity(e)===identity(c.self));if(!current||!alive(current))return;c.updateAnyElf(c.actor,identity(current),{currentHp:current.maxHp});restorePp(c,c.actor,current);}
function reduceStatuses(c:C,side:'p1'|'p2'){
 const elf=active(c,side),all=getStatuses(elf),next=Object.fromEntries(Object.entries(all).map(([n,d])=>[n,Math.max(1,d-2)]));
 c.updateElf(side,{battleStatuses:next,effects:(elf.effects||[]).map(e=>next[canonicalStatusName(e.id)]?{...e,duration:next[canonicalStatusName(e.id)]}:e),battleStatusDuration:elf.battleStatus&&next[canonicalStatusName(elf.battleStatus)]||0});
}
const sumStatus=(c:C,side:'p1'|'p2')=>Object.values(getStatuses(active(c,side))).reduce((n,d)=>n+d,0);
export const HERMES_SKILLS:Record<string,BattleSkillHandler>={
 '滅跡':c=>{
  clearStages(c,c.targetSide,true);
  if(!boosted(active(c,c.targetSide))){resetHermesStay(c);c.applyStatusWithImmunityCheck(c.targetSide,'疲憊',3);}
  for(const side of ['p1','p2'] as const)reduceStatuses(c,side);
  const own=sumStatus(c,c.actor),other=sumStatus(c,c.targetSide);
  if(other>own)c.applyStatusWithImmunityCheck(c.targetSide,'夢囈',3);
  else if(own>other)c.applyStatusWithImmunityCheck(c.targetSide,'噩夢',3);
 },
 '夢隱天幕':c=>{
  op(c,'immune_status_turns',{turns:5,reflect:true,cls:''});
  timed(c,c.actor,VEIL,5,{block:{evade:100,expireBody:[{acts:[{op:'hp_set',p:{side:'self',ratio:1}},{op:'pp_restore',p:{mode:'recover'}}]}]}},false,'skill',true,undefined,'閃避；結束或消除時重置體力與PP');
  timed(c,c.targetSide,REACT,3,{block:{hermesAttackNightmare:{side:c.actor,id:identity(c.self)}}},false,'skill',true,undefined,'使用攻擊技能時噩夢');
  timed(c,c.actor,USE,5,{block:{hermesUseDrain:true}},false,'skill',true,undefined,'使用技能時吸取體力與附加雙系技能傷害');
 },
 '創世殘卷':c=>{
  timed(c,c.actor,REGEN,5,{block:{hermesPostUseRegen:true}},false,'skill',true,undefined,'使用技能後回血與等量百分比傷害');
  uses(c,c.actor,'hermes_scroll_power',2,{block:{nextPowerRatio:2,startAfterActionId:c.actionId}},false,'下2次攻擊技能威力翻倍');
  op(c,'prio_turns',{turns:2,v:3,next:true});
 },
 '夢隱見花枯':c=>{
  if(c.clearTurnEffectsOf(c.targetSide))for(const status of ['沉睡','睡眠','噩夢'])c.applyStatusWithImmunityCheck(c.targetSide,status,3);
  if(!c.applyStatusWithImmunityCheck(c.targetSide,'沉默',3).success){const current=active(c,c.targetSide),maxHp=Math.max(1,current.maxHp-50);c.updateElf(c.targetSide,{maxHp,currentHp:Math.min(current.currentHp,maxHp),calculatedStats:{...current.calculatedStats,hp:maxHp}});}
  purge(c,c.actor);
  if(c.applyStatusWithImmunityCheck(c.actor,'驚醒',3).success)c.setPlayerState('hermesNextStatusEndCure',true);
 },
};
export const HERMES_AFTER_HIT={'滅跡':(c:C,info:{damageDealt:number})=>{
 if(info.damageDealt<300)drain(c,active(c,c.targetSide).maxHp/3,'percent',(_lost,healed)=>{
  if(healed>0){c.applyShield(c.actor,healed);const current=active(c,c.actor);c.updateElf(c.actor,{barrier:(current.barrier||0)+healed});}
 });
}};
export const HERMES_ON_INVALID={'創世殘卷':(c:C)=>{requestSkillRecalculation(c,{powerMultiplier:3});}};
export function runHermesHeldSkills(c:C,event:E,data:any={}){
 if(c.self.isVanished)return;
 if(innateAllowed(c)&&isPpConsumption(event,data))for(const slot of data.consumedSlots){
  if(c.self.skills[slot]?.name==='創世殘卷'&&claimPpCarriedSlot(c,slot))c.applyStatChange(c.actor,allStages(Object.keys(getStatuses(c.self)).length||Object.keys(getStatuses(c.target)).length?2:1));
 }
 if(event===E.ON_STATUS_ENDED&&c.getPlayerState('hermesNextStatusEndCure')){
  c.setPlayerState('hermesNextStatusEndCure',false);
  c.setPlayerState('hermesStatusCureRound',(c.roundNumber||1)+(data.reason==='expired'||data.reason==='transformed'?0:1));
 }
 if(event===E.ROUND_START&&c.getPlayerState('hermesStatusCureRound')!==undefined&&c.getPlayerState('hermesStatusCureRound')<=(c.roundNumber||1)){
  c.setPlayerState('hermesStatusCureRound',undefined);purge(c,c.actor);
 }
 if(event===E.TURN_EFFECTS_CLEARED&&data.removed?.some((t:any)=>t.id===VEIL))resetFull(c);
 const held=timersFor(c,c.actor).filter(t=>t.remaining>0&&!t.pendingActivation&&(!t.ownerBattleId||t.ownerBattleId===identity(c.self)));
 if(event===E.ACTUAL_SKILL_USE){
  c.setPlayerState('hermesHeldPostUsePending',true);
  const reaction=held.find(t=>t.id===REACT)?.payload?.block?.hermesAttackNightmare;
  if(reaction&&data.skill?.category!=='屬性'){
   const caster=c.getFullTeam(reaction.side).find(e=>identity(e)===reaction.id),origin=caster&&c.contextForElf?.(reaction.side,caster);
   origin?.applyStatusWithImmunityCheck(c.actor,'噩夢',3,false,identity(c.self));
  }
  if(held.some(t=>t.id===USE)){
   const factor=c.self.currentHp<c.self.maxHp/2?2:1,targetId=identity(c.target),ownId=identity(c.self);
   c.applyPinkDamage(c.targetSide,350,'夢隱天幕汲取',undefined,undefined,'fixed',{onSettled:r=>{c.applyHealToElf?.(c.actor,ownId,r.settledAmount*factor);}});
   c.applyDamageToElf?.(c.targetSide,targetId,280*factor,'skill_attribute',{elem:'遠古.超能',label:'夢隱天幕'});
  }
 }
 if((event===E.AFTER_ACTION||event===E.ACTION_FAILED)&&c.getPlayerState('hermesHeldPostUsePending')){
  c.setPlayerState('hermesHeldPostUsePending',false);
  if(alive(c.self)&&held.some(t=>t.id===REGEN))c.applyHeal(c.actor,Math.floor(c.self.maxHp/2),{onSettled:r=>{
   if(r.hpGained>0)c.applyPinkDamage(c.targetSide,r.hpGained,'創世殘卷回響',undefined,undefined,'percent',{percentBasis:{base:c.self.maxHp,ratio:r.hpGained/c.self.maxHp}});
  }});
 }
 if(event===E.AFTER_ACTION&&data.isCrit)c.setPlayerState('hermesCritRound',c.roundNumber);
 if(event===E.BEFORE_DAMAGE){
  const comp=data.damageComp||data;
  if(!comp.isIncoming&&comp.damageCategory==='skill_attack'&&c.skill?.name==='夢隱見花枯'&&(comp.isCrit||c.getPlayerState('hermesCritRound')===c.roundNumber))comp.increasePercent+=1.5;
 }
}
