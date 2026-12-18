/** 強化類異常（2026-12-05）：對承受者有利的異常並列強化類；分類可複數；不利異常不得列入。 */
import assert from 'node:assert/strict';
import { StatusRegistry, STRENGTHENING_STATUSES, isStrengtheningStatus } from '../src/effects/statusRegistry';
for (const n of STRENGTHENING_STATUSES) assert.ok(StatusRegistry[n], `${n} 已登記`);
assert.deepEqual(StatusRegistry['狂暴'].categories, ['AUXILIARY', 'STRENGTHENING'], '分類可複數');
assert.deepEqual(StatusRegistry['超頻'].categories, ['AUXILIARY', 'EVOLUTIONARY', 'STRENGTHENING']);
for (const n of ['烈焰詛咒', '虛弱詛咒', '致命詛咒', '夢囈', '漸凍', '異常抵抗', '燒傷', '麻痺', '冰封']) assert.equal(isStrengtheningStatus(n), false, `${n} 不是強化類`);
assert.ok(Object.keys(StatusRegistry).filter(n => n.startsWith('特性·')).every(isStrengtheningStatus), 'BOSS 特性全部強化類');
console.log('強化類異常通過');
