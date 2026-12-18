/** 場地環境第二版（2026-12-05）：元素組成→屬性親和（雙屬性吃兩邊）、必定觸發的危害、異常轉化、雷暴合併結算。 */
import assert from 'node:assert/strict';
import * as F from '../src/battle/fieldEnvironment';
const P = F.ENVIRONMENT_PRESETS;
// 氫氣與水氣分開：H 只代表氫氣，水氣記在 vapor
assert.equal(F.ELEMENTS.H.name, '氫', 'H 只代表氫氣（H₂）');
assert.deepEqual(F.ELEMENTS.H.types, { 飛行: 1, 火: .6 });
assert.deepEqual(F.VAPOR_AFFINITY, { 水: 1, 飛行: .4 }, '水氣親和常數（不進 ELEMENTS 迭代）');
// 親和：雙屬性 A.B 吃 A 與 B
assert.equal(F.affinity(P.env_volcano, '火.龍'), F.affinity(P.env_volcano, '火') + F.affinity(P.env_volcano, '龍'), '雙屬性親和＝兩者相加');
assert.ok(F.affinity(P.env_volcano, '火.龍') > F.affinity(P.env_volcano, '火'));
// 水氣計入親和：水系與飛行吃 vapor
const dryStorm = { ...P.env_stormsea, vapor: 0 };
assert.ok(F.affinity(P.env_stormsea, '水') > F.affinity(dryStorm, '水'), '水氣讓水系親和上升');
assert.ok(F.affinity(P.env_stormsea, '飛行') > F.affinity(dryStorm, '飛行'), '水氣讓飛行親和上升');
// 威力大膽：火山的火系超過 ×10
assert.ok(F.powerMultiplier(P.env_volcano, '火') > 8, `火山火系 ×${F.powerMultiplier(P.env_volcano, '火').toFixed(1)}`);
assert.ok(F.powerMultiplier(P.env_volcano, '冰') < F.powerMultiplier(P.env_volcano, '普通'), '火山冰系被壓制');
assert.ok(F.powerMultiplier(P.env_glacier, '冰') > 4, '冰原冰系大幅強化');
// 主導／不利屬性可複數；中立完全不加成也不削弱
assert.equal(F.dominance(P.env_jupiter).type, '飛行', '木星是氫氣大氣：H₂ 最輕 → 飛行主導（不是水氣）');
assert.ok(F.lean(P.env_jupiter, '冰') > 0, '木星極寒仍讓冰為正傾向');
assert.ok(F.unfavoredTypes(P.env_volcano).map(x => x.type).join() .includes('冰') && F.unfavoredTypes(P.env_volcano).length >= 3, '火山：冰、草、機械不利');
assert.equal(F.leaning(P.env_volcano, '水'), 'neutral');
assert.equal(F.powerMultiplier(P.env_volcano, '水'), 1); assert.equal(F.damageTakenMultiplier(P.env_volcano, '水'), 1);
assert.equal(F.leaning(P.env_volcano, '草'), 'unfavored'); assert.ok(F.powerMultiplier(P.env_volcano, '草') < 1);
assert.equal(F.lean(P.env_volcano, '火.草'), F.lean(P.env_volcano, '火') + F.lean(P.env_volcano, '草'), '雙屬性傾向相加');
assert.ok(F.favoredTypes(P.env_earth).length <= 1, '地球接近中立');
assert.ok(F.damageTakenMultiplier(P.env_volcano, '火') < 1 && F.damageTakenMultiplier(P.env_volcano, '草') > 1, '親和耐打、非親和受傷加重');
// 危害：必定觸發、回合數依濃度；免疫屬性不受
assert.deepEqual(F.hazardsFor(P.env_volcano, '草').map(h => h.status).sort(), ['易燃', '燒傷', '燒傷'].sort());
assert.equal(F.hazardsFor(P.env_volcano, '火').length, 0, '火系免疫火山危害');
assert.ok(F.hazardsFor(P.env_orbit, '普通').some(h => h.status === '窒息' && h.turns === 7), '軌道缺氧 4% → 窒息 7 回合');
assert.ok(!F.hazardsFor(P.env_orbit, '機械').some(h => h.status === '窒息'), '機械系不窒息');
// 窒息回合（2026-12-05 使用者指定）：0% 氧＝介質置換，1 回合；1–10%＝慢性缺氧，11−O 且下限 2 回合。
// 只動兩端：赫爾卡星（O=10）1→2、金星等 0% 場地 11→1；軌道 7、歐羅巴 8、沼澤 4 不變。
const asphyx = (env: any, t = '普通') => F.hazardsFor(env, t).find(h => h.status === '窒息')?.turns;
assert.equal(asphyx(P.env_helka), 2, '赫爾卡星 O=10 → 窒息 2 回合');
assert.equal(asphyx(P.env_venus), 1, '金星 O=0 → 窒息 1 回合');
assert.equal(asphyx(P.env_mars), 1, '火星 O=0 → 窒息 1 回合');
assert.equal(asphyx(P.env_europa), 8, '歐羅巴 O=3 → 窒息 8 回合（下限不影響）');
assert.equal(asphyx(P.env_swamp), 4, '瘴氣沼澤 O=7 → 窒息 4 回合');
assert.equal(asphyx(P.env_earth), undefined, '地球 O=21 → 不窒息');
for (const id of ['env_helka', 'env_venus', 'env_mars', 'env_orbit', 'env_europa'] as const)
  for (const t of ['機械', '虛空', '混沌']) assert.equal(asphyx(P[id], t), undefined, id + ' ' + t + ' 免疫窒息');
