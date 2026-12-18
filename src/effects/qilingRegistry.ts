/**
 * 啟靈元神（5060）：專屬註冊表。資料與原文見 src/data/qiling.ts。
 * - 神殤（自身在場）：每回合開始創造神秘結界，隨機放逐對手 x–y 隻不在場精靈（通用「個體放逐」：banishedElves），被放逐者 +1 層神印。
 * - 神印（在出戰背包）：對方回合開始時，其在場精靈本次在場累計回合數 < 2 則 +1 層。
 *   持有神印者在場時，回合結束依層數汲取（以啟靈元神最大體力計 1/8、1/6、1/4、1/3）並吸取每個技能 L 點 PP，
 *   啟靈元神在場時恢復到自身體力與相同位置的技能 PP。
 * - 神諭（在出戰背包）：己方不在場精靈 0<體力≤½ 時重置為 60%；回合結束恢復己方在場精靈「雙方出手時雙方護盾＋護罩總和」×2。
 * - 神照（在出戰背包）：自身與己方精靈登場後獲得啟靈元神最大體力 60% 的護盾與護罩。
 * - 神啟（自身在場）：免疫異常與能力下降；受到非真實傷害 ×½^(1+n)；體力低於½時（無護盾）附加 60% 護盾；
 *   受到高於最大體力 1/n 的非真實傷害時附加 60% 護罩（n＝在場精靈持有的神印層數）。
 * 引擎與 BattleScreen 不含本精靈名稱；切換限制走 battle/actionRestrictions 的通用「個體放逐」。
 */
import type { BattleEventContext as C, BattleSkillHandler } from './types';
import { EffectTiming as E } from './types';
import type { Elf } from '../types';
import { repeatAgainst } from '../battle/repeatSettlement';
import { OPS, runStmts, type RunState } from '../blocks/runtime';
import { active, alive, identity, boosted, changePp } from './newElfOperations';
import { requestSkillRecalculation } from '../battle/skillRecalculation';
import { QILING_ID, QILING_NAME } from '../data/qiling';

type Side = 'p1' | 'p2';
const other = (s: Side): Side => (s === 'p1' ? 'p2' : 'p1');
const st = (): RunState => ({ last: null, lastAmount: 0, sourceKind: 'skill' } as RunState);
const op = (c: C, name: string, p: any = {}) => OPS[name](c, p, st());
const body = (c: C, stmts: any[]) => runStmts(c, stmts, st());
export const isQiling = (e?: Pick<Elf, 'id' | 'name'> | null) => !!e && (String(e.id) === QILING_ID || e.name === QILING_NAME);
const SEAL = 'qiling_divine_seal', SEAL_MAX = 4;
const SEAL_DRAIN = [0, 1 / 8, 1 / 6, 1 / 4, 1 / 3];
const roll = (c: C) => c.rng?.() ?? Math.random();
const pickN = <T,>(c: C, list: T[], n: number): T[] => { const pool = [...list], out: T[] = []; while (pool.length && out.length < n) out.push(pool.splice(Math.floor(roll(c) * pool.length), 1)[0]); return out; };

/** 持有啟靈元神（存活）的陣營。最小描述／註冊表工具 context 沒有 getFullTeam 時視為沒有持有者。 */
function owner(c: C, side: Side): Elf | undefined {
  if (typeof c.getFullTeam !== 'function') return isQiling(c.self) && alive(c.self) ? c.self : undefined;
  return c.getFullTeam(side).find(e => isQiling(e) && alive(e));
}
const onField = (c: C, side: Side) => isQiling(active(c, side)) && alive(active(c, side));
/** 只在「該陣營的在場精靈」脈絡處理一次（每個事件會對雙方在場精靈各觸發一次）。 */
const ownContext = (c: C, side: Side) => c.actor === side && identity(c.self) === identity(active(c, side));

