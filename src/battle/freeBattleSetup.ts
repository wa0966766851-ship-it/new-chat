import {isFlameId} from '../data/battleFlames';
import {readCustomEnvironments} from './fieldEnvironment';
export const FREE_FIELD_KEY='seer_free_battle_field';
export const FREE_FIELD_IDS=['duel','peak6','destiny','eclipse','env_volcano','env_glacier','env_stormsea','env_swamp','env_orbit','env_sanctum','env_fossil','env_cloth','env_volcano_planet','env_ocean_planet','env_cloud_planet','env_helka','env_earth','env_venus','env_mars','env_titan','env_jupiter','env_io','env_europa'] as const;
export type FreeFieldId=typeof FREE_FIELD_IDS[number];
/** 自由戰可選的全部場地（含場地管理頁新增的自訂場地）。 */
export function freeFieldIds():string[]{return [...FREE_FIELD_IDS,...Object.keys(readCustomEnvironments().custom)];}
export const FREE_FIELD_GROUPS:[string,(id:string)=>boolean][]=[['自訂',id=>id.startsWith('env_custom_')],['基本',id=>!id.startsWith('env_')],['環境',id=>['env_volcano','env_glacier','env_stormsea','env_swamp','env_orbit','env_sanctum','env_fossil'].includes(id)],['賽爾星球',id=>['env_cloth','env_volcano_planet','env_ocean_planet','env_cloud_planet','env_helka'].includes(id)],['太陽系',id=>['env_earth','env_venus','env_mars','env_titan','env_jupiter','env_io','env_europa'].includes(id)]];
const NO_STORE:Pick<Storage,'getItem'>={getItem:()=>null};
export function readFreeBattleSetup(given?:Pick<Storage,'getItem'>){
 let storage=given??NO_STORE;if(!given)try{storage=localStorage;}catch{/* 無 localStorage（Worker／測試）時用預設 */}
 const value=storage.getItem(FREE_FIELD_KEY);
 const flame=(side:string)=>{const v=storage.getItem(`seer_${side}_flame`);return isFlameId(v)?v:undefined;};
 const custom=value&&Object.hasOwn(readCustomEnvironments().custom,value);
 return {fieldId:(FREE_FIELD_IDS.includes(value as FreeFieldId)||custom?value:'duel') as string,flames:{p1:flame('p1'),p2:flame('p2')}};
}
