/** Status behavior works for every holder, independently of Hermes being present. */
import type {BattleEventContext as C} from './types';
import {EffectTiming as E} from './types';
import type {Elf} from '../types';
import {getStatuses} from '../utils/battleHelpers';
import {effectiveStatusTable} from '../battle/statusRules';
import {settlePpChanges} from '../battle/ppTransitions';
import {skillSlot} from '../battle/skillSlot';
import {changePp,identity} from './newElfOperations';
import {clearStatuses} from './semanticOperations';
import {normalizeDamageType} from '../battle/damageSemantics';
export function predictedDeferredPpLoss(elf:Elf,slot:number):number{
 if(slot<0||!elf.skills[slot])return 0;
 const before=Math.max(0,elf.skills[slot].pp),skills=elf.skills.map((s,i)=>i===slot?{...s,pp:Math.min(0,s.pp)}:s);
 const after=settlePpChanges(elf,skills).patch.skills![slot].pp;
 return Math.max(0,before-after);
}
const ownStatus=(c:C,n:string)=>Number(effectiveStatusTable(c.self.statusRules,getStatuses(c.self))[n])>0;
function convert(c:C,from:string,to:string){
 c.setPlayerState('statusConversionInProgress',from);
 try{clearStatuses(c,c.actor,c.self,n=>n===from);c.applyStatusWithImmunityCheck(c.actor,to,3,false,identity(c.self));}
 finally{c.setPlayerState('statusConversionInProgress',undefined);}
}
export function runHermesStatuses(c:C,event:E,data:any={}){
 if(c.self.isVanished)return;
 const alert=ownStatus(c,'驚醒'),dream=ownStatus(c,'夢囈');
 if(event===E.BEFORE_SKILL&&data.ppCostComp){
  const deferred=alert&&(data.skill||c.skill)?.category!=='屬性';
  c.setPlayerState('alertDeferredAction',deferred?c.actionId:undefined);
  if(deferred)data.ppCostComp.multiplier=0;
 }
 if(alert&&event===E.MODIFY_POWER&&!data.isIncoming&&data.skill?.category!=='屬性'&&(c.actionId===undefined||c.getPlayerState('alertDeferredAction')===c.actionId)){
  data.powerComp.power+=25*predictedDeferredPpLoss(c.self,skillSlot(c.self,data.skill));
 }
 if(alert&&event===E.ACTUAL_SKILL_USE&&data.skill?.category!=='屬性'){
  c.setPlayerState('alertDeferredAction',c.actionId);
  c.setPlayerState('alertAttackUsed',true);
  const slot=skillSlot(c.self,data.skill);
  if(slot>=0)c.setPlayerState('deferredAllPpSlots',[...new Set([...(c.getPlayerState('deferredAllPpSlots')||[]),slot])]);
 }
 // Pending costs survive status removal or switching; the actual user still pays them once.
 if(event===E.ROUND_END){
  const slots:number[]=c.getPlayerState('deferredAllPpSlots')||[];
  if(slots.length){c.setPlayerState('deferredAllPpSlots',undefined);changePp(c,c.actor,c.self,(s,i)=>slots.includes(i)?Math.min(0,s.pp):s.pp,false,'normal_cost');}
 }
 if(event===E.ON_STATUS_ENDED&&data.status==='驚醒'){
  const used=!!c.getPlayerState('alertAttackUsed');c.setPlayerState('alertAttackUsed',undefined);
  for(const name of used?['疲憊']:['臣服','害怕'])c.applyStatusWithImmunityCheck(c.actor,name,3,false,identity(c.self));
 }
 if(dream&&event===E.AFTER_DAMAGE){
  const type=normalizeDamageType(data);
  if(type!=='true'&&type!=='potion_backlash'&&Math.max(Number(data.amount)||0,Number(data.damage)||0,Number(data.hpReduced)||0)>0)convert(c,'夢囈','睡眠');
 }
 if(event===E.ON_STATUS_ENDED&&data.status==='夢囈'&&data.reason==='expired'&&c.getPlayerState('statusConversionInProgress')!=='夢囈'){
  c.applyStatusWithImmunityCheck(c.actor,'沉睡',3,false,identity(c.self));
 }
}