// 神印層數：記在持有啟靈元神的陣營（key＝被附加者 battleId），另以印記顯示在被附加者身上。
const seals = (c: C, side: Side): Record<string, number> => (c.actor === side ? c.getPlayerState('qilingSeals') : c.getOpponentState('qilingSeals')) || {};
function writeSeals(c: C, side: Side, next: Record<string, number>) { if (c.actor === side) c.setPlayerState('qilingSeals', next); else c.setOpponentState('qilingSeals', next); }
export function sealsOn(c: C, side: Side, holder: Elf): number { return seals(c, side)[identity(holder)] || 0; }
/** 在場精靈持有的神印層數（神啟的 n）。 */
const fieldSeals = (c: C, side: Side) => sealsOn(c, side, active(c, other(side)));
function addSeal(c: C, side: Side, holder: Elf, n = 1) {
  const cur = seals(c, side), id = identity(holder), count = Math.min(SEAL_MAX, (cur[id] || 0) + n);
  if (count === (cur[id] || 0)) return;
  writeSeals(c, side, { ...cur, [id]: count });
  c.setMark({ id: SEAL, name: '神印', displayChar: '印', count, maxCount: SEAL_MAX, unit: '層', source: QILING_NAME, scope: 'elf', ownerBattleId: id,
    persistsOffField: true, clearable: false, description: `在場期間回合結束被汲取啟靈元神最大體力 ${['', '1/8', '1/6', '1/4', '1/3'][count]}、所有技能 ${count} 點 PP。` } as any, other(side));
  c.addLog(`🔱 【神印】：【${holder.name}】神印 ${count} 層。`, 'effect');
}

// 放逐（通用「個體放逐」：被放逐方 RegistryState.banishedElves）
const banishOf = (c: C, side: Side) => (c.actor === side ? c.getOpponentState('banishedElves') : c.getPlayerState('banishedElves')) as { ids: string[]; source?: string; forced?: { ids: string[]; until: number } } | undefined;
function writeBanish(c: C, side: Side, value: any) { if (c.actor === side) c.setOpponentState('banishedElves', value); else c.setPlayerState('banishedElves', value); }
const roundNo = (c: C) => Number(c.roundNumber) || 0;
/** 對手（被放逐方）目前被放逐的精靈（結界＋未到期的強制放逐）。 */
export function banishedIds(c: C, side: Side): string[] { const b = banishOf(c, side); return [...new Set([...(b?.ids || []), ...(b?.forced && b.forced.until >= roundNo(c) ? b.forced.ids : [])])]; }
function setBarrier(c: C, side: Side, ids: string[]) {
  const prev = banishOf(c, side), forced = prev?.forced && prev.forced.until >= roundNo(c) ? prev.forced : undefined;
  writeBanish(c, side, ids.length || forced ? { ids: [...new Set([...ids, ...(forced?.ids || [])])], source: '神秘結界', ...(forced ? { forced } : {}) } : undefined);
}

/** 神秘結界：對手存活 ≥5 放逐 1–3，否則 1–2；只放逐不在場且存活者，上限為存活數−1。 */
function createBarrier(c: C, side: Side) {
  const opp = other(side), oppActive = active(c, opp), team = c.getFullTeam(opp).filter(e => alive(e) && !e.isExtra);
  const bench = team.filter(e => identity(e) !== identity(oppActive));
  const [lo, hi] = team.length >= 5 ? [1, 3] : [1, 2];
  const n = Math.min(lo + Math.floor(roll(c) * (hi - lo + 1)), Math.max(0, team.length - 1), bench.length);
  const chosen = pickN(c, bench, n);
  setBarrier(c, side, chosen.map(identity));
  if (!chosen.length) return;
  c.addLog(`🌌 【神秘結界】：放逐【${chosen.map(e => e.name).join('】【')}】，本回合無法主動切換上場。`, 'effect');
  for (const e of chosen) addSeal(c, side, e);
}

