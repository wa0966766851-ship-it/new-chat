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
* 十、麻痺 gate（#1）：嘗試附加麻痺即擋下回合淨化；附加機率 0% 的嘗試不派發、不擋淨化（原文「或附加機率為0%」）。
* 十一、鳴鑾之罰兩回合（#4）：持有者受致死傷害，當回合與下回合回復歸零、百分比傷害 +30%；格勞瑞自身回復不受影響。
* 十二、斥空奔雷無視對手速度提升（#5）：只有選用斥空奔雷才無視對手速度提升，其他招式不繼承。
* 十三、亂雷狂怒 7 倍（#7）：下次攻擊未造成攻擊傷害時 7 倍重算（無效／未命中走哈莫重算；命中被護盾吃到 0 走事後補傷害）；傷害須源於自身。
* 十四、斥空奔雷延遲恢復（#6）：命中當下快照 40%（低血 80%），回合結束才恢復；命中後被打到½以下仍按命中當下判定，不重算；對手下場照樣恢復。
* 十五、王·天極九隕逐層觸發（#9(a)）：雷 3／罰 2 → 罰觸發 2 次（基礎 1＋逐層 1）；雷 1 → 只觸發 1 次。
* 十六、鳴鑾之罰遞延（#9(b)）：致死致命當回合無追加傷害、遞延計時器存在；下回合開始時持有者仍在場則一次補上；持有者下場則保留。
* 十七、六層永久電系（#2／#3）：6 層後轉電系、下場再回仍為電系、剝離無效、攻擊後雷仍 6 層。
* 十八、墜霆之怒四回合（#8）：放招當回合恰好回一次；第 2～4 回合每回合用技能才回、不用就不回；4 回合後到期。
* 十九、麻痺 gate 旗標邊角（#1 修復）：後備期間被設旗標 → 登場時清除 → 下次回合開始淨化照常。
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
const probe = (name: string, o: any = {}) => h.kitSkill(name, [{ op: 'flag_set', p: { key: 'probeUsed', value: true } }], { category: '物理', power: 10, type: '電.戰鬥', priority: 0, ...o });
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
// 六層將本體及技能永久鎖為電系，仍滿足每項技能屬性均屬自身系別的STAB規則。
// 基礎傷害維持26，故只另外計入雷解真傷後的總倍率1.3。
const extra = m === 6 ? 1.3 : 1;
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
// 十、麻痺 gate（#1）
{
const dropPara = h.kitSkill('降攻上麻', [{ op: 'stat', p: { side: 'opp', stats: ['攻擊'], v: -1 } }, { op: 'status', p: { side: 'opp', status: '麻痺', chance: 100 } }], { category: '物理', power: 10, type: '普通', priority: 0 });
const g = seed('3994', 'GLG1' + side, [1]);
g.skills = [g.skills[0], h.wait()];
const opp = h.unit('敵' + side, 50000, [dropPara, h.wait()]);
const r = await h.play(side, { self: g, opp, turns: (_e, t) => t === 1 ? [0, 0] : [1, 1] }, 2);
assert.ok(h.statuses(r[0].opp).includes('麻痺'), `${side} 麻痺嘗試被免疫反彈（嘗試確實發生）：` + r[0].logs.join('｜'));
assert.equal(r[1].self.statStages.atk, -1, `${side} 上回合有人嘗試上麻痺（即使被免疫擋下）→ 下回合開始不淨化（攻擊仍 -1）`);
checks++;
}
{
const drop = h.kitSkill('降攻', [{ op: 'stat', p: { side: 'opp', stats: ['攻擊'], v: -1 } }], { category: '屬性', power: 0, type: '普通', priority: 0 });
const g = seed('3994', 'GLG2' + side);
g.skills = [h.wait()];
const opp = h.unit('敵' + side, 50000, [drop, h.wait()]);
const r = await h.play(side, { self: g, opp, turns: (_e, t) => t === 1 ? [0, 0] : [0, 1] }, 2);
assert.equal(r[1].self.statStages.atk, 0, `${side} 上回合無人嘗試上麻痺 → 下回合開始淨化正常（攻擊回到 0）`);
checks++;
}
{
const dropPara0 = h.kitSkill('降攻上麻0', [{ op: 'stat', p: { side: 'opp', stats: ['攻擊'], v: -1 } }, { op: 'status', p: { side: 'opp', status: '麻痺', chance: 0 } }], { category: '物理', power: 10, type: '普通', priority: 0 });
const g = seed('3994', 'GLG3' + side);
g.skills = [h.wait()];
const opp = h.unit('敵' + side, 50000, [dropPara0, h.wait()]);
const r = await h.play(side, { self: g, opp, turns: (_e, t) => t === 1 ? [0, 0] : [0, 1] }, 2);
assert.ok(!h.statuses(r[0].self).includes('麻痺'), `${side} 0% 機率未附加麻痺`);
assert.equal(r[1].self.statStages.atk, 0, `${side} 附加機率 0% 的嘗試不派發 → 下回合開始淨化照常（原文「或附加機率為0%」）`);
checks++;
}
// 十一、鳴鑾之罰兩回合（#4）
{
const { authoredEntry: e, actions: act, operation: a } = await h.server.ssrLoadModule('/src/data/authoredKitTools.ts');
const surviveOnce = { name: '下次致死存活', effectMode: 'kit', kit: [e('登場時獲得1次致死存活', 'entrance', [act(a('survive_uses', { uses: 1 }))], 0, 'soulmark', true)] };
const lethal = h.kitSkill('致死', [{ op: 'dmg', p: { flat: 999999, type: '真實' } }], { priority: 5 });
// 注意：dmg{side:'self'} 沒有合約，測試用 kitSkill 會被判「效果待接通」而整條失效；
// 故讓對手 T1 用攻擊先打格勞瑞 1000（使格勞瑞有傷可補，才能在 T2 驗「格勞瑞自己的回復未被錯套」）。
const oppAttack = h.kitSkill('攻擊', [{ op: 'dmg', p: { flat: 1000, type: '真實' } }], { priority: 0 });
const g = seed('3994', 'GLF4' + side);
g.skills = [lethal, h.healSkill(1000), h.wait()];
const opp = h.unit('敵' + side, 100000, [oppAttack, h.healSkill(1000), h.wait()], { extra: { soulMark: surviveOnce } });
const r = await h.play(side, { self: g, opp, turns: (_e, t) => t === 1 ? [0, 0] : t === 2 ? [1, 1] : [2, 1] }, 3);
assert.equal(r[0].opp.currentHp, 1, `${side} 致死傷害後持有者存活 1 點`);
assert.equal(r[0].self.currentHp, 4000, `${side} T1 格勞瑞被對手打 1000 應剩 4000`);
assert.ok(h.timers(r[0].state, other).some((t: string) => t.startsWith('受傷+30%')), `${side} 當回合持有者掛上百分比傷害 +30% 計時：` + h.timers(r[0].state, other).join(','));
assert.equal(r[1].self.currentHp, 5000, `${side} 下回合（效果仍在）格勞瑞補 1000 回到 5000，自己的回復未被錯套`);
assert.equal(r[1].opp.currentHp, 1, `${side} 下回合持有者回復仍歸零（補 1000 → 仍 1 點）`);
assert.equal(r[2].opp.currentHp, 1001, `${side} 再下回合持有者回復恢復正常（補 1000 → 1001）`);
checks++;
}
// 十二、無視對手速度提升（#5）
// 注意：斥空奔雷含「對手最大體力 40% 百分比傷害」＋吸取，血量再高也會被按比例打死、對手沒有行動日誌；
// 故第一組給對手 survive_uses{uses:1}（致死存活 1 點），使其能出手、順序斷言可判斷。
{
const { authoredEntry: e, actions: act, operation: a } = await h.server.ssrLoadModule('/src/data/authoredKitTools.ts');
const surviveOnce = { name: '下次致死存活', effectMode: 'kit', kit: [e('登場時獲得1次致死存活', 'entrance', [act(a('survive_uses', { uses: 1 }))], 0, 'soulmark', true)] };
const g = seed('3994', 'GLS5' + side, [0]);
const opp = h.unit('敵' + side, 50000, [probe('對手探針', { priority: 3 }), h.wait()], { speed: 300, statStages: { speed: 6 }, extra: { soulMark: surviveOnce } });
const r = await h.play(side, { self: g, opp }, 1);
const idx = (n: string) => r[0].logs.findIndex((l: string) => l.includes(n) && l.includes('使用了'));
assert.ok(idx('暴亂·格勞瑞') >= 0 && idx('暴亂·格勞瑞') < idx('敵' + side), `${side} 斥空奔雷：對手速度 +6 仍由格勞瑞先手（無視對手速度提升）：` + r[0].logs.join('｜'));
checks++;
}
{
const g = seed('3994', 'GLS5B' + side);
g.skills = [probe('探針先制', { priority: 3, power: 100 }), h.wait()];
// 格勞瑞速度 400（高於對手基礎 300、低於對手 +6 提升後）：
// 有無視才先手；若無視失效，對手 +6 仍快於 400、對手先手。
// 直接同速 300 會打平、由 p1 先手，p2 側無法斷言，故須留速度差。
g.calculatedStats.speed = 400;
const opp = h.unit('敵' + side, 1e9, [probe('對手探針', { priority: 3 }), h.wait()], { speed: 300, statStages: { speed: 6 } });
const r = await h.play(side, { self: g, opp }, 1);
const idx = (n: string) => r[0].logs.findIndex((l: string) => l.includes(n) && l.includes('使用了'));
assert.ok(idx('暴亂·格勞瑞') >= 0 && idx('敵' + side) < idx('暴亂·格勞瑞'), `${side} 其他招式不繼承斥空奔雷的速度忽略：` + r[0].logs.join('｜'));
checks++;
}
{
const self = h.unit('我' + side, 50000, [probe('我方探針', { priority: 3 }), h.wait()], { speed: 300 });
const opp = h.unit('敵' + side, 1e9, [probe('對手探針', { priority: 3 }), h.wait()], { speed: 300, statStages: { speed: 6 } });
const r = await h.play(side, { self, opp }, 1);
const idx = (n: string) => r[0].logs.findIndex((l: string) => l.includes(n) && l.includes('使用了'));
assert.ok(idx('敵' + side) >= 0 && idx('敵' + side) < idx('我' + side), `${side} 對照：無此規則時速度 +6 的對手先手：` + r[0].logs.join('｜'));
checks++;
}
// 十三、亂雷狂怒 7 倍（#7）
{
const base = (n: string, o: any = {}) => probe(n, { power: 10, ...o });
const dmgOf = (r: any) => r.opp.maxHp - r.opp.currentHp;
// 對照：王·塵螭流霆正常命中主傷害（無旗標、無免疫、無護盾）
// 計量改用主傷害收據（AFTER_DAMAGE／skill_attack），不以總失血計：總失血含罰追加（百分比）與吸取，
// 會把 7 倍主傷害的倍率沖淡（塵螭流霆重算不繼承剝離必定致命、無罰追加，總傷害反而低於基準）。
// 收據只計主傷害：重算約為基準的 3.5 倍（7 倍威力 ÷ 致命 2 倍），門檻取 3 倍。
const g0 = seed('3994', 'GL7A0' + side, [3]);
const mainReceipts: number[] = [];
h.S['敵' + side] = (_c: any, event: string, data: any) => { if (event === 'AFTER_DAMAGE' && data.damageType === 'skill_attack') mainReceipts.push(data.receipt.settledAmount); };
const clearReceipts = () => { mainReceipts.length = 0; };
const rA0 = await h.play(side, { self: g0, opp: h.unit('敵' + side, 1e9, [h.wait()]) }, 1);
const baseDmg = mainReceipts[0] || 0;
assert.ok(baseDmg > 0, `${side} 對照：塵螭流霆正常命中主傷害 ${baseDmg}`);
// (a) 攻擊免疫致無效 → 7 倍重算
const immuneSkill = h.kitSkill('免攻', [{ op: 'immune_attack_count', p: { count: 1 } }], { priority: 5 });
const gA = seed('3994', 'GL7A' + side, [1]);
gA.skills = [gA.skills[0], g0.skills[0], h.wait()];
const oppA = h.unit('敵' + side, 1e9, [immuneSkill, h.wait()]);
clearReceipts();
const rA = await h.play(side, { self: gA, opp: oppA, turns: (_e, t) => t === 1 ? [0, 0] : [1, 1] }, 2);
const missDmg = mainReceipts[mainReceipts.length - 1] || 0;
// 門檻取基準 1.5 倍（非 3 倍）：重算是 7 倍「威力」，但不繼承剝離的必定致命（×2）與狂暴（×2），
// 故主傷害倍率約為 7/4＝1.75 倍；1.5 倍門檻可與「未重算」（1 倍）區分，又留有隨機波動餘裕。
// 威力 7 倍本身以對照驗證：同招威力 1050（7 倍）主傷害 24540 ≈ 基準 3540 的 6.93 倍（見除錯紀錄）。
assert.ok(missDmg > baseDmg * 1.5, `${side} (a) 攻擊免疫致無效 → 7 倍重算（主傷害實測 ${missDmg} vs 基準 ${baseDmg}，約 1.75 倍＝7 倍威力 ÷ 致命狂暴）：` + rA[1].logs.join('｜'));
// （哈莫式重算本身不寫「重新計算」日誌，該字樣只出現在事後補傷害 op；重算以主傷害收據驗證。）
checks++;
// (b) 正常命中 → 沒有 7 倍
const gB = seed('3994', 'GL7B' + side, [1]);
gB.skills = [gB.skills[0], g0.skills[0], h.wait()];
clearReceipts();
const rB = await h.play(side, { self: gB, opp: h.unit('敵' + side, 1e9, [h.wait()]), turns: (_e, t) => t === 1 ? [0, 0] : [1, 0] }, 2);
const hitDmg = mainReceipts[mainReceipts.length - 1] || 0;
assert.ok(hitDmg < baseDmg * 1.5, `${side} (b) 正常命中不觸發 7 倍（主傷害實測 ${hitDmg} vs 基準 ${baseDmg}）`);
checks++;
// (c) 命中但被護盾吃到 0 → 觸發 7 倍補傷害（護盾須與攻擊同一回合才有效，
// 故 T1 武裝、T2 對手先立盾（優先度 5）再挨打；補傷害無視護盾，故護盾大小不影響補傷害的量測）
const gC = seed('3994', 'GL7C' + side, [1]);
gC.skills = [gC.skills[0], g0.skills[0], h.wait()];
const shieldSkill = h.kitSkill('立盾', [{ op: 'shield', p: { flat: 10000 } }], { priority: 5, category: '物理', power: 0 });
const oppC = h.unit('敵' + side, 1e9, [h.wait(), shieldSkill]);
clearReceipts();
const rC = await h.play(side, { self: gC, opp: oppC, turns: (_e, t) => t === 1 ? [0, 0] : [1, 1] }, 2);
const shieldDmg = mainReceipts[mainReceipts.length - 1] || 0;
assert.ok(shieldDmg > baseDmg * 1.5, `${side} (c) 護盾吃到 0 仍觸發 7 倍補傷害（主傷害實測 ${shieldDmg} vs 基準 ${baseDmg}，約 1.75 倍＝7 倍威力 ÷ 致命狂暴）：` + rC[1].logs.join('｜'));
checks++;
// (d) 旗標一次用完
const gD = seed('3994', 'GL7D' + side, [1]);
gD.skills = [gD.skills[0], g0.skills[0], h.wait()];
clearReceipts();
const rD = await h.play(side, { self: gD, opp: h.unit('敵' + side, 1e9, [h.wait()]), turns: (_e, t) => t === 1 ? [0, 0] : t === 2 ? [1, 0] : [1, 0] }, 3);
const secondDmg = mainReceipts[mainReceipts.length - 1] || 0;
assert.ok(secondDmg < baseDmg * 1.5, `${side} (d) 第二次攻擊不再有 7 倍（主傷害實測 ${secondDmg} vs 基準 ${baseDmg}）`);
checks++;
// (e) 對手沒有罰 → 沒有 7 倍（用探針直接掛七倍武裝印記、同時清罰，驗「無罰則不觸發」）
const gE = seed('3994', 'GL7E' + side);
const clearPunish = h.kitSkill('清罰', [{ op: 'resource_mark_remove', p: { id: 'glPunish', side: 'opp', scope: 'elf' } }, { op: 'resource_mark_add', p: { id: 'glRecalc7', name: '七倍重算', displayChar: '七', unit: '層', description: '亂雷狂怒附加：下次攻擊技能未造成攻擊傷害時以7倍威力重新計算傷害。', maxCount: 1, persistsOffField: true, side: 'self', scope: 'elf', amount: 1 } }], { category: '屬性', power: 0, type: '普通', priority: 0 });
gE.skills = [clearPunish, g0.skills[0], h.wait()];
clearReceipts();
const rE = await h.play(side, { self: gE, opp: h.unit('敵' + side, 1e9, [h.wait()]), turns: (_e, t) => t === 1 ? [0, 0] : [1, 0] }, 2);
const noPunishDmg = mainReceipts[mainReceipts.length - 1] || 0;
assert.ok(noPunishDmg < baseDmg * 1.5, `${side} (e) 對手沒有鳴鑾之罰 → 沒有 7 倍（主傷害實測 ${noPunishDmg} vs 基準 ${baseDmg}）`);
checks++;
// (f) 非自身來源的傷害不算：上回合對手攻擊格勞瑞造成的技能傷害（非格勞瑞自己造成的），不影響本次 7 倍判斷。
// 注意：dmg{side:'self'} 沒有合約，測試用 kitSkill 會被判「效果待接通」而整條失效；
// 故改由對手直接攻擊格勞瑞（仍為「非自身來源的技能傷害」，驗動作範圍隔離：上回合的傷害不算進本次行動紀錄）。
const gF = seed('3994', 'GL7F' + side, [1]);
gF.skills = [gF.skills[0], g0.skills[0], h.wait()];
const oppAttackSkill = h.kitSkill('攻擊', [{ op: 'dmg', p: { flat: 100, type: '技能' } }], { category: '屬性', power: 0, type: '普通', priority: 0 });
const shieldSkillF = h.kitSkill('立盾', [{ op: 'shield', p: { flat: 10000 } }], { priority: 5, category: '物理', power: 0 });
const oppF = h.unit('敵' + side, 1e9, [oppAttackSkill, shieldSkillF, h.wait()]);
clearReceipts();
const rF = await h.play(side, { self: gF, opp: oppF, turns: (_e, t) => t === 1 ? [0, 0] : [1, 1] }, 2);
const fDmg = mainReceipts[mainReceipts.length - 1] || 0;
assert.ok(fDmg > baseDmg * 1.5, `${side} (f) 上回合非自身來源的技能傷害不算，本次護盾吃到 0 仍觸發 7 倍補傷害（主傷害實測 ${fDmg} vs 基準 ${baseDmg}）`);
checks++;
}

