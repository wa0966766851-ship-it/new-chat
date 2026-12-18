/**
 * 場地環境「填入氣體含量就自動得到效果」：deriveEnvironmentProfile 的推導一致性與敏感度。
 * 兩件事：(1) 對每個預設場地，profile 各欄位必須與既有函式逐一相同（沒有第二套真相）；
 * (2) 改氣體數值，效果要跟著變（不是把結果寫死）。
 */
import assert from 'node:assert/strict';
import * as F from '../src/battle/fieldEnvironment';
const P = F.ENVIRONMENT_PRESETS;
const IDS = Object.keys(P);

// 1. 推導一致性：profile 的每一欄都必須等於對應的既有函式
for (const id of IDS) {
  const env = P[id], p = F.deriveEnvironmentProfile(env);
  assert.equal(p.temperature, env.temperature, `${id} temperature`);
  assert.equal(p.estimatedTemperature, F.estimateFor(env), `${id} estimatedTemperature＝estimateFor`);
  assert.equal(p.summary, F.environmentSummary(env), `${id} summary＝environmentSummary`);
  assert.deepEqual(p.favored, F.favoredTypes(env), `${id} favored＝favoredTypes`);
  assert.deepEqual(p.unfavored, F.unfavoredTypes(env), `${id} unfavored＝unfavoredTypes`);
  assert.deepEqual(p.hazards, F.hazardsFor(env, '普通'), `${id} hazards＝hazardsFor(env,'普通')`);
  assert.deepEqual(p.shifts, F.activeShifts(env), `${id} shifts＝activeShifts`);
  assert.equal(p.lightning, F.lightningStrikes(env), `${id} lightning＝lightningStrikes`);
}

// 2. 組成：元素＋水氣＋氮「其餘」；輸入未滿 100% 時補氮到 100%
//    （env_mars 預設本身 C95+Ar2+Fe3+Si3＝103%，是既有資料；此時不補氮，合計維持原值。）
for (const id of IDS) {
  const env = P[id], p = F.deriveEnvironmentProfile(env);
  const rawSum = (env.vapor ?? 0) + Object.values(env.elements).reduce((n, v) => n + (v || 0), 0);
  const total = p.composition.reduce((n, c) => n + c.pct, 0);
  assert.ok(Math.abs(total - Math.max(100, rawSum)) < 0.02, `${id} 組成合計 ${total.toFixed(2)}%（原始 ${rawSum.toFixed(2)}%）`);
  assert.ok(p.composition.every(c => c.pct > 0), `${id} 組成不列 0%`);
  const vaporRow = p.composition.find(c => c.sym === 'vapor');
  if (env.vapor) assert.equal(vaporRow?.pct, env.vapor, `${id} 水氣列＝env.vapor`);
  else assert.equal(vaporRow, undefined, `${id} 沒有水氣就不列水氣`);
  // 氮「其餘」＝100 − 元素 − 水氣；只有原始組成未滿 100% 時才補
  const nRow = p.composition.find(c => c.sym === 'N');
  const rest = 100 - (env.vapor ?? 0) - Object.values(env.elements).reduce((n, v) => n + (v || 0), 0);
  if (rest > 0) assert.ok(Math.abs((nRow?.pct ?? 0) - rest) < 1e-9, `${id} 氮其餘 ${nRow?.pct} vs ${rest}`);
  else assert.equal(nRow, undefined, `${id} 原始組成已滿 100% 就不補氮`);
}
assert.ok(F.deriveEnvironmentProfile(P.env_earth).composition.some(c => c.sym === 'vapor' && c.pct === 1), '地球組成含水氣 1%');
assert.ok(F.deriveEnvironmentProfile(P.env_jupiter).composition.every(c => c.sym !== 'vapor'), '木星沒有水氣列');

