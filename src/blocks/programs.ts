/** 唯讀程式解析與執行模式；不載入戰鬥執行器或精靈註冊表。 */
import type {Program} from './model';
import {parseSkill,parseSoulMark} from './parse';
import {SKILL_MODE,SOUL_MODE} from './specs';
import {BoundedCache} from '../utils/boundedCache';
const skillCache=new BoundedCache<string,Program>(1024),soulCache=new BoundedCache<string,Program>(128);
export function getSkillProgram(skill:{name:string;description?:string}):Program{
 const key=skill.name+'\u0000'+(skill.description||'');let p=skillCache.get(key);
 if(!p){p=parseSkill(skill.name,skill.description||'');skillCache.set(key,p);}return p;
}
export function soulText(elf:any):string{return String(elf?.soulMark?.description||'').split(/\n\s*\n?【命運之輪/)[0];}
export function getSoulProgram(elf:any):Program{
 const text=soulText(elf),key=(elf?.name||'')+'\u0000'+text;let p=soulCache.get(key);
 if(!p){p=parseSoulMark(elf?.soulMark?.name||'魂印',text);soulCache.set(key,p);}return p;
}
export function skillMode(name:string,hasHandler:boolean):'handler'|'blocks'|number[]{const m=SKILL_MODE[name];return m|| (hasHandler?'handler':'blocks');}
export function isSoulBlocksOnly(elf:any):boolean{return (SOUL_MODE[String(elf?.id)]??SOUL_MODE[elf?.name])==='blocks';}