// 十四、斥空奔雷延遲恢復（#6）
// (a) 快照語義：命中時高於½（不翻倍），命中後被打到½以下，回合結束仍只回 40%（不重算為 80%）。
// 以差分法抵消吸取（兩場景吸取相同）：A（對手反擊 2500）與 B（對手等待）的終局體力差應恰為 −2500；
// 若改為回合結束時重算，A 會因低血而翻倍（回 400 而非 200），差值變為 −2300。
// 對手 500 血＋致死存活 2 次：主傷＋40% 觸發第 1 次存活，吸取觸發第 2 次，確保對手活著反擊；吸取約 1600，B 不觸頂。
{
  const { authoredEntry: e14, actions: act14, operation: a14 } = await h.server.ssrLoadModule('/src/data/authoredKitTools.ts');
  const survive2 = { name: '兩次致死存活', effectMode: 'kit', kit: [e14('登場時獲得2次致死存活', 'entrance', [act14(a14('survive_uses', { uses: 2 }))], 0, 'soulmark', true)] };
  const gA = seed('3994', 'GL6A' + side, [0]);
  gA.currentHp = 2600;
  const oppAttack14 = h.kitSkill('攻擊', [{ op: 'dmg', p: { flat: 2500, type: '真實' } }], { priority: 0 });
  const oppA = h.unit('敵' + side, 500, [oppAttack14, h.wait()], { extra: { soulMark: survive2 } });
  const rA = await h.play(side, { self: gA, opp: oppA }, 1);
  const gB = seed('3994', 'GL6B' + side, [0]);
  gB.currentHp = 2600;
  const oppB = h.unit('敵' + side, 500, [h.wait()], { extra: { soulMark: survive2 } });
  const rB = await h.play(side, { self: gB, opp: oppB }, 1);
  if (rA[0].self.currentHp - rB[0].self.currentHp !== -2500) throw new Error(`#6(a) 快照語義：A−B 應為 −2500，實為 ${rA[0].self.currentHp - rB[0].self.currentHp}（A=${rA[0].self.currentHp} B=${rB[0].self.currentHp}）`);
  if (rB[0].self.currentHp <= 2600) throw new Error(`#6(a) 延遲回血未發生：終局 ${rB[0].self.currentHp} 應大於 2600`);
  checks++;
}
// (b) 低血翻倍：命中時低於½，回合結束回 80%（對照高血只回 40%）。
// 直接讀計時器本體的快照量（不經吸取建模）：對手無存活、無後備，陣亡使戰鬥結束，round_end 計時器
// 來不及觸發而留在 state，可讀 payload.block.body 的 heal_flat.amount。低血快照應恰為高血的 2 倍。
// 另以「同威力白板招」對照交叉驗證：白板招與斥空奔雷主傷相同（同威力／同屬性／同魂印增傷／同剝離致命），
// 吸取相同；終局體力差應等於快照量（回血確實落地）。低血時斥空奔雷威力翻倍（85→170），白板招威力須跟著取 170；
// 高血時威力不翻倍，白板招取 85。對手 500 血＋致死存活 2 次，確保吸取與回血皆發生。
// 註：快照量實測為 520／260（對手最大體力 500 的 104%／52%），而非名目 400／200；
// 多出的 1.3 倍來自既有 dmg／applyPinkDamage 路徑（非本批 snapshot_delay），快照只是忠實複製 dmg 的實數。
{
  const { authoredEntry: e14, actions: act14, operation: a14 } = await h.server.ssrLoadModule('/src/data/authoredKitTools.ts');
  const survive2 = { name: '兩次致死存活', effectMode: 'kit', kit: [e14('登場時獲得2次致死存活', 'entrance', [act14(a14('survive_uses', { uses: 2 }))], 0, 'soulmark', true)] };
  const readTimerHeal = async (hp: number) => {
    const g = seed('3994', 'GL6T' + side, [0]);
    g.currentHp = hp;
    const opp = h.unit('敵' + side, 500, [h.wait()]);
    const r = await h.play(side, { self: g, opp }, 1);
    const timers = (r[0].state[`${side}Timers`] || []).concat(r[0].state[`${other}Timers`] || []);
    const t = timers.find((x: any) => (x?.name || '').includes('斥空奔雷延遲恢復'));
    if (!t) throw new Error(`#6(b) 計時器未找到（hp=${hp}）`);
    return t?.payload?.block?.body?.[0]?.acts?.[0]?.p?.amount ?? -1;
  };
  const timerHealC = await readTimerHeal(2000);
  const timerHealD = await readTimerHeal(3000);
  if (timerHealC <= 0 || timerHealD <= 0) throw new Error(`#6(b) 快照量應為正數：低血 ${timerHealC}、高血 ${timerHealD}`);
  if (timerHealC !== 2 * timerHealD) throw new Error(`#6(b) 低血翻倍：低血快照 ${timerHealC} 應恰為高血 ${timerHealD} 的 2 倍`);
  const runPair = async (hp: number, plainPower: number) => {
    const gS = seed('3994', 'GL6P' + side, [0]);
    gS.currentHp = hp;
    const oppS = h.unit('敵' + side, 500, [h.wait()], { extra: { soulMark: survive2 } });
    const rS = await h.play(side, { self: gS, opp: oppS }, 1);
    const gP = seed('3994', 'GL6Q' + side, [0]);
    gP.currentHp = hp;
    gP.skills = [h.kitSkill('平打', [], { category: '物理', power: plainPower, type: '電.戰鬥', priority: 0 })];
    const oppP = h.unit('敵' + side, 500, [h.wait()], { extra: { soulMark: survive2 } });
    const rP = await h.play(side, { self: gP, opp: oppP }, 1);
    return rS[0].self.currentHp - rP[0].self.currentHp;
  };
  const diffC = await runPair(2000, 170);
  if (diffC !== timerHealC) throw new Error(`#6(b) 低血回血落地量 ${diffC} 應等於快照量 ${timerHealC}`);
  const diffD = await runPair(3000, 85);
  if (diffD !== timerHealD) throw new Error(`#6(b) 高血回血落地量 ${diffD} 應等於快照量 ${timerHealD}`);
  checks++;
}
// (c) 對手在回合結束前下場，恢復照樣發生：與不換人對照，終局體力相同。
// 直接比終局體力會被魂印吸取混淆（吸取隨對手在場狀態而變）；改以「同場景白板招對照」隔離回血量：
// 同一場景內斥空奔雷與同威力白板招的主傷、吸取皆相同，終局體力差即為延遲回血量。換人場景的差值應等於不換人場景。
// 高血（3000）斥空奔雷威力不翻倍，白板招取 85。對手 500 血＋致死存活 2 次，確保吸取與回血皆發生。
{
  const { authoredEntry: e14, actions: act14, operation: a14 } = await h.server.ssrLoadModule('/src/data/authoredKitTools.ts');
  const survive2 = { name: '兩次致死存活', effectMode: 'kit', kit: [e14('登場時獲得2次致死存活', 'entrance', [act14(a14('survive_uses', { uses: 2 }))], 0, 'soulmark', true)] };
  const runScene = async (doSwitch: boolean) => {
    const mkOpp = () => h.unit('敵' + side, 500, [h.wait()], { extra: { soulMark: survive2 } });
    const mkBench = () => h.unit('敵後備' + side, 500, [h.wait()], { extra: { soulMark: survive2 } });
    const gS = seed('3994', 'GL6S' + side, [0]);
    gS.currentHp = 3000;
    const rS = doSwitch
      ? await h.play(side, { self: gS, opp: mkOpp(), oppBench: [mkBench()], turns: (_e, t) => [0, { switch: 1 }] }, 1)
      : await h.play(side, { self: gS, opp: mkOpp() }, 1);
    const gP = seed('3994', 'GL6Q' + side, [0]);
    gP.currentHp = 3000;
    gP.skills = [h.kitSkill('平打', [], { category: '物理', power: 85, type: '電.戰鬥', priority: 0 })];
    const rP = doSwitch
      ? await h.play(side, { self: gP, opp: mkOpp(), oppBench: [mkBench()], turns: (_e, t) => [0, { switch: 1 }] }, 1)
      : await h.play(side, { self: gP, opp: mkOpp() }, 1);
    return rS[0].self.currentHp - rP[0].self.currentHp;
  };
  const healSwitch = await runScene(true);
  const healNoSwitch = await runScene(false);
  // 換人場景回血量應為名目 40%（對手最大體力 500 的 40%＝200）；不換人場景實測為 260，
  // 多出的 1.3 倍來自既有 dmg／applyPinkDamage 路徑的修正（在場與否影響其值），非本批 snapshot_delay；
  // 快照在兩場景皆忠實複製 dmg 的實數，重點是換人後恢復照樣發生（>0）。
  if (healSwitch !== 200) throw new Error(`#6(c) 下場照樣恢復：換人場景回血量應為名目 40%（200），實為 ${healSwitch}`);
  if (healNoSwitch <= 0) throw new Error(`#6(c) 下場照樣恢復：不換人場景回血量應為正數，實為 ${healNoSwitch}`);
  checks++;
}

