/** 夢境之神.赫爾墨斯：獨立註冊表；未完成的資料不加入可出戰清單。 */
import type {BattleEventContext as C} from './types';
import {EffectTiming as E} from './types';
import {handleHermesPpChange,consumeHermesNextUse} from './hermesPp';
import {grantHermesAura,runHermesAura} from './hermesAura';
import {runHermesStatuses} from './hermesStatusLifecycle';
import {runHermesField,runHermesFieldFacts} from './hermesField';
import {runHermesHeldSkills} from './hermesSkills';
import {runHermesFifths} from './hermesFifths';
export {HERMES_FIFTH_SKILLS} from './hermesFifths';
export {HERMES_SKILLS,HERMES_AFTER_HIT,HERMES_ON_INVALID} from './hermesSkills';
export function handleHermesSoulMark(c:C,event:E,data:any={}){
 if(event===E.BATTLE_START)grantHermesAura(c);
 if(event===E.ELF_STATE_CHANGED)handleHermesPpChange(c,data);
 runHermesField(c,event,data);
}
export const HERMES_GLOBAL_LIFECYCLES={fifths:runHermesFifths,heldSkills:runHermesHeldSkills,fieldFacts:runHermesFieldFacts,statuses:runHermesStatuses,aura:runHermesAura,pendingUse:(c:C,event:E)=>{
 if(event===E.ACTUAL_SKILL_USE)consumeHermesNextUse(c);
}};
