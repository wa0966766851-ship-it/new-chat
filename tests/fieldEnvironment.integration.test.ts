/** 場地環境接入戰鬥（自由對戰 env_*）：P1／P2 各跑一次。 */
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h = await createHarness();
const F = await h.server.ssrLoadModule('/src/battle/fieldEnvironment.ts');
try {
  const { createBattleEngine } = await h.server.ssrLoadModule('/src/engine/battleEngine.ts');
  const { eventTriggers } = await h.server.ssrLoadModule('/src/blocks/runtime.ts');
  const { EffectTiming } = await h.server.ssrLoadModule('/src/effects/types.ts');
  const { matchTrigger, parseLine } = await h.server.ssrLoadModule('/src/blocks/parse.ts');
  assert.equal(matchTrigger('受到非真實、第三方傷害時'),'damaged_nontrue');
  assert.equal(matchTrigger('受到非真實傷害時'),'damaged_nontrue');
  assert.equal(parseLine('2回合內受到非真實、第三方傷害減少30%').body[0].acts[0].p.kind,'非真實');
  const fire = { name: '火擊', category: '特殊', type: '火', power: 40, pp: 99, maxPp: 99, isSureHit: true, description: '' };
  const run = async (fieldId: string | undefined, holder: 'p1' | 'p2', attackerType: string, targetType: string, skills: any[], turns = 1) => {
    const a = h.unit('A', 100000, skills, { type: attackerType, speed: 300 }), b = h.unit('B', 100000, [h.wait()], { type: targetType, extra: (fieldId === 'env_stormsea' ? {shield:99999, barrier:99999, resistances:{statusResist:{slots:[],allImmune:false},damageResist:{fixed:35,percent:35,crit:35}},deathImmunity:{guardTurns:2,fixedPercentCap:1}} : {}) });
    const [p1, p2] = holder === 'p1' ? [a, b] : [b, a];
    const e = createBattleEngine({ initialP1Team: [p1], initialP2Team: [p2], p1StarterId: p1.id, p2StarterId: p2.id, preparedTeams: true, battleMode: 'PVP', isFast: () => true, fieldId });
    e.mount(); e.start(); const hist: any[] = [];
    try { for (let t = 0; t < turns; t++) { await e.idle(); const s = e.getState(); e.onSkillSelect('p1', s.p1.skills[0]); e.onSkillSelect('p2', s.p2.skills[0]); await e.idle(); hist.push(structuredClone(e.getState())); } } finally { e.unmount(); }
    return hist;
  };
  // 雷暴條件吃水氣（vapor）：雷暴海域 vapor 30 → 7 次；把水氣抽乾就不該落雷。
  const STORM = F.ENVIRONMENT_PRESETS.env_stormsea;
  assert.equal(STORM.vapor, 30, '雷暴海域的水氣記在 vapor（不是 elements.H）');
  assert.equal(F.lightningStrikes(STORM), 7);
  assert.equal(F.lightningStrikes({ ...STORM, vapor: 10 }), 0, '水氣不足 15% 不落雷');
  for (const holder of ['p1', 'p2'] as const) {
    const other = holder === 'p1' ? 'p2' : 'p1';
    const event = {damageType:'environment',targetSide:other,amount:100};
    assert.deepEqual(eventTriggers({actor:other},EffectTiming.ON_DAMAGED,event),['damaged']);
    assert.deepEqual(eventTriggers({actor:holder},EffectTiming.ON_DAMAGED,event),[]);
    const duel = await run(undefined, holder, '火', '草', [fire]);
    const volcano = await run('env_volcano', holder, '火', '草', [fire]);
    const lostDuel = 100000 - duel[0][other].currentHp, lostVolcano = 100000 - volcano[0][other].currentHp;
    assert.ok(lostVolcano > lostDuel * 10, `${holder} 火山火系傷害大幅提升：${lostDuel}→${lostVolcano}`);
    const st = h.statuses(volcano[0][other]);
    assert.ok(st.includes('焚燼') && st.includes('易燃'), `${holder} 非火系回合結束必定附加危害，燒傷在火山化為焚燼：${st}`);
    assert.equal(h.statuses(volcano[0][holder]).length, 0, `${holder} 火系免疫火山危害`);
    const storm = await run('env_stormsea', holder, '電', '水', [h.wait()]);
    const expect = Math.floor(Math.floor(100000 / 16) * 7 * 2 * F.damageTakenMultiplier(F.ENVIRONMENT_PRESETS.env_stormsea, '水'));
    assert.ok(Math.abs(100000 - storm[0][other].currentHp - expect) <= 2, `${holder} 雷暴 7 次（水氣 vapor 30%）合併為一筆（電剋水兩倍及環境受傷倍率）：${100000 - storm[0][other].currentHp} vs ${expect}`);
    assert.equal(storm[0][other].shield,99999);
    assert.equal(storm[0][other].barrier,99999);
    assert.ok(storm[0].logs.some((l:any)=>l.text.includes('電系環境傷害')));
    assert.equal(storm[0][holder].currentHp, 100000, `${holder} 電系吸收落雷`);
  }
  console.log('場地環境實戰：火山增傷、必定危害、異常轉化、雷暴合併（水氣 vapor）P1/P2 通過');
} finally { await h.close(); }
process.exit(0);
