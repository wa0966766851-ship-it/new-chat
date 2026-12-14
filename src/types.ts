import { AbilityDefinition } from './effects/types';
import { KitEntry } from './effects/effectSystem.schema';
import type { EffectExecutionMode } from './effects/effectConnection';

export interface BaseStats {
  hp: number;
  atk: number;
  def: number;
  spatk: number;
  spdef: number;
  speed: number;
}

export interface SoulMark {
  observeStateChanges?:boolean;
  descriptionPolicy?: 'verbatim';
  displayHints?: string[];
  effectMode?: EffectExecutionMode;
  kit?: KitEntry[];
  name: string;
  description: string;
  effectType: 'paralyze_chance' | 'burn_chance' | 'heal_on_turn_end' | 'damage_boost' | 'shield' | 'status_immune' | 'speed_boost' | 'custom' | 'none';
  effectValue: number; // e.g. percent or chance
  badgeChar?: string; // Single character representing the soul mark, e.g. "濁"
  wuxu_trait?: boolean;
  trait_wuwo?: boolean;
  trait_warrior?: boolean;
  trait_wuxu_apostle?: boolean;
  trait_stone_thrower?: boolean;
  customCode?: string; // Custom real battle execution code
  ignorePpLimit?: boolean; // 是否可在技能 PP 為 0 時選擇；扣費／回復規則另行處理
}

export interface SkillBadge {
  id?: string;
  text: string;
  description?: string;
  /** 2026-12-04：印記圖片（圓形外框）。有圖時優先顯示圖片，text 作為 alt／無圖時的文字徽記。 */
  icon?: string;
  color?: string; // CSS color or Tailwind class e.g. "text-cyan-300"
  bg?: string;    // e.g. "bg-cyan-950/80"
  border?: string;// e.g. "border-cyan-500/50"
  animate?: string; // e.g. "animate-pulse"
  polarity?: 'positive' | 'negative'; // 效果面板色調（缺省：激活→正面、未激活→中性）
}

export interface Skill {
  ppRecoveryLockedUntilSwitch?:boolean;
  /** 此攜帶技能PP恰為0時，持有者選招不受PP限制；不等於免除消耗。 */
  zeroPpGrantsUnrestricted?:boolean;
  /** 原文行號（從1起）的呈現分類；不改寫描述，也不參與戰鬥判定。 */
  descriptionRoleRanges?: {startLine:number;endLine:number;role:'innate'|'attached'|'carried'}[];
  battleAttachment?: {id:string;active:boolean;ppFree?:boolean;ppUnrestricted?:boolean;previousBadge?:SkillBadge};
  /** 逐字保留使用者提供的描述；分類與數值另以結構化欄位呈現。 */
  descriptionPolicy?: 'verbatim';
  displayHints?: string[];
  effectMode?: EffectExecutionMode;
  /** 僅本次選擇快照使用，不覆寫背包技能。 */
  battleSlot?: number;
  /** 固有積木產生的本次公式視圖，不回寫背包能力或技能。 */
  resolvedCombatStats?: {attack:number;defense:number};
  resolvedTypeMultiplier?:number;
  resolvedAttackStats?: ('atk'|'spatk')[];
  resolvedForceStab?: boolean;
  resolvedNeutralStab?: boolean;
  /** 固有積木解析的基礎致命率；不覆蓋必定致命或額外加成。 */
  resolvedBaseCritChance?: number;
  name: string;
  type: string; // e.g. "電", "火", "草", "水", "無屬性"
  category: '物理' | '特殊' | '屬性';
  power: number;
  pp: number;
  currentPp?: number;
  maxPp?: number;
  ppUnlimited?: boolean; // 原廠 PP 0/0：選招不受PP限制、使用不消耗PP
  charge?: number; // 充能 (馬爾修斯專屬機制)
  accuracy?: number; // 命中率 (0-100), default 100
  isSureHit?: boolean; // 是否必中
  description: string;
  priority?: number; // 先制, default 0
  effectType: 'none' | 'stat_up' | 'stat_down' | 'heal' | 'status_inflict' | 'damage_multiplier' | 'absorb' | 'mercy' | 'special' | 'dispel' | 'buff' | string;
  effectDetail: string; // e.g. "atk+1", "def-1", "heal:30%", "paralyze:30", "double_damage:10"
  isFifthSkill?: boolean; // 是否為第五技能（專屬替換池）
  sealedUntilUnseal?: boolean; // 解封：初始不可選，需 unseal_skill 解除（本場有效）
  isAbolished?: boolean; // 是否已廢除（直到戰鬥結束時無法再次選擇使用，視為失去該技能）
  
