/** 巔峰規則組：狂野／競技／自訂、不可重複、限制池（預設依分級、可逐隻調整）、對手送來的規則清理。 */
import assert from 'node:assert/strict';
import { DEFAULT_ELVES } from '../src/data/defaultElves';
import { getElfDisplayRank } from '../src/utils/elfDisplayRank';
import * as R from '../src/battle/peakRuleSet';
const S = DEFAULT_ELVES.filter(e => getElfDisplayRank(e) === 'S'), A = DEFAULT_ELVES.filter(e => getElfDisplayRank(e) === 'A'), B = DEFAULT_ELVES.filter(e => getElfDisplayRank(e) === 'B');
const wild = R.withPreset(R.DEFAULT_RULESET, 'wild'), comp = R.withPreset(R.DEFAULT_RULESET, 'competitive');
assert.deepEqual([wild.unique, wild.usePool, comp.unique, comp.usePool], [false, false, true, true]);
// 狂野可重複、不限
assert.deepEqual(R.peakTeamIssues([S[0], S[0], S[1], S[2], S[3], S[4]], wild), []);
// 競技：重複、限制池超量
const issues = R.peakTeamIssues([S[0], S[0], S[1], S[2]], comp);
assert.ok(issues.some(t => t.includes('重複')) && issues.some(t => t.includes('限二 A 4／2')), issues.join('|'));
assert.deepEqual(R.peakTeamIssues([S[0], S[1], A[0], A[1], A[2], B[0]], comp), [], '2 限制＋3 准限制＋1 不限合法');
assert.ok(R.peakTeamIssues([S[0], S[1], A[0], A[1], A[2], A[3]], comp).some(t => t.includes('限三 A 4／3')));
// 玩家調整：把 S[0] 改為禁止、S[1] 改為不限
const tuned = { ...comp, pool: { [S[0].id]: 'banned' as const, [S[1].id]: 'free' as const } };
assert.ok(R.peakTeamIssues([S[0]], tuned).some(t => t.includes('禁止池')));
assert.deepEqual(R.peakTeamIssues([S[1], S[2], S[3]], tuned), []);
// 自動補位不造成違規
assert.equal(R.canAddToPeakTeam([S[0], S[1]], S[2], comp), false);
assert.equal(R.canAddToPeakTeam([S[0], S[1]], B[0], comp), true);
assert.equal(R.canAddToPeakTeam([B[0]], B[0], comp), false);
// 清理：格式不符回預設、預設組合不能被竄改
assert.deepEqual(R.sanitizeRuleSet({ preset: 'competitive', unique: false, usePool: false, pool: { 'x<y': 'banned', ok: 'limit2', bad: 'zzz' } }), { preset: 'competitive', unique: true, usePool: true, pool: { ok: 'limit2' } });
assert.deepEqual(R.sanitizeRuleSet('垃圾'), R.DEFAULT_RULESET);
const mem = new Map<string, string>(), st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
R.writePeakRuleSet(tuned, st); assert.deepEqual(R.readPeakRuleSet(st), tuned);
// 2026-12-05 多個限二／限三池（各自計數）、禁止池只能 1 個、池子順序可調、刪除池子成員改為不限
{
  let r = R.addPoolGroup(comp, 'limit2');
  const g2 = R.poolGroups(r).find(g => g.kind === 'limit2' && g.id !== 'limit2')!;
  assert.equal(g2.name, '限二 B');
  assert.equal(R.addPoolGroup(r, 'banned'), r, '禁止池只能 1 個');
  r = R.setElfPool(R.setElfPool(r, S[2], g2.id), S[3], g2.id);
  assert.deepEqual(R.peakTeamIssues([S[0], S[1], S[2], S[3]], r), [], '兩個限二池各帶 2 隻合法');
  assert.ok(R.peakTeamIssues([S[0], S[1], S[2], S[3], S[4]], r).some(t => t.includes('限二 A 3／2')), '限二 A 超量');
  assert.equal(R.canAddToPeakTeam([S[2], S[3]], S[4], r), true, 'S[4] 在限二 A，可加入');
  assert.equal(R.canAddToPeakTeam([S[0], S[1]], S[4], r), false);
  const usage = R.poolUsage([S[0], S[2], S[3]], r).map(u => `${u.group.name}:${u.count}/${u.limit}`);
  assert.deepEqual(usage, ['禁止池:0/0', '限二 A:1/2', '限三 A:0/3', '限二 B:2/2']);
  assert.equal(R.poolBadge(S[2], r)?.text, '限2B'); assert.equal(R.poolBadge(A[0], r)?.text, '限3');
  const moved = R.movePoolGroup(r, g2.id, -1);
  assert.deepEqual(R.poolGroups(moved).map(g => g.id), ['banned', 'limit2', g2.id, 'limit3']);
  assert.equal(R.renamePoolGroup(moved, g2.id, '天梯限二').pools!.find(g => g.id === g2.id)!.name, '天梯限二');
  const removed = R.removePoolGroup(r, g2.id);
  assert.equal(R.poolGroupOf(S[2], removed), null, '刪除池子：成員改為不限');
  // 對手送來：重複禁止池、壞 id 剔除；成員只認存在的池
  const clean = R.sanitizeRuleSet({ ...r, pools: [...r.pools!, { id: 'banned-x', kind: 'banned', name: '二號禁止' }, { id: 'x y', kind: 'limit2', name: 'bad' }], pool: { ...r.pool, z: 'nope' } });
  assert.deepEqual(clean.pools!.map(g => g.id), r.pools!.map(g => g.id)); assert.equal(clean.pool.z, undefined); assert.equal(clean.pool[S[2].id], g2.id);
  assert.deepEqual(R.sanitizeRuleSet({ ...comp, pools: [] }).pools, [], '全部刪除＝沒有池子');
  assert.deepEqual(R.peakTeamIssues([S[0], S[1], S[2]], { ...comp, pools: [] }), []);
}
console.log('巔峰規則組通過');
// 大師：競技點只看出戰陣容；預算可調；專家不重複
{
  const master = R.withPreset(R.DEFAULT_RULESET, 'master');
  assert.equal(master.usePoints, true); assert.equal(master.budget, 90);
  assert.deepEqual(R.peakTeamIssues([S[0], S[1], S[2], S[3]], master), [], '候選背包不算點數');
  assert.deepEqual(R.peakPickIssues([S[0], S[1], S[2], A[0], B[0], B[1]], master), ['競技點 145／90'], '依命運之輪等級：S35 A20 B10');
  assert.deepEqual(R.peakPickIssues([S[0], A[0], B[0], B[1], B[2]], master), [], '35+20+10+10+10＝85');
  assert.deepEqual(R.peakPickIssues([S[0], S[1], S[2]], { ...master, points: { [S[0].id]: 5 } }), [], '逐隻調整點數');
  const wild2 = R.withPreset(master, 'wild'); assert.equal(wild2.usePoints, undefined, '切回狂野取消點數');
  assert.equal(R.sanitizeRuleSet({ preset: 'master', budget: 999 }).budget, 90, '預算超範圍回預設');
  const expert = R.withPreset(master, 'expert');
  assert.equal(expert.unique, true); assert.equal(expert.usePoints, true); assert.equal(expert.budget, 100, '專家預設 100');
  assert.deepEqual(R.poolLimits(expert), { min: 20, max: 30 }); assert.deepEqual(R.poolLimits(master), { min: 6, max: 30 }); assert.equal(R.poolLimits(wild2), undefined);
}
