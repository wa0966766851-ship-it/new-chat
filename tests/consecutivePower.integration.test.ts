import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 for(const side of ['p1','p2'] as const){
  const skill=h.kitSkill('累積攻擊',[{op:'consecutive_power',p:{step:20,cap:150}}],{category:'物理',power:90});
  const history=await h.play(side,{self:h.unit('source',100000,[skill,h.wait()]),selfBench:[h.unit('bench',100000,[h.wait()])],opp:h.unit('target',100000,[h.wait()]),turns:(_e,t)=>[t===3?1:t===5?{switch:1}:t===6?{switch:0}:0,'pass']},7);
  assert.deepEqual([history[0],history[1],history[3],history[6]].map(r=>r.state[`${side}RegistryState`].skillUseSequence?.count),[1,2,1,1],`${side} 正式積木路由：連用、換招、下場重置`);
  const {calculateDamage}=await h.server.ssrLoadModule('/src/utils/damageCalculator.ts');
  const actor=history[0].self,target=history[0].opp;
  const capped={powerAddThisAction:80,powerMultiplierThisAction:4,powerCapThisAction:{actionId:12,ownerBattleId:actor.battleId||actor.id,cap:150}};
  const withCap=calculateDamage(actor,target,actor.skills[0],side,undefined,undefined,1,false,undefined,undefined,{actionId:12},undefined,undefined,side==='p1'?capped:{},side==='p2'?capped:{});
  const reference=calculateDamage(actor,target,{...actor.skills[0],power:150},side,undefined,undefined,1,false,undefined,undefined,{actionId:12});
  assert.equal(withCap.damage,reference.damage,`${side} 威力加值與4倍倍率之後，實際公式仍為150威力`);
 }
 console.log('P1/P2 正式引擎連續威力與最終公式上限通過');
}finally{await h.close();}
