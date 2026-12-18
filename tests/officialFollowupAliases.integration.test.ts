import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {parseSkill}=await h.server.ssrLoadModule('/src/blocks/parse.ts');
 const make=(text:string)=>{
  const clause=parseSkill('官方句型',text).clauses[0];const {rest,...clean}=clause;
  return {...h.wait(),name:'官方句型',effectMode:'kit',kit:[{codeId:'effect_sequence',source:'skill',role:'attached',node:'on_skill_use',order:0,customText:text,params:{clause:clean}}]};
 };
 for(const side of ['p1','p2'] as const){
  for(const [speed,damage] of [[200,50],[50,0]]){
   const [r]=await h.play(side,{self:h.unit('S',10000,[make('先出手時，額外附加50點固定傷害')],{speed}),opp:h.unit('E',10000,[h.wait()])});
   assert.equal(r.opp.currentHp,10000-damage,`${side} 先出手條件正反`);
  }
  for(const [speed,boost] of [[200,0],[50,2]]){
   const [r]=await h.play(side,{self:h.unit('S',10000,[make('後出手時，100%使自身攻擊提升2個等級')],{speed}),opp:h.unit('E',10000,[h.wait()])});
   assert.equal(r.self.statStages.atk||0,boost,`${side} 後出手條件正反`);
  }
  const [chance]=await h.play(side,{self:h.unit('S',10000,[make('60%令對手麻痺，自身處於能力提升狀態時機率翻倍')],{statStages:{atk:1}}),opp:h.unit('E',10000,[h.wait()])});
  assert.ok(h.statuses(chance.opp).includes('麻痺'),`${side} 60%條件翻倍封頂100%必定附加`);
  for(const buffed of [true,false]){
   const hit=async(text:string)=>{
    const [r]=await h.play(side,{self:h.unit('S',100000,[{...make(text),category:'物理',power:100}],{statStages:buffed?{atk:1}:{}}),opp:h.unit('E',100000,[h.wait()])});
    return 100000-r.opp.currentHp;
   };
   const actual=await hit('60%機率傷害為2倍，自身處於能力提升狀態時機率翻倍');
   const expected=await hit(`${buffed?100:60}%機率傷害為2倍`);
   assert.equal(actual,expected,`${side} 增傷機率條件${buffed?'成立':'不成立'}只擲一次`);
  }
 }
 console.log('P1/P2 正式引擎：官方先／後出手語序，條件成立與不成立皆正確');
}finally{await h.close();}
