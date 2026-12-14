import { applyStatusProjections, effectiveStatusTable } from '../battle/statusRules';
import {hasPortableDuel} from '../battle/portableSkillMarks';
import {DIFU_AMULET} from '../data/difuItem';
import {SYMBIOSIS_CYCLE,PURE_SHADOW,PURE_SHADOW_ACTIVE} from '../data/shadowPairItems';
import {NAIFEN_GRASS,NAIFEN_FORMS} from '../data/naifenItems';
// src/utils/battleHelpers.ts
import { Elf, Skill, BattleItem } from "../types";
import { isStoneThrower, isSkillStone, stoneBasePp } from "../data/skillStones";
import { StatusRegistry } from "../effects/statusRegistry";
import { STATUS_NAMES_MAP } from '../effects/statusAliases';
import { canonicalStatusName, sameStatus } from '../effects/statusIdentity';
export { STATUS_NAMES_MAP } from '../effects/statusAliases';

export interface MonitorMetadata {
  key: string;
  name: string;
  ownerElf: string;
  textDescription: string;
  codeSnippet: string;
}

export const shuffleArray = <T,>(arr: T[], rng: () => number = Math.random): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// 取得技能最小PP下限 (支持低於下限 Y 點/負數透支，例如 -5 表示允許透支至-5)
export const getMinPp = (sk?: Skill, elf?: Elf): number => {
  if (!sk) return 0;
  const skillOffset = sk.ppMinOffset || 0;
  const elfOffset = elf?.globalPpMinOffset || 0;
  return skillOffset + elfOffset;
};

// 取得技能常規與特權最大PP上限 (支持高於上限 X 點，正負偏移)
export const getMaxPp = (sk?: Skill, elf?: Elf): number => {
  if (!sk) return 5;
  const baseMax = isSkillStone(sk) ? stoneBasePp(sk) : sk.maxPp !== undefined ? sk.maxPp : (sk.pp !== undefined ? sk.pp : 5);
  const skillOffset = sk.ppMaxOffset || 0;
  const elfOffset = elf?.globalPpMaxOffset || 0;
  const stoneThrowerOffset = elf && isStoneThrower(elf) && isSkillStone(sk) ? 10 : 0;
  // 百分比／倍率扣除可能留下小數偏移；PP 上限一律無條件捨去。
  return Math.max(0, Math.floor(baseMax + skillOffset + elfOffset + stoneThrowerOffset));
};

// PP 界限彈性轉化規範 (將新 PP 值安全限制在 [getMinPp, getMaxPp] 範圍內)
export const clampSkillPp = (sk: Skill, newPp: number, elf?: Elf): number => {
  const min = getMinPp(sk, elf);
  const max = getMaxPp(sk, elf);
  return Math.max(min, Math.min(max, newPp));
};

export const restoreSkillPp = (sk: Skill, amount: number, elf?: Elf): Skill => {
  const max = getMaxPp(sk, elf);
  const min = getMinPp(sk, elf);
  const current = sk.pp !== undefined ? sk.pp : max;
  return { ...sk, pp: Math.max(min, Math.min(max, current + amount)) };
};

export const isDimensionalDragon = (elf: Elf | undefined | null): boolean => {
  if (!elf || !elf.name) return false;
  return (
    elf.soulMark?.name === "龍" ||
    elf.type === "次元龍" ||
    elf.name.includes("次元龍") ||
    elf.name.includes("龍魂")
  );
};

export const isWuxuShiyan = (elf: Elf | undefined | null): boolean => {
  if (!elf || !elf.name) return false;
  return (
    elf.id === "wuxu_shiyan" ||
    elf.name === "無序.蝕言" ||
    elf.name === "無序·蝕言" ||
    elf.soulMark?.name === "蝕言" ||
    elf.name.includes("蝕言") ||
    (elf.alienTraits?.gen2Trait?.name || "").includes("咒術師") ||
    (elf.alienTraits?.gen2Trait?.name || "").includes("修復")
  );
};

export const getOpeningSpAtk = (elf: Elf | undefined | null): number => {
  if (!elf) return 500;
  return elf.openingSpAtk || elf.calculatedStats?.spatk || elf.baseStats?.spatk || 500;
};

export const getOpeningSpDef = (elf: Elf | undefined | null): number => {
  if (!elf) return 500;
  return elf.openingSpDef || elf.calculatedStats?.spdef || elf.baseStats?.spdef || 500;
};

export const getShiyanSpecialAttackModifiers = (
  attackerElf: Elf | undefined | null,
  defenderTeam: Elf[],
  defenderActiveIdx: number
): { active: boolean; capSpAtk: number; reductionRatio: number } => {
  const benchedShiyan = defenderTeam.find((e, idx) => idx !== defenderActiveIdx && isWuxuShiyan(e) && e.currentHp > 0);
  if (!benchedShiyan) {
    return { active: false, capSpAtk: 0, reductionRatio: 0 };
  }
  const capSpAtk = getOpeningSpAtk(attackerElf);
  const shiyanBaseSpDef = getOpeningSpDef(benchedShiyan);
  const adjustedSpDef = Math.ceil(shiyanBaseSpDef / 10);
  const reductionRatio = Math.min(1.0, adjustedSpDef * 0.02);
  return { active: true, capSpAtk, reductionRatio };
};

export const isOdin = (elf: Elf | undefined | null): boolean => {
  if (!elf || !elf.name) return false;
  return (
    elf.soulMark?.name === "ᛏ" ||
    elf.id === "odin" ||
    elf.name.includes("奧丁") ||
    elf.name.includes("眾神之父")
  );
};

export const isCthyaat = (elf: Elf | undefined | null): boolean => {
  if (!elf || !elf.name) return false;
  return (
    elf.soulMark?.name === "濁" ||
    elf.name.includes("布林克克") ||
    elf.name.includes("海妖")
  );
};

// ── PP 值限制
/**
 * 2026-11-07 擴充藥劑（使用者規格：窮舉藥劑反噬傷害、干擾、持續恢復、附加異常、附屬強化）。
 * 全部走 applyBattleItem 同一結算；藥劑反噬中依規則反轉（見 battle/itemInventory.ts）。
 * 函式宣告（會提升）：讓上方 BATTLE_ITEMS 可直接展開。
 */
