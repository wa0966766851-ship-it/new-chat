/** 場次：BO3／BO5、天梯段位、第 10 回合撤退判負。 */
import assert from 'node:assert/strict';
import * as M from '../src/battle/matchSession';
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const session = mem(), ladder = mem(), st = { session, ladder };
// 撤退規則
assert.equal(M.canRetreat('peak_6v6', 9), false); assert.equal(M.canRetreat('peak_6v6', 10), true); assert.equal(M.canRetreat('normal_6v6', 0), true);
// BO3 一般
M.startMatchSession({ bestOf: 3, format: 'peak_6v6' }, session);
assert.equal(M.recordMatchResult('p1', 12, st)!.seriesOver, false);
assert.equal(M.recordMatchResult('exit', 5, st), undefined, '第 10 回合前撤退不計');
const r = M.recordMatchResult('exit', 10, st)!; assert.equal(r.result, 'p2', '第 10 回合後撤退判負');
const end = M.recordMatchResult('p1', 30, st)!; assert.equal(end.seriesOver, true); assert.equal(M.seriesWinner(end.session), 'p1'); assert.equal(end.ladder, undefined, '一般場不動天梯');
// 天梯 BO1
M.startMatchSession({ kind: 'ranked', bestOf: 1, format: 'peak_6v6', preset: 'competitive' }, session);
const w = M.recordMatchResult('p1', 20, st)!; assert.equal(w.delta, M.RANKED_WIN); assert.equal(M.readLadder(ladder).points, 30);
M.startMatchSession({ kind: 'ranked', bestOf: 1, format: 'peak_6v6' }, session);
assert.equal(M.recordMatchResult('p2', 20, st)!.delta, -20);
M.startMatchSession({ kind: 'ranked', bestOf: 1, format: 'peak_6v6' }, session);
assert.equal(M.recordMatchResult('p2', 20, st)!.delta, -10, '積分不低於 0');
assert.equal(M.readLadder(ladder).points, 0);
// 段位
assert.equal(M.tierOf(0).name, '學徒'); assert.equal(M.tierOf(450).name, '精英'); assert.equal(M.tierOf(5000).name, '聖皇'); assert.equal(M.tierOf(5000).next, undefined);
assert.equal(M.recordMatchResult('p1', 1, { session: mem(), ladder }), undefined, '沒有場次資訊不結算');
console.log('場次與天梯通過');
// 開戰時的場次：BO1 不建立；系列賽沿用；天梯只限巔峰 PVE
{
  const s2 = mem();
  assert.equal(M.ensureMatchSession('normal_6v6', undefined, 'PVE', { bestOf: 1, ranked: false }, s2), undefined);
  const a = M.ensureMatchSession('peak_6v6', 'wild', 'PVE', { bestOf: 3, ranked: false }, s2)!; assert.equal(a.bestOf, 3);
  M.recordMatchResult('p1', 12, { session: s2, ladder: mem() });
  assert.equal(M.ensureMatchSession('peak_6v6', 'wild', 'PVE', { bestOf: 3, ranked: false }, s2)!.games, 1, '系列賽沿用');
  assert.equal(M.ensureMatchSession('peak_6v6', 'competitive', 'PVE', { bestOf: 3, ranked: false }, s2)!.games, 0, '換規則開新系列');
  assert.equal(M.ensureMatchSession('peak_6v6', 'competitive', 'PVP', { bestOf: 1, ranked: true }, s2), undefined, '雙人同屏不計天梯');
  assert.equal(M.ensureMatchSession('peak_6v6', 'competitive', 'PVE', { bestOf: 1, ranked: true }, s2)!.kind, 'ranked');
}
