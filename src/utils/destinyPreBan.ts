import type { Elf } from "../types";
import { evaluateElfStrength } from "./elfStrength";
import { getElfDisplayRank } from "./elfDisplayRank";
import { strengthOf } from "./destinyDraftAi";

/**
 * 命運之輪禁用名單（2026-12-12）：抽卡前由玩家決定，不設上限。
 * 名單內的精靈從整個獎池移除，雙方都抽不到。抽卡後的「Ban 3」流程不變。
 * 名單存本機；扣掉名單後抽不滿保底（1S＋3A＋2C、共 12 隻）時，畫面直接提示，不能開始抽卡。
 */
export const PREBAN_KEY = "seer_destiny_bans_v2";
export const preBanId = (e: Pick<Elf, "id" | "name">) => String(e.id ?? e.name).split("__")[0];
const RANK_W: Record<string, number> = { S: 3, A: 2, B: 1, C: 0 };

/** 強度排序（快捷「禁最強」用）：命運之輪等級 → AI 實戰勝率 → 種族值＋機制評分。 */
export function strengthOrder<T extends Elf>(pool: readonly T[]): T[] {
  const key = (e: T) => [RANK_W[getElfDisplayRank(e)] ?? 0, strengthOf(e.id)?.score ?? -1, evaluateElfStrength(e).score] as const;
  return [...pool].sort((a, b) => { const x = key(a), y = key(b); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; });
}
const NEED: Record<string, number> = { S: 1, A: 3, C: 2 };
const rankOf = (e: Elf) => (e as { destinyRank?: string }).destinyRank ?? getElfDisplayRank(e);
/** 扣掉禁用後還缺什麼（空陣列＝可以抽）。 */
export function pullShortfall(pool: readonly Elf[], banned: readonly string[]): string[] {
  const ban = new Set(banned), left = new Map<string, Elf>();
  for (const e of pool) if (!ban.has(preBanId(e))) left.set(String(e.id ?? e.name), e);
  const out: string[] = [];
  for (const [r, n] of Object.entries(NEED)) { const c = [...left.values()].filter(e => rankOf(e) === r).length; if (c < n) out.push(`${r} 級剩 ${c}／需 ${n}`); }
  if (left.size < 12) out.push(`剩 ${left.size} 隻／需 12`);
  return out;
}
export function sanitizePreBans(raw: unknown): string[] {
  return Array.isArray(raw) ? [...new Set(raw.filter(x => typeof x === "string" && x.length > 0 && x.length <= 40))] as string[] : [];
}
export function readPreBans(storage: Pick<Storage, "getItem"> | undefined = typeof localStorage !== "undefined" ? localStorage : undefined): string[] {
  try { return sanitizePreBans(JSON.parse(storage?.getItem(PREBAN_KEY) || "[]")); } catch { return []; }
}
export function writePreBans(ids: string[], storage: Pick<Storage, "setItem"> | undefined = typeof localStorage !== "undefined" ? localStorage : undefined) {
  try { storage?.setItem(PREBAN_KEY, JSON.stringify(ids)); } catch { /* 無痕模式 */ }
}
export const togglePreBan = (ids: readonly string[], id: string): string[] => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id];
/** 快捷：再禁 n 隻目前沒禁的最強精靈（不會讓獎池抽不滿）。 */
export function banStrongest(pool: readonly Elf[], ids: readonly string[], n: number): string[] {
  const out = [...ids];
  for (const e of strengthOrder(pool)) { if (out.length >= ids.length + n) break; const id = preBanId(e); if (!out.includes(id) && !pullShortfall(pool, [...out, id]).length) out.push(id); }
  return out;
}
export const poolAfterPreBan = <T extends Elf>(pool: readonly T[], ids: readonly string[]): T[] => { const ban = new Set(ids); return pool.filter(e => !ban.has(preBanId(e))); };
