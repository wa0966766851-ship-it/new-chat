/**
 * 薇爾詩（5061）：專屬註冊表。原文與資料見 src/data/weiershi.ts。
 * 位置規則一律讀「己方背包順序」（不含額外精靈）：相鄰＝前後 1 格、隔位＝前後 2 格、首位／末位＝第一／最後一隻。
 * 有兩隻相鄰（或隔位）時：任一隻陣亡即走「死亡時」分支，否則任一隻存活走「存活時」分支；沒有該位置則兩者都不生效。
 * 「本場戰鬥」的免疫在第一次成立後鎖定（teamWeiLatch），之後即使重生也保留。
 * 孤立標記A型走通用 battle/isolation（魂印 isolation:'A'）；黃金萬象重生沿用共生循環的召回末位作法。
 * 引擎與 BattleScreen 不含本精靈名稱。
 */
import type { BattleEventContext as C, BattleSkillHandler } from './types';
import { EffectTiming as E } from './types';
import type { Elf, Skill } from '../types';
import { OPS, runStmts, type RunState } from '../blocks/runtime';
import { active, alive, identity, boosted, weakened, changePp, hasStatus, purge } from './newElfOperations';
import { requestSkillRecalculation } from '../battle/skillRecalculation';
import { getTypeMatchup } from '../utils/statCalculator';
import { isSkillDamageType } from '../battle/damageSemantics';
import { multiplyDamageReduction } from '../battle/damageReduction';
import { getMaxPp } from '../utils/battleHelpers';
import { WEIERSHI_ID, WEIERSHI_NAME } from '../data/weiershi';

type Side = 'p1' | 'p2';
const other = (s: Side): Side => (s === 'p1' ? 'p2' : 'p1');
const st = (): RunState => ({ last: null, lastAmount: 0, sourceKind: 'skill' } as RunState);
const op = (c: C, name: string, p: any = {}, state = st()) => OPS[name](c, p, state);
const body = (c: C, stmts: any[]) => runStmts(c, stmts, st());
const roundNo = (c: C) => Number(c.roundNumber) || 0;
export const isWeiershi = (e?: Pick<Elf, 'id' | 'name'> | null) => !!e && (String(e.id) === WEIERSHI_ID || e.name === WEIERSHI_NAME);
const GOLDEN = 'weiershi_golden', WARD = 'weiershi_ward';

// ── 陣營鍵（team 前綴＝陣營共用，見 battle/stateScopes.isTeamRegistryKey） ──
const read = (c: C, side: Side, key: string) => (c.actor === side ? c.getPlayerState(key) : c.getOpponentState(key));
const write = (c: C, side: Side, key: string, value: any) => (c.actor === side ? c.setPlayerState(key, value) : c.setOpponentState(key, value));

/** 該陣營的薇爾詩（含陣亡；額外精靈不算）。最小描述／註冊表工具 context 沒有 getFullTeam 時只看 ctx.self。 */
const weiOf = (c: C, side: Side): Elf | undefined => typeof c.getFullTeam !== 'function'
  ? (isWeiershi(c.self) && !c.self.isExtra ? c.self : undefined)
  : c.getFullTeam(side).find(e => isWeiershi(e) && !e.isExtra);
const roster = (c: C, side: Side) => typeof c.getFullTeam === 'function' ? c.getFullTeam(side).filter(e => !e.isExtra) : [c.self].filter(Boolean);
type Branch = 'alive' | 'dead' | 'none';
function branch(list: (Elf | undefined)[]): Branch {
  const xs = list.filter(Boolean) as Elf[];
  if (!xs.length) return 'none';
  return xs.some(e => !alive(e)) ? 'dead' : 'alive';
}
/** 以薇爾詩為中心的位置分支。 */
export function weiershiPositions(c: C, side: Side, wei: Elf) {
  const team = roster(c, side), i = team.findIndex(e => identity(e) === identity(wei));
  const at = (k: number) => (k >= 0 && k < team.length ? team[k] : undefined);
  return { adjacent: branch([at(i - 1), at(i + 1)]), gap: branch([at(i - 2), at(i + 2)]), first: branch([team[0]]), last: branch([team[team.length - 1]]) };
}
type Latch = { adj?: boolean; gap?: boolean; first?: boolean; last?: boolean };
/** 位置分支＋「本場戰鬥」鎖定。 */
function positions(c: C, side: Side, wei: Elf) {
  const pos = weiershiPositions(c, side, wei), latch: Latch = { ...(read(c, side, 'teamWeiLatch') || {}) };
  const next = { adj: latch.adj || pos.adjacent === 'dead', gap: latch.gap || pos.gap === 'dead', first: latch.first || pos.first === 'dead', last: latch.last || pos.last === 'dead' };
  if (JSON.stringify(next) !== JSON.stringify({ adj: !!latch.adj, gap: !!latch.gap, first: !!latch.first, last: !!latch.last })) write(c, side, 'teamWeiLatch', next);
  return { ...pos, latch: next };
}