/** 神印回合結束汲取：持有者在場時結算；啟靈元神在場才轉為自身體力與同位置 PP。 */
function settleSeal(c: C, side: Side) {
  const opp = other(side), holder = active(c, opp), layers = sealsOn(c, side, holder), q = owner(c, side);
  if (!layers || !q || !alive(holder)) return;
  const amount = Math.floor(q.maxHp * SEAL_DRAIN[layers]), qOn = onField(c, side);
  c.applyTrueDamage(opp, amount, '神印汲取', undefined, undefined, { onSettled: (r: any) => { if (qOn && r?.settledAmount > 0) c.applyHealToElf?.(side, identity(q), r.settledAmount); } } as any);
  const removed: number[] = [];
  changePp(c, opp, holder, (s, i) => { const take = Math.min(s.pp, layers); removed[i] = take; return s.pp - take; });
  if (qOn && removed.some(n => n > 0)) changePp(c, side, q, (s, i) => s.pp + (removed[i] || 0), true, 'restore');
  c.addLog(`🔱 【神印·${layers}層】：汲取【${holder.name}】${amount} 點體力與每個技能 ${layers} 點 PP${qOn ? '，恢復至啟靈元神' : ''}。`, 'effect');
}

/** 神諭：己方不在場精靈 0<體力≤½ → 重置為 60%。 */
function oracleReset(c: C, side: Side) {
  const cur = active(c, side);
  for (const e of c.getFullTeam(side)) {
    if (identity(e) === identity(cur) || e.isExtra || !(e.currentHp > 0) || e.currentHp > e.maxHp / 2) continue;
    c.updateAnyElf(side, identity(e), { currentHp: Math.ceil(e.maxHp * .6) });
    c.addLog(`✨ 【神諭】：【${e.name}】體力重置為最大體力 60%。`, 'heal');
  }
}
const resources = (e?: Elf) => (e ? (Number(e.shield) || 0) + (Number((e as any).barrier) || 0) : 0);

/** 神照：登場者獲得啟靈元神最大體力 60% 的護盾與護罩。 */
function radiance(c: C, side: Side) {
  const q = owner(c, side); if (!q) return;
  const amount = Math.floor(q.maxHp * .6), e = active(c, side);
  c.applyShield(side, amount);
  const now = active(c, side);
  c.updateAnyElf(side, identity(now), { barrier: (Number((now as any).barrier) || 0) + amount } as any);
  c.addLog(`☀️ 【神照】：【${e.name}】獲得 ${amount} 點護盾與護罩。`, 'effect');
}

/** 全隊生命週期（啟靈元神在出戰背包即生效的部分）。每個事件對雙方在場精靈各觸發一次，這裡只在擁有方的在場脈絡處理。 */
export function runQilingTeam(c: C, event: E, data: any = {}): void {
  // 神諭：雙方出手時記錄雙方護盾＋護罩總和（每次出手記一次），記到持有方。
  if (event === E.BEFORE_SKILL && identity(c.self) === identity(active(c, c.actor))) {
    const total = resources(c.activeP1) + resources(c.activeP2);
    for (const side of ['p1', 'p2'] as const) if (owner(c, side)?.soulMark?.effectMode !== 'kit' && owner(c, side)) {
      const key = 'qilingActionResources', mine = c.actor === side;
      const prev = Number(mine ? c.getPlayerState(key) : c.getOpponentState(key)) || 0;
      if (mine) c.setPlayerState(key, prev + total); else c.setOpponentState(key, prev + total);
    }
  }
  for (const side of ['p1', 'p2'] as const) {
    if (!owner(c, side) || !ownContext(c, side)) continue;
    if (event === E.ROUND_START) {
      // 神印：對方在場精靈本次在場累計回合數 < 2 → +1 層
      const opp = active(c, other(side)), seen = c.getPlayerState('qilingOppSeen') as { id: string; since: number } | undefined;
      const since = seen && seen.id === identity(opp) ? seen.since : roundNo(c);
      if (!seen || seen.id !== identity(opp)) c.setPlayerState('qilingOppSeen', { id: identity(opp), since });
      if(owner(c,side)?.soulMark?.effectMode !== 'kit'){
        if (alive(opp) && roundNo(c) - since < 2) addSeal(c, side, opp);
        if (onField(c, side)) createBarrier(c, side); else setBarrier(c, side, []);
      }
      if(owner(c, side)?.soulMark?.effectMode !== 'kit') oracleReset(c, side);
    }
    if (event === E.ON_ENTRANCE && owner(c, side)?.soulMark?.effectMode !== 'kit') radiance(c, side);
    if (event === E.ROUND_END) {
      if (onField(c, side)&&owner(c,side)?.soulMark?.effectMode !== 'kit') settleSeal(c, side);
      const sum = Number(c.getPlayerState('qilingActionResources')) || 0;
      c.setPlayerState('qilingActionResources', 0);
      if (owner(c, side)?.soulMark?.effectMode !== 'kit' && sum > 0 && alive(active(c, side))) { c.applyHeal(side, sum * 2); c.addLog(`✨ 【神諭】：恢復 ${sum * 2} 點體力（雙方出手時護盾、護罩總和 ${sum}×2）。`, 'heal'); }
      if(owner(c, side)?.soulMark?.effectMode !== 'kit') oracleReset(c, side);
    }
  }
}

