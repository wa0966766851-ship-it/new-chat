import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {HATHAWAY_SOUL_KIT}=await h.server.ssrLoadModule('/src/data/hathawayKits.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 for(const e of HATHAWAY_SOUL_KIT)assert.equal(kitEntryIssue(e),null);
 const soul={name:'測試套裝',description:'測試套裝',effectMode:'kit',effectType:'none',kit:HATHAWAY_SOUL_KIT};
 for(const side of ['p1','p2'] as const){
 const field=h.unit('S',300,[h.wait(),h.wait(),h.wait(),h.wait(),{...h.wait(),isFifthSkill:true}],{speed:300,extra:{soulMark:soul}});
 const hit=h.kitSkill('固定',[{op:'dmg',p:{type:'固定',flat:1000}}]);
 const [r]=await h.play(side,{self:field,opp:h.unit('O',20000,[hit]),turns:()=>['pass',0]});
 assert.equal(r.self.currentHp,300,side+' 六次減半轉回血');
 assert.equal(r.self.skills[0].battleAttachment?.id,'hathaway_gear_0',side+' 仙冠');
 assert.equal(r.self.skills[4].battleAttachment,undefined,side+' 第五不附加');
 const many=await h.play(side,{self:field,opp:h.unit('O',1000,[h.healSkill(1)]),turns:()=>['pass',0]},8);
 assert.ok(many[7].self.skills.slice(0,4).every((s:any)=>s.battleAttachment?.active),side+' 依序激活');
 assert.equal(many[7].self.skills[4].battleAttachment?.ppUnrestricted,true);
 }
 console.log('海瑟薇滿血六次減半、受擊回血、滿血回復事件、四件依序激活及第五共鳴：正式雙側通過');
}finally{await h.close();}
