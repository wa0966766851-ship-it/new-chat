/**
 * 巔峰規則組（2026-12-05）：巔峰＝自由選禁；「狂野」「競技」是預設組合。
 * - 狂野：禁 3 選 6，精靈可重複，無限制池。
 * - 競技：禁 3 選 6，精靈不可重複，套用限制池（禁止池不可帶、限二池最多 2 隻、限三池最多 3 隻）。
 *   限制池（2026-12-06 第三版）：固定 禁止池＋限二 A／B／C＋限三 A／B／C（各池分開計數），成員由玩家在「限制池與競技點」管理介面調整。
 *   未指定的精靈預設依分級（S→限二 A、A→限三 A）。
 * - 自訂：自行切換不可重複與限制池。
 * 雙人連線以房主規則為準（見 online）。
 */
import type { Elf } from '../types';
import { getElfDisplayRank } from '../utils/elfDisplayRank';
import { evaluateElfStrength } from '../utils/elfStrength';

export type PeakPreset = 'wild' | 'competitive' | 'expert' | 'master' | 'custom';
export type PoolTier = 'banned' | 'limit2' | 'limit3' | 'free';
export const POOL_TIERS: PoolTier[] = ['banned', 'limit2', 'limit3', 'free'];
export const POOL_LABEL: Record<PoolTier, string> = { banned: '禁止', limit2: '限二（≤2）', limit3: '限三（≤3）', free: '不限' };
export const POOL_LIMIT: Record<PoolTier, number> = { banned: 0, limit2: 2, limit3: 3, free: Infinity };
/** 背包圖標文字。 */
export const POOL_BADGE: Record<Exclude<PoolTier, 'free'>, string> = { banned: '禁', limit2: '限2', limit3: '限3' };
export type PoolKind = Exclude<PoolTier, 'free'>;
/** 一個限制池：禁止池只能有 1 個；限二／限三可各有多個，各自計數。 */
export interface PoolGroup { id: string; kind: PoolKind; name: string }
export const DEFAULT_POOL_GROUPS: readonly PoolGroup[] = [
  { id: 'banned', kind: 'banned', name: '禁止池' },
  { id: 'limit2', kind: 'limit2', name: '限二 A' }, { id: 'limit2-b', kind: 'limit2', name: '限二 B' }, { id: 'limit2-c', kind: 'limit2', name: '限二 C' },
  { id: 'limit3', kind: 'limit3', name: '限三 A' }, { id: 'limit3-b', kind: 'limit3', name: '限三 B' }, { id: 'limit3-c', kind: 'limit3', name: '限三 C' },
];
/** 第二版自行新增的池 id → 第三版固定池。 */
const LEGACY_POOL_ID: Record<string, string> = { 'limit2-0': 'limit2-b', 'limit2-1': 'limit2-c', 'limit3-0': 'limit3-b', 'limit3-1': 'limit3-c' };
const DEFAULT_POOL_IDS = new Set(DEFAULT_POOL_GROUPS.map(g => g.id));
/** 池子簡稱（圖標用）：禁、限2A、限3B…。 */
export function poolShort(g: PoolGroup): string {
  if (g.kind === 'banned') return '禁';
  const letter = /([A-Za-z0-9])\s*$/.exec(g.name)?.[1] ?? '';
  return POOL_BADGE[g.kind] + letter.toUpperCase();
}
export const MAX_POOL_GROUPS = 12;
export interface PeakRuleSet {
  preset: PeakPreset; unique: boolean; usePool: boolean;
  /** 精靈本體編號 → 池子 id（或 'free'）。舊存檔的 'limit2'／'limit3'／'banned' 恰好是預設池 id。 */ pool: Record<string, string>;
  /** 池子清單與順序；未設定＝DEFAULT_POOL_GROUPS。 */ pools?: PoolGroup[];
  /** 大師：競技點預算（隊伍總點數上限）。 */ usePoints?: boolean; budget?: number; points?: Record<string, number>;
  /** 已套用預設拆池（禁止／限二 ABC／限三 ABC）。 */ split?: boolean;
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
/** 固定的禁止池＋限二 ABC＋限三 ABC；規則中只保存改名與額外池（向下相容）。 */
export function poolGroups(rules: PeakRuleSet): readonly PoolGroup[] {
  if (!rules.pools?.length) return DEFAULT_POOL_GROUPS;
  const names = new Map<string, string>(), extra: PoolGroup[] = [];
  for (const g of rules.pools) { const id = LEGACY_POOL_ID[g.id] ?? g.id; if (DEFAULT_POOL_IDS.has(id)) { if (!LEGACY_POOL_ID[g.id]) names.set(id, g.name); } else extra.push(g); }
  return [...DEFAULT_POOL_GROUPS.map(g => names.has(g.id) ? { ...g, name: names.get(g.id)! } : g), ...extra];
}
/** 精靈所在的池子（null＝不限）。指定的池子被刪掉時，舊值若是池種類（舊存檔）就落到該種類的第一個池。 */
export function poolGroupOf(elf: Elf, rules: PeakRuleSet): PoolGroup | null {
  const groups = poolGroups(rules), raw = rules.pool[baseElfId(elf)], v = raw ? LEGACY_POOL_ID[raw] ?? raw : raw;
  if (v === 'free') return null;
  const byId = v ? groups.find(g => g.id === v) : undefined;
  if (byId) return byId;
  const kind = v && isTier(v) ? v : defaultPoolTier(elf);
  return kind === 'free' ? null : groups.find(g => g.kind === kind) ?? null;
}
export function poolTierOf(elf: Elf, rules: PeakRuleSet): PoolTier { return poolGroupOf(elf, rules)?.kind ?? 'free'; }
export function poolLimitOf(group: PoolGroup): number { return POOL_LIMIT[group.kind]; }
/** 背包圖標：池種類＋池名（同種類有多個池時才需要分辨）。 */
export function poolBadge(elf: Elf, rules: PeakRuleSet): { text: string; group: PoolGroup; title: string } | null {
  const g = poolGroupOf(elf, rules); if (!g) return null;
  return { text: poolShort(g), group: g, title: `${g.name}${g.kind === 'banned' ? '：不可攜帶' : `：最多 ${POOL_LIMIT[g.kind]} 隻`}` };
}
export interface PoolUsage { group: PoolGroup; names: string[]; count: number; limit: number; over: boolean }
/** 隊伍在各池子的使用量（背包即時顯示）。 */
export function poolUsage(team: Elf[], rules: PeakRuleSet): PoolUsage[] {
  return poolGroups(rules).map(group => {
    const names = team.filter(e => e && poolGroupOf(e, rules)?.id === group.id).map(e => e.name), limit = poolLimitOf(group);
    return { group, names, count: names.length, limit, over: names.length > limit };
  });
}
const POOL_ID = /^[A-Za-z0-9_-]{1,24}$/;
export function sanitizePoolGroups(raw: unknown): PoolGroup[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: PoolGroup[] = [], seen = new Set<string>();
  for (const g of raw.slice(0, MAX_POOL_GROUPS)) {
    if (!g || typeof g !== 'object') continue;
    const { id, kind, name } = g as Record<string, unknown>;
    if (typeof id !== 'string' || !POOL_ID.test(id) || id === 'free' || seen.has(id) || !isTier(kind) || kind === 'free') continue;
    if (kind === 'banned' && out.some(x => x.kind === 'banned')) continue;
    seen.add(id); out.push({ id, kind, name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 12) : POOL_LABEL[kind] });
  }
  return out.length ? out : undefined;
}
// ── 池子編輯（純函式，回傳新規則） ──
export function setElfPool(rules: PeakRuleSet, elf: Elf, groupId: string): PeakRuleSet {
  const pool = { ...rules.pool }, id = baseElfId(elf), groups = poolGroups(rules);
  const dflt = defaultPoolTier(elf), dfltGroup = dflt === 'free' ? 'free' : groups.find(g => g.kind === dflt)?.id ?? 'free';
  if (groupId === dfltGroup) delete pool[id]; else pool[id] = groupId;
  return { ...rules, pool };
}
/** 多隻一次移入同一池。 */
export function setElvesPool(rules: PeakRuleSet, elves: Elf[], groupId: string): PeakRuleSet {
  return elves.reduce((r, e) => setElfPool(r, e, groupId), rules);
}
/** 官方競技點檔位（大師）：35／20／10／6／0。 */
export const POINT_TIERS = [35, 20, 10, 6, 0] as const;
export function setElvesPoints(rules: PeakRuleSet, elves: Elf[], value: number): PeakRuleSet {
  const points = { ...(rules.points ?? {}) }, v = Math.max(0, Math.min(100, Math.round(value)));
  for (const e of elves) { if (v === defaultElfPoints(e)) delete points[baseElfId(e)]; else points[baseElfId(e)] = v; }
  return { ...rules, points: Object.keys(points).length ? points : undefined };
}
/** 分享碼：只含限制池成員、改名與競技點（規則組本身不變）。 */
export function encodePoolCode(rules: PeakRuleSet): string {
  const data = { v: 3, pool: rules.pool, pools: rules.pools, points: rules.points, budget: rules.budget };
  return 'SPOOL1:' + btoa(unescape(encodeURIComponent(JSON.stringify(data))));
}
export function decodePoolCode(code: string, rules: PeakRuleSet): PeakRuleSet | null {
  const m = /^SPOOL1:([A-Za-z0-9+/=]+)$/.exec(code.trim()); if (!m) return null;
  try {
    const data = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
    const clean = sanitizeRuleSet({ ...rules, pool: data.pool, pools: data.pools, points: data.points, budget: data.budget ?? rules.budget });
    return { ...rules, pool: clean.pool, pools: clean.pools, points: clean.points, ...(rules.usePoints && clean.budget !== undefined ? { budget: clean.budget } : {}) };
  } catch { return null; }
}
const isTier = (v: unknown): v is PoolTier => POOL_TIERS.includes(v as PoolTier);
/** 讀入（本機或對手送來）的規則組：格式不符的欄位回到預設，不丟例外。 */
export function sanitizeRuleSet(raw: unknown): PeakRuleSet {
  const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const preset: PeakPreset = r.preset === 'competitive' || r.preset === 'expert' || r.preset === 'master' || r.preset === 'custom' ? r.preset : 'wild';
  const pools = sanitizePoolGroups(r.pools), ids = new Set([...DEFAULT_POOL_IDS, ...Object.keys(LEGACY_POOL_ID), ...(pools ?? []).map(g => g.id)]);
  const pool: Record<string, string> = {};
  if (r.pool && typeof r.pool === 'object') for (const [k, v] of Object.entries(r.pool as object).slice(0, 400)) if (/^[A-Za-z0-9_-]{1,32}$/.test(k) && typeof v === 'string' && (v === 'free' || ids.has(v) || isTier(v))) pool[k] = v;
  const base = preset === 'custom' ? { unique: r.unique === true, usePool: r.usePool === true, usePoints: r.usePoints === true } : PEAK_PRESETS[preset];
  const points: Record<string, number> = {};
  if (r.points && typeof r.points === 'object') for (const [k, v] of Object.entries(r.points as object).slice(0, 400)) if (/^[A-Za-z0-9_-]{1,32}$/.test(k) && Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100) points[k] = v as number;
  const budget = Number.isInteger(r.budget) && (r.budget as number) >= 0 && (r.budget as number) <= 300 ? r.budget as number : PRESET_BUDGET[preset] ?? DEFAULT_BUDGET;
  const out: PeakRuleSet = { preset, unique: base.unique, usePool: base.usePool, pool };
  if (pools) out.pools = pools;
  if (base.usePoints) { out.usePoints = true; out.budget = budget; }
  if (Object.keys(points).length) out.points = points;
  if (r.split === true) out.split = true;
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
  if (rules.usePool) for (const u of poolUsage(team, rules)) if (u.over)
    issues.push(u.group.kind === 'banned' ? `${u.group.name}：${u.names.join('、')}` : `${u.group.name} ${u.count}／${u.limit}：${u.names.join('、')}`);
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
  const g = poolGroupOf(elf, rules); if (!g) return true;
  return team.filter(e => poolGroupOf(e, rules)?.id === g.id).length < poolLimitOf(g);
}