function EXTENDED_POTIONS(): BattleItem[] {
  const out: BattleItem[] = [];
  const push = (item: Omit<BattleItem, 'type'> & { type?: BattleItem['type'] }) => out.push({ type: 'hybrid', ...item } as BattleItem);
  // ── 攻擊・干擾：藥劑反噬傷害（無視傷害減免與傷害限制；綠字黃框負數）
  for (const [n, name] of [[100, '微光反噬藥劑'], [200, '灼光反噬藥劑'], [300, '烈光反噬藥劑'], [500, '極光反噬藥劑']] as const)
    push({ id: `atk_dmg_${n}`, name, description: `對對手在場精靈造成 ${n} 點藥劑反噬傷害（無視傷害減免與傷害限制）。`, oppDamage: n, stock: 10 });
  for (const [n, name] of [[10, '一成反噬藥劑'], [20, '二成反噬藥劑'], [30, '三成反噬藥劑']] as const)
    push({ id: `atk_pct_${n}`, name, description: `對對手在場精靈造成其最大體力 ${n}% 的藥劑反噬傷害（無視傷害減免與傷害限制）。`, oppDamagePercent: n, stock: 10 });
  for (const [n, name] of [[1, '微量抽能藥劑'], [2, '抽能藥劑'], [3, '強效抽能藥劑']] as const)
    push({ id: `atk_pp_${n}`, name, description: `扣除對手在場精靈每個技能 ${n} 點 PP 值。`, oppPpDrain: n, stock: 10 });
  push({ id: 'atk_dmg_pp', name: '蝕能反噬藥劑', description: '對對手在場精靈造成 150 點藥劑反噬傷害，並扣除每個技能 1 點 PP 值。', oppDamage: 150, oppPpDrain: 1, stock: 10 });
  push({ id: 'atk_pct_pp', name: '潰能反噬藥劑', description: '對對手在場精靈造成其最大體力 15% 的藥劑反噬傷害，並扣除每個技能 2 點 PP 值。', oppDamagePercent: 15, oppPpDrain: 2, stock: 5 });
  // 干擾：藥劑反噬／禁止藥劑／禁止切換（對手；反噬中改為自己）
  for (const n of [1, 2, 3]) push({ id: `atk_backlash_${n}`, name: `反轉藥劑・${n}`, description: `令對手全隊 ${n} 回合進入藥劑反噬（期間藥劑效果反轉）。`, oppPotionBacklash: n, stock: 5 });
  for (const n of [1, 2, 3]) push({ id: `atk_itemlock_${n}`, name: `封藥藥劑・${n}`, description: `令對手全隊 ${n} 回合無法使用藥劑。`, oppItemLock: n, stock: 5 });
  for (const n of [1, 2]) push({ id: `atk_switchlock_${n}`, name: `縛足藥劑・${n}`, description: `令對手在場精靈 ${n} 回合無法主動切換。`, oppSwitchLock: n, stock: 5 });
  push({ id: 'atk_backlash_dmg', name: '反噬引爆藥劑', description: '對對手在場精靈造成 200 點藥劑反噬傷害，並令對手全隊 2 回合進入藥劑反噬。', oppDamage: 200, oppPotionBacklash: 2, stock: 3 });
  push({ id: 'atk_seal_all', name: '全封藥劑', description: '令對手全隊 2 回合無法使用藥劑，並令對手在場精靈 2 回合無法主動切換。', oppItemLock: 2, oppSwitchLock: 2, stock: 3 });
  // ── 附加異常（對手在場精靈；已處於則重置回合；反噬中改為自身進入）
  const inflict: [string, string, string, number][] = [
    ['麻痺', 'paralysis', '麻痺藥劑', 2], ['害怕', 'fear', '驚懼藥劑', 2], ['睡眠', 'sleep', '催眠藥劑', 2], ['疲憊', 'fatigue', '倦怠藥劑', 2], ['石化', 'petrify', '石化藥劑', 2],
    ['冰封', 'icebound', '冰封藥劑', 2], ['焚燼', 'cinder', '焚燼藥劑', 2], ['感染', 'infect', '感染藥劑', 2],
    ['中毒', 'poison', '毒素藥劑', 3], ['燒傷', 'burn', '灼燒藥劑', 3], ['凍傷', 'frostbite', '凍傷藥劑', 3], ['寄生', 'parasite', '寄生藥劑', 3], ['混亂', 'confuse', '混亂藥劑', 3],
    ['衰弱', 'weaken', '衰弱藥劑', 3], ['流血', 'bleed', '裂傷藥劑', 3], ['失明', 'blind', '致盲藥劑', 3], ['束縛', 'bind', '束縛藥劑', 3], ['沉默', 'silence', '沉默藥劑', 3], ['繳械', 'disarm', '繳械藥劑', 3],
    // 2026-11-14：補齊其餘異常（每種異常至少一款單一藥劑）。控制類 2 回合、其餘 3 回合。
    ['狂信', 'zealot', '狂信藥劑', 2], ['癱瘓', 'cripple', '癱瘓藥劑', 2], ['詛咒', 'curse', '詛咒藥劑', 2], ['神游', 'trance', '神游藥劑', 2], ['空定', 'stasis', '空定藥劑', 2],
    ['沉睡', 'slumber', '沉睡藥劑', 2], ['神悔', 'repent', '神悔藥劑', 2], ['眩暈', 'dizzy', '眩暈藥劑', 2],
    ['魘昧', 'nightmare', '魘昧藥劑', 3], ['噩夢', 'bad_dream', '噩夢藥劑', 3], ['失溫', 'hypothermia', '失溫藥劑', 3], ['凝滯', 'stagnate', '凝滯藥劑', 3],
    ['易燃', 'flammable', '易燃藥劑', 3], ['失神', 'daze', '失神藥劑', 3], ['臣服', 'submit', '臣服藥劑', 3], ['沸湧', 'boil', '沸湧藥劑', 3],
    ['腐朽', 'decay', '腐朽藥劑', 3], ['遲鈍', 'sluggish', '遲鈍藥劑', 3], ['窒息', 'suffocate', '窒息藥劑', 3], ['星贖', 'starredemption', '星贖施予藥劑', 3],
  ];
  for (const [status, key, name, turns] of inflict)
    push({ id: `inflict_${key}`, name, description: `令對手在場精靈進入 ${turns} 回合【${status}】（已處於則重置為 ${turns} 回合）。`, inflictStatuses: [{ name: status, turns }], stock: 5 });
  // 複合藥劑規則：最多 2 種異常、同類型（控制／弱化）最多 1 種。原「中毒＋燒傷」同屬弱化，改為中毒＋焚燼。
  push({ id: 'inflict_poison_burn', name: '劇毒烈焰藥劑', description: '令對手在場精靈進入 3 回合【中毒】與 2 回合【焚燼】。', inflictStatuses: [{ name: '中毒', turns: 3 }, { name: '焚燼', turns: 2 }], stock: 3 });
  push({ id: 'inflict_paralysis_poison', name: '麻毒雙生藥劑', description: '令對手在場精靈進入 2 回合【麻痺】與 3 回合【中毒】。', inflictStatuses: [{ name: '麻痺', turns: 2 }, { name: '中毒', turns: 3 }], stock: 3 });
  push({ id: 'inflict_dmg', name: '腐蝕反噬藥劑', description: '對對手在場精靈造成 100 點藥劑反噬傷害並令其進入 3 回合【中毒】。', oppDamage: 100, inflictStatuses: [{ name: '中毒', turns: 3 }], stock: 3, category: 'inflict' });
  // ── 強化狀態（自身在場精靈的附屬狀態；反噬中改為解除這些狀態）
  const buffs: [string, string, string][] = [['狂暴', 'rage', '狂暴藥劑'], ['平靜', 'calm', '平靜藥劑'], ['砥礪', 'hone', '砥礪藥劑'], ['超頻', 'overclock', '超頻藥劑'],
    ['星賜', 'stargift', '星賜藥劑'], ['星佑', 'starbless', '星佑藥劑'], ['星護', 'starguard', '星護藥劑'], ['星哲', 'starsage', '星哲藥劑'], ['星贖', 'starredemption', '星贖藥劑'], ['山神守護', 'mountain', '山神守護藥劑']];
  for (const [status, key, name] of buffs)
    push({ id: `buff_${key}`, name, description: `自身在場精靈進入 3 回合【${status}】（已處於則重置為 3 回合）。`, selfStatuses: [{ name: status, turns: 3 }], stock: 5 });
  push({ id: 'buff_heal_rage', name: '狂暴復甦藥劑', description: '回復 150 點體力並進入 3 回合【狂暴】。', value: 150, selfStatuses: [{ name: '狂暴', turns: 3 }], stock: 3, category: 'buff' });
  // ── 持續恢復（之後數回合每回合結束；在場／不在場／額外，或其中兩種）
  const sets: [('active' | 'bench' | 'extra')[], string, string][] = [
    [['active'], 'a', '在場'], [['bench'], 'b', '後援'], [['extra'], 'x', '額外'],
    [['active', 'bench'], 'ab', '在場與後援'], [['active', 'extra'], 'ax', '在場與額外'], [['bench', 'extra'], 'bx', '後援與額外'],
  ];
  const who = (t: string[]) => t.map(x => ({ active: '在場', bench: '不在場', extra: '額外' } as any)[x]).join('與');
  for (const [targets, key, short] of sets) {
    push({ id: `regen_hp_${key}`, name: `${short}・持續體力藥劑`, description: `之後 3 回合每回合結束，${who(targets)}精靈恢復最大體力 10% 的體力。`, regen: { turns: 3, hpPercent: 10, targets }, stock: 10 });
    push({ id: `regen_pp_${key}`, name: `${short}・持續活力藥劑`, description: `之後 3 回合每回合結束，${who(targets)}精靈每個技能恢復 1 點 PP 值。`, regen: { turns: 3, pp: 1, targets }, stock: 10 });
  }
  push({ id: 'regen_hp_flat_a', name: '在場・定量持續藥劑', description: '之後 4 回合每回合結束，在場精靈恢復 80 點體力。', regen: { turns: 4, hp: 80, targets: ['active'] }, stock: 10 });
  push({ id: 'regen_both_a', name: '在場・生機持續藥劑', description: '之後 3 回合每回合結束，在場精靈恢復最大體力 8% 的體力與每個技能 1 點 PP 值。', regen: { turns: 3, hpPercent: 8, pp: 1, targets: ['active'] }, stock: 5 });
  push({ id: 'regen_both_ab', name: '全軍・生機持續藥劑', description: '之後 3 回合每回合結束，在場與不在場精靈恢復最大體力 5% 的體力與每個技能 1 點 PP 值。', regen: { turns: 3, hpPercent: 5, pp: 1, targets: ['active', 'bench'] }, stock: 5 });
  push({ id: 'regen_pp_pct_a', name: '在場・比例活力持續藥劑', description: '之後 3 回合每回合結束，在場精靈每個技能恢復該技能 PP 上限 10% 的 PP 值（至少 1 點）。', regen: { turns: 3, ppPercent: 10, targets: ['active'] }, stock: 5 });
  push({ id: 'regen_heal_now', name: '即效持續體力藥劑', description: '立即回復 100 點體力，之後 2 回合每回合結束在場精靈再恢復 100 點體力。', value: 100, regen: { turns: 2, hp: 100, targets: ['active'] }, stock: 5, category: 'regen' });
  return out;
}