// ── 黃金萬象 ──
type GoldenRecord = { holders: string[]; weiId: string; maxHp: number; calculatedStats: any; granted: boolean };
function grantGolden(c: C, side: Side, wei: Elf) {
  const prev = read(c, side, 'teamWeiGolden') as GoldenRecord | undefined;
  if (prev?.granted) return;
  const holders = roster(c, side).filter(e => alive(e) && identity(e) !== identity(wei));
  write(c, side, 'teamWeiGolden', { holders: holders.map(identity), weiId: identity(wei), maxHp: wei.maxHp, calculatedStats: structuredClone(wei.calculatedStats || {}), granted: true });
  for (const h of holders) c.setMark({ id: GOLDEN, name: '黃金萬象', displayChar: '萬', count: 1, maxCount: 1, unit: '層', source: WEIERSHI_NAME, scope: 'elf', ownerBattleId: identity(h),
    persistsOffField: true, clearable: false, description: '登場時消耗：消除對手回合類效果與能力提升（成功則 1 回合免疫異常）；薇爾詩陣亡時令其於背包末位以紀錄的能力值重生。' } as any, side);
  if (holders.length) c.addLog(`🌟 【黃金萬象】：【${WEIERSHI_NAME}】首次陣亡，為【${holders.map(e => e.name).join('】【')}】附加黃金萬象。`, 'effect');
}
function consumeGolden(c: C, side: Side) {
  const rec = read(c, side, 'teamWeiGolden') as GoldenRecord | undefined, me = active(c, side);
  if (!rec?.holders?.includes(identity(me))) return;
  write(c, side, 'teamWeiGolden', { ...rec, holders: rec.holders.filter(id => id !== identity(me)) });
  c.clearMark(GOLDEN, side, identity(me));
  const turn = op(c, 'clear_turn', { side: 'opp' }), up = op(c, 'stat_clear', { side: 'opp', kind: 'up' });
  c.addLog(`🌟 【黃金萬象】：【${me.name}】登場，消耗黃金萬象。`, 'effect');
  if (turn || up) op(c, 'immune_status_turns', { turns: 1 });
  const wei = c.getFullTeam(side).find(e => identity(e) === rec.weiId);
  if (!wei || alive(wei)) return;
  const skills = (wei.skills || []).map((s: any) => ({ ...s, pp: getMaxPp(s, wei), currentPp: getMaxPp(s, wei) }));
  c.updateAnyElf(side, rec.weiId, { maxHp: rec.maxHp, currentHp: rec.maxHp, calculatedStats: { ...wei.calculatedStats, ...rec.calculatedStats, hp: rec.maxHp },
    statStages: { atk: 0, def: 0, spatk: 0, spdef: 0, speed: 0, accuracy: 0 }, battleStatuses: {}, skills, isVanished: false, deathImmunity: undefined, fatalHold: undefined } as any);
  c.moveElfToEnd?.(side, rec.weiId);
  c.addLog(`🌟 【黃金萬象】：【${WEIERSHI_NAME}】重新加入背包末位，以紀錄的能力值重生！`, 'effect');
}

// ── 隔位：登場時雙方在場精靈免疫下 1 次異常（下場保留）；免疫成功則該精靈所有技能 PP 歸 1 ──
function grantWard(c: C, side: Side) {
  for (const s of [side, other(side)] as const) {
    const e = active(c, s); if (!alive(e)) continue;
    const ward = { ...(read(c, s, 'teamWeiWard') || {}) }; ward[identity(e)] = (ward[identity(e)] || 0) + 1; write(c, s, 'teamWeiWard', ward);
    c.setMark({ id: WARD, name: '萬象免疫', displayChar: '免', count: ward[identity(e)], unit: '次', source: WEIERSHI_NAME, scope: 'elf', ownerBattleId: identity(e), persistsOffField: true, clearable: false,
      description: '免疫下 1 次受到的異常狀態；免疫成功則所有技能 PP 歸 1。' } as any, s);
  }
  c.addLog('✨ 【萬象】：雙方在場精靈免疫下 1 次受到的異常狀態。', 'effect');
}