  // Dynamic Special Marks & Badges Display Slot (印記/特殊標記動態顯示區，無標記時不顯示)
  specialBadge?: SkillBadge;
  specialMarks?: SkillBadge[];
  
  // Skill Stone properties (技能石)
  isSkillStone?: boolean; // 是否為技能石技能
  skillStoneRuleset?: 'standard' | 'project'; // SeerAPI 原版／專案 TXT
  skillStoneOriginalGrade?: 'D' | 'C' | 'B' | 'A' | 'S' | 'SS';
  skillStoneDamageMultiplier?: number; // 本次轉化效果，不回寫原技能
  skillStoneGrade?: 'D' | 'C' | 'B' | 'A' | 'S' | 'SS'; // 技能石等級
  isPerfectSkillStone?: boolean; // 是否為完美技能石
  skillStoneEffect?: string; // 完美技能石特效代碼

  // Effect Classification (A, B, C)
  isCarrying?: boolean; // A: Carrying effect (starts with battle, doesn't respond to additional effect invalidation)
  isInherent?: boolean; // B: Inherent effect (命中前生效, ignores additional effect invalidation, but responds to inherent invalidation)
  // Additional effects (C) are standard:命中後/使用成功後生效
  skillRune?: string; // 附加在該技能欄位上的符文 ('ᛈ', 'ᛁ', 'ᚦᚺ', 'ᚾ', 'ᛃ', 'ᚨ', 'ᛉ', 'ᚱᚷ', 'ᛇ', 'ᛖ')
  isRuneActive?: boolean; // 符文是否處於「激活狀態」（選擇技能階段點擊激活）
  kit?: KitEntry[]; // 模組化效果 Kit (自訂技能 / 詞條式技能效果)
  isPpPenalized?: boolean; // 是否因符文致死處罰導致最大PP上限歸0
  // PP 彈性極限與特權配置 (預備效果庫，支持超出/低於常規PP上限與下限)
  ppMaxOffset?: number; // PP 上限偏移值 (正數表示可高於原始上限X點，負數表示低於上限Y點)
  ppMinOffset?: number; // PP 下限偏移值 (例如 -5 表示允許PP透支至 -5，低於常規0點下限)
  statChanges?: StatChange[];
  statusEffects?: StatusEffect[];
  customCode?: string; // Custom real battle execution code
  templateId?: string; // 模板引擎效果編號
  templateArgs?: any[]; // 模板引擎參數
}

export type StatusCategory = 
  | 'CONTROL' 
  | 'WEAKENING' 
  | 'RESTRICTIVE' 
  | 'EVOLUTIONARY' 
  | 'AUXILIARY' 
  | 'STRENGTHENING' 
  | 'MARK' 
  | 'INDICIA' 
  | 'NONE' 
  | string;

/** Timer.source：與效果顯示（EffectOrigin.kind）使用同一組種類；'mechanic' 為舊稱，顯示時視同系統機制。 */
export type EffectSource = 'skill' | 'soulmark' | 'mechanic' | 'item' | 'trait' | 'extra' | 'system';

/**
 * 效果來源紀錄（顯示與稽核用，不參與結算）。由 contextBuilders 的 addTimerTo／setMark 集中填入；舊存檔沒有此欄位。
 * sourceBattleId＝施加者（取得效果時為持有者本人）；defName＝效果定義所屬精靈（取得效果時為被複製者）。
 */
export interface EffectOrigin {
  kind: 'skill' | 'soulmark' | 'trait' | 'item' | 'extra' | 'system';
  sourceSide: 'p1' | 'p2';
  sourceBattleId: string;
  sourceName: string;
  skillName?: string;
  defName?: string;
}

export type TimerUnit = 'round' | 'use' | 'permanent';
export type EffectCategory = 'turn_effect' | 'other';
export type TickPoint = 'round_end' | 'action_end' | 'on_use';

