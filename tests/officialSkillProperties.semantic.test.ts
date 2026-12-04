import assert from 'node:assert/strict';
import {officialSkillProperties} from '../src/blocks/officialSkillProperties';
import {skillPropertyIssue} from '../src/effects/sequenceContract';
import {readChancePriority,readBasePriority} from '../src/effects/skillProperty';
for(const side of ['p1','p2']) {
 const state:any={};
 const ctx:any={actor:side,targetSide:side==='p1'?'p2':'p1',self:{battleId:'S',statStages:{atk:-1}},
  target:{statStages:{def:1}},getStatuses:()=>({}),getPlayerState:(k:string)=>state[k],setPlayerState:(k:string,v:any)=>state[k]=v};
 for(const [text,expected] of [['若自身處於能力下降狀態則技能先制+3',3],['若對手處於能力提升狀態則先制+2',2]] as const){
  const kit=officialSkillProperties(text);assert.equal(kit.length,1);assert.equal(skillPropertyIssue(kit[0]),null);
  assert.equal(kit[0].params.property,'conditional_priority');assert.equal(kit[0].codeId,'skill_property');
  const skill={name:'查對',effectMode:'kit',kit};assert.equal(readChancePriority(skill,ctx),expected);
  const oldSelf=ctx.self.statStages,oldOpp=ctx.target.statStages;
  ctx.self.statStages={};ctx.target.statStages={};assert.equal(readChancePriority(skill,ctx),0);
  ctx.self.statStages=oldSelf;ctx.target.statStages=oldOpp;
 }
 const base={effectMode:'kit',kit:officialSkillProperties('先制+1')};assert.equal(readBasePriority(base,ctx),1);
}
assert.equal(officialSkillProperties('若神秘條件則先制+3').length,0);
assert.equal(officialSkillProperties('若對手處於能力提升狀態則先制+2並秒殺對手').length,0);
console.log('官方先制生成真正技能屬性積木；條件正反、P1/P2、契約及未知條件拒絕通過');
