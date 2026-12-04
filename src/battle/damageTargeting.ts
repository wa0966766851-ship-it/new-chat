import type {Elf} from '../types';
import {StatusRegistry} from '../effects/statusRegistry';
import {getEffectiveStatuses} from '../utils/battleHelpers';
import {checkElfDead} from './elfAlive';
export const hasDamageTargetTransfer=(source:Elf)=>Object.entries(getEffectiveStatuses(source)).some(([name,n])=>n>0&&StatusRegistry[name]?.mechanics.some(m=>m.type==='DAMAGE_TARGET_TRANSFER'));
/** 在任何免疫／受傷結算前改選目標；無傷害歸零、免疫事件或改寫傷害分類。無放回且死亡／消逝者不入池。 */
export function transferredDamageTargets(source:Elf,sourceSide:'p1'|'p2',originalSide:'p1'|'p2',team:Elf[],targetCount:number,rng:()=>number):Elf[]|null{
 if(sourceSide===originalSide||!hasDamageTargetTransfer(source))return null;
 const pool=team.filter(e=>!checkElfDead(e)&&!e.isVanished),out:Elf[]=[];
 const n=Math.min(pool.length,Math.max(0,Math.floor(targetCount)));
 for(let i=0;i<n;i++){const r=rng();const at=Number.isFinite(r)?Math.min(pool.length-1,Math.max(0,Math.floor(r*pool.length))):0;out.push(pool.splice(at,1)[0]);}
 return out;
}
