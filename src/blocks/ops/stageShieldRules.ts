// 能力等級上限、克制倍數視圖、次數制傷害倍率、逐項能力吸取等通用件（2026-11-30；起始災厄.潘朵拉、無序·怒殛首用）。
// 只以參數表達對象與數值，不含任何精靈專屬分支。
import type { BattleEventContext } from '../../effects/types';
import type { RunState } from '../runtime';
import { StatusRegistry } from '../../effects/statusRegistry';
import { canonicalStatusName } from '../../effects/statusIdentity';
import { hidesDownFromOpponent } from '../../battle/stageViewRules';
import { checkElfDead } from '../../battle/elfAlive';
import { repeatAgainst } from '../../battle/repeatSettlement';

type S = 'p1' | 'p2';
const STAGES = ['atk', 'def', 'spatk', 'spdef', 'speed', 'accuracy'] as const;
const SIDES = ['self', 'opp', 'both'];
const int = (v: any, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;

export const STAGE_SHIELD_ACTION_FIELDS: Record<string, readonly string[]> = {
  // 體力上限提升固定點數（目前體力不變）。
  maxhp_add: ['side', 'amount'],
  // 能力等級高於 max 的項目降到 max（「至少降至全屬性-1」）；照常經過能力下降免疫。
  stage_ceiling: ['side', 'max'],
  // 最優屬性（定義見 battle/skillTypeOverride.ts bestTypeMultiplier；候選＝該次技能的系別組成）：
  // N回合內對手受到的技能傷害取攻方技能系別中最高的克制倍數、對手造成的技能傷害取其技能系別中最低的克制倍數（皆對己方最有利）。
  matchup_favor_turns: ['turns', 'next'],
  // N回合內對手受到攻擊傷害時，克制倍數取攻擊方所選技能系別組成中的最優屬性（取最高，同特質「戰士」）。
  incoming_best_part_turns: ['turns', 'next'],
  // 下 N 次（受到／造成）指定分類傷害×mult；每次實際套用消耗1次。
  damage_multiplier_uses: ['side', 'dir', 'kind', 'mult', 'uses'],
  // 在場雙方（或指定一方）每處於一種能力下降（或提升）狀態，吸取 flat 點固定體力。
  drain_per_stage_kinds: ['flat', 'kind', 'sides'],
  // 依計數把 flat 拆成「每單位 unit 比例」與其餘部分：complement=false 取前者、true 取後者。
  dmg_counter_fraction: ['flat', 'type', 'per', 'unit', 'complement'],
  // N回合內指定方異常回合數無法自然下降。
  status_tick_freeze_turns: ['side', 'turns'],
  // ── 2026-11-30 無序·怒殛 ──
  // 解除指定方除 except 以外的所有異常狀態。
  cure_status_except: ['side', 'exclude'],
  // 記錄雙方護盾＋護罩總和到自身狀態鍵（當回合）。
  snapshot_protections: ['key'],
  // 本次造成的攻擊傷害不小於狀態鍵記錄的數值（outgoing 公式節點）。
  damage_floor_from_state: ['key'],
  // 為對象附加 kind（shield／barrier）：未持有時附加等量（上一數值），已持有時刷新為 of 最大體力×refreshRatio。
  protection_add_or_refresh: ['sides', 'kind', 'refreshRatio', 'refreshOf'],
  // 吸取對手所有技能各 amount 點PP並恢復自身相同位置；吸取後PP不大於 lowThreshold 的技能所屬類型 N回合內附加效果失效。
  pp_steal_all_slots: ['amount', 'lowThreshold', 'lowSealTurns', 'sealOnLow'],
  // 持有者存活（含背包）期間，雙方處於指定異常時異常回合數不會減少。
  status_tick_freeze_while_alive: ['statuses'],
  // 受到的異常（非衍化類、非附屬類）於當回合結束時衍化為指定異常。
  evolve_received_status: ['to', 'turns'],
  // 登場時令己方「能力值總和低於自身且每項不大於自身」的額外精靈消逝（最多 max 個），每消逝一隻雙防提升 ratio。
  vanish_weaker_extras: ['max', 'ratio'],
  // 對手選擇的技能每有 per 點PP，當回合己方在場精靈受到的固定／百分比傷害額外減半1次。
  selected_pp_halving_round: ['perPp'],
  // 己方其他在場精靈存在護盾或護罩且當回合存在降低體力恢復效果：消除其回合類效果並恢復護盾與護罩總和×ratio 體力。
  guardian_protection_heal: ['ratio'],
  // 本次攻擊連擊+base，自身每項能力提升／對手每項能力下降再+1；每次連擊獨立吸取 drainPerHit 點固定體力。
  combo_add_by_stages: ['base', 'drainPerHit'],
  // 令對象指定類型技能PP值不高於 cap（本回合起 turns 回合，回合開始與回合結束再次壓回）。
  pp_cap_turns: ['side', 'kind', 'cap', 'turns'],
  // 雙方所有技能PP值等同於本技能目前PP值（不超過各自上限）。
  pp_match_current_skill: [],
  // N回合內（含當回合）自身使用技能不消耗PP值。
  pp_free_turns: ['turns'],
  // 消除雙方護盾與護罩，並附加對手等同於消除量的百分比傷害。
  clear_protections_damage: [],
  // 平均雙方能力等級（向零取整）。
  stage_average: [],
  // 依計數重複獨立吸取 flat 點體力。
  drain_repeat_by_counter: ['flat', 'per'],
  // 內部：異常扣減前，持有者仍存活時令指定異常本次不減少（status_tick_freeze_while_alive 建立）。
  stop_status_tick_if_owner: ['statuses', 'ownerSide', 'ownerId'],
  // 內部：回合結束時，若接受異常的精靈仍在場，將其 from 異常衍化為 to（evolve_received_status 建立；持有者在背包也生效）。
  evolve_pending_status: ['from', 'to', 'turns', 'targetId'],
  // 「N回合內（自身／對手）回合類效果無法被消除」：from=any 任何來源都擋；from=opponent 只擋對手發動的消除（「無法被對手消除」）。
  turn_effect_guard_turns: ['side', 'turns', 'from', 'next'],
  // 「以下效果不被視為回合類效果」：子流程建立的計時效果改為一般持續計數，不參與消除回合類效果、處於回合類效果判定與後出手延長。
  not_turn_effect: ['body'],
  // ── 2026-12-01 官方詞條預做（通用，不含專屬名詞）──
  // 「隨機恢復 min～max 點體力」。
  heal_random: ['side', 'min', 'max'],
  // 「N回合內受到的（攻擊）傷害減少 X 點」：每次受傷固定減免（非真實傷害）。
  flat_reduction_turns: ['turns', 'flat', 'kind', 'next'],
  // 令對象指定類型技能PP值不高於 cap（pp_cap_turns 使用）。
  pp_clamp: ['side', 'kind', 'cap'],
};
export const STAGE_SHIELD_CONDITION_FIELDS: Record<string, readonly string[]> = {
  // 能力變化事件的主體在持有者的哪一方（team_stat_changed／stat_changed）。
  stat_event_side: ['side'],
};
export function stageShieldConditionIssue(c: any): string | undefined {
  if (c?.c !== 'stat_event_side') return undefined;
  return ['self', 'opp'].includes(c.p?.side) ? undefined : '能力變化事件需指定自身或對手';
}
export function stageShieldEvalCond(ctx: BattleEventContext, c: any): boolean | undefined {
  if (c?.c !== 'stat_event_side') return undefined;
  const d = (ctx as any).effectEventData || {};
  const subject = d.side ?? d.targetSide;
  if (!subject) return false;
  return c.p.side === 'self' ? subject === ctx.actor : subject !== ctx.actor;
}

export function stageShieldActionIssue(op: string, p: any): string | null {
  if (op === 'maxhp_add') return ['self', 'opp'].includes(p.side) && int(p.amount, 1, 1e9) ? null : '體力上限提升需對象與正整數';
  if (op === 'stage_ceiling') return SIDES.includes(p.side) && int(p.max, -6, 6) ? null : '能力等級上限需對象與-6至6';
  if (op === 'matchup_favor_turns' || op === 'incoming_best_part_turns') return int(p.turns, 1, 99) && (p.next === undefined || typeof p.next === 'boolean') ? null : '克制視圖需回合數';
  if (op === 'damage_multiplier_uses') return ['self', 'opp'].includes(p.side) && ['in', 'out'].includes(p.dir) && ['攻擊', '技能', '非真實', '固定', '百分比'].includes(p.kind) && p.mult > 0 && int(p.uses, 1, 99) ? null : '次數傷害倍率需目標、方向、分類、正倍率與次數';
  if (op === 'drain_per_stage_kinds') return int(p.flat, 1, 1e9) && ['up', 'down'].includes(p.kind) && SIDES.includes(p.sides) ? null : '逐項能力吸取需固定量、方向與對象';
  if (op === 'dmg_counter_fraction') return int(p.flat, 1, 1e9) && ['真實', '固定', '百分比'].includes(p.type) && typeof p.per === 'string' && p.unit > 0 && p.unit <= 1 && typeof p.complement === 'boolean' ? null : '計數拆分傷害需數值、分類、計數與比例';
  if (op === 'status_tick_freeze_turns') return ['self', 'opp'].includes(p.side) && int(p.turns, 1, 99) ? null : '異常回合凍結需對象與回合數';
  const names = (v: any) => Array.isArray(v) && v.length >= 1 && v.length <= 20 && v.every((n: any) => typeof n === 'string' && !!n && n.length <= 20);
  const key = (v: any) => typeof v === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(v);
  if (op === 'cure_status_except') return ['self', 'opp'].includes(p.side) && names(p.exclude) ? null : '保留異常的解除需對象與異常清單';
  if (op === 'snapshot_protections' || op === 'damage_floor_from_state') return key(p.key) ? null : '需狀態鍵';
  if (op === 'protection_add_or_refresh') return SIDES.includes(p.sides) && ['shield', 'barrier'].includes(p.kind) && p.refreshRatio > 0 && p.refreshRatio <= 1 && ['self', 'opp'].includes(p.refreshOf) ? null : '護盾／護罩刷新需對象、種類與刷新比例';
  // sealOnLow=false 時只做純吸取＋自身同位回復，不附加低 PP 的技能失效（向後相容：預設 true）。
  if (op === 'pp_steal_all_slots') return int(p.amount, 1, 99)
    && (p.sealOnLow === false || int(p.lowThreshold, 0, 99) && int(p.lowSealTurns, 1, 99))
    ? null : 'PP吸取需數量，啟用低PP附加時另需門檻與回合數';
  if (op === 'status_tick_freeze_while_alive') return names(p.statuses) ? null : '需異常清單';
  if (op === 'evolve_received_status') return typeof p.to === 'string' && !!StatusRegistry[p.to] && int(p.turns, 1, 99) ? null : '衍化目標需已登記異常與回合數';
  if (op === 'vanish_weaker_extras') return int(p.max, 1, 6) && p.ratio > 0 && p.ratio <= 10 ? null : '額外精靈消逝需上限與比例';
  if (op === 'selected_pp_halving_round') return int(p.perPp, 1, 99) ? null : '每N點PP需正整數';
  if (op === 'guardian_protection_heal') return p.ratio > 0 && p.ratio <= 10 ? null : '盾罩總和恢復需比例';
  if (op === 'combo_add_by_stages') return int(p.base, 0, 99) && int(p.drainPerHit, 0, 1e6) ? null : '連擊需基礎次數與每次吸取量';
  if (op === 'pp_cap_turns') return ['self', 'opp'].includes(p.side) && ['攻擊', '屬性', 'all'].includes(p.kind) && int(p.cap, 0, 99) && int(p.turns, 1, 99) ? null : 'PP上限需對象、類型、上限與回合數';
  if (op === 'pp_free_turns') return int(p.turns, 1, 99) ? null : '不消耗PP需回合數';
  if (op === 'drain_repeat_by_counter') return int(p.flat, 1, 1e9) && typeof p.per === 'string' ? null : '重複吸取需固定量與計數';
  if (op === 'stop_status_tick_if_owner') return names(p.statuses) && ['p1', 'p2'].includes(p.ownerSide) && typeof p.ownerId === 'string' ? null : '需異常清單與持有者';
  if (op === 'evolve_pending_status') return typeof p.from === 'string' && typeof p.to === 'string' && !!StatusRegistry[p.to] && int(p.turns, 1, 99) && typeof p.targetId === 'string' ? null : '衍化需來源、目標異常、回合數與對象';
  if (op === 'turn_effect_guard_turns') return ['self', 'opp'].includes(p.side) && int(p.turns, 1, 99) && ['any', 'opponent'].includes(p.from ?? 'any') && (p.next === undefined || typeof p.next === 'boolean') ? null : '回合類效果保護需對象、回合數與來源（任何／對手）';
  if (op === 'heal_random') return ['self', 'opp'].includes(p.side ?? 'self') && int(p.min, 0, 1e6) && int(p.max, 0, 1e6) && p.max >= p.min ? null : '隨機恢復需整數區間';
  // 固定減免只作用於非真實傷害（真實傷害不吃減傷）；範圍用 battle/damageKinds 的統一選項。
  if (op === 'flat_reduction_turns') return int(p.turns, 1, 99) && int(p.flat, 1, 1e6) && (p.kind === undefined || ['全部', '攻擊', '物理', '特殊', '技能', '非真實', '固定', '百分比'].includes(p.kind)) ? null : '固定減傷需回合數、點數與傷害範圍（真實傷害不可減免）';
  if (op === 'not_turn_effect') return Array.isArray(p.body) && p.body.length > 0 ? null : '不被視為回合類效果需子流程';
  if (op === 'pp_clamp') return ['self', 'opp'].includes(p.side) && ['攻擊', '屬性', 'all'].includes(p.kind) && int(p.cap, 0, 99) ? null : 'PP上限需對象、類型與上限';
  return null;
}

export function stageShieldOperations(h: {
  liveElf: (ctx: BattleEventContext, side: S) => any;
  addBlockTimer: (...args: any[]) => any;
  runAct: (ctx: BattleEventContext, act: any, st: RunState) => boolean;
  runStmts?: (ctx: BattleEventContext, body: any[], st: RunState) => any;
  counters: () => Record<string, (ctx: BattleEventContext) => number>;
}) {
  const sideOf = (ctx: BattleEventContext, s: string): S => (s === 'opp' ? ctx.targetSide : ctx.actor);
  const sidesOf = (ctx: BattleEventContext, s: string): S[] => (s === 'both' ? [ctx.actor, ctx.targetSide] : [sideOf(ctx, s)]);
  const setFor = (ctx: BattleEventContext, side: S) => (side === ctx.actor ? ctx.setPlayerState : ctx.setOpponentState);
  const getFor = (ctx: BattleEventContext, side: S) => (side === ctx.actor ? ctx.getPlayerState : ctx.getOpponentState);
  // 「下N回合」寫入當回合不扣減的計數：當回合結束扣1後剛好剩 N。
  const turnKey = (ctx: BattleEventContext, side: S, key: string, turns: number, next: boolean) => {
    const value = turns + (next ? 1 : 0);
    setFor(ctx, side)(key, Math.max(value, Number(getFor(ctx, side)(key)) || 0));
  };
  return {
    turn_effect_guard_turns: (ctx: BattleEventContext, p: any) => {
      const side = sideOf(ctx, p.side), opp = (p.from ?? 'any') === 'opponent';
      turnKey(ctx, side, opp ? 'turnEffectsUnclearableByOppTurns' : 'turnEffectsUnclearableTurns', p.turns, !!p.next);
      ctx.addLog(`🛡️ ${p.next ? '下' : ''}${p.turns}回合內${side === ctx.actor ? '自身' : '對手'}回合類效果無法被${opp ? '對手' : ''}消除！`, 'effect');
      return true;
    },
    heal_random: (ctx: BattleEventContext, p: any) => {
      const rng = (ctx as any).rng || Math.random, amount = p.min + Math.floor(rng() * (p.max - p.min + 1));
      if (!(amount > 0)) return false;
      ctx.applyHeal(sideOf(ctx, p.side ?? 'self'), amount);
      return true;
    },
    flat_reduction_turns: (ctx: BattleEventContext, p: any) => {
      h.addBlockTimer(ctx, ctx.actor, `受到${p.kind || ''}傷害減少${p.flat}點`, p.turns, 'turns', { flatIn: p.flat, kind: p.kind || '非真實' }, !!p.next);
      return true;
    },
    not_turn_effect: (ctx: BattleEventContext, p: any, st: RunState) => {
      const scoped = Object.assign(Object.create(ctx), { notTurnEffectScope: true });
      return !!h.runStmts?.(scoped, p.body, st);
    },
    maxhp_add: (ctx: BattleEventContext, p: any) => {
      const side = sideOf(ctx, p.side), e = h.liveElf(ctx, side);
      if (!e) return false;
      const maxHp = e.maxHp + p.amount;
      ctx.updateElf(side, { maxHp, ...(e.calculatedStats ? { calculatedStats: { ...e.calculatedStats, hp: maxHp } } : {}) } as any);
      ctx.addLog(`❤️ 【${e.name}】體力上限提升 ${p.amount} 點（${maxHp}）！`, 'effect');
      return true;
    },
    stage_ceiling: (ctx: BattleEventContext, p: any) => {
      let any = false;
      for (const side of sidesOf(ctx, p.side)) {
        const stages = h.liveElf(ctx, side)?.statStages || {};
        const change: Record<string, number> = {};
        for (const k of STAGES) { const v = Number(stages[k]) || 0; if (v > p.max) change[k] = p.max - v; }
        if (!Object.keys(change).length) continue;
        const r = ctx.applyStatChange(side, change);
        any = (r ? r.success : true) || any;
      }
      return any;
    },
    matchup_favor_turns: (ctx: BattleEventContext, p: any) => {
      turnKey(ctx, ctx.targetSide, 'matchupFavorTurns', p.turns, !!p.next);
      ctx.addLog(`🧿 ${p.turns}回合內對手受到／造成的技能傷害克制倍數取技能系別中對己方最優的屬性！`, 'effect');
      return true;
    },
    incoming_best_part_turns: (ctx: BattleEventContext, p: any) => {
      turnKey(ctx, ctx.targetSide, 'incomingBestPartTurns', p.turns, !!p.next);
      ctx.addLog(`🧿 ${p.next ? '下' : ''}${p.turns}回合對手受到攻擊傷害時，克制倍數取所選技能屬性中最優的系別！`, 'effect');
      return true;
    },
    damage_multiplier_uses: (ctx: BattleEventContext, p: any, st: RunState) => {
      h.addBlockTimer(ctx, sideOf(ctx, p.side), p.dir === 'in' ? `下${p.uses}次受到${p.kind}傷害×${p.mult}` : `下${p.uses}次${p.kind}傷害×${p.mult}`, p.uses, 'uses',
        { [p.dir === 'in' ? 'dmgInMult' : 'dmgOutMult']: p.mult, kind: p.kind, consumeOnDamage: true, sourceKind: st.sourceKind || 'skill' });
      return true;
    },
    drain_per_stage_kinds: (ctx: BattleEventContext, p: any, st: RunState) => {
      const n = sidesOf(ctx, p.sides).reduce((sum, side) => sum + Object.values(h.liveElf(ctx, side)?.statStages || {})
        .filter((v: any) => (p.kind === 'down' ? Number(v) < 0 : Number(v) > 0)).length, 0);
      if (!n) { st.lastAmount = 0; return false; }
      return h.runAct(ctx, { op: 'drain', p: { flat: p.flat * n }, label: `每項能力${p.kind === 'down' ? '下降' : '提升'}吸取${p.flat}` }, st);
    },
    dmg_counter_fraction: (ctx: BattleEventContext, p: any, st: RunState) => {
      const n = h.counters()[p.per]?.(ctx) ?? 0;
      const part = Math.min(1, n * p.unit);
      const amount = Math.floor(p.flat * (p.complement ? 1 - part : part));
      if (amount <= 0) return false;
      return h.runAct(ctx, { op: 'dmg', p: { flat: amount, type: p.type }, label: `${amount}點${p.type}傷害` }, st);
    },
    status_tick_freeze_turns: (ctx: BattleEventContext, p: any, st: RunState) => {
      h.addBlockTimer(ctx, sideOf(ctx, p.side), '異常回合數無法自然下降', p.turns, 'turns',
        { trig: 'status_tick', body: [{ acts: [{ op: 'stop_status_tick', p: {}, label: '異常回合數不下降' }] }], sourceKind: st.sourceKind || 'skill' },
        false, st.sourceKind === 'skill' || !st.sourceKind ? 'turn_effect' : 'round_counter', true);
      ctx.addLog(`⏸️ ${p.turns}回合內${p.side === 'opp' ? '對手' : '自身'}異常回合數無法自然下降！`, 'effect');
      return true;
    },
    cure_status_except: (ctx: BattleEventContext, p: any) => {
      const side = sideOf(ctx, p.side), e = h.liveElf(ctx, side);
      const keep = new Set(p.exclude.map((n: string) => canonicalStatusName(n)));
      const list = Object.entries(ctx.getStatuses(e) || {}).filter(([n, t]) => Number(t) > 0 && !keep.has(canonicalStatusName(n))).map(([n]) => n);
      if (!list.length) return false;
      return h.runAct(ctx, { op: 'cure_status', p: { side: p.side, statuses: list }, label: '解除異常' }, { last: null, lastAmount: 0 } as RunState);
    },
    snapshot_protections: (ctx: BattleEventContext, p: any) => {
      const total = [ctx.actor, ctx.targetSide].reduce((n, side) => { const e = h.liveElf(ctx, side); return n + (Number(e?.shield) || 0) + (Number(e?.barrier) || 0); }, 0);
      ctx.setPlayerState(p.key, total); ctx.setPlayerState(p.key + ':round', ctx.roundNumber);
      return total > 0;
    },
    damage_floor_from_state: (ctx: BattleEventContext, p: any, st: RunState) => {
      const comp = st.event?.data?.damageComp;
      if (!comp || comp.isIncoming || ctx.getPlayerState(p.key + ':round') !== ctx.roundNumber) return false;
      const floor = Number(ctx.getPlayerState(p.key)) || 0;
      if (floor <= 0) return false;
      comp.floor = Math.max(comp.floor || 0, floor);
      return true;
    },
    protection_add_or_refresh: (ctx: BattleEventContext, p: any, st: RunState) => {
      const amount = Math.max(0, Math.floor(st.lastAmount || 0));
      const ref = h.liveElf(ctx, sideOf(ctx, p.refreshOf));
      const refresh = Math.floor((ref?.maxHp || 0) * p.refreshRatio);
      let any = false;
      for (const side of sidesOf(ctx, p.sides)) {
        const e = h.liveElf(ctx, side);
        if (!e || checkElfDead(e)) continue;
        const cur = Number(e[p.kind]) || 0;
        const next = cur > 0 ? refresh : amount;
        if (next <= 0) continue;
        ctx.updateElf(side, { [p.kind]: next } as any);
        any = true;
      }
      if (any) ctx.addLog(`🛡️ ${p.kind === 'shield' ? '護盾' : '護罩'}：雙方附加（已持有則刷新至${refresh}）`, 'effect');
      return any;
    },
    pp_steal_all_slots: (ctx: BattleEventContext, p: any) => {
      const opp = h.liveElf(ctx, ctx.targetSide), self = h.liveElf(ctx, ctx.actor);
      if (!opp?.skills?.length || !self) return false;
      let any = false;
      const kinds = new Set<string>();
      const oppSkills = opp.skills.map((sk: any) => ({ ...sk })), selfSkills = (self.skills || []).map((sk: any) => ({ ...sk }));
      oppSkills.forEach((sk: any, i: number) => {
        const before = Number(sk.pp) || 0, taken = Math.min(p.amount, before);
        if (taken > 0) {
          sk.pp = before - taken; any = true;
          const mine = selfSkills[i];
          if (mine) mine.pp = Math.min(mine.maxPp ?? mine.pp + taken, (Number(mine.pp) || 0) + taken);
        }
        if ((Number(sk.pp) || 0) <= p.lowThreshold) kinds.add(sk.category === '屬性' ? '屬性' : '攻擊');
      });
      if (!any) return false;
      ctx.updateElf(ctx.targetSide, { skills: oppSkills } as any);
      ctx.updateElf(ctx.actor, { skills: selfSkills } as any);
      ctx.addLog(`🔋 吸取對手所有技能各${p.amount}點PP，恢復自身相同位置！`, 'effect');
      if (p.sealOnLow !== false) for (const kind of kinds) h.runAct(ctx, { op: 'add_invalid_turns', p: { kind, turns: p.lowSealTurns }, label: `${kind}技能附加效果失效` }, { last: null, lastAmount: 0 } as RunState);
      return true;
    },
    status_tick_freeze_while_alive: (ctx: BattleEventContext, p: any) => {
      const ownerSide = ctx.actor, ownerId = String(ctx.self?.battleId || ctx.self?.id || '');
      for (const side of [ctx.actor, ctx.targetSide] as S[]) {
        h.addBlockTimer(ctx, side, `${p.statuses.join('、')}回合數不會減少`, 9999, 'turns',
          { trig: 'status_tick', body: [{ acts: [{ op: 'stop_status_tick_if_owner', p: { statuses: p.statuses, ownerSide, ownerId }, label: '異常回合數不減少' }] }], sourceKind: 'soul' },
          false, 'round_counter', true, 'team', `freezeWhileAlive:${ownerSide}:${ownerId}:${side}`, true);
      }
      return true;
    },
    evolve_pending_status: (ctx: BattleEventContext, p: any, st: RunState) => {
      const active = h.liveElf(ctx, ctx.actor);
      if (!active || String(active.battleId || active.id) !== p.targetId) return false;
      return h.runAct(ctx, { op: 'convert_status', p: { side: 'self', status: p.to, turns: p.turns, from: p.from }, label: `衍化為${p.to}` }, st);
    },
    stop_status_tick_if_owner: (ctx: BattleEventContext, p: any, st: RunState) => {
      const data = (ctx as any).effectEventData || st.event?.data?.effectEventData || st.event?.data;
      if (!data?.status || !p.statuses.some((n: string) => canonicalStatusName(n) === canonicalStatusName(data.status))) return false;
      const owner = (ctx.getFullTeam?.(p.ownerSide) || []).find((e: any) => String(e.battleId || e.id) === p.ownerId);
      if (!owner || checkElfDead(owner) || owner.isVanished) return false;
      data.skipTick = true;
      return true;
    },
    evolve_received_status: (ctx: BattleEventContext, p: any) => {
      const d = (ctx as any).effectEventData || {};
      const name = canonicalStatusName(String(d.status || ''));
      const entry = StatusRegistry[name];
      if (!entry || name === canonicalStatusName(p.to)) return false;
      const cats: string[] = entry.categories || [];
      if (cats.includes('EVOLUTIONARY') || cats.includes('AUXILIARY')) return false;
      // 受方＝事件主體（出戰背包觀察時是在場隊友，不是背包裡的持有者）；計時器掛全隊範圍，持有者不在場也照樣結算。
      const recipient: S = d.targetSide || (ctx as any).eventSide || ctx.actor;
      const targetId = String((ctx as any).eventOwnerBattleId || ctx.self?.battleId || ctx.self?.id || '');
      h.addBlockTimer(ctx, recipient, `${name}將衍化為${p.to}`, 1, 'uses',
        { trig: 'round_end', once: true, body: [{ acts: [{ op: 'evolve_pending_status', p: { from: name, to: p.to, turns: p.turns, targetId }, label: `衍化為${p.to}` }] }], sourceKind: 'soul' },
        false, undefined, true, 'team', `evolvePending:${recipient}:${targetId}:${name}`, true);
      ctx.addLog(`🌀 ${name}視為衍化類異常，當回合結束時衍化為${p.to}！`, 'effect');
      return true;
    },
    vanish_weaker_extras: (ctx: BattleEventContext, p: any) => {
      const self = h.liveElf(ctx, ctx.actor);
      if (!self?.calculatedStats) return false;
      const keys = ['hp', 'atk', 'def', 'spatk', 'spdef', 'speed'];
      const sum = (e: any) => keys.reduce((n, k) => n + (k === 'hp' ? Number(e.maxHp) || 0 : Number(e.calculatedStats?.[k]) || 0), 0);
      const mine = sum(self);
      const extras = (ctx.getFullTeam?.(ctx.actor) || []).filter((e: any) => e.isExtra && !e.isVanished && !checkElfDead(e)
        && sum(e) < mine && keys.every(k => (k === 'hp' ? Number(e.maxHp) || 0 : Number(e.calculatedStats?.[k]) || 0) <= (k === 'hp' ? self.maxHp : self.calculatedStats[k]))).slice(0, p.max);
      let n = 0;
      for (const extra of extras) { if ((ctx as any).killExtraElf?.(ctx.actor, extra, { vanish: true }) !== false) { ctx.vanishElf?.(ctx.actor, extra); n++; } }
      if (!n) return false;
      const live = h.liveElf(ctx, ctx.actor), mult = (1 + p.ratio) ** n;
      ctx.updateElf(ctx.actor, { calculatedStats: { ...live.calculatedStats, def: Math.floor(live.calculatedStats.def * mult), spdef: Math.floor(live.calculatedStats.spdef * mult) } } as any);
      ctx.addLog(`🌑 ${n}隻額外精靈消逝，雙防值提升${Math.round((mult - 1) * 100)}%！`, 'effect');
      return true;
    },
    selected_pp_halving_round: (ctx: BattleEventContext, p: any, st: RunState) => {
      const d = (ctx as any).effectEventData || st.event?.data || {};
      const skill = d.skill || (ctx as any).opponentSkill;
      const n = Math.floor((Number(skill?.pp) || 0) / p.perPp);
      if (n <= 0) return false;
      for (const kind of ['固定', '百分比']) h.addBlockTimer(ctx, ctx.actor, `當回合受到${kind}傷害減半${n}次`, 1, 'turns', { dmgInMult: 0.5 ** n, kind }, false, 'round_counter', true, 'team');
      ctx.addLog(`🛡️ 當回合己方在場精靈受到的固定、百分比傷害額外減半${n}次！`, 'effect');
      return true;
    },
    guardian_protection_heal: (ctx: BattleEventContext, p: any) => {
      const holderId = String(ctx.self?.battleId || ctx.self?.id || '');
      const active = h.liveElf(ctx, ctx.actor);
      if (!active || String(active.battleId || active.id) === holderId || checkElfDead(active)) return false;
      const total = (Number(active.shield) || 0) + (Number(active.barrier) || 0);
      if (total <= 0) return false;
      const own = ctx.getPlayerState, other = ctx.getOpponentState;
      const timers = (ctx.actor === 'p1' ? ctx.p1Timers : ctx.p2Timers) || [];
      const reduced = (Number(own('noHealTurns')) || 0) > 0 || (Number(own(`${ctx.actor}_noHealTurns`)) || 0) > 0 || (Number(other(`${ctx.actor}_noHealTurns`)) || 0) > 0
        || (Number(other('oppSealHealTurns')) || 0) > 0 || timers.some((t: any) => (t.remaining ?? 0) > 0 && !t.pendingActivation && (Number(t.payload?.recoveryReductionPercent) > 0 || t.payload?.block?.noHeal));
      if (!reduced) return false;
      ctx.clearTurnEffectsOf(ctx.actor);
      ctx.updateElf(ctx.actor, { currentHp: Math.min(active.maxHp, active.currentHp + Math.floor(total * p.ratio)) } as any);
      ctx.addLog(`🛡️ 消除己方回合類效果並恢復${Math.floor(total * p.ratio)}體力！`, 'effect');
      return true;
    },
    combo_add_by_stages: (ctx: BattleEventContext, p: any, st: RunState) => {
      const self = h.liveElf(ctx, ctx.actor), opp = h.liveElf(ctx, ctx.targetSide);
      const ups = Object.values(self?.statStages || {}).filter((v: any) => Number(v) > 0).length;
      const downs = hidesDownFromOpponent(opp) ? 0 : Object.values(opp?.statStages || {}).filter((v: any) => Number(v) < 0).length;
      const bonus = p.base + ups + downs;
      if (bonus > 0) ctx.setPlayerState('attackBonusHitCountThisAction', (Number(ctx.getPlayerState('attackBonusHitCountThisAction')) || 0) + bonus);
      const hits = Math.max(1, Number(ctx.getPlayerState('attackHitCountThisAction')) || 1) + (Number(ctx.getPlayerState('attackBonusHitCountThisAction')) || 0);
      // 連擊次數無上限：逐次吸取走重複結算（陣亡／無變化即停，穩態合併；battle/repeatSettlement）。
      if (p.drainPerHit > 0) repeatAgainst(ctx, ctx.targetSide, hits, () => { const s = { ...st, last: null, lastAmount: 0 }; h.runAct(ctx, { op: 'drain', p: { flat: p.drainPerHit }, label: `連擊吸取${p.drainPerHit}` }, s); return s.lastAmount; });
      ctx.addLog(`💥 連擊次數+${bonus}（共${hits}次），每次獨立吸取${p.drainPerHit}點體力！`, 'effect');
      return true;
    },
    pp_cap_turns: (ctx: BattleEventContext, p: any, st: RunState) => {
      const side = sideOf(ctx, p.side);
      const clamp = { op: 'pp_clamp', p: { side: 'self', kind: p.kind, cap: p.cap }, label: `PP不高於${p.cap}` };
      h.runAct(ctx, { ...clamp, p: { ...clamp.p, side: p.side } }, st);
      for (const trig of ['round_start', 'round_end', 'self_skill']) h.addBlockTimer(ctx, side, `${p.kind === 'all' ? '' : p.kind}技能PP值不高於${p.cap}`, p.turns, 'turns',
        { trig, body: [{ acts: [clamp] }], sourceKind: st.sourceKind || 'skill' }, false, 'turn_effect', true);
      return true;
    },
    pp_clamp: (ctx: BattleEventContext, p: any) => {
      const side = sideOf(ctx, p.side), e = h.liveElf(ctx, side);
      if (!e?.skills) return false;
      let any = false;
      const skills = e.skills.map((sk: any) => {
        const match = p.kind === 'all' || (p.kind === '屬性' ? sk.category === '屬性' : sk.category !== '屬性');
        if (!match || (Number(sk.pp) || 0) <= p.cap) return sk;
        any = true; return { ...sk, pp: p.cap };
      });
      if (any) ctx.updateElf(side, { skills } as any);
      return any;
    },
    pp_match_current_skill: (ctx: BattleEventContext) => {
      const self = h.liveElf(ctx, ctx.actor), name = ctx.skill?.name;
      const current = self?.skills?.find((sk: any) => sk.name === name);
      if (!current) return false;
      const value = Math.max(0, Number(current.pp) || 0);
      for (const side of [ctx.actor, ctx.targetSide] as S[]) {
        const e = h.liveElf(ctx, side);
        if (!e?.skills) continue;
        ctx.updateElf(side, { skills: e.skills.map((sk: any) => ({ ...sk, pp: Math.min(sk.maxPp ?? value, value) })) } as any);
      }
      ctx.addLog(`🔋 雙方所有技能PP值變為${value}！`, 'effect');
      return true;
    },
    pp_free_turns: (ctx: BattleEventContext, p: any, st: RunState) => {
      // 含出手當回合：本次使用的PP先返還，之後的使用由 pp_consumed 節點不消耗。
      const self = h.liveElf(ctx, ctx.actor), name = ctx.skill?.name;
      if (self?.skills && name) ctx.updateElf(ctx.actor, { skills: self.skills.map((sk: any) => sk.name === name ? { ...sk, pp: Math.min(sk.maxPp ?? (Number(sk.pp) || 0) + 1, (Number(sk.pp) || 0) + 1) } : sk) } as any);
      ctx.setPlayerState('ppFreeTurns', Math.max(p.turns, Number(ctx.getPlayerState('ppFreeTurns')) || 0));
      ctx.addLog(`🔋 ${p.turns}回合內（含當回合）使用技能不消耗PP值！`, 'effect');
      return true;
    },
    clear_protections_damage: (ctx: BattleEventContext, _p: any, st: RunState) => {
      let total = 0;
      for (const side of [ctx.actor, ctx.targetSide] as S[]) {
        const e = h.liveElf(ctx, side);
        const amount = (Number(e?.shield) || 0) + (Number(e?.barrier) || 0);
        if (amount <= 0) continue;
        total += amount;
        ctx.updateElf(side, { shield: 0, barrier: 0 } as any);
      }
      if (total <= 0) return false;
      ctx.addLog(`🧹 消除雙方護盾、護罩共${total}點！`, 'effect');
      return h.runAct(ctx, { op: 'dmg', p: { flat: total, type: '百分比' }, label: '等同消除量的百分比傷害' }, st);
    },
    stage_average: (ctx: BattleEventContext) => {
      const a = h.liveElf(ctx, ctx.actor), b = h.liveElf(ctx, ctx.targetSide);
      if (!a || !b) return false;
      const sa = { ...(a.statStages || {}) }, sb = { ...(b.statStages || {}) };
      let any = false;
      for (const k of STAGES) {
        const x = Number(sa[k]) || 0, y = Number(sb[k]) || 0, avg = Math.trunc((x + y) / 2);
        if (x !== avg || y !== avg) any = true;
        sa[k] = avg; sb[k] = avg;
      }
      if (!any) return false;
      ctx.updateElf(ctx.actor, { statStages: sa } as any);
      ctx.updateElf(ctx.targetSide, { statStages: sb } as any);
      ctx.addLog('⚖️ 平均雙方能力等級！', 'effect');
      return true;
    },
    drain_repeat_by_counter: (ctx: BattleEventContext, p: any, st: RunState) => {
      const n = h.counters()[p.per]?.(ctx) ?? 0;
      let any = false;
      repeatAgainst(ctx, ctx.targetSide, n, () => { const s = { ...st, last: null, lastAmount: 0 }; any = h.runAct(ctx, { op: 'drain', p: { flat: p.flat }, label: `獨立吸取${p.flat}` }, s) || any; return s.lastAmount; });
      return any;
    },
  };
}
