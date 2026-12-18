import type { BattleState } from '../components/BattleManager';
import type { UnitRef, Side } from './battleTargeting';
import { legalActions } from './ai/legalActions';
import { checkElfDead } from './elfAlive';
import { relaySelection } from './relaySelection';

/** 同屏接力研究入口。直接讀取引擎狀態，呼叫方不能指定強制補位或提供合法名單。 */
export function relayFromSnapshot(
  state: BattleState, owners: Record<Side, ReadonlyMap<string, string>>,
  seat: string, actor: UnitRef, turn: number, replacement?: UnitRef,
) {
  const side = actor.side;
  const forced = state.phase === 'forced_switch_both' || state.phase === `forced_switch_${side}`;
  if (state.winner || turn !== state.turnNumber || (!forced && state.phase !== `${side}_select`)) return;
  if (state[side].battleId !== actor.battleId || checkElfDead(state[side]) !== forced) return;
  const index = state[`${side}ActiveIndex`];
  const roster = state[`${side}Team`];
  if (roster[index]?.battleId !== actor.battleId) return;
  const switches = new Set<string>();
  if (replacement) {
    for (const action of legalActions(state, side, forced)) {
      if (action.kind !== 'switch') continue;
      const id = roster[action.index]?.battleId;
      if (id) switches.add(id);
    }
  }
  const team = (s: Side) => state[`${s}Team`].map((member, i) => {
    const elf = i === state[`${s}ActiveIndex`] ? state[s] : member;
    return { id: elf.id, battleId: elf.battleId ?? '', alive: !checkElfDead(elf) };
  });
  return relaySelection({
    teams: { p1: team('p1'), p2: team('p2') },
    active: { p1: [state.p1.battleId ?? ''], p2: [state.p2.battleId ?? ''] },
  }, owners, side, forced, unit => unit.alive, switches, {seat, actor, replacement});
}