export type EffectSubCategory = "FIXED" | "PERCENT" | "HP_BASED" | string;

export interface BattleEffect {
  id: string; // Internal ID for logic
  /** 回合之間（死亡換人）附加：下回合開始補扣一次，視同上一回合已附加。 */
  catchUpTick?: boolean;
  name: string; // Display name
  duration?: number; // For compatibility with legacy code
  unit?: TimerUnit; // 計數單位: 回合, 次數, 永久
  category?: EffectCategory | EffectSubCategory | string; // 是否為「回合類效果」
  remaining?: number; // 剩餘計數
  tickAt?: TickPoint; // 觸發跳錶點
  isClearable?: boolean; // Tag for "Turn-based effects" (legacy skills)
  isLateMover?: boolean;
  source?: string; // e.g. "skill", "soulmark", etc.
  type?: "buff" | "debuff" | "control" | "shield" | "mark" | string;
  value?: number | string | any; // Optional numeric or complex value
  stacks?: number;
  maxStacks?: number;
  description?: string;
  metadata?: any; // Additional data
  isTurnBased?: boolean;
  isPositive?: boolean;
  binding?: "SELF" | "OPPONENT" | string;
  statusCategory?: string;
  statChanges?: any[];
  /** 轉化產生的異常帶明確回合數：同名合併時以此為準，不再相加（2026-10-28）。 */
  durationFixed?: boolean;
}

export interface StatusEffect {
  name: string;
  duration: number;
  category: StatusCategory;
}

export interface BattleStatusEffect {
  name: string;
  categories: StatusCategory[];
  description: string;
}

export interface Inscription {
  id?: string;
  name: string;
  stats: BaseStats; // { hp, atk, def, spatk, spdef, speed }
  description?: string;
  gem?:{id:string;skillName:string};
  skinId?:string;
  skinIcon?:string;
}

export interface DecompositionReport {
  decomposedTags: string[];
  referencedEffects: { name: string; source: string; syntax: string }[];
  newCatalogedEffects: { name: string; syntax: string; reason: string }[];
  templateSummary: string;
}

export type StatType = 'atk' | 'def' | 'spatk' | 'spdef' | 'speed' | 'accuracy';

export interface StatChange {
  stat: StatType | 'all';
  value: number;
}

