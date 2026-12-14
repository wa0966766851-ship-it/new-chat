import type { BattleEventContext } from '../../effects/types';
import type { RunState } from '../runtime';
import type { Elf } from '../../types';
import { getMaxPp } from '../../utils/battleHelpers';
import { applyKitPpOperation } from '../../effects/ppOperations';
import { changePp } from '../../effects/newElfOperations';
import { deriveContext } from '../../effects/deriveContext';
import { deferAllyEntry } from '../../effects/deferredEntryEffects';
import { readMarkStacks } from '../../effects/markQueries';
import { applyMarkProgram, markProgramIssue } from '../../effects/markProgram';

type S = 'p1' | 'p2';
type OpFn = (ctx: BattleEventContext, p: any, st: RunState) => boolean | void;

const idOf = (e: any) => String(e?.battleId || e?.id || '');

export const MONIKA_MECHANISM_ACTION_FIELDS: Record<string, readonly string[]> = {
  target_best_opp_prev_turns: ['turns', 'extraTurnsIfMark'],
  pp_restore_collection: ['side', 'scope', 'amount'],
  merge_invalid_turn_effect: ['invalidKind'],
  next_ally_pp_per_hit: ['amount'],
  crit_as_hit_uses: ['uses'],
  kill_schedule_next_enemy_guard: ['markId'],
  mark_gain_if_below_team_total: ['sumId', 'mode', 'mark'],
};

export function monikaMechanismIssue(op: string, p: any, trig: string): string | null {
  if (op === 'target_best_opp_prev_turns') {
    if (!Number.isInteger(p.turns) || p.turns < 1 || p.turns > 10000) return '最優目標系別效果需正整數回合';
    return null;
  }
  if (op === 'pp_restore_collection') {
    if (!['self', 'opp'].includes(p.side) || !['bench', 'team', 'extra'].includes(p.scope) || !Number.isInteger(p.amount) || p.amount <= 0) {
      return '集合恢復PP需單一陣營、有效範圍與正整數點數';
    }
    return null;
  }
  if (op === 'merge_invalid_turn_effect') {
    if (!['屬性', '攻擊'].includes(p.invalidKind)) return '整合無效回合效果需明確技能類別';
    return null;
  }
  if (op === 'next_ally_pp_per_hit') {
    if (!Number.isInteger(p.amount) || p.amount <= 0 || p.amount > 100) return '下隻隊友隨機恢復PP需正整數點數';
    return null;
  }
  if (op === 'crit_as_hit_uses') {
    if (!Number.isInteger(p.uses) || p.uses < 1 || p.uses > 100) return '致命一擊視為命中需正整數次數';
    return null;
  }
  if (op === 'kill_schedule_next_enemy_guard') {
    if (trig !== 'kill' || typeof p.markId !== 'string' || !p.markId || p.markId.length > 200) return '擊敗依印記排程需擊敗節點與有效印記識別碼';
    return null;
  }
  if (op === 'mark_gain_if_below_team_total') {
    if (typeof p.sumId !== 'string' || !p.sumId || p.sumId.length > 200) return '跨隊印記加總比較需有效加總印記識別碼';
    if (p.mode !== undefined && !['total', 'gap'].includes(p.mode)) return '跨隊印記加總獲得模式不明';
    if (!p.mark || typeof p.mark !== 'object') return '跨隊印記加總比較需目標印記設定';
    return markProgramIssue(p.mark);
  }
  return null;
}

