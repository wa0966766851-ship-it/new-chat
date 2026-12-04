import assert from 'node:assert/strict';
import {auraPanelPatch,grantHermesAura,runHermesAura,restoreHermesAuraRecords} from '../src/effects/hermesAura';
import {EffectTiming as E,type BattleEventContext as C} from '../src/effects/types';
import type {Elf} from '../src/types';
const unit=(id:string)=>({id,battleId:id,currentHp:80,maxHp:100,calculatedStats:{hp:100,atk:20,def:20,spatk:20,spdef:20,speed:20},effects:[]}) as unknown as Elf;
const a=unit('a'),b=unit('b'),foe=unit('foe');
const patch=auraPanelPatch(a,.5);assert.equal(patch.maxHp,200);assert.equal(patch.calculatedStats?.atk,120,'sum 200 /2 added to every stat');
assert.equal(patch.currentHp,80,'raising maximum is not healing');
const reduced=auraPanelPatch({...a,...patch},-.3);assert.equal(reduced.maxHp,1);assert.equal(reduced.calculatedStats?.atk,1);assert.equal(reduced.currentHp,1,'six stats clamp at1, current HP clamps to max');
assert.ok(!('accuracy' in reduced.calculatedStats!)&&!('evasion' in reduced.calculatedStats!));
for(const side of ['p1','p2'] as const){
 const bank:Record<string,any>={},marks:any[]=[],other=side==='p1'?'p2':'p1';
 Object.assign(a,unit('a'));Object.assign(b,unit('b'));
 const make=(elf:Elf)=>({actor:side,self:elf,targetSide:other,target:foe,getPlayerState:(k:string)=>bank[k],setPlayerState:(k:string,v:any)=>{bank[k]=v;},setMark:(m:any)=>{marks.push(m);},getFullTeam:()=>[a,b],updateAnyElf:(_s:any,id:string,p:any)=>Object.assign(id==='a'?a:b,p),applyStatusWithImmunityCheck:(_s:any,n:string,d:number)=>{elf.effects=[...elf.effects!,{id:n,name:n,duration:d}];return {success:true};}}) as unknown as C;
 const c=make(a);grantHermesAura(c);grantHermesAura(c);assert.equal(marks.length,1,'battle-start grant idempotent');
 const apply=(elf:Elf,n:string,success=true)=>runHermesAura(make(elf),E.AFTER_STATUS_INFLICT,{status:n,success,targetSide:other});
 apply(a,'噩夢',false);assert.equal(a.maxHp,100,'failed application gives no boost or count');
 apply(a,'噩夢');assert.equal(a.maxHp,200);assert.equal(a.calculatedStats.atk,120);
 apply(a,'噩夢');apply(b,'噩夢');assert.ok(bank.teamHermesAura.records.includes('噩夢'),'a2 + b1 must not combine');
 assert.equal(b.maxHp,200,'each elf receives own first boost');
 apply(a,'睡眠');assert.equal(a.maxHp,200,'first boost is per elf, not per status');
 apply(a,'噩夢');assert.ok(!bank.teamHermesAura.records.includes('噩夢'));assert.equal(a.maxHp,1);assert.equal(b.maxHp,200,'penalty applies only to triggering marked elf');
 restoreHermesAuraRecords(c);assert.ok(bank.teamHermesAura.records.includes('噩夢'));assert.equal(bank.teamHermesAura.counts.a['噩夢'],3,'restoration does not erase battle totals');
 a.effects=[{id:'睡眠',name:'睡眠',duration:3},{id:'燒傷',name:'燒傷',duration:2},{id:'平靜',name:'平靜',duration:2}];
 runHermesAura(c,E.SELF_STATUS_APPLIED,{status:'睡眠'});
 assert.ok(!a.effects.some(e=>e.id==='睡眠'||e.id==='燒傷'));assert.ok(a.effects.some(e=>e.id==='平靜'));assert.ok(a.effects.some(e=>e.id==='驚醒'&&e.duration===3));
}
console.log('Hermes aura: six-stat sum and floor1, per-elf/per-status counts, source-side success only, record restoration and selective conversion passed.');
