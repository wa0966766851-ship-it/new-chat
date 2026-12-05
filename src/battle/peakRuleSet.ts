/**
 * 巔峰規則組（2026-12-05）：巔峰＝自由選禁；「狂野」「競技」是預設組合。
 * - 狂野：禁 3 選 6，精靈可重複，無限制池。
 * - 競技：禁 3 選 6，精靈不可重複，套用限制池（禁止池不可帶、限制池最多 2 隻、准限制池最多 3 隻）。
 *   限制池預設依分級（S→限制、A→准限制），玩家可逐隻調整。
 * - 自訂：自行切換不可重複與限制池。
 * 雙人連線以房主規則為準（見 online）。
 */
import type { Elf } from '../types';
import { getElfDisplayRank } from '../utils/elfDisplayRank';

export type PeakPreset = 'wild' | 'competitive' | 'expert' | 'master' | 'custom';
export type PoolTier = 'banned' | 'limit2' | 'limit3' | 'free';
export const POOL_TIERS: PoolTier[] = ['banned', 'limit2', 'limit3', 'free'];
export const POOL_LABEL: Record<PoolTier, string> = { banned: '禁止', limit2: '限制（≤2）', limit3: '准限制（≤3）', free: '不限' };
export const POOL_LIMIT: Record<PoolTier, number> = { banned: 0, limit2: 2, limit3: 3, free: Infinity };
export interface PeakRuleSet {
  preset: PeakPreset; unique: boolean; usePool: boolean; pool: Record<string, PoolTier>;
  /** 大師：競技點預算（隊伍總點數上限）。 */ usePoints?: boolean; budget?: number; points?: Record<string, number>;
}
export const PEAK_PRESETS: Record<Exclude<PeakPreset, 'custom'>, { label: string; ban: number; pick: number; unique: boolean; usePool: boolean; usePoints?: boolean; detail: string }> = {
  wild: { label: '狂野', ban: 3, pick: 6, unique: false, usePool: false, detail: '禁 3 選 6 · 可重複' },
  competitive: { label: '競技', ban: 3, pick: 6, unique: true, usePool: true, detail: '禁 3 選 6 · 不可重複 · 限制池' },
  expert: { label: '專家', ban: 6, pick: 6, unique: true, usePool: false, usePoints: true, detail: '候選 20–30 · 輪流禁 1→2→2→1 · 選 7（競技點 ≤ 100）· 再禁 1→1' },
  master: { label: '大師', ban: 3, pick: 6, unique: true, usePool: false, usePoints: true, detail: '候選 6–30 · 禁 3 選 6 · 出戰競技點 ≤ 90' },
};
/**
 * 競技點（2026-12-05 依命運之輪等級）：S 35／A 20／B 10／C 0（官方檔位 35／20／10／6／0），玩家可逐隻調整。
 * 預算：大師算出戰 6 隻（預設 90）；專家算選用的 7 隻（預設 100）。可調 0–300。
 */
export const DEFAULT_BUDGET = 90;
export const PRESET_BUDGET: Partial<Record<PeakPreset, number>> = { master: 90, expert: 100 };
export const RANK_POINTS: Record<string, number> = { S: 35, A: 20, B: 10, C: 0 };
/** 候選池大小（大師、專家可帶最多 30 隻；其他賽制用背包 12 格）。 */
export function poolLimits(rules: PeakRuleSet): { min: number; max: number } | undefined {
  return rules.preset === 'expert' ? { min: 20, max: 30 } : rules.preset === 'master' ? { min: 6, max: 30 } : undefined;
}
export function defaultElfPoints(elf: Elf): number { return RANK_POINTS[getElfDisplayRank(elf)] ?? 8; }
export function elfPoints(elf: Elf, rules: PeakRuleSet): number { return rules.points?.[baseElfId(elf)] ?? defaultElfPoints(elf); }
export function teamPoints(team: Elf[], rules: PeakRuleSet): number { return team.reduce((n, e) => n + elfPoints(e, rules), 0); }
export const PEAK_RULESET_KEY = 'seer_peak_ruleset_v1';
export const DEFAULT_RULESET: PeakRuleSet = { preset: 'wild', unique: false, usePool: false, pool: {} };