/** 神啟：啟靈元神在場時（自身脈絡）。 */
export function handleQilingSoulMark(c: C, event: E, data: any = {}): boolean | void {
  if (!isQiling(c.self)) return;
  const side = c.actor;
  if (event === E.ON_ENTRANCE || event === E.BATTLE_START) {
    // 免疫異常與能力下降（在場期間）：保存原值，離場時還原，不影響隊友原有的免疫。
    if (c.getPlayerState('qilingImmunityPrev') === undefined) c.setPlayerState('qilingImmunityPrev', { status: c.getPlayerState('immuneStatusTurns') || 0, down: c.getPlayerState('immuneStatDownTurns') || 0 });
    c.setPlayerState('immuneStatusTurns', 999); c.setPlayerState('immuneStatDownTurns', 999);
  }
  if (event === E.ON_SWITCH_OUT) {
    const prev = c.getPlayerState('qilingImmunityPrev');
    c.setPlayerState('immuneStatusTurns', prev?.status || 0); c.setPlayerState('immuneStatDownTurns', prev?.down || 0); c.setPlayerState('qilingImmunityPrev', undefined);
  }
  if (event === E.BEFORE_DAMAGE) {
    const comp = data?.damageComp ?? data;
    if (comp && comp.isIncoming && comp.damageCategory !== 'true' && !comp.qilingHalved) {
      comp.qilingHalved = true; comp.multiplier *= .5 ** (1 + fieldSeals(c, side));
    }
  }
  if (event === E.AFTER_DAMAGE && data?.isIncoming && data.damageType !== 'true') {
    const n = fieldSeals(c, side), dmg = Number(data.receipt?.settledAmount ?? data.damage) || 0;
    if (n > 0 && dmg > c.self.maxHp / n) { op(c, 'barrier_add', { flat: Math.floor(c.self.maxHp * .6) }); c.addLog(`🛡️ 【神啟】：受到高於最大體力 1/${n} 的傷害，附加 ${Math.floor(c.self.maxHp * .6)} 點護罩。`, 'effect'); }
  }
  if ([E.AFTER_DAMAGE, E.ROUND_END, E.ROUND_START, E.ACTION_END].includes(event)) {
    const me = active(c, side);
    if (isQiling(me) && alive(me) && me.currentHp < me.maxHp / 2 && !(Number(me.shield) > 0)) { c.applyShield(side, Math.floor(me.maxHp * .6)); c.addLog(`🛡️ 【神啟】：體力低於一半，附加 ${Math.floor(me.maxHp * .6)} 點護盾。`, 'effect'); }
  }
  if (event === E.ACTION_END) {
    // 神之束縛：反彈異常觸發成功 → 每次汲取 150
    const watch = Number(c.getPlayerState('qilingReflectWatch')) || 0, now = Number(c.getPlayerState('blkReflectStatusCount')) || 0;
    if (watch > now) { repeatAgainst(c, c.targetSide, watch - now, () => { const s = st(); OPS.drain(c, { flat: 150, true: true }, s); return s.lastAmount; }); c.setPlayerState('qilingReflectWatch', now); }
  }
}

