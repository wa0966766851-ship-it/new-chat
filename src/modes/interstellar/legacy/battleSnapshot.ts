import type { Elf, BaseStats } from '../../../types';
import { isAliveBySurvivalRule } from '../../../battle/survivalRules';
import { calculateElfStats } from '../../../utils/elfStats';
import { applyEquipmentToElfStats } from '../../../data/suitsAndEyewears';
import {INTERSTELLAR_COLLECTIBLES,DIFFICULTY_MODIFIERS} from '../../../data/interstellarData';
/** 種族加成後重算面板、裝備只套一次；持續體力與PP不因開局reset回滿。 */
export function buildExplorationSnapshot(elf: Elf, baseStats: BaseStats, suit?: string, title?: string): Elf {
  const stats=calculateElfStats(baseStats,elf.level,elf.ivs,elf.evs,elf.natureModifiers,elf.inscriptions,elf.guildBonuses,elf.hasAnnualBonus);
  const calculatedStats=applyEquipmentToElfStats(stats,suit,undefined,undefined,title);
  return {...elf,baseStats,calculatedStats,maxHp:calculatedStats.hp,
    currentHp:(elf as any).explorationVitals?Math.min(calculatedStats.hp,isAliveBySurvivalRule(elf.currentHp,elf.survivalRule)?elf.currentHp:Math.max(0,elf.currentHp)):calculatedStats.hp,
    statStages:{atk:0,def:0,spatk:0,spdef:0,speed:0,accuracy:0}, effects:[],
    battleStatus:'normal',battleStatuses:{},shield:0,barrier:0,
    skills:elf.skills.map(s=>({...s,maxPp:s.maxPp??s.pp,pp:(elf as any).explorationVitals?s.pp:(s.maxPp??s.pp)}))};
}
/** One projection for roster previews and actual launch; never stack bonuses on a previous projection. */
export function snapshotRunMember(run:any,elf:Elf):Elf{
 let stats={...elf.baseStats};
 for(const item of run.collectibles??[]){const c=INTERSTELLAR_COLLECTIBLES.find(c=>c.id===item.id);if(c)stats=c.effect(stats);}
 for(const id of run.selectedModifiers??[]){const effect=DIFFICULTY_MODIFIERS.find(m=>m.id===id)?.effect;if(effect==='p1_hp_0.8')stats.hp=Math.floor(stats.hp*.8);if(effect==='p1_speed_0.85')stats.speed=Math.floor(stats.speed*.85);}
 return buildExplorationSnapshot(elf,stats,run.equipType==='suit'?run.equipId:undefined,run.equipType==='title'?run.equipId:undefined);
}
