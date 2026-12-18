import type {Elf} from '../types';
/**
 * 能力視圖規則（2026-11-21，趙雲）：「自身處於能力提升時，將自身能力提升等級額外視為對手能力下降」。
 * 同一項對同一項：持有者某項能力提升 n 級 → 持有者看對手的同一項能力時額外 -n。
 * 只影響持有者自己的計算（傷害雙向、出手順序、自身效果判定），不改對手真實等級。
 */
export const selfUpAsOppDown=(elf:Elf|undefined|null)=>!!(elf as any)?.stageViewRules?.selfUpAsOppDown&&!elf?.isInherentInvalid;
/** 持有者看對手某項能力時的額外下降等級（0＝無）。 */
export function viewedOppExtraDown(viewer:Elf|undefined|null,stat:string):number{
  if(!selfUpAsOppDown(viewer))return 0;
  const n=Number((viewer!.statStages as any)?.[stat])||0;
  return n>0?n:0;
}
/** 自身能力下降視為 mult 倍同等級提升（只影響能力值計算；-n → +n×mult，上限+6）。 */
export function ownStageView(elf:Elf|undefined|null,raw:number):number{
  const mult=Number((elf as any)?.stageViewRules?.selfDownAsUpMult)||0;
  if(!mult||elf?.isInherentInvalid||!(raw<0))return raw;
  return Math.min(6,-raw*mult);
}
/** 處於能力下降時免疫對手以「是否處於能力下降」為條件的效果：對手判定時視為不處於能力下降。 */
export const hidesDownFromOpponent=(elf:Elf|undefined|null)=>!!(elf as any)?.stageViewRules?.immuneDownChecks&&!elf?.isInherentInvalid&&Object.values(elf?.statStages||{}).some(v=>Number(v)<0);
/** 持有者自身有任一項能力提升：效果判定時對手視為處於能力下降。 */
export const viewsOppAsDown=(viewer:Elf|undefined|null)=>selfUpAsOppDown(viewer)&&Object.values(viewer!.statStages||{}).some(v=>Number(v)>0);