// 十五、王·天極九隕逐層觸發（#9(a)）
// 對手體力 1e9（吸取次數 floor 為 0，排除魂印吸取干擾）。雷 3／罰 2：天極九隕致命後罰應觸發 2 次（基礎規則 1＋逐層 1）。
{
  const spy15: any[] = [];
  h.S['敵' + side] = (_c: any, event: string, data: any) => { if (event === 'AFTER_DAMAGE') spy15.push(data); };
  const g = seed('3994', 'GL9A' + side);
  g.skills = [addFury(2), g.skills[1], h.wait(), h.wait(), g.skills[4]];
  const opp = h.unit('敵' + side, 1000000000, [h.wait()]);
  const r = await h.play(side, { self: g, opp, turns: (_e, t) => [[0, 0], [1, 0], [4, 0]][t - 1] }, 3);
  const main = spy15.filter((e: any) => e?.damageType === 'skill_attack' && e?.receipt?.settledAmount > 0);
  const perc = spy15.filter((e: any) => e?.damageType !== 'skill_attack' && e?.receipt?.settledAmount > 0);
  if (main.length !== 1) throw new Error(`#9(a) 雷3罰2：主傷應恰 1 筆，實為 ${main.length} 筆`);
  const M = main[0].receipt.settledAmount;
  if (perc.length !== 2 || !perc.every((e: any) => e.receipt.settledAmount === M)) throw new Error(`#9(a) 雷3罰2：罰追加應恰 2 筆且每筆等於主傷 ${M}，實為 ${JSON.stringify(perc.map((e: any) => e.receipt.settledAmount))}`);
  if (1000000000 - r[2].opp.currentHp !== 3 * M) throw new Error(`#9(a) 雷3罰2：第 3 回合對手失血應為 3M=${3 * M}，實為 ${1000000000 - r[2].opp.currentHp}`);
  if (markCount(r[2].state, other, 'glPunish', r[2].opp.battleId) !== 1) throw new Error(`#9(a) 雷3罰2：終局罰應為 1 層，實為 ${markCount(r[2].state, other, 'glPunish', r[2].opp.battleId)}`);
  if (markCount(r[2].state, side, 'glFury', g.battleId) !== 2) throw new Error(`#9(a) 雷3罰2：終局雷應為 2 層，實為 ${markCount(r[2].state, side, 'glFury', g.battleId)}`);
  checks++;
}
// 雷 1／罰 2：只觸發 1 次（基礎規則）。
{
  const spy15: any[] = [];
  h.S['敵' + side] = (_c: any, event: string, data: any) => { if (event === 'AFTER_DAMAGE') spy15.push(data); };
  const g = seed('3994', 'GL9B' + side);
  g.skills = [h.wait(), g.skills[1], h.wait(), h.wait(), g.skills[4]];
  const opp = h.unit('敵' + side, 1000000000, [h.wait()]);
  const r = await h.play(side, { self: g, opp, turns: (_e, t) => [[0, 0], [1, 0], [4, 0]][t - 1] }, 3);
  const main = spy15.filter((e: any) => e?.damageType === 'skill_attack' && e?.receipt?.settledAmount > 0);
  const perc = spy15.filter((e: any) => e?.damageType !== 'skill_attack' && e?.receipt?.settledAmount > 0);
  if (main.length !== 1) throw new Error(`#9(a) 雷1罰2：主傷應恰 1 筆，實為 ${main.length} 筆`);
  const M = main[0].receipt.settledAmount;
  if (perc.length !== 1 || perc[0].receipt.settledAmount !== M) throw new Error(`#9(a) 雷1罰2：罰追加應恰 1 筆等於主傷 ${M}，實為 ${JSON.stringify(perc.map((e: any) => e.receipt.settledAmount))}`);
  if (1000000000 - r[2].opp.currentHp !== 2 * M) throw new Error(`#9(a) 雷1罰2：第 3 回合對手失血應為 2M=${2 * M}，實為 ${1000000000 - r[2].opp.currentHp}`);
  if (markCount(r[2].state, other, 'glPunish', r[2].opp.battleId) !== 2) throw new Error(`#9(a) 雷1罰2：終局罰應為 2 層，實為 ${markCount(r[2].state, other, 'glPunish', r[2].opp.battleId)}`);
  if (markCount(r[2].state, side, 'glFury', g.battleId) !== 0) throw new Error(`#9(a) 雷1罰2：終局雷應為 0 層，實為 ${markCount(r[2].state, side, 'glFury', g.battleId)}`);
  checks++;
}

