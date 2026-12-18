import type { BattleState } from '../../components/BattleManager';
import type { Elf } from '../../types';
import { BATTLE_ITEMS, getItemCategory } from '../../utils/battleHelpers';
import { checkElfDead } from '../elfAlive';
import { deriveGamePlan } from './gamePlan';
import { evaluatePosition } from './evaluation';
import { repeatableFatalSurvival } from './mechanicAwareness';
import { DEFAULT_AI_SETTINGS } from './settings';
import { getTypeMatchup } from '../../utils/statCalculator';
import {
  opposite,
  type AIRisk,
  type AISide,
  type AIStyle,
  type DecisionReport,
  type PlannedAction,
} from './types';

export type OpeningFocus = 'setup_sweep' | 'control_lead' | 'pivot_scout' | 'shield_stall';

export interface PlanSlot {
  style: AIStyle;
  risk: AIRisk;
  openingFocus: OpeningFocus;
  reason?: string;
}

export interface BattleDirective {
  activePlan: 'A' | 'B' | 'emergency';
  planA: PlanSlot;
  planB: PlanSlot;
  emergencyPlan?: PlanSlot;
  coreElfIds: string[];
  starterIndex: number;
  banPriority?: string[];
  /** 俯視戰場（2026-12-14）：對手威脅排序（高→低）與「誰來應對誰」的分工表。 */
  threatIds: string[];
  answers: Record<string, string>;
  source: 'local' | 'model';
  generatedTurn: number;
  replanCount: number;
  lastReplanTurn: number;
  lastReplanReason?: string;
}

export const MAX_REPLANS_PER_BATTLE = 3;
export const REPLAN_COOLDOWN_TURNS = 3;
export const SURPRISE_DROP_THRESHOLD = 120;

const elfKey = (e: Elf) => String(e.battleId || e.id);

export function activePlanSlot(directive: BattleDirective): PlanSlot {
  if (directive.activePlan === 'emergency' && directive.emergencyPlan) return directive.emergencyPlan;
  if (directive.activePlan === 'B') return directive.planB;
  return directive.planA;
}

function estimateCoreScore(elf: Elf): number {
  const stats = elf.calculatedStats || elf.baseStats;
  const statSum =
    (Number(stats?.hp) || 0) +
    (Number(stats?.atk) || 0) +
    (Number(stats?.def) || 0) +
    (Number(stats?.spatk) || 0) +
    (Number(stats?.spdef) || 0) +
    (Number(stats?.speed) || 0);
  const maxPower = Math.max(0, ...(elf.skills || []).map(s => Number(s.power) || 0));
  return statSum + maxPower * 2 + (elf.soulMark ? 120 : 0);
}

function fallbackStyleFor(primary: AIStyle): PlanSlot {
  if (primary === 'aggressive') return { style: 'disruptive', risk: 'balanced', openingFocus: 'control_lead', reason: '主攻受阻，改以控場干擾尋求破口' };
  if (primary === 'defensive' || primary === 'sustain' || primary === 'attrition') {
    return { style: 'aggressive', risk: 'reckless', openingFocus: 'setup_sweep', reason: '防線失守或落後，改採強化強攻搶殺' };
  }
  if (primary === 'disruptive') return { style: 'sustain', risk: 'conservative', openingFocus: 'shield_stall', reason: '控場失效，改以續航聯防穩住局面' };
  return { style: 'disruptive', risk: 'balanced', openingFocus: 'pivot_scout', reason: '均勢受挫，切換干擾與輪轉試探' };
}

function defaultOpeningFocus(style: AIStyle): OpeningFocus {
  if (style === 'disruptive') return 'control_lead';
  if (style === 'defensive' || style === 'attrition') return 'shield_stall';
  if (style === 'sustain') return 'pivot_scout';
  return 'setup_sweep';
}

/** 我方 a 對上對手 b 的對位分：a 的招式屬性打 b 的倍率，扣掉 b 打 a 的倍率。 */
export function matchupEdge(a: Elf, b: Elf): number {
  const types = [...new Set((a.skills || []).filter(s => s.category !== '屬性').map(s => s.type).filter(Boolean))];
  const offense = Math.max(1, ...types.map(t => getTypeMatchup(String(t), String(b.type))));
  const defense = Math.max(1, getTypeMatchup(String(b.type), String(a.type)));
  return offense - defense;
}