/** 精靈本體編號（去掉戰鬥實例後綴），用於不可重複與限制池。 */
export const baseElfId = (e: Pick<Elf, 'id'>) => String(e.id).split('__')[0];
export function defaultPoolTier(elf: Elf): PoolTier {
  const r = getElfDisplayRank(elf);
  return r === 'S' ? 'limit2' : r === 'A' ? 'limit3' : 'free';
}
export function poolTierOf(elf: Elf, rules: PeakRuleSet): PoolTier {
  return rules.pool[baseElfId(elf)] ?? defaultPoolTier(elf);
}
const isTier = (v: unknown): v is PoolTier => POOL_TIERS.includes(v as PoolTier);
/** 讀入（本機或對手送來）的規則組：格式不符的欄位回到預設，不丟例外。 */
export function sanitizeRuleSet(raw: unknown): PeakRuleSet {
  const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const preset: PeakPreset = r.preset === 'competitive' || r.preset === 'expert' || r.preset === 'master' || r.preset === 'custom' ? r.preset : 'wild';
  const pool: Record<string, PoolTier> = {};
  if (r.pool && typeof r.pool === 'object') for (const [k, v] of Object.entries(r.pool as object).slice(0, 400)) if (/^[A-Za-z0-9_-]{1,32}$/.test(k) && isTier(v)) pool[k] = v;
  const base = preset === 'custom' ? { unique: r.unique === true, usePool: r.usePool === true, usePoints: r.usePoints === true } : PEAK_PRESETS[preset];
  const points: Record<string, number> = {};
  if (r.points && typeof r.points === 'object') for (const [k, v] of Object.entries(r.points as object).slice(0, 400)) if (/^[A-Za-z0-9_-]{1,32}$/.test(k) && Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100) points[k] = v as number;
  const budget = Number.isInteger(r.budget) && (r.budget as number) >= 0 && (r.budget as number) <= 300 ? r.budget as number : PRESET_BUDGET[preset] ?? DEFAULT_BUDGET;
  const out: PeakRuleSet = { preset, unique: base.unique, usePool: base.usePool, pool };
  if (base.usePoints) { out.usePoints = true; out.budget = budget; }
  if (Object.keys(points).length) out.points = points;
  return out;
}
export function readPeakRuleSet(storage?: Pick<Storage, 'getItem'>): PeakRuleSet {
  try { return sanitizeRuleSet(JSON.parse((storage ?? localStorage).getItem(PEAK_RULESET_KEY) || 'null')); } catch { return { ...DEFAULT_RULESET }; }
}
export function writePeakRuleSet(rules: PeakRuleSet, storage?: Pick<Storage, 'setItem'>): boolean {
  try { (storage ?? localStorage).setItem(PEAK_RULESET_KEY, JSON.stringify(rules)); return true; } catch { return false; }
}
export function withPreset(rules: PeakRuleSet, preset: PeakPreset): PeakRuleSet {
  if (preset === 'custom') return { ...rules, preset };
  const p = PEAK_PRESETS[preset], next: PeakRuleSet = { ...rules, preset, unique: p.unique, usePool: p.usePool };
  if (p.usePoints) { next.usePoints = true; next.budget = rules.preset === preset && rules.budget !== undefined ? rules.budget : PRESET_BUDGET[preset] ?? DEFAULT_BUDGET; } else { delete next.usePoints; delete next.budget; }
  return next;
}

/** 隊伍是否符合規則；回傳簡短的問題清單（空＝合法）。 */
export function peakTeamIssues(team: Elf[], rules: PeakRuleSet): string[] {
  const issues: string[] = [];
  if (rules.unique) {
    const seen = new Map<string, string>();
    for (const e of team) { const id = baseElfId(e); if (seen.has(id)) issues.push(`【${e.name}】重複`); else seen.set(id, e.name); }
  }
  if (rules.usePool) {
    const counts: Record<PoolTier, string[]> = { banned: [], limit2: [], limit3: [], free: [] };
    for (const e of team) counts[poolTierOf(e, rules)].push(e.name);
    if (counts.banned.length) issues.push(`禁止池：${counts.banned.join('、')}`);
    for (const t of ['limit2', 'limit3'] as const) if (counts[t].length > POOL_LIMIT[t]) issues.push(`${POOL_LABEL[t]}帶了 ${counts[t].length} 隻`);
  }
  return [...new Set(issues)];
}
/** 出戰陣容（選用後）的檢查：大師競技點只看實際出戰的精靈。 */
export function peakPickIssues(picked: Elf[], rules: PeakRuleSet): string[] {
  if (!rules.usePoints) return [];
  const total = teamPoints(picked, rules), budget = rules.budget ?? DEFAULT_BUDGET;
  return total > budget ? [`競技點 ${total}／${budget}`] : [];
}
/** 自動補位時判斷能否加入（不讓補位造成違規）。 */
export function canAddToPeakTeam(team: Elf[], elf: Elf, rules: PeakRuleSet): boolean {
  if (rules.unique && team.some(e => baseElfId(e) === baseElfId(elf))) return false;
  if (!rules.usePool) return true;
  const tier = poolTierOf(elf, rules);
  return team.filter(e => poolTierOf(e, rules) === tier).length < POOL_LIMIT[tier];
}
