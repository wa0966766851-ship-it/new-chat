import type { Elf } from '../types';
import type { BattleEventContext } from '../effects/types';
import { checkElfDead } from './elfAlive';
import { FATAL_SEAL_DESCRIPTION, FATAL_SEAL_MARK_ID } from './fatalHold';

/** 技能、印記與藏品共用同一個幻滅契約；既有封印不能重新裝填。 */
export function armFatalSeal(ctx: BattleEventContext, side: 'p1' | 'p2', elf: Elf | undefined, source?: string): boolean {
  if (!elf || elf.fatalResistSeal || checkElfDead(elf)) return false;
  const ownerBattleId = String(elf.battleId || elf.id);
  ctx.updateAnyElf(side, ownerBattleId, { fatalResistSeal: 'armed' });
  ctx.setMark({ id: FATAL_SEAL_MARK_ID, name: '幻滅', displayChar: '幻', count: 1,
    description: FATAL_SEAL_DESCRIPTION, source: source || ctx.skill?.name || ctx.self.name,
    ownerBattleId, scope: 'elf', persistsOffField: true, clearable: false, polarity: 'negative' }, side);
  ctx.addLog(`⛓️ 【${elf.name}】下次觸發致死保留後，本場戰鬥無法再觸發！`, 'effect');
  return true;
}