// 異常轉化
assert.deepEqual(F.shiftStatus(P.env_volcano, '燒傷', 2), { status: '焚燼', turns: Math.ceil(2 * (1 + 32 / 20)), reason: '富氧／高溫：燒傷化為焚燼' });
assert.equal(F.shiftStatus(P.env_stormsea, '麻痺', 1).status, '癱瘓', '雷解對承受者有利，改為癱瘓');
assert.equal(F.shiftStatus(P.env_swamp, '中毒', 3).status, '腐朽');
assert.equal(F.shiftStatus(P.env_orbit, '睡眠', 1).status, '沉睡', '氙氣麻醉');
assert.deepEqual(F.shiftStatus(P.env_sanctum, '燒傷', 2), { status: '燒傷', turns: 2 }, '無轉化條件時不變');
// 冰封吃水氣（vapor），不是氫氣
assert.equal(F.shiftStatus(P.env_glacier, '凍傷', 2).status, '冰封', '極寒＋水氣 20% → 冰封');
assert.equal(F.shiftStatus({ ...P.env_glacier, vapor: 5 }, '凍傷', 2).status, '凍傷', '水氣不足 15% 不冰封');
assert.equal(F.shiftStatus({ ...P.env_glacier, vapor: undefined, elements: { ...P.env_glacier.elements, H: 80 } }, '凍傷', 2).status, '凍傷', '氫氣再多也不算水氣');
// 雷暴次數（吃 vapor）
assert.equal(F.lightningStrikes(P.env_stormsea), 7, '離子 15%、水氣 30%（vapor）→ 每回合 7 次落雷（合併一筆）');
assert.equal(F.lightningStrikes({ ...P.env_stormsea, vapor: 10 }), 0, '水氣不足 15% 不落雷');
assert.equal(F.lightningStrikes({ ...P.env_stormsea, vapor: undefined, elements: { ...P.env_stormsea.elements, H: 90 } }), 0, '氫氣不算水氣');
assert.equal(F.lightningStrikes(P.env_volcano), 0);
// 溫度預設：以組成估算（地球、金星校正）；溫室吃 vapor
assert.equal(F.estimateTemperature(P.env_earth.elements, { pressure: 1, vapor: P.env_earth.vapor }), 15);
assert.ok(F.estimateTemperature(P.env_earth.elements, { pressure: 1 }) < 15, '溫室吃 vapor：沒有水氣的地球明顯更冷');
assert.ok(F.estimateTemperature(P.env_earth.elements, { pressure: 1, vapor: 20 }) > F.estimateTemperature(P.env_earth.elements, { pressure: 1, vapor: 1 }), '水氣越多溫室越強');
assert.equal(F.estimateTemperature({ H: 90 }, { pressure: 1, vapor: 0 }), F.estimateTemperature({}, { pressure: 1, vapor: 0 }), '氫氣不是溫室氣體');
assert.ok(Math.abs(F.estimateTemperature(P.env_venus.elements, { pressure: 92 }) - 464) < 15, '金星溫室');
for (const id of ['env_cloth', 'env_ocean_planet', 'env_cloud_planet']) assert.ok(P[id].temperature > 0 && P[id].temperature < 40, `${id} 宜居溫度 ${P[id].temperature}`);
assert.ok(P.env_volcano_planet.temperature > 80, '火山星地熱');
assert.ok(F.hazardsFor(P.env_venus, '普通').some(h => h.status === '燒傷' && h.turns >= 30), '金星高溫長期燒傷');
assert.ok(F.hazardsFor(P.env_mars, '普通').some(h => h.status === '窒息'), '火星無游離氧');
// 預設場地：H 搬到 vapor 的場地不再有 H；真正氫氣的保留 H
for (const id of ['env_volcano', 'env_glacier', 'env_stormsea', 'env_swamp', 'env_earth', 'env_europa', 'env_ocean_planet', 'env_cloud_planet', 'env_cloth', 'env_volcano_planet'])
  assert.equal(P[id].elements.H, undefined, `${id} 原本的水氣已搬到 vapor，不再有 H`);
