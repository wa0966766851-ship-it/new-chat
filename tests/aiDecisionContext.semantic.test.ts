// AI 決策上下文分桶保底與戰術準備文檔驗證（2026-12-14）。
import assert from 'node:assert/strict';
import { buildDecisionContext } from '../src/battle/ai/decisionContext';
import { DECISION_INSTRUCTIONS } from '../server/battleAI/geminiDecision';
import { actionKey, type CandidateReport, type DecisionReport, type DecisionRequest } from '../src/battle/ai/types';
import { DEFAULT_AI_SETTINGS } from '../src/battle/ai/settings';

const mkElf = (id: string, hp = 1000, extra: any = {}): any => ({
  id,
  battleId: id,
  name: id,
  type: '普通',
  currentHp: hp,
  maxHp: 1000,
  calculatedStats: { hp: 1000, atk: 300, def: 250, spatk: 200, spdef: 250, speed: 300 },
  statStages: {},
  skills: [
    { name: '重擊A', category: '物理', type: '普通', power: 150, pp: 5, maxPp: 5, priority: 0, description: '' },
    { name: '重擊B', category: '物理', type: '普通', power: 140, pp: 5, maxPp: 5, priority: 0, description: '' },
    { name: '重擊C', category: '物理', type: '普通', power: 130, pp: 5, maxPp: 5, priority: 0, description: '' },
    { name: '強化護盾', category: '屬性', type: '普通', power: 0, pp: 5, maxPp: 5, priority: 1, description: '全屬性+1' },
  ],
  ...extra,
});

const p1 = mkElf('主力A', 150);
const p2 = mkElf('對手B', 900);
const state: any = {
  turnNumber: 2,
  phase: 'p1_select',
  p1,
  p2,
  p1Team: [p1, mkElf('替補1'), mkElf('替補2'), mkElf('替補3'), mkElf('替補4'), mkElf('替補5')],
  p2Team: [p2, mkElf('敵2'), mkElf('敵3'), mkElf('敵4'), mkElf('敵5'), mkElf('敵6')],
  p1ActiveIndex: 0,
  p2ActiveIndex: 0,
  p1Timers: [],
  p2Timers: [],
  p1Marks: [],
  p2Marks: [],
  battleLog: [],
};

const mkCand = (action: CandidateReport['action'], label: string, score: number): CandidateReport => ({
  action,
  label,
  score,
  positionDelta: 0,
  strategyBonus: 0,
  reason: 'test',
  samples: 1,
  worst: 0,
  parts: [],
});

// 模擬大量高分輸出/補血把干擾藥與換人擠到後段的情境
const candidates: CandidateReport[] = [
  mkCand({ kind: 'skill', slot: 0 }, '重擊A', 120),
  mkCand({ kind: 'skill', slot: 1 }, '重擊B', 110),
  mkCand({ kind: 'skill', slot: 2 }, '重擊C', 100),
  mkCand({ kind: 'item', id: 'hp_200' }, '中級體力藥劑', 95),
  mkCand({ kind: 'item', id: 'hp_300' }, '高級體力藥劑', 92),
  mkCand({ kind: 'item', id: 'hp_full' }, '超級體力藥劑', 90),
  mkCand({ kind: 'item', id: 'pp_10' }, '初級活力藥劑', 88),
  mkCand({ kind: 'item', id: 'hp_100' }, '初級體力藥劑', 85),
  mkCand({ kind: 'skill', slot: 3 }, '強化護盾', 60),
  mkCand({ kind: 'switch', index: 1 }, '換上 替補1', 40),
  mkCand({ kind: 'item', id: 'atk_seal_all' }, '全封藥劑', 20),
];

const request: DecisionRequest = {
  state,
  side: 'p1',
  settings: DEFAULT_AI_SETTINGS,
  seed: 42,
  battleFormat: 'peak_6v6',
  repeatedAttack: '重擊A',
};

const report: DecisionReport = {
  side: 'p1',
  turn: 2,
  mode: 'planner',
  forced: false,
  action: candidates[0].action,
  candidates,
  elapsedMs: 10,
  simulations: 10,
  completedSweeps: 1,
  timedOut: false,
  assumptions: [],
};

const { input, shortlist } = buildDecisionContext(request, report);
assert.ok(shortlist.length <= 8 && shortlist.length >= 6, `shortlist 長度應 <= 8（實際 ${shortlist.length}）`);
assert.equal(new Set(shortlist.map(c => actionKey(c.action))).size, shortlist.length, 'shortlist 不應有重複動作');

const keys = shortlist.map(c => actionKey(c.action));
assert.ok(keys.includes('skill:0'), '應保留本地首選攻擊技');
assert.ok(keys.includes('skill:3'), '應保底保留屬性/強化技');
assert.ok(keys.includes('switch:1'), '應保底保留換人選項');
assert.ok(keys.includes('item:hp_200'), '應保底保留回復/解除類藥劑');
assert.ok(keys.includes('item:atk_seal_all'), '應保底保留干擾/特殊類藥劑');

assert.equal((input.context as any).tacticalState.battlePhase, 'opening');
assert.equal((input.context as any).tacticalState.stalledSameMove, true);
assert.equal((input.context as any).tacticalState.lowHpFodder, true);

assert.ok(DECISION_INSTRUCTIONS.includes('PLAYBOOK BY PHASE'), '戰術準備文檔應包含階段規則');
assert.ok(DECISION_INSTRUCTIONS.includes('MANDATORY INTERRUPTS'), '戰術準備文檔應包含強制變招規則');
assert.ok(DECISION_INSTRUCTIONS.length < 3000, `指令應保持精簡（目前 ${DECISION_INSTRUCTIONS.length} 字元）`);

console.log('AI 決策上下文分桶保底與戰術準備文檔 驗證通過');
