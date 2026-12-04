/** Actual engine PP cost and observer dispatch, without a browser or network listener. */
import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {HERMES_SEED}=await h.server.ssrLoadModule('/src/data/hermes.ts');
 for(const side of ['p1','p2'] as const){
  for(const vanished of [false,true]){
   const holder=h.unit('hermes-bag',0,[h.wait()],{extra:{name:HERMES_SEED.name,soulMark:HERMES_SEED.soulMark,isVanished:vanished}});
   const self=h.unit('fighter',100,[{...h.wait(),pp:5,maxPp:20}],{maxHp:1000});
   const [turn]=await h.play(side,{self,selfBench:[holder],opp:h.unit('target',5000,[h.wait()]),turns:()=>[0,'pass']});
   // 2026-12-04 平衡：恢復量 ½→⅓（maxHp 1000 → +333）、PP 回復 ½→⅓（10→7）、附加傷害 350→150。
   assert.equal(turn.self.currentHp,vanished?100:433,`${side}: bag passive, dead vs vanished`);
   assert.equal(turn.self.skills[0].pp,vanished?4:11,`${side}: actual cost -1; only corresponding slot +7 once`);
   assert.equal(turn.opp.currentHp,vanished?5000:4667,`${side}: percent damage from actual healing`);
  }
 }
 console.log('Hermes engine PP integration: actual normal cost, dead/vanished bag scope, heal, percent damage and no recursive restore passed for both sides.');
}finally{await h.close();}