export interface Elf {
    /** 預選的額外技能傷害目標；離場清除，傷害結算時再讀取目標當前狀態。 */
    preparedExtraAttack?: { side: 'p1' | 'p2'; ids: string[] };
  combatPhases?:Record<string,{phase:string;until?:number;statsMultiplier:number}|undefined>;
  /** 內建效果版本指紋；只供讀檔升級，戰鬥不依此執行。 */
  builtinEffectBindings?: { schemaVersion: 1; elfId: string; definitions: Record<string, string> };
  /** 開局背包另一區相同位數的快照；不把待命精靈加入勝敗判定隊伍。 */
  initialCounterpart?: Elf;
  /** 開局背包資料（出戰／待命兩區各自的原始位數）。待命快照在所有出戰精靈間共享同一份參考，
   *  不受換人、召喚、死亡、消逝後的動態隊伍重排影響；詳見 battle/bagTargets.ts。 */
  initialBagGroup?: 'active' | 'standby';
  initialBagSlot?: number;
  initialBench?: Elf[];
  /** 同一持有者重複取得效果時，隔離上一次幻化的私有計數。 */
  illusionGeneration?: number;
  /** 幻化保持戰鬥身分與自身技能欄位；外觀／同槽轉化與原始快照分開。 */
  illusion?: {
    source: string;
    target: Elf;
    original: Pick<Elf, 'calculatedStats' | 'maxHp' | 'trait' | 'alienTraits' | 'isAlienElf' | 'category'>;
    ppBonus: number;
    effectKey?: string;
    /** 取得效果的私有寫入；解除只回復仍由該來源持有的值。 */
    registryWrites?: Record<string, { before: any; value: any }>;
    /** 自身能力與借用能力分層；解除不可從已重算的面板盲扣。 */
    restoration?: { ownStats: BaseStats; ownMaxHp: number; projectedStats: BaseStats; projectedMaxHp: number };
  };
  id: string; // unique identifier (especially for customized/saved elves)
  name: string;
  type: string;
  originalType?: string;
  /** 屬性被剝離（顯示為無屬性）；下場時恢復 originalType。 */
  typePeeled?: boolean;
  /** 屬性被效果暫時改變（例如變為暗影系），直到下場；下場時恢復 originalType。 */
  typeChangedUntilSwitch?: boolean;
  /** 属性在本場戰鬥永久鎖定（不可被剝離／變化、下場亦不還原）；暴亂·格勞瑞 6 層狂怒之雷。 */
  typeLockedForBattle?: boolean;
  /** 本場技能系別永久鎖定；不因換人或技能轉化解除。 */
  skillTypeLockedForBattle?: string;
  /** 戰鬥中記錄的歷史屬性，下場保留；每場由新戰鬥個體重建。 */
  typeHistory?: string[];
  level: number;
  /** Training is resource-free; default 100, all elves may be set to 1–120. */
  growthType?: number;
  startingHp?: {mode:'percent'|'absolute';value:number};
  baseStats: BaseStats;
  ivs?: BaseStats; // individual values (0-31), if undefined we assume 31
  evs?: BaseStats; // effort values (0-255), if undefined we assume 255 for main, 0 for others
  natureModifiers?: { [key in keyof BaseStats]?: number }; // nature multipliers (0.9, 1.0, 1.1)
  inscriptions?: Inscription[]; // 3顆刻印孔
  calculatedStats: BaseStats; // derived from baseStats, iv, ev, level, and nature
  openingSpAtk?: number; // 戰鬥開始時的基礎面板特攻值快照
  openingSpDef?: number; // 戰鬥開始時的基礎面板特防值快照
  currentHp: number; // active HP during battle
  /** Exploration retains actual HP/PP between fights; false on a freshly recruited member. */
  explorationVitals?:boolean;
  path?: string; // image path or name
  groupIds?: string[]; // 未設定時讀取有來源的預設歸屬；空陣列可覆寫預設。
  groupTags?: import('./data/elfGroups').ElfGroupDefinition[];
  skinId?: string; // 純外觀皮膚；與自訂圖片及戰鬥定義分開保存
  seerId?: number | string; // 賽爾號官方寵物ID（頭像/全身圖對應；未填則依名稱自動比對）
  description?: string; // text description that can be adjusted
  rawPrompt?: string; // 原始文本 (不經結構化拆解的真實用戶輸入文本)
  maxHp: number; // maximum HP in battle
  soulMark: SoulMark;
  trait?: SoulMark;
  abilities?: AbilityDefinition[]; // New abilities system
  skills: Skill[];
  unsealedSkills?: string[]; // 本場已解封的技能名稱（unseal_skill）
  skillPool?: Skill[]; // 該精靈所擁有的完整技能庫/技能池（包含所有可替換技能）
  sharedSkillPoolFrom?: string[]; // 技能庫另含這些精靈 id 的技能（defaultElves 載入時以複本合併）
  height?: number; // 精靈身高
  weight?: number; // 精靈體重
  gender?: string; // 性別 (預設 無性別)
  specialModeRating?: string; // 特殊模式評級 (預設 未評級)
  isCustom?: boolean; // flag to identify if created by user
  battleId?: string; // 戰鬥唯一識別碼
  battleRating?: number; // 戰鬥評分
  resistanceHighestOnly?: boolean; // 戰鬥抗性規則：唯一最高項100%，其餘0%；不覆寫配置
  resistances?: ElfResistances; // 傷害抗性與異常抗性配置
  critValue?: number; // 每 1 點代表 1/16 的暴擊率，預設為 1 (6.25%)
  decompositionReport?: DecompositionReport; // AI效果解構與庫存引用分析報告
  
