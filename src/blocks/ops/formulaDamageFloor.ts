import type {BattleEventContext} from '../../effects/types';
import type {Elf} from '../../types';

export const FORMULA_DAMAGE_FLOOR_KEY='formulaDamageFloorThisAction';
export const FORMULA_DAMAGE_FLOOR_FIELDS={formula_damage_floor:['amount']} as const;
export function formulaDamageFloorIssue(op:string,p:any,trig?:string):string|null {
 if(op!=='formula_damage_floor')return null;
 if(!['use','self_skill','self_attack'].includes(trig||''))return '公式最低傷害需在本次技能公式前設定';
 if(!Number.isSafeInteger(p.amount)||p.amount<=0)return '公式最低傷害需正安全整數';
 return null;
}
export function formulaDamageFloorOperations(){return {
 formula_damage_floor:(ctx:BattleEventContext,p:{amount:number})=>{
  if(ctx.actionId===undefined||formulaDamageFloorIssue('formula_damage_floor',p,'use'))return false;
  const ownerBattleId=ctx.self.battleId||ctx.self.id,previous=ctx.getPlayerState(FORMULA_DAMAGE_FLOOR_KEY);
  const old=previous?.actionId===ctx.actionId&&previous.ownerBattleId===ownerBattleId?previous.amount:0;
  ctx.setPlayerState(FORMULA_DAMAGE_FLOOR_KEY,{actionId:ctx.actionId,ownerBattleId,amount:Math.max(old,p.amount)});
  return true;
 },
};}
/** Formula stage only: later reductions, caps, immunity and shields remain intact. */
export function applyFormulaDamageFloor(base:number,registry:any,actor:Elf,actionId?:number,canDamage=true):number {
 const record=registry?.[FORMULA_DAMAGE_FLOOR_KEY];
 if(!canDamage||actionId===undefined||record?.actionId!==actionId||record.ownerBattleId!==(actor.battleId||actor.id)
  ||!Number.isSafeInteger(record.amount)||record.amount<=0)return base;
 return Math.max(base,record.amount);
}