const lastRound = (c: C, side: Side, key: string) => Number(read(c, side, key)) === roundNo(c) - 1;

/** 「攜帶此技能則…」條件（以輪迴系結算、本系加成、先制+3）。 */
export function carriedActive(c: C, skillName: string): boolean {
  const side = c.actor, opp = active(c, other(side));
  switch (skillName) {
    case '沙海萌芽': return lastRound(c, side, 'teamWeiTrueDamageRound');
    case '白皚紛爭': return hasStatus(c.activeP1) || hasStatus(c.activeP2);
    case '樂園初誕': return getTypeMatchup('自然', opp.type) < 1 && getTypeMatchup('自然', opp.type) > 0;
    case '自由榮光': return lastRound(c, side, 'teamWeiPpClearedRound');
  }
  return false;
}

/** 全隊生命週期：記錄上回合真實傷害、首次陣亡附加黃金萬象、黃金萬象登場、萬象免疫判定、孤立標記無需處理（通用）。 */
export function runWeiershiTeam(c: C, event: E, data: any = {}): void {
  // 任一方受到真實傷害：記到擁有薇爾詩的陣營
  if ((event === E.ON_DAMAGED || event === E.TRUE_DAMAGE_TAKEN) && (data?.damageType === 'true' || event === E.TRUE_DAMAGE_TAKEN) && (Number(data?.receipt?.settledAmount ?? data?.damage ?? data?.amount) || 0) > 0)
    for (const side of ['p1', 'p2'] as const) if (weiOf(c, side)) write(c, side, 'teamWeiTrueDamageRound', roundNo(c));
  // 萬象免疫（受到異常的一方脈絡）
  if (event === E.BEFORE_STATUS_APPLY && data && !data.prevented && !data.prevent) {
    const side = c.actor, ward = read(c, side, 'teamWeiWard') || {}, id = identity(c.self);
    if (ward[id] > 0) {
      const next = { ...ward, [id]: ward[id] - 1 }; write(c, side, 'teamWeiWard', next);
      if (next[id] > 0) c.setMark({ id: WARD, name: '萬象免疫', displayChar: '免', count: next[id], unit: '次', source: WEIERSHI_NAME, scope: 'elf', ownerBattleId: id, persistsOffField: true, clearable: false } as any, side);
      else c.clearMark(WARD, side, id);
      data.prevented = true; data.prevent = true; data.immunized = true;
      changePp(c, side, c.self, s => Math.min(s.pp, 1), false, 'clear');
      c.addLog(`✨ 【萬象】：【${c.self.name}】免疫【${data.status}】，所有技能 PP 歸 1。`, 'status');
      if (isWeiershi(c.self)) write(c, side, 'teamWeiEntryImmunized', [...new Set([...(read(c, side, 'teamWeiEntryImmunized') || []), String(data.status)])]);
    }
    // 白皚紛爭：本場戰鬥己方免疫的異常
    const banned: string[] = read(c, side, 'teamWeiBannedStatuses') || [];
    if (!data.prevented && banned.includes(String(data.status))) { data.prevented = true; data.prevent = true; data.immunized = true; c.addLog(`❄️ 【白皚紛爭】：己方本場免疫【${data.status}】。`, 'status'); }
  }
  for (const side of ['p1', 'p2'] as const) {
    const wei = weiOf(c, side); if (!wei || wei.soulMark?.effectMode==='kit') continue;
    if (c.actor !== side || identity(c.self) !== identity(active(c, side))) continue;
    // 首次陣亡（以狀態輪詢，不依賴陣亡事件派發給誰）
    if (!alive(wei) && !(read(c, side, 'teamWeiGolden') as GoldenRecord | undefined)?.granted) grantGolden(c, side, wei);
    if (event === E.ON_ENTRANCE) consumeGolden(c, side);
  }
}