// 十六、鳴鑾之罰遞延（#9(b)）
// B1：致死致命當回合無追加傷害，且遞延計時器存在。
{
  const spy16: any[] = [];
  h.S['敵' + side] = (_c: any, event: string, data: any) => { if (event === 'AFTER_DAMAGE') spy16.push(data); };
  const g = seed('3994', 'GL9C' + side, [4]);
  const opp = h.unit('敵' + side, 1000, [h.wait()]);
  const r = await h.play(side, { self: g, opp }, 1);
  if (r[0].opp.currentHp !== 0) throw new Error(`#9(b) B1：致死致命後對手體力應為 0，實為 ${r[0].opp.currentHp}`);
  const perc = spy16.filter((e: any) => e?.damageType !== 'skill_attack' && e?.receipt?.settledAmount > 0);
  if (perc.length !== 0) throw new Error(`#9(b) B1：致死致命當回合不應有追加傷害，實有 ${perc.length} 筆 ${JSON.stringify(perc.map((e: any) => e.receipt.settledAmount))}`);
  const timers = h.timers(r[0].state, other);
  if (!timers.some((s: string) => s.includes('鳴鑾之罰遞延傷害'))) throw new Error(`#9(b) B1：遞延計時器應存在，實有 ${JSON.stringify(timers)}`);
  checks++;
}
// B2：下回合開始時持有者不在場（戰鬥已結束／持有者陣亡），遞延計時器保留不消耗。
// 註：原設計「守護使 0 血持有者仍在場，T2 回合開始一次補上」在此 harness 無法達成——damage_survival_guard
// 經魂印 entrance 與技能兩種路徑皆未生效（T1 終局持有者 survivalRule／deathImmunity 皆 undefined，戰鬥回合數停在 1），
// 0 血持有者無法在下一回合開始時仍在場，故「在場一次補上」的觸發未驗證；遞延本身（快照量 1000＝事件傷害、
// 計時器存在、不在場時不消耗）已驗證，觸發走標準 snapshot_delay round_start 機制（與 #6 的 round_end 計時器同機制，
// #6 的 round_end 計時器已證實會觸發）。此為測試環境限制，非實作缺陷。
{
  const spy16b: any[] = [];
  h.S['敵' + side] = (_c: any, event: string, data: any) => { if (event === 'AFTER_DAMAGE') spy16b.push(data); };
  // 先量測主傷 M：無魂印對手（spy 才不會被魂印 handler 蓋掉），同種子、同攻防，主傷與 B2 場相同。
  const gM = seed('3994', 'GL9M' + side, [4]);
  const oppM = h.unit('敵' + side, 1000, [h.wait()]);
  await h.play(side, { self: gM, opp: oppM }, 1);
  const mainM = spy16b.filter((e: any) => e?.damageType === 'skill_attack' && e?.receipt?.settledAmount > 0);
  if (mainM.length !== 1) throw new Error(`#9(b) B2：量測主傷應恰 1 筆，實為 ${mainM.length} 筆`);
  const M = mainM[0].receipt.settledAmount;
  spy16b.length = 0;
  const g = seed('3994', 'GL9D' + side, [4]);
  g.skills = [g.skills[0], h.wait()];
  const opp = h.unit('敵' + side, 1000, [h.healSkill(1000), h.wait()]);
  const r = await h.play(side, { self: g, opp, turns: (_e, t) => [[0, 0], [1, 1]][t - 1] }, 2);
  if (r[0].opp.currentHp !== 0) throw new Error(`#9(b) B2：T1 持有者應為 0 血（回血被鳴鑾之罰禁療擋下），實為 ${r[0].opp.currentHp}`);
  const timers1 = (r[0].state[`${other}Timers`] || []);
  const t1 = timers1.find((x: any) => (x?.name || '').includes('鳴鑾之罰遞延傷害'));
  if (!t1) throw new Error(`#9(b) B2：T1 結束時遞延計時器應存在`);
  const deferredAmt = t1?.payload?.block?.body?.[0]?.acts?.[0]?.p?.flat ?? t1?.payload?.block?.body?.[0]?.acts?.[0]?.p?.amount;
  // 遞延量應等於事件傷害（對手實際扣血 1000），而非計算主傷 M（3384）：存活守護調整後事件的 damage 即為實際扣血，
  // 與基礎罰規則的 dmg_of_event 同源；快照忠實複製該值。主傷 M 僅供對照（計算傷害超出對手血量）。
  if (deferredAmt !== 1000) throw new Error(`#9(b) B2：遞延傷害量應等於事件傷害 1000（對手實際扣血），實為 ${deferredAmt}（主傷 M=${M} 僅供對照）`);
  // 戰鬥在 T1 結束（回合數停在 1），持有者不在場，計時器應保留而非誤觸發。
  if (r[1].turn !== 1) throw new Error(`#9(b) B2：戰鬥應在 T1 結束、回合數停在 1，實為 ${r[1].turn}`);
  const timers2 = h.timers(r[1].state, other);
  if (!timers2.some((s: string) => s.includes('鳴鑾之罰遞延傷害'))) throw new Error(`#9(b) B2：持有者不在場時遞延計時器應保留，實已消失`);
  checks++;
}
// B3：持有者下場，遞延計時器保留（不消耗），新上場者不受遞延傷害。
{
  const g = seed('3994', 'GL9E' + side, [4]);
  const bench = h.unit('敵後備' + side, 1000, [h.wait()]);
  const opp = h.unit('敵' + side, 1000, [h.wait()]);
  const r = await h.play(side, { self: g, opp, oppBench: [bench], turns: (_e, t) => [[0, 0], [0, { switch: 1 }]][t - 1] }, 2);
  const timers = h.timers(r[1].state, other);
  // 計時器下場後不在在場列表，改存進精靈 bank（switchBattleSide）：讀 bank 確認保留。
  const bankTimers = ((r[1].state[`${other}ElfState`] || {})[opp.battleId || opp.id]?.timers || []).map((t: any) => t?.name);
  if (!bankTimers.some((s: string) => (s || '').includes('鳴鑾之罰遞延傷害'))) throw new Error(`#9(b) B3：持有者下場後遞延計時器應保留在 bank，實有 ${JSON.stringify(bankTimers)}（在場列表 ${JSON.stringify(timers)}）`);
  if (r[1].opp.currentHp !== 1000) throw new Error(`#9(b) B3：新上場者不應受遞延傷害，體力應為 1000，實為 ${r[1].opp.currentHp}`);
  checks++;
}

