import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try {
  const {createBattleEngine}=await h.server.ssrLoadModule('/src/engine/battleEngine.ts');
  for(const holder of ['p1','p2'] as const) {
    const other=holder==='p1'?'p2':'p1';
    const make=(id:string)=>h.unit(id,10000,[h.wait()]);
    const a=make('A'), b=make('B');
    const engine=createBattleEngine({initialP1Team:[a],initialP2Team:[b],p1StarterId:a.id,p2StarterId:b.id,
      preparedTeams:true,battleMode:'PVP',isFast:()=>true,
      interstellarOptions:{relics:holder==='p1'?['pandora_box','blake_cloak']:[],enemyRelics:holder==='p2'?['pandora_box','blake_cloak']:[]}});
    try {
      engine.mount();engine.start();await engine.idle();
      const state=engine.getState();
      for(const side of [holder,other]) {
        assert.equal(state[side].statStages.atk,-1,`${holder} 開盒真實弱化雙方`);
        assert.equal(state[side].fatalResistSeal,'armed',`${holder} 披風附加雙方幻滅`);
      }
      assert.equal(state[holder].stageViewRules.selfDownAsUpMult,2);
      assert.ok(state[`${holder}Marks`].some((m:any)=>m.id==='relic_inverse_calamity'));
      engine.onSkillSelect('p1',state.p1.skills[0]);engine.onSkillSelect('p2',state.p2.skills[0]);await engine.idle();
      const next=engine.getState();assert.equal(next[holder].statStages.atk,-1,'下一回合不重開魔盒');
      assert.equal(next[other].statStages.atk,-1);
    } finally {engine.unmount();}
    const own=h.unit('羽衣持有者',10000,[h.wait()]);
    const foe=h.unit('異常施加者',10000,[h.kitSkill('恐懼', [{op:'status',p:{side:'opp',status:'害怕',chance:100,turns:3}}])],{speed:200});
    const p1=holder==='p1'?own:foe, p2=holder==='p2'?own:foe;
    const mantle=createBattleEngine({initialP1Team:[p1],initialP2Team:[p2],p1StarterId:p1.id,p2StarterId:p2.id,
      preparedTeams:true,battleMode:'PVP',isFast:()=>true,
      interstellarOptions:{relics:holder==='p1'?['dawn_mantle']:[],enemyRelics:holder==='p2'?['dawn_mantle']:[]}});
    try {
      mantle.mount();mantle.start();await mantle.idle();
      const before=mantle.getState();
      mantle.onSkillSelect('p1',before.p1.skills[0]);mantle.onSkillSelect('p2',before.p2.skills[0]);await mantle.idle();
      const after=mantle.getState();
      assert.ok(!h.statuses(after[holder]).includes('害怕'),'羽衣擋下異常');
      assert.ok(h.statuses(after[other]).includes('害怕'),'異常反彈給施加者');
      assert.equal(after[holder].skills[0].pp,97,'正常耗PP加上羽衣代價各1');
    } finally {mantle.unmount();}
  }
  console.log('P1/P2 正式引擎：雙方弱化、逆災視圖、披風幻滅不重開、羽衣免疫反彈與PP代價通過');
} finally {await h.close();}
