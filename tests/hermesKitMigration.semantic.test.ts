import assert from 'node:assert/strict';
import { validateKit } from '../src/effects/kitValidation';
import { HERMES_SEED } from '../src/data/hermes';
import source from '../src/data/hermesSource.json';
import {
  HERMES_SOUL_KIT, HERMES_SKILL_KITS, HERMES_KITS, HERMES_NEEDS_NEW_BLOCKS,
} from '../src/data/hermesKits';

let checks = 0;
const check = (name: string, fn: () => void) => { fn(); checks++; console.log(`✓ ${name}`); };

check('hermesKits 存在且結構完整（魂印＋五招＋兩第五）', () => {
  assert.ok(HERMES_SOUL_KIT.length > 0);
  validateKit(HERMES_SOUL_KIT);
  assert.equal(Object.keys(HERMES_SKILL_KITS).length, 6);
  for (const [name, kit] of Object.entries(HERMES_SKILL_KITS)) {
    assert.ok(kit.length > 0, `${name} kit 非空`);
    validateKit(kit);
  }
  assert.equal(HERMES_KITS.length, 7);
  for (const d of HERMES_KITS) { assert.deepEqual(d.elfIds, ['5059']); validateKit(d.kit); }
});

check('effectMode 純 kit（2026-12-10 徹底 kit 化）：handler 已停用，kit 掛在魂印與六招', () => {
  assert.equal(HERMES_SEED.soulMark.effectMode, 'kit');
  assert.equal(HERMES_SEED.soulMark.kit, HERMES_SOUL_KIT);
  for (const skill of HERMES_SEED.skillPool!) {
    assert.equal(skill.effectMode, 'kit', `${skill.name} 已切 kit（不得回歸 registry 雙軌）`);
    assert.equal(skill.kit, HERMES_SKILL_KITS[skill.name], `${skill.name} 已掛 kit`);
  }
});

check('每條 clause.raw 逐字存在於 hermesSource 原文（無近似改寫）', () => {
  const allText = `${source.soul}\n${Object.values(source.skills).join('\n')}`;
  const entries = [...HERMES_SOUL_KIT, ...Object.values(HERMES_SKILL_KITS).flat()];
  for (const e of entries) {
    const raw = e.params?.clause?.raw ?? e.customText;
    assert.equal(typeof raw, 'string', `${e.codeId} 需有逐字原文`);
    assert.ok(allText.includes(raw!), `原文缺句：${raw}`);
  }
});

check('描述原文未流失、NEEDS_NEW_BLOCKS 登记已知缺口', () => {
  assert.equal(HERMES_SEED.soulMark.description, source.soul);
  for (const skill of HERMES_SEED.skillPool!) assert.equal(skill.description, source.skills[skill.name]);
  assert.ok(HERMES_NEEDS_NEW_BLOCKS.length >= 5);
  for (const keyword of ['pp_changed', '二維', '分攤', '重生']) {
    assert.ok(HERMES_NEEDS_NEW_BLOCKS.some(s => s.includes(keyword)), `登记 ${keyword}`);
  }
});

console.log(`赫爾墨斯雙軌 Kit 遷移：${checks} 項通過`);
