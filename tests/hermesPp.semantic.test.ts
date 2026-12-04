import assert from 'node:assert/strict';
import {handleHermesPpChange,consumeHermesNextUse,HERMES_NEXT_USE} from '../src/effects/hermesPp';
import {createObservedStateTracker} from '../src/battle/observedState';
import type {Elf} from '../src/types';
import type {BattleEventContext as C} from '../src/effects/types';
const unit=(id:string,hp=100)=>({id,battleId:id,currentHp:hp,maxHp:100,skills:[{name:'a',pp:2,maxPp:5},{name:'b',pp:3,maxPp:10}],calculatedStats:{hp:100,atk:10,def:10,spatk:10,spdef:10,speed:10},statStages:{},effects:[]}) as unknown as Elf;
for(const side of ['p1','p2'] as const){
 const other=side==='p1'?'p2':'p1';
 const holder=unit('hermes',0),own=unit('active',10),enemy=unit('enemy'),bench=unit('other-bench');
 const teams={p1Team:side==='p1'?[own,holder]:[enemy,bench],p2Team:side==='p2'?[own,holder]:[enemy,bench]};
 const tracker=createObservedStateTracker();tracker.collect(teams);
 const banks=new Map<string,Record<string,any>>(),heals:number[]=[],damage:any[]=[];let observed=0;
 const ctx=(actor:typeof side,self:Elf):C=>{
  const opp=actor==='p1'?'p2':'p1',bank=banks.get(self.id)||{};banks.set(self.id,bank);
  const activeFor=(s:typeof side)=>teams[`${s}Team`][0];
  const update=(s:typeof side,id:string,patch:Partial<Elf>)=>{Object.assign(teams[`${s}Team`].find(e=>e.id===id)!,patch);for(const change of tracker.collect(teams)){if(++observed>20)throw Error('Recursive passive');handleHermesPpChange(ctx(side,holder),change);}};
  return {actor,self,targetSide:opp,target:activeFor(opp),activeP1:activeFor('p1'),activeP2:activeFor('p2'),getFullTeam:(s:typeof side)=>teams[`${s}Team`],contextForElf:ctx,
   getPlayerState:(k:string)=>bank[k],setPlayerState:(k:string,v:any)=>{bank[k]=v;},setOpponentState:(k:string,v:any)=>{const e=activeFor(opp),b=banks.get(e.id)||{};banks.set(e.id,b);b[k]=v;},
   p1Timers:[],p2Timers:[],updateAnyElf:update,updateElf:(s:typeof side,p:Partial<Elf>)=>update(s,activeFor(s).id,p),
   applyHeal:(s:typeof side,n:number,opts:any)=>{heals.push(n);const e=activeFor(s),gain=Math.min(n,e.maxHp-e.currentHp);e.currentHp+=gain;opts?.onSettled?.({hpGained:gain});},
   applyPinkDamage:(s:typeof side,n:number,...rest:any[])=>{damage.push({side:s,n,kind:rest[3]});},
   applyDamageToElf:(s:typeof side,id:string,n:number,kind:string,opts:any)=>damage.push({side:s,id,n,kind,elem:opts.elem,label:opts.label,targetIsSelf:id===(activeFor(s).battleId||activeFor(s).id)}),emitElfEvent:()=>{},
  } as unknown as C;
 };
 const fire=()=>{for(const change of tracker.collect(teams))handleHermesPpChange(ctx(side,holder),change);};
 enemy.skills[1].pp--;fire();
 // 2026-12-04 平衡：恢復量 ½→⅓、PP 回復 ½→⅓、附加傷害 350→150。
 assert.deepEqual(heals,[33],`${side}: dead bag holder still triggers exactly once`);
 assert.equal(own.currentHp,43);assert.equal(own.skills[0].pp,2);assert.equal(own.skills[1].pp,7,'same slot gains ceil(max/3)');
 assert.equal(damage[0].kind,'percent');assert.equal(damage[0].n,33);
 assert.ok(banks.get(enemy.id)?.[HERMES_NEXT_USE]);
 consumeHermesNextUse(ctx(other,enemy));consumeHermesNextUse(ctx(other,enemy));
 const nextHit=damage.filter(d=>d.kind==='skill_attribute');
 assert.equal(nextHit.length,1,'next-use damage consumes once as attached skill damage');
 assert.equal(nextHit[0].elem,'遠古.超能');assert.equal(nextHit[0].n,150);
 // 方向與來源：對方（other）在自己身上受技能傷害，來源標示「界主·技能回響」＝效果施加者赫爾墨斯。
 assert.equal(nextHit[0].side,other,`${side}: 傷害記在對方陣營`);
 assert.equal(nextHit[0].targetIsSelf,true,`${side}: 對方對自己造成技能傷害`);
 assert.equal(nextHit[0].label,'界主·技能回響',`${side}: 來源標示為赫爾墨斯的效果`);
 bench.skills[0].pp--;fire();assert.equal(heals.length,1,'unrelated benched PP does not trigger');
 holder.skills[0].pp--;fire();assert.equal(heals.length,2,'holder own PP triggers while benched/dead');
 holder.isVanished=true;enemy.skills[0].pp--;fire();assert.equal(heals.length,2,'vanished holder is inactive');
}
console.log('Hermes PP passive: P1/P2, same slot, dead versus vanished, self-restoration recursion, bench scope and delayed typed damage passed.');
