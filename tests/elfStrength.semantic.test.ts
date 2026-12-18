/** 精靈分級（2026-12-05）：種族值＋機制密度；850 不得留在 A；C／資料預設／使用者裁定不受影響。 */
import assert from 'node:assert/strict';
import { DEFAULT_ELVES } from '../src/data/defaultElves';
import { explainElfDisplayRank } from '../src/utils/elfDisplayRank';
import { evaluateElfStrength } from '../src/utils/elfStrength';
const rank = (n: string) => explainElfDisplayRank(DEFAULT_ELVES.find(e => e.name.includes(n))!);
for (const e of DEFAULT_ELVES) {
  const s = evaluateElfStrength(e), stats = s.stats;
  if (stats >= 850) assert.notEqual(explainElfDisplayRank(e).rank, 'A', `${e.name} 種族值 ${stats} 不得為 A`);
}
assert.equal(rank('悲歌.索比拉特').rank, 'C'); assert.equal(rank('皮特薩拉羅').rank, 'B');
assert.equal(DEFAULT_ELVES.filter(e => e.name.includes('咤克斯')).every(e => explainElfDisplayRank(e).rank === 'S'), true, '咤克斯不調整');
assert.equal(explainElfDisplayRank(DEFAULT_ELVES.find(e => e.id === '707070')!).rank, 'A');
// 機制越密分數越高：同種族值下加上機制文本會升分
const base = { baseStats: { hp: 125, atk: 125, def: 125, spatk: 125, spdef: 125, speed: 125 }, skills: [] as any[] };
const plain = evaluateElfStrength(base as any).score;
const dense = evaluateElfStrength({ ...base, soulMark: { description: '受到致死傷害時保留 1 點體力；免疫異常；登場消除對手能力提升；先制+1；額外行動 1 次' } } as any).score;
assert.ok(dense > plain + 15, `${plain} → ${dense}`);
const counts = { S: 0, A: 0, B: 0, C: 0 } as Record<string, number>;
for (const e of DEFAULT_ELVES) counts[explainElfDisplayRank(e).rank]++;
assert.ok(counts.S >= 10 && counts.A >= 10 && counts.B >= 5 && counts.C >= 2, JSON.stringify(counts));
console.log('精靈分級：', JSON.stringify(counts));
