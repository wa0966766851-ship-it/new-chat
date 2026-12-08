/**
 * 巔峰規則組（2026-12-05）：巔峰＝自由選禁；「狂野」「競技」是預設組合。
 * - 狂野：禁 3 選 6，精靈可重複，無限制池。
 * - 競技：禁 3 選 6，精靈不可重複，套用限制池（禁止池不可帶、限二池最多 2 隻、限三池最多 3 隻）。
 *   限制池（2026-12-05 第二版）：禁止池 1 個、限二／限三池可各有多個（每個池各自計數），池子順序與成員都可由玩家調整。
 *   未指定的精靈預設依分級（S→第一個限二池、A→第一個限三池）。
 * - 自訂：自行切換不可重複與限制池。
 * 雙人連線以房主規則為準（見 online）。
 */
import type { Elf } from '../types';
import { getElfDisplayRank } from '../utils/elfDisplayRank';

export type PeakPreset = 'wild' | 'competitive' | 'expert' | 'master' | 'custom';
export type PoolTier = 'banned' | 'limit2' | 'limit3' | 'free';
export const POOL_TIERS: PoolTier[] = ['banned', 'limit2', 'limit3', 'free'];
export const POOL_LABEL: Record<PoolTier, string> = { banned: '禁止', limit2: '限二（≤2）', limit3: '限三（≤3）', free: '不限' };
export const POOL_LIMIT: Record<PoolTier, number> = { banned: 0, limit2: 2, limit3: 3, free: Infinity };
/**
 * 池內容量（2026-12-08 使用者裁定）：每個池子最多容納的精靈數。
 * 超過容量時自動拆成同種類的 A／B／C… 池，讓每池都不超額。
 * 與 POOL_LIMIT（出戰時該池最多帶幾隻）是兩件事。
 */
