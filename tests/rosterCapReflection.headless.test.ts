import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {WEIERSHI_SOUL_KIT}=await h.server.ssrLoadModule('/src/data/weiershiKits.ts');
 const {WEIERSHI_SOUL_TEXT}=await h.server.ssrLoadModule('/src/data/weiershiText.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 const kit=WEIERSHI_SOUL_KIT.filter((e:any)=>e.params.clause.raw.includes('受到的技能傷害不超過'));
 assert.equal(kit.length,2);
 for(const e of kit){assert.equal(kitEntryIssue(e),null);assert.ok(WEIERSHI_SOUL_TEXT.includes(e.customText));}
 const soul={name:'上限反彈測試',description:'上限反彈測試',effectMode:'kit',effectType:'none',kit};
 for(const side of ['p1','p2'] as const){
  for(const dead of [false,true])for(const kind of ['typed','attack'])for(const ignore of [false,true]){
   const cap=dead?250:260;
   const hit=kind==='typed'?h.kitSkill('附加普通系技能傷害',[...(ignore?[{op:'ignore',p:{what:'傷害限制'}}]:[]),{op:'dmg',p:{flat:1000,type:'技能',elem:'普通'}}]):h.kitSkill('高威力攻擊',[...(ignore?[{op:'ignore',p:{what:'傷害限制'}}]:[])],{type:'普通',category:'物理',power:1000,priority:0});
   const run=async (enabled:boolean,shield=0)=> (await h.play(side,{
    self:h.unit('self',100000,[h.wait()],{extra:{...(enabled?{soulMark:soul}:{}),shield}}),
    selfBench:[h.unit('neighbor',dead?0:1000,[h.wait()],{maxHp:1000})],
    opp:h.unit('source',100000,[hit],{speed:300}),
   }))[0];
   const base=await run(false),result=await run(true);
   const original=100000-base.self.currentHp;
   assert.ok(original>cap,side+'/'+kind+' 原始傷害 '+original);
   assert.equal(100000-result.self.currentHp,ignore?Math.floor(original*(dead?.25:.5)):cap,side+'/'+kind+'/'+dead+'/'+ignore+' 受到傷害');
   assert.equal(100000-result.opp.currentHp,ignore?0:original-cap,side+'/'+kind+'/'+dead+'/'+ignore+' 反彈差值');
   if(!ignore){
    const shielded=await run(true,100);
    assert.equal(100000-shielded.opp.currentHp,original-cap,side+' 護盾不影響反彈差值');
   }
  }
  const [low]=await h.play(side,{self:h.unit('self',10000,[h.wait()],{extra:{soulMark:soul}}),selfBench:[h.unit('neighbor',1000,[h.wait()])],opp:h.unit('source',10000,[h.kitSkill('小額技能傷害',[{op:'dmg',p:{flat:100,type:'技能',elem:'普通'}}])])});
  assert.equal(low.opp.currentHp,10000);assert.equal(low.self.currentHp,9900);
 }
 console.log('萬象技能上限反彈：雙側、260/250、主攻擊/附加技能傷害、無視、低於上限與護盾隔離通過');
}finally{await h.close();}
