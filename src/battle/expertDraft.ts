/**
 * 專家模式選禁（2026-12-05，依官方規則）：
 * 1. 雙方各帶 20–30 隻候選。
 * 2. 第一輪禁用：P1 禁 1 → P2 禁 2 → P1 禁 2 → P2 禁 1（禁的是對手的候選）。
 * 3. 雙方各選 7 隻並排序（同時進行）。
 * 4. 第二輪禁用：P1 禁對手 1 隻 → P2 禁對手 1 隻；三號位（防護位）不可被禁。
 * 5. 剩下 6 隻出戰，各自指定首發。
 * 純狀態機；介面見 shell/scenes/ExpertDraft.tsx。
 */
export type Side = 'p1' | 'p2';
export const EXPERT_POOL_MIN = 20, EXPERT_POOL_MAX = 30, EXPERT_PICK = 7, EXPERT_PROTECTED_SLOT = 2;
export const FIRST_BANS: { side: Side; count: number }[] = [{ side: 'p1', count: 1 }, { side: 'p2', count: 2 }, { side: 'p1', count: 2 }, { side: 'p2', count: 1 }];
export const SECOND_BANS: { side: Side; count: number }[] = [{ side: 'p1', count: 1 }, { side: 'p2', count: 1 }];
export type ExpertPhase = 'ban1' | 'pick' | 'ban2' | 'starter' | 'done';
export interface ExpertDraft {
  phase: ExpertPhase; step: number;
  pools: Record<Side, string[]>;
  /** 被對手禁用的（key＝被禁方）。 */ banned: Record<Side, string[]>;
  picks: Record<Side, string[]>;
  /** 第二輪被禁（key＝被禁方）。 */ lateBanned: Record<Side, string[]>;
  starters: Record<Side, string>;
}
const other = (s: Side): Side => (s === 'p1' ? 'p2' : 'p1');
export function expertPoolIssue(pool: string[]): string | undefined {
  if (new Set(pool).size !== pool.length) return '候選有重複';
  if (pool.length < EXPERT_POOL_MIN || pool.length > EXPERT_POOL_MAX) return `候選需 ${EXPERT_POOL_MIN}–${EXPERT_POOL_MAX} 隻（目前 ${pool.length}）`;
}
export function createExpertDraft(pools: Record<Side, string[]>): ExpertDraft {
  for (const s of ['p1', 'p2'] as const) { const issue = expertPoolIssue(pools[s]); if (issue) throw Error(`${s.toUpperCase()} ${issue}`); }
  return { phase: 'ban1', step: 0, pools: { p1: [...pools.p1], p2: [...pools.p2] }, banned: { p1: [], p2: [] }, picks: { p1: [], p2: [] }, lateBanned: { p1: [], p2: [] }, starters: { p1: '', p2: '' } };
}
/** 目前輪到誰、要做什麼、對哪一方的卡、還要幾張。 */
export function currentTurn(d: ExpertDraft): { actor: Side | 'both'; target: Side | 'self'; need: number; done: number } | undefined {
  if (d.phase === 'ban1') { const t = FIRST_BANS[d.step]; const before = FIRST_BANS.slice(0, d.step).filter(x => x.side === t.side).reduce((n, x) => n + x.count, 0); return { actor: t.side, target: other(t.side), need: t.count, done: d.banned[other(t.side)].length - before }; }
  if (d.phase === 'ban2') { const t = SECOND_BANS[d.step]; return { actor: t.side, target: other(t.side), need: t.count, done: d.lateBanned[other(t.side)].length }; }
  if (d.phase === 'pick') return { actor: 'both', target: 'self', need: EXPERT_PICK, done: Math.min(d.picks.p1.length, d.picks.p2.length) };
  if (d.phase === 'starter') return { actor: 'both', target: 'self', need: 1, done: +(!!d.starters.p1 && !!d.starters.p2) };
}
export function available(d: ExpertDraft, side: Side): string[] { return d.pools[side].filter(id => !d.banned[side].includes(id)); }
export function finalTeam(d: ExpertDraft, side: Side): string[] { return d.picks[side].filter(id => !d.lateBanned[side].includes(id)); }
/** 合法的點選動作；不合法回傳原狀態。actor＝操作方，id＝被點的卡（屬於 owner）。 */
export function expertToggle(d: ExpertDraft, actor: Side, owner: Side, id: string): ExpertDraft {
  const turn = currentTurn(d); if (!turn) return d;
  if (d.phase === 'ban1') {
    if (turn.actor !== actor || owner !== other(actor) || !d.pools[owner].includes(id) || d.banned[owner].includes(id) || turn.done >= turn.need) return d;
    return { ...d, banned: { ...d.banned, [owner]: [...d.banned[owner], id] } };
  }
  if (d.phase === 'ban2') {
    const pos = d.picks[owner].indexOf(id);
    if (turn.actor !== actor || owner !== other(actor) || pos < 0 || pos === EXPERT_PROTECTED_SLOT || d.lateBanned[owner].includes(id) || turn.done >= turn.need) return d;
    return { ...d, lateBanned: { ...d.lateBanned, [owner]: [...d.lateBanned[owner], id] } };
  }
  if (d.phase === 'pick') {
    if (owner !== actor || !available(d, owner).includes(id)) return d;
    const cur = d.picks[owner], next = cur.includes(id) ? cur.filter(x => x !== id) : cur.length < EXPERT_PICK ? [...cur, id] : cur;
    return { ...d, picks: { ...d.picks, [owner]: next } };
  }
  if (d.phase === 'starter') {
    if (owner !== actor || !finalTeam(d, owner).includes(id) || d.starters[owner] === id) return d;
    return { ...d, starters: { ...d.starters, [owner]: id } };
  }
  return d;
}
/** 撤回本步最後一個禁用（只限目前這一步自己做的）。 */
export function expertUndo(d: ExpertDraft, actor: Side): ExpertDraft {
  const turn = currentTurn(d); if (!turn || turn.actor !== actor || turn.done <= 0) return d;
  const key = d.phase === 'ban1' ? 'banned' : d.phase === 'ban2' ? 'lateBanned' : undefined; if (!key) return d;
  const t = turn.target as Side; return { ...d, [key]: { ...d[key], [t]: d[key][t].slice(0, -1) } };
}
/** 調整選用順序（選用階段）：把 id 移到 index。三號位＝index 2。 */
export function expertMove(d: ExpertDraft, side: Side, id: string, index: number): ExpertDraft {
  if (d.phase !== 'pick') return d;
  const list = d.picks[side].filter(x => x !== id); if (list.length === d.picks[side].length) return d;
  list.splice(Math.max(0, Math.min(index, list.length)), 0, id);
  return { ...d, picks: { ...d.picks, [side]: list } };
}
export function canAdvance(d: ExpertDraft): boolean {
  const t = currentTurn(d); if (!t) return false;
  if (d.phase === 'pick') return d.picks.p1.length === EXPERT_PICK && d.picks.p2.length === EXPERT_PICK;
  if (d.phase === 'starter') return !!d.starters.p1 && !!d.starters.p2;
  return t.done === t.need;
}
export function expertAdvance(d: ExpertDraft): ExpertDraft {
  if (!canAdvance(d)) return d;
  if (d.phase === 'ban1') return d.step + 1 < FIRST_BANS.length ? { ...d, step: d.step + 1 } : { ...d, phase: 'pick', step: 0 };
  if (d.phase === 'pick') return { ...d, phase: 'ban2', step: 0 };
  if (d.phase === 'ban2') {
    if (d.step + 1 < SECOND_BANS.length) return { ...d, step: d.step + 1 };
    const starters = { p1: finalTeam(d, 'p1')[0], p2: finalTeam(d, 'p2')[0] };
    return { ...d, phase: 'starter', step: 0, starters };
  }
  if (d.phase === 'starter') return { ...d, phase: 'done' };
  return d;
}
/** AI（對戰 AI 時的 P2）：依強度分數禁對手最強、選自己最強；第二輪禁對手非防護位最強。 */
/** 選用的 7 隻競技點合計（專家點數制）。 */
export function pickCost(d: ExpertDraft, side: Side, cost: (owner: Side, id: string) => number): number { return d.picks[side].reduce((n, id) => n + cost(side, id), 0); }
export function expertAiAct(d: ExpertDraft, side: Side, score: (owner: Side, id: string) => number, points?: { cost: (owner: Side, id: string) => number; budget: number }): ExpertDraft {
  let next = d;
  const t = currentTurn(d); if (!t) return d;
  const best = (owner: Side, ids: string[]) => [...ids].sort((a, b) => score(owner, b) - score(owner, a));
  if (d.phase === 'ban1' && t.actor === side) for (const id of best(other(side), available(d, other(side))).slice(0, t.need - t.done)) next = expertToggle(next, side, other(side), id);
  if (d.phase === 'ban2' && t.actor === side) { const opp = other(side); const ids = d.picks[opp].filter((id, i) => i !== EXPERT_PROTECTED_SLOT && !d.lateBanned[opp].includes(id)); for (const id of best(opp, ids).slice(0, t.need - t.done)) next = expertToggle(next, side, opp, id); }
  if (d.phase === 'pick' && next.picks[side].length < EXPERT_PICK) {
    const ranked = best(side, available(d, side)).filter(id => !next.picks[side].includes(id));
    if (!points) for (const id of ranked.slice(0, EXPERT_PICK - next.picks[side].length)) next = expertToggle(next, side, side, id);
    else {
      // 點數制：由強到弱挑，保留足夠預算給剩下的位置（以最便宜的候選估算）；不足時以最便宜者補滿。
      let used = pickCost(next, side, points.cost);
      for (const id of ranked) {
        if (next.picks[side].length >= EXPERT_PICK) break;
        const rest = ranked.filter(x => x !== id && !next.picks[side].includes(x)).map(x => points.cost(side, x)).sort((a, b) => a - b);
        const slots = EXPERT_PICK - next.picks[side].length - 1, reserve = rest.slice(0, slots).reduce((n, v) => n + v, 0);
        if (used + points.cost(side, id) + reserve <= points.budget) { next = expertToggle(next, side, side, id); used += points.cost(side, id); }
      }
      for (const id of [...ranked].sort((a, b) => points.cost(side, a) - points.cost(side, b))) { if (next.picks[side].length >= EXPERT_PICK) break; if (!next.picks[side].includes(id)) next = expertToggle(next, side, side, id); }
    }
    // 最強的放三號位（防護位），其餘依序
    const top = best(side, next.picks[side])[0]; if (top) next = expertMove(next, side, top, EXPERT_PROTECTED_SLOT);
  }
  if (d.phase === 'starter') { const team = finalTeam(next, side); next = expertToggle(next, side, side, best(side, team)[0]); }
  return next;
}