/** 本地戰略圖：威脅排序（強度＋對我方整隊的屬性壓制）與每隻對手的指定應對者。0ms、離線可用。 */
export function localBattleMap(own: Elf[], foes: Elf[]): { threatIds: string[]; answers: Record<string, string> } {
  const threat = (f: Elf) => estimateCoreScore(f) / 10 + 40 * (own.length ? own.reduce((n, o) => n + Math.max(0, -matchupEdge(o, f)), 0) / own.length : 0);
  const threatIds = [...foes].sort((a, b) => threat(b) - threat(a)).map(elfKey);
  const answers: Record<string, string> = {};
  for (const f of foes) {
    const best = [...own].sort((a, b) => (matchupEdge(b, f) * 100 + estimateCoreScore(b) / 20) - (matchupEdge(a, f) * 100 + estimateCoreScore(a) / 20))[0];
    if (best) answers[elfKey(f)] = elfKey(best);
  }
  return { threatIds, answers };
}

/** 無須遠端 API 即可生成的本地預設作戰指令書（離線／逾時保底）。 */
export function buildLocalDirective(state: BattleState, side: AISide): BattleDirective {
  const team = state[`${side}Team`].map((e, i) => (i === state[`${side}ActiveIndex`] ? state[side] : e));
  const living = team.filter(e => !e.isExtra && !checkElfDead(e));
  const rankedCores = [...living]
    .sort((a, b) => estimateCoreScore(b) - estimateCoreScore(a))
    .slice(0, 2)
    .map(elfKey);

  const lead = state[side];
  const leadPlan = deriveGamePlan(lead);
  const planA: PlanSlot = {
    style: leadPlan.archetype,
    risk: leadPlan.archetype === 'aggressive' ? 'balanced' : leadPlan.archetype === 'defensive' ? 'conservative' : 'balanced',
    openingFocus: defaultOpeningFocus(leadPlan.archetype),
    reason: leadPlan.reason,
  };
  const planB = fallbackStyleFor(planA.style);
  const foeTeam = state[`${opposite(side)}Team`].map((e, i) => (i === state[`${opposite(side)}ActiveIndex`] ? state[opposite(side)] : e));
  const map = localBattleMap(living, foeTeam.filter(e => !e.isExtra && !checkElfDead(e)));

  return {
    activePlan: 'A',
    planA,
    planB,
    coreElfIds: rankedCores,
    threatIds: map.threatIds,
    answers: map.answers,
    starterIndex: state[`${side}ActiveIndex`] || 0,
    source: 'local',
    generatedTurn: state.turnNumber || 1,
    replanCount: 0,
    lastReplanTurn: state.turnNumber || 1,
  };
}

export function switchToFallbackPlan(directive: BattleDirective, turnNumber: number, reason?: string): BattleDirective {
  if (directive.activePlan === 'B') return directive;
  return {
    ...directive,
    activePlan: 'B',
    lastReplanTurn: turnNumber,
    lastReplanReason: reason || directive.lastReplanReason,
  };
}

export interface ReplanCheckInput {
  prevReport?: DecisionReport;
  prevScoreTotal?: number;
  currState: BattleState;
  side: AISide;
  directive: BattleDirective;
  prevCoreAliveIds?: string[];
  repeatedAttack?: string;
}

export interface ReplanCheckResult {
  trigger: boolean;
  reason?: string;
  code?: 'core_loss' | 'surprise_drop' | 'stall' | 'phase_shift';
}

/**
 * 本地零延遲失算偵測器：
 * 只在出現核心折損、預期外分數斷崖、進攻僵局或殘局態勢反轉時觸發備案切換與緊急重規劃。
 */
export function shouldReplan(input: ReplanCheckInput): ReplanCheckResult {
  const { prevReport, prevScoreTotal, currState, side, directive, prevCoreAliveIds, repeatedAttack } = input;
  if (currState.winner) return { trigger: false };
  if (directive.replanCount >= MAX_REPLANS_PER_BATTLE) return { trigger: false };
  if (currState.turnNumber - directive.lastReplanTurn < REPLAN_COOLDOWN_TURNS) return { trigger: false };

  const team = currState[`${side}Team`].map((e, i) => (i === currState[`${side}ActiveIndex`] ? currState[side] : e));
  const foeTeam = currState[`${opposite(side)}Team`].map((e, i) => (i === currState[`${opposite(side)}ActiveIndex`] ? currState[opposite(side)] : e));
  const ownAlive = team.filter(e => !e.isExtra && !checkElfDead(e));
  const foeAlive = foeTeam.filter(e => !e.isExtra && !checkElfDead(e));

  // 1. 核心折損
  if (prevCoreAliveIds?.length && ownAlive.length > 0) {
    const aliveSet = new Set(ownAlive.map(elfKey));
    const lostCore = prevCoreAliveIds.find(id => !aliveSet.has(id));
    if (lostCore) {
      return { trigger: true, code: 'core_loss', reason: '核心精靈陣亡，原主方針失效' };
    }
  }

  // 2. 預期外分數斷崖（實際結果明顯低於上回合最差預估）
  if (prevReport && typeof prevScoreTotal === 'number') {
    const chosen = prevReport.candidates.find(c => JSON.stringify(c.action) === JSON.stringify(prevReport.action)) || prevReport.candidates[0];
    if (chosen) {
      const slot = activePlanSlot(directive);
      const currScore = evaluatePosition(currState, side, { ...DEFAULT_AI_SETTINGS, style: slot.style, risk: slot.risk }).total;
      const actualDelta = currScore - prevScoreTotal;
      if (actualDelta < chosen.worst - SURPRISE_DROP_THRESHOLD) {
        return { trigger: true, code: 'surprise_drop', reason: `局面落差過大（實際 ${Math.round(actualDelta)} vs 預估最差 ${Math.round(chosen.worst)}）` };
      }
    }
  }

  // 3. 進攻／控場僵局
  if (repeatedAttack && repeatableFatalSurvival(currState[opposite(side)])) {
    return { trigger: true, code: 'stall', reason: '連續同招無法突破對手致命保留機制' };
  }

  // 4. 殘局態勢反轉（存活數落後但仍維持保守／拖延方針）
  const slot = activePlanSlot(directive);
  const isEndgame = ownAlive.length <= 2 || foeAlive.length <= 2 || currState.turnNumber >= 38;
  if (isEndgame && ownAlive.length < foeAlive.length && (slot.style === 'defensive' || slot.style === 'attrition' || slot.style === 'sustain')) {
    return { trigger: true, code: 'phase_shift', reason: '殘局存活數落後，需從穩守轉為搶殺翻盤' };
  }

  return { trigger: false };
}

