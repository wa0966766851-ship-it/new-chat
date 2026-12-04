/** 幻世·海瑟薇：已確認語義的獨立技能／魂印／附著印記。主引擎不依精靈名判斷。 */
import type {BattleEventContext as C,BattleSkillHandler} from './types';
import {EffectTiming as E} from './types';
import type {Skill} from '../types';
import {OPS,type RunState} from '../blocks/runtime';
import {active,alive,identity,drain,restorePp,timed,timersFor,uses} from './newElfOperations';
import {damageReductionReceipt} from '../battle/damageReductionReceipt';
import {multiplyDamageReduction} from '../battle/damageReduction';
import {combineSettlementCallbacks} from '../battle/settlementReceipt';
import {clearStatuses} from './semanticOperations';
import {skillSlot} from '../battle/skillSlot';
import {blood as BLOOD_TEXT,suit as SUIT_TEXT} from '../data/hathawaySource.json';
const BLOOD='hathaway_returning_blood',GEAR='hathaway_gear_';
const pieces=['仙冠','仙衣','仙履','仙仗'] as const;
/** 2026-12-04：四件套各自說明（只顯示該件，不再把整段 SUIT_TEXT 塞進每個印記）。
 *  來源：hathawaySource.json 的 suit 段，逐字取自「仙冠:…」到行尾。 */
