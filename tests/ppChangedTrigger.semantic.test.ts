// pp_changed trigger（B1）語義驗收：
// 1) op X-176 代號/合約/條目；2) connectedEventNodes 對 PP_CHANGED removed>0 派發 pp_changed，
//    回復(removed=0) 不派發；3) H2 魂印條目已接 pp_changed node。
import assert from 'node:assert/strict';
import { opCode } from '../src/data/opCatalog';
import { sequenceIssue } from '../src/effects/sequenceContract';
import { HERMES_SOUL_KIT } from '../src/data/hermesKits';

assert.equal(opCode('pp_restore_from_event', 'action'), 'X-176');
assert.equal(sequenceIssue({ raw: 'PP回響', trig: 'pp_changed', parsed: true, body: [{ acts: [{ op: 'pp_restore_from_event', p: { side: 'self', fromSlots: true } }] }] } as any), null, '合約需過');

// connectedEventNodes：用 vite ssr 取 EffectTiming
const { createHarness } = await import('./helpers/migrationHarness');
const h = await createHarness();
try {
  const { connectedEventNodes } = await h.server.ssrLoadModule('/src/effects/connectedEffects.ts');
  const { EffectTiming: T } = await h.server.ssrLoadModule('/src/effects/types.ts');
  const withRemove = connectedEventNodes(T.PP_CHANGED, { removed: 2, consumedSlots: [0], sourceSide: 'p2' }, false);
  assert.ok(withRemove.includes('pp_changed'), 'PP 實際減少須派發 pp_changed');
  const noRemove = connectedEventNodes(T.PP_CHANGED, { removed: 0, sourceSide: 'p2' }, false);
  assert.ok(!noRemove.includes('pp_changed'), '回復(removed=0)不得派發 pp_changed');
  const consume = connectedEventNodes(T.PP_CHANGED, { removed: 1, reason: 'normal_cost', consumedSlots: [1], sourceSide: 'p1' }, false);
  assert.ok(consume.includes('pp_consumed') && consume.includes('pp_changed'), '消耗同時派發 pp_consumed 與 pp_changed');

  const h2 = HERMES_SOUL_KIT.filter((e: any) => JSON.stringify(e).includes('pp_restore_from_event'));
  assert.equal(h2.length, 1, 'H2 魂印條目接 pp_restore_from_event');
  assert.equal(h2[0].node, 'pp_changed', 'H2 條目 node=pp_changed');
  console.log('pp_changed 驗收：代號/合約/事件派發/回復不觸發/消耗並發/H2接入，全數通過');
} finally { await h.close(); }
process.exit(0);
