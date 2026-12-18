// 通用二維計數 tagged_count_snapshot（S-073）語義驗收：
// 1) 代號與合約；2) status 來源逐精靈計數寫扁平鍵；3) mark 來源；
// 4) keyBy:'tag' 聚合；5) setRound 戳記；6) 既有 c('player_state') 能讀取。
import assert from 'node:assert/strict';
import { opCode } from '../src/data/opCatalog';
import { STATUS_PAIR_FIELDS, statusPairIssue, statusPairOperations } from '../src/blocks/ops/statusAndPairedMarks';
import { kitEntryIssue } from '../src/effects/effectConnection';

// ── (1) 代號與合約 ────────────────────────────────────────────────────
assert.equal(opCode('tagged_count_snapshot', 'action'), 'S-073');
assert.ok(STATUS_PAIR_FIELDS.tagged_count_snapshot, '白名單需含 tagged_count_snapshot');
assert.equal(statusPairIssue('tagged_count_snapshot', { side: 'self', source: 'status', tag: '睡眠', setKey: 'cnt' }, 'use'), null);
assert.ok(statusPairIssue('tagged_count_snapshot', { side: 'bad', source: 'status', tag: '睡眠', setKey: 'cnt' }, 'use'), '非法陣營需被擋');
assert.ok(statusPairIssue('tagged_count_snapshot', { side: 'self', source: 'x', tag: '睡眠', setKey: 'cnt' }, 'use'), '非法來源需被擋');
assert.ok(statusPairIssue('tagged_count_snapshot', { side: 'self', source: 'status', tag: '', setKey: 'cnt' }, 'use'), '空標籤需被擋');
const kitEntry: any = { codeId: 'effect_sequence', node: 'on_skill_use', source: 'skill', role: 'attached', order: 0,
  customText: '二維計數', params: { clause: { raw: '二維計數', trig: 'use', parsed: true,
    body: [{ acts: [{ op: 'tagged_count_snapshot', p: { side: 'self', source: 'status', tag: '睡眠', setKey: 'cnt' } }] }] } } };
assert.equal(kitEntryIssue(kitEntry), null, 'Kit 引用需通過完整合約');

// ── stub ctx ───────────────────────────────────────────────────────────
function makeCtx(elfStatuses: Record<string, Record<string, number>>, marks: any[] = []) {
  const players: Record<string, any> = {};
  const team = Object.entries(elfStatuses).map(([bid, stt], i) => ({ id: bid, battleId: bid, isVanished: false, isExtra: false, idx: i, stt }));
  return {
    actor: 'p1', targetSide: 'p2', roundNumber: 3,
    getFullTeam: (side: string) => (side === 'p1' ? team : []),
    getStatuses: (elf: any) => elf.stt,
    getMarks: () => marks,
    getPlayerState: (k: string) => players[k],
    setPlayerState: (k: string, v: any) => { players[k] = v; },
    getOpponentState: () => undefined, setOpponentState: () => {},
    _players: players,
  } as any;
}
const ops = statusPairOperations({
  liveElf: (ctx: any, side: string) => ctx.getFullTeam(side)[0],
  runAct: () => true, runStmts: () => {}, addBlockTimer: () => {},
});
const st: any = { lastAmount: 0, last: false };

// ── (2) status 來源逐精靈計數 ─────────────────────────────────────────
{
  const ctx = makeCtx({ a: { 睡眠: 2, 燒傷: 1 }, b: { 睡眠: 0 }, c: { 噩夢: 3 } });
  const ok = ops.tagged_count_snapshot(ctx, { side: 'self', source: 'status', tag: '睡眠', setKey: 'cnt' }, st);
  assert.equal(ok, true);
  assert.equal(ctx._players['cnt:a|睡眠'], 1, '精靈 a 有睡眠');
  assert.equal(ctx._players['cnt:b|睡眠'], 0, '精靈 b 睡眠回合 0 不算');
  assert.equal(ctx._players['cnt:c|睡眠'], 0, '精靈 c 無睡眠');
  assert.equal(st.lastAmount, 1, '總數為 1');
}

// ── (3) mark 來源（ownerBattleId 過濾） ────────────────────────────────
{
  const marks = [
    { id: '神印', count: 3, ownerBattleId: 'a' },
    { id: '神印', count: 1, ownerBattleId: 'b' },
    { id: '別的印記', count: 9, ownerBattleId: 'a' },
  ];
  const ctx = makeCtx({ a: {}, b: {} }, marks);
  ops.tagged_count_snapshot(ctx, { side: 'self', source: 'mark', tag: '神印', setKey: 'seal' }, st);
  assert.equal(ctx._players['seal:a|神印'], 3);
  assert.equal(ctx._players['seal:b|神印'], 1);
  assert.equal(st.lastAmount, 4);
}

// ── (4) keyBy:'tag' 聚合 ──────────────────────────────────────────────
{
  const marks = [{ id: '神印', count: 2, ownerBattleId: 'a' }, { id: '神印', count: 5, ownerBattleId: 'b' }];
  const ctx = makeCtx({ a: {}, b: {} }, marks);
  ops.tagged_count_snapshot(ctx, { side: 'self', source: 'mark', tag: '神印', keyBy: 'tag', setKey: 'agg' }, st);
  assert.equal(ctx._players['agg:tag|神印'], 7, '跨精靈同標籤聚合');
  assert.equal(st.lastAmount, 7);
}

// ── (5) setRound 戳記 ─────────────────────────────────────────────────
{
  const ctx = makeCtx({ a: { 睡眠: 1 } });
  ops.tagged_count_snapshot(ctx, { side: 'self', source: 'status', tag: '睡眠', setKey: 'r', setRound: true }, st);
  assert.equal(ctx._players['r:a|睡眠:round'], 3, '回合戳記需寫入');
}

// ── (6) 既有 player_state 條件可讀 ────────────────────────────────────
{
  const ctx = makeCtx({ a: { 睡眠: 1 }, b: { 睡眠: 1 } });
  ops.tagged_count_snapshot(ctx, { side: 'self', source: 'status', tag: '睡眠', setKey: 'q' }, st);
  assert.equal(ctx._players['q:total'], 2);
  assert.equal(ctx._players['q:a|睡眠'], 1, 'c("player_state",{key:"q:a|睡眠",equals:1}) 可讀此值');
}

console.log('tagged_count_snapshot 二維計數驗收：代號/合約/status/mark/聚合/回合戳記/條件讀取，全數通過');