  // Battle state tracking (added dynamically during battle)
  statStages?: {
    atk: number; // range -6 to +6
    def: number;
    spatk: number;
    spdef: number;
    speed: number;
    accuracy: number;
  };
  isVanished?: boolean; // Flag to identify if the elf has vanished
  isExtra?: boolean; // 效果額外加入的精靈；不是待命背包、BP 候選或正常隊友（不計入存活勝負判定）
  extraKind?: string; // 額外精靈種類 id（字母開頭 x_*，見 docs/rules/額外精靈id標準.md）
  summonerId?: string; // 額外精靈的召喚者 battleId（陣亡召喚者的延後效果由存活的額外精靈代為執行）
  badge?: string; // 精靈徽章圖示或標籤 (例如: ✨, 🦑, 👻)
  hasDiedTriggered?: boolean; // Flag for Brinkk revival
  battleStatus?: string; // e.g. 'normal', 'paralyzed', 'burned', 'disarmed', 'decayed', 'hypothermia', 'sluggish', etc.
  battleStatusDuration?: number; // duration of state in turns
  battleStatuses?: Record<string, number>; // ID to remaining turns mapping for multi-status support
  effects?: BattleEffect[];
  marks?: import('./battle/marks').Mark[];
  soulDirgeStacks?: number; // 魂殤 stacks (0-4)
  demonShackles?: number; // 魔軀枷鎖 stacks (0-5)，綁定在精靈個體身上，下場後保留
  shield?: number; // active shield points (抵擋攻擊傷害)
  barrier?: number; // active barrier points (抵擋固定/百分比傷害)
  kit?: KitEntry[]; // 模組化效果 Kit (自訂精靈 / 詞條式魂印與技能)
  
  // Alien Elves (異能精靈) & Traits (特質)
  category?: string; // e.g. "異能精靈"
  isAlienElf?: boolean; // 類型：是否為異能精靈 (或由特質「戰士」賦予)
  alienTraits?: {
    gen2Trait?: { name: string; description: string; mechanics?: Record<string, any>; kit?: KitEntry[]; effectMode?: EffectExecutionMode }; // 二代特質
    exclusiveTrait?: { name: string; description: string; mechanics?: Record<string, any>; kit?: KitEntry[]; effectMode?: EffectExecutionMode }; // 專屬特質
    /** 同一精靈擁有複數專屬特質時使用；舊資料仍可沿用 exclusiveTrait。 */
    exclusiveTraits?: Array<{ name: string; description: string; mechanics?: Record<string, any>; kit?: KitEntry[]; effectMode?: EffectExecutionMode }>;
    alienTrait?: { name: string; description: string; kit?: KitEntry[]; effectMode?: EffectExecutionMode }; // 通用特質（異能），不是通用特性
    generalTrait?: { name: string; description: string; kit?: KitEntry[]; effectMode?: EffectExecutionMode }; // 歷史欄位名：實際為通用特性，與 Elf.trait 同類
  };
  isConcealed?: boolean; // 隱匿：印記狀態 (立繪黑影，技能顯示為未知技能)
  trait_stone_thrower?: boolean; // 投石者特質
  tempMaxHpBoost?: number; // 臨時體力上限增量 (下場後消失)
  
  // Invalidation & Immunity Flags
  isInherentInvalid?: boolean; // 技能固有效果失效 (B effects disabled)
  isAdditionalInvalid?: boolean; // 技能附加效果失效 (C effects disabled)
  isSkillInvalid?: boolean; // 技能無效 (Attack skills negated)
  isAttackImmune?: boolean; // 攻擊免疫 (Immune to attack effects, bypassable by "Ignore Immunity")
  statusImmuneTurns?: number; // 異常抵抗回合數 (Immunity to status abnormalities)
  heldDeathFloorRatio?:number; // 即時道具持有規則；離場或用完由共用生命週期解除
  cannotUseAttrSkillsTurns?: number; // 屬性技能無效回合數
  cannotUseAttackSkillsTurns?: number; // 攻擊技能無效回合數
  /** 舊欄位：藥劑反噬回合（新施加一律用計時器 payload.potionBacklash，見 battle/actionRestrictions.ts）。 */
  potionBacklashTurns?: number;
  cannotActThisTurn?: boolean; // 當回合無法行動
  
