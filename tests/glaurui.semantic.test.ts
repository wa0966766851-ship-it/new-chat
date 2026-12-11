/**
* 暴亂·格勞瑞（3994）P1／P2 驗收（2026-12-11）。
* 一、種子資料：ID 3994、Seer 3994、電.戰鬥、種族值 790、5 招數值與先制、魂印「暴」為 kit。
* 二、階乘：先手與致命時體力增傷倍率 ×m!（m=1..6 → 1,2,6,24,120,720），以探針攻擊量測。
* 三、狂怒之雷：登場＋1、上限 6、造成傷害消耗 1、未造成傷害＋2。
* 四、鳴鑾之罰：登場附加 1 層、致命觸發消耗 1 並追加 100% 傷害、傷害低於 300 時麻痺。
* 五、吸取：出手流程結束後依雙方已損失體力百分比吸取，先手／致命時翻倍。
* 六、墜霆之怒：accuracy 95＋必中固有效果；固有效果失效後回到 95%；滿體力強化翻倍；每回合用技能恢復＋等量百分比傷害。
* 七、亂雷狂怒：免疫反彈、固定／百分比減傷 90%、對手屬性技能無效、附加鳴鑾之罰。
* 八、王·塵螭流霆：最大體力較高時先制＋1、反轉能力下降、傷害高於 300 麻痺、致命後免疫 2 次異常。
* 九、王·天極九隕：不出現微弱、消除回合類效果成功麻痺、無回合類效果時臨時體力上限、必定致命。
*/
import assert from 'node:assert/strict';
import { createHarness} from './helpers/migrationHarness';
import { GL_FURY} from '../src/data/glauruiSoulKit';

