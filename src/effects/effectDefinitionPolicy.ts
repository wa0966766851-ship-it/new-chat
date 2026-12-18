import type {Elf,Skill} from '../types';
import {soulDefinition} from './soulDefinitionSource';
/** 顯示與戰鬥共用來源選擇；純查詢不能載入事件執行器。 */
export function usesAuthoredSoul(elf:Elf,hasHandler:boolean):boolean{
 return !!elf.soulMark?.effectMode&&elf.soulMark.effectMode!=='auto'||!hasHandler&&!!elf.isCustom&&
  (!!soulDefinition(elf).kit?.length||!elf.soulMark?.effectType||['custom','none'].includes(elf.soulMark.effectType));
}
export function usesAuthoredSkill(skill:Skill,hasHandler:boolean,elf?:Elf):boolean{
 return !!skill.effectMode&&skill.effectMode!=='auto'||!hasHandler&&(!!skill.kit?.length||!!elf?.isCustom);
}