  // Opeia (蟲后·奧佩婭) & Custom Tracking Properties
  opeiaTempStatBonus?: number; // 臨時能力值加成 (n*10%)
  opeiaComboCount?: number; // 前 n 次攻擊技能連擊次數+1
  opeiaEnemyDmgReduction?: number; // 敵方攻擊威力降低比例
  opeiaIgnoreImmunities?: boolean; // 無視對手攻擊免疫/抵擋/轉化/傷害限制
  nextPropSkillAdditionalInvalid?: boolean; // 下次屬性技能附加效果失效
  nextAtkSkillAdditionalInvalid?: boolean; // 下次攻擊技能附加效果失效
  opeiaDmgReduction99Turns?: number; // 2回合內非真實傷害降低99%
  treatAsBugTurns?: number; // 將對手視為蟲系回合數
  opeiaDrainStatsTurns?: number; // 3回合內每回合吸取3項能力值-1
  cannotSwitchTurns?: number; // 無法主動切換精靈回合數
  enemyVulnerableTurns?: number; // 受到傷害提升150%回合數
  bonusPriorityTurns?: number; // 先制提升回合數
  nextSkillInvalid?: boolean; // 下次技能無效
  opeiaDrainHpTurns?: number; // 5回合內吸取最大體力1/3
  opeiaFixedDmgTurns?: number; // 4回合內附加300固定傷害
  opeiaEnterCount?: number; // 登場次數
  boundTrueDamageTurns?: number; // 綁定真實傷害回合數
  noHealTurns?: number; // 體力恢復量下降100%
  
  // Odin (眾神之父·奧丁) & Rune System Tracking Properties
  hasTyrRune?: boolean; // 是否持有ᛏ符文（登場或順延附加，提升所有能力值20%，且出戰時發起決鬥）
  hasNydDebuff?: boolean; // 是否已被 ᚾ 符文扣減20%能力值
  odinTurnsInBattle?: number; // 當前在場回合數紀錄
  odinIgnoreImmunityNext?: boolean; // 無視對手免疫攻擊效果成功，下次攻擊無視免疫
  odinImmuneNextAttack?: boolean; // 免疫下次受到的攻擊
  odinDrainHp5Turns?: number; // 5回合內使用技能吸取對手最大體力1/3
  odinDmgBoost3Turns?: number; // 3回合內造成技能傷害提升100%
  odinNoSwitch2Turns?: number; // 2回合內對手無法主動切換
  odinNext2TurnsPriority2?: number; // 下2回合先制+2
  odinNextKillTransferRunes?: boolean; // 下次擊敗對手時同步符文激活狀態
  odinNextDeathTransferRunes?: boolean; // 下次被擊敗時附加激活符文
  // Delu (魔獅迪露) Custom Tracking Properties
  priorityBoostTurns?: number;
  priorityBoostAmount?: number;
  drainHpSkillTurns?: number;
  drainHpSkillAmount?: number;
  // PP 彈性極限與特權配置 (精靈全域附加效果/異常狀態影響)
  globalPpMaxOffset?: number; // 精靈全體技能 PP 上限偏移值 (X/Y 正負數字)
  globalPpMinOffset?: number; // 精靈全體技能 PP 下限偏移值 (例如允許透支/負數PP)
  faithTarget?: string; // 狂信信仰綁定對象
  poemStacks?: number; // 詩章層數 (次元龍機制)
  // Destiny Wheel (命運之輪模式) 特效與評級欄位
  destinyRank?: 'S' | 'A' | 'B' | 'C';
  interceptorEffect?: {
    id: string;
    name: string;
    description: string;
    type: 'on_enter' | 'on_death';
    triggerLog: string;
  };
  interceptorTriggered?: boolean;
  guildBonuses?: BaseStats; // 戰隊加成 (HP:+30, Atk/Def/Spatk/Spdef:+15, Speed:+10)
  hasAnnualBonus?: boolean; // 年費加成 (全能力+10)
  turnDamageStats?: {
    skill: number;
    fixed: number;
    percent: number;
    trueDmg: number;
    heal: number;
    startHp: number;
  };
  // 六界神王 (Six Realms God King) properties
  entryHp?: number;
  entrySkillsPp?: number[];
  learnedSecrets?: string[];
  skillsUsedThisGame?: string[];
  lastFatalDamageTaken?: number;
  damageTakenThisTurn?: number;
  liujieImmuneStatusThisTurn?: boolean;
  liujieAtkDmgBoostThisTurn?: boolean;
  liujieArts?: string[];
  critNextTurn?: boolean;
  liujieLimit400NextTurn?: boolean;
  liujieTimeNextTurnPriority?: number;
  liujieNextTurnPriority?: number;
  // Beliant (蓓麗安特) properties
  starGovernanceStatus?: string; // 星執：記錄的異常抗性最高項
  starGovernorEnergy?: number; // 星執者能量
  isStarGovernorActive?: boolean; // 是否處於星執者狀態
  // Destiny Wheel C-rank additions
  darkScarTurns?: number; // 黯痕印記剩餘回合 (悲歌.索比拉特)
  darkScarDurationBonus?: number; // 黯痕額外加成回合
  tookDamageThisTurn?: boolean; // 當回合是否受到傷害
  fatalHold?: { round: number; hp: number }; // 致死保留窗口：該回合內每次致死傷害皆保留 hp（battle/fatalHold.ts）
  fatalResistSeal?: 'armed' | 'pending' | 'spent'; // 下次致死保留觸發後本場不再觸發（seal_fatal_resist）
  guardianMarkValue?: number; // 守護印記減傷值 (帝皇之盾)
  guardianMarkTurns?: number; // 守護印記剩餘回合
  bajieMaxHpReductionTurns?: number; // 八戒上限削減剩餘回合
  pitesalaluoFatalSurviveUsed?: boolean; // 皮特薩拉羅名刀是否已觸發
  deathImmunity?: { guardTurns: number; deathImmuneTurns: number; fixedPercentCap?: number; preserveOffField?: boolean };
  /** 非正體力存活規則（六刃鎖0、雷伊神降負體力）；存放於精靈本體，換場後保留。 */
  survivalRule?: import('./battle/survivalRules').NonPositiveSurvivalRule;
  /** body 圖的呈現方式；scene 會保留整張場景圖並柔化矩形邊緣。 */
  artPresentation?: 'sprite' | 'scene';
  /** 規則型特質：用資料欄位接入通用引擎，避免以名稱硬編碼。 */
  suppressAbnormalSideEffectsWhenParalyzed?: boolean;
  ppLimitIgnoredWhenParalyzedTurns?: number;
  useAtkSpAtkSumForAttacks?: boolean;
  treatOpponentBoostAsDoubleDrop?: boolean;
  ownTurnEffectsUnclearable?: boolean;
  collapseOpponentTurnEffectsToOne?: boolean;
  paralyzeBothOnOwnStatChangeTurns?: number;
}

