/** 共用的背包位置關係查詢（由 astralOperations 抽出，2026-12-10）：
 *  以該側在場精靈為 anchor，取 adjacent／separated／first／last／active。
 *  astral_select 與 roster_relation condition 共用同一邏輯，避免漂移。 */
import type { BattleEventContext } from './types';

type Side = 'p1' | 'p2';
export const identity = (elf: any) => String(elf?.battleId || elf?.id || '');

export function pickByRelation(ctx: BattleEventContext, side: Side, p: any): any[] {
  const team = (ctx.getFullTeam?.(side) || []).filter((e: any) => !e.isVanished && !e.isExtra);
  if (p.relation === 'first') return team.length ? [team[0]] : [];
  if (p.relation === 'last') return team.length ? [team[team.length - 1]] : [];
  const anchorElf = side === 'p1' ? ctx.activeP1 : ctx.activeP2;
  const anchorId = identity(anchorElf);
  const idx = team.findIndex((e: any) => identity(e) === anchorId);
  if (idx === -1) return [];
  if (p.relation === 'active') return [team[idx]];
  if (p.relation === 'adjacent') {
    const out: any[] = [];
    if (idx > 0) out.push(team[idx - 1]);
    if (idx < team.length - 1) out.push(team[idx + 1]);
    return out;
  }
  if (p.relation === 'separated') {
    const out: any[] = [];
    if (idx > 1) out.push(team[idx - 2]);
    if (idx < team.length - 2) out.push(team[idx + 2]);
    return out;
  }
  return [];
}
