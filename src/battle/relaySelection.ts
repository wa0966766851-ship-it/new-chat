import { canCommand, findBattleUnit, identityOf, type Formation, type Side, type UnitRef } from './battleTargeting';

type Member = { id: string; battleId: string };
type Owners = Record<Side, ReadonlyMap<string,string>>;
type Request = { seat: string; actor: UnitRef; replacement?: UnitRef };

/** 單場位接力原型。由引擎提供目前可操作陣營、補位階段與合法換人名單。
 * 回傳的是候選指令，只有引擎完成換人後才能依新快照重算控制權。 */
export function relaySelection<T extends Member>(
  state: Formation<T>, owners: Owners, side: Side, forced: boolean,
  alive: (unit: T) => boolean, legalSwitches: ReadonlySet<string>, request: Request,
) {
  const { seat, actor, replacement } = request;
  if (actor.side !== side || state.active[side].length !== 1 || !actor.battleId) return;
  if (!canCommand(state, owners, seat, actor, unit => alive(unit) !== forced)) return;
  if (!replacement) return forced ? undefined : { kind: 'act' as const, seat };
  if (replacement.side !== side || !replacement.battleId || replacement.battleId === actor.battleId) return;
  if (!legalSwitches.has(replacement.battleId)) return;
  const target = findBattleUnit(state.teams[side], replacement.battleId);
  const nextSeat = owners[side].get(replacement.battleId);
  if (!target || !alive(target) || !nextSeat) return;
  return { kind: 'switch' as const, index: state.teams[side].findIndex(u => identityOf(u) === replacement.battleId), nextSeat };
}
