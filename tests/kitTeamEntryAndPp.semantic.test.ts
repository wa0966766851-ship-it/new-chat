import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {WEIERSHI_SOUL_KIT}=await h.server.ssrLoadModule('/src/data/weiershiKits.ts');
 const {QILING_SOUL_KIT}=await h.server.ssrLoadModule('/src/data/qilingKits.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 const pick=(kit:any[],text:string)=>{const e=kit.find(x=>String(x.params?.clause?.raw).includes(text));assert.ok(e,text);assert.equal(kitEntryIssue(e),null);return e};
 const ward=pick(QILING_SOUL_KIT,'獲得一個等同於啟靈元神最大體力');
 const pp=pick(WEIERSHI_SOUL_KIT,'對手使用技能後自身恢復');
 const soul=(kit:any[])=>({name:'測試魂印',description:'測試魂印',effectMode:'kit',effectType:'none',kit});
 for (const side of ['p1','p2'] as const){
   // 來源在首發或場下時都只給同側登場者，且按來源最大體力。
   for(const ownerFirst of [false,true]){
     const owner=h.unit('5060',1000,[h.wait()],{extra:{soulMark:soul([ward])}});
     const ally=h.unit('ally',5000,[h.wait()]);
     const [first,second]=await h.play(side,{self:ownerFirst?owner:ally,selfBench:[ownerFirst?ally:owner],
       opp:h.unit('foe',5000,[h.wait()]),turns:(_e,t)=>[t===1?0:{switch:1},0]},2);
     for(const r of [first,second]){
       assert.equal(r.self.shield,600,side+'/'+ownerFirst+' shield');
       assert.equal(r.self.barrier,600,side+'/'+ownerFirst+' barrier');
       assert.equal(r.opp.shield||0,0);assert.equal(r.opp.barrier||0,0);
       assert.ok(!r.logs.some((l:string)=>l.includes('【神照】：')));
     }
   }
   const skill={...h.wait(),pp:10,maxPp:10};
   const reduce=h.kitSkill('削PP',[{op:'pp_op',p:{side:'opp',mode:'reduce',amount:3}}]);
   const owner=h.unit('neutralWei',10000,[skill,{...h.wait(),name:'另一槽',pp:10,maxPp:10}],{speed:300,extra:{soulMark:soul([pp])}});
   const last=h.unit('last',10000,[h.wait()]);
   const [r]=await h.play(side,{self:owner,selfBench:[last],opp:h.unit('foe',10000,[reduce]),turns:()=>[0,0]});
   assert.deepEqual(r.self.skills.map((s:any)=>s.pp),[7,8],side+'對手出招後恢復各槽1 PP（本次先扣1再扣3）');
   const owner2=h.unit('neutralWei',10000,[skill,{...h.wait(),name:'另一槽',pp:10,maxPp:10}],{speed:300,extra:{soulMark:soul([pp])}});
   const dead=h.unit('lastDead',0,[h.wait()],{maxHp:10000});
   const [r2]=await h.play(side,{self:owner2,selfBench:[dead],opp:h.unit('foe',10000,[reduce]),turns:()=>[0,0]});
   assert.deepEqual(r2.self.skills.map((s:any)=>s.pp),[6,7],side+'末位死亡不回復');
 }
 console.log('神照與萬象PP：雙側、首發／換入、來源盾罩基數、末位存活／死亡通過');
}finally{await h.close();}
