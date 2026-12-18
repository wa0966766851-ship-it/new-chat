import type {BattleEventContext as C,DamageComputation} from './types';
import {EffectTiming as E} from './types';
import type {ObservedStateChange} from '../battle/observedState';
import {active,alive,identity,timed,timersFor,uses} from './newElfOperations';
import {resetHermesStay} from './hermesAura';
import {isSkillDamageType,isNonTrueDamageType} from '../battle/damageSemantics';
const DOUBLE='hermes_skill_doublings',CONVERT='hermes_nontrue_conversion';
export const hermesOnField=(c:C)=>identity(active(c,c.actor))===identity(c.self)&&alive(c.getFullTeam(c.actor).find(e=>identity(e)===identity(c.self))||c.self);
const stay=(c:C)=>{const reset=c.getPlayerState('fieldStayResetRound');return reset!==undefined?Math.max(0,(c.roundNumber||1)-reset):Math.max(1,(c.roundNumber||1)-(c.getPlayerState('fieldEntranceRound')??(c.roundNumber||1))+1);};
function clearResources(c:C,side:'p1'|'p2'){
 const elf=c.getFullTeam(side).find(e=>identity(e)===identity(active(c,side)))!;
 const shield=(elf.shield||0)>0,barrier=(elf.barrier||0)>0;if(!shield&&!barrier)return;
 c.updateElf(side,{...(shield?{shield:0}:{}),...(barrier?{barrier:0}:{})});
 if(shield)c.applyStatusWithImmunityCheck(c.targetSide,'沉睡',3);
 if(barrier)c.applyStatusWithImmunityCheck(c.targetSide,'夢囈',1);
}
function observeField(c:C,change:ObservedStateChange){
 if(identity(active(c,change.side))!==change.targetBattleId)return;
 if(change.after.shield>0||change.after.barrier>0)clearResources(c,change.side);
 if(change.stagesChanged){
  const elf=c.getFullTeam(change.side).find(e=>identity(e)===change.targetBattleId)!;
  if(Object.values(elf.statStages||{}).some(v=>v!==0)){
   c.updateElf(change.side,{statStages:Object.fromEntries(Object.keys(elf.statStages||{}).map(k=>[k,0])) as any});
   c.applyStatusWithImmunityCheck(c.targetSide,'魘昧',3);
  }
 }
 if(change.panelDelta>0){
  // 2026-12-04 平衡：基礎能力值每「合計」變化 666 點 +1 次；每次為「技能傷害提升 6%」（原本是翻倍）。
  // panelDelta 是單次事件的變化量，故需自行累計總量；初始為 1 次。
  const total=(Number(c.getPlayerState('hermesPanelTotal'))||0)+change.panelDelta;
  c.setPlayerState('hermesPanelTotal',total);
  const count=Math.max(Number(c.getPlayerState('hermesDoublingRecord'))||0,1+Math.floor(total/666));
  c.setPlayerState('hermesDoublingRecord',count);
  timed(c,c.actor,DOUBLE,3,{block:{skillDamagePercent:count*.06}},false,'soulmark',false,undefined,`技能傷害提升${count*6}%`);
 }
 if(change.statusesChanged){
  const fieldId=identity(active(c,c.targetSide));
  for(const elf of c.getFullTeam(c.targetSide)){
   if(elf.isVanished||(!elf.isExtra&&identity(elf)===fieldId))continue;
   // 削減比例由 5% 下修為 1%。
   const next=Math.floor(elf.maxHp*.99);
   if(elf.isExtra&&next<=1){c.vanishElf(c.targetSide,elf);continue;}
   const maxHp=Math.max(1,next);c.updateAnyElf(c.targetSide,identity(elf),{maxHp,currentHp:Math.min(elf.currentHp,maxHp),calculatedStats:{...elf.calculatedStats,hp:maxHp}});
  }
 }
}
export function runHermesField(c:C,event:E,data:any={}){
 if(!hermesOnField(c))return;
 if(event===E.ON_ENTRANCE)for(const side of ['p1','p2'] as const)clearResources(c,side);
 if(event===E.ELF_STATE_CHANGED)observeField(c,data);
 if(event===E.ROUND_START){
  const enemy=c.contextForElf?.(c.targetSide,active(c,c.targetSide));
  if(enemy&&stay(c)+stay(enemy)===2){
   const result=c.applyStatusWithImmunityCheck(c.targetSide,'噩夢',3);
   if(!result.success){c.applyStatusWithImmunityCheck(c.targetSide,'沉睡',3);uses(c,c.targetSide,'hermes_next_received_crit',1,{incomingAttackCritical:true},false,'下次受到攻擊必定致命');}
  }
 }
 if(event===E.AFTER_STATUS_INFLICT&&!data.success)timed(c,c.actor,CONVERT,1,{block:{nonTrueDamageConversionRatio:.35,firstOnly:true}},false,'soulmark',false,undefined,'首次非真實、第三方傷害35%轉為盾罩');
 if(event===E.BEFORE_DAMAGE){
  const comp:DamageComputation&{isIncoming?:boolean}=data.damageComp||data;
  const timers=timersFor(c,c.actor).filter(t=>t.remaining>0&&!t.pendingActivation&&(!t.ownerBattleId||t.ownerBattleId===identity(c.self)));
  if(!comp.isIncoming&&isSkillDamageType(comp.damageCategory)){
   const pct=timers.find(t=>t.id===DOUBLE)?.payload?.block?.skillDamagePercent;
   if(pct)comp.increasePercent=(comp.increasePercent||0)+pct;
  }
  if(comp.isIncoming&&isNonTrueDamageType(comp.damageCategory)&&timers.some(t=>t.id===CONVERT)){
   const convertTimer=timers.find(t=>t.id===CONVERT)!;
   comp.partialDamageConversions??=new Map();
   comp.partialDamageConversions.set(CONVERT,{ratio:.35,apply:amount=>{
    c.applyShield(c.actor,amount);
    const latest=c.getFullTeam(c.actor).find(e=>identity(e)===identity(c.self));
    if(latest)c.updateAnyElf(c.actor,identity(latest),{barrier:(latest.barrier||0)+amount});
    // 「首次」：套用一次後即消耗，後續非真實傷害不再轉化。
    if(convertTimer.payload?.block?.firstOnly)c.consumeTimer?.(c.actor,CONVERT);
   }});
  }
 }
}
/** Shared entrance/kill facts; no species branch is introduced into the engine. */
export function runHermesFieldFacts(c:C,event:E){
 if(event===E.ON_ENTRANCE&&(c.getPlayerState('teamHermesAura')||c.getOpponentState('teamHermesAura'))){
  c.setPlayerState('fieldEntranceRound',c.roundNumber||1);c.setPlayerState('fieldStayResetRound',undefined);
 }
 if(event===E.ON_KILL)for(const side of ['p1','p2'] as const){
  const elf=active(c,side);
  if(elf.name==='夢境之神.赫爾墨斯'&&alive(elf)){const own=c.contextForElf?.(side,elf);if(own)resetHermesStay(own);}
 }
}
