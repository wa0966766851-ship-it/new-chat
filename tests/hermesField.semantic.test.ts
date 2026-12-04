import assert from 'node:assert/strict';
import {runHermesField} from '../src/effects/hermesField';
import {EffectTiming as E,type BattleEventContext as C} from '../src/effects/types';
import type {Elf} from '../src/types';
const unit=(id:string,maxHp=1000)=>({id,battleId:id,currentHp:maxHp,maxHp,shield:0,barrier:0,skills:[],calculatedStats:{hp:maxHp,atk:100,def:100,spatk:100,spdef:100,speed:100},statStages:{atk:0}}) as unknown as Elf;
for(const side of ['p1','p2'] as const){
 const other=side==='p1'?'p2':'p1',own=unit('hermes'),foe=unit('foe'),bench=unit('bench'),extra={...unit('extra',2),isExtra:true};
 const team={p1:side==='p1'?[own]:[foe,bench,extra],p2:side==='p2'?[own]:[foe,bench,extra]};
 const bank:Record<string,any>={},timers:any[]=[],statuses:any[]=[];let success=true;
 const make=(s:typeof side,self:Elf):C=>({actor:s,targetSide:s==='p1'?'p2':'p1',self,activeP1:team.p1[0],activeP2:team.p2[0],roundNumber:1,
  getFullTeam:(s:typeof side)=>team[s],getPlayerState:(k:string)=>bank[self.id+':'+k],setPlayerState:(k:string,v:any)=>{bank[self.id+':'+k]=v;},
  updateElf:(s:typeof side,p:any)=>Object.assign(team[s][0],p),updateAnyElf:(s:typeof side,id:string,p:any)=>Object.assign(team[s].find(e=>e.id===id)!,p),
  addTimerTo:(_s:any,t:any)=>{const i=timers.findIndex(x=>x.id===t.id);if(i>=0)timers[i]=t;else timers.push(t);},p1Timers:timers,p2Timers:timers,
  applyStatusWithImmunityCheck:(s:any,n:string,d:number)=>{statuses.push([s,n,d]);return {success};},applyShield:(s:typeof side,n:number)=>{team[s][0].shield=(team[s][0].shield||0)+n;},
  vanishElf:(_s:any,e:Elf)=>{e.isVanished=true;},contextForElf:make,
 }) as unknown as C;
 const c=make(side,own),event=(patch:any)=>({side:other,targetBattleId:foe.id,before:{},after:{shield:0,barrier:0},changedSlots:[],panelDelta:0,stagesChanged:false,statusesChanged:false,...patch});
 foe.shield=100;runHermesField(c,E.ELF_STATE_CHANGED,event({after:{shield:100,barrier:0}}));assert.equal(foe.shield,0);assert.deepEqual(statuses.pop(),[other,'沉睡',3]);
 foe.barrier=100;runHermesField(c,E.ELF_STATE_CHANGED,event({after:{shield:0,barrier:100}}));assert.equal(foe.barrier,0);assert.deepEqual(statuses.pop(),[other,'夢囈',1]);
 foe.statStages.atk=2;runHermesField(c,E.ELF_STATE_CHANGED,event({stagesChanged:true}));assert.equal(foe.statStages.atk,0);assert.deepEqual(statuses.pop(),[other,'魘昧',3]);
 // 2026-12-04 平衡：初始翻倍1次；每「合計」變化666點才+1次（原每10點+3次、初始3次）。
 const doubling=()=>timers.find(t=>t.id==='hermes_skill_doublings').payload.block.skillDamageDoublings;
 runHermesField(c,E.ELF_STATE_CHANGED,event({panelDelta:20}));assert.equal(doubling(),1,'未達666點仍為1次');
 runHermesField(c,E.ELF_STATE_CHANGED,event({panelDelta:5}));assert.equal(doubling(),1,'累計25點仍為1次（非舊制每10點+3）');
 runHermesField(c,E.ELF_STATE_CHANGED,event({panelDelta:641}));assert.equal(doubling(),2,'累計666點→2次');
 runHermesField(c,E.ELF_STATE_CHANGED,event({panelDelta:666}));assert.equal(doubling(),3,'累計1332點→3次');
 runHermesField(c,E.ELF_STATE_CHANGED,event({panelDelta:1}));assert.equal(doubling(),3,'更高紀錄保留：小變化不降級且重置回合數');
 assert.equal(timers.find(t=>t.id==='hermes_skill_doublings').remaining,3,'更高紀錄重置回合數為3');
 const out:any={damageCategory:'skill_attack',isIncoming:false};runHermesField(c,E.BEFORE_DAMAGE,{damageComp:out});assert.equal(out.binaryExponent,3);
 const fixed:any={damageCategory:'fixed',isIncoming:false};runHermesField(c,E.BEFORE_DAMAGE,{damageComp:fixed});assert.equal(fixed.binaryExponent,undefined);
 runHermesField(c,E.ELF_STATE_CHANGED,event({statusesChanged:true}));assert.equal(bench.maxHp,950);assert.equal(foe.maxHp,1000);assert.equal(extra.isVanished,true);
 success=false;runHermesField(c,E.AFTER_STATUS_INFLICT,{success:false});assert.equal(timers.find(t=>t.id==='hermes_nontrue_conversion').remaining,2);
 const incoming:any={damageCategory:'fixed',isIncoming:true};runHermesField(c,E.BEFORE_DAMAGE,{damageComp:incoming});const conversion=[...incoming.partialDamageConversions.values()][0] as any;assert.equal(conversion.ratio,.5);conversion.apply(50);assert.equal(own.shield,50);assert.equal(own.barrier,50);
 const truth:any={damageCategory:'true',isIncoming:true};runHermesField(c,E.BEFORE_DAMAGE,{damageComp:truth});assert.equal(truth.partialDamageConversions,undefined);
 runHermesField(c,E.ROUND_START);assert.deepEqual(statuses.slice(-2),[[other,'噩夢',3],[other,'沉睡',3]]);assert.equal(timers.find(t=>t.id==='hermes_next_received_crit').remaining,1);
}
console.log('Hermes field: both sides, immediate shield/barrier and stage removal, higher doubling record, bench/extra maxHP, failed-status conversion and round-start fallback passed.');