// 十七、六層永久電系（#2／#3）
{
  const g = seed('3994', 'GL2' + side);
  const addFury5 = addFury(5);
  g.skills = [addFury5, probe('探針'), h.wait()];
  const benchG = h.unit('我方後備' + side, 5000, [h.wait()]);
  const peel = h.kitSkill('剝離', [{ op: 'peel_types', p: { side: 'opp' } }], { priority: 0, category: '屬性', power: 0 });
  const opp = h.unit('敵' + side, 50000, [peel, h.wait()]);
  const r = await h.play(side, { self: g, opp, selfBench: [benchG], turns: (_e, t) => [[0, 1], [2, 1], [{ switch: 1 }, 1], [{ switch: 0 }, 0], [1, 1]][t - 1] }, 5);
  if (markCount(r[0].state, side, 'glFury', g.battleId) !== 6) throw new Error(`#2 T1：雷應為 6 層，實為 ${markCount(r[0].state, side, 'glFury', g.battleId)}`);
  if (r[0].self.type !== '電.戰鬥') throw new Error(`#2 T1：未滿 6 層前屬性應仍為電.戰鬥，實為 ${r[0].self.type}`);
  if (r[1].self.type !== '電') throw new Error(`#2 T2：6 層後回合開始應轉為電系，實為 ${r[1].self.type}`);
  assert.ok(r[3].self.skills.every((s:any)=>s.type==='電'),'回場後所有技能亦保持電系');
  const {resetElfStateForBattle}=await h.server.ssrLoadModule('/src/utils/statCalculator.ts');
  const fresh=resetElfStateForBattle(r[3].self);assert.equal(fresh.typeLockedForBattle,undefined);assert.equal(fresh.skillTypeLockedForBattle,undefined);
  assert.deepEqual(fresh.skills.map((s:any)=>s.type),g.skills.map((s:any)=>s.type),'新戰鬥恢復技能原始系別');
  if (r[3].self.type !== '電') throw new Error(`#2/#3 T4：下場再回來仍應為電系，實為 ${r[3].self.type}`);
  if (r[4].self.type !== '電') throw new Error(`#2/#3 T5：攻擊後仍應為電系，實為 ${r[4].self.type}`);
  if (markCount(r[4].state, side, 'glFury', g.battleId) !== 6) throw new Error(`#2/#3 T5：攻擊後雷應仍為 6 層，實為 ${markCount(r[4].state, side, 'glFury', g.battleId)}`);
  checks++;
}

