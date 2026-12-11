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
export interface AuraState {records:string[];marked:string[];counts:Record<string,Record<string,number>>}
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
export function grantHermesAura(c:C){if(!state(c))save(c,{records:[...INITIAL],marked:[],counts:{}});}
export function restoreHermesAuraRecords(c:C){const old=state(c);if(old)save(c,{...old,records:[...new Set([...old.records,'沉睡','睡眠','噩夢'])]});}
export function runHermesAura(c:C,event:E,data:any={}){
 const old=state(c);if(!old||c.self.isVanished)return;
 if(event===E.SELF_STATUS_APPLIED&&old.records.includes(data.status)){
  const statuses=getStatuses(c.self);
  const names=Object.keys(statuses).filter(name=>StatusRegistry[name]?.categories.some(k=>k==='CONTROL'||k==='WEAKENING'||k==='RESTRICTIVE'));
  if(!names.length)return;
  clearStatuses(c,c.actor,c.self,n=>names.includes(n));
  c.applyStatusWithImmunityCheck(c.actor,'驚醒',3,false,identity(c.self));
 }
 if(event===E.AFTER_STATUS_INFLICT&&data.success&&old.records.includes(data.status)){
  const id=identity(c.self),first=!old.marked.includes(id),enemy=data.targetSide!==c.actor;
  const count=(old.counts[id]?.[data.status]||0)+(enemy?1:0),complete=enemy&&count>=3;
  // Commit the record before panel updates can synchronously notify field observers.
  save(c,{records:complete?old.records.filter(n=>n!==data.status):[...old.records],marked:first?[...old.marked,id]:[...old.marked],counts:{...old.counts,[id]:{...old.counts[id],[data.status]:count}}});
  let current=c.getFullTeam(c.actor).find(e=>identity(e)===id)||c.self;
  if(first){c.updateAnyElf(c.actor,id,auraPanelPatch(current,.5));current=c.getFullTeam(c.actor).find(e=>identity(e)===id)||current;}
  if(complete)c.updateAnyElf(c.actor,id,auraPanelPatch(current,-.3));
 }
}
/** A kill on either side restores only the three explicitly named records. */
export function resetHermesStay(c:C){
 for(const side of ['p1','p2'] as const){const owner=active(c,side),ctx=c.contextForElf?.(side,owner);ctx?.setPlayerState('fieldStayResetRound',c.roundNumber||1);}
 restoreHermesAuraRecords(c);
}