assert.equal(P.env_glacier.vapor, 20); assert.equal(P.env_stormsea.vapor, 30); assert.equal(P.env_swamp.vapor, 25);
assert.equal(P.env_volcano.vapor, 4); assert.equal(P.env_earth.vapor, 1); assert.equal(P.env_europa.vapor, 40);
assert.equal(P.env_ocean_planet.vapor, 30); assert.equal(P.env_cloud_planet.vapor, 12);
assert.equal(P.env_cloth.vapor, 2); assert.equal(P.env_volcano_planet.vapor, 2);
assert.equal(P.env_jupiter.elements.H, 86, '木星 H 是氫氣'); assert.equal(P.env_jupiter.vapor, undefined, '木星沒有水氣');
assert.equal(P.env_titan.elements.H, 5, '泰坦 H 是甲烷的氫'); assert.equal(P.env_titan.vapor, undefined);
// 賽爾星球：當地野生精靈的屬性必定主導（依 seerIndex 分布，不憑直覺）
for (const [id, types] of [['env_cloth', ['草', '飛行', '地面', '遠古']], ['env_volcano_planet', ['火']], ['env_ocean_planet', ['水', '飛行']], ['env_cloud_planet', ['飛行', '草', '地面']], ['env_helka', ['電', '機械', '火']]] as const)
  for (const t of types) { assert.equal(F.leaning(P[id], t), 'favored', `${id} ${t} 原生`); assert.ok(F.powerMultiplier(P[id], t) > 1); }
assert.equal(F.leaning(P.env_cloth, '飛行.草'), 'favored', '原生雙屬性');
// sanitize：水氣夾在 0–100，自訂場地讀寫保留
assert.deepEqual(F.sanitizeEnvironment({ name: 'x', temperature: 1, elements: {}, natives: ['草', '不存在', '草'] })!.natives, ['草']);
assert.equal(F.sanitizeEnvironment({ name: 'x', temperature: 1, elements: { O: 10 }, vapor: 30 })!.vapor, 30, 'sanitize 保留 vapor');
assert.equal(F.sanitizeEnvironment({ name: 'x', temperature: 1, elements: {}, vapor: 500 })!.vapor, 100, 'vapor 上限 100');
assert.equal(F.sanitizeEnvironment({ name: 'x', temperature: 1, elements: {}, vapor: -5 })!.vapor, undefined, '負數視為沒有水氣');
const squeezed = F.sanitizeEnvironment({ name: 'x', temperature: 1, elements: { O: 60, C: 40 }, vapor: 50 })!;
assert.equal(squeezed.vapor, 50); assert.ok((squeezed.elements.O ?? 0) + (squeezed.elements.C ?? 0) <= 50.01, '元素與水氣共用 100% 額度');
console.log('場地環境：元素親和、雙屬性、氫氣/水氣分離、必定危害、異常轉化與雷暴次數通過');
