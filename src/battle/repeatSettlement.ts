/**
 * 重複結算（2026-12-05 卡頓修正）：「每有 N 層／每 X% 傷害／每回合異常」類效果會把同一筆結算重跑 N 次，
 * N 可達上千甚至上億（例：天量傷害 ÷ 每 10% 最大體力）。每次都走完整傷害管線會讓一回合卡住數秒到永久。
 *
 * 規則：
 * - 前幾次各自走正式管線（護盾、護罩、次數免疫、單次上限照常逐次扣）。
 * - 目標陣亡即停止：之後的結算對已陣亡目標沒有作用。
 * - 連續 IDLE 次「沒有造成任何變化」（結算值 ≤0 且目標狀態簽章不變）即停止：剩下的次數結果必定相同（全被擋下）。
 * - 分流（2026-12-05 第二版，次數無上限）：連續 STEADY 次結算值相同（>0）＝進入穩態，剩下的 k 次合併成「一次 k 倍」：
 *   該次期間推入的傷害效果帶 hits=k（落地時單次數值 ×k 再過護盾／護罩／體力），恢復／體力調整 ×k。
 *   與多段攻擊「N連擊合併為一次攻擊傷害結算」同一原則；受擊反應（ON_DAMAGED 等）隨合併的那筆觸發一次。
 * 回傳 ran＝實際呼叫 step 的次數（每次呼叫各產生一筆結算回執），copies＝實際結算的份數（含合併份數）。
 * 呼叫端若有「全部結算完成後」的收尾，要把 count−ran 視為已完成。
 */
export const IDLE_STOP = 3;
export const STEADY = 3;
export interface RepeatOptions {
  /** 目標仍存活；回傳 false 立即停止。 */ alive?: () => boolean;
  /** 目標可被改變的狀態（體力、護盾、護罩、異常、次數防護…）；用來判斷「沒有造成任何變化」。 */ signature?: () => string;
  /** false＝不合併（step 內有不能倍乘的逐次效果時使用）。預設 true。 */ merge?: boolean;
}
// 範圍堆疊：數字＝合併份數，0＝效果結算邊界（其下的倍乘不作用在邊界之上新推入的效果）。
const repeatStack: number[] = [];
/** 目前推入的效果要乘上的份數（引擎 pushEffect 讀取）：最近一次效果結算邊界之後建立的合併範圍相乘。 */
export function repeatHits(): number {
  let k = 1;
  for (let i = repeatStack.length - 1; i >= 0 && repeatStack[i] !== 0; i--) k *= repeatStack[i];
  return k;
}
export function withRepeatHits<T>(k: number, fn: () => T): T {
  repeatStack.push(Math.max(1, Math.floor(k)));
  try { return fn(); } finally { repeatStack.pop(); }
}
/** 引擎結算單一效果時包住：效果的落地與其引發的反應不再被外層倍乘；反應內自己的合併（withRepeatHits）照常作用。 */
export function suspendRepeatHits<T>(fn: () => T): T { repeatStack.push(0); try { return fn(); } finally { repeatStack.pop(); } }
/** 依份數放大效果：傷害帶 hits（落地時單次值 ×hits），恢復／體力調整數值 ×k。其餘效果（紀錄、跳字）原樣。 */
export function scaleEffectForRepeat<E extends { type: string; data?: any }>(effect: E, k: number): E {
  if (!(k > 1) || !effect.data) return effect;
  if (effect.type === 'damage') return { ...effect, data: { ...effect.data, hits: Math.max(1, Math.floor(Number(effect.data.hits) || 1)) * k } };
  if ((effect.type === 'heal' || effect.type === 'adjust_hp') && Number.isFinite(effect.data.amount)) return { ...effect, data: { ...effect.data, amount: Math.floor(effect.data.amount * k) } };
  return effect;
}
/** 落地時的份數（damage 效果 data.hits）。 */
export const effectHits = (data: any): number => { const h = Math.floor(Number(data?.hits) || 1); return h > 1 ? h : 1; };
export function repeatSettle(n: number, step: (i: number) => number | void, opts: RepeatOptions = {}): { ran: number; total: number; copies: number } {
  const count = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  let ran = 0, total = 0, idle = 0, copies = 0, same = 0, prev = NaN, last = opts.signature?.();
  for (let i = 0; i < count; i++) {
    if (opts.alive && !opts.alive()) break;
    const left = count - i;
    if (opts.merge !== false && same >= STEADY && left > 1) {
      // 穩態：剩下 left 份合併為一次（次數無上限、成本固定）。
      const settled = Number(withRepeatHits(left, () => step(i))) || 0;
      ran++; copies += left; total += settled > 0 ? settled * left : 0;
      break;
    }
    const settled = Number(step(i)) || 0;
    ran++; copies++; total += settled > 0 ? settled : 0;
    const now = opts.signature?.();
    if (settled <= 0 && now === last) { if (++idle >= IDLE_STOP) break; } else idle = 0;
    same = settled > 0 && settled === prev ? same + 1 : settled > 0 ? 1 : 0;
    prev = settled; last = now;
  }
  return { ran, total, copies };
}
/** 在場精靈（或指定精靈）的可變狀態簽章。 */
export function elfSignature(elf: any): string {
  if (!elf) return '';
  return JSON.stringify([elf.currentHp, elf.maxHp, elf.shield || 0, elf.barrier || 0, elf.battleStatuses || {}, elf.isDead || false]);
}

import type { BattleEventContext } from '../effects/types';
import { checkElfDead } from './elfAlive';
/** 對某一方（可指定個體）重複結算：目標陣亡或連續無變化即停止。簽章含該方全隊、計時器、印記與個體狀態。 */
export function repeatAgainst(ctx: BattleEventContext, side: 'p1' | 'p2', n: number, step: (i: number) => number | void, targetId?: string, opts: Pick<RepeatOptions, 'merge'> = {}) {
  const target = () => { const team = ctx.getFullTeam?.(side) || []; return targetId ? team.find((e: any) => String(e.battleId || e.id) === targetId) : (side === 'p1' ? ctx.activeP1 : ctx.activeP2); };
  return repeatSettle(n, step, { ...opts, alive: () => { const e = target(); return !e || !checkElfDead(e); }, signature: () => ctx.sideSignature?.(side) ?? elfSignature(target()) });
}
