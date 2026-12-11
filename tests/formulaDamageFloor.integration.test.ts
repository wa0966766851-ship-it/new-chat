import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const attack=(floor=true,extra:any[]=[])=>h.kitSkill('公式下限', [...(floor?[{op:'formula_damage_floor',p:{amount:1000}}]:[]),...extra],{category:'物理',power:1});
 for(const side of ['p1','p2'] as const){
  for(const [defense,shield,loss] of [
   [[],0,1000],
   [[{op:'dmg_mod_turns',p:{turns:3,kind:'攻擊',dir:'in',reduce:.5}}],0,500],
   [[{op:'dmg_mod_turns',p:{turns:3,kind:'攻擊',dir:'in',reduce:.5}}],600,0],
   [[{op:'dmg_mod_turns',p:{turns:3,kind:'攻擊',dir:'in',reduce:1}}],0,0],
   [[{op:'immune_attack_turns',p:{turns:3}}],0,0],
   [[{op:'block_attack',p:{count:1}}],0,0],
   [[{op:'dmg_cap_turns',p:{turns:3,cap:100}}],0,100],
  ] as [any[],number,number][]){
   const guard=defense.length?h.kitSkill('防護',defense):h.wait();
   const [r]=await h.play(side,{self:h.unit('S',100000,[attack()],{speed:100}),opp:h.unit('E',100000,[guard],{speed:200,extra:{shield}})});
   assert.equal(100000-r.opp.currentHp,loss,`${side} 公式最低值之後照常減傷／護盾／免傷／上限：${r.logs.join('\n')}`);
   if(shield)assert.equal(r.opp.shield,100);
  }
  const [mixed]=await h.play(side,{self:h.unit('S',100000,[attack(true,[{op:'dmg',p:{flat:75,type:'固定'}}])]),opp:h.unit('E',100000,[h.wait()])});
  assert.equal(100000-mixed.opp.currentHp,1075,'不提高附加固定傷害');
  const [attribute]=await h.play(side,{self:h.unit('S',100000,[{...attack(),category:'屬性',power:0}]),opp:h.unit('E',100000,[h.wait()])});
  assert.equal(attribute.opp.currentHp,100000,'不替屬性技能創造攻擊傷害');
  const [special]=await h.play(side,{self:h.unit('S',100000,[{...attack(),category:'特殊'}]),opp:h.unit('E',100000,[h.wait()])});
  assert.equal(special.opp.currentHp,99000,'特殊攻擊公式同樣支援');
  const history=await h.play(side,{self:h.unit('S',100000,[attack(),attack(false)]),opp:h.unit('E',100000,[h.wait()]),turns:(_e,t)=>[t===1?0:1,0]},2);
  assert.ok(history[0].opp.currentHp-history[1].opp.currentHp<1000,'第二個技能不繼承下限');
 }
 console.log('P1/P2 正式公式最低傷害：減傷、護盾、100%免傷、上限、附加傷害與跨招隔離通過');
}finally{await h.close();}
