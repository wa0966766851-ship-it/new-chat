import assert from 'node:assert/strict';
import {WEIERSHI_SKILL_KITS} from '../src/data/weiershiKits';
import {readBasePriority,readSkillProperty} from '../src/effects/skillProperty';
import {kitEntryIssue} from '../src/effects/effectConnection';
import {getTypeMatchup} from '../src/utils/statCalculator';
for(const actor of ['p1','p2'] as const){
 const self:any={id:'self',battleId:'self',currentHp:1000,maxHp:1000,type:'自然',skills:[]};
 const target:any={id:'opp',battleId:'opp',currentHp:1000,maxHp:1000,type:'自然',skills:[]};
 const state:Record<string,any>={},other:Record<string,any>={};let abnormal=false;
 const ctx:any={self,target,actor,targetSide:actor==='p1'?'p2':'p1',roundNumber:2,getPlayerState:(k:string)=>state[k],getOpponentState:(k:string)=>other[k],getStatuses:(e:any)=>abnormal&&e===target?{燒傷:2}:{},p1Timers:[],p2Timers:[]};
 for(const [name,base,turnOn,turnOff] of [
 ['沙海萌芽',3,()=>other.teamReceivedTrueDamageRound=1,()=>other.teamReceivedTrueDamageRound=2],
 ['白皚紛爭',0,()=>abnormal=true,()=>abnormal=false],
 ['樂園初誕',0,()=>target.type=['火','冰','光','飛行','自然','機械','聖靈','草','水','普通'].find(t=>getTypeMatchup('自然',t)>0&&getTypeMatchup('自然',t)<1),()=>target.type='普通'],
 ['自由榮光',0,()=>state.receivedPpClearRound=1,()=>state.receivedPpClearRound=2]
 ] as const){
  const kit=WEIERSHI_SKILL_KITS[name].filter(e=>e.codeId==='skill_property'&&e.role==='carried');
  assert.equal(kit.length,3,name);for(const e of kit)assert.equal(kitEntryIssue(e),null);
  const sk:any={name,priority:base,category:'特殊',type:'自然',effectMode:'kit',kit};
  turnOff(); assert.equal(readBasePriority(sk,ctx),base);assert.equal(readSkillProperty(sk,'force_stab',ctx),undefined);
  turnOn(); assert.equal(readBasePriority(sk,ctx),base+3,name);assert.equal(readSkillProperty(sk,'force_stab',ctx),true);assert.deepEqual(readSkillProperty(sk,'preferred_types',ctx),['輪迴']);
  self.isInherentInvalid=true;assert.equal(readBasePriority(sk,ctx),base);assert.equal(readSkillProperty(sk,'force_stab',ctx),undefined);self.isInherentInvalid=false;
 }
}
console.log('四技能攜帶查詢：雙側、前回合事件／異常／微弱、先制+3、輪迴、本系加成及固有效果失效通過');
