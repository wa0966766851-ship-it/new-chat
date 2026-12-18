import assert from 'node:assert/strict';
import {transferredDamageTargets} from '../src/battle/damageTargeting';
import {advanceStatusEffect} from '../src/battle/statusLifecycle';
const e=(id:string,hp=100)=>({id,battleId:id,name:id,currentHp:hp,maxHp:100,skills:[],battleStatuses:{噩夢:3}} as any);
const source=e('source'),team=[source,e('ally'),e('dead',0),{...e('gone'),isVanished:true}];
const targets=transferredDamageTargets(source,'p1','p2',team,5,()=>0)!;
assert.deepEqual(targets.map(x=>x.id),['source','ally']);
assert.equal(new Set(targets).size,targets.length);
assert.equal(transferredDamageTargets(source,'p1','p1',team,1,()=>0),null,'已轉移到己方不再重抽');
assert.equal(transferredDamageTargets({...source,battleStatuses:{}},'p1','p2',team,1,()=>0),null);
for(const [r,status]of [[.499,'沉睡'],[.5,'睡眠']] as const){const next=advanceStatusEffect({id:'噩夢',name:'噩夢',duration:1} as any,{},()=>r).transformed;assert.equal(next?.id,status);assert.equal(next?.duration,3);}
for(const [r,n]of [[0,1],[.5,2],[.999,3]])assert.equal(advanceStatusEffect({id:'沉睡',name:'沉睡',duration:1} as any,{},()=>r).transformed?.duration,n);
console.log('✓ 噩夢：無放回目標轉移、存活上限、50%衍化；沉睡1–3回合');
