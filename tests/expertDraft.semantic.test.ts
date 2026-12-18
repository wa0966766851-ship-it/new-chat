/** 專家模式選禁：順序 1→2→2→1、選 7、再禁 1→1、三號位不可禁、剩 6 隻。 */
import assert from 'node:assert/strict';
import * as X from '../src/battle/expertDraft';
const pool = (p: string, n = 20) => Array.from({ length: n }, (_, i) => `${p}${i}`);
assert.throws(() => X.createExpertDraft({ p1: pool('a', 19), p2: pool('b') }), /20–30/);
assert.throws(() => X.createExpertDraft({ p1: [...pool('a', 19), 'a0'], p2: pool('b') }), /重複/);
let d = X.createExpertDraft({ p1: pool('a'), p2: pool('b', 30) });
// 第一輪：P1 禁 1
assert.deepEqual(X.currentTurn(d), { actor: 'p1', target: 'p2', need: 1, done: 0 });
assert.equal(X.expertToggle(d, 'p2', 'p1', 'a0'), d, '不是 P2 的回合');
assert.equal(X.expertToggle(d, 'p1', 'p1', 'a0'), d, '只能禁對手');
d = X.expertToggle(d, 'p1', 'p2', 'b0'); assert.equal(X.expertToggle(d, 'p1', 'p2', 'b1'), d, '本步只能禁 1');
d = X.expertAdvance(d);
assert.deepEqual(X.currentTurn(d), { actor: 'p2', target: 'p1', need: 2, done: 0 });
d = X.expertToggle(X.expertToggle(d, 'p2', 'p1', 'a0'), 'p2', 'p1', 'a1'); d = X.expertAdvance(d);
assert.deepEqual(X.currentTurn(d), { actor: 'p1', target: 'p2', need: 2, done: 0 }, '第三步 P1 禁 2（已禁的 1 隻不算本步）');
d = X.expertToggle(d, 'p1', 'p2', 'b1'); d = X.expertUndo(d, 'p1'); assert.equal(d.banned.p2.length, 1, '可撤回本步');
d = X.expertToggle(X.expertToggle(d, 'p1', 'p2', 'b1'), 'p1', 'p2', 'b2'); d = X.expertAdvance(d);
d = X.expertToggle(d, 'p2', 'p1', 'a2'); d = X.expertAdvance(d);
assert.equal(d.phase, 'pick'); assert.deepEqual([d.banned.p1.length, d.banned.p2.length], [3, 3]);
// 選 7：被禁的不能選
assert.equal(X.expertToggle(d, 'p1', 'p1', 'a0'), d);
for (const id of pool('a').slice(3, 10)) d = X.expertToggle(d, 'p1', 'p1', id);
assert.equal(d.picks.p1.length, 7); assert.equal(X.expertToggle(d, 'p1', 'p1', 'a15').picks.p1.length, 7, '最多 7');
d = X.expertAiAct(d, 'p2', (_o, id) => Number(id.slice(1)));
assert.equal(d.picks.p2.length, 7); assert.equal(d.picks.p2[2], 'b29', 'AI 把最強放三號位');
d = X.expertMove(d, 'p1', 'a9', 2); assert.equal(d.picks.p1[2], 'a9');
d = X.expertAdvance(d); assert.equal(d.phase, 'ban2');
// 第二輪：三號位不可禁
assert.equal(X.expertToggle(d, 'p1', 'p2', 'b29'), d, '防護位不可禁');
d = X.expertToggle(d, 'p1', 'p2', d.picks.p2[0]); d = X.expertAdvance(d);
d = X.expertAiAct(d, 'p2', (_o, id) => Number(id.slice(1)));
assert.ok(!d.lateBanned.p1.includes('a9'), 'AI 不禁防護位');
d = X.expertAdvance(d); assert.equal(d.phase, 'starter');
assert.deepEqual([X.finalTeam(d, 'p1').length, X.finalTeam(d, 'p2').length], [6, 6]);
d = X.expertToggle(d, 'p1', 'p1', X.finalTeam(d, 'p1')[3]); d = X.expertAdvance(d); assert.equal(d.phase, 'done');
// 點數制：AI 選用不超過預算
{
  let e = X.createExpertDraft({ p1: pool('a'), p2: pool('b', 30) });
  for (const [side, ids] of [['p1', ['b0']], ['p2', ['a0', 'a1']], ['p1', ['b1', 'b2']], ['p2', ['a2']]] as const) { for (const id of ids) e = X.expertToggle(e, side, side === 'p1' ? 'p2' : 'p1', id); e = X.expertAdvance(e); }
  const cost = (_o: string, id: string) => (Number(id.slice(1)) >= 25 ? 35 : 10);
  e = X.expertAiAct(e, 'p2', (_o, id) => Number(id.slice(1)), { cost, budget: 100 });
  assert.equal(e.picks.p2.length, 7); assert.ok(X.pickCost(e, 'p2', cost) <= 100, `AI 選用 ${X.pickCost(e, 'p2', cost)} 點`);
  assert.equal(e.picks.p2.filter(id => Number(id.slice(1)) >= 25).length, 1, '35 點的只能帶 1 隻（35+6×10＝95）');
}
console.log('專家模式選禁通過');
