import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {QILING_SOUL_KIT}=await h.server.ssrLoadModule('/src/data/qilingKits.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 const kit=QILING_SOUL_KIT.filter((e:any)=>String(e.params?.clause?.raw).includes('雙方出手時雙方所擁有護盾'));
 assert.equal(kit.length,2,'神諭須有採樣及消耗兩條');
 for(const e of kit)assert.equal(kitEntryIssue(e),null);
 const soulMark={name:'盾罩快照測試',description:'盾罩快照測試',effectMode:'kit',effectType:'none',kit};
 for(const side of ['p1','p2'] as const){
   const give=h.kitSkill('建立雙盾',[{op:'shield',p:{flat:100}},{op:'shield',p:{flat:50,kind:'barrier'}}]);
   const hit=h.kitSkill('真傷',[{op:'dmg',p:{flat:1000,type:'真實'}}]);
   for(const bench of [false,true]){
     const owner= h.unit('owner',10000,[give,h.wait()],{speed:300,extra:{soulMark}});
     const field=bench?h.unit('field',10000,[give,h.wait()],{speed:300}):owner;
     const r=await h.play(side,{self:field,opp:h.unit('foe',10000,[hit,h.wait()]),
       selfBench:bench?[owner]:[],turns:(_e,t)=>[t===1?0:1,t===1?0:1]},2);
     // 第一回採樣0及150；第二回採樣150、150，回合結束只消耗一次。
     assert.equal(r[0].self.currentHp,9300,side+'/'+bench+' 第一回合');
     assert.equal(r[1].self.currentHp,9900,side+'/'+bench+' 第二回合');
   }
   // 真實 ID 使舊全局路徑仍可被識別：除已遷移的神諭回血外，神照目前仍由舊全局提供。
   const radiance=QILING_SOUL_KIT.find((e:any)=>String(e.params?.clause?.raw).includes('獲得一個等同於啟靈元神最大體力'));
   assert.ok(radiance);assert.equal(kitEntryIssue(radiance),null);
   const actual=h.unit('5060',1000,[h.wait()],{extra:{soulMark:{...soulMark,kit:[...kit,radiance]}}});
   const hitHeavy=h.kitSkill('測試重傷',[{op:'dmg',p:{flat:6000,type:'真實'}}]);
   const [r]=await h.play(side,{self:h.unit('field',10000,[h.wait()],{speed:300}),selfBench:[actual],
     opp:h.unit('foe',10000,[hitHeavy]),turns:()=>[0,0]});
   assert.equal(r.self.currentHp,8800,side+' 真實元神場下神諭只回血一次（2次×1200×2）');
   assert.ok(!r.logs.some((l:string)=>l.includes('【神諭】：恢復')), '不得由舊神諭回血 handler 再執行');
   assert.equal(r.self.shield,600);assert.equal(r.self.barrier,600);assert.equal(r.opp.shield||0,0);assert.equal(r.opp.barrier||0,0);
   assert.ok(!r.logs.some((l:string)=>l.includes('【神照】：')), '不得由舊神照 handler 再執行');
 }
 console.log('神諭：雙側、在場／場下、雙方出手採樣、回合末消耗一次、舊回血路徑禁用通過');
}finally{await h.close();}
