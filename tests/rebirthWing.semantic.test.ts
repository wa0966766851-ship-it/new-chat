import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {REBIRTH_WING_SEED as wing} from '../src/data/rebirthWing';
import {compileEffectPlan} from '../src/effects/effectConnection';
import src from '../src/data/rebirthWingSource.json';
import {reviveBenchAndLink,reviveLinkedOwner} from '../src/battle/linkedRebirth';
import type {Elf} from '../src/types';

const raw=readFileSync('docs/sources/2987-rebirth-wing.txt');
assert.equal(createHash('sha256').update(raw).digest('hex'),src.sourceSha256);
const original=raw.toString('utf8').replaceAll('\r\n','\n');
assert.equal(wing.id,'2987');
assert.equal(Object.values(wing.baseStats).reduce((a,b)=>a+b,0),850);
assert.deepEqual(wing.skills.map(x=>x.name),src.awakened.map(x=>x.name));
assert.deepEqual(wing.skillPool.slice(5).map(x=>x.name),src.normal.map(x=>x.name));
assert.equal(wing.skillPool.filter(x=>x.isFifthSkill).length,2);
for(const [definition,kind] of [[wing.soulMark,'soul'],...wing.skillPool.map(x=>[x,'skill'])] as [any,'soul'|'skill'][]){
  assert.ok(original.includes(definition.description),definition.name+' 描述逐字');
  assert.ok(definition.kit?.length,definition.name+' 必須有 Kit');
  assert.deepEqual(compileEffectPlan(definition,kind,false).issues,[],definition.name);
  for(const e of definition.kit)assert.ok(original.includes(e.customText??''),e.customText);
}
const unit=(id:string,hp:number,maxHp=200):Elf=>({
  id,battleId:id,name:id,type:'王',currentHp:hp,maxHp,calculatedStats:{...wing.baseStats,hp:maxHp},skills:[{...wing.skills[0],pp:0}],baseStats:wing.baseStats,
} as Elf);
for(const side of ['p1','p2'] as const){
  const owner=unit('wing',0),other=unit('ally',0),vanished={...unit('vanished',0,0),isVanished:true},active=unit('alive',100);
  const team=[owner,other,vanished,active], sideState:any={};
  const c:any={actor:side,self:owner,observedEventSide:side,observedEventOwnerBattleId:'wing',rng:()=>0,
    getFullTeam:()=>team,getPlayerState:(k:string)=>sideState[k],setPlayerState:(k:string,v:any)=>{sideState[k]=v;},
    updateAnyElf:(_:string,id:string,o:Partial<Elf>)=>Object.assign(team.find(e=>e.battleId===id)!,o),addLog:()=>{},
    moveElfToEnd:(_:string,id:string)=>{team.push(team.splice(team.findIndex(e=>e.battleId===id),1)[0]);return true;}
  };
  const key='teamWingTest';
  assert.ok(reviveBenchAndLink(c,key));
  assert.equal(other.currentHp,200);
  assert.equal(owner.currentHp,0);
  assert.ok(!reviveBenchAndLink(c,key),'same defeat cannot run twice');
  assert.ok(!reviveLinkedOwner({...c,observedEventOwnerBattleId:'alive'},key));
  assert.ok(reviveLinkedOwner({...c,observedEventOwnerBattleId:'ally'},key));
  assert.equal(owner.currentHp,200);
  assert.equal(owner.skills[0].pp,owner.skills[0].maxPp);
  assert.ok(!reviveLinkedOwner({...c,observedEventOwnerBattleId:'ally'},key));
  owner.currentHp=0;
  sideState[key]={preferred:{id:'vanished',stats:{...wing.baseStats,hp:333}}};
  assert.ok(reviveBenchAndLink(c,key));
  assert.equal(team.length,4,'不得擠掉背包中的另一隻');
  assert.equal(team.at(-1)?.battleId,'vanished');
  assert.equal(team.at(-1)?.maxHp,333);
  assert.equal(team.at(-1)?.isVanished,false);
}
console.log('2987 原文、11 招結構與積木契約、雙側兩段復活／消逝錄值不替換通過');
