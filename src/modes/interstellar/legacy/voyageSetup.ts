/**
 * 遠航航道（舊版肉鴿）出航設定：航道等級、禁用精靈、敵方／首領數值（2026-12-06）。
 *
 * 對照星蝕迴廊補上的功能：
 * - 航道等級 0–10：敵方與首領能力逐級提高，經驗倍率同步提高；高等級起始資源變少。
 * - 禁用精靈：從招募池與敵方池移除（跟著存檔，整局有效）。
 * - 首領：每層倍率提高、體力有下限（以我方最高體力為基準）、最終首領額外加成，並依層數與等級抽 BOSS 特性。
 * 星蝕的種子／局碼不搬：遠航的地圖與事件全部使用 Math.random，種子無法重現同一局。
 */
import type { Elf } from '../../../types';
import { drawBossTraits, traitDice } from '../v2/bossTraitDraw';
import { attachBossTraits, type BossTraitSpec } from '../../../data/bossTraits';
import { clampLevel, voyageLevelInfo, VOYAGE_LAYERS } from './voyageLevels';
import { getElfDisplayRank } from '../../../utils/elfDisplayRank';
export * from './voyageLevels';

export type VoyageNodeKind = 'combat' | 'elite' | 'boss';
type Stats = Elf['baseStats'];
const KEYS = ['hp', 'atk', 'def', 'spatk', 'spdef', 'speed'] as const;
/**
 * 敵方能力倍率。舊版：每層 +20%，首領狂暴再 ×1.2，首領沒有額外加成。
 * 新版：每層 +22%；首領第 1 層不加倍率、之後每層再 +7%；最終層首領再 ×1.15；首領狂暴 ×1.2；乘上航道等級。
 * 首領另外固定 120 級（voyageEnemyLevel），等級本身約再 +20% 面板與 +19% 等級係數，所以倍率比只靠種族值時低。
 */
export function voyageEnemyMultiplier(kind: VoyageNodeKind, layer: number, level: number, strongBoss: boolean): number {
  const L = Math.max(1, Math.min(VOYAGE_LAYERS, Math.floor(layer) || 1)), info = voyageLevelInfo(level);
  let m = 1 + (L - 1) * 0.22;
  if (kind === 'elite') m *= 1.08 * info.enemy;
  else if (kind === 'boss') m *= (1 + (L - 1) * 0.07) * (L === VOYAGE_LAYERS ? 1.15 : 1) * (strongBoss ? 1.2 : 1) * info.boss;
  else m *= info.enemy;
  return m;
}
/** 首領體力種族值下限：不低於我方最高體力種族值 ×(1.4＋0.15×層)，避免抽到脆皮首領被一擊秒殺。 */
export function bossHpFloor(playerTopHp: number, layer: number, level: number): number {
  return Math.round(Math.max(0, playerTopHp) * (1.4 + 0.15 * Math.max(1, layer)) * (1 + clampLevel(level) * 0.03));
}
export function voyageEnemyStats(base: Stats, o: { kind: VoyageNodeKind; layer: number; level: number; strongBoss?: boolean; playerTopHp?: number }): Stats {
  const m = voyageEnemyMultiplier(o.kind, o.layer, o.level, !!o.strongBoss), out: any = { ...base };
  for (const k of KEYS) out[k] = Math.floor((base[k] || 0) * m);
  if (o.kind === 'boss' && o.playerTopHp) out.hp = Math.max(out.hp, bossHpFloor(o.playerTopHp, o.layer, o.level));
  return out;
}
/** BOSS 特性：首領自 2 級起（或第 4 層起）必帶；精英自 6 級起帶。沿用星蝕的抽取規則（層數視為章數）。 */
export function voyageTraits(kind: VoyageNodeKind, layer: number, level: number, seed: number, nodeId: string, idx: number): BossTraitSpec[] {
  const lv = clampLevel(level);
  const on = kind === 'boss' ? lv >= 2 || layer >= 4 : kind === 'elite' ? lv >= 6 : false;
  if (!on) return [];
  return drawBossTraits(traitDice(seed, layer, nodeId, 0, idx), kind, layer, lv);
}
export function withVoyageTraits<T extends { effects?: any[]; battleStatuses?: Record<string, number> }>(elf: T, specs: BossTraitSpec[]): T {
  return specs.length ? attachBossTraits(elf, specs) : elf;
}

/** 敵方等級：一般 100；精英每層 +3（上限 115）；首領固定 120。 */
export function voyageEnemyLevel(kind: VoyageNodeKind, layer: number): number {
  const L = Math.max(1, Math.min(VOYAGE_LAYERS, Math.floor(layer) || 1));
  return kind === 'boss' ? 120 : kind === 'elite' ? Math.min(115, 100 + (L - 1) * 3) : 100;
}
/**
 * 敵方池（2026-12-12）：改用命運之輪等級，跟著圖鑑新增的精靈自動同步。
 * 舊版用種族值門檻（一般 < 680、精英 670–710、首領 ≥ 700），現在圖鑑幾乎全部 ≥ 700，
 * 一般戰只剩 2–3 隻可抽、精英只剩 1 隻，等於名單沒跟上。
 * - 一般：B／C 級；第 3 層起加入 A 級。
 * - 精英：A 級；第 4 層起加入 S 級。
 * - 首領：S 級（不足時用 A 級補）。
 */
const usable = (e: Elf) => !!e?.skills?.length && Object.values(e.baseStats ?? {}).length === 6 && Object.values(e.baseStats).every(n => Number.isFinite(n) && (n as number) > 0);
export function voyageEnemyPool<T extends Elf>(all: T[], kind: VoyageNodeKind, layer: number): T[] {
  const ok = all.filter(e => e && !e.isExtra && usable(e));
  const ranks = kind === 'boss' ? ['S'] : kind === 'elite' ? (layer >= 4 ? ['A', 'S'] : ['A']) : (layer >= 3 ? ['B', 'C', 'A'] : ['B', 'C']);
  const pool = ok.filter(e => ranks.includes(getElfDisplayRank(e)));
  if (pool.length >= 3) return pool;
  const wider = ok.filter(e => (kind === 'boss' ? ['S', 'A'] : ['S', 'A', 'B', 'C']).includes(getElfDisplayRank(e)));
  return wider.length ? wider : ok;
}