export const BATTLE_ITEMS: BattleItem[] = [
  DIFU_AMULET,
  SYMBIOSIS_CYCLE,
  PURE_SHADOW,
  PURE_SHADOW_ACTIVE,
  NAIFEN_GRASS,
  ...NAIFEN_FORMS,
  { id: 'hp_330', name: '全滿體力藥劑', description: '回復 330 點體力。不受減療影響。', type: 'hp', value: 330 },
  { id: 'hp_300', name: '超級體力藥劑', description: '回復 300 點體力。不受減療影響。', type: 'hp', value: 300 },
  { id: 'hp_250', name: '高級體力藥劑', description: '回復 250 點體力。不受減療影響。', type: 'hp', value: 250 },
  { id: 'hp_150', name: '中級體力藥劑', description: '回復 150 點體力。不受減療影響。', type: 'hp', value: 150 },
  { id: 'hp_100', name: '初級體力藥劑', description: '回復 100 點體力。不受減療影響。', type: 'hp', value: 100 },
  { id: 'hp_50', name: '微量體力藥劑', description: '回復 50 點體力。不受減療影響。', type: 'hp', value: 50 },
  { id: 'hp_20', name: '迷你體力藥劑', description: '回復 20 點體力。不受減療影響。', type: 'hp', value: 20 },
  { id: 'pp_35', name: '終極活力藥劑', description: '回復 35 點 PP 值。', type: 'pp', ppValue: 35 },
  { id: 'pp_20', name: '高級活力藥劑', description: '回復 20 點 PP 值。', type: 'pp', ppValue: 20 },
  { id: 'pp_15', name: '中級活力藥劑', description: '回復 15 點 PP 值。', type: 'pp', ppValue: 15 },
  { id: 'pp_10', name: '初級活力藥劑', description: '回復 10 點 PP 值。', type: 'pp', ppValue: 10 },
  { id: 'pp_5', name: '微量活力藥劑', description: '回復 5 點 PP 值。', type: 'pp', ppValue: 5 },
  // 2026-11-07：百分比藥劑（上限 30%）。體力以最大體力計；PP 以各技能自己的 PP 上限計，至少 1 點。
  { id: 'hp_pct_30', name: '三成體力藥劑', description: '回復最大體力 30% 的體力。不受減療影響。', type: 'hp', hpPercent: 30 },
  { id: 'hp_pct_20', name: '二成體力藥劑', description: '回復最大體力 20% 的體力。不受減療影響。', type: 'hp', hpPercent: 20 },
  { id: 'hp_pct_10', name: '一成體力藥劑', description: '回復最大體力 10% 的體力。不受減療影響。', type: 'hp', hpPercent: 10 },
  { id: 'pp_pct_30', name: '三成活力藥劑', description: '每個技能回復該技能 PP 上限 30% 的 PP 值（至少 1 點）。', type: 'pp', ppPercent: 30 },
  { id: 'pp_pct_20', name: '二成活力藥劑', description: '每個技能回復該技能 PP 上限 20% 的 PP 值（至少 1 點）。', type: 'pp', ppPercent: 20 },
  { id: 'pp_pct_10', name: '一成活力藥劑', description: '每個技能回復該技能 PP 上限 10% 的 PP 值（至少 1 點）。', type: 'pp', ppPercent: 10 },
  { id: 'hybrid_150_2', name: '復甦藥劑', description: '回復 150 點體力與 2 點 PP 值。', type: 'hybrid', value: 150, ppValue: 2 },
  { id: 'special_170_clear', name: '淨化藥劑', description: '回復 170 點體力並解除異常狀態。', type: 'special', value: 170, effect: 'clear_status' },
  { id: 'special_5_debuff', name: '解弱化藥劑', description: '回復 5 點 PP 值並解除能力下降。', type: 'special', ppValue: 5, effect: 'clear_debuff' },
  // 只能由稱號等效果放入道具欄位（grantOnly）；使用前先選擇雙方背包內一隻精靈。
  { id: 'illusion_command', name: '幻化指令', description: '使用成功則恢復在場精靈 200 點體力與所有技能 1 點 PP 值；選擇雙方背包內任一隻精靈，己方下次執行幻化效果時取消原有指定對象改為指定該精靈，無法對消逝的對象執行。',
    type: 'special', value: 200, ppValue: 1, effect: 'set_illusion_target', pickTarget: 'bag_elf', grantOnly: true },
  { id:'rebirth_wing_feather',name:'重生之羽',type:'special',grantOnly:true,holdLimit:1,initiallyLocked:true,
    pickTarget:'bag_elf',revivalTargetKey:'teamRebirthWingLink',
    description:'自神耀能量首次被消耗後解鎖使用；使用後可以指定1個精靈在陣亡時被優先指定為復活對象並紀錄該精靈的所有能力值；若該精靈被消逝/體力上限為0則將根據紀錄值重生加入並己方背包內末位精靈；使用後令己方重生之翼每次技能無效時令技能必定命中且強制執行技能中的固有效果、附加效果中的使用成功後效果' },
  ...EXTENDED_POTIONS(),
];

