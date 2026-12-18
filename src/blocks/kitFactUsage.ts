import type { BattleEventContext } from '../effects/types';
import type { Elf } from '../types';

/** New fact families are recorded only in battles that request them. */
export const KIT_FACT = { phaseAttack:1, roundDamage:2, actionDamage:4 } as const;
const cache = new WeakMap<readonly unknown[],number>();
const keys:Record<string,number> = {
  phase_attack_used: KIT_FACT.phaseAttack,
  round_attack_receipt: KIT_FACT.roundDamage,
  received_action_skill_damage: KIT_FACT.roundDamage,
  action_damage_kind_cmp: KIT_FACT.actionDamage,
  drain_action_kind: KIT_FACT.actionDamage,
};
function scan(value:unknown,depth:number):number {
  if(!value || typeof value!=='object' || depth>24)return 0;
  if(Array.isArray(value))return value.reduce((flags,x)=>flags|scan(x,depth+1),0);
  const o=value as Record<string, unknown>;
  const direct=keys[String(o.c||o.op)]||0;
  return Object.values(o).reduce<number>((flags,x)=>flags|scan(x,depth+1),direct);
}
function kitFlags(kit:unknown):number {
  if(!Array.isArray(kit))return 0;
  let val=cache.get(kit);
  if(val===undefined){val=scan(kit,0);cache.set(kit,val);}
  return val;
}
export function elfUsesKitFact(elf:Elf,flag:number):boolean {
  return (kitFlags(elf?.soulMark?.kit)&flag)!==0 || !!elf?.skills?.some(skill=>(kitFlags(skill.kit)&flag)!==0);
}
export function battleUsesKitFact(ctx:BattleEventContext,flag:number):boolean {
  return !!ctx.getFullTeam?.(ctx.actor)?.some(elf=>elfUsesKitFact(elf,flag))||
    !!ctx.getFullTeam?.(ctx.targetSide)?.some(elf=>elfUsesKitFact(elf,flag));
}
