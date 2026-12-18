import { battleTypeParts } from './typeQuery';
import {gemFlatPower,gemHas} from '../training/gems';
import {battleResistances} from '../battle/resistances';
﻿import { applyStageViewAs } from './stageViewAs';
import { readStatPercent } from '../effects/soulProperty';
import { DUAL_ATTACK_VIEW_KEY,readDualAttackFormula } from '../blocks/ops/combatStatScalars';
import { specialDamageFormula } from '../effects/specialDamageFormulaRegistry';
import { skillTypeMultiplier, bestTypeMultiplier } from '../battle/skillTypeOverride';
import { Elf, Skill } from "../types";
import { calculateEffectiveStat, getTypeMatchup } from "./statCalculator";
import { SUIT_CATALOG } from "../data/suitsAndEyewears";
import { TITLE_CATALOG } from "../data/titles";
import { Mark, getMark, markAppliesToElf } from "../battle/marks";
import { critChanceBonus, traitPowerMultiplier } from "../effects/traitEffects";
import { prdChance } from "./prd";
import { skillStageView } from '../battle/skillStageView';
import { isStoneThrower, isSkillStone } from '../data/skillStones';
import { getElfAdvancedMechanics } from '../data/traitsRegistry';
import { equipmentDamageFactors } from '../battle/damagePipeline';
import { hpPowerScale } from '../battle/actionDamageModifiers';
import {applyFormulaDamageFloor} from '../blocks/ops/formulaDamageFloor';
import {capActionPower} from '../blocks/ops/consecutivePower';
import {readIncomingPanelAttack} from '../battle/panelAttack';
import {activeResourceQueryRules,resourceOppStageFloor,resourceIgnoresOppUp} from '../battle/resourceQueryRules';
import {viewedOppExtraDown,ownStageView} from '../battle/stageViewRules';
import {statusTypeMultiplier} from '../effects/statusMechanics';
import {markCapability} from '../battle/markCapabilities';

