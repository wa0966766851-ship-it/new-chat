import assert from 'node:assert/strict';
import { matchesOpQuery, operationSearchTerms } from '../src/utils/opSearch';
for (const query of ['物理 減傷', '特殊 所受傷害', '令對方造成的傷害', '非真實 傷害降低']) {
  assert.ok(matchesOpQuery(operationSearchTerms('dmg_mod_turns'), query), query);
}
assert.ok(matchesOpQuery(operationSearchTerms('clear_turn'), '清除 負面'));
assert.ok(matchesOpQuery(operationSearchTerms('heal'), '回復 生命值'));
assert.ok(matchesOpQuery('D-123 dmg_mod_turns', 'ｄ－１２３'));
assert.ok(!matchesOpQuery(operationSearchTerms('heal'), '真實傷害'));
console.log('積木搜尋：官方同義詞、多關鍵字、傷害範圍與全形代號通過');