const PIECE_TEXT: Record<string,string> = (()=>{
 const out:Record<string,string>={};
 for(const name of pieces){
  const m=SUIT_TEXT.match(new RegExp(`${name}:([^\\r\\n]+)`));
  out[name]=m?m[1].trim():'';
 }
 return out;
})();
/** 套裝總則（只給「全件啟動」與共用規則用，不重複貼在每件上）。 */
const SUIT_RULE=(()=>{
 const lines=SUIT_TEXT.split(/\r?\n/).filter(l=>/^>/.test(l.trim()));
 return lines.filter(l=>!/^>\s*仙冠:|^>\s*仙衣:|^>\s*仙履:|^>\s*仙仗:/.test(l.trim())).join('\n');
})();
const field=(c:C)=>identity(c.self)===identity(active(c,c.actor));
const op=(c:C,name:string,p:any={})=>OPS[name](c,p,{last:null,lastAmount:0,sourceKind:'skill'} as RunState);
const gear=(c:C)=>c.self.skills.map((s,i)=>({s,i,a:s.battleAttachment})).filter(x=>x.a?.id.startsWith(GEAR)&&!x.s.isFifthSkill);
const fullyActive=(c:C)=>gear(c).length===4&&gear(c).every(x=>x.a?.active);
const blood=(c:C,side=c.actor)=>c.getMarks(side).find(m=>m.id===BLOOD);
function changeBlood(c:C,side:'p1'|'p2',value:number){const m=blood(c,side);if(!m)return; if(value<=0)c.clearMark(BLOOD,side,m.ownerBattleId);else c.setMark({...m,count:value},side);}
function applyBlood(c:C,value:number){if(!(value>0))return;c.setMark({id:BLOOD,name:'歸魂血光',displayChar:'血',count:value,unit:'點',description:BLOOD_TEXT,scope:'elf',clearable:false,persistsOffField:true,ownerBattleId:identity(c.target),polarity:'negative',effects:{returningBlood:true,sourceSide:c.actor,sourceId:identity(c.self)}},c.targetSide);}
function syncSuit(c:C,skills:Skill[]){
 const all=skills.filter(s=>!s.isFifthSkill&&s.battleAttachment?.id.startsWith(GEAR));
 const complete=all.length===4&&all.every(s=>s.battleAttachment?.active);
 c.updateElf(c.actor,{skills:skills.map(s=>s.isFifthSkill?{...s,battleAttachment:complete?{id:GEAR+'resonance',active:true,ppUnrestricted:true}:s.battleAttachment?.id===GEAR+'resonance'?undefined:s.battleAttachment}:s)});
}
function advanceSuit(c:C){
 const slots=c.self.skills.map((s,i)=>({s,i})).filter(x=>!x.s.isFifthSkill).slice(0,4);
 let next=slots.find(x=>!x.s.battleAttachment?.id.startsWith(GEAR)),activating=false;
 if(!next){next=slots.find(x=>!x.s.battleAttachment?.active);activating=true;}
 if(!next)return;
 const index=slots.indexOf(next),name=pieces[index];
 const s=next.s,attachment={id:GEAR+index,active:activating,ppFree:index===0&&!activating,ppUnrestricted:index===0&&activating,previousBadge:s.battleAttachment?.id.startsWith(GEAR)?s.battleAttachment.previousBadge:s.specialBadge};
 const skills=c.self.skills.map((x,i)=>i===next!.i?{...x,battleAttachment:attachment,specialBadge:{id:GEAR+index,text:['冠','衣','履','仗'][index],
   // 2026-12-04：印記改用幻世套裝圖片（圓形外框），描述只顯示「該件」不重複貼總則。
   icon:`/seer/signbuff/custom/印記_幻世${name}.svg`,
   description:`${name}（${activating?'已激活':'未激活'}）\n${PIECE_TEXT[name]||''}`,polarity:activating?'positive' as const:undefined}}:x);
 syncSuit(c,skills);c.addLog(`${s.name}的${name}${activating?'已激活':'已附加'}。`,'effect');
}
function useSuit(c:C,data:any){
 if(c.self.isInherentInvalid||!data?.hit)return;
 const index=skillSlot(c.self,data.skill||c.skill),s=c.self.skills[index],a=s?.battleAttachment;
 if(!a?.id.startsWith(GEAR)||s.isFifthSkill)return;
 switch(Number(a.id.slice(GEAR.length))){
  case 0:c.applyStatusWithImmunityCheck(c.targetSide,'噩夢',a.active?1:2);break;
  case 1:if(!a.active)changeBlood(c,c.targetSide,(blood(c,c.targetSide)?.count||0)-30);else c.setOpponentState('percentEchoUntilBattleEnd',{ratio:.01,sourceSide:c.actor,sourceId:identity(c.self)});break;
  case 2:if(a.active)c.queueExtraAction?.(c.actor,{label:'仙履',skillId:'hathaway-slippers',amount:Math.floor(Math.abs(c.self.currentHp-c.target.currentHp)*.5),elem:'超能'});else if(c.hasTurnEffectOn(c.targetSide))op(c,'switch_lock_scoped',{side:'opp',turns:1,next:true,scope:'elf'});break;
  case 3:if(!a.active)uses(c,c.targetSide,'hathaway_potion_next',1,{potionBacklash:true},true,'仙仗·下次藥劑反噬');break;
 }
}
export function handleHathawaySoulMark(c:C,event:E,data:any={}){
 if(!field(c))return;
 if(event===E.ON_SWITCH_OUT||event===E.AFTER_DEFEATED){
  syncSuit(c,c.self.skills.map(s=>s.battleAttachment?.id.startsWith(GEAR)?{...s,battleAttachment:undefined,specialBadge:s.specialBadge?.id?.startsWith(GEAR)?s.battleAttachment.previousBadge:s.specialBadge}:s));
  c.setPlayerState('hathawayHalvesSnapshot',undefined);return;
 }
 if(!alive(c.self))return;
 if(event===E.ROUND_START)c.setPlayerState('hathawayHalvesSnapshot',{round:c.roundNumber,count:Math.floor(c.self.currentHp/c.self.maxHp*5+1e-9)});
 if(event===E.MODIFY_PRIORITY){const snap=c.getPlayerState('hathawayHalvesSnapshot'),sk=data.skill||c.skill;if(snap?.round===c.roundNumber&&(sk?.category==='屬性'||c.self.currentHp<c.self.maxHp/2))data.priorityComp.bonus+=snap.count;}
 if(event===E.BEFORE_DAMAGE){const comp=data.damageComp||data;
  if(comp.isIncoming){comp.trackReduction=true;
   if(comp.damageCategory!=='true'){const snap=c.getPlayerState('hathawayHalvesSnapshot');const n=snap?.round===c.roundNumber?snap.count:0;for(let i=0;i<=n;i++)multiplyDamageReduction(comp,.5);}
   comp.afterDamage=combineSettlementCallbacks(comp.afterDamage,r=>{const self=c.getFullTeam(c.actor).find(e=>identity(e)===identity(c.self));if(self&&self.currentHp>0&&r.hpLost>0){const prevented=damageReductionReceipt(comp).reduced;if(prevented>0)c.applyHealToElf?.(c.actor,identity(self),Math.floor(prevented*.5));}});
  }else if(comp.damageCategory!=='true'&&fullyActive(c))comp.increasePercent+=1.5;
 }
 if(event===E.RECOVERY_RESOLVED){if(data.active&&data.hpAfter>=data.maxHp){restorePp(c,c.actor,c.self,2);advanceSuit(c);}}
 if(event===E.AFTER_ACTION){
  if(c.self.currentHp<c.self.maxHp/2)drain(c,c.target.maxHp/3,'percent');
  useSuit(c,data);
 }
 if(event===E.ROUND_END&&c.self.currentHp>=350&&c.self.currentHp<c.target.currentHp){const removed=Math.max(0,c.target.maxHp-350);c.updateElf(c.targetSide,{currentHp:350,maxHp:350});applyBlood(c,removed);}
 if(event===E.SELF_STATUS_APPLIED&&gear(c).some(x=>x.a?.active&&x.a.id===GEAR+'3')){
  clearStatuses(c,c.actor,c.self,n=>n===data.status);
  for(const elf of c.getFullTeam(c.targetSide))if(alive(elf)){
   const own=c.contextForElf?.(c.targetSide,elf);own?.setPlayerState('potionDamageBonusNext',(own.getPlayerState('potionDamageBonusNext')||0)+350);
  }
 }
}
const clearTurn=(c:C)=>c.clearTurnEffectsOf(c.targetSide);
export const HATHAWAY_SKILLS:Record<string,BattleSkillHandler>={
 '歸魂天裁':c=>{if(clearTurn(c))drain(c,c.target.maxHp/3,'percent');op(c,'heal_reduce_turns',{turns:2,ratio:1});},
 '王.夢蝕神律':c=>{
  if(op(c,'stat_clear',{side:'opp',kind:'up'})){op(c,'dmg_mod_turns',{side:'opp',dir:'out_reduce',kind:'攻擊',turns:2,reduce:1});op(c,'pp_cost_mult',{mult:20,turns:2,kind:'攻擊'});}
  const used=Number(c.getPlayerState('hathawayDrainUses'))||0;c.setPlayerState('hathawayDrainUses',used+1);drain(c,c.target.maxHp*Math.min(.6,.25+used*.1),'percent');
 },
 '仙元返照':c=>{
  const multiplier=2**gear(c).filter(x=>x.a?.active).length;
  c.applyStatChange(c.actor,{spatk:2*multiplier,def:multiplier,spdef:2*multiplier,speed:multiplier,accuracy:multiplier});
  timed(c,c.actor,'hathaway_regen',5,{block:{attachmentRegen:{ratio:.5,doubleBelowHalf:true,type:'percent'}}},false,'skill',true,undefined,'回合回血與百分比傷害');
  c.setPlayerState('hathawayNextClearNightmare',true);op(c,'immune_attack_count',{count:1});
 },
 '幻世夢獄':c=>{op(c,'immune_status_turns',{turns:5,reflect:true,cls:''});timed(c,c.targetSide,'hathaway_status_cycle',4,{block:{skillReactionStatusCycle:{statuses:['噩夢','沉睡','睡眠'],index:0,sourceSide:c.actor,sourceId:identity(c.self)}}},false,'skill',true,undefined,'攻擊依序嘗試噩夢、沉睡、睡眠');op(c,'prio_turns',{turns:2,v:3,next:true});op(c,'dmg_mod_turns',{side:'opp',dir:'taken',kind:'攻擊',turns:2,boost:1.5,next:true});},
 '王·天幻神光':c=>{op(c,'no_resist');if(clearTurn(c))op(c,'immune_status_count',{count:1,scope:'team'});const targetId=identity(c.target);c.applyPinkDamage(c.targetSide,Math.floor(c.target.maxHp/3),'王·天幻神光',undefined,undefined,'percent',{percentBasis:{base:c.target.maxHp,ratio:1/3},onSettled:r=>{const target=c.getFullTeam(c.targetSide).find(e=>identity(e)===targetId);if(target&&alive(target))c.applyHeal(c.actor,r.settledAmount);}});},
};
export const HATHAWAY_DAMAGE_TRANSFORMS={'歸魂天裁':(c:C,s:Skill)=>c.self.currentHp>c.target.currentHp?{...s,power:s.power*(1+1.5*Math.floor((blood(c,c.targetSide)?.count||0)/350))}:s};
export const HATHAWAY_ON_INVALID={'王.夢蝕神律':(c:C)=>{clearTurn(c);op(c,'stat_clear',{side:'opp',kind:'up'});c.applyStatusWithImmunityCheck(c.targetSide,'沉睡',3);}};
/** 被附加者的印記與持續效果不依賴來源仍在場或存活。 */
export const HATHAWAY_GLOBAL_LIFECYCLES={held:(c:C,event:E,data:any={})=>{
 const m=blood(c),onField=field(c);
 if(onField&&event===E.AFTER_ACTION){
  for(const t of timersFor(c,c.actor)){
   if(t.remaining<=0||t.pendingActivation||t.ownerBattleId&&t.ownerBattleId!==identity(c.self))continue;
   const regen=t.payload?.block?.attachmentRegen;
   if(regen){const factor=regen.doubleBelowHalf&&c.self.currentHp<c.self.maxHp/2?2:1;const base=c.self.maxHp,nominal=Math.floor(base*regen.ratio*factor);c.applyHeal(c.actor,nominal,{onSettled:r=>{c.applyPinkDamage(c.targetSide,r.hpGained,'仙元返照',undefined,undefined,'percent',{percentBasis:{base,ratio:r.hpGained/base}});}});}
   const cycle=t.payload?.block?.skillReactionStatusCycle;
   if(cycle){if(data.skill?.category==='屬性')c.applyStatChange(c.actor,{atk:-1,def:-1,spatk:-1,spdef:-1,speed:-1,accuracy:-1});else{
    const caster=c.getFullTeam(cycle.sourceSide).find(e=>identity(e)===cycle.sourceId);const origin=caster&&c.contextForElf?.(cycle.sourceSide,caster);
    for(const status of cycle.statuses)origin?.applyStatusWithImmunityCheck(c.actor,status,3,false,identity(c.self));
   }}
  }
 }
 if(event===E.POTION_DAMAGE){const bonus=Number(c.getPlayerState('potionDamageBonusNext'))||0;if(bonus){data.amount+=bonus;c.setPlayerState('potionDamageBonusNext',undefined);}const t=timersFor(c,c.actor).find(t=>t.id==='hathaway_potion_next'&&t.remaining>0);if(t)c.consumeTimer?.(c.actor,t.id);}
 if(m&&event===E.BEFORE_STATUS_INFLICT&&!data.transformed){data.transformed=true;data.status='沉睡';data.duration=3;data.targetSide=c.actor;data.targetBattleId=identity(c.self);c.applyTrueDamage(c.actor,50,'歸魂血光');}
 if(m&&event===E.OPPONENT_AFTER_ACTION&&data.skill?.category!=='屬性'&&(c.self.currentHp<300||c.target.currentHp<300)){c.applyTrueDamage(c.actor,250+m.count,'歸魂血光');c.setPlayerState('noHealTurns',1);}
 if(event===E.BEFORE_DAMAGE){const comp=data.damageComp||data;if(!comp.isIncoming||comp.damageCategory!=='percent')return;
  if(m){const base=comp.percentBase??c.self.maxHp,ratio=comp.percentRatio??(base>0?comp.base/base:0);comp.base=comp.percentBase!==undefined?(base+m.count)*ratio+(comp.percentFlat||0):comp.base+m.count*ratio;
   comp.afterDamage=combineSettlementCallbacks(comp.afterDamage,r=>{if(r.hpLost>0)c.setPlayerState('returningBloodRestoreAtPhaseEnd',{value:m.count,round:c.roundNumber});else if(comp.sourceSide!==c.actor){changeBlood(c,c.actor,m.count-300);const holder=c.contextForElf?.(c.actor,c.self)||c;const from=holder.getFullTeam(m.effects!.sourceSide).find(e=>identity(e)===m.effects!.sourceId);c.applyPinkDamage(c.actor,150,'歸魂血光汲取',undefined,undefined,'fixed',{onSettled:d=>{if(from&&alive(from)&&identity(active(c,m.effects!.sourceSide))===identity(from))c.applyHealToElf?.(m.effects!.sourceSide,identity(from),d.settledAmount);}});}});
  }
  const echo=c.getPlayerState('percentEchoUntilBattleEnd');if(echo&&!comp.reaction)comp.afterDamage=combineSettlementCallbacks(comp.afterDamage,r=>{if(r.settledAmount>0){const from=c.getFullTeam(echo.sourceSide).find(e=>identity(e)===echo.sourceId);const origin=from&&c.contextForElf?.(echo.sourceSide,from);origin?.applyDamageToElf?.(c.actor,identity(c.self),Math.floor(r.settledAmount*echo.ratio),'percent',{reaction:true,label:'仙衣'});}});
 }
 if(event===E.BATTLE_PHASE_END){
  const finish=(ctx:C)=>{const pending=ctx.getPlayerState('returningBloodRestoreAtPhaseEnd');if(pending&&pending.round===ctx.roundNumber){ctx.clearMark(BLOOD,ctx.actor,identity(ctx.self));ctx.updateAnyElf(ctx.actor,identity(ctx.self),{maxHp:ctx.self.maxHp+pending.value});ctx.setPlayerState('returningBloodRestoreAtPhaseEnd',undefined);}};
  finish(c);
  if(onField)for(const mark of c.getAllMarks?.(c.actor)||[]){if(mark.id!==BLOOD||!mark.ownerBattleId||mark.ownerBattleId===identity(c.self))continue;const holder=c.getFullTeam(c.actor).find(e=>identity(e)===mark.ownerBattleId);const own=holder&&c.contextForElf?.(c.actor,holder);if(own)finish(own);}
 }
 if(onField&&(event===E.STAT_BOOST_CLEARED||event===E.TURN_EFFECTS_CLEARED)&&c.getPlayerState('hathawayNextClearNightmare')){c.setPlayerState('hathawayNextClearNightmare',false);c.applyStatusWithImmunityCheck(c.targetSide,'噩夢',3);}
 if(onField&&event===E.ON_KILL&&c.skill?.name==='王·天幻神光')c.setOpponentState('nextElfEntranceDrainRatio',.5);
 if(onField&&event===E.ON_ENTRANCE&&c.getPlayerState('nextElfEntranceDrainRatio')){const ratio=c.getPlayerState('nextElfEntranceDrainRatio');c.setPlayerState('nextElfEntranceDrainRatio',undefined);const enemy=c.contextForElf?.(c.targetSide,c.target);if(enemy)drain(enemy,c.self.maxHp*ratio,'percent');}
}};