const hpLow = { c: 'hp_ratio', p: { side: 'self', op: '低於', ratio: .5 } };
export const QILING_SKILLS: Record<string, BattleSkillHandler> = {
  '滌罪': c => {
    const hits = 3 + Math.floor(roll(c) * ((Number(c.self.shield) > 0 ? 8 : 5) - 3 + 1));
    c.setPlayerState('attackHitCountThisAction', hits); c.addLog(`⚔️ 【滌罪】：${hits} 次連擊！`, 'effect');
    body(c, [{ acts: [{ op: 'clear_turn', p: { side: 'opp' } }] }, { chain: 'success', acts: [{ op: 'pp_zero_random', p: { count: 2 } }] }]);
    body(c, [{ acts: [{ op: 'stat_clear', p: { side: 'opp', kind: 'up' } }] }, { chain: 'success', acts: [{ op: 'drain', p: { flat: 300, true: true } }] }]);
    op(c, 'pp_cost_mult', { turns: 3, kind: '', mult: 20 });
  },
  '神之束縛': c => {
    op(c, 'immune_status_count', { count: 2, reflect: true });
    c.setPlayerState('qilingReflectWatch', Number(c.getPlayerState('blkReflectStatusCount')) || 0);
    op(c, 'timed', { turns: 4, from: 'now', trig: 'self_skill', initial: true, body: [
      { acts: [{ op: 'status', p: { side: 'opp', status: '疲憊', chance: 100 } }] },
      { chain: 'fail', acts: [{ op: 'invalid_turns', p: { turns: 2, kind: '屬性' } }] }] });
    op(c, 'timed', { turns: 4, from: 'now', trig: 'self_after_skill', body: [{ acts: [{ op: 'drain', p: { ratio: .2 } }] }] });
    op(c, 'dmg_mod_turns', { turns: 2, kind: '技能', boost: 1.5, dir: 'out', next: true });
    op(c, 'prio_turns', { turns: 2, v: 2, next: true });
  },
  '神話歸來': c => {
    const opp = active(c, c.targetSide), doubled = sealsOn(c, c.actor, opp) > 0;
    op(c, 'stat', { chance: 100, side: 'self', stats: ['全屬性'], v: doubled ? 2 : 1 });
    op(c, 'timed', { turns: 5, from: 'now', trig: 'self_after_skill', body: [
      { acts: [{ op: 'drain', p: { ratio: 1 / 3, x2If: hpLow } }] },
      { cond: [{ c: 'last_no_dmg', p: {} }], acts: [{ op: 'dmg', p: { flat: 300, type: '真實' } }] }] });
    op(c, 'damage_multiplier_turns', { dir: 'in', mult: .5, kind: '固定', turns: 3 });
    op(c, 'damage_multiplier_turns', { dir: 'in', mult: .5, kind: '百分比', turns: 3 });
    op(c, 'block_damage_uses', { uses: 2, kind: '技能', onBlock: [{ acts: [{ op: 'shield', p: { flat: 300 } }, { op: 'barrier_add', p: { flat: 300 } }] }] });
    op(c, 'evade_turns', { turns: 2, chance: 100, kind: '' });
    op(c, 'turn_effect_guard_turns', { side: 'self', turns: c.goesFirst === false ? 3 : 2, from: 'any' });
  },
  '真神信仰': c => {
    if (c.goesFirst) op(c, 'invalid_turns', { turns: 1, kind: '攻擊' });
    const opp = active(c, c.targetSide);
    if (opp.gender === '雄性') op(c, 'boost', { mult: 2, kind: '技能' }); else c.applyStatusWithImmunityCheck(c.targetSide, '疲憊', 3);
    if (!sealsOn(c, c.actor, opp)) op(c, 'crit_now');
  },
  '神遊·眾生歸渺': c => {
    body(c, [{ acts: [{ op: 'clear_turn', p: { side: 'opp' } }] }, { chain: 'success', acts: [{ op: 'status', p: { side: 'opp', status: '疲憊', chance: 100 } }] },
      { chain: 'fail', acts: [{ op: 'drain', p: { flat: 300, true: true } }] }]);
    body(c, [{ acts: [{ op: 'stat_steal', p: { mode: '吸取', double: false, reverse: true } }] }, { chain: 'success', acts: [{ op: 'invalid_next', p: { kind: '攻擊' } }] }]);
    // 被放逐的精靈（或當前精靈）所有技能 PP 與上限 −1
    const opp = c.targetSide, ids = banishedIds(c, c.actor);
    const pool = c.getFullTeam(opp).filter(e => ids.includes(identity(e)) && alive(e));
    const victim = pool.length ? pickN(c, pool, 1)[0] : active(c, opp);
    c.updateAnyElf(opp, identity(victim), { skills: victim.skills.map(s => ({ ...s, maxPp: Math.max(0, (s.maxPp ?? s.pp) - 1), pp: Math.max(0, s.pp - 1) })) } as any);
    c.addLog(`🌀 【神遊·眾生歸渺】：【${victim.name}】所有技能 PP 與上限 −1。`, 'effect');
    const layers = sealsOn(c, c.actor, active(c, opp));
    if (layers > 0) op(c, 'pp_zero_random', { count: layers });
    if (roll(c) < (boosted(c.self) ? 1 : .5)) { op(c, 'power_multiplier', { v: 2 }); c.addLog('🌀 技能威力翻倍！', 'effect'); }
  },
};
export const QILING_AFTER_HIT: Record<string, (c: C, info: { damageDealt: number }) => void> = {
  '真神信仰': (c, info) => {
    const before = JSON.stringify(active(c, c.targetSide).statStages || {});
    op(c, 'stat', { chance: 100, side: 'opp', stats: ['全屬性'], v: -1 });
    if (JSON.stringify(active(c, c.targetSide).statStages || {}) === before) {
      // 未觸發：對方下 2 回合場下精靈均被放逐（可超過原始上限）
      const oppActive = active(c, c.targetSide), ids = c.getFullTeam(c.targetSide).filter(e => alive(e) && identity(e) !== identity(oppActive)).map(identity);
      const prev = banishOf(c, c.actor) || { ids: [] };
      writeBanish(c, c.actor, { ...prev, ids: prev.ids || [], forced: { ids, until: roundNo(c) + 2 }, source: '真神信仰' });
      c.addLog('🚷 【真神信仰】：對方下 2 回合場下精靈均被放逐。', 'effect');
    }
    if (alive(active(c, c.targetSide))) op(c, 'prio_turns', { turns: 1, v: 2, next: true });
  },
  '神遊·眾生歸渺': (c, info) => {
    const amount = Math.floor((600 - (Number(info?.damageDealt) || 0)) * 1.2);
    if (amount > 0) op(c, 'drain', { flat: amount, true: true });
  },
};
export const QILING_ON_INVALID: Record<string, (c: C) => void> = {
  '滌罪': c => {
    c.applyShield(c.actor, 150);
    c.setPlayerState('attackHitCountThisAction', 8);
    requestSkillRecalculation(c, { powerMultiplier: 1 });
    op(c, 'clear_turn', { side: 'opp' }); op(c, 'stat_clear', { side: 'opp', kind: 'up' });
    c.applyStatusWithImmunityCheck(c.targetSide, '神悔', 3);
  },
};
export const QILING_GLOBAL_LIFECYCLES = { team: runQilingTeam };
