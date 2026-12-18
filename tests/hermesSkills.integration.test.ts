import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {HERMES_SEED}=await h.server.ssrLoadModule('/src/data/hermes.ts');
 const skill=(n:string)=>({...HERMES_SEED.skillPool.find((s:any)=>s.name===n)});
 for(const side of ['p1','p2'] as const){
  const scroll=skill('創世殘卷');assert.equal(scroll.isSureHit,false);assert.equal(scroll.accuracy,0);
  const [recalc]=await h.play(side,{self:h.unit('carrier',100,[scroll],{maxHp:1000}),opp:h.unit('target',10000,[h.wait()]),turns:()=>[0,'pass']});
  assert.equal(recalc.self.skills[0].pp,4,'recalculation does not spend PP twice');
  assert.equal(recalc.self.statStages.spatk,1,'carried scroll responds to actual PP consumption');
  assert.ok(recalc.opp.currentHp<10000,'0% accuracy fails then uses three-power same-type damage recalculation');
  const veil=skill('夢隱天幕');
  const expiry=await h.play(side,{self:h.unit('carrier',100,[veil],{maxHp:1000}),opp:h.unit('target',10000,[h.wait()]),turns:(_e,t)=>t===1?[0,'pass']:['pass','pass']},7);
  assert.equal(expiry.at(-1).self.currentHp,1000,'veil expiration resets HP');assert.equal(expiry.at(-1).self.skills[0].pp,5,'veil expiration resets PP');
  const clear=h.kitSkill('清除',[{op:'clear_turn',p:{side:'opp'}}]);
  const cleared=await h.play(side,{self:h.unit('carrier',100,[veil],{maxHp:1000}),opp:h.unit('target',10000,[clear]),turns:(_e,t)=>t===1?[0,'pass']:['pass',0]},2);
  assert.equal(cleared[1].self.currentHp,1000,'veil removal resets immediately');assert.equal(cleared[1].self.skills[0].pp,5);
  const [awake]=await h.play(side,{self:h.unit('carrier',1000,[skill('夢隱見花枯')]),opp:h.unit('target',10000,[h.wait()]),turns:()=>[0,'pass']});
  assert.ok(h.statuses(awake.self).includes('驚醒'));assert.ok(h.statuses(awake.opp).includes('沉默'));
  const [erase]=await h.play(side,{self:h.unit('carrier',100,[skill('滅跡')],{maxHp:1000}),opp:h.unit('target',10000,[h.wait()]),turns:()=>[0,'pass']});
  assert.ok(erase.self.shield>0&&erase.self.barrier>0,'low attack damage produces shield and barrier from drain');
 }
 console.log('Hermes four skills: both sides, scroll 0% miss/recalculation/one PP cost, carried stages, veil expiry/removal reset, awake/silence and low-damage drain shields passed.');
}finally{await h.close();}
