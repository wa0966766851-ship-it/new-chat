import {sameSource,type Side} from './battleTargeting';
export type RuntimeDamageType =
  | "skill"
  | "skill_attack"
  | "skill_attribute"
  | "skill_extra_action"
  | "fixed"
  | "percent"
  | "true"
  | string;

/** 中文標籤／舊別名 → 引擎分類（applyPinkDamage 的 dmgType 常傳「百分比傷害」等中文） */
const DAMAGE_TYPE_ALIASES: Record<string, RuntimeDamageType> = {
  "百分比傷害": "percent", "百分比": "percent", "pink": "percent", "pink_damage": "percent",
  "固定傷害": "fixed", "固定": "fixed",
  "真實傷害": "true", "真實": "true", "true_dmg": "true",
  "攻擊傷害": "skill_attack", "技能傷害": "skill", "額外行動傷害": "skill_extra_action",
  "環境傷害": "environment", "environment_damage": "environment", "藥劑傷害": "potion_backlash",
  "藥劑反噬傷害": "potion_backlash", "藥劑反噬": "potion_backlash", "potion": "potion_backlash", "potion_damage": "potion_backlash",
};

/** 將歷史事件名稱正規化成戰鬥引擎使用的傷害分類（'skill_attack'|'skill_attribute'|'skill_extra_action'|'skill'(泛技能)|'fixed'|'percent'|'true'）。 */
export function normalizeDamageType(data: any): RuntimeDamageType {
  const damageType = String(data?.damageType || "");
  if (damageType === "true_damage" || damageType === "absorb") {
    return "true";
  }
  if (damageType === "fixed_damage") return "fixed";
  if (damageType === "percent_damage") return "percent";
  return DAMAGE_TYPE_ALIASES[damageType] ?? damageType;
}

export const isSkillDamageType = (damageType: RuntimeDamageType): boolean =>
  damageType === "skill" || damageType === "skill_attack" || damageType === "skill_attribute" || damageType === "skill_extra_action";

/**
 * 藥劑反噬傷害（2026-11-07）：只能由道具中的藥劑附加的特殊傷害。
 * - 無視目標的傷害減免、傷害限制（也不被護盾／護罩吸收、不吃抗性與克制）。
 * - 不屬於技能傷害、固定、百分比或真實傷害；任何「受到真實傷害時／受到非真實傷害時」效果都不響應。
 * - 顯示：與回復同色（綠字黃框），以負號表示扣除。
 */
export const POTION_BACKLASH_DAMAGE = 'potion_backlash' as const;
export const isPotionBacklashDamageType = (damageType: RuntimeDamageType): boolean => damageType === POTION_BACKLASH_DAMAGE;

export const isFixedOrPercentDamageType = (damageType: RuntimeDamageType): boolean =>
  damageType === "fixed" || damageType === "percent";

export const isNonTrueDamageType = (damageType: RuntimeDamageType): boolean =>
  isSkillDamageType(damageType) || isFixedOrPercentDamageType(damageType);

export interface DamageAbsorptionResult {
  amount: number;
  shield: number;
  barrier: number;
  shieldAbsorbed: number;
  barrierAbsorbed: number;
}

/**
 * 統一護盾／護罩結算。
 * - 技能傷害（包含額外行動傷害）由護盾吸收。
 * - 固定／百分比傷害由護罩吸收。
 * - 真實傷害不受兩者影響。
 * - ignoreShield 僅讓技能傷害略過護盾，不會錯誤略過護罩規則。
 */
export function settleDamageAbsorption(
  amount: number,
  damageType: RuntimeDamageType,
  shield: number,
  barrier: number,
  ignoreShield = false,
  /** 隊伍被動規則：攻擊傷害使護盾扣減時的扣減比例（0.5＝減半＝護盾容量加倍）。僅攻擊傷害適用。 */
  shieldDeductionRatio = 1,
): DamageAbsorptionResult {
  let remaining = Math.max(0, Math.floor(amount));
  let nextShield = Math.max(0, Math.floor(shield));
  let nextBarrier = Math.max(0, Math.floor(barrier));
  let shieldAbsorbed = 0;
  let barrierAbsorbed = 0;

  if (isSkillDamageType(damageType) && !ignoreShield && nextShield > 0) {
    const ratio = damageType === "skill_attack" && shieldDeductionRatio > 0 && shieldDeductionRatio < 1 ? shieldDeductionRatio : 1;
    // 扣減減半＝等效容量加倍：吸收量最多為 護盾/比例，護盾實際扣減為 吸收量×比例（無條件進位，避免 1 點傷害不扣盾）。
    shieldAbsorbed = Math.min(ratio < 1 ? Math.floor(nextShield / ratio) : nextShield, remaining);
    const deduction = ratio < 1 ? Math.min(nextShield, Math.ceil(shieldAbsorbed * ratio)) : shieldAbsorbed;
    nextShield -= deduction;
    remaining -= shieldAbsorbed;
  } else if (isFixedOrPercentDamageType(damageType) && nextBarrier > 0) {
    barrierAbsorbed = Math.min(nextBarrier, remaining);
    nextBarrier -= barrierAbsorbed;
    remaining -= barrierAbsorbed;
  }

  return {
    amount: remaining,
    shield: nextShield,
    barrier: nextBarrier,
    shieldAbsorbed,
    barrierAbsorbed,
  };
}

export type ThirdPartyDamage = 'environment' | 'potion_backlash';
export function isThirdPartyDamageType(type: string): type is ThirdPartyDamage {
  return type === 'environment' || type === POTION_BACKLASH_DAMAGE;
}

// 僅接收第三方專用減傷比例，禁止傳入一般傷害修正或傷害上限。
export function thirdPartyAmount(type: ThirdPartyDamage, base: number,
  reductions: Partial<Record<ThirdPartyDamage, number>> = {}): number {
  const ratio = reductions[type] ?? 0;
  return Number.isFinite(base) ? Math.max(0, Math.floor(base * (1 - (Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0)))) : 0;
}

export function matchesDamageSource(data: {sourceSide?:Side; sourceBattleId?:string; damageType?:string},
  side:Side, elf: {battleId?:string; id:string} | undefined): boolean {
  return !!elf && !isThirdPartyDamageType(normalizeDamageType(data)) && sameSource(data,{side,battleId:elf.battleId||elf.id});
}
