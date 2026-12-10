import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {WEIERSHI_SOUL_KIT}=await h.server.ssrLoadModule('/src/data/weiershiKits.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 const kit=WEIERSHI_SOUL_KIT.filter((e:any)=>['team_defeated','team_entrance'].includes(e.params.clause.trig)&&e.customText.includes('黃金萬象'));
 assert.equal(kit.length,2);for(const e of kit)assert.equal(kitEntryIssue(e),null);
 for(const side of ['p1','p2'] as const){
   const source=h.unit('5061',100,[h.wait()],{maxHp:100,extra:{soulMark:{name:'萬象',description:'黃金萬象測試',effectMode:'kit',effectType:'none',kit}}});
   const bench=['B1','B2','B3'].map(id=>h.unit(id,10000,[h.wait()]));
   const kill=h.kitSkill('斬',[{op:'dmg',p:{type:'真實',flat:1000}}]);
   const hist=await h.play(side,{self:source,selfBench:bench,opp:h.unit('O',10000,[kill,h.wait()],{speed:500}),turns:(_e,t)=>t===1?['pass',0]:t===2?[{switch:1},1]:['pass',1]},3);
   const final=hist.at(-1).state,team=final[side+'Team'],marks=final[side+'Marks'].filter((m:any)=>m.id==='weiershi_golden');
   assert.equal(team.at(-1).id,'5061',side+' 末位');
   assert.equal(team.at(-1).currentHp,100,side+' 重生');
   assert.ok(marks.length>0&&marks.length<3,side+' 其他存活者保留印記');
   for(const m of marks)assert.ok(m.effects.revivalSnapshot?.sourceId,side+' 印記自帶記錄');
   assert.ok(!hist.flatMap(r=>r.logs).some(l=>l.includes('首次陣亡，為')),side+' 舊生命週期停用');
 }
 console.log('黃金萬象：首次陣亡、持有者登場消耗、來源快照、末位重生，正式引擎雙側通過');
}finally{await h.close();}