export const POOL_CAPACITY: Record<PoolKind, number> = { banned: 3, limit2: 6, limit3: 12 };
/** 背包圖標文字。 */
export const POOL_BADGE: Record<Exclude<PoolTier, 'free'>, string> = { banned: '禁', limit2: '限2', limit3: '限3' };
export type PoolKind = Exclude<PoolTier, 'free'>;
/** 一個限制池：禁止池只能有 1 個；限二／限三可各有多個，各自計數。 */
export interface PoolGroup { id: string; kind: PoolKind; name: string }
export const DEFAULT_POOL_GROUPS: readonly PoolGroup[] = [
  { id: 'banned', kind: 'banned', name: '禁止池' }, { id: 'limit2', kind: 'limit2', name: '限二 A' }, { id: 'limit3', kind: 'limit3', name: '限三 A' },
];
export const MAX_POOL_GROUPS = 12;
export interface PeakRuleSet {
  preset: PeakPreset; unique: boolean; usePool: boolean;
  /** 精靈本體編號 → 池子 id（或 'free'）。舊存檔的 'limit2'／'limit3'／'banned' 恰好是預設池 id。 */ pool: Record<string, string>;
  /** 池子清單與順序；未設定＝DEFAULT_POOL_GROUPS。 */ pools?: PoolGroup[];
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
export function poolGroups(rules: PeakRuleSet): readonly PoolGroup[] { return rules.pools ?? DEFAULT_POOL_GROUPS; }
/** 精靈所在的池子（null＝不限）。指定的池子被刪掉時，舊值若是池種類（舊存檔）就落到該種類的第一個池。 */
export function poolGroupOf(elf: Elf, rules: PeakRuleSet): PoolGroup | null {
  const groups = poolGroups(rules), v = rules.pool[baseElfId(elf)];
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
  const many = poolGroups(rules).filter(x => x.kind === g.kind).length > 1;
  return { text: POOL_BADGE[g.kind] + (many ? g.name.replace(/^限[二三]\s*/, '').slice(0, 2) : ''), group: g, title: `${g.name}${g.kind === 'banned' ? '：不可攜帶' : `：最多 ${POOL_LIMIT[g.kind]} 隻`}` };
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
const KIND_LETTERS = 'ABCDEFGHIJKL';
export function addPoolGroup(rules: PeakRuleSet, kind: PoolKind): PeakRuleSet {
  const groups = [...poolGroups(rules)];
  if (groups.length >= MAX_POOL_GROUPS) return rules;
  const same = groups.filter(g => g.kind === kind).length;
  let n = 0, id = `${kind}-${n}`; while (groups.some(g => g.id === id)) id = `${kind}-${++n}`;
  groups.push({ id, kind, name: kind === 'banned' ? '禁止池' : `${kind === 'limit2' ? '限二' : '限三'} ${KIND_LETTERS[same] ?? same + 1}` });
  return { ...rules, pools: groups };
}
/** 刪除池子：成員改為不限（明確寫 free，避免落回分級預設）。 */
export function removePoolGroup(rules: PeakRuleSet, id: string): PeakRuleSet {
  const groups = poolGroups(rules).filter(g => g.id !== id);
  const pool: Record<string, string> = {};
  for (const [k, v] of Object.entries(rules.pool)) pool[k] = v === id ? 'free' : v;
  return { ...rules, pools: groups, pool };
}
export function renamePoolGroup(rules: PeakRuleSet, id: string, name: string): PeakRuleSet {
  const n = name.trim().slice(0, 12); if (!n) return rules;
  return { ...rules, pools: poolGroups(rules).map(g => g.id === id ? { ...g, name: n } : g) };
}
/** 調整池子順序（dir：-1 往前、+1 往後）。 */
export function movePoolGroup(rules: PeakRuleSet, id: string, dir: -1 | 1): PeakRuleSet {
  const groups = [...poolGroups(rules)], i = groups.findIndex(g => g.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= groups.length) return rules;
  [groups[i], groups[j]] = [groups[j], groups[i]];
  return { ...rules, pools: groups };
}
const isTier = (v: unknown): v is PoolTier => POOL_TIERS.includes(v as PoolTier);
/** 讀入（本機或對手送來）的規則組：格式不符的欄位回到預設，不丟例外。 */
export function sanitizeRuleSet(raw: unknown): PeakRuleSet {
  const r = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const preset: PeakPreset = r.preset === 'competitive' || r.preset === 'expert' || r.preset === 'master' || r.preset === 'custom' ? r.preset : 'wild';
  const pools = sanitizePoolGroups(r.pools), ids = new Set((pools ?? (Array.isArray(r.pools) ? [] : DEFAULT_POOL_GROUPS)).map(g => g.id));
  const pool: Record<string, string> = {};
  if (r.pool && typeof r.pool === 'object') for (const [k, v] of Object.entries(r.pool as object).slice(0, 400)) if (/^[A-Za-z0-9_-]{1,32}$/.test(k) && typeof v === 'string' && (v === 'free' || ids.has(v) || isTier(v))) pool[k] = v;
  const base = preset === 'custom' ? { unique: r.unique === true, usePool: r.usePool === true, usePoints: r.usePoints === true } : PEAK_PRESETS[preset];
  const points: Record<string, number> = {};
  if (r.points && typeof r.points === 'object') for (const [k, v] of Object.entries(r.points as object).slice(0, 400)) if (/^[A-Za-z0-9_-]{1,32}$/.test(k) && Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100) points[k] = v as number;
  const budget = Number.isInteger(r.budget) && (r.budget as number) >= 0 && (r.budget as number) <= 300 ? r.budget as number : PRESET_BUDGET[preset] ?? DEFAULT_BUDGET;
  const out: PeakRuleSet = { preset, unique: base.unique, usePool: base.usePool, pool };
  if (pools) out.pools = pools; else if (Array.isArray(r.pools)) out.pools = [];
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
 * 依容量自動分配（2026-12-08 使用者裁定）：
 * 把每隻精靈依預設分級（S→限二、A→限三、其餘→不限）歸類，
 * 同種類超過容量就拆成 A／B／C… 池，每池不超過 POOL_CAPACITY。
 * 已手動指定的精靈維持原池；只重排「未指定」與「超過容量」的部分。
 */
export function autoSplitPools(rules: PeakRuleSet, elves: Elf[]): PeakRuleSet {
  const list = elves.filter(e => e && !e.isExtra);
  const groups: PoolGroup[] = [], pool: Record<string, string> = {};
  const used: Record<string, number> = {};
  const letters = 'ABCDEFGHIJKL';
  const ensure = (kind: PoolKind): PoolGroup => {
    const n = used[kind] = (used[kind] ?? -1) + 1;
    const cap = POOL_CAPACITY[kind];
    // 沿用既有同名池，否則建立
    const want = kind === 'banned' ? (n === 0 ? '禁止池' : `禁止 ${letters[n]}`) : `${kind === 'limit2' ? '限二' : '限三'} ${letters[n] ?? n + 1}`;
    const exist = poolGroups(rules).find(g => g.name === want && g.kind === kind);
    const g: PoolGroup = exist ? { ...exist } : { id: `${kind}-${n}`, kind, name: want };
    groups.push(g);
    return g;
  };
  const assign = (kind: PoolKind, bucket: Elf[]) => {
    const cap = POOL_CAPACITY[kind];
    let g: PoolGroup | null = null, inPool = 0;
    for (const e of bucket) {
      if (!g || inPool >= cap) { g = ensure(kind); inPool = 0; }
      pool[baseElfId(e)] = g.id; inPool++;
    }
  };
  const buckets: Record<PoolKind, Elf[]> = { banned: [], limit2: [], limit3: [] };
  for (const e of list) {
    const explicit = rules.pool[baseElfId(e)];
    const g = explicit && explicit !== 'free' ? poolGroups(rules).find(x => x.id === explicit) : undefined;
    if (explicit === 'free') continue; // 明確設為不限者保留
    const dflt = defaultPoolTier(e);
    if (!g && dflt === 'free') continue; // 不分級的精靈留在不限
    const kind: PoolKind = g ? g.kind : dflt as PoolKind;
    buckets[kind].push(e);
  }
  // 禁止池容量小，先分；限二、限三依序
  for (const kind of ['banned', 'limit2', 'limit3'] as PoolKind[]) if (buckets[kind].length) assign(kind, buckets[kind]);
  const merged = groups.length ? groups : [...DEFAULT_POOL_GROUPS];
  return { ...rules, pools: merged, pool };
}
