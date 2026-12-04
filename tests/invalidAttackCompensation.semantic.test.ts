/**
 * 2026-12-01：技能無效只讓攻擊傷害歸 0；保底傷害與合併同一擊的附加技能傷害照樣結算（P1／P2）。
 */
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h = await createHarness();
let checks = 0;
const entry = (trig: string, node: string, acts: any[], role = 'innate', order = 0) => ({ codeId: 'effect_sequence', node, source: 'skill', role, order, customText: trig,
  params: { clause: { raw: trig, marker: role === 'innate' ? '■' : '🎯', trig, parsed: true, body: [{ acts }] } } });
const attack = (kit: any[]) => ({ ...h.wait(), name: '測試攻擊', category: '物理', type: '火', power: 80, effectMode: 'kit', kit });
try {
  const seal = h.kitSkill('先封攻擊', [{ op: 'invalid_next', p: { kind: '攻擊', uses: 1 } }], { priority: 10 });
  for (const side of ['p1', 'p2'] as const) {
    const floorSkill = attack([entry('outgoing_attack', 'before_damage', [{ op: 'damage_floor_flat', p: { amount: 300 }, label: '保底' }])]);
    // 1) 技能固有保底：無效時仍造成不少於保底值的技能傷害
    const [a] = await h.play(side, { self: h.unit('S', 5000, [floorSkill]), opp: h.unit('O', 100000, [seal], { speed: 500 }), turns: () => [0, 0] });
    assert.ok(a.logs.some((l: string) => l.includes('無效')), `${side} 確實技能無效`);
    assert.ok(100000 - a.opp.currentHp >= 300, `${side} 無效時保底仍結算：${100000 - a.opp.currentHp}`); checks++;
    // 2) 對照：沒有保底的攻擊無效時不造成傷害
    const [b] = await h.play(side, { self: h.unit('S', 5000, [attack([])]), opp: h.unit('O', 100000, [seal], { speed: 500 }), turns: () => [0, 0] });
    assert.equal(b.opp.currentHp, 100000, `${side} 無保底：攻擊傷害歸 0`); checks++;
    // 3) 魂印保底（傷害公式前條款）
    const soul = { name: '測試魂印', effectMode: 'kit', kit: [{ ...entry('outgoing_attack', 'before_damage', [{ op: 'damage_floor_flat', p: { amount: 250 }, label: '保底' }]), source: 'soulmark' }] };
    const [c] = await h.play(side, { self: h.unit('S', 5000, [attack([])], { extra: { soulMark: soul } }), opp: h.unit('O', 100000, [seal], { speed: 500 }), turns: () => [0, 0] });
    assert.ok(100000 - c.opp.currentHp >= 250, `${side} 魂印保底無效時仍結算：${100000 - c.opp.currentHp}`); checks++;
    // 4) 合併同一擊的固有附加技能傷害：無效時單獨落地
    const append = attack([entry('use', 'on_skill_use', [{ op: 'dmg', p: { flat: 200, type: '技能', elem: '水', appendToAttack: true }, label: '附加' }])]);
    const [d] = await h.play(side, { self: h.unit('S', 5000, [append]), opp: h.unit('O', 100000, [seal], { speed: 500 }), turns: () => [0, 0] });
    assert.ok(100000 - d.opp.currentHp > 0, `${side} 附加技能傷害無效時仍結算：${100000 - d.opp.currentHp}\n${d.logs.slice(-12).join('\n')}`); checks++;
    // 5) 正常命中時保底不重複（只算一次攻擊）
    const [e] = await h.play(side, { self: h.unit('S', 5000, [floorSkill]), opp: h.unit('O', 100000, [h.wait()]), turns: () => [0, 0] });
    assert.ok(!e.logs.some((l: string) => l.includes('保底傷害仍以技能傷害結算')), `${side} 命中時不走無效補償`); checks++;
  }
  console.log(`✓ 技能無效保底與附加傷害 ${checks} 項`);
} finally { await h.close(); }
