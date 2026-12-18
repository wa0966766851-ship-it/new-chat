import type {BattleEventContext} from '../../effects/types';
import type {Elf} from '../../types';
import {recordConsecutiveUse} from '../../effects/sequenceClosureOperations';
import {queueActionPowerAdd} from '../../battle/actionDamageModifiers';

export const CONSECUTIVE_POWER_FIELDS={consecutive_power:['step','cap']} as const;
export function consecutivePowerIssue(p:any,trig?:string):string|null{
 if(!['use','self_skill','self_attack'].includes(trig||''))return '連續威力需在本次技能公式前設定';
 if(!Number.isSafeInteger(p.step)||p.step<=0||!Number.isSafeInteger(p.cap)||p.cap<=0)return '連續威力增量與上限需正安全整數';
 return null;
}
export function consecutivePowerOperations(){return {consecutive_power:(ctx:BattleEventContext,p:{step:number;cap:number})=>{
 if(ctx.actionId===undefined||!ctx.skill||consecutivePowerIssue(p,'use'))return false;
 const old=ctx.getPlayerState('powerCapThisAction'),ownerBattleId=ctx.self.battleId||ctx.self.id;
 if(old?.actionId===ctx.actionId&&old.ownerBattleId===ownerBattleId)return true;
 recordConsecutiveUse(ctx);
 const count=ctx.getPlayerState('skillUseSequence')?.count||1;
 const keys:string[]=ctx.getPlayerState('clearOnSwitch')||[];
 if(!keys.includes('skillUseSequence'))ctx.setPlayerState('clearOnSwitch',[...keys,'skillUseSequence']);
 queueActionPowerAdd(ctx,Math.min(p.cap,ctx.skill.power+Math.max(0,count-1)*p.step)-ctx.skill.power);
 ctx.setPlayerState('powerCapThisAction',{actionId:ctx.actionId,ownerBattleId,cap:p.cap});
 return true;
}};}
/** 最終威力上限，在所有威力加值／倍率後套用，絕不沿用至下一次行動或另一個體。 */
export function capActionPower(power:number,registry:any,actor:Elf,actionId?:number):number{
 const v=registry?.powerCapThisAction;
 return actionId!==undefined&&v?.actionId===actionId&&v.ownerBattleId===(actor.battleId||actor.id)?Math.min(power,v.cap):power;
}
