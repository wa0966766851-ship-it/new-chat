/**
 * 2026-12-01 官方詞條預做積木：官方用語解析成既有／新通用積木，契約通過；新積木實戰生效（P1／P2）。
 */
import assert from 'node:assert/strict';
import { parseLine } from '../src/blocks/parse';
import { sequenceIssue } from '../src/effects/sequenceContract';
import { createHarness } from './helpers/migrationHarness';
let checks = 0;
const ops = (b: any[]): string[] => b.flatMap((s: any) => [...(s.cond || []).map((c: any) => '?' + c.c), ...(s.acts || []).flatMap((a: any) => [a.op, ...(a.p?.body ? ops(a.p.body) : [])])]);
const CASES: [string, string[]][] = [
  ['10%改變自身攻擊等級+1', ['stat']],
  ['2%機率額外附加50點固定傷害', ['?chance', 'dmg']],
  ['降低對方所有技能2點PP值', ['pp_op']],
  ['若對方體力不足200則直接秒殺', ['?hp_value', 'instant_kill']],
  ['隨機附加2種異常狀態', ['status_random']],
  ['解除自身的燒傷、凍傷、中毒狀態', ['cure_status']],
  ['使自身下2回合必定致命一擊', ['crit_turns']],
  ['2回合內若受到攻擊則30%機率令對手麻痺', ['timed', 'status']],
  ['對手2回合內無法透過自身技能恢復體力', ['no_heal']],
  ['1回合做2~3次攻擊', ['multi_hit']],
  ['隨機附加20~50點固定傷害', ['random_damage']],
  ['使用後2回合攻擊擊中物件要害機率增加1/16', ['crit_bonus_turns']],
  ['下2回合令對手所有技能先制-1', ['prio_turns']],
  ['令對手的能力提升效果轉化到自身身上', ['stat_steal']],
  ['降低對手最大體力的1/3', ['maxhp']],
  ['2回合內將受到的攻擊傷害轉化為自身體力', ['damage_to_heal_turns']],
  ['隨機恢復20到50點生命值', ['heal_random']],
  ['2回合內所受的傷害減少50點', ['flat_reduction_turns']],
  ['2回合令對手攻擊傷害是正常狀態下的1/2倍', ['dmg_mod_turns']],
  ['2回合自身受到物理攻擊傷害減半', ['dmg_mod_turns']],
  ['2回合內受到的特殊攻擊傷害減少30%', ['dmg_mod_turns']],
  ['2回合內受到的物理攻擊傷害減少50點', ['flat_reduction_turns']],
  ['2回合內受到的固定傷害減少50點', ['flat_reduction_turns']],
  ['恢復自身最大體力的1/2，恢復體力時若自身體力低於最大體力的1/2則恢復效果翻倍', ['heal']],
];
for (const [text, want] of CASES) {
  const c: any = parseLine(text);
  assert.ok(c.parsed && !(c.rest || []).length, `解析完整：${text} REST:${(c.rest || []).join('/')}`);
  assert.deepEqual(ops(c.body), want, `積木：${text}`);
  assert.equal(sequenceIssue({ raw: c.raw, trig: c.trig, parsed: true, body: c.body, ...(c.cond ? { cond: c.cond } : {}) }), null, `契約：${text}`);
  checks++;
}
// 專案原句不受影響（官方改寫只在解析不完整時才用）
assert.deepEqual(ops(parseLine('消除對手回合類效果').body), ['clear_turn']); checks++;

const h = await createHarness();
try {
  const hit = h.kitSkill('打', [{ op: 'dmg', p: { flat: 1000, type: '技能', elem: '普通' } }], { category: '特殊', power: 0 });
  for (const side of ['p1', 'p2'] as const) {
    const heal = h.kitSkill('隨機恢復', [{ op: 'heal_random', p: { side: 'self', min: 100, max: 200 } }]);
    const [a] = await h.play(side, { self: h.unit('S', 1000, [heal], { maxHp: 5000 }), opp: h.unit('O', 5000, [h.wait()]), turns: () => [0, 0] });
    assert.ok(a.self.currentHp >= 1100 && a.self.currentHp <= 1200, `${side} 隨機恢復在區間內：${a.self.currentHp}`); checks++;
    const flat = h.kitSkill('減傷', [{ op: 'flat_reduction_turns', p: { turns: 2, flat: 300, kind: '技能' } }]);
    const [b] = await h.play(side, { self: h.unit('S', 5000, [flat], { speed: 300 }), opp: h.unit('O', 5000, [hit]), turns: () => [0, 0] });
    const [b0] = await h.play(side, { self: h.unit('S', 5000, [h.wait()], { speed: 300 }), opp: h.unit('O', 5000, [hit]), turns: () => [0, 0] });
    assert.ok(b.self.currentHp > b0.self.currentHp, `${side} 固定減傷生效：${5000 - b.self.currentHp} < ${5000 - b0.self.currentHp}`); checks++;
    const weak = h.kitSkill('削弱', [{ op: 'dmg_mod_turns', p: { side: 'opp', dir: 'out_reduce', kind: '技能', reduce: 0.5, turns: 2 } }]);
    const [c] = await h.play(side, { self: h.unit('S', 5000, [weak], { speed: 300 }), opp: h.unit('O', 5000, [hit]), turns: () => [0, 0] });
    assert.ok(c.self.currentHp > b0.self.currentHp, `${side} 對手造成傷害×0.5：${5000 - c.self.currentHp} < ${5000 - b0.self.currentHp}`); checks++;
    // 物理／特殊：依本次攻擊技能分類篩選（damageComp.skillCategory）
    const atk = (category: string) => ({ ...h.wait(), name: category + '攻', category, type: '普通', power: 120, effectMode: 'kit', kit: [] });
    for (const [kind, other] of [['物理', '特殊'], ['特殊', '物理']] as const) {
      const guard = h.kitSkill('分類減傷', [{ op: 'flat_reduction_turns', p: { turns: 2, flat: 100000, kind } }]);
      const [same] = await h.play(side, { self: h.unit('S', 5000, [guard], { speed: 300 }), opp: h.unit('O', 5000, [atk(kind)]), turns: () => [0, 0] });
      const [diff] = await h.play(side, { self: h.unit('S', 5000, [guard], { speed: 300 }), opp: h.unit('O', 5000, [atk(other)]), turns: () => [0, 0] });
      assert.ok(same.self.currentHp === 5000 && diff.self.currentHp < 5000, `${side} ${kind}減傷只擋${kind}攻擊：${5000 - same.self.currentHp}／${other} ${5000 - diff.self.currentHp}`); checks++;
      const half = h.kitSkill('分類減半', [{ op: 'dmg_mod_turns', p: { turns: 2, kind, reduce: 0.5, dir: 'in' } }]);
      const [h1] = await h.play(side, { self: h.unit('S', 50000, [half], { speed: 300 }), opp: h.unit('O', 5000, [atk(other)]), turns: () => [0, 0] });
      const [h0] = await h.play(side, { self: h.unit('S', 50000, [h.wait()], { speed: 300 }), opp: h.unit('O', 5000, [atk(other)]), turns: () => [0, 0] });
      assert.equal(h1.self.currentHp, h0.self.currentHp, `${side} ${kind}減半不影響${other}攻擊`); checks++;
    }
  }
  console.log(`✓ 官方詞條預做積木 ${checks} 項`);
} finally { await h.close(); }
