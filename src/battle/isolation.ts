/**
 * 孤立標記（通用，2026-12-05；薇爾詩首用）。
 * - A型：持有者無法指定「與自己場上／場下位置不同」的精靈為附加效果的對象（傷害、真實傷害、恢復、體力調整）。
 * - B型：同上，但只擋非真實傷害（真實傷害、恢復照常）。使用者要求預實裝，目前沒有精靈描述使用。
 * 來源：
 * - 任一方出戰陣容中有存活、魂印標 isolation 的精靈 → 雙方所有精靈都持有該型（「自身存活於出戰陣容時：雙方…」）。
 * - 印記 effects.isolation（'A'|'B'）→ 只有該印記適用的精靈持有。
 * 只在「來源在場、目標場下」或「來源場下、目標在場」時阻擋；同在場或同在場下不受影響。
 */
import { checkElfDead } from './elfAlive';
import { markAppliesToElf } from './marks';

export type IsolationKind = 'A' | 'B';
export type IsolationEffect = 'nontrue' | 'true' | 'heal' | 'hp';
type Side = 'p1' | 'p2';
const idOf = (e: any) => String(e?.battleId || e?.id || '');

/** 持有者的孤立標記型別。 */
export function isolationKinds(state: any, side: Side, elf: any): Set<IsolationKind> {
  const kinds = new Set<IsolationKind>();
  for (const s of ['p1', 'p2'] as const) for (const e of state?.[`${s}Team`] || []) {
    const k = e?.soulMark?.isolation;
    if ((k === 'A' || k === 'B') && !e.isVanished && !e.isExtra && !checkElfDead(e)) kinds.add(k);
  }
  for (const mark of state?.[`${side}Marks`] || []) {
    const k = mark?.effects?.isolation;
    if ((k === 'A' || k === 'B') && (mark.count ?? 1) > 0 && markAppliesToElf(mark, elf)) kinds.add(k);
  }
  return kinds;
}

const onField = (state: any, side: Side, id: string) => idOf(state?.[side]) === id;

/** 來源（持有者）對目標施加此類附加效果是否被孤立標記擋下。 */
export function isolationBlocks(state: any, sourceSide: Side, source: any, targetSide: Side, targetId: string, effect: IsolationEffect): boolean {
  if (!source || !targetId) return false;
  const sourceId = idOf(source);
  if (sourceId === targetId && sourceSide === targetSide) return false;
  if (onField(state, sourceSide, sourceId) === onField(state, targetSide, targetId)) return false;
  const kinds = isolationKinds(state, sourceSide, source);
  return kinds.has('A') || (kinds.has('B') && effect === 'nontrue');
}

/** 在場與否不同時的說明文字（紀錄用）。 */
export function isolationNote(state: any, sourceSide: Side, source: any): string {
  const fieldSource = onField(state, sourceSide, idOf(source));
  return `🔒 【孤立標記】：【${source?.name ?? ''}】${fieldSource ? '在場，無法指定場下' : '在場下，無法指定場上'}的精靈為附加效果的對象！`;
}
