import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {HERMES_SEED}=await h.server.ssrLoadModule('/src/data/hermes.ts');
 for(const side of ['p1','p2'] as const){
  const attach=h.kitSkill('測試睡眠',[{op:'status',p:{side:'opp',status:'睡眠',turns:3,chance:100}}]);
  const holder=()=>h.unit('hermes-bag',1000,[h.wait()],{extra:{name:HERMES_SEED.name,soulMark:HERMES_SEED.soulMark}});
  const self=h.unit('fighter',1000,[attach]);
  const [turn]=await h.play(side,{self,selfBench:[holder()],opp:h.unit('target',5000,[h.wait()]),turns:()=>[0,'pass']});
  const sum=Object.values(self.calculatedStats).reduce((n:number,v:any)=>n+v,0);
  const delta=Math.floor(sum*.5);
  assert.equal(turn.self.maxHp,1000+delta,`${side} first actual infliction adds half pre-change six-stat sum`);
  assert.equal(turn.self.calculatedStats.atk,300+delta);
  const marks=turn.state[`${side}Marks`];assert.ok(marks.some((m:any)=>m.id==='hermes_aura'&&m.scope==='team'));
  const failed=h.kitSkill('測試免疫',[{op:'immune_status_turns',p:{turns:5,cls:'',reflect:false}}]);
  const [immune]=await h.play(side,{self:h.unit('fighter',1000,[attach],{speed:50}),selfBench:[holder()],opp:h.unit('target',5000,[failed],{speed:250}),turns:()=>[0,0]});
  assert.equal(immune.self.maxHp,1000,`${side} immune attempt must not grant first mark boost`);
 }
 console.log('Hermes aura engine integration: battle-start team grant, successful source event and immune failures passed on both sides.');
}finally{await h.close();}
