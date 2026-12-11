// 致死重生回收 fatal_rebirth_recycle（X-173）語義驗收：
// 1) 代號與合約；2) 消耗雙方第五 PP；3) 重置自身 HP/PP；
// 4) 標記 rebirth（不開 hold 窗口）；5) 傷害鏈尾註冊驅逐。
import assert from 'node:assert/strict';
import { opCode } from '../src/data/opCatalog';
import { astralOperations } from '../src/effects/astralOperations';
import { astralActionIssue } from '../src/effects/astralContract';
import { kitEntryIssue } from '../src/effects/effectConnection';
import { resolveFatalResist } from '../src/battle/fatalHold';

assert.equal(opCode('fatal_rebirth_recycle', 'action'), 'X-173');
assert.equal(astralActionIssue('fatal_rebirth_recycle', { resetHpRatio: 1, restorePp: true, consumeFifth: true, expelSelf: true, expelOpp: true }, 'fatal', false), null);
assert.ok(astralActionIssue('fatal_rebirth_recycle', { resetHpRatio: 2 }, 'fatal', false), '重生比例需 0~1');
assert.ok(astralActionIssue('fatal_rebirth_recycle', { resetHpRatio: 1 }, 'use', true), '印記內不可執行');
const kitEntry: any = { codeId: 'effect_sequence', node: 'self_fatal', source: 'soulmark', role: 'innate', order: 0,
  customText: '重生', params: { clause: { raw: '重生', trig: 'fatal', parsed: true,
    body: [{ acts: [{ op: 'fatal_rebirth_recycle', p: { resetHpRatio: 1, expelSelf: true, expelOpp: true } }] }] } } };
assert.equal(kitEntryIssue(kitEntry), null, 'Kit 引用需通過合約');

const fifth = (pp: number) => ({ name: '第五技能', isFifthSkill: true, pp, maxPp: 5 });
const p1 = { id: 'a', battleId: 'a', name: 'A', maxHp: 1000, currentHp: 0, skills: [fifth(5), { name: '普通', pp: 3, maxPp: 10 }] };
const p2 = { id: 'b', battleId: 'b', name: 'B', maxHp: 800, currentHp: 500, skills: [fifth(4), { name: '普通', pp: 2, maxPp: 10 }] };
const team1 = [p1], team2 = [p2];
const updates: any[] = [];
const chained: any[] = [];
const ctx: any = {
  actor: 'p1', targetSide: 'p2', self: p1, activeP1: p1, activeP2: p2, roundNumber: 2,
  getFullTeam: (side: string) => (side === 'p1' ? team1 : team2),
  getMarks: () => [],
  getPlayerState: () => undefined, setPlayerState: () => {},
  updateAnyElf: (side: string, id: string, patch: any) => {
    updates.push({ side, id, patch });
    const target = (side === 'p1' ? team1 : team2).find((e: any) => e.id === id);
    if (target) Object.assign(target, patch);
  },
  addLog: () => {},
  afterDamageChain: (fn: any) => chained.push(fn),
};
const ops = astralOperations({ liveElf: (c: any, side: string) => (side === 'p1' ? c.activeP1 : c.activeP2), run: () => {} });
const st: any = { last: false, lastAmount: 0 };

// resolveFatalResist 包住 op，讓 reportFatalResult 標記 rebirth（不開 hold 窗口）。
const survived = resolveFatalResist(ctx, 'p1', p1, 0, 2,
  () => ops.fatal_rebirth_recycle(ctx, { resetHpRatio: 1, restorePp: true, consumeFifth: true, expelSelf: true, expelOpp: true }, st),
  () => p1);
assert.equal(survived, true);
// handler 語意：先消耗雙方第五 PP，再 restorePp 重置自身全部 PP（含第五，故最終為滿）。
// 對手不被 restorePp 影響，第五 PP 應保持 0。
assert.equal(p2.skills[0].pp, 0, '對手第五 PP 消耗且未恢復');
assert.equal(p1.skills[0].pp, 5, '自身第五 PP 消耗後由 restorePp 重置為滿');
assert.equal(p1.skills[1].pp, 10, '自身一般技能 PP 恢復至滿');
assert.ok(updates.some(u => u.patch?.skills?.some?.((s: any) => s.isFifthSkill && s.pp === 0)), '曾消耗第五 PP（中間補丁）');
assert.ok(updates.some(u => u.id === 'a' && u.patch.currentHp === 1000), '自身 HP 重置為 maxHp');
assert.equal(st.last, true);
assert.equal(chained.length, 1, '註冊傷害鏈尾驅逐');
assert.equal((p1 as any).fatalHold, undefined, '重生不開致死保留窗口');

// 鏈尾驅逐：仍站著原本精靈才驱逐（handler 語意）。
const settled: any = { activeP1: p1, activeP2: p2, expel: (side: string) => updates.push({ side, id: 'expel', patch: {} }) };
chained[0](settled);
assert.ok(updates.some(u => u.id === 'expel' && u.side === 'p1'), '鏈尾驅逐我方');
assert.ok(updates.some(u => u.id === 'expel' && u.side === 'p2'), '鏈尾驅逐對手');

console.log('fatal_rebirth_recycle 驗收：代號/合約/第五PP/HP重置/rebirth標記/鏈尾驅逐，全數通過');
