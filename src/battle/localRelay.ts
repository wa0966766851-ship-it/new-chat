export const RELAY_KEY = 'seer_local_relay_6v6';
export function relayEnabled() {
  try { return localStorage.getItem(RELAY_KEY) === '1'; } catch { return false; }
}
export function relayOwners(team: readonly {battleId?:string}[]) {
  const p1 = new Map<string,string>();
  if (team.length !== 6) return;
  for (const [i,member] of team.entries()) {
    if (!member.battleId || p1.has(member.battleId)) return;
    p1.set(member.battleId,i < 3 ? '玩家一' : '玩家二');
  }
  return {p1,p2:new Map<string,string>()};
}
