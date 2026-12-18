import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {WEIERSHI_SOUL_KIT,WEIERSHI_SKILL_KITS}=await h.server.ssrLoadModule('/src/data/weiershiKits.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 const kit=WEIERSHI_SOUL_KIT.filter((e:any)=>e.params.clause.body.some((s:any)=>s.acts.some((a:any)=>a.op.startsWith('roster_ward_'))));
 assert.equal(kit.length,2);for(const e of kit)assert.equal(kitEntryIssue(e),null);
 const cure=WEIERSHI_SKILL_KITS['白皚紛爭'].find((e:any)=>e.params.clause?.raw.includes('解除自身'));assert.ok(cure);assert.equal(kitEntryIssue(cure),null);
 const burn=h.kitSkill('燒傷測試',[{op:'status',p:{side:'opp',status:'燒傷',turns:3,chance:100}}]);
 const soul={name:'萬象測試',description:'萬象測試',effectMode:'kit',effectType:'none',kit};
 for(const side of ['p1','p2'] as const){
  const self=h.unit('S',10000,[burn,h.wait()],{speed:300,extra:{soulMark:soul}}),opp=h.unit('O',10000,[burn,h.wait()]);
  const [r]=await h.play(side,{self,opp,selfBench:[h.unit('near',1000,[h.wait()]),h.unit('gap',1000,[h.wait()])],turns:()=>[0,0]});
  assert.ok(!h.statuses(r.self).includes('燒傷'),side+' 己方免疫');
  assert.ok(!h.statuses(r.opp).includes('燒傷'),side+' 對方免疫');
  // 對手先受到異常因未出招，技能PP先重設1，之後使用技能扣至0。己方後受異常，全部歸1。
  assert.deepEqual(r.self.skills.map((s:any)=>s.pp),[1,1]);
  assert.deepEqual(r.opp.skills.map((s:any)=>s.pp),[0,1]);
 }
 console.log('萬象免疫：正式雙側登場、兩方免疫與每槽PP歸1通過');
}finally{await h.close();}