/** 薇爾詩自身（在場）脈絡。 */
export function handleWeiershiSoulMark(c: C, event: E, data: any = {}): boolean | void {
  if (!isWeiershi(c.self)) return;
  const side = c.actor, me = c.self;
  if (!alive(me)) return;
  const pos = positions(c, side, me);
  if (event === E.ON_ENTRANCE) {
    write(c, side, 'teamWeiEntryImmunized', []);
    if (pos.gap === 'alive') grantWard(c, side);
  }
  // 本場戰鬥：相鄰陣亡→免疫能力下降；隔位陣亡→免疫異常
  if (pos.latch.adj && !(Number(c.getPlayerState('immuneStatDownTurns')) >= 999)) c.setPlayerState('immuneStatDownTurns', 999);
  if (event === E.BEFORE_STATUS_APPLY && data && pos.latch.gap && !data.prevented) { data.prevented = true; data.prevent = true; data.immunized = true; c.addLog(`🛡️ 【萬象】：本場戰鬥免疫【${data.status}】。`, 'status'); }
  if (event === E.PP_CHANGED && data?.reason === 'clear') write(c, side, 'teamWeiPpClearedRound', roundNo(c));
  if (event === E.BEFORE_DAMAGE) {
    const comp = data?.damageComp ?? data;
    if (comp?.isIncoming && !comp.weiershiApplied) {
      comp.weiershiApplied = true;
      if (isSkillDamageType(comp.damageCategory) && pos.adjacent !== 'none') {
        const cap = pos.adjacent === 'dead' ? 250 : 260;
        const ignoring = !!(c.getOpponentState('blkIgnoreLimit') || c.getOpponentState('ignoreDamageLimitThisAction') || comp.attackDefenseBypass?.limit);
        if (ignoring) { const n = pos.adjacent === 'dead' ? 2 : 1; for (let i = 0; i < n; i++) multiplyDamageReduction(comp, .5); c.addLog(`🛡️ 【萬象】：對手無視技能傷害限制，本次技能傷害減半 ${n} 次。`, 'effect'); }
        else comp.limit = Math.min(comp.limit ?? Infinity, cap);
      }
      if (comp.damageCategory === 'percent' && pos.latch.first) { comp.multiplier = 0; c.addLog('🛡️ 【萬象】：本場戰鬥免疫百分比傷害。', 'effect'); }
      if (comp.damageCategory === 'fixed' && pos.latch.last) { comp.multiplier = 0; c.addLog('🛡️ 【萬象】：本場戰鬥免疫固定傷害。', 'effect'); }
    } else if (comp && !comp.isIncoming && comp.damageCategory === 'skill_attack' && !comp.weiershiBoost) {
      comp.weiershiBoost = true;
      const lost = roster(c, side).reduce((n, e) => n + Math.max(0, (e.maxHp || 0) - Math.max(0, e.currentHp || 0)), 0);
      const rate = pos.latch.first ? .13 : pos.first === 'alive' ? .01 : 0;
      if (lost > 0 && rate > 0) comp.increasePercent = (comp.increasePercent || 0) + lost * rate;
    }
  }
  if (event === E.ON_DAMAGED && data && isSkillDamageType(data.damageType) && pos.adjacent !== 'none' && (Number(data.receipt?.settledAmount ?? data.damage) || 0) > 0) {
    const now = active(c, side), heal = Math.floor(now.maxHp / 3), missing = Math.max(0, now.maxHp - now.currentHp);
    c.applyHeal(side, heal);
    const extra = pos.adjacent === 'dead' ? heal : Math.floor(Math.max(0, heal - missing) * .26);
    if (extra > 0) c.applyTrueDamage(other(side), extra, pos.adjacent === 'dead' ? '萬象·等量真實傷害' : '萬象·溢出真實傷害');
  }
  if (event === E.OPPONENT_AFTER_ACTION && pos.last === 'alive') op(c, 'pp_restore', { v: 1 });
  if (event === E.FINALIZE_PRIORITY && data?.priorityComp && data.skill) {
    const name = data.skill.name;
    if (carriedActive(c, name)) data.priorityComp.bonus += 3;
    if (name === '自由榮光' && weakened(me)) data.priorityComp.bonus += 3;
  }
  if (event === E.ON_PP_CONSUME) {
    const comp = data?.ppCostComp ?? (c as any).effectEventData?.ppCostComp, name = data?.skill?.name ?? c.skill?.name;
    if (comp && name === '天輝聖印' && me.currentHp < me.maxHp / 2) comp.multiplier = 0;
  }
}

