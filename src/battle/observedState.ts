import type {Elf} from '../types';
import {getStatuses} from '../utils/battleHelpers';
export const PANEL_KEYS=['hp','atk','def','spatk','spdef','speed'] as const;
export interface ObservedElfState {pp:number[];stages:Record<string,number>;panel:Record<string,number>;statuses:Record<string,number>;shield:number;barrier:number}
export interface ObservedStateChange {side:'p1'|'p2';targetBattleId:string;before:ObservedElfState;after:ObservedElfState;changedSlots:number[];panelDelta:number;stagesChanged:boolean;statusesChanged:boolean;origin?:string}
let origin:string|undefined;
export function withObservedStateOrigin<T>(tag:string,run:()=>T):T{const previous=origin;origin=tag;try{return run();}finally{origin=previous;}}
const equalMap=(a:Record<string,number>,b:Record<string,number>)=>Object.keys({...a,...b}).every(k=>(a[k]||0)===(b[k]||0));
function snapshot(elf:Elf):ObservedElfState{return {pp:elf.skills.map(s=>s.pp),stages:{...elf.statStages},panel:Object.fromEntries(PANEL_KEYS.map(k=>[k,Number(k==='hp'?elf.maxHp:elf.calculatedStats?.[k])||0])),statuses:{...getStatuses(elf)},shield:Number(elf.shield)||0,barrier:Number(elf.barrier)||0};}
export function createObservedStateTracker(){
 const seen=new Map<string,ObservedElfState>();
 return {collect(teams:{p1Team:Elf[];p2Team:Elf[]}):ObservedStateChange[]{
  const changes:ObservedStateChange[]=[];
  for(const side of ['p1','p2'] as const)for(const elf of teams[`${side}Team`]){
   const id=elf.battleId||elf.id,key=`${side}:${id}`,after=snapshot(elf),before=seen.get(key);seen.set(key,after);if(!before)continue;
   const changedSlots=after.pp.flatMap((n,i)=>n!==before.pp[i]?[i]:[]),panelDelta=PANEL_KEYS.reduce((n,k)=>n+Math.abs(after.panel[k]-before.panel[k]),0),stagesChanged=!equalMap(before.stages,after.stages),statusesChanged=!equalMap(before.statuses,after.statuses);
   if(changedSlots.length||panelDelta||stagesChanged||statusesChanged||after.shield!==before.shield||after.barrier!==before.barrier)changes.push({side,targetBattleId:id,before,after,changedSlots,panelDelta,stagesChanged,statusesChanged,origin});
  }return changes;
 }};
}
