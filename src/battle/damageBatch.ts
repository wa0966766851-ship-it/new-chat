import type {BattleEventContext,DamageCategory} from '../effects/types';
import {transferredDamageTargets} from './damageTargeting';
export interface DamageTargetRequest {side:'p1'|'p2';id:string;amount:number;type:DamageCategory;options?:Parameters<NonNullable<BattleEventContext['applyDamageToElf']>>[4]}
/** 同一段多目標傷害先取得完整目標集合，再無放回抽取己方；保留每筆數值、分類與回呼。 */
export function applyDamageBatch(ctx:BattleEventContext,requests:DamageTargetRequest[]):number[]{
 const enemy=requests.filter(r=>r.side!==ctx.actor),first=enemy[0];
 const mapped=first?transferredDamageTargets(ctx.self,ctx.actor,first.side,ctx.getFullTeam(ctx.actor),new Set(enemy.map(r=>`${r.side}:${r.id}`)).size,ctx.rng||Math.random):null;
 const ids=new Map<string,string>();let next=0;
 if(mapped)for(const r of enemy){const key=`${r.side}:${r.id}`;if(!ids.has(key)&&next<mapped.length){const target=mapped[next++];ids.set(key,target.battleId||target.id);}}
 return requests.map(r=>{if(mapped&&r.side!==ctx.actor){const id=ids.get(`${r.side}:${r.id}`);return id?ctx.applyDamageToElf?.(ctx.actor,id,r.amount,r.type,r.options)||0:0;}
  return ctx.applyDamageToElf?.(r.side,r.id,r.amount,r.type,r.options)||0;});
}
