/**
 * 本系加成（STAB）與雙屬性規則（2026-12-04）。
 *
 * 使用者規則：
 *  1. A 屬性精靈用 A 技能 → 有加成（1.5）；用 B 技能 → 無加成。
 *  2. A.B 雙屬性精靈用 A／B／A.B 技能 → 都有加成。
 *  3. A.B 雙屬性精靈用 A.C／B.C／C 技能 → 都無加成。
 *
 * 官方（寶可夢／賽爾號）一致規則：技能任一屬性命中自身任一屬性即 1.5 倍，
 * 不因技能還帶其他屬性而稀釋、也不雙重疊加。專案 damageCalculator.ts 的
 * `splitT(skill.type).some(t => actorTypes.includes(t))` 即此規則。
 */
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent' });
try {
  const { calculateDamage } = await server.ssrLoadModule('/src/utils/damageCalculator.ts');
  const elf = (type: string) => ({ id: 'S', name: 'S', type, level: 100,
    baseStats: { hp: 300, atk: 200, def: 200, spatk: 200, spdef: 200, speed: 100 },
    calculatedStats: { hp: 300, atk: 200, def: 200, spatk: 200, spdef: 200, speed: 100 } });
  const foe = elf('普通');
  const skill = (type: string) => ({ name: '測試', type, category: '特殊' as const, power: 100, accuracy: 100, pp: 10 });
  const dmg = (actor: any, skillType: string) => calculateDamage(actor, foe, skill(skillType), 'p1',
    undefined, undefined, 1, false, undefined, undefined, undefined, undefined, undefined, undefined, 0.5).damage;

  const single = elf('火');
  const dual = elf('火.超能');
  const values = {
    aOnA: dmg(single, '火'),
    aOnB: dmg(single, '水'),
    dualOnA: dmg(dual, '火'),
    dualOnB: dmg(dual, '超能'),
    dualOnAB: dmg(dual, '火.超能'),
    dualOnAC: dmg(dual, '火.水'),
    dualOnBC: dmg(dual, '超能.水'),
    dualOnC: dmg(dual, '水'),
  };
  console.log(JSON.stringify(values));

  // 單屬性：A 有 STAB，B 無；用普通對手排除克制干擾。
  assert.ok(values.aOnA > values.aOnB, 'A 用 A 有本系加成、用 B 沒有');
  // 雙屬性：A／B／A.B 都有加成且彼此一致（都只有一個 1.5，不疊加）。
  assert.equal(values.dualOnA, values.dualOnAB, 'A.B 用 A 與用 A.B 同為一次 1.5');
  assert.equal(values.dualOnB, values.dualOnAB, 'A.B 用 B 與用 A.B 同為一次 1.5');
  assert.equal(values.dualOnA, values.dualOnB, 'A 與 B 都算本系，加成相同');
  // 雙屬性：A.C／B.C／C 都不含自身任一屬性 → 無加成。
  assert.equal(values.dualOnAC, values.dualOnC, 'A.C 不含 B，與 C 同為無加成');
  assert.equal(values.dualOnBC, values.dualOnC, 'B.C 不含 A，與 C 同為無加成');
  assert.ok(values.dualOnA > values.dualOnC, '有本系明顯高於無本系');
  console.log('本系加成：單屬性 A/B、雙屬性 A/B/A.B 與 A.C/B.C/C 四種情境通過');
} finally { await server.close(); }
