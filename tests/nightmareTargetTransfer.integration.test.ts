import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();let checks=0;
const ok=(v:any,m:string)=>{assert.ok(v,m);checks++;};
try{
 const {authoredEntry:e,actions:a,operation:o}=await h.server.ssrLoadModule('/src/data/authoredKitTools.ts');
 const immunity={name:'免疫通知監視',effectMode:'kit',effectType:'none',effectValue:0,description:'',kit:[e('免疫通知時全能力+1','damage_immune',[a(o('stat',{side:'self',stats:['全屬性'],v:1}))],0,'soulmark')]};
 for(const side of ['p1','p2'] as const){
  for(const type of ['固定','百分比','真實','技能']){
   const hit=h.kitSkill(`噩夢${type}`,[{op:'dmg',p:{flat:100,type,...(type==='技能'?{elem:'普通'}:{})}}]);
   const [r]=await h.play(side,{self:h.unit('source',1000,[hit],{extra:{battleStatuses:{噩夢:3}}}),opp:h.unit('enemy',1000,[h.wait()],{extra:{soulMark:immunity}}),turns:()=>[0,'pass']});
   ok(r.opp.currentHp===1000,`${side} ${type} 不傷原目標：${r.opp.currentHp}`);
   ok(r.self.currentHp<1000,`${side} ${type} 改傷己方：${r.self.currentHp}；${r.logs.join('／')}`);
   ok(!Object.values(r.opp.statStages).some(v=>Number(v)>0),`${side} ${type} 未觸發免疫傷害事件`);
   ok(!r.logs.some((s:string)=>s.includes('免疫了')||s.includes('傷害免疫')),`${side} ${type} 非免疫傷害`);
  }
  const {EffectTiming:E}=await h.server.ssrLoadModule('/src/effects/types.ts');
  for(const type of ['true','fixed','percent','skill_attack']){
   h.S['direct-source']=(ctx:any,event:any)=>{if(event===E.BEFORE_SKILL)ctx.applyDamageToElf(ctx.targetSide,ctx.target.battleId||ctx.target.id,100,type);};
   const guard=h.kitSkill('原目標攻擊免疫',[{op:'immune_attack_turns',p:{turns:3}}]);
   const history=await h.play(side,{self:h.unit('direct-source',1000,[h.wait()],{extra:{battleStatuses:{噩夢:4},effects:[{id:'噩夢',name:'噩夢',duration:4,stacks:1,isLateMover:false}],soulMark:{name:'直傷',description:'',effectMode:'registry',effectType:'none',effectValue:0}}}),opp:h.unit('direct-enemy',1000,[guard]),turns:(_e,t)=>t===1?['pass',0]:[0,'pass']},2);
   ok(history[1].opp.currentHp===1000&&history[1].self.currentHp<1000,side+' 指定個體API轉移 '+type+' '+history[1].self.currentHp+'/'+history[1].opp.currentHp+' '+history[1].logs.join('／')+' status='+JSON.stringify(history.map(r=>r.self.battleStatuses)));
   ok(!history[1].logs.some((s:string)=>s.includes('免疫了攻擊')),side+' 原目標免疫不攔截 '+type);
  }
  delete h.S['direct-source'];
  const attack={...h.wait(),name:'一般攻擊轉移',category:'特殊',power:90,type:'超能'};
  const [r]=await h.play(side,{self:h.unit('source',1000,[attack],{extra:{battleStatuses:{噩夢:3}}}),opp:h.unit('enemy',1000,[h.wait()],{extra:{soulMark:immunity}}),turns:()=>[0,'pass']});
  ok(r.opp.currentHp===1000&&r.self.currentHp<1000,`${side} 普通攻擊主公式改目標：${r.self.currentHp}/${r.opp.currentHp}`);
  ok(!r.logs.some((s:string)=>s.includes('免疫了')),`${side} 主公式非免疫`);
 }
 const {applyDamageBatch}=await h.server.ssrLoadModule('/src/battle/damageBatch.ts');
 const source=h.unit('self',1000,[h.wait()],{extra:{battleStatuses:{噩夢:3}}}),ally=h.unit('ally',1000,[h.wait()]);
 const calls:any[]=[];const c={self:source,actor:'p1',getFullTeam:()=>[source,ally],rng:()=>0,applyDamageToElf:(...args:any[])=>{calls.push(args);return args[2];}};
 const requests=['one','two','three'].map((id,i)=>({side:'p2',id,amount:100+i,type:['true','fixed','percent'][i]}));
 applyDamageBatch(c,requests);
 assert.deepEqual(calls.map(x=>x.slice(0,4)),[['p1','self',100,'true'],['p1','ally',101,'fixed']]);checks++;
 console.log(`✓ 噩夢轉移 ${checks} 項：雙側、各傷害類型、主公式、免疫事件、多目標無放回`);
}finally{await h.close();}