// 藥劑分類：恢復體力 / PP值 / 持續恢復 / 解除異常與弱化 / 複合型 / 攻擊干擾 / 附加異常 / 強化狀態 / 特殊
export type ItemCategory = "hp" | "pp" | "regen" | "cleanse" | "hybrid" | "offense" | "inflict" | "buff" | "special";
export const ITEM_CATEGORIES: { key: ItemCategory; label: string }[] = [
  { key: "hp", label: "恢復體力" },
  { key: "pp", label: "PP值" },
  { key: "regen", label: "持續恢復" },
  { key: "cleanse", label: "解除異常與弱化" },
  { key: "hybrid", label: "複合型" },
  { key: "offense", label: "攻擊・干擾" },
  { key: "inflict", label: "附加異常" },
  { key: "buff", label: "強化狀態" },
  { key: "special", label: "特殊" },
];
export const getItemCategory = (item: BattleItem): ItemCategory => {
  const c = item.category as ItemCategory | undefined;
  if (c) return c;
  if (item.regen) return "regen";
  if (item.selfStatuses?.length) return "buff";
  if (item.inflictStatuses?.length) return "inflict";
  if (item.oppDamage || item.oppDamagePercent || item.oppPpDrain || item.oppPotionBacklash || item.oppItemLock || item.oppSwitchLock) return "offense";
  if (item.effect === "clear_status" || item.effect === "clear_debuff") return "cleanse";
  if (item.type === "hp") return "hp";
  if (item.type === "pp") return "pp";
  if (item.type === "hybrid") return "hybrid";
  return "special";
};

export const AUXILIARY_STATUSES = [
  "normal", "gradual_freeze", "漸凍", "星哲", "星賜", "星佑", "星護", "星贖", "xingshu",
  "雷解", "平靜", "山神守護", "狂暴", "furious", "神話", "免疫", "異常抵抗", "致命詛咒", "虛弱詛咒", "烈焰詛咒", "flame_curse", "weakness_curse", "fatal_curse", "砥礪", "超頻",
  "star_bless", "star_guard", "star_redemption", "star_gift", "star_bearer", "星執者"
];

export const ALL_CONTROL_STATUSES = [
  "paralyzed", "paralyzed_lock", "ice_sealed", "infected", "feared",
  "fatigued", "incinerated", "sleep", "deep_sleep", "frozen", "petrified",
  "confused", "trance", "levitation", "fanatic", "cursed", "curse",
  "麻痺", "麻痹", "害怕", "疲憊", "睡眠", "石化", "癱瘓", "狂信",
  "沉睡", "冰封", "焚燼", "感染", "神游", "空定", "混亂", "詛咒"
];

export const isControlStatus = (status?: string) => {
  if (!status || status === "normal") return false;
  const entry = StatusRegistry[canonicalStatusName(status)] || StatusRegistry[status];
  if (entry) return entry.categories.includes('CONTROL');
  return ALL_CONTROL_STATUSES.includes(status);
};