/** 攜帶條件成立：以輪迴系結算並獲得本系加成。 */
const carried = (name: string) => (c: C, s: Skill): Skill => {
  if (!carriedActive(c, name)) return s;
  c.setPlayerState('grantStabThisAction', true);
  return { ...s, type: '輪迴' };
};
export const WEIERSHI_SKILL_TRANSFORMS: Record<string, (c: C, s: Skill) => Skill> = {
  '沙海萌芽': carried('沙海萌芽'), '樂園初誕': carried('樂園初誕'), '自由榮光': carried('自由榮光'),
  '向未來祈願': (c, s) => {
    c.setPlayerState('blkTypeOverride', ['自然', '光', '冰', '超能', '輪迴']); c.setPlayerState('blkTypeOverrideUses', 1); c.setPlayerState('blkTypeOverrideCurrentAction', true);
    return s;
  },
};

const hpLow = { c: 'hp_ratio', p: { side: 'self', op: '低於', ratio: .5 } };
const stagesSig = (e: Elf) => JSON.stringify(e.statStages || {});
export const WEIERSHI_SKILLS: Record<string, BattleSkillHandler> = {
  '沙海萌芽': c => {
    let fails = 2;
    if (op(c, 'clear_turn', { side: 'opp' })) for (const s of ['燒傷', '凍傷']) if (c.applyStatusWithImmunityCheck(c.targetSide, s, 2)?.success) fails--;
    if (fails > 0) { op(c, 'boost', { mult: 2 ** fails, kind: '技能' }); c.addLog(`🌱 【沙海萌芽】：${fails} 種未觸發，技能傷害翻倍 ${fails} 次。`, 'effect'); }
    body(c, [{ acts: [{ op: 'stat_reverse', p: { side: 'opp', kind: 'up' } }] }, { chain: 'success', acts: [{ op: 'status', p: { side: 'opp', status: '睡眠', chance: 100 } }] },
      { chain: 'fail', acts: [{ op: 'stat_clear', p: { side: 'opp', kind: 'up' } }] }]);
    if (op(c, 'clear_shield', { side: 'both', kind: 'both' })) { op(c, 'no_switch', { turns: 3 }); op(c, 'invalid_turns', { turns: 3, kind: '屬性' }); }
    op(c, 'damage_multiplier_turns', { side: 'opp', dir: 'out', kind: '固定', mult: .1, turns: 2 });
    op(c, 'damage_multiplier_turns', { side: 'opp', dir: 'out', kind: '百分比', mult: .1, turns: 2 });
  },
  '白皚紛爭': c => {
    const side = c.actor, isCarried = carriedActive(c, '白皚紛爭');
    op(c, 'ignore', { what: '傷害限制' });
    if (lastRound(c, side, 'teamWeiAttackedRound')) {
      const doublings = Math.floor((Number(c.self.calculatedStats?.spatk) || 0) / 260);
      if (isCarried) c.setPlayerState('grantStabThisAction', true);
      c.applySkillTypeDamage(c.targetSide, 170 * 2 ** doublings, '白皚紛爭', { elem: isCarried ? '輪迴' : '冰', category: 'skill_attribute', ignoreLimit: true });
    } else { const n = Math.floor(c.self.maxHp * .26); c.applyShield(side, n); op(c, 'barrier_add', { side: 'self', flat: n }); }
    const before = Object.keys(c.getStatuses(c.self) || {}), immunized: string[] = read(c, side, 'teamWeiEntryImmunized') || [];
    if (before.length) {
      purge(c, side);
      const cured = before.filter(s => !(c.getStatuses(active(c, side)) || {})[s]), hit = cured.filter(s => immunized.includes(s));
      if (hit.length) { write(c, side, 'teamWeiBannedStatuses', [...new Set([...(read(c, side, 'teamWeiBannedStatuses') || []), ...hit])]); c.addLog(`❄️ 【白皚紛爭】：本場戰鬥己方免疫【${hit.join('】【')}】。`, 'effect'); }
    }
    op(c, 'immune_status_count', { count: 2 });
    op(c, 'prio_turns', { side: 'opp', turns: 2, v: -3 });
  },
  '樂園初誕': c => {
    const opp = active(c, c.targetSide);
    op(c, 'stat', { chance: 100, side: 'self', stats: ['全屬性'], v: c.self.currentHp < opp.currentHp ? 2 : 1 });
    op(c, 'timed', { turns: 4, from: 'now', trig: 'self_after_skill', body: [
      { acts: [{ op: 'drain', p: { flat: 300, x2If: hpLow } }] },
      { cond: [{ c: 'last_no_dmg', p: {} }], acts: [{ op: 'dmg', p: { flat: 260, type: '真實' } }] }] });
    op(c, 'prio_turns', { turns: 2, v: 3, next: true });
  },
  '自由榮光': c => {
    const side = c.actor;
    c.setPlayerState('oppBoostAsDropThisAction', true);
    if (weakened(c.self)) {
      const r = op(c, 'stat_transfer_down', { requireOpponentApplied: true });
      if (r) { c.applyHeal(side, c.self.maxHp); c.addLog('✨ 【自由榮光】：反饋成功，恢復全部體力。', 'heal'); }
      else op(c, 'stat_clear', { side: 'self', kind: 'down' });
    }
    const me = active(c, side), before = me.skills.reduce((n, s) => n + s.pp, 0);
    changePp(c, side, me, s => Math.min(getMaxPp(s, me), s.pp + 4), true, 'restore');
    const restored = active(c, side).skills.reduce((n, s) => n + s.pp, 0) - before;
    if (restored > 0) {
      const levels = Math.max(0, Number(c.getPlayerState('actionPriorityThisTurn')) || 0) + Math.max(0, Number(c.getOpponentState('actionPriorityThisTurn')) || 0);
      const amount = restored * 17 * 2 ** levels;
      op(c, 'drain', { flat: amount });
      c.addLog(`✨ 【自由榮光】：恢復 ${restored} 點 PP，汲取 ${amount} 點體力${levels ? `（先制 ${levels} 級，翻倍 ${levels} 次）` : ''}。`, 'effect');
    }
  },
  '向未來祈願': c => {
    body(c, [{ acts: [{ op: 'clear_turn', p: { side: 'opp' } }] }, { chain: 'success', acts: [{ op: 'add_invalid_turns', p: { turns: 3, kind: '屬性' } }] }]);
    const opp = active(c, c.targetSide);
    if (!boosted(opp)) op(c, 'prio_turns', { turns: 2, v: 1, next: true });
    else if (op(c, 'stat_steal', { mode: '吸取', double: false })) op(c, 'dmg_mod_turns', { turns: 2, kind: '攻擊', boost: 1.5, dir: 'out', next: true });
  },
  '天輝聖印': () => {},
};
export const WEIERSHI_AFTER_HIT: Record<string, (c: C, info: { damageDealt: number }) => void> = {
  '向未來祈願': c => {
    if (!alive(active(c, c.targetSide))) return;
    op(c, 'stage_guard_turns', { side: 'opp', kind: 'down', turns: 3 });
    const before = stagesSig(active(c, c.targetSide));
    op(c, 'stat', { chance: 100, side: 'opp', stats: ['全屬性'], v: -1 });
    if (stagesSig(active(c, c.targetSide)) === before) op(c, 'no_switch', { turns: 2 });
  },
};
export const WEIERSHI_ON_INVALID: Record<string, (c: C) => void> = {
  '樂園初誕': c => {
    const n = Math.floor((Number(c.self.calculatedStats?.spatk) || 0) / 260);
    requestSkillRecalculation(c, { powerMultiplier: 2 ** n });
    c.addLog(`🌿 【樂園初誕】：技能無效，重新結算傷害，威力翻倍 ${n} 次。`, 'effect');
  },
};
/** 受到攻擊傷害的回合（白皚紛爭「上回合受到攻擊傷害」）。 */
function trackAttacked(c: C, event: E, data: any) {
  if (event === E.ON_DAMAGED && isWeiershi(c.self) && data?.damageType === 'skill_attack' && (Number(data.receipt?.settledAmount ?? data.damage) || 0) > 0) write(c, c.actor, 'teamWeiAttackedRound', roundNo(c));
}
export const WEIERSHI_GLOBAL_LIFECYCLES = { team: runWeiershiTeam, attacked: trackAttacked };
