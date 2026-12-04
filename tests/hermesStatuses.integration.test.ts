import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 for(const side of ['p1','p2'] as const){
  const status=(id:string,n=3)=>({id,name:id,duration:n});
  const attack={...h.wait(),name:'測試攻擊',category:'特殊',power:100,pp:5,maxPp:5};
  const [used]=await h.play(side,{self:h.unit('normal-holder',10000,[attack],{extra:{effects:[status('驚醒')]}}),opp:h.unit('target',10000,[h.wait()]),turns:()=>[0,'pass']});
  assert.equal(used.self.skills[0].pp,0,`${side}: attack uses all PP at round end without Hermes`);
  const [unused]=await h.play(side,{self:h.unit('normal-holder',10000,[h.wait()],{extra:{effects:[status('驚醒',1)]}}),opp:h.unit('target',10000,[h.wait()]),turns:()=>['pass','pass']});
  assert.ok(h.statuses(unused.self).includes('臣服')&&h.statuses(unused.self).includes('害怕'));
  const damage=h.kitSkill('測試固定',[{op:'dmg',p:{flat:100,type:'固定'}}]);
  const [hit]=await h.play(side,{self:h.unit('normal-holder',10000,[h.wait()],{extra:{effects:[status('夢囈'),status('星佑')]}}),opp:h.unit('target',10000,[damage]),turns:()=>['pass',0]});
  assert.ok(h.statuses(hit.self).includes('睡眠'));assert.ok(h.statuses(hit.self).includes('星佑'));assert.ok(!h.statuses(hit.self).includes('夢囈'));
  const [ended]=await h.play(side,{self:h.unit('normal-holder',10000,[h.wait()],{extra:{effects:[status('夢囈',1),status('星佑')]}}),opp:h.unit('target',10000,[h.wait()]),turns:()=>['pass','pass']});
  assert.ok(h.statuses(ended.self).includes('沉睡'));assert.ok(h.statuses(ended.self).includes('星佑'));
 }
 console.log('Dream statuses engine integration: ordinary holders, deferred PP, unused alert evolution, dreamtalk damage/expiry and other-status preservation passed for both sides.');
}finally{await h.close();}