export interface BattleItem {
  id: string;
  name: string;
  description: string;
  type: 'hp' | 'pp' | 'hybrid' | 'special';
  value?: number;
  ppValue?: number;
  effect?: 'clear_status' | 'clear_debuff' | 'set_illusion_target';
  /** 恢復最大體力的百分比（例：10＝10%）；與 value 可並存。 */
  hpPercent?: number;
  /** 每個技能恢復「該技能 PP 上限」的百分比（例：20＝20%，至少 1 點）。 */
  ppPercent?: number;
  /** 解除指定異常（只解除這些）；未填且 effect='clear_status' 時為解除全部異常。 */
  cureStatuses?: string[];
  /** 攻擊型藥劑：對對手在場精靈造成藥劑反噬傷害（固定值）。 */
  oppDamage?: number;
  /** 攻擊型藥劑：對對手在場精靈造成其最大體力百分比的藥劑反噬傷害。 */
  oppDamagePercent?: number;
  /** 攻擊型藥劑：扣除對手在場精靈每個技能的 PP 值。 */
  oppPpDrain?: number;
  /** 攻擊型藥劑：令對手在場精靈進入異常（turns 預設 3）。 */
  inflictStatuses?: { name: string; turns?: number }[];
  /** 攻擊型藥劑：令對手（全隊）進入藥劑反噬 N 回合。 */
  oppPotionBacklash?: number;
  /** 攻擊型藥劑：令對手（全隊）無法使用藥劑 N 回合。 */
  oppItemLock?: number;
  /** 攻擊型藥劑：令對手在場精靈無法主動切換 N 回合。 */
  oppSwitchLock?: number;
  /** 強化型藥劑：為自身在場精靈附加附屬狀態（turns 預設 3）。藥劑反噬時改為解除自身這些狀態。 */
  selfStatuses?: { name: string; turns?: number }[];
  /**
   * 持續恢復藥劑：之後 N 回合每回合結束時恢復。targets：active＝在場、bench＝不在場（背包待命）、extra＝額外精靈。
   * 使用當下處於藥劑反噬則整段反轉（每回合改為藥劑反噬傷害／扣除 PP）。
   */
  regen?: { turns: number; hp?: number; hpPercent?: number; pp?: number; ppPercent?: number; targets: ('active' | 'bench' | 'extra')[] };
  /** 道具分類（未填依效果推斷）。 */
  category?: 'hp' | 'pp' | 'cleanse' | 'hybrid' | 'regen' | 'offense' | 'inflict' | 'buff' | 'special';
  /** 每場戰鬥預設攜帶量（未填依 type）。 */
  stock?: number;
  /** 不在預設藥劑庫存內，只能由效果（稱號、魂印…）放入；庫存為 0 時不顯示。 */
  grantOnly?: boolean;
  /** 只作顯示／持有效果的特殊道具，無法被選擇使用。 */
  unusable?: boolean;
  /** 效果放入時的持有上限；不改變普通藥劑的預設攜帶量。 */
  holdLimit?: number;
  /** 同組不同形態共用的總持有上限；不以各形態上限相加。 */
  inventoryGroup?: { id: string; limit: number };
  /** 真正持有期間，每次使用藥劑都套用既有藥劑反噬規則。 */
  potionBacklashWhileHeld?: boolean;
  /** 持有期間每次藥劑反噬：對方指定精靈（存活，場上場下皆可）恢復反噬體力／PP 的倍率。 */
  backlashRestore?: { elfId: string; ratio: number };
  /** 持有期間即時查詢的通用規則；不複製成永久魂印或依來源名稱判斷。 */
  heldModifiers?: {
    maxHpIncreaseDisabled?:boolean;
    deathFloorRatio?:number;
    incomingIncrease?:number;
    incomingSpecialSkillIncrease?:number;
    reductionDisabled?:boolean;
    incomingLimitDisabled?:boolean;
    selectedSpecialSkillMultiplier?:number;
    recovery?:{reduction:number;abnormalMultiplier:number;opponentTrueRatio:number};
  };
  /** 特殊道具使用效果仍由同一套可編輯積木執行；反噬分支需明確定義。 */
  useKit?: { normal: KitEntry[]; backlash: KitEntry[] };
  /** 道具仍在正式庫存時執行的生命週期積木，不依賴召喚者存活或在場。 */
  heldKit?: KitEntry[];
  /** 實際持有期間，指定異常在回合末不扣期限；不阻止受擊解除等其他規則。 */
  retainStatusDuration?: string[];
  /** 使用前需先選一隻精靈：bag_elf＝雙方背包（出戰＋待命）內未消逝的任一隻。 */
  pickTarget?: 'bag_elf';
  initiallyLocked?: boolean;
  /** Store the selected allied battle member for a later revival rule. */
  revivalTargetKey?: string;
  /** 使用時由 UI 帶入的所選精靈（side + battleId）；不屬於目錄定義。 */
  picked?: { side: 'p1' | 'p2'; battleId: string };
}

