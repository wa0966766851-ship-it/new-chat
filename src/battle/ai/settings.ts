import type { AISettings, DecisionReport } from './types';
import { AI_STYLES, AI_RISKS } from './styles';

export const AI_SETTINGS_KEY = 'seer_local_battle_ai_v1';
/** 官方文件範例使用的快速模型；設定頁可改成金鑰可用的其他 Gemini 模型。 */
export const DEFAULT_MODEL_NAME = 'gemini-decision-1';
export const AI_SETTINGS_EVENT = 'seer-ai-settings';
export const AI_DECISION_EVENT = 'seer-ai-decision';
/** AI 預設稱呼與頭像（2026-12-14）。頭像放 public/seer/nono/nono.png，缺圖時介面改用機器人圖示。 */
export const DEFAULT_AI_NAME = 'NONO';
export const AI_AVATAR = '/seer/nono/nono.png';
export const DEFAULT_AI_SETTINGS: AISettings = { name: DEFAULT_AI_NAME, mode: 'planner', difficulty: 'balanced', style: 'balanced', risk:'balanced', budgetMs: 600, explain: true };
const number = (v: unknown, lo: number, hi: number, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : fallback;
let sessionSettings: AISettings | undefined;
let storageWriteFailed = false;
export function normalizeAISettings(input: Partial<AISettings> | null | undefined): AISettings {
  return {
    name: cleanAIName(input?.name),
    mode: input?.mode === 'heuristic' ? 'heuristic' : 'planner',
    difficulty: ['easy', 'balanced', 'hard'].includes(input?.difficulty) ? input.difficulty : 'balanced',
    style: Object.hasOwn(AI_STYLES,input?.style || '') ? input.style : 'balanced',
    ownStyle: Object.hasOwn(AI_STYLES,input?.ownStyle || '') ? input.ownStyle : 'follow',
    risk: Object.hasOwn(AI_RISKS,input?.risk || '') ? input.risk : 'balanced',
    ownRisk: Object.hasOwn(AI_RISKS,input?.ownRisk || '') ? input.ownRisk : 'follow',
    budgetMs: number(input?.budgetMs, 100, 2000, DEFAULT_AI_SETTINGS.budgetMs),
    explain: typeof input?.explain === 'boolean' ? input.explain : true,
    modelEnabled: input?.modelEnabled === true,
    modelTimeoutMs: number(input?.modelTimeoutMs, 1000, 120000, 15000),
    modelName: typeof input?.modelName === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(input.modelName) ? input.modelName : DEFAULT_MODEL_NAME,
    modelAuthority: input?.modelAuthority === 'assist' ? 'assist' : 'lead',
    modelMode: input?.modelMode === 'per_turn' ? 'per_turn' : 'strategic',
    allowOffensivePotions: input?.allowOffensivePotions !== false,
    allowStatusPotions: input?.allowStatusPotions !== false,
    allowDamagePotions: input?.allowDamagePotions !== false,
  };
}
/** 1–12 字，去頭尾空白與控制字元；空白時回到 NONO。 */
export function cleanAIName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12) : '';
  return name || DEFAULT_AI_NAME;
}
/** 介面顯示用的 AI 名稱（讀目前設定）。 */
export const aiName = () => readAISettings().name || DEFAULT_AI_NAME;
export function settingsForSide(settings:AISettings,side:'p1'|'p2'):AISettings {
  if(side!=='p1')return settings;
  return {...settings,style:settings.ownStyle&&settings.ownStyle!=='follow'?settings.ownStyle:settings.style,
    risk:settings.ownRisk&&settings.ownRisk!=='follow'?settings.ownRisk:settings.risk};
}
export function readAISettings(): AISettings {
  if (storageWriteFailed && sessionSettings) return { ...sessionSettings };
  try { return normalizeAISettings(JSON.parse(localStorage.getItem(AI_SETTINGS_KEY) || 'null')); }
  catch { return { ...(sessionSettings || DEFAULT_AI_SETTINGS) }; }
}
export function writeAISettings(value: Partial<AISettings>): AISettings {
  const next = normalizeAISettings(value);
  sessionSettings = next;
  try { localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(next)); storageWriteFailed = false; }
  catch { storageWriteFailed = true; /* 私密模式／容量不足仍可使用本次設定 */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new window.CustomEvent(AI_SETTINGS_EVENT, { detail: next }));
  return next;
}
// 僅保留當前頁面兩側最後一筆，不寫入存檔、不累積完整戰局。
const latest: Partial<Record<'p1' | 'p2', DecisionReport>> = {};
export const latestDecisions = () => ({ ...latest });
export function publishDecision(report: DecisionReport) {
  latest[report.side] = report;
  if (typeof window !== 'undefined') window.dispatchEvent(new window.CustomEvent(AI_DECISION_EVENT, { detail: report }));
}
export function clearDecisions() {
  delete latest.p1; delete latest.p2;
  if (typeof window !== 'undefined') window.dispatchEvent(new window.CustomEvent(AI_DECISION_EVENT));
}
export const searchLimits = (settings: AISettings) => settings.difficulty === 'easy'
  ? { responses: 1, seeds: 1, maxSimulations: 48, randomness: 0.18 }
  : settings.difficulty === 'hard'
    ? { responses: 3, seeds: 2, maxSimulations: 144, randomness: 0 }
    : { responses: 2, seeds: 2, maxSimulations: 96, randomness: 0.04 };