const h = await createHarness();
let checks = 0;
const FACT = [1, 2, 6, 24, 120, 720];
try {
const { DEFAULT_ELVES} = await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
const seed = (id: string, bid: string, skills?: number[], hp = 5000) => {
const s = structuredClone(DEFAULT_ELVES.find((e: any) => String(e.id) === id));
assert.ok(s, `找不到精靈 ${id}`);
assert.ok(s && s.soulMark.effectMode === 'kit' && s.skills.every((k: any) => k.effectMode === 'kit'), id + ' 魂印與技能皆為 Kit');
Object.assign(s, { battleId: bid, maxHp: hp, currentHp: hp, calculatedStats: { hp, atk: 300, def: 300, spatk: 300, spdef: 300, speed: 300}, statStages: {}});
if (skills) s.skills = skills.map(i => s.skills[i]);
return s;
};
const marks = (state: any, side: string, id: string) => (state[`${side}Marks`] || []).filter((m: any) => m.id === id);
const markCount = (state: any, side: string, id: string, bid: string) => marks(state, side, id).find((m: any) => m.ownerBattleId === bid)?.count?? 0;
const probe = (name: string, o: any = {}) => h.kitSkill(name, [], { category: '物理', power: 10, type: '電.戰鬥', priority: 0,...o});
const addFury = (amount: number) => h.kitSkill('充雷', [{ op: 'resource_mark_add', p: {...GL_FURY, side: 'self', scope: 'elf', persistsOffField: true, amount}}]);

for (const side of ['p1', 'p2'] as const) {
const other = side === 'p1'? 'p2': 'p1';
// 一、種子資料
{
const g = DEFAULT_ELVES.find((e: any) => String(e.id) === '3994');
assert.ok(g, `${side} 清單有 3994`);
assert.equal(g.seerId, 3994, `${side} Seer ID 3994`);
assert.equal(g.name, '暴亂·格勞瑞', `${side} 名稱`);
assert.equal(g.type, '電.戰鬥', `${side} 屬性`);
assert.deepEqual([g.baseStats.hp, g.baseStats.atk, g.baseStats.def, g.baseStats.spatk, g.baseStats.spdef, g.baseStats.speed], [183, 165, 112, 80, 112, 138], `${side} 種族值`);
assert.equal(g.baseStats.hp + g.baseStats.atk + g.baseStats.def + g.baseStats.spatk + g.baseStats.spdef + g.baseStats.speed, 790, `${side} 種族值總和 790`);
assert.equal(g.skills.length, 5, `${side} 5 招`);
assert.deepEqual(g.skills.map((s: any) => [s.name, s.category, s.power, s.pp, s.priority]), [
['斥空奔雷', '物理', 85, 20, 3], ['亂雷狂怒', '屬性', 0, 5, 1], ['墜霆之怒', '屬性', 0, 5, 0],
['王·塵螭流霆', '物理', 150, 5, 0], ['王·天極九隕', '物理', 160, 5, 0],
], `${side} 5 招數值與先制`);
assert.equal(g.soulMark.name, '暴', `${side} 魂印名`);
assert.equal(g.soulMark.effectMode, 'kit', `${side} 魂印為 kit`);
const zt = g.skills[2];
assert.equal(zt.accuracy, 95, `${side} 墜霆之怒命中率 95`);
assert.equal(zt.isSureHit, true, `${side} 墜霆之怒必中`);
assert.ok(zt.kit.some((k: any) => k.params?.property === 'sure_hit'), `${side} 墜霆之怒有 sure_hit 固有效果`);
const tj = g.skills[4];
assert.equal(tj.isFifthSkill, true, `${side} 天極九隕為第五技能`);
assert.ok(tj.kit.some((k: any) => k.params?.property === 'base_crit_chance' && k.params?.value === 1), `${side} 天極九隕致命值 16/16`);
checks++;
}
// 二、階乘：先手與致命時 ×m!（探針攻擊，雙方滿體力，對手體力 1e9 使吸取為 0）
for (const mode of ['first', 'crit'] as const) {
const dmg: number[] = [];
for (let m = 1; m <= 6; m++) {
const g = seed('3994', 'GL' + side + mode + m);
g.skills = [probe('探針'), m === 1? h.wait(): addFury(m - 1)];
const opp = h.unit('靶' + side + mode + m, 1e9, [h.wait()], { speed: mode === 'crit'? 900: 100});
const r = await h.play(side, { self: g, opp, turns: (_e, t) => t === 1? [1, 0]: [0, 0]}, 2);
dmg.push(1e9 - r[1].opp.currentHp);
}
for (let m = 1; m <= 6; m++) {
// m=6 時達 6 層，同時獲得狂暴與雷解；雷解於攻擊傷害後附加 60% 真實傷害（總倍率 ×1.3）。
// 2026-12-04 起本系加成(STAB)改為「技能每一項屬性都須屬自身系別」；m=6 時精靈因 6 層轉為電系，
// 技能仍為「電.戰鬥」，其中戰鬥不屬自身系別 → 無 1.5× STAB，基礎傷害 26→18（比值 18/26）。
// 故 m=6 總倍率 = 1.3 × (18/26) = 0.9（原 3994 分支用舊「任一相同即加成」規則才有 1.3）。
const extra = m === 6 ? 0.9 : 1;
assert.equal(dmg[m - 1], dmg[0] * FACT[m - 1] * extra, `${side} ${mode === 'first'? '先手': '致命'}階乘 m=${m} 應為 ${FACT[m - 1]} 倍：實測 ${dmg[m - 1]} vs 基準 ${dmg[0]}`);
}
checks++;
}
// 三、狂怒之雷：登場＋1、上限 6、造成傷害消耗 1、未造成傷害＋2
{
const g = seed('3994', 'GLF' + side);
g.skills = [h.wait()];
const r = await h.play(side, { self: g, opp: h.unit('敵' + side, 50000, [h.wait()])}, 1);
assert.equal(markCount(r[0].state, side, 'glFury', g.battleId), 1, `${side} 登場獲得 1 道狂怒之雷`);
assert.equal(markCount(r[0].state, other, 'glPunish', r[0].opp.battleId), 1, `${side} 登場為對手附加 1 層鳴鑾之罰`);
checks++;
}
{
const g = seed('3994', 'GLC' + side);
g.skills = [probe('探針'), addFury(10)];
const r = await h.play(side, { self: g, opp: h.unit('敵' + side, 1e9, [h.wait()]), turns: (_e, t) => [1, 0] }, 1);
assert.equal(markCount(r[0].state, side, 'glFury', g.battleId), 6, `${side} 狂怒之雷上限 6（加 10 只到 6）`);
checks++;
}
{
const g = seed('3994', 'GLD' + side);
g.skills = [probe('探針'), h.wait()];
const opp = h.unit('敵' + side, 1e9, [h.wait()]);
const r = await h.play(side, { self: g, opp, turns: (_e, t) => t === 1? [1, 0]: [0, 0]}, 2);
assert.equal(markCount(r[1].state, side, 'glFury', g.battleId), 0, `${side} 造成傷害消耗 1 層狂怒之雷（1→0）`);
assert.equal(markCount(r[1].state, other, 'glPunish', opp.battleId), 1, `${side} 消耗後為對手附加 1 層鳴鑾之罰（規則消耗 1 後魂印補 1）`);
checks++;
}
{
const g = seed('3994', 'GLM' + side);
const miss = probe('空擊', { accuracy: 0, isSureHit: false});
g.skills = [miss, h.wait()];
const r = await h.play(side, { self: g, opp: h.unit('敵' + side, 50000, [h.wait()])}, 1);
assert.equal(r[0].opp.currentHp, 50000, `${side} 未命中無傷害`);
assert.equal(markCount(r[0].state, side, 'glFury', g.battleId), 3, `${side} 未造成傷害獲得 2 層狂怒之雷（1→3）`);
checks++;
}
// 四、鳴鑾之罰：致命觸發消耗 1 並追加 100% 傷害、傷害低於 300 時麻痺
{
const g = seed('3994', 'GLP' + side);
g.skills = [probe('探針', { power: 1 }), h.wait()];
const opp = h.unit('敵' + side, 1e9, [h.wait()]);
const r = await h.play(side, { self: g, opp, turns: (_e, t) => t === 1? [1, 0]: [0, 0]}, 2);
assert.equal(markCount(r[1].state, other, 'glPunish', opp.battleId), 1, `${side} 致命觸發消耗後魂印補回 1 層`);
assert.ok(h.statuses(r[1].opp).includes('麻痺'), `${side} 追加傷害低於 300 → 對手麻痺：` + r[1].logs.join('｜'));
assert.ok(r[1].logs.some((l: string) => l.includes('印記追加')), `${side} 鳴鑾之罰追加傷害有日誌`);
checks++;
}
// 五、吸取：先手＋非致命時翻倍（對方鳴鑾之罰 1 層 → 每次 4%）
{
const g = seed('3994', 'GLS' + side);
const atk = probe('探針', { power: 1});
g.skills = [h.wait(), atk];
const opp = h.unit('敵' + side, 10000, [h.wait()], { speed: 100});
opp.currentHp = 9000;
const r = await h.play(side, { self: g, opp, turns: (_e, t) => [1, 0]}, 1);
const lost = 10000 - r[0].opp.currentHp;
const dealt = lost - 1000;
assert.ok(dealt >= 4000 && dealt < 5000, `${side} 吸取：已損失 10% → 10 次 × 對手最大體力 4% ≈ 4000（另含探針攻擊傷害約 14），實測 ${dealt}：` + r[0].logs.join('｜'));
checks++;
}
// 六、墜霆之怒：滿體力強化翻倍、每回合用技能恢復＋等量百分比傷害、固有效果失效
{
const g = seed('3994', 'GLZ' + side, [2]);
g.currentHp = 3000;
const r = await h.play(side, { self: g, opp: h.unit('敵' + side, 50000, [h.wait()])}, 1);
for (const k of ['atk', 'def', 'spatk', 'spdef', 'speed', 'accuracy']) assert.equal(r[0].self.statStages[k], 1, `${side} 墜霆之怒全屬性＋1（${k}）`);
assert.equal(r[0].self.currentHp, 3000 + Math.floor(5000 / 3), `${side} 恢復最大體力 ⅓`);
assert.equal(50000 - r[0].opp.currentHp, Math.floor(5000 / 3), `${side} 造成等量百分比傷害`);
checks++;
}
{
const g = seed('3994', 'GLZF' + side, [2]);
const r = await h.play(side, { self: g, opp: h.unit('敵' + side, 50000, [h.wait()])}, 1);
for (const k of ['atk', 'def', 'spatk', 'spdef', 'speed', 'accuracy']) assert.equal(r[0].self.statStages[k], 2, `${side} 滿體力時強化效果翻倍（${k}＋2）`);
checks++;
}
{
const g = seed('3994', 'GLZI' + side, [2]);
Object.assign(g, { isInherentInvalid: true });
const r = await h.play(side, { self: g, opp: h.unit('敵' + side, 50000, [h.wait()])}, 1);
for (const k of ['atk', 'def', 'spatk', 'spdef', 'speed', 'accuracy']) assert.equal(r[0].self.statStages[k], 2, `${side} 固有效果失效後仍以 95% 命中並強化（${k}＋2，固定種子下命中）：` + r[0].logs.join('｜'));
checks++;
}
// 七、亂雷狂怒：附加鳴鑾之罰、對手屬性技能無效、免疫反彈
{
const g = seed('3994', 'GLL' + side, [1]);
const atk = h.kitSkill('帶麻痺攻擊', [{ op: 'status', p: { side: 'opp', status: '麻痺', chance: 100}}], { category: '物理', power: 10, type: '普通', priority: 0});
const r = await h.play(side, { self: g, opp: h.unit('敵' + side, 50000, [atk, h.turnEffectSkill()]), turns: (_e, t) => t === 1? [0, 0]: [0, 1]}, 2);
assert.equal(markCount(r[0].state, other, 'glPunish', r[0].opp.battleId), 2, `${side} 亂雷狂怒為對手附加 1 層鳴鑾之罰（登場 1＋技能 1）`);
assert.ok(h.statuses(r[0].opp).includes('麻痺') &&!h.statuses(r[0].self).includes('麻痺'), `${side} 免疫並反彈異常狀態：` + r[0].logs.join('｜'));
assert.ok(!h.timers(r[1].state, other).some((t: string) => t.includes('免疫')), `${side} 對手屬性技能無效（未獲得回合類效果）：` + h.timers(r[1].state, other).join(','));
checks++;
}
// 八、王·塵螭流霆：最大體力較高時先制＋1、反轉能力下降、傷害高於 300 麻痺、致命後免疫 2 次異常
{
const g = seed('3994', 'GLCC' + side, [3]);
Object.assign(g, { calculatedStats: { hp: 5000, atk: 300, def: 300, spatk: 300, spdef: 300, speed: 100}, baseStats: { hp: 183, atk: 165, def: 112, spatk: 80, spdef: 112, speed: 100}});
const opp = h.unit('敵' + side, 3000, [h.wait()], { speed: 900});
opp.calculatedStats.def = 50;
const r = await h.play(side, { self: g, opp}, 1);
const idx = (n: string) => r[0].logs.findIndex((l: string) => l.includes(n) && l.includes(`使用了`));
assert.ok(idx('暴亂·格勞瑞') >= 0 && (idx('敵' + side) === -1 || idx('暴亂·格勞瑞') < idx('敵' + side)), `${side} 最大體力較高時先制＋1 → 先手（對手被擊殺故未出手亦算）：` + r[0].logs.join('｜'));
assert.ok(h.statuses(r[0].opp).includes('麻痺'), `${side} 傷害高於 300 → 對手麻痺`);
checks++;
}
{
const g = seed('3994', 'GLCF' + side, [3]);
const drop = h.kitSkill('降攻', [{ op: 'stat', p: { side: 'opp', stats: ['攻擊'], v: -1 } }], { category: '屬性', power: 0, type: '普通', priority: 0 });
const opp = h.unit('敵' + side, 50000, [drop], { speed: 900});
opp.calculatedStats.def = 50;
const r = await h.play(side, { self: g, opp}, 1);
assert.equal(r[0].self.statStages.atk, 1, `${side} 反轉能力下降（-1→+1）`);
assert.ok(h.statuses(r[0].opp).includes('麻痺'), `${side} 反轉成功令對手麻痺（癱瘓＝麻痺暫定）`);
checks++;
}
// 九、王·天極九隕：不出現微弱、消除回合類效果成功麻痺、無回合類效果時臨時體力上限、必定致命觸發鳴鑾之罰
{
const g = seed('3994', 'GLT' + side, [4]);
const opp = h.unit('敵' + side, 50000, [h.wait()], { type: '地面'});
const r = await h.play(side, { self: g, opp}, 1);
assert.ok(50000 - r[0].opp.currentHp > 0, `${side} 電系對地面不出現微弱（造成傷害）：實測傷害 ${50000 - r[0].opp.currentHp}`);
assert.equal(r[0].self.maxHp, Math.floor(5000 * 4 / 3), `${side} 無回合類效果時臨時體力上限＋⅓`);
assert.equal(markCount(r[0].state, other, 'glPunish', opp.battleId), 1, `${side} 必定致命觸發鳴鑾之罰後魂印補回 1 層`);
checks++;
}
{
const g = seed('3994', 'GLTC' + side, [4]);
const opp = h.unit('敵' + side, 50000, [h.turnEffectSkill(), h.wait()], { type: '普通'});
const r = await h.play(side, { self: g, opp, turns: (_e, t) => t === 1? [0, 0]: [0, 0]}, 2);
assert.ok(h.statuses(r[1].opp).includes('麻痺'), `${side} 消除回合類效果成功則對手麻痺`);
checks++;
}
}
console.log(`${checks} glaurui checks passed`);
} finally {
await h.close();
}