export interface BattleLog {
  turn: number;
  text: string;
  type: 'info' | 'player1' | 'player2' | 'damage' | 'heal' | 'effect' | 'status' | 'debuff' | 'defeat';
  sourceCode?: string;
}

export type BattleMode = 'PVP' | 'PVE'; // Real vs Real vs Real vs AI

export interface ResistanceSlot {
  id: string; // 'c1' | 'c2' | 'c3' | 'w1' | 'w2' | 'w3'
  category: 'control' | 'weakening';
  status: string; // 選擇的異常名稱
  rate: number; // 基礎觸發機率 (0% - 50%，加上全免 5% 最高可達 55%)
}

export interface ElfResistances {
  damageResist: {
    crit: number; // 致命一擊傷害抗性 (0% - 35%，預設 35%)
    fixed: number; // 固定傷害抗性 (0% - 35%，預設 35%)
    percent: number; // 百分比傷害抗性 (0% - 35%，預設 35%)
  };
  statusResist: {
    allImmune: boolean; // 5% 全免抗性開關 (預設 true)
    selectedStatuses: string[]; // 自選異常種類 (最多 6 種異常)
    slots?: ResistanceSlot[]; // 6個獨立卡片/插槽配置 (3個控制類，3個弱化類)
  };
}

export interface GameState {
  view: 'start' | 'custom' | 'battle';
  battleMode: BattleMode;
  p1Elf: Elf | null;
  p2Elf: Elf | null;
}
