import type { Elf } from '../types';
import { randomPeakTeam, type PeakRuleSet } from '../battle/peakRuleSet';
import { EXPERT_POOL_MIN } from '../battle/expertDraft';

type TeamWriter<T> = { team: (units: T[]) => void; starter: (id: string) => void };

export function backpackRandomizers<T extends Elf & { battleId: string }>(
  elves: readonly Elf[], format: 'normal_6v6' | 'solo_1v1' | 'peak_6v6' | 'peak_3v3',
  rules: PeakRuleSet, pickCount: number, create: (elf: Elf) => T,
  p1: TeamWriter<T>, p2: TeamWriter<T>,
) {
  const peak = format.startsWith('peak');
  const size = peak && rules.preset === 'expert' ? EXPERT_POOL_MIN : 12;
  const active = format === 'peak_3v3' ? 3 : pickCount;
  const deploy = (write: TeamWriter<T>) => () => {
    if (!elves.length) return;
    const team = randomPeakTeam(elves, peak ? rules : undefined, size, active).map(elf => create(elf));
    write.team(team);
    write.starter(team[0]?.battleId ?? '');
  };
  return { handleRandomizeP1: deploy(p1), handleRandomizeAI: deploy(p2) };
}
