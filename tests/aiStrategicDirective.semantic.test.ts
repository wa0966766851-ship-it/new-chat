// 戰略規劃師模式：開局定式、平時零延遲、失算備案切換與批次決策解析驗證（2026-12-14）。
import assert from 'node:assert/strict';
import {
  buildLocalDirective,
  directiveAdjustment,
  shouldReplan,
  switchToFallbackPlan,
} from '../src/battle/ai/strategicDirective';
import { geminiStrategicPlan } from '../server/battleAI/geminiDecision';
import { createAssistedAIClient } from '../src/battle/ai/assistedClient';
import { fallbackDecision } from '../src/battle/ai/decision';
import { DEFAULT_AI_SETTINGS } from '../src/battle/ai/settings';
import type { DecisionRequest } from '../src/battle/ai/types';

const mkElf = (id: string, hp = 1000, power = 150, extra: any = {}): any => ({
  id,
  battleId: id,
  name: id,
  type: '普通',
  currentHp: hp,
  maxHp: 1000,
  calculatedStats: { hp: 1000, atk: 320, def: 260, spatk: 200, spdef: 260, speed: 300 },
  statStages: {},
  skills: [
    { name: '重擊', category: '物理', type: '普通', power, pp: 5, maxPp: 5, priority: 0, description: '' },
    { name: '強化之舞', category: '屬性', type: '普通', power: 0, pp: 5, maxPp: 5, priority: 0, description: '全屬性+1' },
  ],
  ...extra,
});

const mkState = (turn = 1, p1Hp = 1000, coreAlive = true): any => {
  const core1 = mkElf('core1', p1Hp, 160);
  const filler = mkElf('filler1', 150, 90);
  const foe1 = mkElf('foe1', 900, 140);
  return {
    turnNumber: turn,
    phase: 'p1_select',
    p1: coreAlive ? core1 : filler,
    p2: foe1,
    p1Team: [coreAlive ? core1 : mkElf('core1', 0, 160), filler, mkElf('t3', 1000, 120)],
    p2Team: [foe1, mkElf('f2', 1000, 120), mkElf('f3', 1000, 120)],
    p1ActiveIndex: coreAlive ? 0 : 1,
    p2ActiveIndex: 0,
    p1Timers: [],
    p2Timers: [],
    p1Marks: [],
    p2Marks: [],
    battleLog: [],
  };
};

// 1. 本地預設指令書 + 核心藥劑止損 + 開局定式加分
const s1 = mkState(1, 1000, true);
const dir = buildLocalDirective(s1, 'p1');
assert.ok(dir.coreElfIds.includes('core1'), '應辨識出高戰力核心精靈');
assert.equal(dir.activePlan, 'A');

const fodderState = mkState(2, 1000, false); // 目前在場的是殘血 filler1 (非核心)
const healPenalty = directiveAdjustment(fodderState, 'p1', { kind: 'item', id: 'hp_300' }, dir);
assert.ok(healPenalty.bonus < 0, '非核心殘血應抑制使用高階回復藥劑');

const coreLowState = mkState(2, 300, true); // 核心殘血
const healBoost = directiveAdjustment(coreLowState, 'p1', { kind: 'item', id: 'hp_300' }, dir);
assert.ok(healBoost.bonus > 0, '核心殘血應優先給予回復加權');

const setupBoost = directiveAdjustment(s1, 'p1', { kind: 'skill', slot: 1 }, {
  ...dir,
  planA: { ...dir.planA, openingFocus: 'setup_sweep' },
});
assert.ok(setupBoost.bonus > 0, '開局定式 setup_sweep 應鼓勵強化技能');

// 2. 失算偵測器（核心陣亡 + 冷卻期保護 + 殘局反轉）
const noCooldown = shouldReplan({
  currState: mkState(2, 1000, false),
  side: 'p1',
  directive: dir, // lastReplanTurn = 1, 間隔僅 1 回合
  prevCoreAliveIds: ['core1'],
});
assert.equal(noCooldown.trigger, false, '冷卻期間（< 3 回合）不應頻繁重規劃');

const coreLossTrigger = shouldReplan({
  currState: mkState(4, 1000, false),
  side: 'p1',
  directive: dir,
  prevCoreAliveIds: ['core1'],
});
assert.equal(coreLossTrigger.trigger, true);
assert.equal(coreLossTrigger.code, 'core_loss');

const phaseShiftTrigger = shouldReplan({
  currState: { ...mkState(40, 800, true), p1Team: [mkElf('core1', 800), mkElf('t2', 0), mkElf('t3', 0)] },
  side: 'p1',
  directive: { ...dir, planA: { ...dir.planA, style: 'defensive' } },
});
assert.equal(phaseShiftTrigger.trigger, true);
assert.equal(phaseShiftTrigger.code, 'phase_shift');

const fallbackDir = switchToFallbackPlan(dir, 4, '測試切換');
assert.equal(fallbackDir.activePlan, 'B');

