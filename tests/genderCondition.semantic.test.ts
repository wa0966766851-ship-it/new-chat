// 通用 gender 條件（Q-112）語義驗收：
// 1) 5060 啟靈元神「真神信仰」的雄性增傷／否則疲憊用 gender 條件精確分支且合約合法；
// 2) evalCond 對雄性／雌性／無性別與 neg 回傳正確；3) QILING_NEEDS 不再登记性別缺口。
import assert from 'node:assert/strict';
import { evalCond } from '../src/blocks/runtime';
import { kitEntryIssue } from '../src/effects/effectConnection';
import { QILING_SKILL_KITS, QILING_NEEDS_NEW_BLOCKS } from '../src/data/qilingKits';
import { opCode } from '../src/data/opCatalog';

// ── (0) opCatalog 索引 ──────────────────────────────────────────────────
assert.equal(opCode('gender', 'condition'), 'Q-112', 'gender 條件須有 Q-112 代號');

// ── (1) Kit 條款精確、合約合法 ─────────────────────────────────────────
const zhen = QILING_SKILL_KITS['真神信仰'] || [];
const gEntries = zhen.filter((e: any) => JSON.stringify(e?.params?.clause?.body || '').includes('"gender"'));
assert.ok(gEntries.length >= 1, '真神信仰須含 gender 條件分支');
for (const e of gEntries) assert.equal(kitEntryIssue(e), null, '性別分支合約須通過');
const gText = JSON.stringify(gEntries);
assert.ok(gText.includes('"male"') === false && gText.includes('"雄性"'), '性別值須用遊戲原文「雄性」');
assert.ok(gText.includes('"neg":true'), '須含「否則（非雄性）」分支');
assert.ok(!QILING_NEEDS_NEW_BLOCKS.some(s => s.includes('性別')), 'NEEDS 不得再登记性別缺口');

// ── (2) evalCond 正確性（stub ctx） ────────────────────────────────────
function ctxWith(gender: string) {
  const elf: any = { id: 'x', battleId: 'x', gender, currentHp: 100, maxHp: 100 };
  return {
    actor: 'p1', targetSide: 'p2',
    activeP1: elf, activeP2: { ...elf, id: 'y', battleId: 'y', gender: '雌性' },
    getStatuses: () => ({}),
  } as any;
}
const st: any = { last: false, lastAmount: 0 };
const male = (neg = false) => ({ c: 'gender', p: { side: 'self', gender: '雄性', neg } } as any);
assert.equal(evalCond(ctxWith('雄性'), male(), st), true, '雄性精靈查雄性應成立');
assert.equal(evalCond(ctxWith('雌性'), male(), st), false, '雌性精靈查雄性應不成立');
assert.equal(evalCond(ctxWith('無性別'), male(), st), false, '無性別查雄性應不成立');
assert.equal(evalCond(ctxWith('雌性'), male(true), st), true, 'neg：雌性查非雄性應成立');
assert.equal(evalCond(ctxWith('雄性'), male(true), st), false, 'neg：雄性查非雄性應不成立');
const oppMale = { c: 'gender', p: { side: 'opp', gender: '雌性' } } as any;
assert.equal(evalCond(ctxWith('雄性'), oppMale, st), true, '查對手性別（activeP2 雌性）應成立');

console.log('gender 條件語義驗收：索引 + Kit 精確分支 + evalCond 六案 + NEEDS 除名，全數通過');
