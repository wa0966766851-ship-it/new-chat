// NONO 俯視戰場（2026-12-14）：威脅排序與應對分工、開戰前預取簡報、選禁合併。
import assert from 'node:assert/strict';
import { buildLocalDirective, directiveAdjustment, localBattleMap } from '../src/battle/ai/strategicDirective';
import { prefetchStrategicPlan, cachedStrategicPlan, briefTeam, mergeBans, clearStrategicPlanCache } from '../src/battle/ai/strategicPrefetch';
import { writeAISettings, cleanAIName, DEFAULT_AI_NAME, readAISettings } from '../src/battle/ai/settings';

const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };

const elf = (id: string, type: string, skillType: string, hp = 1000, extra: any = {}): any => ({
  id, battleId: id, name: id, type, currentHp: hp, maxHp: 1000,
  calculatedStats: { hp: 1000, atk: 300, def: 260, spatk: 300, spdef: 260, speed: 300 }, statStages: {},
  skills: [{ name: skillType + '擊', category: '特殊', type: skillType, power: 120, pp: 10, maxPp: 10, priority: 0, description: '' }], ...extra,
});

// 1. 名稱：預設 NONO，可改名，空白回到 NONO
assert.equal(cleanAIName(''), DEFAULT_AI_NAME);
assert.equal(cleanAIName('  小諾 '), '小諾');
assert.equal(cleanAIName('<b>超長的名字一二三四五六七八</b>').length <= 12, true);
writeAISettings({ ...readAISettings(), name: '小諾' });
assert.equal(readAISettings().name, '小諾');
writeAISettings({ ...readAISettings(), name: '' });
assert.equal(readAISettings().name, 'NONO');

// 2. 本地戰略圖：火系對手由水系應對；壓制我方全隊的對手威脅最高
const water = elf('water', '水', '水'), grass = elf('grass', '草', '草'), normal = elf('normal', '普通', '普通');
const fire = elf('fire', '火', '火'), rock = elf('rock', '普通', '普通');
const map = localBattleMap([water, grass, normal], [rock, fire]);
assert.equal(map.answers.fire, 'water', '火系由水系應對');
assert.equal(map.threatIds[0], 'fire', '壓制我方草系的火系威脅較高');

// 3. 指令書：面對頭號威脅且指定應對者健康 → 換上指定應對者加分
const state: any = { turnNumber: 5, phase: 'p1_select', p1: grass, p2: fire, p1Team: [grass, water, normal], p2Team: [fire, rock],
  p1ActiveIndex: 0, p2ActiveIndex: 0, p1RegistryState: {}, p2RegistryState: {}, logs: [] };
const dir = buildLocalDirective(state, 'p1');
assert.equal(dir.answers.fire, 'water');
const toWater = directiveAdjustment(state, 'p1', { kind: 'switch', index: 1 } as any, dir);
assert.ok(toWater.bonus > 0 && /應對/.test(toWater.reason || ''), '換上指定應對者');
assert.equal(directiveAdjustment(state, 'p1', { kind: 'switch', index: 2 } as any, dir).bonus, 0, '其他換人不加分');

// 4. 開戰前預取：只送一次，戰鬥中依位置換成戰鬥 id
clearStrategicPlanCache();
let calls = 0;
const fake = async (_route: string, body: any) => { calls++; return { coreElfIds: [body.input.ownTeam[0].id], threatIds: [body.input.opponentTeam[1].id], answers: { [body.input.opponentTeam[1].id]: body.input.ownTeam[1].id } }; };
writeAISettings({ ...readAISettings(), modelEnabled: true, modelMode: 'strategic' });
const pre = (e: any) => ({ ...e, battleId: undefined, id: 'base-' + e.id });
assert.equal(prefetchStrategicPlan([grass, water].map(pre), [rock, fire].map(pre), fake as any), true);
assert.equal(prefetchStrategicPlan([grass, water].map(pre), [rock, fire].map(pre), fake as any), false, '同陣容不重複送出');
const plan = await cachedStrategicPlan(briefTeam([grass, water]), briefTeam([rock, fire]))!;
assert.equal(calls, 1);
assert.deepEqual(plan.coreElfIds, ['grass']);
assert.deepEqual(plan.threatIds, ['fire']);
assert.deepEqual(plan.answers, { fire: 'water' });
writeAISettings({ ...readAISettings(), modelEnabled: false });
assert.equal(prefetchStrategicPlan([grass], [rock], fake as any), false, '未開模型不預取');

// 5. 選禁合併：模型順位優先、只收對方池內 id、不足由本地補滿
assert.deepEqual(mergeBans(['x', 'b', 'zzz', 'b'], ['a', 'c', 'd'], ['a', 'b', 'c', 'd', 'x'], 3), ['x', 'b', 'a']);
assert.deepEqual(mergeBans(undefined, ['a', 'c', 'd'], ['a', 'c', 'd'], 3), ['a', 'c', 'd']);
console.log('NONO 戰略層：名稱、戰略圖、分工換人、預取與選禁合併通過');
