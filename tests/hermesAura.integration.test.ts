/**
 * 5059 界主餘暉 H3 實戰驗收（六項實際數字）。
 * 原文：己方精靈首次成功附加被記錄異常→該精靈六項 +總和50%；
 *       被標記精靈累計對對手附加同異常 3 次→清除該異常紀錄→該精靈六項 -總和30%。
 * 施加者以 sourceBattleId 判定；赫爾墨斯可在場或背包；成功附加事件單一入口，不與舊 handler 雙軌。
 * 演算法照 auraPanelPatch：六項（含 maxHp）總和 × 比例取整後，同一 delta 加／減每一項，減後最低 1。
 */
import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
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
try{
  const {HERMES_SEED}=await h.server.ssrLoadModule('/src/data/hermes.ts');
  const attach=(status:string)=>h.kitSkill('附加'+status,[{op:'status',p:{side:'opp',status,turns:3,chance:100}}]);
  const holder=(id:string)=>h.unit(id,1000,[h.wait()],{extra:{name:HERMES_SEED.name,soulMark:HERMES_SEED.soulMark}});

  for(const side of ['p1','p2'] as const){
    for(const onField of [true,false] as const){
      const tag=`${side} 赫爾墨斯${onField?'在場':'背包'}`;
      const auraHolder=holder('hermes-aura');
      const base=h.unit('caster',1000,[attach('睡眠')]);
      const before=snapshot(base);
      const self=onField?{...base,soulMark:{...HERMES_SEED.soulMark},name:HERMES_SEED.name}:base;
      const oppBefore=snapshot(h.unit('target',100000,[h.wait()]));
      const hist=await h.play(side,{
        self,selfBench:(onField?[]:[auraHolder]) as any,
        opp:h.unit('target',100000,[h.wait()]),
        turns:()=>[0,'pass'],
      },4);
      const panels=hist.map(t=>snapshot(t.self));
      // 同一施加者連續 4 次對對手成功附加同一異常：+50% / 不變 / -30% / 不再扣。
      assertPanel(panels[0],before,.5,`${tag} 第1次`);
      assertPanel(panels[1],panels[0],0,`${tag} 第2次`);
      assertPanel(panels[2],panels[1],-.3,`${tag} 第3次`);
      assertPanel(panels[3],panels[2],0,`${tag} 第4次`);
      assertPanel(snapshot(hist[3].opp),oppBefore,0,`${tag} 對手面板`);
      const state=hist[3].state[`${side}RegistryState`]?.teamHermesAura;
      assert.ok(state,`${tag} 應建立 teamHermesAura`);
      assert.ok(!state.records.includes('睡眠'),`${tag} 第3次後應移除睡眠紀錄`);
      assert.equal(state.counts.caster?.['睡眠'],3,`${tag} caster 睡眠計數應為 3`);
    }
  }

  // A 精靈 2 次（同異常，未達 3 次不扣）+ B 精靈 1 次（不同異常，首次 +50%）：各自 marked，不合併。
  {
    const auraHolder=holder('hermes-aura');
    const aBase=h.unit('a',1000,[attach('睡眠')]);aBase.battleId='a';
    const bBase=h.unit('b',1000,[h.kitSkill('B附加',[{op:'status',p:{side:'opp',status:'噩夢',turns:3,chance:100}}])]);bBase.battleId='b';
    const aBefore=snapshot(aBase),bBefore=snapshot(bBase);
    // A 出手 2 回合；第 3 回合換 B（換人佔行動），第 4 回合 B 才出手。
    const hist=await h.play('p1',{
      self:aBase,selfBench:[auraHolder,bBase] as any,
      opp:h.unit('e',100000,[h.wait()]),
      turns:(_e,t)=>[t===3?{switch:2}:0,'pass'],
    },4);
    assertPanel(snapshot(hist[0].self),aBefore,.5,'A 首次');
    assertPanel(snapshot(hist[1].self),hist[0]&&aBefore,.5,'A 第2次後面板仍為首次提升');
    assertPanel(snapshot(hist[3].self),bBefore,.5,'B 首次');
    const state=hist[3].state.p1RegistryState?.teamHermesAura;
    assert.equal(state.counts.a?.['睡眠'],2,'A 睡眠計數 2，不與 B 合併');
    assert.equal(state.counts.b?.['噩夢'],1,'B 噩夢計數 1，不與 A 合併');
    const aNow=hist[3].state.p1Team.find((e:any)=>e.battleId==='a');
    assertPanel(snapshot(aNow),aBefore,.5,'A 未被 B 的附加連累扣面板');
    assert.ok(state.marked.includes('a')&&state.marked.includes('b'),'A/B 各自被標記');
  }

  // 不同異常不合併：對手先睡眠再噩夢，各自計數。
  {
    const auraHolder=holder('hermes-aura');
    const mix=h.kitSkill('混合',[{op:'status',p:{side:'opp',status:'睡眠',turns:3,chance:100}},
      {op:'status',p:{side:'opp',status:'噩夢',turns:3,chance:100}}]);
    const [turn]=await h.play('p1',{self:h.unit('mixer',1000,[mix]),selfBench:[auraHolder] as any,
      opp:h.unit('e',100000,[h.wait()]),turns:()=>[0,'pass']},1);
    const state=turn.state.p1RegistryState?.teamHermesAura;
    assert.equal(state.counts.mixer?.['睡眠'],1,'睡眠計數 1');
    assert.equal(state.counts.mixer?.['噩夢'],1,'噩夢計數 1，不合併到睡眠');
  }

  // 己方附加控制：對自己附加被記錄異常不算「附加對手」，不增加計數、不改面板。
  for(const side of ['p1','p2'] as const){
    const selfAdd=h.kitSkill('己方睡眠',[{op:'status',p:{side:'self',status:'睡眠',turns:3,chance:100}}]);
    const base=h.unit('fighter',1000,[selfAdd]);
    const before=snapshot(base);
    const [turn]=await h.play(side,{self:base,selfBench:[holder('hermes-aura')] as any,
      opp:h.unit('target',100000,[h.wait()]),turns:()=>[0,'pass']},1);
    assertPanel(snapshot(turn.self),before,0,`${side} 己方附加：施加者面板不變`);
    const state=turn.state[`${side}RegistryState`]?.teamHermesAura;
    assert.ok(!state?.counts?.fighter?.['睡眠'],`${side} 己方附加不應增加計數`);
  }
  console.log('界主餘暉 H3 實戰：P1/P2、在場/背包、首次+50%/第2次不變/第3次-30%/第4次不扣、A/B 不合併、不同異常不合併、己方附加控制、對手不變，皆以六項實際數字通過');
}finally{await h.close();}
