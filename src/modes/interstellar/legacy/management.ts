import type {Elf} from '../../../types';
import {SUIT_CATALOG} from '../../../data/suitsAndEyewears';
import {TITLE_CATALOG} from '../../../data/titles';
import {isAliveBySurvivalRule} from '../../../battle/survivalRules';
import {recordRunEvent} from './journal';
import {snapshotRunMember} from './battleSnapshot';
export const EQUIPMENT_CHANGE_COST=100;
export const canManageRun=(run:any)=>!run.pendingBattle&&!run.lastBattleResult&&!run.runOver;
export const memberKey=(elf:Elf,index:number)=>elf.battleId||`legacy:${index}:${elf.id}`;
export const legacyGrade=(e:Elf)=>{const n=Object.values(e.baseStats).reduce((a,b)=>a+b,0);return n>=710?'SS':n>=690?'S':n>=650?'A':n>=580?'B':'C';};
export const usableRecruit=(e:Elf)=>!!e?.skills?.length&&Object.values(e.baseStats??{}).length===6&&Object.values(e.baseStats).every(n=>Number.isFinite(n)&&n>0);
export const matchesLegacyVoucher=(elf:Elf,tier:'C'|'B'|'A'|'S')=>usableRecruit(elf)&&(tier==='S'?Object.values(elf.baseStats).reduce((a,b)=>a+b,0)>=650:tier==='C'?legacyGrade(elf)==='C':tier==='B'?['C','B'].includes(legacyGrade(elf)):['C','B','A'].includes(legacyGrade(elf)));
export const legacyRecruitPrice=(e:Elf,modifiers:readonly string[])=>({SS:5,S:3,A:1,B:0,C:0}[legacyGrade(e)])+(modifiers.includes('cost_recruit')?1:0);
export function changeRunEquipment(run:any,type:'suit'|'title',id:string):any|null{
 if(!canManageRun(run)||!(type==='suit'?SUIT_CATALOG:TITLE_CATALOG)[id]||!Number.isFinite(run.saerBeans)||run.saerBeans<EQUIPMENT_CHANGE_COST||run.equipType===type&&run.equipId===id)return null;
 return recordRunEvent({...run,equipType:type,equipId:id,saerBeans:run.saerBeans-EQUIPMENT_CHANGE_COST},`更換裝備：${(type==='suit'?SUIT_CATALOG:TITLE_CATALOG)[id].name}，支付${EQUIPMENT_CHANGE_COST}賽爾豆。`);
}
export type MemberLocation={zone:'team'|'warehouse';index:number};
export function moveRunMember(run:any,from:MemberLocation,to:MemberLocation):any|null{
 if(!canManageRun(run)||from.zone===to.zone&&from.index===to.index)return null;
 const team=[...run.runElves],warehouse=[...(run.warehouse??[])];
 const src=from.zone==='team'?team:warehouse,dst=to.zone==='team'?team:warehouse;
 if(!src[from.index]||to.index<0||to.index>dst.length)return null;
 const movingName=src[from.index].name;
 if(from.zone===to.zone){if(!dst[to.index])return null;[src[from.index],src[to.index]]=[src[to.index],src[from.index]];}
 else if(dst[to.index]){[src[from.index],dst[to.index]]=[dst[to.index],src[from.index]];}
 else{if(to.zone==='team'&&team.length>=6||from.zone==='team'&&team.length<=1)return null;dst.push(src.splice(from.index,1)[0]);}
 return recordRunEvent({...run,runElves:team,warehouse},`隊伍整理：${movingName}，${from.zone==='team'?'出戰':'倉庫'}與${to.zone==='team'?'出戰':'倉庫'}換位。`);
}
export function setRunStarter(run:any,index:number):any|null{
 const e=run.runElves[index];if(!canManageRun(run)||!e||!isAliveBySurvivalRule(e.currentHp,e.survivalRule)||index===0)return null;
 return recordRunEvent({...run,runElves:[e,...run.runElves.filter((_:Elf,i:number)=>i!==index)]},`設為首發：${e.name}。`);
}
export function restoreExpeditionMember(e:Elf,run?:any):Elf{
 const projected=run?snapshotRunMember(run,e):e;
 return {...e,maxHp:projected.maxHp,calculatedStats:projected.calculatedStats,currentHp:projected.maxHp,explorationVitals:true,skills:projected.skills.map(s=>({...s,pp:s.maxPp??s.pp}))};
}
export type RecruitOffer={elfId:string;isTemp:boolean}[];
export function ensureSRecruitOffer(run:any,pool:Elf[],random:()=>number=Math.random):any{
 if(!canManageRun(run)||!(run.vouchers?.S>0))return run;
 if(run.recruitOffer?.length&&run.recruitOffer.some((o:any)=>pool.some(e=>String(e.id)===o.elfId)))return run;
 const available=[...new Map(pool.filter(e=>matchesLegacyVoucher(e,'S')).map(e=>[String(e.id),e])).values()];
 const lucky=random()<.3&&!run.selectedModifiers?.includes('strong_boss');const offer:RecruitOffer=[];
 while(available.length&&offer.length<3){const at=Math.min(available.length-1,Math.max(0,Math.floor(random()*available.length)));offer.push({elfId:String(available.splice(at,1)[0].id),isTemp:offer.length===0&&lucky});}
 return {...run,recruitOffer:offer};
}
