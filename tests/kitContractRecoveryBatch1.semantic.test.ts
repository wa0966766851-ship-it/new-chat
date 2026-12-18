import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h=await createHarness();
try {
 const {QILING_SKILL_KITS}=await h.server.ssrLoadModule('/src/data/qilingKits.ts');
 const {WEIERSHI_SKILL_KITS}=await h.server.ssrLoadModule('/src/data/weiershiKits.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 const {runStmts}=await h.server.ssrLoadModule('/src/blocks/runtime.ts');
 const get=(kits:any,name:string,part:string)=>{
   const entries=kits[name].filter((e:any)=>e.params.clause?.raw.includes(part));
   assert.equal(entries.length,1,name+'/'+part);
   assert.equal(kitEntryIssue(entries[0]),null);
   return entries[0];
 };
 const qHalf=get(QILING_SKILL_KITS,'神話歸來','固定傷害和百分比傷害減少50%');
 const qPower=get(QILING_SKILL_KITS,'神遊·眾生歸渺','50%概率技能威力');
 const wClear=get(WEIERSHI_SKILL_KITS,'沙海萌芽','消除雙方的護盾');
 const wReduce=get(WEIERSHI_SKILL_KITS,'沙海萌芽','固定傷害和百分比傷害減少90%');
 const wIgnore=get(WEIERSHI_SKILL_KITS,'白皚紛爭','無視技能傷害限制');
 const wStage=get(WEIERSHI_SKILL_KITS,'自由榮光','攻擊時將對手');
 const wBest=get(WEIERSHI_SKILL_KITS,'向未來祈願','最優系別');
 const clauseSkill=(name:string,e:any)=>({...h.wait(),name,effectMode:'kit',kit:[e]});
 for(const side of ['p1','p2'] as const){
  for(const [entry,expected] of [[qHalf,250],[wReduce,50]] as const){
   for(const kind of ['固定','百分比','真實'] as const){
    const hit=h.kitSkill('測試分類',[{op:'dmg',p:{flat:500,type:kind}}]);
    const history=await h.play(side,{self:h.unit('S',10000,[clauseSkill('測試減傷',entry),h.wait()],{speed:300}),opp:h.unit('O',10000,[hit]),turns:(_e,t)=>[t===1?0:1,0]},4);
    const lost=history.map((r:any,i:number)=>(i===0?10000:history[i-1].self.currentHp)-r.self.currentHp);
    const turns=entry===qHalf?3:2;
    assert.deepEqual(lost,Array.from({length:4},(_,i)=>kind==='真實'||i>=turns?500:expected),side+'/'+kind+'/'+entry.customText);
   }
  }
  for(const hasShield of [false,true]){
    const give=h.kitSkill('測試建立盾罩',[{op:'shield',p:{flat:60,kind:'shield'}},{op:'shield',p:{flat:40,kind:'barrier'}}]);
    const [before,r]=await h.play(side,{
       self:h.unit('S',10000,[hasShield?give:h.wait(),clauseSkill('測試消盾',wClear)],{speed:300}),
       opp:h.unit('O',10000,[hasShield?give:h.wait(),h.wait()]),turns:(_e,t)=>[t===1?0:1,t===1?0:1]},2);
    assert.equal((before.self.shield||0)>0,hasShield);assert.equal((before.opp.barrier||0)>0,hasShield);
    assert.equal(r.self.shield||0,0);assert.equal(r.self.barrier||0,0); assert.equal(r.opp.shield||0,0);assert.equal(r.opp.barrier||0,0);
    const other=side==='p1'?'p2':'p1';
    const timers=r.state[other+'Timers']||[];
    assert.equal(timers.some((t:any)=>t.payload?.block?.lockSwitch===true&&t.scope==='team'),hasShield);
    assert.equal(timers.some((t:any)=>JSON.stringify(t.payload).includes('utilitySkillInvalidTurns')),hasShield);
  }
  // 通用動作以正式條件／動作執行器測試公式與單次行動旗標；不依賴 RNG 的偶然實戰結果。
  for(const [boosted,rng,expected] of [[true,.99,200],[false,.25,200],[false,.75,100]] as const){
    const self=h.unit('s',1000,[h.wait()],{statStages:boosted?{atk:1}:{}});
    const opp=h.unit('o',1000,[h.wait()]);
    const powerComp={power:100};
    const state:Record<string,any>={};
    const ctx:any={actor:side,targetSide:side==='p1'?'p2':'p1',self,target:opp,
      activeP1:side==='p1'?self:opp,activeP2:side==='p1'?opp:self,skill:{category:'特殊',power:100},
      powerComp,rng:()=>rng,getFullTeam:(s:string)=>[s===side?self:opp],getPlayerState:(k:string)=>state[k],setPlayerState:(k:string,v:any)=>state[k]=v};
    runStmts(ctx,qPower.params.clause.body,{last:null,lastAmount:0,sourceKind:'skill'} as any);
    assert.equal(powerComp.power,expected,side+'/'+boosted+'/'+rng);
    for(const entry of [wIgnore,wStage,wBest]) runStmts(ctx,entry.params.clause.body,{last:null,lastAmount:0,sourceKind:'skill'} as any);
    assert.equal(state.blkIgnoreLimit,true);assert.equal(state.oppBoostAsDropThisAction,true);
    assert.deepEqual(state.blkTypeOverride,['自然','光','冰','超能','輪迴']);assert.equal(state.blkTypeOverrideExtend,0);
  }
 }
 console.log('7 條技能合約：雙側、分類、期限、清除成敗、威力機率及單次行動旗標通過');
} finally {await h.close();}


