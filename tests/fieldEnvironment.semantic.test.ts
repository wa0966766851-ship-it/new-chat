/** 場地環境第二版（2026-12-05）：元素組成→屬性親和（雙屬性吃兩邊）、必定觸發的危害、異常轉換、雷暴合併結算。 */
import assert from 'node:assert/strict';
import * as F from '../src/battle/fieldEnvironment';
const P = F.ENVIRONMENT_PRESETS;
// 親和：雙屬性 A.B 吃 A 與 B
assert.equal(F.affinity(P.env_volcano, '火.龍'), F.affinity(P.env_volcano, '火') + F.affinity(P.env_volcano, '龍'), '雙屬性親和＝兩者相加');
assert.ok(F.affinity(P.env_volcano, '火.龍') > F.affinity(P.env_volcano, '火'));
// 威力大膽：火山的火系超過 ×10
assert.ok(F.powerMultiplier(P.env_volcano, '火') > 8, `火山火系 ×${F.powerMultiplier(P.env_volcano, '火').toFixed(1)}`);
assert.ok(F.powerMultiplier(P.env_volcano, '冰') < F.powerMultiplier(P.env_volcano, '普通'), '火山冰系被壓制');
assert.ok(F.powerMultiplier(P.env_glacier, '冰') > 4, '冰原冰系大幅強化');
// 主導／不利屬性可複數；中立完全不加成也不削弱
assert.ok(F.favoredTypes(P.env_jupiter).length >= 2, '木星：水、冰同為主導');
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
// 異常轉換
assert.deepEqual(F.shiftStatus(P.env_volcano, '燒傷', 2), { status: '焚燼', turns: Math.ceil(2 * (1 + 32 / 20)), reason: '富氧／高溫：燒傷化為焚燼' });
assert.equal(F.shiftStatus(P.env_stormsea, '麻痺', 1).status, '癱瘓', '雷解對承受者有利，改為癱瘓');
assert.equal(F.shiftStatus(P.env_swamp, '中毒', 3).status, '腐朽');
assert.equal(F.shiftStatus(P.env_orbit, '睡眠', 1).status, '沉睡', '氙氣麻醉');
assert.deepEqual(F.shiftStatus(P.env_sanctum, '燒傷', 2), { status: '燒傷', turns: 2 }, '無轉換條件時不變');
// 雷暴次數
assert.equal(F.lightningStrikes(P.env_stormsea), 7, '離子 15%、水氣 30% → 每回合 7 次落雷（合併一筆）');
assert.equal(F.lightningStrikes(P.env_volcano), 0);
// 溫度預設：以組成估算（地球、金星校正）
assert.equal(F.estimateTemperature(P.env_earth.elements, { pressure: 1 }), 15);
assert.ok(Math.abs(F.estimateTemperature(P.env_venus.elements, { pressure: 92 }) - 464) < 15, '金星溫室');
for (const id of ['env_cloth', 'env_ocean_planet', 'env_cloud_planet']) assert.ok(P[id].temperature > 0 && P[id].temperature < 40, `${id} 宜居溫度 ${P[id].temperature}`);
assert.ok(P.env_volcano_planet.temperature > 80, '火山星地熱');
assert.ok(F.hazardsFor(P.env_venus, '普通').some(h => h.status === '燒傷' && h.turns >= 30), '金星高溫長期燒傷');
assert.ok(F.hazardsFor(P.env_mars, '普通').some(h => h.status === '窒息'), '火星無游離氧');
// 賽爾星球：當地野生精靈的屬性必定主導（依 seerIndex 分布，不憑直覺）
for (const [id, types] of [['env_cloth', ['草', '飛行', '地面', '遠古']], ['env_volcano_planet', ['火']], ['env_ocean_planet', ['水', '飛行']], ['env_cloud_planet', ['飛行', '草', '地面']], ['env_helka', ['電', '機械', '火']]] as const)
  for (const t of types) { assert.equal(F.leaning(P[id], t), 'favored', `${id} ${t} 原生`); assert.ok(F.powerMultiplier(P[id], t) > 1); }
assert.equal(F.leaning(P.env_cloth, '飛行.草'), 'favored', '原生雙屬性');
assert.deepEqual(F.sanitizeEnvironment({ name: 'x', temperature: 1, elements: {}, natives: ['草', '不存在', '草'] })!.natives, ['草']);
console.log('場地環境：元素親和、雙屬性、必定危害、異常轉換與雷暴次數通過');
