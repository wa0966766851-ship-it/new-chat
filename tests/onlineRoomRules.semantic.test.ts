/** 連線房間規則：房主送巔峰規則組，訊息格式受限；加入者以清理後的規則驗證雙方隊伍。 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validRoomMessage } from '../src/online/protocol';
import { sanitizeRuleSet } from '../src/battle/peakRuleSet';
assert.equal(validRoomMessage({ kind: 'room-rules', rules: { preset: 'competitive', pool: {} } }), true);
assert.equal(validRoomMessage({ kind: 'room-rules', rules: [] }), false);
assert.equal(validRoomMessage({ kind: 'room-rules', rules: { pool: 'x'.repeat(20_000) } }), false);
assert.equal(validRoomMessage({ kind: 'room-rules', rules: {}, extra: 1 }), false);
assert.deepEqual(sanitizeRuleSet({ preset: 'custom', unique: 'yes', usePool: true, pool: { '<script>': 'banned' } }), { preset: 'custom', unique: false, usePool: true, pool: {} });
const room = readFileSync('src/online/PeerRoom.tsx', 'utf8');
assert.match(room, /seat==='host'\)\{const own=readPeakRuleSet\(\)/, '房主連線後送出自己的規則');
assert.match(room, /seat==='guest'\)setRoomRules\(sanitizeRuleSet/, '只有加入者採用對手送來的規則');
assert.match(room, /對手隊伍不符合房間規則/); assert.match(room, /隊伍不符合房間規則/);
console.log('連線房間規則通過');
