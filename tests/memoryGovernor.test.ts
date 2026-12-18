import test from 'node:test';
import assert from 'node:assert/strict';
import { registerPurger, purgeMemory, memoryGovernorStats } from '../src/utils/memoryGovernor';

test('回收會呼叫所有已註冊的快取並累計釋放量；單一快取出錯不影響其他', () => {
  const seen: string[] = [];
  const off1 = registerPurger('t-a', level => { seen.push('a:' + level); return 2048; });
  const off2 = registerPurger('t-b', () => { throw Error('boom'); });
  const off3 = registerPurger('t-c', level => { seen.push('c:' + level); });
  const before = memoryGovernorStats();
  const warn = console.warn; console.warn = () => {};
  try { assert.equal(purgeMemory('background', '測試'), 2048); } finally { console.warn = warn; }
  assert.deepEqual(seen, ['a:background', 'c:background']);
  const after = memoryGovernorStats();
  assert.equal(after.purges, before.purges + 1);
  assert.equal(after.lastReason, '測試');
  off1(); off2(); off3();
  assert.ok(!memoryGovernorStats().purgers.includes('t-a'));
});