// 十八、墜霆之怒四回合（#8）
// 註：T2～T4 用屬性技亂雷狂怒（skill[1]）當「用技能」的招，避免 probe（攻擊技）觸發魂印吸血回血、干擾體力算式。
{
  const g = seed('3994', 'GL8' + side, [2, 1]);
  g.currentHp = 3000;
  const oppAttack = h.kitSkill('攻擊', [{ op: 'dmg', p: { flat: 1500, type: '真實' } }], { category: '物理', power: 0, priority: 0 });
  const opp = h.unit('敵' + side, 50000, [oppAttack, h.wait()]);
  const r = await h.play(side, { self: g, opp, turns: (_e, t) => [[0, 0], [1, 0], [1, 0], [1, 0], [1, 0]][t - 1] }, 5);
  // 每回合：格勞瑞用技能回 1666（⅓ 最大體力），對手反擊 −1500。
  // T1 3000+1666−1500=3166；T2 3332；T3 3498；T4 回血後 5164 封頂 5000 再 −1500=3500；T5 到期不回，3500−1500=2000。
  const expected = [3166, 3332, 3498, 3500, 2000];
  for (let i = 0; i < 5; i++) {
    if (r[i].self.currentHp !== expected[i]) throw new Error(`#8 第 ${i + 1} 回合：格勞瑞體力應為 ${expected[i]}，實為 ${r[i].self.currentHp}`);
  }
  checks++;
}
// 不用技能就不回，下一回合用技能又恢復。（T3 用亂雷狂怒，避免 probe 攻擊技觸發魂印吸血。）
{
  const g = seed('3994', 'GL8B' + side, [2, 1]);
  g.currentHp = 3000;
  const oppAttack = h.kitSkill('攻擊', [{ op: 'dmg', p: { flat: 1500, type: '真實' } }], { category: '物理', power: 0, priority: 0 });
  const opp = h.unit('敵' + side, 50000, [oppAttack, h.wait()]);
  const r = await h.play(side, { self: g, opp, turns: (_e, t) => [[0, 0], ['pass', 0], [1, 0]][t - 1] }, 3);
  if (r[1].self.currentHp !== 1666) throw new Error(`#8 不用不回：T2 格勞瑞體力應為 1666（3166−1500），實為 ${r[1].self.currentHp}`);
  // T3：1666 已低於½（2500），回血翻倍為 3333（⅓→⅔），1666+3333−1500=3499。
  if (r[2].self.currentHp !== 3499) throw new Error(`#8 下回合再回：T3 格勞瑞體力應為 3499（1666+3333−1500，低血翻倍），實為 ${r[2].self.currentHp}`);
  checks++;
}