/**
 * 依規則隨機組隊（2026-12-12）：不重複、限制池上限、競技點（只看前 active 隻出戰位）都不會被隨機結果打破。
 * 不啟用任何規則時與舊行為相同（可重複補滿）。可用精靈不足時回傳較短的隊伍，不硬塞違規精靈。
 */
export function randomPeakTeam<T extends Elf>(elves: readonly T[], rules: PeakRuleSet | undefined, size: number, active: number, rng: () => number = Math.random): T[] {
  const pool = elves.filter(e => e && !(e as any).isExtra);
  if (!pool.length || size <= 0) return [];
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
  if (!rules) return Array.from({ length: size }, (_, i) => shuffled[i % shuffled.length]);
  const budget = rules.usePoints ? rules.budget ?? DEFAULT_BUDGET : Infinity;

  const team: T[] = [];
  let spent = 0;
  // 在每個池的剩餘名額內選最便宜的可行組合。隨機選擇卡住時，回退到能填最多出戰位的組合。
  const cheapest = rules.usePoints ? [...shuffled].sort((a,b)=>elfPoints(a,rules)-elfPoints(b,rules)) : [];
  function fill(order: T[], limit: number) {
    while (team.length < limit) {
      const before = team.length;
      for (const elf of order) {
        if (!canAddToPeakTeam(team, elf, rules)) continue;
        const cost = rules.usePoints && team.length < active ? elfPoints(elf, rules) : 0;
        if (spent + cost > budget) continue;
        spent += cost;
        team.push(elf);
        if (team.length >= limit) break;
        // 成本排序時允許同一隻重複，優先用完低價名額。
        if (order === cheapest && !rules.unique) break;
      }
      if (team.length === before) break;
    }
  }
  fill(shuffled, size);
  if (rules.usePoints && team.length < Math.min(active, size)) {
    const partial = team.splice(0);
    spent = 0;
    fill(cheapest, Math.min(active, size));
    if (team.length <= partial.length) return partial;
    fill(shuffled, size);
  }
  return team;
}