// Multi-status helpers
export const getStatuses = (elf: any): Record<string, number> => {
  if (!elf) return {};
  // 查詢不得修改精靈；明確存在的空 map 代表已清除，不復活舊單狀態欄位。
  const merged: Record<string, number> = { ...(elf.battleStatuses || {}) };
  if (elf.battleStatuses === undefined && elf.battleStatus && elf.battleStatus !== 'normal') {
    merged[elf.battleStatus] = elf.battleStatusDuration ?? 1;
  }
  if (Array.isArray(elf.effects)) {
    for (const eff of elf.effects) {
      if (eff && eff.id && typeof eff.duration === "number") {
        merged[eff.id] = eff.duration;
      }
    }
  }
  // 舊存檔與手寫 handler 可能使用英文／歷史別名。讀取端也須統一，
  // 否則「有中毒」的 UI 與中毒結算會看到不同狀態；查詢仍不回寫存檔。
  const canonical: Record<string, number> = {};
  for (const [id, duration] of Object.entries(merged)) {
    if (!Number.isFinite(duration) || duration <= 0) continue;
    const name = canonicalStatusName(id);
    canonical[name] = Math.max(canonical[name] || 0, duration);
  }
  return canonical;
};

export const isAbnormal = (elf: any): boolean => {
  const statuses = getStatuses(elf);
  return Object.values(statuses).some(turns => turns > 0);
};

export const syncLegacy = (elf: any) => {
  const statuses = elf.battleStatuses || {};
  const keys = Object.keys(statuses).filter(k => statuses[k] > 0);
  if (keys.length === 0) {
    elf.battleStatus = "normal";
    elf.battleStatusDuration = 0;
  } else {
    // Prioritize control statuses for the single display string (legacy compatibility)
    const controls = keys.filter(k => isControlStatus(k));
    const picked = controls.length > 0 ? controls[0] : keys[0];
    elf.battleStatus = picked;
    elf.battleStatusDuration = statuses[picked];
  }
};

export const addStatusEffect = (elf: any, statusId: string, duration: number) => {
  if (!elf || !statusId || statusId === "normal" || !Number.isFinite(duration) || duration <= 0) return;
  const statuses = getStatuses(elf);
  const name = canonicalStatusName(statusId);
  for (const key of Object.keys(statuses)) if (sameStatus(key, name)) { duration = Math.max(statuses[key], duration); delete statuses[key]; }
  statuses[name] = duration;
  elf.battleStatuses = statuses;
  elf.effects = (elf.effects || []).filter((e: any) => !sameStatus(e.id, name));
  elf.effects.push({ id: name, name, duration, stacks: 1 });
  syncLegacy(elf);
};

export const removeStatusEffect = (elf: any, statusId: string) => {
  const statuses = getStatuses(elf);
  for (const key of Object.keys(statuses)) if (sameStatus(key, statusId)) delete statuses[key];
  elf.battleStatuses = statuses;
  elf.effects = (elf.effects || []).filter((e: any) => !sameStatus(e.id, statusId));
  syncLegacy(elf);
};

export const clearAllStatuses = (elf: any, includeBoss = false) => {
  if (!elf) return;
  const statuses = getStatuses(elf);
  const protectedStatus = (id: string) => !includeBoss && StatusRegistry[canonicalStatusName(id)]?.categories.includes('BOSS_ONLY');
  elf.battleStatuses = Object.fromEntries(Object.entries(statuses).filter(([id]) => protectedStatus(id)));
  elf.effects = (elf.effects || []).filter((e: any) => protectedStatus(e.id));
  syncLegacy(elf);
};

export const isAuxiliaryStatus = (statusName: string): boolean => {
  const normalized = STATUS_NAMES_MAP[statusName] || statusName;
  const entry = StatusRegistry[normalized] || StatusRegistry[statusName];
  if (entry) {
    return entry.categories.includes('AUXILIARY') || entry.categories.includes('BOSS_ONLY') || entry.categories.includes('NO_EFFECT');
  }
  return AUXILIARY_STATUSES.includes(statusName);
};

export const reduceStatusDuration = (elf: any, reduction: number) => {
  if (!elf || reduction <= 0) return;
  const statuses = getStatuses(elf);
  Object.keys(statuses).forEach(k => {
    if (!isAuxiliaryStatus(k)) {
      statuses[k] = (statuses[k] || 1) - reduction;
      if (statuses[k] <= 0) {
        delete statuses[k];
      }
    }
  });
  elf.battleStatuses = statuses;
  elf.effects = (elf.effects || []).filter((e: any) => statuses[e.id] > 0).map((e: any) => ({ ...e, duration: statuses[e.id] }));
  syncLegacy(elf);
};

export const isStatusActive = (elf: any, statusId: string) => {
  const statuses = getStatuses(elf);
  return Object.entries(statuses).some(([key, turns]) => turns > 0 && sameStatus(key, statusId));
};

/** 機制查詢用異常表：去掉被規則取消「原有效果」的異常（battle/statusRules.ts）；回合數與顯示仍用 getStatuses。 */
export const getEffectiveStatuses = (elf: any): Record<string, number> => applyStatusProjections(effectiveStatusTable(elf?.statusRules, getStatuses(elf)), elf?.markStatusProjections);

export const hasAnyAbnormalStatus = (elf: any) => {
  if (!elf) return false;
  const statuses = getStatuses(elf);
  return Object.keys(statuses).some(k => !isAuxiliaryStatus(k) && statuses[k] > 0);
};

export const isElfActionDisabled = (elf: any, opponent?: any) => {
  if (!elf) return false;
  const statuses = getEffectiveStatuses(elf);
  if (elf.suppressAbnormalSideEffectsWhenParalyzed && Math.max(statuses["麻痺"] || 0, statuses["麻痹"] || 0, statuses.paralyzed || 0) > 0) return false;
  for (const stId of Object.keys(statuses)) {
    if (statuses[stId] > 0) {
      const entry = StatusRegistry[canonicalStatusName(stId)];
      for (const m of entry?.mechanics || []) {
        if (m.type !== "CANT_ACT") continue;
        // 狂信：只有對手為信仰對象時無法行動
        if ((m.params as any)?.condition === "FAITH_TARGET") {
          if (elf.faithTarget && opponent?.name === elf.faithTarget) return true;
          continue;
        }
        return true;
      }
    }
  }
  return false;
};

