import assert from 'node:assert/strict';
import { classifyDamageText } from '../scripts/lib/damageClassification';

for (const [text, kinds] of [
  ['造成的傷害不少於200', ['攻擊']],
  ['受到物理攻擊的技能傷害減半', ['物理']],
  ['受到特殊攻擊傷害降低50%', ['特殊']],
  ['固定傷害與百分比傷害降低30%', ['固定', '百分比']],
  ['非真實傷害提升30%', ['非真實']],
  ['真實傷害200點', ['真實']],
  ['受到的傷害降低50%', ['技能']],
  ['所受傷害減半', ['技能']],
  ['使用特殊攻擊時先制+1', []],
] as const) assert.deepEqual(classifyDamageText(text).damageKinds, [...kinds], text);
assert.equal(classifyDamageText('受到的傷害降低50%').damageKindInferred, true);
assert.equal(classifyDamageText('受到固定傷害降低50%').damageKindInferred, false);
assert.equal(classifyDamageText('附加200點傷害').damageNeedsReview, true, '未明示不能猜成真實或固定');
assert.equal(classifyDamageText('固定傷害200點').damageNeedsReview, false);
console.log('官方傷害分類：明示範圍、物特判定、推定來源與歧義保留通過');
