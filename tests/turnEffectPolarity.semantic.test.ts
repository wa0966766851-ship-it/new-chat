/**
 * 2026-12-01 回合類效果四分類、分類消除、不被視為回合類效果、無法被（對方）消除（P1／P2）。
 */
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
import { turnEffectPolarity, matchesTurnEffectFilter } from '../src/battle/turnEffectPolarity';
const T = (block: any, polarity?: string) => ({ id: 'x', name: 'x', kind: 'turn_effect', source: 'skill', remaining: 2, tickAt: 'round_end', payload: { block }, ...(polarity ? { polarity } : {}) }) as any;
let checks = 0;
const ok = (c: any, m: string) => { assert.ok(c, m); checks++; };
ok(turnEffectPolarity(T({ immuneStatusTurns: 1 })) === 'positive', '免疫異常＝正面');
ok(turnEffectPolarity(T({ invalid: '攻擊' })) === 'negative', '技能無效＝負面');
ok(turnEffectPolarity(T({ dmgOut: 1, dmgIn: 0.5 })) === 'mixed', '增傷＋受傷增加＝正負兼具');
ok(turnEffectPolarity(T({ trig: 'round_end', body: [] })) === 'neutral', '無法判斷＝中性');
ok(turnEffectPolarity(T({ trig: 'round_end', body: [{ acts: [{ op: 'stat', p: { side: 'self', v: -1 } }] }] })) === 'negative', '定時令自身能力下降＝負面');
ok(turnEffectPolarity(T({}, 'mixed')) === 'mixed', '明確指定優先');
const mixed = T({ dmgOut: 1, dmgIn: 0.5 });
ok(matchesTurnEffectFilter(mixed, 'positive') && matchesTurnEffectFilter(mixed, 'negative') && !matchesTurnEffectFilter(mixed, 'neutral'), '正負兼具被正面、負面消除都命中');
ok(!matchesTurnEffectFilter(T({ invalid: '攻擊' }), 'positive') && matchesTurnEffectFilter(T({}), 'all'), '負面不被正面消除；全部都命中');

const h = await createHarness();
try {
  const buff = () => h.kitSkill('增益', [{ op: 'immune_status_turns', p: { turns: 4, cls: '非附屬類', reflect: false } }]);
  const clear = (polarity?: string) => h.kitSkill('消除', [{ op: 'clear_turn', p: { side: 'opp', ...(polarity ? { polarity } : {}) } }]);
  const guard = (from: string) => h.kitSkill('保護', [{ op: 'turn_effect_guard_turns', p: { side: 'self', turns: 3, from } }]);
  const selfClear = h.kitSkill('自清', [{ op: 'clear_turn', p: { side: 'self' } }]);
  const notTurn = h.kitSkill('非回合類', [{ op: 'not_turn_effect', p: { body: [{ acts: [{ op: 'immune_status_turns', p: { turns: 4, cls: '非附屬類', reflect: false } }] }] } }]);
  for (const side of ['p1', 'p2'] as const) {
    const count = (r: any) => (r.self.battleId ? r.state[`${side}Timers`] : []).filter((t: any) => t.kind === 'turn_effect').length;
    // 正面效果：「消除負面」不消除、「消除正面」消除
    const r1 = await h.play(side, { self: h.unit('S', 5000, [buff(), h.wait()], { speed: 300 }), opp: h.unit('O', 5000, [h.wait(), clear('negative')]), turns: (_e, t) => t === 1 ? [0, 0] : [1, 1] }, 2);
    ok(count(r1[1]) > 0, `${side} 消除負面不動正面效果`);
    const r2 = await h.play(side, { self: h.unit('S', 5000, [buff(), h.wait()], { speed: 300 }), opp: h.unit('O', 5000, [h.wait(), clear('positive')]), turns: (_e, t) => t === 1 ? [0, 0] : [1, 1] }, 2);
    ok(count(r2[1]) === 0, `${side} 消除正面清掉正面效果`);
    // 無法被對方消除：對方消除被擋、自身消除可清
    const r3 = await h.play(side, { self: h.unit('S', 5000, [buff(), guard('opponent'), h.wait()], { speed: 300 }), opp: h.unit('O', 5000, [h.wait(), clear()]), turns: (_e, t) => t === 1 ? [0, 0] : t === 2 ? [1, 0] : [2, 1] }, 3);
    ok(count(r3[2]) > 0 && r3[2].logs.some((l: string) => l.includes('無法被對手消除')), `${side} 無法被對手消除擋下對手`);
    const r4 = await h.play(side, { self: h.unit('S', 5000, [buff(), guard('opponent'), selfClear], { speed: 300 }), opp: h.unit('O', 5000, [h.wait()]), turns: (_e, t) => t === 1 ? [0, 0] : t === 2 ? [1, 0] : [2, 0] }, 3);
    ok(count(r4[2]) === 0, `${side} 無法被對手消除不擋自身消除`);
    // 不被視為回合類效果：消除不動、不計入回合類效果
    const r5 = await h.play(side, { self: h.unit('S', 5000, [notTurn, h.wait()], { speed: 300 }), opp: h.unit('O', 5000, [h.wait(), clear()]), turns: (_e, t) => t === 1 ? [0, 0] : [1, 1] }, 2);
    const kept = r5[1].state[`${side}Timers`].filter((t: any) => t.payload?.block?.immuneStatusTurns !== undefined || /免疫/.test(t.name));
    ok(kept.length > 0 && kept.every((t: any) => t.kind !== 'turn_effect'), `${side} 不被視為回合類效果：不被消除（${kept.map((t: any) => t.kind + ':' + t.name).join('、')}）`);
  }
  console.log(`✓ 回合類效果分類 ${checks} 項`);
} finally { await h.close(); }
