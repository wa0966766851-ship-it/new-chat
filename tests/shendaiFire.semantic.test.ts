import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { BattleEventContext } from '../src/effects/types';
import type { Elf } from '../src/types';
import { buildFireKit } from '../src/data/shendai/fireKit';
import { sequenceIssue, skillPropertyIssue } from '../src/effects/sequenceContract';
import {
  combatStatEvalCond, combatStatOperations, readDualAttackFormula, recordPhaseAttackUse,
} from '../src/blocks/ops/combatStatScalars';

const allLines = readFileSync(new URL('../elf_source_files/elf_files/神代三主寵.txt',import.meta.url),'utf8').split(/\r?\n/);
const start = allLines.indexOf('神代·魔焰猩猩');
const end = allLines.indexOf('神代·麗莎布布');
const fire = allLines.slice(start,end);
const skills:Record<string,string> = {};
for(let i=fire.indexOf('技能組:')+1;i<fire.length;i++){
  if(!fire[i].startsWith('神代·'))continue;
  const name=fire[i].split('（')[0];
  const first=i+2;
  while(i+1<fire.length && !fire[i+1].startsWith('神代·'))i++;
  skills[name]=fire.slice(first,i+1).join('\n');
}
const kit=buildFireKit(fire.slice(fire.indexOf('魂印:')+1,fire.indexOf('技能組:')).join('\n'),skills);

test('魔焰猩猩六招與魂印：所有積木均逐字錨定原文',()=>{
  assert.equal(Object.keys(kit.skills).length,6);
  assert.deepEqual(kit.needs,[]);
  for(const entry of [...kit.soul,...Object.values(kit.skills).flat()]) {
    assert.ok(fire.includes(entry.customText!),entry.customText);
  }
});

test('魔焰猩猩六招與魂印：每條均能通過正式積木合約',()=>{
  const entries=[...kit.soul,...Object.values(kit.skills).flat()];
  const issues=entries.flatMap(e=>{
    const issue=e.codeId==='skill_property' ? skillPropertyIssue(e) : sequenceIssue(e.params.clause,e.node);
    return issue ? [`${e.customText}：${issue}`] : [];
  });
  assert.deepEqual(issues,[]);
});

const elf=(id:string,atk=100,spatk=80)=>({id,battleId:id,calculatedStats:{atk,spatk},statStages:{atk:2,spatk:-1,accuracy:1}} as Elf);
const fake=(self:Elf,ours:Record<string,any>,theirs:Record<string,any>,applyShield=(_s:string,_v:number)=>{})=>({
  actor:'p1',targetSide:'p2',self,roundNumber:1,actionId:11,getFullTeam:()=>[self],
  getPlayerState:(k:string)=>ours[k],getOpponentState:(k:string)=>theirs[k],setPlayerState:(k:string,v:unknown)=>{ours[k]=v;},applyShield,
} as unknown as BattleEventContext);

test('雙攻公式按裝載的倍率與戰鬥開始時的下限，只適用於同持有者同次攻擊',()=>{
  const ours={},opp={},unit=elf('a'),ctx=fake(unit,ours,opp),ops=combatStatOperations();
  assert.ok(ops.dual_attack_snapshot(ctx));
  assert.ok(ops.dual_attack_formula(ctx,{mult:3}));
  assert.equal(readDualAttackFormula(ours,unit,11,60,50),540);
  assert.equal(readDualAttackFormula(ours,unit,11,140,100),720);
  assert.equal(readDualAttackFormula(ours,unit,12,140,100),undefined);
  assert.equal(readDualAttackFormula(ours,elf('b'),11,140,100),undefined);
});

test('階段技能紀錄讀雙方、同類多次不重複、換人不丟失且下一回合重置',()=>{
  const ours={},opp={},a=fake(elf('a'),ours,opp),b=fake(elf('b'),opp,ours);
  const used = (ctx:BattleEventContext,kind:string)=>combatStatEvalCond(ctx,{c:'phase_attack_used',p:{kind}});
  recordPhaseAttackUse(a,'屬性');
  assert.equal(used(a,'物理'),false);
  recordPhaseAttackUse(b,'物理');
  recordPhaseAttackUse(b,'物理');
  recordPhaseAttackUse(a,'特殊');
  assert.equal(used(a,'物理'),true);
  assert.equal(used(b,'特殊'),true);
  assert.equal(used(fake(elf('replacement'),ours,opp),'物理'),true);
  b.roundNumber=2;
  assert.equal(used(b,'物理'),false);
});

test('逐項提升護盾依正能力種類，不依階數，且一次附加總量',()=>{
  const applied:number[]=[];
  const ctx=fake(elf('a'),{},{},(_side,value)=>applied.push(value));
  assert.ok(combatStatOperations().shield_per_positive_stage(ctx,{flat:100}));
  assert.deepEqual(applied,[200]);
});


test('正式戰鬥：雙席隔絕每回合僅結算一次，實際物理／特殊招式分流魂印',async()=>{
  const {createHarness}=await import('./helpers/migrationHarness');
  const h=await createHarness();
  try {
    const isolate={...h.kitSkill('神代·隔絕',[]),kit:kit.skills['神代·隔絕']};
    const fireSoul={name:'焰',badgeChar:'焰',description:'',effectMode:'kit',kit:kit.soul};
    for (const side of ['p1','p2'] as const) {
      const [initial,second]=await h.play(side,{
        self:h.unit('fire-skill-test',1000,[isolate,h.wait()],{speed:200}),
        opp:h.unit('target',10000,[h.wait()]),
        turns:(_engine,t)=>[t===1?0:1,'pass'],
      },2);
      assert.equal(initial.self.statStages.atk,2,`${side} 首回合雙攻+2`);
      assert.equal(initial.self.statStages.spatk,2);
      assert.equal(initial.self.shield,200);
      assert.equal(second.self.statStages.atk,4,`${side} 次回合只加一次`);
      assert.equal(second.self.shield,400);
      const [physical] = await h.play(side,{
        self:h.unit('fire-phase-test',800,[h.wait()],{maxHp:1200,extra:{soulMark:fireSoul}}),
        opp:h.unit('phys',10000,[{...h.wait(),name:'物理測試',category:'物理',power:10}]),
        turns:()=>['pass',0],
      });
      assert.ok(physical.self.currentHp>1000,`${side} 對方真實物理使用時恢復1/3而非護盾`);
      assert.equal(physical.self.shield||0,0);
      assert.ok(h.statuses(physical.opp).includes('燒傷'));
      const [special] = await h.play(side,{
        self:h.unit('fire-phase-test',800,[h.wait()],{maxHp:1200,extra:{soulMark:fireSoul}}),
        opp:h.unit('special',10000,[{...h.wait(),name:'特殊測試',category:'特殊',power:10}]),
        turns:()=>['pass',0],
      });
      assert.ok(special.self.currentHp<800,`${side} 對方真實特殊使用時獲護盾而不恢復`);
      assert.equal(special.self.shield,400);
      assert.ok(h.statuses(special.opp).includes('焚燼'));
    }
  } finally {await h.close();}
});
