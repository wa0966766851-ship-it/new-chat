import assert from 'node:assert/strict';
import { WEIERSHI_SKILL_KITS } from '../src/data/weiershiKits';
import { runStmts } from '../src/blocks/runtime';
import { statStepMultiplier } from '../src/blocks/ops/powerStat';
const bai=WEIERSHI_SKILL_KITS['白皚紛爭'].filter(e=>e.params.clause?.raw.includes('上回合受到'));
assert.equal(bai.length,2);
const recalc=WEIERSHI_SKILL_KITS['樂園初誕'].find(e=>e.params.clause?.raw.includes('重新進行傷害結算'));
assert.ok(recalc);assert.equal(recalc.params.clause.trig,'self_invalid');
for(const actor of ['p1','p2'] as const)for(const stat of [0,259,260,519,520]){
 const self:any={id:'S',battleId:'S',currentHp:1000,maxHp:1000,shield:0,barrier:0,calculatedStats:{spatk:stat}};
 const target:any={id:'O',battleId:'O',currentHp:100000,maxHp:100000};
 const state:Record<string,any>={};let damage=0;
 const ctx:any={actor,targetSide:actor==='p1'?'p2':'p1',self,target,roundNumber:2,skill:{category:'特殊'},
 getStatuses:()=>({}),getFullTeam:(s:string)=>s===actor?[self]:[target],getPlayerState:(k:string)=>state[k],setPlayerState:(k:string,v:any)=>state[k]=v,
 applyShield:(_side:string,n:number)=>self.shield+=n,updateElf:(_side:string,p:any)=>Object.assign(self,p),
 applySkillTypeDamage:(_side:string,n:number,_label:string,p:any)=>{assert.equal(p.elem,'冰');damage+=n;return n}};
 const run=(entries:any[],data:any={})=>{for(const e of entries) runStmts(ctx,e.params.clause.body,{sourceKind:'skill',last:null,lastAmount:0,event:{data}} as any)};
 run(bai);assert.equal(self.shield,260);assert.equal(self.barrier,260);assert.equal(damage,0);
 state.receivedAttackDamageRound=1;run(bai);assert.equal(self.shield,260);assert.equal(self.barrier,260);assert.equal(damage,170*2**Math.floor(stat/260));
 state.receivedAttackDamageRound=2;run(bai);assert.equal(self.shield,520);assert.equal(damage,170*2**Math.floor(stat/260));
 run([recalc],{invalid:false});assert.equal(state.skillRecalculationRequest,undefined);
 run([recalc],{invalid:true});assert.equal(state.skillRecalculationRequest.powerMultiplier,2**Math.floor(stat/260));
 assert.ok(Number.isFinite(statStepMultiplier({calculatedStats:{spatk:1e100}},'spatk',260)));
}
console.log('白皚紛爭上回合分支、能力階梯及樂園初誕無效重算：雙側通過');
