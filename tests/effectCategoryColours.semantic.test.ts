import assert from 'node:assert/strict';
import { effectChipClasses, describeEffectMeta, buildEffectViewModels } from '../src/battle/effectViewModel';
const mark = buildEffectViewModels([{ id: 'test-shield-mark', name: '護盾印記', displayChar: '盾', count: 3,
  description: '印記機制', source: '測試', polarity: 'positive' }])[0];
assert.match(effectChipClasses(mark), /violet/);
assert.match(describeEffectMeta(mark), /不代表護盾或護罩容量/);
assert.match(effectChipClasses({ category: 'protection', polarity: 'positive' }), /teal/);
assert.notEqual(effectChipClasses(mark), effectChipClasses({ category: 'protection', polarity: 'positive' }));
assert.match(effectChipClasses({ category: 'mark', polarity: 'negative' }), /fuchsia/);
console.log('印記與真正護盾／護罩容量配色、分類提示分離通過');
