/** Bag passive: death does not remove ownership; disappearance does. */
import type {BattleEventContext as C} from './types';
import type {ObservedStateChange} from '../battle/observedState';
import {withObservedStateOrigin} from '../battle/observedState';
import {active,identity,changePp} from './newElfOperations';
import {getMaxPp} from '../utils/battleHelpers';
export const HERMES_PP_ORIGIN='hermes-pp-restoration';
export const HERMES_NEXT_USE='hermesNextUseDamage';
export function handleHermesPpChange(c:C,change:ObservedStateChange){
 const holder=c.getFullTeam(c.actor).find(e=>identity(e)===identity(c.self));
 if(!holder||holder.isVanished||change.origin===HERMES_PP_ORIGIN||!change.changedSlots.length)return;
 const changedIsActive=identity(active(c,change.side))===change.targetBattleId;
 if(!changedIsActive&&!(change.side===c.actor&&change.targetBattleId===identity(holder)))return;
 for(const slot of change.changedSlots){
  const own=active(c,c.actor),enemy=active(c,c.targetSide);
  const current=c.getFullTeam(c.actor).find(e=>identity(e)===identity(own));
  if(!current||current.isVanished||current.currentHp<=0)continue;
  const origin=c.contextForElf?.(c.actor,current)||c;
  // Set before recovery/damage callbacks, so one external PP change grants one next-use effect.
  origin.setOpponentState(HERMES_NEXT_USE,{sourceSide:c.actor,sourceId:identity(holder),targetId:identity(enemy)});
  origin.applyHeal(c.actor,Math.floor(current.maxHp/2),{onSettled:receipt=>{
   if(receipt.hpGained>0)origin.applyPinkDamage(c.targetSide,receipt.hpGained,'界主·PP回響',undefined,undefined,'percent',{
    percentBasis:{base:current.maxHp,ratio:receipt.hpGained/current.maxHp},
   });
  }});
  const latest=c.getFullTeam(c.actor).find(e=>identity(e)===identity(current));
  if(latest?.skills[slot])withObservedStateOrigin(HERMES_PP_ORIGIN,()=>changePp(origin,c.actor,latest,(skill,i)=>i===slot?Math.min(getMaxPp(skill,latest),skill.pp+Math.ceil(getMaxPp(skill,latest)/2)):skill.pp,true));
 }
}
/** The delayed hit belongs to the original caster and keeps its typed skill damage category. */
export function consumeHermesNextUse(c:C){
 const pending=c.getPlayerState(HERMES_NEXT_USE);
 if(!pending||pending.targetId!==identity(c.self))return;
 c.setPlayerState(HERMES_NEXT_USE,undefined);
 const source=c.getFullTeam(pending.sourceSide).find(e=>identity(e)===pending.sourceId);
 const origin=source&&c.contextForElf?.(pending.sourceSide,source);
 origin?.applyDamageToElf?.(c.actor,identity(c.self),350,'skill_attribute',{elem:'遠古.超能',label:'界主·技能回響',applyTypeMatchup:true});
}
