import type { BattleEventContext } from './types';
import { EffectTiming } from './types';

/** PP恢復不觸發；削除、正常出招及內部消耗共用同一因果鏈。 */
export function isPpConsumption(event: EffectTiming, data: any): boolean {
  // 普通出招已由 ON_PP_CONSUME 通知過攜帶效果；同一次消耗的 PP_CHANGED 帶 consumedNotified，
  // 不可再衍生 pp_consumed 節點，否則每個攜帶槽會重播兩次。
  if (event === EffectTiming.PP_CHANGED && data?.consumedNotified) return false;
  return (event === EffectTiming.ON_PP_CONSUME || event === EffectTiming.PP_CHANGED && data?.removed > 0)
    && Array.isArray(data?.consumedSlots) && data.consumedSlots.length > 0;
}

/** 狀態銀行按持有者隔離，沿用舊攜帶路徑的每槽一次規則，跨路由亦不重播。 */
export function withPpConsumptionChain<T>(ctx: BattleEventContext, event: EffectTiming, data: any, run: () => T): T {
  if (!isPpConsumption(event, data)) return run();
  const existing = ctx.getPlayerState('ppCarryChain');
  if (!existing) ctx.setPlayerState('ppCarryChain', { seen: [] });
  try { return run(); }
  finally { if (!existing) ctx.setPlayerState('ppCarryChain', undefined); }
}

export function claimPpCarriedSlot(ctx: BattleEventContext, slot: number): boolean {
  const chain = ctx.getPlayerState('ppCarryChain');
  if (!chain || chain.seen.includes(slot)) return false;
  chain.seen.push(slot);
  ctx.setPlayerState('ppCarryChain', chain);
  return true;
}