// 3. geminiStrategicPlan 單次批次多題解析（Mock fetch）
let sentBody: any;
const mockFetch: any = async (_url: string, init: any) => {
  sentBody = JSON.parse(init.body);
  return {
    ok: true,
    json: async () => ({
      answers: {
        plan_a_style: { type: 'choice', choice: 'aggressive', confidence: 0.9 },
        plan_b_style: { type: 'choice', choice: 'disruptive', confidence: 0.8 },
        risk_mode: { type: 'choice', choice: 'balanced', confidence: 0.85 },
        opening_focus: { type: 'choice', choice: 'setup_sweep', confidence: 0.88 },
        starter_index: { type: 'choice', choice: '0', confidence: 0.92 },
        core_0: { type: 'choice', choice: 'yes', confidence: 0.95 },
        core_1: { type: 'choice', choice: 'no', confidence: 0.2 },
        ban_0: { type: 'choice', choice: 'yes', confidence: 0.9 },
        ban_1: { type: 'choice', choice: 'no', confidence: 0.3 },
      },
      usage: { total_input_tokens: 420 },
    }),
  };
};

const planResult = await geminiStrategicPlan(
  'AIzaSyDummyKeyForTest1234567890',
  {
    phase: 'ban',
    ownTeam: [{ id: 'core1', name: '核心1', type: '聖靈' }, { id: 'filler1', name: '炮灰', type: '普通' }],
    opponentTeam: [{ id: 'foe1', name: '強敵', type: '混沌' }, { id: 'f2', name: '雜魚', type: '普通' }],
  },
  5000,
  undefined,
  mockFetch,
);
assert.ok(sentBody.questions.plan_a_style && sentBody.questions.ban_0, 'Decisions API 應在單次請求包含多題');
assert.equal(planResult.planAStyle, 'aggressive');
assert.equal(planResult.planBStyle, 'disruptive');
assert.deepEqual(planResult.coreElfIds, ['core1']);
assert.equal(planResult.banPriority[0], 'foe1');
// 2026-12-14：只送已驗證的 choice 題型；開局簡報含威脅排序與應對分工。
assert.ok(Object.values(sentBody.questions).every((q: any) => q.type === 'choice'), '題型一律為 choice');
const opening = await geminiStrategicPlan('AIzaSyDummyKeyForTest1234567890', {
  phase: 'opening',
  ownTeam: [{ id: 'core1', name: '核心1', type: '聖靈' }, { id: 'filler1', name: '炮灰', type: '普通' }],
  opponentTeam: [{ id: 'foe1', name: '強敵', type: '混沌' }, { id: 'f2', name: '雜魚', type: '普通' }],
}, 5000, undefined, (async (_u: string, init: any) => { sentBody = JSON.parse(init.body); return { ok: true, json: async () => ({ answers: {
  threat_0: { type: 'choice', choice: 'high', confidence: 0.9 }, threat_1: { type: 'choice', choice: 'low', confidence: 0.8 },
  answer_0: { type: 'choice', choice: '1', confidence: 0.7 }, answer_1: { type: 'choice', choice: '0', confidence: 0.6 },
} }) }; }) as any);
assert.ok(sentBody.questions.threat_0 && sentBody.questions.answer_0 && !sentBody.questions.ban_0);
assert.deepEqual(opening.threatIds, ['foe1', 'f2']);
assert.deepEqual(opening.answers, { foe1: 'filler1', f2: 'core1' });

// 4. AssistedAIClient 在 strategic 模式下：開局打 1 次 plan，平時回合 0 次遠端呼叫，失算再切 Plan B
const calledRoutes: string[] = [];
const fakeLocal = {
  start() {},
  dispose() {},
  async decide(req: DecisionRequest) {
    return fallbackDecision(req);
  },
};
const fakeProvider = async (route: string, body: any) => {
  calledRoutes.push(`${route}:${body?.input?.phase}`);
  return {
    planAStyle: 'aggressive',
    planBStyle: 'disruptive',
    risk: 'balanced',
    openingFocus: 'setup_sweep',
    coreElfIds: ['core1'],
    starterIndex: 0,
    banPriority: [],
  };
};

const client = createAssistedAIClient(fakeLocal as any, fakeProvider as any, () => true);
const baseReq: DecisionRequest = {
  state: mkState(1, 1000, true),
  side: 'p1',
  settings: { ...DEFAULT_AI_SETTINGS, mode: 'heuristic', modelEnabled: true, modelMode: 'strategic' },
  seed: 1,
};

await client.decide(baseReq);
await new Promise(r => setTimeout(r, 20)); // 等待背景開局規劃完成
assert.deepEqual(calledRoutes, ['plan:opening'], '開局僅應發送 1 次批次規劃');

// 第 2 回合正常推進，不應觸發遠端請求
await client.decide({ ...baseReq, state: mkState(2, 950, true) });
assert.equal(calledRoutes.length, 1, '平時回合遠端呼叫次數應為 0');

// 第 4 回合發生核心陣亡（超過 3 回合冷卻），本地應立即切至 Plan B 並觸發 1 次 replan
const r4 = await client.decide({ ...baseReq, state: mkState(4, 1000, false) });
await new Promise(r => setTimeout(r, 20));
assert.ok(r4.replanTriggered, '應標記觸發重規劃原因');
assert.deepEqual(calledRoutes, ['plan:opening', 'plan:replan'], '失算時才觸發緊急重規劃');

client.dispose();
console.log('AI 戰略規劃師（開局定式、平時零延遲、失算備案切換、批次問答）全部驗證通過');
