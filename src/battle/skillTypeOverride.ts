import { getTypeMatchup } from '../utils/statCalculator';
import { isSkillDamageType } from './damageSemantics';
import type {Elf,Skill} from '../types';

/** 永久系別鎖定套在本次技能視圖，涵蓋選招後才鎖定及轉化技能，不修改原始技能定義。 */
export function battleLockedSkill<T extends Skill>(elf:Elf,skill:T):T{
  return elf.skillTypeLockedForBattle?{...skill,type:elf.skillTypeLockedForBattle}:skill;
}

/**
 * 最優屬性（專案定義）：在「明確的候選屬性」中，取對另一方最有利的克制倍數。
 * 候選只有三種來源：技能自身的系別組成（雙屬性拆開）、攜帶技能的所有屬性、句中列出的屬性；不會取全部屬性。
 * pick='max'：對攻擊方最有利（取最高倍數）；pick='min'：對受擊方最有利（取最低倍數）。
 * 使用者：type_best_of（句中列出／攜帶技能）、特質「戰士」、incoming_best_part_turns、matchup_favor_turns。
 */
export function bestTypeMultiplier(types: readonly string[], rate: (type: string) => number, pick: 'max' | 'min' = 'max'): number | undefined {
  const values = [...new Set(types.filter(Boolean))].map(rate).filter(v => Number.isFinite(v));
  if (!values.length) return undefined;
  return pick === 'max' ? Math.max(...values) : Math.min(...values);
}

export function skillTypeMultiplier(reg: Record<string, any> | undefined, type: string, targetType: string): number {
  if (Number(reg?.typeMultiplierUntilSwitch) > 0) return Number(reg!.typeMultiplierUntilSwitch);
  // 本次技能固定按指定克制倍率計算（例如「固定按最高克制倍率」＝4 倍）。
  if (Number(reg?.fixedTypeMultThisAction) > 0) return Number(reg!.fixedTypeMultThisAction);
  const target = reg?.targetTypeThisAction || targetType;
  if (Array.isArray(reg?.blkTypeOverride) && (reg?.blkTypeOverrideCurrentAction || (reg?.blkTypeOverrideUses || 0) > 0)) {
    return bestTypeMultiplier(reg.blkTypeOverride, t => getTypeMatchup(t, target)) ?? getTypeMatchup(type, target);
  }
  const multiplier = getTypeMatchup(type, target);
  return reg?.noResistedThisAction && multiplier > 0 && multiplier < 1 ? 1 : multiplier;
}

/** 延續按真正造成技能傷害的次數消耗；屬性／額外行動和一般攻擊相同。 */
export function consumeSkillTypeOverride(reg: Record<string, any>, category: string, amount: number): Record<string, any> {
  if (amount <= 0 || !isSkillDamageType(category) || reg.blkTypeOverrideCurrentAction || !(reg.blkTypeOverrideUses > 0)) return reg;
  return { ...reg, blkTypeOverrideUses: reg.blkTypeOverrideUses - 1 };
}
