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

export const VOYAGE_MAX_LEVEL = 10;
export const VOYAGE_LAYERS = 6;
export interface VoyageLevelInfo { level: number; name: string; enemy: number; boss: number; beans: number; fuel: number; exp: number; traits: boolean; detail: string[] }
const NAMES = ['近港', '外環', '碎帶', '暗流', '裂隙', '風暴', '深空', '黑域', '星墳', '終焉', '無光'];
/** 每級：敵方 +6%、首領再 +6%；4 級起賽爾豆 −20／級；7 級起燃料 −1；經驗 +10%／級；2 級起首領帶特性。 */
export function voyageLevelInfo(level: number): VoyageLevelInfo {
  const lv = clampLevel(level);
  const enemy = 1 + lv * 0.06, boss = enemy * (1 + lv * 0.06);
  const beans = lv >= 4 ? -(lv - 3) * 20 : 0, fuel = lv >= 7 ? -1 : 0, exp = 1 + lv * 0.1, traits = lv >= 2;
  const detail = [`敵方能力 ×${enemy.toFixed(2)}`, `首領能力 ×${boss.toFixed(2)}`];
  if (traits) detail.push('首領附帶 BOSS 特性');
  if (beans) detail.push(`起始賽爾豆 ${beans}`);
  if (fuel) detail.push(`起始燃料 ${fuel * 2}`);
  return { level: lv, name: NAMES[lv], enemy, boss, beans, fuel, exp, traits, detail };
}
export const clampLevel = (n: unknown) => Math.max(0, Math.min(VOYAGE_MAX_LEVEL, Math.floor(Number(n) || 0)));

/** 禁用上限：基本 3 隻，每 3 級多 1 隻。 */
export const voyageBanCap = (level: number) => 3 + Math.floor(clampLevel(level) / 3);
export const elfBaseId = (e: Pick<Elf, 'id'>) => String(e.id).split('__')[0];
export function sanitizeBans(raw: unknown, level: number): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter(x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(x)))].slice(0, voyageBanCap(level));
}
/** 招募與敵方使用的精靈池：剔除禁用。全部被禁時回原池，避免空池。 */
export function voyagePool<T extends Pick<Elf, 'id'>>(all: T[], bans: readonly string[]): T[] {
  if (!bans.length) return all;
  const s = new Set(bans), out = all.filter(e => !s.has(elfBaseId(e)));
  return out.length ? out : all;
}

/** 起始資源（出航摘要與局內初始值共用）。 */
export function voyageStart(level: number, diamonds: number) {
  const info = voyageLevelInfo(level);
  return { diamonds, beans: Math.max(0, 200 + info.beans), fuel: Math.max(1, 10 + info.fuel * 2), maxFuel: 10 };
}