// 3. 改氣體數值 → 效果跟著變
// 3a. 赫爾卡星 O 10→30：窒息消失、易燃出現
const helka = P.env_helka, helkaRich = { ...helka, elements: { ...helka.elements, O: 30 } };
const before = F.deriveEnvironmentProfile(helka), after = F.deriveEnvironmentProfile(helkaRich);
assert.ok(before.hazards.some(h => h.status === '窒息'), '赫爾卡星 O10 原本窒息');
assert.ok(!after.hazards.some(h => h.status === '窒息'), 'O 調到 30 後窒息消失');
assert.ok(!before.hazards.some(h => h.status === '易燃'), '赫爾卡星 O10 原本不易燃');
assert.ok(after.hazards.some(h => h.status === '易燃'), 'O 調到 30 後易燃出現');
assert.equal(after.hazards.find(h => h.status === '易燃')!.turns, Math.floor((30 - 21) / 2), '易燃回合數依濃度');
// 3b. 雷暴海域水氣 30→10：不落雷；回到 30：7 次
const storm = P.env_stormsea;
assert.equal(F.deriveEnvironmentProfile(storm).lightning, 7);
assert.equal(F.deriveEnvironmentProfile({ ...storm, vapor: 10 }).lightning, 0, '水氣降到 10% 不落雷');
assert.equal(F.deriveEnvironmentProfile({ ...storm, vapor: 15 }).lightning, 7, '水氣剛好 15% 仍落雷');
// 3c. 永凍冰原水氣 20→5：冰封轉化消失
const glacier = P.env_glacier;
assert.ok(F.deriveEnvironmentProfile(glacier).shifts.some(s => s.to === '冰封'), '永凍冰原冰封生效');
assert.ok(!F.deriveEnvironmentProfile({ ...glacier, vapor: 5 }).shifts.some(s => s.to === '冰封'), '水氣 5% 冰封消失');
// 3d. 地球 O 21→5：出現窒息
assert.ok(!F.deriveEnvironmentProfile(P.env_earth).hazards.some(h => h.status === '窒息'), '地球不窒息');
assert.ok(F.deriveEnvironmentProfile({ ...P.env_earth, elements: { ...P.env_earth.elements, O: 5 } }).hazards.some(h => h.status === '窒息'), '地球氧降到 5% 就窒息');
// 3e. 主導／不利也會跟著變：赫爾卡星加大量 Cl（邪靈）後邪靈成為主導
const helkaChlorine = { ...helka, elements: { ...helka.elements, Cl: 40 } };
assert.ok(F.deriveEnvironmentProfile(helkaChlorine).favored.some(x => x.type === '邪靈'), '加氯後邪靈成為主導');
assert.ok(!F.deriveEnvironmentProfile(helka).favored.some(x => x.type === '邪靈'), '原本邪靈不是主導');
// 3f. 溫度也跟著變：水氣越多溫室越強
assert.ok(F.deriveEnvironmentProfile({ ...P.env_earth, vapor: 4 }).estimatedTemperature > F.deriveEnvironmentProfile(P.env_earth).estimatedTemperature, '水氣提高 → 估算溫度提高');

// 4. 純函式：不改 env、不快取（同一份資料連算兩次結果相同；改完再算會變）
for (const id of IDS) {
  const env = P[id], snapshot = JSON.stringify(env);
  const a = F.deriveEnvironmentProfile(env), b = F.deriveEnvironmentProfile(env);
  assert.deepEqual(a, b, `${id} 兩次推導結果相同`);
  assert.equal(JSON.stringify(env), snapshot, `${id} 推導不修改 env`);
}

// 5. 平衡不走鐘：這些場地的關鍵結論必須維持
const fav = (id: string) => F.deriveEnvironmentProfile(P[id]).favored.map(x => x.type);
assert.ok(fav('env_ocean_planet').includes('水') && fav('env_ocean_planet').includes('飛行'), '海洋星仍水／飛行主導');
assert.equal(F.deriveEnvironmentProfile(P.env_stormsea).lightning, 7, '雷暴海域仍 7 次');
assert.ok(fav('env_earth').length <= 1, '地球仍接近中立');
for (const id of ['env_venus', 'env_mars', 'env_titan', 'env_jupiter', 'env_io'])
  assert.ok(F.deriveEnvironmentProfile(P[id]).hazards.some(h => h.status === '窒息'), `${id} 仍會窒息`);
assert.ok(F.powerMultiplier(P.env_glacier, '冰') > 4, '永凍冰原冰系仍大幅強化');
assert.equal(F.deriveEnvironmentProfile(P.env_volcano).shifts.find(s => s.from === '燒傷')?.to, '焚燼', '火山燒傷仍化為焚燼');
assert.ok(fav('env_jupiter').includes('飛行'), '木星氫氣大氣：飛行主導');

console.log('場地環境推導 profile：預設一致、組成含氮與水氣、改氣體數值效果跟著變通過');