export const isElfSkillSelectionDisabled = (elf: any) => {
  if (!elf) return false;
  const statuses = getEffectiveStatuses(elf);
  for (const stId of Object.keys(statuses)) {
    if (statuses[stId] > 0) {
      if (stId === "眩暈") return true;
      const entry = StatusRegistry[stId];
      if (entry?.mechanics?.some(m => m.type === "MODIFIER_LIMIT" && (m.params as any)?.disableAllSkillSelection)) return true;
    }
  }
  return false;
};

/** 「無法主動切換精靈 N 回合」：寫在被限制方的註冊狀態 noSwitchTurns（或 p1_/p2_ 前綴；競技場 cannotSwitchTurns 視為同義） */
export const getNoSwitchTurns = (state: any, side: "p1" | "p2"): number => {
  const reg = state?.[side === "p1" ? "p1RegistryState" : "p2RegistryState"] || {};
  return Math.max(reg.noSwitchTurns || 0, reg[`${side}_noSwitchTurns`] || 0, reg.cannotSwitchTurns || 0, reg[`${side}_cannotSwitchTurns`] || 0);
};

export const isElfSwitchDisabled = (elf: any, oppElf: any, isTyrDuelField: boolean, noSwitchTurns: number) => {
  if(hasPortableDuel(elf,oppElf))return true;
  if (!elf) return false;
  if (noSwitchTurns > 0) return true;
  if ((elf.odinNoSwitch2Turns || 0) > 0) return true;
  if (isTyrDuelField && elf.currentHp > 0 && oppElf && oppElf.currentHp > 0) return true;
  if (elf.battleStatus === "paralyzed_lock" || elf.battleStatus === "癱瘓") return true;

  const statuses = getEffectiveStatuses(elf);
  for (const stId of Object.keys(statuses)) {
    if (statuses[stId] > 0) {
      if (stId === "paralyzed_lock" || stId === "癱瘓") return true;
      const entry = StatusRegistry[stId];
      if (entry?.mechanics?.some(m => m.type === "CANT_SWITCH")) return true;
    }
  }
  return false;
};

export const isElfItemDisabled = (elf: any) => {
  if (!elf) return false;
  if (elf.battleStatus === "繳械" || elf.battleStatus === "失溫") return true;

  const statuses = getEffectiveStatuses(elf);
  for (const stId of Object.keys(statuses)) {
    if (statuses[stId] > 0) {
      if (stId === "繳械" || stId === "失溫") return true;
      const entry = StatusRegistry[stId];
      if (entry?.mechanics?.some(m => m.type === "MODIFIER_LIMIT" && (m.params as any)?.disablePotions)) return true;
    }
  }
  return false;
};

