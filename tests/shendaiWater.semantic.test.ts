import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildWaterKit } from '../src/data/shendai/waterKit';
import { validateKit } from '../src/effects/kitValidation';
import { settlementReceipt } from '../src/battle/settlementReceipt';
import { cappedSkillCondition, recordActionDamageKind, settleOutgoingSkillCap } from '../src/blocks/ops/cappedSkillReceipt';

const NAME='神代·魯斯王';
const names=['湍流龍擊打','排山倒海','閃擊','克制','水天一色','隨風逐浪','虛張聲勢','劍舞'].map(n=>'神代·'+n);
const [soulText,withHeaders]=readFileSync(new URL('../elf_source_files/elf_files/神代三主寵.txt',import.meta.url),'utf8')
  .split(NAME)[1].split('神代·魔焰猩猩')[0].split('技能組:');
const skillsText=Object.fromEntries(names.map((name,i)=>{
  const lines=withHeaders.slice(withHeaders.indexOf(name),i===names.length-1?undefined:withHeaders.indexOf(names[i+1]))
    .trim().split(/\r?\n/);
  return [name,lines.slice(i===0||i>=4?2:1).join('\n')];
}));

test('魯斯王八招與魂印積木合規、原文可回溯',()=>{
  const kit=buildWaterKit(soulText,skillsText);
  assert.equal(Object.keys(kit.skills).length,8);
  assert.deepEqual(kit.needs,[]);
  validateKit(kit.soul,'4977/soul');
  for(const name of names){
    validateKit(kit.skills[name],name);
    for(const item of kit.skills[name])assert.ok(skillsText[name].split('\n').includes(item.customText??''));
  }
  assert.ok(!kit.skills['神代·閃擊'].some(e=>e.params.property==='sure_hit'));
});

for(const side of ['p1','p2'] as const)test(`${side} 技能傷害封頂及反擊使用超限前原值，只在技能傷害結算後返還`,()=>{
  const other=side==='p1'?'p2':'p1';
  const offender={id:'offender',currentHp:1000,maxHp:1000};
  const original={id:'original',currentHp:1000,maxHp:1000};
  const target={id:'replacement',currentHp:1000,maxHp:1000};
  const calls:unknown[][]=[];
  const state=new Map();
  const ctx:any={actor:side,targetSide:other,self:offender,target,roundNumber:1,actionId:10,[side+'Timers']:[
    {remaining:3,ownerBattleId:offender.id,payload:{block:{outgoingCappedStrike:{sourceSide:other,sourceId:original.id,cap:1,ratio:1.5}}}},
  ],getFullTeam:(s:string)=>s===side?[offender]:[target,original],
  contextForElf:(s:string,e:any)=>({applyTrueDamageToElf:(...args:unknown[])=>calls.push([s,e.id,...args])}),
  getPlayerState:(k:string)=>state.get(k),setPlayerState:(k:string,v:any)=>state.set(k,v)};
  const comp:any={damageCategory:'skill_attack'};
  assert.equal(settleOutgoingSkillCap(ctx,comp,80,80),1);
  assert.deepEqual(calls,[]);
  comp.afterDamage(settlementReceipt({operation:'damage',targetBattleId:target.id,requestedAmount:1,settledAmount:1,hpBefore:1000,hpAfter:999}));
  assert.deepEqual(calls,[[other,original.id,side,offender.id,120,'技能傷害反擊']]);
  assert.equal(settleOutgoingSkillCap(ctx,{damageCategory:'percent'} as any,80),80);
  const little:any={damageCategory:'skill_attribute'};
  assert.equal(settleOutgoingSkillCap(ctx,little,1),1);
  assert.equal(little.afterDamage,undefined);
  ctx[side+'Timers'][0].ownerBattleId='swapped';
  assert.equal(settleOutgoingSkillCap(ctx,{damageCategory:'skill_attack'} as any,80),80);

  const hit=(kind:string,amount:number,sourceBattleId=offender.id)=>recordActionDamageKind(ctx,{sourceSide:side,sourceBattleId,damageType:kind,amount});
  const under=(kind:string)=>cappedSkillCondition(ctx,{c:'action_damage_kind_cmp',p:{kind,op:'低於',amount:300}});
  hit('skill_attack',200); hit('skill_attribute',100);
  hit('percent',299); hit('percent',1,'wrong-elf');
  assert.equal(under('skill'),false);
  assert.equal(under('attack'),true);
  assert.equal(under('percent'),true);
  hit('percent',1);
  assert.equal(under('percent'),false);
  ctx.actionId++;
  assert.equal(under('skill'),true);
  assert.equal(under('percent'),true);
});

test('正式引擎：第五技能每次 +30、上限 320、換下重置；連擊倍率不另開行動', async()=>{
  const {createHarness}=await import('./helpers/migrationHarness');
  const h=await createHarness();
  try {
    const {SHENDAI_SEEDS}=await h.server.ssrLoadModule('/src/data/shendai/index.ts');
    const origin=SHENDAI_SEEDS.find((e:any)=>e.id==='4977');
    assert.ok(origin);
    for(const side of ['p1','p2'] as const){
      const trace:Array<[number,number,number]>=[];
      const targetId='shendaiWaterTarget-'+side;
      h.S[targetId]=(_ctx:any,event:any,data:any)=>{
        if(event==='MODIFY_POWER'&&data?.isIncoming&&data?.skill?.name==='神代·湍流龍擊打')
          trace.push([data.powerComp.power,data.powerComp.finalMultiplier,_ctx.target.skills[0].pp]);
      };
      try{
        const fifth=structuredClone(origin.skillPool.find((s:any)=>s.isFifthSkill));
        fifth.pp=20;fifth.maxPp=20;fifth.currentPp=20;
        // 隔離攻／速／命中強化與消強。魂印回合數、實際技能實裝與引擎流程保持原路徑。
        fifth.kit=fifth.kit.filter((e:any)=>e.node==='before_skill'||e.node==='modify_power');
        const self=h.unit('4977',20000,[fifth],{speed:200,type:origin.type,extra:{name:origin.name,soulMark:structuredClone(origin.soulMark)}});
        const opp=h.unit(targetId,1e9,[h.wait()],{type:'普通'});
        const bench=h.unit('waterBench-'+side,20000,[h.wait()]);
        await h.play(side,{self,opp,selfBench:[bench],
          turns:(_e:any, turn:number)=>[turn===7?{switch:1}:turn===8?{switch:0}:0,'pass']},9);
        assert.deepEqual(trace,[[190,2,19],[220,4,19],[250,6,19],[280,6,19],[310,6,19],[320,6,19],[190,6,19]],side);
      }finally{delete h.S[targetId];}
    }
  }finally{await h.close();}
});
