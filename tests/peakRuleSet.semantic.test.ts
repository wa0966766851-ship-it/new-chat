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
// 2026-12-06 固定 ABC 池：禁止池 1 個＋限二 ABC＋限三 ABC，各自計數；批次移入；分享碼；舊版自建池 id 對應
{
  assert.deepEqual(R.poolGroups(comp).map(g => g.id), ['banned', 'limit2', 'limit2-b', 'limit2-c', 'limit3', 'limit3-b', 'limit3-c']);
  let r = R.setElvesPool(comp, [S[2], S[3]], 'limit2-b');
  assert.deepEqual(R.peakTeamIssues([S[0], S[1], S[2], S[3]], r), [], '限二 A、B 各帶 2 隻合法');
  assert.ok(R.peakTeamIssues([S[0], S[1], S[2], S[3], S[4]], r).some(t => t.includes('限二 A 3／2')), '限二 A 超量');
  assert.equal(R.canAddToPeakTeam([S[2], S[3]], S[4], r), true);
  assert.equal(R.canAddToPeakTeam([S[0], S[1]], S[4], r), false);
  const usage = R.poolUsage([S[0], S[2], S[3]], r).filter(u => u.count).map(u => `${u.group.name}:${u.count}/${u.limit}`);
  assert.deepEqual(usage, ['限二 A:1/2', '限二 B:2/2']);
  assert.equal(R.poolBadge(S[2], r)?.text, '限2B'); assert.equal(R.poolBadge(A[0], r)?.text, '限3A'); assert.equal(R.poolBadge(S[0], { ...r, pool: { [S[0].id]: 'banned' } })?.text, '禁');
  // 移回預設池＝刪除覆寫
  assert.equal(R.setElvesPool(r, [S[2], S[3]], 'limit2').pool[S[2].id], undefined);
  // 舊版（v2）自建池 id → 固定 B／C 池
  const legacy = { ...comp, pool: { [S[2].id]: 'limit2-0', [A[0].id]: 'limit3-1' } };
  assert.equal(R.poolGroupOf(S[2], legacy)?.id, 'limit2-b'); assert.equal(R.poolGroupOf(A[0], legacy)?.id, 'limit3-c');
  assert.equal(R.sanitizeRuleSet(legacy).pool[S[2].id], 'limit2-0', '清理時保留舊 id，讀取時對應');
  // 競技點批次設定：等於預設刪除、超範圍夾住
  let p = R.setElvesPoints(comp, [S[0], B[0]], 6);
  assert.deepEqual(p.points, { [S[0].id]: 6, [B[0].id]: 6 });
  assert.equal(R.setElvesPoints(p, [S[0]], 35).points![S[0].id], undefined);
  assert.equal(R.setElvesPoints(comp, [B[0]], 999).points![B[0].id], 100);
  // 分享碼往返；壞碼回 null；對手塞的壞欄位被清掉
  r = { ...R.setElvesPoints(r, [A[0]], 6), pools: [{ id: 'limit2-b', kind: 'limit2' as const, name: '天梯 B' }] };
  const code = R.encodePoolCode(r); assert.ok(code.startsWith('SPOOL1:'));
  const back = R.decodePoolCode(code, comp)!;
  assert.deepEqual([back.pool, back.points, R.poolGroups(back).find(g => g.id === 'limit2-b')!.name], [r.pool, r.points, '天梯 B']);
  assert.equal(R.decodePoolCode('SPOOL1:@@@', comp), null); assert.equal(R.decodePoolCode('hello', comp), null);
  const evil = 'SPOOL1:' + btoa(JSON.stringify({ pool: { 'x y': 'banned', ok: 'nope', [S[0].id]: 'banned' }, points: { [S[1].id]: -5 } }));
  const ev = R.decodePoolCode(evil, comp)!; assert.deepEqual(ev.pool, { [S[0].id]: 'banned' }); assert.equal(ev.points, undefined);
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
// 2026-12-12 預設拆池：最強 3 隻 S 禁止；其餘 S 三等分限二 ABC；A 三等分限三 ABC；B/C 不限；保留手動指定
{
  const comp = R.withPreset(R.DEFAULT_RULESET, 'competitive');
  const split = R.splitPools(comp, DEFAULT_ELVES);
  assert.equal(split.split, true);
  const count = (id: string) => DEFAULT_ELVES.filter(e => R.poolGroupOf(e, split)?.id === id).length;
  assert.equal(count('banned'), Math.min(R.BANNED_DEFAULT, S.length));
  for (const id of ['limit2', 'limit2-b', 'limit2-c', 'limit3', 'limit3-b', 'limit3-c']) assert.ok(count(id) > 0, `${id} 有成員`);
  assert.ok(Math.abs(count('limit2') - count('limit2-c')) <= 1, '三等分');
  assert.ok(B.every(e => R.poolGroupOf(e, split) === null), 'B 級不限');
  const manual = R.splitPools({ ...comp, pool: { [S[0].id]: 'free' } }, DEFAULT_ELVES);
  assert.equal(R.poolGroupOf(S[0], manual), null, '保留手動指定');
  assert.equal(R.sanitizeRuleSet(split).split, true);
}
console.log('預設拆池通過');

// 2026-12-12 隨機部署：限制池上限、不重複、競技點（出戰位）都不會被隨機結果打破
{
  let seed = 1; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const comp = R.splitPools(R.withPreset(R.DEFAULT_RULESET, 'competitive'), DEFAULT_ELVES);
  const master = { ...comp, usePoints: true, budget: 90, preset: 'master' as const };
  for (let i = 0; i < 300; i++) {
    const team = R.randomPeakTeam(DEFAULT_ELVES, comp, 12, 6, rng);
    assert.equal(team.length, 12, '可用精靈足夠時補滿');
    assert.deepEqual(R.peakTeamIssues(team, comp), [], `限制池不超標：${R.peakTeamIssues(team, comp)}`);
    const m = R.randomPeakTeam(DEFAULT_ELVES, master, 12, 6, rng);
    assert.deepEqual(R.peakTeamIssues(m, master), []);
    assert.deepEqual(R.peakPickIssues(m.slice(0, 6), master), [], `競技點不超標：${R.teamPoints(m.slice(0, 6), master)}`);
  }
  const tight = { ...master, budget: 20 };
  const t = R.randomPeakTeam(DEFAULT_ELVES, tight, 12, 6, rng);
  assert.ok(R.teamPoints(t.slice(0, 6), tight) <= 20, '低預算也守住');
  assert.equal(R.randomPeakTeam(DEFAULT_ELVES.slice(0, 3), undefined, 12, 6, rng).length, 12, '無規則時照舊可重複補滿');
}
console.log('隨機部署遵守規則通過');

{
  const sample = DEFAULT_ELVES.slice(0, 4).map((e,i)=>({...e,id:String(i)}));
  const rules = {...R.DEFAULT_RULESET, unique:true, usePool:false, usePoints:true, budget:6, points:{0:4,1:2,2:2,3:2}};
  const team=R.randomPeakTeam(sample,rules,4,3,()=>0.99);
  assert.equal(team.length,4);
  assert.equal(R.teamPoints(team.slice(0,3),rules),6);
  assert.equal(R.randomPeakTeam(sample.slice(0,1),{...rules,unique:false,usePoints:false},20,6).length,20);
  assert.equal(R.randomPeakTeam(sample,{...rules,budget:3},4,3).length,1);
}
import { backpackRandomizers } from '../src/components/backpackRandomize';

{
  const elves = DEFAULT_ELVES.slice(0, 24).map((elf,i) => ({ ...elf, id: String(i) }));
  type Unit = import('../src/types').Elf & { battleId: string };
  let serial = 0;
  for (const format of ['peak_3v3','peak_6v6','normal_6v6','solo_1v1'] as const) {
    const peak = format.startsWith('peak');
    const active = format === 'peak_3v3' ? 3 : 6;
    const rules = { ...R.DEFAULT_RULESET, preset: 'expert' as const, unique: true, usePool: false,
      usePoints: true, budget: active * 2, points: Object.fromEntries(elves.map(e => [e.id,2])) };
    const teams: Unit[][] = [[],[]];
    const starters = ['',''];
    const writer = (i: number) => ({
      team: (team: Unit[]) => { teams[i] = team; },
      starter: (id: string) => { starters[i] = id; },
    });
    const actions = backpackRandomizers(peak ? elves : elves.slice(0,1), format, rules, 6,
      elf => ({...elf, battleId: String(++serial)}), writer(0), writer(1));
    actions.handleRandomizeP1();
    assert.equal(teams[1].length,0);
    const first = teams[0];
    actions.handleRandomizeAI();
    assert.equal(teams[0],first);
    teams.forEach((team,i) => {
      assert.equal(team.length,peak ? 20 : 12,format);
      assert.equal(starters[i],team[0].battleId);
      if (peak) {
        assert.deepEqual(R.peakTeamIssues(team,rules),[]);
        assert.equal(R.teamPoints(team.slice(0,active),rules),rules.budget);
      }
    });
  }
}
console.log('P1 / AI randomize and starters passed');
