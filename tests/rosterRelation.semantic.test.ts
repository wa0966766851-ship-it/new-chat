// roster_relation condition（Q-115）語義驗收：relation×state 全組合、死亡優先、side、neg。
import assert from 'node:assert/strict';
import { opCode } from '../src/data/opCatalog';
import { sequenceIssue } from '../src/effects/sequenceContract';
import { evalCond } from '../src/blocks/runtime';

assert.equal(opCode('roster_relation', 'condition'), 'Q-115');
// 合約合法
for (const relation of ['active', 'adjacent', 'separated', 'first', 'last'])
  for (const state of ['alive', 'dead', 'any'])
    assert.equal(sequenceIssue({ raw: '位置', trig: 'use', parsed: true,
      cond: [{ c: 'roster_relation', p: { relation, state, side: 'self' } }],
      body: [{ acts: [{ op: 'noop', p: {} }] }] } as any), null, `${relation}/${state} 需合約合法`);
assert.ok(sequenceIssue({ raw: '位置', trig: 'use', parsed: true,
  cond: [{ c: 'roster_relation', p: { relation: 'bad', state: 'alive', side: 'self' } }],
  body: [{ acts: [{ op: 'noop', p: {} }] }] } as any), '非法 relation 需被擋');

function makeCtx(team: any, activeId = 'a') {
  return {
    actor: 'p1', targetSide: 'p2',
    activeP1: team.find((e: any) => e.id === activeId) || team[0],
    activeP2: { id: 'x', battleId: 'x', currentHp: 100, maxHp: 100 },
    getFullTeam: (side: string) => (side === 'p1' ? team : [{ id: 'x', battleId: 'x', currentHp: 100, maxHp: 100, isVanished: false, isExtra: false }]),
  } as any;
}
const mk = (id: string, hp: number) => ({ id, battleId: id, currentHp: hp, maxHp: 100, isVanished: false, isExtra: false });
const st: any = {};
const team = [mk('a', 100), mk('b', 100), mk('c', 0), mk('d', 100), mk('e', 100)];
const ctx = makeCtx(team);
// adjacent：a 的相鄰是 b(alive) 與 e(alive)
assert.equal(evalCond(ctx, { c: 'roster_relation', p: { relation: 'adjacent', state: 'alive', side: 'self' } } as any, st), true);
assert.equal(evalCond(ctx, { c: 'roster_relation', p: { relation: 'adjacent', state: 'dead', side: 'self' } } as any, st), false, 'a 相鄰無死亡');
// separated：a 的隔位是 c(dead) 與 d(alive)
assert.equal(evalCond(ctx, { c: 'roster_relation', p: { relation: 'separated', state: 'dead', side: 'self' } } as any, st), true, '隔位 c 死亡');
// first / last
assert.equal(evalCond(ctx, { c: 'roster_relation', p: { relation: 'first', state: 'alive', side: 'self' } } as any, st), true);
assert.equal(evalCond(ctx, { c: 'roster_relation', p: { relation: 'last', state: 'alive', side: 'self' } } as any, st), true);
// neg
assert.equal(evalCond(ctx, { c: 'roster_relation', p: { relation: 'adjacent', state: 'dead', side: 'self', neg: true } } as any, st), true);
// side=opp：對手在場 x 存活
assert.equal(evalCond(ctx, { c: 'roster_relation', p: { relation: 'active', state: 'alive', side: 'opp' } } as any, st), true);

console.log('roster_relation 驗收：代號/合約/relation×state/死亡/neg/side，全數通過');
