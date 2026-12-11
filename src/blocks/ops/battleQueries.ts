// 通用查詢件（2026-12-11；暴亂·格勞瑞魂印「暴」與王·塵螭流霆需要）。
// - hp_percent_sum{basis}：雙方在場精靈的體力百分比（每方 floor 至整數 0-100）加總寫入 st.lastAmount，
//   後續積木以 lastAmount 計數或增幅（boost perLastAmount、repeat_body from lastAmount）。
//   basis 'current'＝當前體力百分比；'lost'＝已損失體力百分比。
// - 條件 type_matchup_cmp{typeA,typeB,op}：比較 typeA／typeB 對在場對手的克制倍數。
// - 條件 max_hp_cmp{side,op}：比較自身與對手的體力上限。
import type {BattleEventContext} from '../../effects/types';
import type {RunState} from '../runtime';
import {getTypeMatchup} from '../../utils/statCalculator';

export const BATTLE_QUERY_ACTION_FIELDS: Record<string, readonly string[]> = {
  hp_percent_sum: ['basis'],
};
export const BATTLE_QUERY_CONDITION_FIELDS: Record<string, readonly string[]> = {
  type_matchup_cmp: ['typeA', 'typeB', 'op'],
  max_hp_cmp: ['side', 'op'],
};

const COMPARE = ['低於', '小於', '高於', '大於', '不低於', '不小於', '不高於', '不大於'];
const cmp = (a: number, op: string, b: number) => op === '低於' || op === '小於' ? a < b : op === '高於' || op === '大於' ? a > b
  : op === '不低於' || op === '不小於' ? a >= b : op === '不高於' || op === '不大於' ? a <= b : false;

export function battleQueryActionIssue(op: string, p: any): string | null {
  if (op !== 'hp_percent_sum') return null;
  if (!['current', 'lost'].includes(p.basis)) return '體力百分比合計需明確當前或已損失體力';
  return null;
}

export function battleQueryConditionIssue(c: Record<string, any>): string | undefined {
  if (c.c === 'type_matchup_cmp') {
    if (typeof c.p?.typeA !== 'string' || !c.p.typeA || typeof c.p?.typeB !== 'string' || !c.p.typeB) return '克制比較需明確兩個屬性';
    if (!COMPARE.includes(c.p?.op)) return '克制比較運算不明';
  }
  if (c.c === 'max_hp_cmp') {
    if (!['self', 'opp'].includes(c.p?.side)) return '體力上限比較需明確持有者';
    if (!COMPARE.includes(c.p?.op)) return '體力上限比較運算不明';
  }
  return undefined;
}

export function battleQueryEvalCond(ctx: BattleEventContext, c: any): boolean | undefined {
  if (c.c === 'type_matchup_cmp') {
    const target = ctx.target;
    const a = getTypeMatchup(c.p.typeA, target?.type || '');
    const b = getTypeMatchup(c.p.typeB, target?.type || '');
    return cmp(a, c.p.op, b);
  }
  if (c.c === 'max_hp_cmp') {
    const self = ctx.self, opp = ctx.target;
    if (!self || !opp) return false;
    return c.p.side === 'self' ? cmp(self.maxHp, c.p.op, opp.maxHp) : cmp(opp.maxHp, c.p.op, self.maxHp);
  }
  return undefined;
}

export function battleQueryOperations({liveElf}: {liveElf: (ctx: any, side: any) => any}) {
  return {
    hp_percent_sum: (ctx: BattleEventContext, p: any, st: RunState): boolean => {
      const pct = (side: 'p1' | 'p2') => {
        const e = liveElf(ctx, side);
        if (!e || !(e.maxHp > 0)) return 0;
        const cur = Math.max(0, Math.min(e.maxHp, e.currentHp));
        const ratio = p.basis === 'lost' ? (e.maxHp - cur) / e.maxHp : cur / e.maxHp;
        return Math.floor(ratio * 100);
      };
      st.lastAmount = pct(ctx.actor) + pct(ctx.targetSide);
      return true;
    },
  };
}
