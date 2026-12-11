import type {Elf} from '../types';
import {GLAURUI_SOURCE} from './glauruiSource';
import {GLAURUI_READY_SKILLS} from './glauruiSkills';
import {GLAURUI_SOUL_KIT} from './glauruiSoulKit';
/** 暴亂·格勞瑞（官方 3994）；屬性、種族值、立繪與動作取自 SeerAPI。 */
export const GLAURUI_SEED={id:'3994',seerId:3994,name:'暴亂·格勞瑞',type:'電.戰鬥',level:100,
 height:187,weight:78,gender:'雄性',description:'以雷霆與戰意撕裂天際的暴亂之主，狂怒之雷所向，皆為鳴鑾之罰。',
 baseStats:{hp:183,atk:165,def:112,spatk:80,spdef:112,speed:138},
 skills:GLAURUI_READY_SKILLS.slice(0,5),skillPool:GLAURUI_READY_SKILLS.map(s=>structuredClone(s)),
 soulMark:{name:'暴',description:GLAURUI_SOURCE.split('專屬特性:')[1].split('第五技能')[0].trim(),effectMode:'kit',effectType:'none',effectValue:0,kit:GLAURUI_SOUL_KIT},
} as Omit<Elf,'calculatedStats'|'currentHp'|'maxHp'>;
