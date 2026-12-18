import assert from 'node:assert/strict';
import {runHermesFifths} from '../src/effects/hermesFifths';
import {EffectTiming as E,type BattleEventContext as C} from '../src/effects/types';
import type {Elf,Skill} from '../src/types';
import {normalizePpPatch,settlePpChanges} from '../src/battle/ppTransitions';
import {restorePp} from '../src/effects/newElfOperations';
import {isZeroPpExempt,isPpCostFree} from '../src/battle/ppExemptions';
const FIRST='神殞.無終奇談',SECOND='神殞.碎夢無疆';
const unit=(id:string,fifth:string,pp=5)=>({id,battleId:id,name:id,currentHp:1000,maxHp:1000,skills:[{name:'normal',pp:2,maxPp:10,category:'特殊',power:100},{name:fifth,isFifthSkill:true,pp,maxPp:5,category:'特殊',power:180}],effects:[],calculatedStats:{hp:1000,atk:100,def:100,spatk:100,spdef:100,speed:100}}) as unknown as Elf;
for(const side of ['p1','p2'] as const){
 const other=side==='p1'?'p2':'p1',self=unit('self',SECOND),opp=unit('opp','opponent fifth'),team={p1:side==='p1'?[self]:[opp],p2:side==='p2'?[self]:[opp]};
 const banks=new Map<string,Record<string,any>>(),statuses:any[]=[],after:Array<(c:C)=>void>=[],expelled:any[]=[],killed:any[]=[],marks:any[]=[];
 const make=(s:typeof side,owner:Elf):C=>{const bank=banks.get(owner.id)||{};banks.set(owner.id,bank);const enemy=s==='p1'?'p2':'p1';const otherBank=()=>{const id=team[enemy][0].id,b=banks.get(id)||{};banks.set(id,b);return b;};return {actor:s,self:owner,targetSide:enemy,target:team[enemy][0],activeP1:team.p1[0],activeP2:team.p2[0],roundNumber:4,actionId:7,skill:owner.skills[1],p1Timers:[],p2Timers:[],
  getFullTeam:(t:typeof side)=>team[t],getPlayerState:(k:string)=>bank[k],setPlayerState:(k:string,v:any)=>{bank[k]=v;},getOpponentState:(k:string)=>otherBank()[k],setOpponentState:(k:string,v:any)=>{otherBank()[k]=v;},
  updateAnyElf:(t:typeof side,id:string,p:any)=>{const e=team[t].find(x=>x.id===id)!;Object.assign(e,normalizePpPatch(p,e));},contextForElf:make,
  applyStatusWithImmunityCheck:(t:any,n:string,d:number)=>{statuses.push([t,n,d]);return {success:true};},emitElfEvent:()=>{},getMarks:()=>marks,setMark:(m:any)=>marks.push(m),
  applyInstantKill:(t:any)=>killed.push(t),afterDamageChain:(f:any)=>after.push(f),expel:(t:any)=>expelled.push(t),addLog:()=>{},
 } as unknown as C;};
 let c=make(side,self);
 runHermesFifths(c,E.ON_ENTRANCE);assert.equal(self.skills[1].pp,0);assert.equal(opp.skills[1].pp,0);
 assert.equal(self.skills[1].ppRecoveryLockedUntilSwitch,true);assert.equal(opp.skills[1].ppRecoveryLockedUntilSwitch,undefined);
 assert.equal(isZeroPpExempt(self,{...self.skills[0],pp:0}),true);assert.equal(isPpCostFree(self,self.skills[0]),false,'unrestricted is not free cost');
 restorePp(c,side,self);restorePp(c,other,opp);assert.equal(self.skills[0].pp,10);assert.equal(self.skills[1].pp,0);assert.equal(opp.skills[1].pp,5,'only own fifth recovery is locked');
 runHermesFifths(make(other,opp),E.ACTION_PHASE_ENTER,{actingSide:other,skill:opp.skills[1]});assert.equal(banks.get(opp.id)?.actionPreventedRound,4);
 opp.currentHp=299;runHermesFifths(c,E.ROUND_END);assert.deepEqual(killed,[other]);
 opp.currentHp=300;runHermesFifths(c,E.ROUND_END);assert.equal(opp.fatalResistSeal,'armed');assert.equal(marks[0].id,'fatal_resist_seal','uses existing mark contract');
 const comp:any={damageCategory:'skill_attack',isIncoming:false,multiplier:.75,multiplierReductionProduct:.75,decreasePercent:.5,flatReduction:10};runHermesFifths(c,E.ACTUAL_SKILL_USE,{skill:self.skills[1]});runHermesFifths(c,E.BEFORE_DAMAGE,{damageComp:comp});comp.beforeFinalDamage.forEach((f:any)=>f());assert.equal(comp.multiplier,1);assert.equal(comp.decreasePercent,0);assert.equal(comp.flatReduction,0);assert.ok(statuses.some(s=>s[1]==='夢囈'));
 runHermesFifths(c,E.ON_SWITCH_OUT);restorePp(c,side,self);assert.equal(self.skills[1].pp,5);assert.equal(self.skills[1].zeroPpGrantsUnrestricted,undefined);
 Object.assign(self,unit('self',FIRST,2));Object.assign(opp,unit('opp','opponent fifth',0));c=make(side,self);statuses.length=0;
 runHermesFifths(c,E.ON_ENTRANCE);assert.equal(self.skills[1].pp,5);assert.equal(opp.skills[1].pp,5);assert.equal(statuses.filter(s=>s[1]==='沉默').length,2);
 runHermesFifths(c,E.BEFORE_TURN_RESOLVE);const priority={base:-2,bonus:0};runHermesFifths(c,E.FINALIZE_PRIORITY,{priorityComp:priority});assert.equal(priority.base,0);
 const enemyPriority={base:3,bonus:1};runHermesFifths(make(other,opp),E.FINALIZE_PRIORITY,{priorityComp:enemyPriority});assert.deepEqual(enemyPriority,{base:0,bonus:0});assert.equal(statuses.filter(s=>s[1]==='驚醒').length,2,'one success response per selection');
 self.currentHp=100;assert.equal(runHermesFifths(c,E.FATAL_RESIST,{fatalDamage:5000}),true);assert.equal(self.currentHp,self.maxHp);assert.equal(self.skills[1].pp,5);assert.equal(self.skills[0].pp,10);assert.deepEqual(expelled,[],'never switch target during fatal settlement');assert.equal(after.length,1);after[0](c);assert.deepEqual(expelled,[side,other]);assert.equal((self as any).fatalHold,undefined,'rebirth must not open a fatal hold window');
}
const guarded=unit('guard',SECOND,5);guarded.skills[1].ppRecoveryLockedUntilSwitch=true;guarded.effects=[{id:'星護',name:'星護',duration:3}];
assert.equal(settlePpChanges(guarded,guarded.skills.map((s,i)=>i?{...s,pp:0}:s)).patch.skills![1].pp,0,'PP restoration on zero also obeys own-slot recovery lock');
console.log('Hermes fifths: both sides, entry recovery/clear, own-only PP lock, zero-PP selection, priority ignore, existing mark, conditional instant kill, reduction ignore and deferred rebirth ejection passed.');
