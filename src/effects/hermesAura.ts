import type {BattleEventContext as C} from './types';
import {EffectTiming as E} from './types';
import type {Elf} from '../types';
import {PANEL_KEYS} from '../battle/observedState';
import {identity,active} from './newElfOperations';
import {getStatuses} from '../utils/battleHelpers';
import {clearStatuses} from './semanticOperations';
import {StatusRegistry} from './statusRegistry';
import {soul as soulText} from '../data/hermesSource.json';
export const HERMES_AURA='hermes_aura';
const STATE='teamHermesAura';
const INITIAL=['沉睡','睡眠','噩夢','夢囈'];
export interface AuraState {records:string[];marked:string[];counts:Record<string,Record<string,number>>;lastCounted?:Record<string,number>}
const state=(c:C):AuraState|undefined=>c.getPlayerState(STATE);
/** Read all six current panel values once; a change never feeds back into its own sum. */
export function auraPanelPatch(elf:Elf,ratio:number):Partial<Elf>{
 const values=Object.fromEntries(PANEL_KEYS.map(k=>[k,k==='hp'?elf.maxHp:elf.calculatedStats[k]]));
 const delta=Math.floor(PANEL_KEYS.reduce((sum,k)=>sum+values[k],0)*Math.abs(ratio))*(ratio<0?-1:1);
 const next=Object.fromEntries(PANEL_KEYS.map(k=>[k,Math.max(1,values[k]+delta)])) as unknown as Elf['calculatedStats'];
 return {maxHp:next.hp,currentHp:Math.min(elf.currentHp,next.hp),calculatedStats:{...elf.calculatedStats,...next}};
}
function save(c:C,next:AuraState){
 c.setPlayerState(STATE,next);
 c.setMark({id:HERMES_AURA,name:'界主餘暉',displayChar:'界',count:1,scope:'team',clearable:false,persistsOffField:true,polarity:'positive',
  description:soulText.slice(soulText.indexOf('界主餘暉:'),soulText.indexOf('噩夢：')).replace(/(?:\r?\n)+$/,''),
  effects:{recordedStatuses:[...next.records],perElfStatusCounts:next.counts}},c.actor);
}
export function grantHermesAura(c:C){if(!state(c))save(c,{records:[...INITIAL],marked:[],counts:{},lastCounted:{}});}
export function restoreHermesAuraRecords(c:C){const old=state(c);if(old)save(c,{...old,records:[...new Set([...old.records,'沉睡','睡眠','噩夢'])]});}
/**
 * H3：界主餘暉的「首次附加 +50%／累計 3 次 -30%」。
 * 由 AFTER_STATUS_INFLICT 成功事件單一派發；施加者身分完全以 sourceBattleId 為準（不靠 c.self／with_active_elf 猜）。
 * 只有在來源隊伍的 teamHermesAura 仍有該異常紀錄、且為「對對手」成功附加時才結算。
 * 紀錄（計數／移除）先寫入，再改面板，避免面板更新同步通知再次觸發同一事件造成重複。
 */
export function runAuraStatusInflict(c:C,sourceBattleId:string,status:string,targetSide:'p1'|'p2'):boolean{
 // 只有來源隊伍確實有界主餘暉印記（赫爾墨斯在場或背包）才處理；避免其他隊伍被寫入 teamHermesAura。
 const marksApi=c.getMarks?.(c.actor);
 // getMarks 不可用的相容路徑（語意測試直接呼叫）不阻擋；實戰路徑必須有界主餘暉印記。
 const hasAura=marksApi===undefined||marksApi.some((m:any)=>m.id===HERMES_AURA&&m.count>0);
 if(!hasAura)return false;
 // Kit 路由下 handler 被跳過，grantHermesAura 可能未執行；mark_program 已寫入 hermes_aura 印記，
 // 故此處在 state 缺失時依原文初始紀錄 lazy 建立，避免 H3 整段失效。
 if(!state(c))grantHermesAura(c);
 const old=state(c);
 if(!old||!sourceBattleId||!old.records.includes(status))return false;
 if(targetSide===c.actor)return false; // 己方附加不計入「附加對手」
 const id=String(sourceBattleId),first=!old.marked.includes(id);
 // 同一次附加在引擎可能派發兩次（延長／重播），同一施加者同一異常同一回合只計一次。
 const stamp=`${id}|${status}`,round=(c as any).roundNumber;
 // round 未提供的相容路徑（直接呼叫本函式）不做 round 去重，避免 undefined===undefined 把所有後續次數擋掉。
 if(round!==undefined&&old.lastCounted?.[stamp]===round)return false;
 const count=(old.counts[id]?.[status]||0)+1,complete=count>=3;
 const lastCounted={...(old.lastCounted||{}),[stamp]:round};
 // 先提交紀錄：第 3 次先移除該異常紀錄，之後第 4 次因 records 不含而自然不再扣。
 save(c,{
  records:complete?old.records.filter(n=>n!==status):[...old.records],
  marked:first?[...old.marked,id]:[...old.marked],
  counts:{...old.counts,[id]:{...old.counts[id],[status]:count}},lastCounted,
 });
 let current=c.getFullTeam(c.actor).find(e=>identity(e)===id)||c.self;
 if(first){c.updateAnyElf(c.actor,id,auraPanelPatch(current,.5));current=c.getFullTeam(c.actor).find(e=>identity(e)===id)||current;}
 if(complete)c.updateAnyElf(c.actor,id,auraPanelPatch(current,-.3));
 return true;
}
export function runHermesAura(c:C,event:E,data:any={}){
 const old=state(c);if(!old||c.self.isVanished)return;
 if(event===E.SELF_STATUS_APPLIED&&old.records.includes(data.status)){
  const statuses=getStatuses(c.self);
  const names=Object.keys(statuses).filter(name=>StatusRegistry[name]?.categories.some(k=>k==='CONTROL'||k==='WEAKENING'||k==='RESTRICTIVE'));
  if(!names.length)return;
  clearStatuses(c,c.actor,c.self,n=>names.includes(n));
  c.applyStatusWithImmunityCheck(c.actor,'驚醒',3,false,identity(c.self));
 }
 // 語意相容：既有測試／相容路徑直接呼叫本函式時仍以 c.self 為施加者；
 // 實戰 sourceBattleId 路徑由 contextBuilders 單一入口處理；兩者共用 round 去重，不重複計數。
 if(event===E.AFTER_STATUS_INFLICT&&data.success&&old.records.includes(data.status)){
  runAuraStatusInflict(c,data.sourceBattleId||identity(c.self),data.status,data.targetSide);
 }
}
/** A kill on either side restores only the three explicitly named records. */
export function resetHermesStay(c:C){
 for(const side of ['p1','p2'] as const){const owner=active(c,side),ctx=c.contextForElf?.(side,owner);ctx?.setPlayerState('fieldStayResetRound',c.roundNumber||1);}
 restoreHermesAuraRecords(c);
}