export function monikaMechanismOperations(h: {
  liveElf: (ctx: BattleEventContext, side: S) => any;
  addTimer: (
    ctx: BattleEventContext,
    side: S,
    name: string,
    n: number,
    mode: 'turns' | 'uses',
    payload: Record<string, any>,
    pendingActivation?: boolean,
    kind?: 'turn_effect' | 'round_counter',
    benefitThisTurn?: boolean,
    scope?: 'elf' | 'team',
    timerId?: string,
    persistsOffField?: boolean,
  ) => void;
}): Record<string, OpFn> {
  return {
    /** N 回合內以「對手 + 對方上隻在場精靈」中對自身最有利的最優系別作為對手系別計算克制。 */
    target_best_opp_prev_turns: (ctx, p, st) => {
      const kind = !st.sourceKind || st.sourceKind === 'skill' ? 'turn_effect' : 'round_counter';
      h.addTimer(ctx, ctx.actor, '對敵最優系別克制', p.turns, 'turns', { bestTargetOppAndPrev: true }, false, kind, false);
      ctx.addLog(`✨ ${p.turns} 回合內以對手與對方上隻在場精靈的最優系別計算克制係數！`, 'effect');
      return true;
    },

    /** 集合式恢復指定範圍精靈的技能 PP（與 heal_collection 對稱）。 */
    pp_restore_collection: (ctx, p) => {
      const side: S = p.side === 'self' ? ctx.actor : ctx.targetSide;
      const active = side === 'p1' ? ctx.activeP1 : ctx.activeP2;
      const team = (ctx.getFullTeam?.(side) || []).filter((e: Elf) =>
        !e.isVanished && e.currentHp > 0 && (
          p.scope === 'extra' ? !!e.isExtra : !e.isExtra && (p.scope === 'team' || idOf(e) !== idOf(active))
        )
      );
      if (!team.length) return false;
      const adapter: BattleEventContext = deriveContext(ctx, {
        getFullTeam: ctx.getFullTeam || ((s: S) => (s === side ? team : [])),
        updateAnyElf: ctx.updateAnyElf || ((s: S, _id: string, patch: any) => ctx.updateElf(s, patch)),
      });
      let any = false;
      for (const target of team) {
        const res = changePp(adapter, side, target, s => Math.min(getMaxPp(s, target), (s.pp ?? 0) + p.amount), true, 'restore');
        if (res.restored > 0) any = true;
      }
      if (any) ctx.addLog(`💧 恢復己方${p.scope === 'bench' ? '所有不在場精靈' : p.scope === 'extra' ? '所有額外精靈' : '全隊'}各 ${p.amount} 點 PP 值！`, 'effect');
      return any;
    },

    /** 將對手的「指定類別技能無效」效果整合至同側的「附加效果失效」回合類效果，並令該回合類效果回合數 +1。 */
    merge_invalid_turn_effect: (ctx, p) => {
      const oppSide: S = ctx.targetSide;
      const oppTimers = ((oppSide === 'p1' ? ctx.p1Timers : ctx.p2Timers) || []).slice();
      const targetTimer = [...oppTimers].reverse().find((t: any) =>
        t.kind === 'turn_effect' && t.remaining > 0 && t.payload?.block?.addInvalid === p.invalidKind
      );
      if (!targetTimer) return false;

      const regKey = p.invalidKind === '屬性' ? 'utilitySkillInvalidTurns' : 'attackSkillInvalidTurns';
      const invalidTimers = oppTimers.filter((t: any) =>
        t.id !== targetTimer.id && t.remaining > 0 && (
          t.payload?.block?.invalid === p.invalidKind ||
          (Array.isArray(t.payload?.mirrorRegistryKeys) && t.payload.mirrorRegistryKeys.includes(regKey))
        )
      );
      const hasRegInvalid = (Number(ctx.getOpponentState(regKey)) || 0) > 0;
      if (!invalidTimers.length && !hasRegInvalid) return false;

      for (const u of invalidTimers) {
        for (let k = 0; k < (u.remaining ?? 1); k++) ctx.consumeTimer?.(oppSide, u.id);
      }
      if (hasRegInvalid) ctx.setOpponentState(regKey, 0);

      const nextRemaining = targetTimer.remaining + 1;
      const updatedBlock = { ...(targetTimer.payload?.block || {}), addInvalid: p.invalidKind, invalid: p.invalidKind };
      ctx.addTimerTo(oppSide, {
        ...targetTimer,
        name: `${p.invalidKind}技能及附加失效`,
        description: `${p.invalidKind}技能無效且附加效果失效（${nextRemaining} 回合）`,
        remaining: nextRemaining,
        payload: { ...(targetTimer.payload || {}), block: updatedBlock },
      }, false);
      ctx.addLog(`🚫 已將對手的${p.invalidKind}技能無效效果整合至回合類效果，剩餘回合數 +1（目前 ${nextRemaining} 回合）！`, 'effect');
      return true;
    },

    /** 依本次在場造成攻擊傷害的次數，為己方下一隻出戰精靈排程每次隨機恢復 N 點 PP。 */
    next_ally_pp_per_hit: (ctx, p, st) => {
      const hits = Math.max(0, Math.floor(Number(ctx.getPlayerState('fieldOutgoingAttackHits')) || 0));
      if (hits <= 0) return false;
      const body = Array.from({ length: hits }, () => ({
        acts: [{ op: 'pp_add_random', p: { count: 1, amount: p.amount }, label: `隨機恢復${p.amount}點PP` }],
      }));
      return deferAllyEntry(ctx, {
        resource: 'none',
        ratio: 1,
        excludeSource: true,
        replaceKey: `next_ally_pp_per_hit:${idOf(h.liveElf(ctx, ctx.actor))}`,
        body,
        label: `本場累計 ${hits} 次攻擊傷害（下次出戰隨機恢復 ${hits}×${p.amount} 點 PP）`,
      }, st);
    },

    /** 自身下 N 次致命一擊視為命中並強制執行技能附加效果中的命中後／使用成功後效果。 */
    crit_as_hit_uses: (ctx, p) => {
      h.addTimer(ctx, ctx.actor, '致命視為命中並強制觸發效果', p.uses, 'uses', { critAsHit: true });
      ctx.addLog(`🎯 自身下 ${p.uses} 次致命一擊視為命中並強制執行技能命中後／使用成功後效果！`, 'effect');
      return true;
    },

    /** 擊敗對手時依剩餘資源印記層數，排程對手下次出戰精靈 N 回合內無法造成雙方非真實傷害及附加雙方異常狀態。 */
    kill_schedule_next_enemy_guard: (ctx, p) => {
      const turns = readMarkStacks(ctx, { side: 'self', id: p.markId });
      if (!(turns > 0)) return false;
      ctx.setOpponentState('nextElfActionSeal', {
        turns,
        nonTrueDealtZero: true,
        statusInflictGuardKind: 'all',
        sourceSide: ctx.actor,
        sourceBattleId: idOf(h.liveElf(ctx, ctx.actor)),
      });
      ctx.addLog(`🔒 對方下次出戰精靈 ${turns} 回合內無法造成雙方非真實、第三方傷害及附加雙方異常狀態！`, 'effect');
      return true;
    },

    /** 自身指定印記低於己方所有精靈持有另一印記的總和時，獲得等量（或差值）印記。 */
    mark_gain_if_below_team_total: (ctx, p) => {
      const team = ctx.getFullTeam?.(ctx.actor) || [];
      const aliveIds = new Set(team.filter((e: Elf) => !e.isVanished).map(idOf));
      const allMarks = ctx.getAllMarks?.(ctx.actor) || ctx.getMarks(ctx.actor) || [];
      const total = allMarks
        .filter((m: any) => m.id === p.sumId && (!m.ownerBattleId || aliveIds.has(String(m.ownerBattleId))))
        .reduce((n: number, m: any) => n + Math.max(0, Number(m.count) || 0), 0);
      const own = readMarkStacks(ctx, { side: 'self', id: p.mark.id });
      if (!(own < total)) return false;
      const gain = p.mode === 'gap' ? total - own : total;
      if (!(gain > 0)) return false;
      const holder = h.liveElf(ctx, ctx.actor);
      return applyMarkProgram(ctx, { ...p.mark, mode: 'add', count: gain }, holder);
    },
  };
}
