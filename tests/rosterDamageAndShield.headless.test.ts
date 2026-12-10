import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {QILING_SOUL_KIT}=await h.server.ssrLoadModule('/src/data/qilingKits.ts');
 const {WEIERSHI_SOUL_KIT}=await h.server.ssrLoadModule('/src/data/weiershiKits.ts');
 const soul=(kit:any[])=>({name:'測試魂印',description:'測試魂印',effectMode:'kit',effectType:'none',kit});
 const shield=QILING_SOUL_KIT.filter((e:any)=>e.params.clause.raw.includes('任意結點'));
 const w=WEIERSHI_SOUL_KIT.filter((e:any)=>e.params.clause.raw.includes('每損失1點')||e.params.clause.raw.includes('免疫受到的百分比傷害')||e.params.clause.raw.includes('免疫受到的固定傷害'));
 for(const side of ['p1','p2'] as const){
  const [q]=await h.play(side,{self:h.unit('S',499,[h.wait()],{maxHp:1000,extra:{soulMark:soul(shield),barrier:10}}),opp:h.unit('O',10000,[h.wait()])});
  assert.equal(q.self.shield,600,side+' 任意節點盾');
  const hit=h.kitSkill('固定傷害測試',[{op:'dmg',p:{type:'固定',flat:100}}]);
  const [normal]=await h.play(side,{self:h.unit('S',1000,[h.wait()],{extra:{soulMark:soul(w)}}),opp:h.unit('O',10000,[hit]),selfBench:[h.unit('last',1000,[h.wait()])]});
  assert.equal(normal.self.currentHp,900,side+' 末位活，不免疫固定');
  const [immune]=await h.play(side,{self:h.unit('S',1000,[h.wait()],{extra:{soulMark:soul(w)}}),opp:h.unit('O',10000,[hit]),selfBench:[h.unit('last',0,[h.wait()],{maxHp:1000})]});
  assert.equal(immune.self.currentHp,1000,side+' 末位死，免疫固定');
 }
 console.log('神啟任意節點盾與萬象固定傷害永久免疫：正式引擎雙側通過');
}finally{await h.close();}