/**
 * 將作戰指令書轉化為本地候選分數微調（0ms，不改合法性）：
 * - 保護核心精靈（殘血鼓勵換下、高階補血留給核心）
 * - 開局定式傾向引導
 */
export function directiveAdjustment(
  state: BattleState,
  side: AISide,
  action: PlannedAction,
  directive?: BattleDirective,
): { bonus: number; reason?: string } {
  if (!directive) return { bonus: 0 };
  const self = state[side];
  const isCore = directive.coreElfIds.includes(elfKey(self));
  const hpRatio = self.currentHp / Math.max(1, self.maxHp);
  const slot = activePlanSlot(directive);

  // 核心保護與藥劑止損
  if (action.kind === 'item') {
    const item = BATTLE_ITEMS.find(i => i.id === action.id);
    if (item) {
      const cat = getItemCategory(item);
      if (cat === 'hp' || cat === 'hybrid' || cat === 'regen') {
        if (!isCore && hpRatio <= 0.25 && directive.coreElfIds.length > 0) {
          return { bonus: -22, reason: '戰略止損：保留回復藥劑給隊伍核心' };
        }
        if (isCore && hpRatio <= 0.45) {
          return { bonus: 14, reason: '戰略方針：優先維持核心精靈血線' };
        }
      }
    }
  }

  if (action.kind === 'switch') {
    const target = state[`${side}Team`][action.index];
    const targetIsCore = target ? directive.coreElfIds.includes(elfKey(target)) : false;
    if (isCore && hpRatio <= 0.25 && !targetIsCore) {
      return { bonus: 16, reason: '戰略撤退：核心殘血換下保留戰力' };
    }
    // 俯視戰場：對手是前兩名威脅、且分工表指定的應對者不是現在在場的人 → 換上指定應對者。
    const foe = state[opposite(side)];
    const foeId = foe ? elfKey(foe) : '';
    const answer = directive.answers?.[foeId];
    if (target && answer && elfKey(target) === answer && answer !== elfKey(self) && (directive.threatIds || []).slice(0, 2).includes(foeId)
      && target.currentHp / Math.max(1, target.maxHp) >= 0.5) {
      return { bonus: 12, reason: `戰略分工：由【${target.name}】應對頭號威脅【${foe.name}】` };
    }
  }

  // 開局前 3 回合的定式傾向引導
  if (state.turnNumber <= 3 && action.kind === 'skill') {
    const sk = self.skills[action.slot];
    const desc = `${sk?.description || ''} ${(sk as any)?.effectDetail || ''}`;
    if (slot.openingFocus === 'setup_sweep' && (/強化|提升|全屬性|\+1|\+2/.test(desc) || sk?.category === '屬性')) {
      return { bonus: 10, reason: '開局定式：優先強化建立推隊節奏' };
    }
    if (slot.openingFocus === 'control_lead' && /控制|睡眠|麻痹|麻痺|冰封|害怕|癱瘓/.test(desc)) {
      return { bonus: 12, reason: '開局定式：搶先控場打亂對手展開' };
    }
    if (slot.openingFocus === 'shield_stall' && /免疫|護盾|護罩|屏障|守護/.test(desc)) {
      return { bonus: 12, reason: '開局定式：展開防護與免疫防線' };
    }
  }

  return { bonus: 0 };
}
