import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OPS } from '../src/blocks/runtime';
import source from '../src/data/shendai/source.json';
import { buildGrassKit } from '../src/data/shendai/grassKit';
import { kitEntryIssue } from '../src/effects/effectConnection';
import { EffectTiming } from '../src/effects/types';
import { receiptUtilityOperations, receiptUtilityEvalCondition, recordRoundDamageReceipt } from '../src/blocks/ops/receiptUtilities';

test('麗莎布布的魂印與七招積木均逐字引用來源且通過合約',()=>{
  const elf=source.elves.find(e=>e.id==='4978')!;
  const descriptions=Object.fromEntries(elf.skills.map(s=>[s.name,s.description]));
  const result=buildGrassKit(elf.soulText,descriptions);
  assert.equal(Object.keys(result.skills).length,7);
  const issues:string[]=[];
  for(const [text,kit] of [[elf.soulText,result.soul] as const,...Object.entries(result.skills).map(([name,kit])=>[descriptions[name],kit] as const)]){
    assert.ok(kit.length);
    for(const entry of kit){
      const issue=kitEntryIssue(entry);if(issue)issues.push(entry.customText+" "+issue);
      assert.ok(text.split('\n').includes(entry.customText!),entry.customText);
    }
  }
  assert.deepEqual(issues,[]);
});

function fixture(){
  const before=new Map<string,any>(),enemy=new Map<string,any>();
  const p1={id:'p1',battleId:'a:1',currentHp:300,maxHp:1000};
  const p2={id:'p2',battleId:'b:2',currentHp:400,maxHp:1000};
  const bench1={id:'p1-bench',battleId:'a:3',currentHp:770,maxHp:1000};
  const bench2={id:'p2-bench',battleId:'b:4',currentHp:350,maxHp:500};
  const logs:any[]=[];
  const ctx:any={actor:'p1',targetSide:'p2',self:p1,target:p2,activeP1:p1,activeP2:p2,roundNumber:1,actionId:2,
    getPlayerState:(k:string)=>before.get(k),getOpponentState:(k:string)=>enemy.get(k),setPlayerState:(k:string,v:any)=>before.set(k,v),
    getFullTeam:(side:string)=>side==='p1'?[p1,bench1]:[p2,bench2],
    applyHealToElf:(side:string,id:string,amount:number,opts:any)=>{
      logs.push(['heal',side,id,amount]);opts.onSettled({targetBattleId:id,hpGained:120});
    },
    applyShield:(side:string,n:number)=>logs.push(['shield',side,n]),
    applyPinkDamage:(side:string,n:number,_a:any,_b:any,_c:any,type:string)=>logs.push([type,side,n]),
    applyDamageToElf:(side:string,id:string,n:number,type:string)=>logs.push([type,side,id,n]),
  };
  const ops=receiptUtilityOperations({runAct:(_ctx,a)=>{logs.push([a.op,a.p]);return true;},addBlockTimer:()=>{}});
  return {ctx,before,p1,p2,bench1,bench2,logs,ops};
}
const state=(trig:any,data?:any,lastAmount=0)=>({last:null,lastAmount,event:{trig,data}});

test('非真實減半每筆至多一次，而且須在敵招結束後、回合內有剩餘次數',()=>{
  const {ctx,before,ops}=fixture();
  const p={key:'guard',base:1,max:5,ratio:.5,aura:'test-aura'};
  const comp=(category='fixed')=>({isIncoming:true,damageCategory:category,base:400,multiplier:1,decreasePercent:0});
  const run=(damageComp:any)=>ops.round_damage_guard_apply(ctx,p,state('incoming_nontrue',{damageComp}));
  assert.ok(ops.round_damage_guard_enable(ctx,p,state('opp_used_skill')));
  assert.equal(run(comp()),false,'觸發的那一招不回溯減傷');
  ctx.actionId=3;
  assert.equal(ops.round_damage_guard_enable(ctx,p,state('opp_after_skill')),false,'跨行動通知不啟用');
  ctx.actionId=2;
  assert.ok(ops.round_damage_guard_enable(ctx,p,state('opp_after_skill')));
  before.set('teamAuraChanges:test-aura',2);
  assert.equal(run(comp('true')),false);
  const first=comp();assert.ok(run(first));assert.equal(first.multiplier,.5);
  assert.ok(run(comp()));assert.ok(run(comp()));assert.equal(run(comp()),false,'共 1+2 次而不是每筆除 8');
  assert.ok(ops.round_damage_guard_enable(ctx,p,state('opp_used_skill')));
  assert.ok(ops.round_damage_guard_enable(ctx,p,state('opp_after_skill')));
  assert.equal(run(comp()),false,'同回合再出招不補滿');
  ctx.roundNumber=2;assert.equal(run(comp()),false,'不帶入下一回合');
});

