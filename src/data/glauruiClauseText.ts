import {GLAURUI_SOURCE} from './glauruiSource';

/**
 * 3994 暴亂·格勞瑞：Kit 詞條文字的唯一來源。
 *
 * 使用者要求（2026-12-11）：多次移交時「翻譯式改寫」會讓詞條意思漂移，甚至整句消失；
 * 因此 Kit 的 raw／customText **不得手寫**，只能從 docs/sources/3994-glaurui.txt 切出。
 * - `L(a,b)`：原文第 a–b 行（1 起算）原樣取出，含 `>` 階層記號。
 * - `at(片段)`：直接引用原文中的一段字（載入時就斷言存在，避免片段被改掉還默默通過）。
 * - `needles`：外部稽核用；每一筆都要能在原文找到。
 *
 * 行號與片段都有測試釘住（tests/glauruiCompletion.semantic.test.ts）；原文若真被更正，
 * 測試會失敗，必須同時更新本檔——不會出現「程式改了、文字沒改」的靜默漂移。
 */
const LINES = GLAURUI_SOURCE.split('\n');
const EXPECTED_LINES = 177;
function L(from: number, to: number): string {
  if (LINES.length !== EXPECTED_LINES) throw new Error(`3994 原文應為 ${EXPECTED_LINES} 行，實為 ${LINES.length}；請先確認 docs/sources/3994-glaurui.txt`);
  if (!(from >= 1 && to >= from && to <= LINES.length)) throw new Error(`3994 原文切片超出範圍：${from}-${to}`);
  return LINES.slice(from - 1, to).join('\n');
}
function at(fragment: string): string {
  if (!GLAURUI_SOURCE.includes(fragment)) throw new Error(`3994 原文缺少片段：${fragment}`);
  return fragment;
}

/** 魂印「暴」 */
export const GL_SOUL_TEXT = {
  /** 19–21 場上任一方登場時 */
  entrance: L(19, 21),
  /** 23–25 回合開始時（麻痺 gate＋解除異常） */
  roundStart: L(23, 25),
  /** 27–29 體力增傷 2% */
  damageBoost: L(27, 29),
  /** 30–31 先手／致命時階乘倍率 */
  factor: L(30, 31),
  factorFirst: at('當回合自身為先手方'),
  factorCrit: at('自身當回合攻擊技能打出致命一擊'),
  /** 34–39 吸取 */
  drain: L(34, 39),
  drainBase: L(35, 35),
  drainDouble: L(38, 39),
  /** 43–58 狂怒之雷整段（印記說明用） */
  furyFull: L(45, 58),
  /** 45–50 剝離（電／戰鬥兩支） */
  peel: L(45, 50),
  peelThunder: [at('剝離自身該技能的戰鬥系以使當次攻擊必定打出致命一擊'), at('剝離自身該技能的戰鬥系令自身計算攻擊傷害前附加3回合狂暴')].join('\n'),
  peelFight: [at('剝離自身該技能的電系以使當次攻擊必定打出致命一擊'), at('剝離自身該技能的電系令自身計算攻擊傷害前附加3回合雷解')].join('\n'),
  /** 52–54 造成傷害後消耗並附加 */
  consume: L(52, 54),
  consumeLine: at('消耗1層狂怒之雷為對手附加1層鳴鑾之罰'),
  /** 55–56 未造成傷害則獲得 2 層 */
  gain: L(55, 56),
  gainLine: at('攻擊後自身獲得2層狂怒之雷'),
  /** 58 六層（本體與技能系別永久電系、不可剝離、不需消耗） */
  sixLayer: L(58, 58),
  sixLayerType: at('達到6層時直到本場戰鬥結束自身與自身技能系別永久保持變為電系'),
  sixLayerAll: at('狂怒之雷不再需要被消耗與剝離電系變為戰鬥系即可觸發所有效果'),
  sixLayerNoCost: at('狂怒之雷不再需要被消耗'),
  /** 63–66 鳴鑾之罰：致命觸發百分比傷害 */
  punishDamaged: L(63, 66),
  /** 68–72 鳴鑾之罰：致死後兩回合 */
  punishFatal: L(68, 72),
  /** 108 七倍重算 */
  seven: L(108, 108),
  sevenLine: at('下次攻擊技能未造成攻擊傷害時以7倍威力重新計算傷害'),
  /** 171–175 逐層觸發 */
  perLayer: L(171, 175),
  /** 177 對手體力 0 的遞延 */
  deferred: L(177, 177),
} as const;

/** 技能文字 */
export const GL_SKILL_TEXT = {
  /** 斥空奔雷 81–89 */
  chikong: {
    priority: L(81, 81),
    /** 原文 83：「無視對手正先制效果、速度能力提升狀態」一句對應兩個固有效果查詢。 */
    ignore: L(83, 83),
    ignorePriority: at('無視對手正先制效果'),
    ignoreSpeed: at('速度能力提升狀態'),
    steal: L(84, 85),
    lowHp: L(86, 87),
    hit: L(88, 89),
  },
  /** 亂雷狂怒 97–108 */
  luanlei: {
    priority: L(97, 97),
    sureHit: L(99, 99),
    immune: L(101, 101),
    reduce: L(103, 103),
    invalidStatus: L(105, 105),
    addPunish: L(107, 107),
    seven: L(108, 108),
  },
  /** 墜霆之怒 112–126 */
  zuiting: {
    accuracy: L(112, 112),
    sureHit: L(114, 114),
    stats: L(116, 117),
    fourTurns: L(119, 122),
    attackBoost: L(124, 124),
    priority: L(126, 126),
  },
  /** 王·塵螭流霆 131–149 */
  chenchi: {
    sureHit: at('必中'),
    priority: L(135, 135),
    ignoreDrop: L(137, 137),
    reverse: L(139, 141),
    paralysis: L(143, 145),
    critImmune: L(147, 149),
  },
  /** 王·天極九隕 154–177 */
  tianjiu: {
    sureHit: at('必中'),
    critValue: at('致命值:16/16'),
    noWeak: L(158, 158),
    clearTurn: L(160, 163),
    boostPower: L(165, 165),
    drain: L(167, 169),
    perLayer: L(171, 175),
    deferred: L(177, 177),
  },
} as const;

/** 稽核用：所有被引用的原文片段（工具會逐筆確認存在於原文）。 */
export const GL_VERBATIM_NEEDLES: readonly string[] = [
  GL_SOUL_TEXT.factorFirst, GL_SOUL_TEXT.factorCrit, GL_SOUL_TEXT.drainBase,
  ...GL_SOUL_TEXT.peelThunder.split('\n'), ...GL_SOUL_TEXT.peelFight.split('\n'),
  GL_SOUL_TEXT.consumeLine, GL_SOUL_TEXT.gainLine, GL_SOUL_TEXT.sixLayerType,
  GL_SOUL_TEXT.sixLayerAll, GL_SOUL_TEXT.sixLayerNoCost, GL_SOUL_TEXT.sevenLine,
  GL_SKILL_TEXT.chikong.ignorePriority, GL_SKILL_TEXT.chikong.ignoreSpeed,
  GL_SKILL_TEXT.tianjiu.critValue,
];
