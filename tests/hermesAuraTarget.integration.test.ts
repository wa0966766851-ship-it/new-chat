/**
 * 界主標記 -30% 的目標與六項實際數字（2026-12-13 重做）。
 * 原文：己方被界主標記精靈累計附加對手 3 次同異常→清除紀錄→「該精靈」六項下降總和30%。
 * 施加者以 sourceBattleId 判定；只扣真正施加者本人，對手／其他隊友面板不變。
 */
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h = await createHarness();
const PANEL=['maxHp','atk','def','spatk','spdef','speed'] as const;
type Panel=Record<typeof PANEL[number],number>;
const snapshot=(elf:any):Panel=>Object.fromEntries(PANEL.map(k=>[k,
  k==='maxHp'?Number(elf.maxHp):Number(elf.calculatedStats[k])])) as Panel;
const deltaOf=(p:Panel,ratio:number)=>Math.floor(PANEL.reduce((n,k)=>n+p[k],0)*Math.abs(ratio))*(ratio<0?-1:1);
const assertPanel=(actual:Panel,before:Panel,ratio:number,label:string)=>{
  const d=ratio===0?0:deltaOf(before,ratio);
  for(const k of PANEL){
    const expected=Math.max(1,before[k]+d);
    assert.equal(actual[k],expected,`${label} ${k}: ${before[k]}+${d} 應為 ${expected}，實為 ${actual[k]}`);
  }
};
try {
  const { HERMES_SEED } = await h.server.ssrLoadModule('/src/data/hermes.ts');
  for (const side of ['p1','p2'] as const) {
    const auraHolder = h.unit('hermes-bag',5000,[h.wait()],{extra:{name:HERMES_SEED.name,soulMark:HERMES_SEED.soulMark}});
    auraHolder.battleId='hermes-bag';
    const inflict = h.kitSkill('噩夢注入',[{op:'status',p:{side:'opp',status:'噩夢',turns:3,chance:100}}]);
    const caster = h.unit('caster',5000,[inflict],{speed:200}); caster.battleId='caster';
    const teammate = h.unit('teammate',5000,[inflict],{speed:150}); teammate.battleId='teammate';
    const opp = h.unit('target',100000,[h.wait()],{speed:50});
    const casterBefore=snapshot(caster),mateBefore=snapshot(teammate),oppBefore=snapshot(opp);
    // 施加者連續 3 次附加噩夢；對手與隊友都不出手。
    const [r1,r2,r3] = await h.play(side,{
      self:caster, selfBench:[auraHolder,teammate], opp,
      turns:()=>[0,'pass'],
    },3);
    const p1=snapshot(r1.self),p2=snapshot(r2.self),p3=snapshot(r3.self);
    assertPanel(p1,casterBefore,.5,`${side} 施加者首次 +50%`);
    assertPanel(p2,p1,0,`${side} 施加者第二次不變`);
    assertPanel(p3,p2,-.3,`${side} 施加者第三次 -30%`);
    // 對手與未施加的隊友面板完全不變。
    assertPanel(snapshot(r3.opp),oppBefore,0,`${side} 對手面板不變`);
    const mate=r3.state[`${side}Team`].find((e:any)=>e.battleId==='teammate');
    assertPanel(snapshot(mate),mateBefore,0,`${side} 隊友面板不變`);
    // 紀錄：第三次後噩夢紀錄移除，計數只在施加者身上。
    const state=r3.state[`${side}RegistryState`]?.teamHermesAura;
    assert.ok(state,`${side} 應建立 teamHermesAura`);
    assert.ok(!state.records.includes('噩夢'),`${side} 第三次後應移除噩夢紀錄`);
    assert.equal(state.counts.caster?.['噩夢'],3,`${side} 只有施加者被計數 3 次`);
    assert.equal(state.counts.teammate?.['噩夢'],undefined,`${side} 隊友不被計數`);
  }
  console.log('Hermes aura target: 第三次 -30% 只扣真正施加者（六項實際數字），對手與隊友面板不變，P1/P2 通過');
} finally { await h.close(); }
