import type {Elf} from '../../../types';
import {SUIT_CATALOG} from '../../../data/suitsAndEyewears';
import {TITLE_CATALOG} from '../../../data/titles';
import {isAliveBySurvivalRule} from '../../../battle/survivalRules';
import {recordRunEvent} from './journal';
import {snapshotRunMember} from './battleSnapshot';
import {getElfDisplayRank} from '../../../utils/elfDisplayRank';
export const EQUIPMENT_CHANGE_COST=100;
export const canManageRun=(run:any)=>!run.pendingBattle&&!run.lastBattleResult&&!run.runOver;
export const memberKey=(elf:Elf,index:number)=>elf.battleId||`legacy:${index}:${elf.id}`;
/**
 * 招募（2026-12-05 重做）：分級改用命運之輪等級（S／A／B／C，見 utils/elfDisplayRank）。
 * - 招募令：X 級令可自選任一隻 X 級或更低等級的精靈，消耗 1 張令，不收鑽石。
 * - 鑽石招募：不需要令，依等級付鑽石（開局即可使用）。
 * 舊版「S 級令三選一」取消，所有等級都可自由挑選。
 */
export type RecruitTier='C'|'B'|'A'|'S';
export type RecruitPayment=RecruitTier|'diamond';
const TIER_ORDER:Record<RecruitTier,number>={C:0,B:1,A:2,S:3};
export const RECRUIT_DIAMOND_PRICE:Record<RecruitTier,number>={C:1,B:2,A:4,S:8};
export const legacyGrade=(e:Elf):RecruitTier=>getElfDisplayRank(e);
export const usableRecruit=(e:Elf)=>!!e?.skills?.length&&Object.values(e.baseStats??{}).length===6&&Object.values(e.baseStats).every(n=>Number.isFinite(n)&&n>0);
export const matchesLegacyVoucher=(elf:Elf,tier:RecruitTier)=>usableRecruit(elf)&&TIER_ORDER[legacyGrade(elf)]<=TIER_ORDER[tier];
/** 招募價格：用令免鑽石；鑽石招募依等級，難度詞綴「招募加價」另加 1。 */
export const legacyRecruitPrice=(e:Elf,modifiers:readonly string[],pay:RecruitPayment='diamond')=>pay==='diamond'?RECRUIT_DIAMOND_PRICE[legacyGrade(e)]+(modifiers.includes('cost_recruit')?1:0):0;
export const canRecruitWith=(elf:Elf,pay:RecruitPayment)=>pay==='diamond'?usableRecruit(elf):matchesLegacyVoucher(elf,pay);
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
/** 舊版 S 級三選一（已停用，僅保留讀取舊存檔）。 */
export type RecruitOffer={elfId:string;isTemp:boolean}[];
export function ensureSRecruitOffer(run:any,pool:Elf[],random:()=>number=Math.random):any{
 if(!canManageRun(run)||!(run.vouchers?.S>0))return run;
 if(run.recruitOffer?.length&&run.recruitOffer.some((o:any)=>pool.some(e=>String(e.id)===o.elfId)))return run;
 const available=[...new Map(pool.filter(e=>matchesLegacyVoucher(e,'S')).map(e=>[String(e.id),e])).values()];
 const lucky=random()<.3&&!run.selectedModifiers?.includes('strong_boss');const offer:RecruitOffer=[];
 while(available.length&&offer.length<3){const at=Math.min(available.length-1,Math.max(0,Math.floor(random()*available.length)));offer.push({elfId:String(available.splice(at,1)[0].id),isTemp:offer.length===0&&lucky});}
 return {...run,recruitOffer:offer};
}

/**
 * 進階（2026-12-12）：本局限定，精靈可從 100 級突破到 120 級，每次 +5 級。
 * 花賽爾豆（任何非戰鬥時刻），或在基因成長艙免費進階一次。等級只存在本局的隊伍資料，不影響圖鑑。
 */
export const ADVANCE_STEP=5,ADVANCE_BASE=100,ADVANCE_MAX=120;
const ADVANCE_COST:Record<number,number>={100:150,105:200,110:300,115:400};
export const memberLevel=(e:Elf)=>Math.max(1,Math.min(ADVANCE_MAX,Math.round(Number(e?.level)||ADVANCE_BASE)));
export const canAdvance=(e:Elf)=>memberLevel(e)>=ADVANCE_BASE&&memberLevel(e)<ADVANCE_MAX;
/** 下一次進階的賽爾豆價格（已滿級回 null）。未滿 100 級的精靈先補到 100。 */
export function advanceCost(e:Elf):number|null{const lv=memberLevel(e);if(lv>=ADVANCE_MAX)return null;return ADVANCE_COST[Math.max(ADVANCE_BASE,Math.floor(lv/ADVANCE_STEP)*ADVANCE_STEP)]??400;}
/** 升級後體力上限增加的部分直接補進目前體力（陣亡者維持陣亡）。 */
export function advanceRunMember(run:any,loc:MemberLocation,free=false):any|null{
 if(!canManageRun(run))return null;
 const list=[...(loc.zone==='team'?run.runElves:run.warehouse??[])];const e=list[loc.index];if(!e||!canAdvance(e))return null;
 const cost=free?0:advanceCost(e)!;if(!Number.isFinite(run.saerBeans)||run.saerBeans<cost)return null;
 const before=snapshotRunMember(run,e),next={...e,level:Math.min(ADVANCE_MAX,Math.max(ADVANCE_BASE,memberLevel(e))+ADVANCE_STEP)};
 const after=snapshotRunMember(run,next),alive=isAliveBySurvivalRule(e.currentHp,e.survivalRule);
 list[loc.index]={...next,maxHp:after.maxHp,calculatedStats:after.calculatedStats,currentHp:alive?Math.min(after.maxHp,(e.currentHp??before.maxHp)+(after.maxHp-before.maxHp)):e.currentHp,explorationVitals:true};
 return recordRunEvent({...run,saerBeans:run.saerBeans-cost,[loc.zone==='team'?'runElves':'warehouse']:list},`進階：${e.name} Lv.${memberLevel(e)} → Lv.${next.level}${free?'（成長艙免費）':`，支付${cost}賽爾豆`}。`);
}
/** 開局自選隊伍（2026-12-12）：最多 3 隻，點數＝鑽石招募價（C1／B2／A4／S8），總和 ≤ 6。 */
export const START_TEAM_MAX=3,START_TEAM_BUDGET=6;
export const startTeamCost=(elves:Elf[])=>elves.reduce((n,e)=>n+RECRUIT_DIAMOND_PRICE[legacyGrade(e)],0);
export function startTeamIssues(elves:Elf[]):string[]{
 const out:string[]=[];if(!elves.length)out.push('至少選 1 隻');if(elves.length>START_TEAM_MAX)out.push(`最多 ${START_TEAM_MAX} 隻`);
 const c=startTeamCost(elves);if(c>START_TEAM_BUDGET)out.push(`點數 ${c}／${START_TEAM_BUDGET}`);
 if(elves.some(e=>!usableRecruit(e)))out.push('含無法出戰的精靈');return out;
}