/**
 * 預設拆池（2026-12-12）：依強度評分（種族值＋機制密度）把精靈分進固定池。
 * - S 級最強 BANNED_DEFAULT 隻 → 禁止池；其餘 S 依強度三等分 → 限二 A／B／C（A 最強）。
 * - A 級依強度三等分 → 限三 A／B／C。B／C 級不限。
 * keepManual：保留玩家已手動指定的精靈，只拆沒指定過的。
 */
export const BANNED_DEFAULT = 3;
export function splitPools(rules: PeakRuleSet, elves: Elf[], keepManual = true): PeakRuleSet {
  const seen = new Set<string>(), list = elves.filter(e => e && !e.isExtra && !seen.has(baseElfId(e)) && seen.add(baseElfId(e)));
  const manual = keepManual ? rules.pool : {};
  const score = new Map(list.map(e => [baseElfId(e), evaluateElfStrength(e).score]));
  const byRank = (r: string) => list.filter(e => getElfDisplayRank(e) === r).sort((a, b) => (score.get(baseElfId(b))! - score.get(baseElfId(a))!) || String(a.id).localeCompare(String(b.id)));
  const pool: Record<string, string> = { ...manual };
  const put = (es: Elf[], ids: string[]) => { const n = es.length; es.forEach((e, i) => { const id = baseElfId(e); if (!(id in manual)) pool[id] = ids[Math.min(ids.length - 1, Math.floor(i * ids.length / Math.max(1, n)))]; }); };
  const S = byRank('S'); put(S.slice(0, BANNED_DEFAULT), ['banned']); put(S.slice(BANNED_DEFAULT), ['limit2', 'limit2-b', 'limit2-c']);
  put(byRank('A'), ['limit3', 'limit3-b', 'limit3-c']);
  return { ...rules, pool, split: true };
}