export const calculateDamage = (
  actor: Elf,
  target: Elf,
  skill: Skill,
  side: "p1" | "p2",
  p1Suit?: string,
  p2Suit?: string,
  randomValue: number = (217 + Math.random() * (255 - 217)) / 255,
  isCritOverride?: boolean,
  p1Team?: Elf[],
  p2Team?: Elf[],
  options?: { traitPowerMultiplier?: number; ignoreSpDefPercent?: number, ignoreDefPercent?: number, ignoreOppBuff?: boolean, hitCount?: number, critChanceBonus?: number, actionId?: number, inherentInvalid?: boolean, actorBoostInvalid?: boolean, targetBoostInvalid?: boolean, stabDisabled?: boolean, typeAdvantageDisabled?: boolean, bestTargetOppAndPrev?: boolean },
  p1Title?: string,
  p2Title?: string,
  p1RegistryState?: any,
  p2RegistryState?: any,
  p1Marks?: Mark[],
  p2Marks?: Mark[]
) => {
  const fixedPowerAdd = Number((side === 'p1' ? p1RegistryState : p2RegistryState)?.powerAddThisAction) || 0;
  if (skill.category === "屬性" || !(skill.power + fixedPowerAdd+gemFlatPower(actor,skill) > 0)) return { damage: 0, isCrit: false, typeMultiplier: 1.0, hitCount: 1, statResetApplied: null as "def" | "spdef" | null, formulaReplaced: false, equipmentMultiplier: 1 };
  
  const isPhys = skill.category === "物理";
  const suit = p1Suit && side === "p1" ? SUIT_CATALOG[p1Suit] : (p2Suit && side === "p2" ? SUIT_CATALOG[p2Suit] : undefined);
  const oppSuit = p1Suit && side === "p2" ? SUIT_CATALOG[p1Suit] : (p2Suit && side === "p1" ? SUIT_CATALOG[p2Suit] : undefined);

  let atk = isPhys ? actor.calculatedStats.atk : actor.calculatedStats.spatk;
  if(skill.resolvedAttackStats?.length)atk=skill.resolvedAttackStats.reduce((sum,key)=>sum+(actor.calculatedStats[key]||0),0);
  // 積木：計算傷害時令攻擊、特攻等於原本二者總和
  if ((side === "p1" ? p1RegistryState : p2RegistryState)?.blkAtkSpatkSum ||
    (side === 'p1' ? p1RegistryState : p2RegistryState)?.blkAtkSpAtkSum) atk = (actor.calculatedStats.atk || 0) + (actor.calculatedStats.spatk || 0);
  let def = isPhys ? target.calculatedStats.def : target.calculatedStats.spdef;
  // 公式能力視圖僅替換本次輸入，不改動任一持有者的能力點數。
  if(skill.resolvedCombatStats){atk=skill.resolvedCombatStats.attack;def=skill.resolvedCombatStats.defense;}
  // 臨時能力值（效果層設定於登錄狀態）：calcAtkDefMult＝自身雙攻／雙防在雙方計算傷害時的倍率；
  // opponentAtkPanelRatio＝對手攻擊時其最終攻擊／特攻變為面板原始值的比例（忽略能力等級）。
  const statRegA = side === "p1" ? p1RegistryState : p2RegistryState;
  const statRegT = side === "p1" ? p2RegistryState : p1RegistryState;
  const viewA=statRegA?.formulaStatView,viewT=statRegT?.formulaStatView;
  if(viewA?.attackStats?.length)atk=viewA.attackStats.reduce((sum:number,key:keyof typeof actor.calculatedStats)=>sum+(actor.calculatedStats[key]||0),0);
  if(viewT?.defenseAddStats?.length)def+=viewT.defenseAddStats.reduce((sum:number,key:keyof typeof target.calculatedStats)=>sum+(target.calculatedStats[key]||0),0);
  const atkPanelRatio = readIncomingPanelAttack(statRegT,actor,options?.actionId) || (Number(statRegT?.opponentAtkPanelRatio) > 0 ? Number(statRegT.opponentAtkPanelRatio) : 0);
  if (Number(statRegA?.calcAtkDefMult) > 0) atk = atk * Number(statRegA.calcAtkDefMult);
  if (Number(statRegT?.calcAtkDefMult) > 0) def = def * Number(statRegT.calcAtkDefMult);
  if (atkPanelRatio) atk = (isPhys ? actor.calculatedStats.atk : actor.calculatedStats.spatk) * atkPanelRatio;
  
  if (oppSuit?.id === "nuclear_armor" && target.currentHp < target.maxHp / 3) {
    def *= 2;
  }
  
  let ignorePercent = 0;
  ignorePercent = Math.max(ignorePercent, getElfAdvancedMechanics(actor).ignoreDefPercent || 0);
  if (!isPhys && options?.ignoreSpDefPercent) {
    ignorePercent = Math.max(ignorePercent, options.ignoreSpDefPercent);
  }
  if (!isPhys && statRegA?.ignoreSpDefPercentUntilSwitch) {
    ignorePercent = Math.max(ignorePercent, Math.min(1, statRegA.ignoreSpDefPercentUntilSwitch));
  }
  if (isPhys && options?.ignoreDefPercent) {
    ignorePercent = Math.max(ignorePercent, options.ignoreDefPercent);
  }
  if (options?.ignoreDefPercent) {
    ignorePercent = Math.max(ignorePercent, options.ignoreDefPercent);
  }
  if (suit?.effects?.ignoreDefSpdefPercent) {
    ignorePercent = Math.max(ignorePercent, suit.effects.ignoreDefSpdefPercent);
  }
  if (ignorePercent > 0) {
    def = Math.max(1, Math.floor(def * (1 - ignorePercent)));
  }

  if (suit?.effects?.ignoreDefSpdefFlat) {
    def = Math.max(0, def - suit.effects.ignoreDefSpdefFlat);
  }
  
  const inherentInvalid=actor.isInherentInvalid || options?.inherentInvalid;
  const rawAtkS = skillStageView({statStages:actor.statStages,isInherentInvalid:inherentInvalid}, skill, isPhys ? 'atk' : 'spatk');
  const rawDefS = skillStageView({ statStages: target.statStages, isInherentInvalid: inherentInvalid }, skill, isPhys ? 'def' : 'spdef', true);

  const actorMarks = side === "p1" ? p1Marks : p2Marks;
  const oppSide = side === "p1" ? "p2" : "p1";
  const targetMarks = oppSide === "p1" ? p1Marks : p2Marks;

  const actorResourceRules=activeResourceQueryRules(actor,actorMarks||[]);
  const targetResourceRules=activeResourceQueryRules(target,targetMarks||[]);

  // 能力視圖規則（潘朵拉）：自身能力下降視為 N 倍同等級提升（攻方看自己的攻擊、防方看自己的防禦）。
  let atkS = ownStageView(actor, rawAtkS);
  let defS = ownStageView(target, rawDefS);
  if (actor.treatOpponentBoostAsDoubleDrop && defS > 0) defS = -2 * defS;
  if (target.treatOpponentBoostAsDoubleDrop && atkS > 0) atkS = -2 * atkS;

  if(actorResourceRules.some(r=>r.selfDownAsUp)&&atkS<0)atkS=Math.abs(atkS);
  if(actorResourceRules.some(r=>r.oppUpAsDown)&&defS>0)defS=-defS;
  if(targetResourceRules.some(r=>r.selfDownAsUp)&&defS<0)defS=Math.abs(defS);
  if(targetResourceRules.some(r=>r.oppUpAsDown)&&atkS>0)atkS=-atkS;
  // 持有者把對手視為至少處於N級全屬性能力下降（例：未暝之夜大於1道）
  const oppFloor=resourceOppStageFloor(actor,actorMarks||[]);
  if(oppFloor>0)defS=Math.min(defS,-oppFloor);

  // 無視對手能力提升（列星安辰、魯斯王、積木「無視能力提升」等）；視為下降優先。
  const stageReg = side === "p1" ? p1RegistryState : p2RegistryState;
  // 2026-10-31：改用共用投影函式，與出手順序／其他屬性共用同一套「視為」規則。
  // ② 將對手能力提升視為同級下降；③ 將自身能力下降視為對手同級下降。
  {
    const v = applyStageViewAs(atkS, defS, {
      oppBoostAsDrop: !!stageReg?.oppBoostAsDropThisAction,
      selfDropAsOppDrop: !!stageReg?.selfDropAsOppDropThisAction,
    });
    atkS = v.atkS; defS = v.defS;
  }
  // 通用：「無視自身能力下降」（寂殺之魄1道等；行動鍵）——自身下降等級歸零。
  if (stageReg?.selfDownAsUpThisAction && atkS < 0) atkS = -atkS;
  if (stageReg?.selfDropIgnoredThisAction && atkS < 0) atkS = 0;
  else if (options?.ignoreOppBuff && defS > 0) defS = 0;
  // 能力提升效果失效（百科名詞積木 boost_invalid_turns）：提升等級不參與能力值計算，下降照常。
  if (options?.actorBoostInvalid && atkS > 0) atkS = 0;
  if (options?.targetBoostInvalid && defS > 0) defS = 0;
  // 資源查詢規則（未暝之夜等）是持有者對「對手」的鎖定，雙向生效且最後套用：
  // 持有者攻擊時鎖對手防禦等級；持有者被攻擊時鎖對手攻擊等級。無視提升＝提升視為0；下限＝至少視為-N。
  if (resourceIgnoresOppUp(actor, actorMarks || []) && defS > 0) defS = 0;
  if (oppFloor > 0) defS = Math.min(defS, -oppFloor);
  if (resourceIgnoresOppUp(target, targetMarks || []) && atkS > 0) atkS = 0;
  { const targetFloor = resourceOppStageFloor(target, targetMarks || []); if (targetFloor > 0) atkS = Math.min(atkS, -targetFloor); }

  // 能力視圖規則（趙雲）：持有者的同項提升等級額外視為對手該項下降（攻方看防方防禦、防方看攻方攻擊）。
  { const d = viewedOppExtraDown(actor, isPhys ? 'def' : 'spdef'); if (d > 0) defS = Math.max(-6, defS - d); }
  { const d = viewedOppExtraDown(target, isPhys ? 'atk' : 'spatk'); if (d > 0) atkS = Math.max(-6, atkS - d); }
  if (atkPanelRatio) atkS = 0; // 「最終」攻擊／特攻＝面板原始值×比例，不再套能力等級
  let dualAttack: number|undefined;
  if(statRegA?.[DUAL_ATTACK_VIEW_KEY]) {
    const effective = (key:'atk'|'spatk') => {
      let stage=ownStageView(actor,skillStageView({statStages:actor.statStages,isInherentInvalid:inherentInvalid},skill,key));
      if(target.treatOpponentBoostAsDoubleDrop && stage>0)stage=-2*stage;
      if(actorResourceRules.some(r=>r.selfDownAsUp)&&stage<0)stage=Math.abs(stage);
      if(targetResourceRules.some(r=>r.oppUpAsDown)&&stage>0)stage=-stage;
      stage=applyStageViewAs(stage,rawDefS,{selfDropAsOppDrop:!!stageReg?.selfDropAsOppDropThisAction}).atkS;
      if(stageReg?.selfDownAsUpThisAction&&stage<0)stage=-stage;
      if(stageReg?.selfDropIgnoredThisAction&&stage<0)stage=0;
      if((options?.actorBoostInvalid||resourceIgnoresOppUp(target,targetMarks||[]))&&stage>0)stage=0;
      const targetFloor=resourceOppStageFloor(target,targetMarks||[]);
      if(targetFloor>0)stage=Math.min(stage,-targetFloor);
      const extraDrop=viewedOppExtraDown(target,key);
      if(extraDrop>0)stage=Math.max(-6,stage-extraDrop);
      const baseStat=actor.calculatedStats[key]*(Number(statRegA?.calcAtkDefMult)>0?Number(statRegA.calcAtkDefMult):1);
      return Math.floor(calculateEffectiveStat(baseStat,stage)*(1+readStatPercent(actor,key)/100));
    };
    dualAttack=readDualAttackFormula(statRegA,actor,options?.actionId,effective('atk'),effective('spatk'));
  }
  const formula = specialDamageFormula(actor, target, skill, (oppSide === 'p1' ? p1Team : p2Team) || [], atkS, dualAttack ?? calculateEffectiveStat(atk, atkS));
  // 公式替換：結果即總傷，不吃暴擊、也不乘連擊（使用者確認 2026-10-11）
  if (formula) return { ...formula, damage: applyFormulaDamageFloor(Math.floor(formula.damage),statRegA,actor,options?.actionId,formula.typeMultiplier!==0), hitCount: Math.max(1, Math.floor(options?.hitCount || 1)), formulaReplaced: true, equipmentMultiplier: 1 };

  // 積木：能力下降視為同級全屬性提升
  if (!atkPanelRatio && (side === "p1" ? p1RegistryState : p2RegistryState)?.blkStageAsBoost) atkS = Math.max(atkS, (side === "p1" ? p1RegistryState : p2RegistryState).blkStageAsBoost);
  const powerRegistry = side === 'p1' ? p1RegistryState : p2RegistryState;
  const powerMultiplier = (powerRegistry?.powerMultiplierThisAction ?? 1) * hpPowerScale(powerRegistry, actor, target, options?.actionId) * traitPowerMultiplier(actor, skill) * (options?.traitPowerMultiplier ?? 1);
  const powerAdd = fixedPowerAdd;
  // 官方公式：[(等級×0.4+2)×威力×攻÷防÷50+2]×本系×克制 → 取整 → ×浮動(217~255)/255 → 取整 → ×暴擊 → 取整 → ×連擊次數。
  // 方括號內為整體不拆分（不先取整）；能力等級換算後的面板值已於 calculateEffectiveStat 取整。
  const levelFactor = (actor.level ?? 100) * 0.4 + 2;
  // 通用：弱點傷害（weakPointDefenseTurns，寫在攻擊方）＝以對手當前雙防值中較低者×比例（預設60%）作為防禦方數值
  let effDef = calculateEffectiveStat(def, defS);
  // 特質「戰士」：始終以弱點傷害計算；對方每 1 點護盾，60% 的比例再降 1%（最低 1%）。
  // 未實裝：原文「每 1% 傷害減少也降 1%」需要在公式前得知對方當次減傷，目前不計。
  const atkMech = getElfAdvancedMechanics(actor);
  if (Number(statRegA?.weakPointDefenseTurns) > 0 || atkMech.alwaysWeaknessDamage) {
    const otherKey = isPhys ? 'spdef' : 'def';
    const otherS = skillStageView({ statStages: target.statStages, isInherentInvalid: inherentInvalid }, skill, otherKey, true);
    const otherEff = calculateEffectiveStat(target.calculatedStats[otherKey], otherS);
    let ratio = Number(statRegA?.weakPointDefenseRatio) > 0 ? Number(statRegA.weakPointDefenseRatio) : 0.6;
    if (atkMech.alwaysWeaknessDamage && atkMech.weaknessShieldReductionPercent) ratio = Math.max(0, ratio - (Number(target.shield) || 0) * atkMech.weaknessShieldReductionPercent / 100);
    effDef = Math.max(1, Math.floor(Math.min(effDef, otherEff) * ratio));
  }
  const atkTraitMult = 1 + readStatPercent(actor, isPhys ? 'atk' : 'spatk') / 100;
  const finalPower=capActionPower((skill.power+powerAdd)*powerMultiplier+gemFlatPower(actor,skill),powerRegistry,actor,options?.actionId);
  const base = ((levelFactor * (dualAttack ?? Math.floor(calculateEffectiveStat(atk, atkS) * atkTraitMult)) * finalPower / Math.max(1, effDef)) / 50 + 2);
  
  const actorReg = side === "p1" ? p1RegistryState : p2RegistryState;
  // 通用：下N次攻擊的屬性克制計算改以指定屬性（attackTypeOverride 自身攻擊屬性／targetTypeOverride 對手屬性；attackTypeOverrideUses 次數）
  const typeOverrideActive = Number(actorReg?.attackTypeOverrideUses) > 0;
  const targetType = actorReg?.targetTypeThisAction || (typeOverrideActive && actorReg?.targetTypeOverride) || target.type;
  const targetReg = side === "p1" ? p2RegistryState : p1RegistryState;
  const atkType = (typeOverrideActive && actorReg?.attackTypeOverride) || skill.type;
  const pinnedType = typeOverrideActive && actorReg?.attackTypeOverride;
  const parts = battleTypeParts(skill.type);
  const hasMarkBestType = (actorMarks || []).some((m: any) => markAppliesToElf(m, actor) && m.effects?.bestElementAdvantage && m.count > 0);
  const atkBestPart = !pinnedType && (atkMech.bestElementAdvantage || Number(targetReg?.incomingBestPartTurns) > 0 || Number(targetReg?.matchupFavorTurns) > 0 || hasMarkBestType);
  const prevOppType = targetReg?.previousActiveElfType
    || (side === 'p1' ? p2Team : p1Team)?.find(e => e.id === targetReg?.previousActiveElfId || e.battleId === targetReg?.previousActiveElfId)?.type;
  const oppParts = options?.bestTargetOppAndPrev
    ? [...new Set([...battleTypeParts(targetType), ...(prevOppType ? battleTypeParts(prevOppType) : [])])]
    : [];

  let typeMult: number;
  if (skill.resolvedTypeMultiplier !== undefined) {
    typeMult = skill.resolvedTypeMultiplier;
  } else if (oppParts.length > 0) {
    const atkCandidates = atkBestPart && parts.length ? [atkType, ...parts] : [atkType];
    const rates = atkCandidates.flatMap(a => oppParts.map(t => skillTypeMultiplier(actorReg, a, t)));
    typeMult = Math.max(...rates);
  } else {
    typeMult = skillTypeMultiplier(actorReg, atkType, targetType);
  }
  const partRate = (part: string) => skillTypeMultiplier(actorReg, part, targetType);
  // 攻方最有利（取最高）：特質「戰士」、受方 incoming_best_part_turns、受方 matchup_favor_turns、5層資源印記 bestElementAdvantage。
  if (oppParts.length === 0 && atkBestPart)
    typeMult = Math.max(typeMult, bestTypeMultiplier(parts, partRate, 'max') ?? typeMult);
  // 受方最有利（取最低）：攻方 matchup_favor_turns（對手造成的技能傷害）。
  if (!pinnedType && Number(actorReg?.matchupFavorTurns) > 0)
    typeMult = Math.min(typeMult, bestTypeMultiplier(parts, partRate, 'min') ?? typeMult);
  if (actorReg?.minimumTypeMultiplierThisAction !== undefined) typeMult = Math.max(typeMult, actorReg.minimumTypeMultiplierThisAction);
  typeMult=statusTypeMultiplier(actor,typeMult);
  if(typeMult>0&&typeMult<1&&gemHas(actor,skill,1716))typeMult=1;
  if(markCapability(actor,'typeAdvantageDisabled',actorMarks)>0||options?.typeAdvantageDisabled)typeMult=Math.min(1,typeMult);
  // 積木：克制倍數取指定屬性中最高者
  // 本系加成 1.5 倍（2026-12-04 使用者規則）：技能屬性的「每一項」都必須屬於自身系別，
  // 才算本系；雙屬性精靈（A.B）用 A／B／A.B 都有加成，用 A.C／B.C／C 都沒有（技能摻入非自身属性）。
  // 與官方「任一相同即加成」不同，此為使用者指定的自訂規則。
  const splitT = battleTypeParts;
  const actorTypes = splitT(actor.type);
  const skillTypes = splitT(skill.type);
  const fullSameType = !!skill.type && skill.type !== "無屬性" && skillTypes.length > 0 && skillTypes.every(t => actorTypes.includes(t));
  const stab = (markCapability(actor,'stabDisabled',actorMarks)>0||options?.stabDisabled)?1:(skill.resolvedForceStab || skill.resolvedNeutralStab&&typeMult===1 || actorReg?.grantStabThisAction || (isStoneThrower(actor) && isSkillStone(skill)) || fullSameType ? 1.5 : 1.0);
  // 浮動取整數 217~255
  const roll = Math.max(217, Math.min(255, Math.round(randomValue * 255)));

  const titleId = side === "p1" ? p1Title : p2Title;
  const title = titleId ? TITLE_CATALOG[titleId] : undefined;
  
  let suitCritBonus = suit?.effects?.critRateBonus || 0;
  if (suit?.effects?.critRateBonusPerStack) {
    const actorRegistryState = side === "p1" ? p1RegistryState : p2RegistryState;
    const stacks = Math.min(
      suit.effects.maxCritRateStacks || Infinity,
      actorRegistryState?.suitCritStacks || 0
    );
    suitCritBonus += stacks * suit.effects.critRateBonusPerStack;
  }

  const critChance = gemHas(actor,skill,543)?1:Math.max(0, Math.min(1, (skill.resolvedBaseCritChance ?? ((actor.critValue ?? 1) / 16)) + suitCritBonus + ((title?.critBonus || 0) / 100) + critChanceBonus(actor, target) + Number(options?.critChanceBonus || 0)));
  const isCrit = isCritOverride !== undefined ? isCritOverride : prdChance(`crit:${side}:${actor.id}`, critChance);
  
  // 套裝／稱號／刻印「傷害提升／減少X%」、寶石「傷害翻倍」不在公式內：由引擎在增傷／減傷層加入（battle/damagePipeline.ts）。
  const equipment = equipmentDamageFactors({ actor, target, skill, side, isCrit, p1Suit, p2Suit, p1Title, p2Title });

  const critResistPercent = battleResistances(target)?.damageResist?.crit || 0;
  // 致命一擊倍率 = 2 ×（1 − 致命抗性）：無抗 2 倍、5% 1.9 倍、滿抗 35% 1.3 倍（只在這裡套用一次）
  const critBonusMultiplier = 2 * (1 - critResistPercent / 100);
  const hitCount = Math.max(1, Math.floor(options?.hitCount || 1));
  let final = Math.floor(base * stab * typeMult);
  final = Math.floor(final * roll / 255);
  if (isCrit) final = Math.floor(final * critBonusMultiplier);
  final = final * hitCount;
  
  let statResetApplied: "def" | "spdef" | null = null;
  if (isCrit) {
    if (isPhys && defS > 0) statResetApplied = "def";
    else if (!isPhys && defS > 0) statResetApplied = "spdef";
  }

  return { 
    damage: applyFormulaDamageFloor(Math.max(0,final),statRegA,actor,options?.actionId,typeMult>0),
    isCrit, 
    typeMultiplier: typeMult,
    hitCount,
    statResetApplied,
    formulaReplaced: false,
    /** 套裝／稱號／刻印／寶石倍率（不含於 damage；供 AI 估算） */
    equipmentMultiplier: equipment.multiplier * (skill.skillStoneDamageMultiplier || 1),
  };
};