export const EFFECT_MONITOR_METADATA: MonitorMetadata[] = [
  {
    key: "ImmuneStatDebuffTurns",
    name: "星垂穹儀 · 命運干涉 (屬性降免)",
    ownerElf: "蓓麗安特",
    textDescription: "5 回合內自身免疫受到的能力下降狀態",
    codeSnippet: `// 判定能力下降時攔截
const isImmune = getPlayerState("ImmuneStatDebuffTurns") > 0;
if (isImmune) {
  addLog("✨ 【星垂穹儀】命運干涉：自身免疫受到的能力下降狀態！");
  return;
}`
  },
  {
    key: "BelienteVaultTurns",
    name: "星垂穹儀 · 星河祈願 (切換守護)",
    ownerElf: "蓓麗安特",
    textDescription: "自身下次主動切換下場後，令新出戰精靈抵擋下次傷害、恢復300體力並附加星賜",
    codeSnippet: `// 己方精靈手動或被動下場，新精靈登場時觸發
if (getPlayerState("BelienteVaultTurns") > 0) {
  newElf.shield = (newElf.shield || 0) + 300;
  newElf.currentHp = Math.min(newElf.maxHp, newElf.currentHp + 300);
  applyStatusWithImmunityCheck(side, "star_gift", 3);
  setPlayerState("BelienteVaultTurns", 0);
}`
  },
  {
    key: "DmgToHealNextTurn",
    name: "星垂穹儀 · 星光倒流 (傷害轉化)",
    ownerElf: "蓓麗安特",
    textDescription: "令自身下 1 次受到的攻擊傷害轉化為體力",
    codeSnippet: `// 受到對手攻擊傷害結算時
if (getPlayerState("DmgToHealNextTurn")) {
  self.currentHp = Math.min(self.maxHp, self.currentHp + damageAmount);
  addLog("✨ 【星光倒流】：將受到的傷害轉化為等量體力恢復！");
  setPlayerState("DmgToHealNextTurn", false);
}`
  },
  {
    key: "BelienteBuffLockTurns",
    name: "星河入眸 · 星河守護 (強化保護)",
    ownerElf: "蓓麗安特",
    textDescription: "3 回合內能力提升狀態無法 be 消除或吸取",
    codeSnippet: `// 對手使用消強或吸強效果時
if (getPlayerState("BelienteBuffLockTurns") > 0) {
  addLog("✨ 【星河守護】：受星光保護，能力提升無法被消除或吸取！");
  return; // 拒絕消強
}`
  },
  {
    key: "ImmuneReflectTurns",
    name: "星河入眸 · 星瀾反噬 (異常彈控)",
    ownerElf: "蓓麗安特",
    textDescription: "5 回合內自身免疫並反彈所有受到的異常狀態",
    codeSnippet: `// 受到異常狀態影響時攔截並彈回
if (getPlayerState("ImmuneReflectTurns") > 0) {
  addLog("✨ 【星瀾反噬】：反彈異常狀態！反射給對手！");
  applyStatusWithImmunityCheck(oppSide, incomingStatus, duration);
  return;
}`
  },
  {
    key: "BelienteRegenTurns",
    name: "星河入眸 · 星能沐浴 (每回合回血與百分比傷害)",
    ownerElf: "蓓麗安特",
    textDescription: "4 回合內每回合恢復自身最大體力的 1/2 並造成等量百分比傷害",
    codeSnippet: `// 回合結束時觸發
if (getPlayerState("BelienteRegenTurns") > 0) {
  const healVal = Math.floor(self.maxHp / 2);
  self.currentHp = Math.min(self.maxHp, self.currentHp + healVal);
  applyPinkDamage(oppSide, healVal, "星能沐浴");
}`
  },
  {
    key: "BelienteDrainHpTurns",
    name: "星河入眸 · 星河洞悉 (吸取固定體力)",
    ownerElf: "蓓麗安特",
    textDescription: "3 回合內使用技能汲取對手 240 點體力",
    codeSnippet: `// 使用技能後觸發吸血
if (getPlayerState("BelienteDrainHpTurns") > 0) {
  const actualDrain = applyPinkDamage(oppSide, 240, "星河洞悉");
  self.currentHp = Math.min(self.maxHp, self.currentHp + actualDrain);
}`
  },
  {
    key: "DodgeTurns",
    name: "星河入眸 / 萬魂歸寂 · 閃避守護",
    ownerElf: "蓓麗安特 / 悲歌·索比拉特",
    textDescription: "100% 閃避對手的攻擊技能，處於閃避狀態",
    codeSnippet: `// 對手出招時判定是否躲避
if (getPlayerState("DodgeTurns") > 0) {
  addLog("✨ 完美迴避了對手的攻擊技能！");
  isEvaded = true;
}`
  },
  {
    key: "BelienteDodgePunishTurns",
    name: "星河入眸 · 命運拷問 (未閃避懲罰)",
    ownerElf: "蓓麗安特",
    textDescription: "若閃避被突破/被命中，則清空對手 2 項技能的 PP",
    codeSnippet: `// 閃避失效或被命中時觸發
if (getPlayerState("BelienteDodgePunishTurns") > 0) {
  const valid = target.skills.filter(s => s.pp > 0);
  const toClear = shuffleArray(valid).slice(0, 2);
  toClear.forEach(s => { s.pp = 0; });
  addLog("✨ 【命運拷問】：自身受到命中，清空對手 2 項技能的所有 PP！");
}`
  },
  {
    key: "BelienteExtraDmgTurns",
    name: "星河入眸 · 星淵崩落 (傷害翻倍)",
    ownerElf: "蓓麗安特",
    textDescription: "下 2 回合造成的傷害額外 100%",
    codeSnippet: `// 攻擊威力/傷害計算
if (getPlayerState("BelienteExtraDmgTurns") > 0) {
  finalDamage *= 2.0;
}`
  },
  {
    key: "BelientePriorityTurns",
    name: "星河入眸 · 星河之速 (先制+3)",
    ownerElf: "蓓麗安特",
    textDescription: "下 2 回合令自身使用所有技能先制 +3",
    codeSnippet: `// 出招優先度判定
if (getPlayerState("BelientePriorityTurns") > 0) {
  skillPriority += 3;
}`
  },
  {
    key: "BelienteNextSureHit",
    name: "星祈·繞指星瀾 · 星宿傳承 (必定先手)",
    ownerElf: "蓓麗安特",
    textDescription: "己方下一隻登場精靈首次使用所有技能必定先手，且登場時獲得能量",
    codeSnippet: `// 新出戰精靈出招判定
if (getPlayerState("BelienteNextSureHit")) {
  skillPriority += 99; // 擁有最高優先度
  setPlayerState("BelienteNextSureHit", false);
}`
  },
  {
    key: "BelienteAttributeInvalidTurns",
    name: "星執·浩邃星幕 · 星辰封鎖 (封印對手屬性技)",
    ownerElf: "蓓麗安特",
    textDescription: "對手 3 回合內屬性技能無效",
    codeSnippet: `// 敵方出招屬性技能判定
if (getOpponentState("BelienteAttributeInvalidTurns") > 0) {
  addLog("✨ 【星辰封鎖】：對手屬性技能受星軌結界壓制而失敗！");
  return false;
}`
  },
  {
    key: "BelienteWeakenTurns",
    name: "星執·浩邃星幕 · 混沌星河 (攻擊附加隨機弱化)",
    ownerElf: "蓓麗安特",
    textDescription: "3 回合內自身使用技能後 100% 隨機附加 2 種弱化類異常狀態",
    codeSnippet: `// 主動擊中對手後
if (getPlayerState("BelienteWeakenTurns") > 0) {
  applyRandomWeaken(oppSide, 2);
}`
  },
  {
    key: "BelienteNextElfAdditionalInvalid",
    name: "星執·浩邃星幕 · 星辰湮滅 (登場首次附加無效)",
    ownerElf: "蓓麗安特",
    textDescription: "當回合擊敗對手，令對手下隻登場精靈首次技能附加效果失效",
    codeSnippet: `// 敵方新精靈登場後首次出招
if (getOpponentState("BelienteNextElfAdditionalInvalid")) {
  addLog("✨ 【星辰湮滅】：對手首次技能的所有附加效果失效！");
  setOpponentState("BelienteNextElfAdditionalInvalid", false);
}`
  },
  {
    key: "ChaosBlakeJieranTurns",
    name: "孑然孤夢 · 夢魘吸食 (回合吸血)",
    ownerElf: "混沌·布萊克",
    textDescription: "4 回合內每回合吸取對手最大體力 1/3（自身半血以下效果翻倍，對手免疫則附加 250 點真傷）",
    codeSnippet: `// 混沌·布萊克回合結束
if (getPlayerState("ChaosBlakeJieranTurns") > 0) {
  let ratio = 0.33;
  if (self.currentHp < self.maxHp / 2) ratio = 0.66;
  const actualDrain = applyPinkDamage(oppSide, self.maxHp * ratio);
  if (oppImmune) {
    applyTrueDamage(oppSide, 250);
  }
}`
  },
  {
    key: "ChaosBlakeJieranCritHealTurns",
    name: "孑然孤夢 · 宿命狙擊 (暴擊吸血)",
    ownerElf: "混沌·布萊克",
    textDescription: "下 2 回合致命一擊吸取對手 350 體力",
    codeSnippet: `// 暴擊結算
if (getPlayerState("ChaosBlakeJieranCritHealTurns") > 0 && isCrit) {
  const heal = applyPinkDamage(oppSide, 350);
  self.currentHp = Math.min(self.maxHp, self.currentHp + heal);
}`
  },
  {
    key: "ChaosBlakeJieranPriorityCritTurns",
    name: "孑然孤夢 · 噩夢先鋒 (先制+2與必暴擊)",
    ownerElf: "混沌·布萊克",
    textDescription: "下 2 回合所有技能先制 +2 且必定致命",
    codeSnippet: `// 出招與暴擊率計算
if (getPlayerState("ChaosBlakeJieranPriorityCritTurns") > 0) {
  skillPriority += 2;
  isCritGuaranteed = true;
}`
  },
  {
    key: "ChaosBlakeNextFirst",
    name: "夜洛烏澤 · 黑夜支配者 (必定先手)",
    ownerElf: "混沌·布萊克",
    textDescription: "吸取對手能力提升狀態，成功則下 1 回合必定先出手",
    codeSnippet: `// 回合出招順序判定
if (getPlayerState("ChaosBlakeNextFirst")) {
  skillPriority += 50;
  setPlayerState("ChaosBlakeNextFirst", false);
}`
  },
  {
    key: "ChaosBlakeAnyaoyTurns",
    name: "暗耀明滅 · 混沌主宰 (招式干涉/全能反制)",
    ownerElf: "混沌·布萊克",
    textDescription: "3 回合內對手使用攻擊技能則自身全屬性+1且對手屬性技能失效；使用屬性技能則對手全屬性-1且其攻擊技能失效並附加效果失效",
    codeSnippet: `// 對手出招時
if (getPlayerState("ChaosBlakeAnyaoyTurns") > 0) {
  if (oppSkill.isAttack) {
    stagesPlusOne(self);
    oppSkill.effectsInvalid = true; // 屬性無效
  } else {
    stagesMinusOne(target);
    oppSkill.damageInvalid = true; // 攻擊技能無傷害
  }
}`
  },
  {
    key: "ChaosBlakeAnyaoyImmuneReflectTurns",
    name: "暗耀明滅 · 暗黑回溯 (異常抵抗與反彈)",
    ownerElf: "混沌·布萊克",
    textDescription: "5 回合內免疫並反彈除狂暴外所有受到的異常狀態",
    codeSnippet: `// 判定受到異常狀態時
if (getPlayerState("ChaosBlakeAnyaoyImmuneReflectTurns") > 0) {
  if (incomingStatus !== "frenzy") {
    addLog("🌑 【暗黑回溯】：除狂暴外反彈此異常狀態！");
    applyStatusWithImmunityCheck(oppSide, incomingStatus, duration);
    return;
  }
}`
  },
  {
    key: "HealTurns",
    name: "陰世遊靈 · 萬魂復甦 (回合回血)",
    ownerElf: "悲歌·索比拉特",
    textDescription: "4 回合內每回合恢復自身最大體力 1/3",
    codeSnippet: `// 悲歌·索比拉特回合結束
if (getPlayerState("HealTurns") > 0) {
  const healAmt = Math.floor(self.maxHp * 0.33);
  self.currentHp = Math.min(self.maxHp, self.currentHp + healAmt);
}`
  },
  {
    key: "TrueDamageTurns",
    name: "陰世遊靈 · 冤魂索命 (附加真傷)",
    ownerElf: "悲歌·索比拉特",
    textDescription: "3 回合內每回合附加 300 點真實傷害",
    codeSnippet: `// 攻擊命中或回合結束
if (getPlayerState("TrueDamageTurns") > 0) {
  applyTrueDamage(oppSide, 300);
}`
  },
  {
    key: "PriorityBoostTurns",
    name: "陰世遊靈 · 遊魂先制 (先制+2)",
    ownerElf: "悲歌·索比拉特",
    textDescription: "下 2 回合自身所有技能先制 +2",
    codeSnippet: `// 出招優先度計算
if (getPlayerState("PriorityBoostTurns") > 0) {
  skillPriority += 2;
}`
  },
  {
    key: "DarkScarBonusTurns",
    name: "影之牢籠 · 詛咒之印 (換人受到詛咒印記傷害)",
    ownerElf: "悲歌·索比拉特",
    textDescription: "令對手下隻精靈額外受到詛詛咒印記傷害",
    codeSnippet: `// 對手切換精靈登場時觸發
if (getOpponentState("DarkScarBonusTurns") > 0) {
  applyPinkDamage(oppSide, 200, "詛咒之印記爆發");
}`
  },
  {
    key: "StatusReflectTurns",
    name: "幽冥噬魂 · 幽影彈控 (異常抵抗與彈控)",
    ownerElf: "悲歌·索比拉特",
    textDescription: "5 回合內自身免疫並反彈所有異常狀態",
    codeSnippet: `// 判定異常狀態附加
if (getPlayerState("StatusReflectTurns") > 0) {
  addLog("✨ 【幽影彈控】：反彈異常狀態！");
  applyStatusWithImmunityCheck(oppSide, incomingStatus, duration);
  return;
}`
  },
  {
    key: "FearSkillTurns",
    name: "幽冥噬魂 · 恐怖凝視 (受擊100%害怕)",
    ownerElf: "悲歌·索比拉特",
    textDescription: "3 回合內若自身受攻擊則 100% 令對手害怕",
    codeSnippet: `// 受到對手攻擊命中時觸發
if (getPlayerState("FearSkillTurns") > 0) {
  applyStatusWithImmunityCheck(oppSide, "feared", 1);
}`
  },
  {
    key: "BindTurns",
    name: "幽冥噬魂 · 陰影枷鎖 (束縛)",
    ownerElf: "悲歌·索比拉特",
    textDescription: "令對手進入 3 回合束縛狀態 (無法切換並每回合受150固定傷害)",
    codeSnippet: `// 敵方回合結束或切換精靈時
if (getPlayerState("BindTurns") > 0) {
  applyPinkDamage(oppSide, 150, "陰影枷鎖勒緊");
}`
  },
  {
    key: "SealPropertyTurns",
    name: "黯·萬魂歸寂 · 冥河封鎖 (屬性封印)",
    ownerElf: "悲歌·索比拉特",
    textDescription: "對手 2 回合內無法使用屬性技能",
    codeSnippet: `// 對手意圖使用屬性技能時判定
if (getPlayerState("SealPropertyTurns") > 0) {
  addLog("✨ 【冥河封鎖】：屬性技能受封鎖施放失敗！");
  return false;
}`
  },
  {
    key: "SurviveTurns",
    name: "黯·萬魂歸寂 · 不死意志 (免死)",
    ownerElf: "悲歌·索比拉特",
    textDescription: "3 回合內若自身體力歸零則觸發免死並恢復1點體力",
    codeSnippet: `// 自身體力因攻擊、固傷、真傷扣減至0 or 以下時
if (getPlayerState("SurviveTurns") > 0 && self.currentHp <= 0) {
  self.currentHp = 1;
  addLog("✨ 【不死意志】：體力歸零！觸發免死金身，保留 1 點體力！");
}`
  }
];