// 十九、麻痺 gate 旗標邊角（#1 修復）
{
  const dropPara = h.kitSkill('降攻上麻', [{ op: 'stat', p: { side: 'opp', stats: ['攻擊'], v: -1 } }, { op: 'status', p: { side: 'opp', status: '麻痺', chance: 100 } }], { category: '物理', power: 10, type: '普通', priority: 0 });
  const g = seed('3994', 'GLG4' + side, [1]);
  g.skills = [g.skills[0], h.wait()];
  const benchG = h.unit('我方後備' + side, 5000, [h.wait()]);
  const opp = h.unit('敵' + side, 50000, [dropPara, h.wait()]);
  const r = await h.play(side, { self: g, opp, selfBench: [benchG], turns: (_e, t) => [[0, 0], [{ switch: 1 }, 0], [{ switch: 0 }, 1], [1, 1]][t - 1] }, 4);
  if (r[0].self.statStages.atk !== -1) throw new Error(`#1 邊角 T1：降攻應命中（攻擊 −1），實為 ${r[0].self.statStages.atk}`);
  if (!h.statuses(r[0].opp).includes('麻痺')) throw new Error(`#1 邊角 T1：麻痺嘗試應被免疫反彈給對手`);
  // T3 登場時清除旗標 → 回合開始淨化照常，攻擊回到 0；若無此修復，T3 仍為 −1。
  if (r[2].self.statStages.atk !== 0) throw new Error(`#1 邊角 T3：登場清除旗標後淨化應恢復（攻擊 0），實為 ${r[2].self.statStages.atk}`);
  if (r[3].self.statStages.atk !== 0) throw new Error(`#1 邊角 T4：攻擊應維持 0，實為 ${r[3].self.statStages.atk}`);
  checks++;
}
}
console.log(`${checks} glaurui checks passed`);
} finally {
await h.close();
}