test('攻擊總量按當前個體與回合查詢；承傷反應取本次技能實際總結算',()=>{
  const {ctx,bench1}=fixture();
  function receive(amount:number,damageType:string,typedSkill=false){
    recordRoundDamageReceipt(ctx,EffectTiming.ON_DAMAGED,{targetSide:'p1',sourceSide:'p2',damageType,typedSkill,receipt:{settledAmount:amount}});
  }
  receive(160,'skill_attack');receive(160,'skill_attack');receive(900,'percent');
  const roundQuery={c:'round_attack_receipt',p:{who:'self',op:'高於',amount:300}};
  const actionQuery={c:'received_action_skill_damage',p:{op:'高於',amount:300}};
  assert.equal(receiptUtilityEvalCondition(ctx,roundQuery),true);
  assert.equal(receiptUtilityEvalCondition(ctx,actionQuery),true);
  ctx.actionId=3;assert.equal(receiptUtilityEvalCondition(ctx,actionQuery),false);
  ctx.activeP1=bench1;ctx.self=bench1;assert.equal(receiptUtilityEvalCondition(ctx,roundQuery),false);
  receive(500,'skill_attribute',true);assert.equal(receiptUtilityEvalCondition(ctx,roundQuery),false,'追加屬性技能傷害不計為攻擊傷害');
  assert.equal(receiptUtilityEvalCondition(ctx,actionQuery),true);
});

test('雙盾與等量傷害使用實際回血，場下傷害逐失敗次數且不傷在場者',()=>{
  const {ctx,ops,logs}=fixture();
  assert.ok(ops.heal_with_receipt(ctx,{ratio:1/3,doubleBelow:.5,shield:true,barrier:true,damageType:'百分比'},state('use')));
  assert.deepEqual(logs.splice(0),[['heal','p1','a:1',666],['shield','p1',120],['barrier_add',{side:'self',flat:120}],['percent','p2',120]]);
  assert.ok(ops.bench_hp_damage_per_receipt(ctx,{side:'both',ratio:.2,type:'真實'},state('use',undefined,2)));
  assert.deepEqual(logs,[['true','p1','a:3',200],['true','p2','b:4',100],['true','p1','a:3',200],['true','p2','b:4',100]]);
});

test('重生不能在初次登場前使用，同一個體登場後僅一次',()=>{
  const {ctx,p1,ops,logs}=fixture(),p={key:'te',hpRatio:1};
  ctx.addLog=(text:string)=>logs.push(text);
  ctx.updateAnyElf=(_side:string,battleId:string,patch:any)=>{assert.equal(battleId,p1.battleId); Object.assign(p1,patch);};
  assert.equal(ops.entry_fatal_rebirth(ctx,p,state('fatal')),false);
  assert.equal(ops.entry_fatal_rebirth(ctx,p,state('entrance')),true);
  assert.equal(ops.entry_fatal_rebirth(ctx,p,state('fatal')),true);
  assert.equal(p1.currentHp,1000);
  assert.equal(ops.entry_fatal_rebirth(ctx,p,state('entrance')),false);
  assert.equal(ops.entry_fatal_rebirth(ctx,p,state('fatal')),false);
});

test('精確異常失敗回執為神代主動啟用，既有轉化回執原樣保留',()=>{
  const {ctx}=fixture();
  ctx.addLog=()=>{};
  ctx.applyStatusWithImmunityCheck=()=>({success:true,status:'異常抵抗'});
  const old=state('after_hit');
  const exact=state('after_hit');
  const params={side:'opp',list:['寄生','中毒','感染'],chance:100,countFailures:true};
  assert.equal(OPS.status_seq(ctx,params,old),true);
  assert.equal(old.lastAmount,0);
  assert.equal(OPS.status_seq(ctx,{...params,exactFailures:true},exact),false);
  assert.equal(exact.lastAmount,3);
});
