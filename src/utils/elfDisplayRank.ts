import type { Elf } from "../types";
import { evaluateElfStrength } from "./elfStrength";

export type ElfDisplayRank = "S" | "A" | "B" | "C";

/**
 * 分級規則表：唯一來源。getElfDisplayRank／explainElfDisplayRank 與介面上的規則說明
 * （destinyRankMeta.describeRankRule）都讀這張表，不得在別處複製名單或門檻。
 */
export const DISPLAY_RANK_RULES = {
  /** 文本明定的命運之輪 C 級（攔截）標記，優先於舊存檔的 S 標籤。 */
  cTextLabel: "命運之輪…C 級／特殊效果／專屬攔截",
  cTextPattern: /命運之輪[^。\n]{0,40}(?:C\s*級|特殊效果|專屬攔截)/i,
  cNames: ["悲歌.索比拉特", "帝皇之盾", "天蓬元帥", "六界神王", "索比斯", "皮皮", "八戒"],
  sNames: ["聖靈譜尼", "人皇·帝辛", "眾神之父·奧丁", "次元龍", "混濁海妖.布林克克", "柯爾霍德", "聖光斯嘉麗", "變革·馬爾修斯", "星皇", "混沌魔君索倫森", "湮滅之主・咤克斯", "異境神霆·雷伊"],
  /** 使用者 2026-10-18 裁定：皮特薩拉羅為 B 級（未列名精靈不得因種族值 735 誤升 A/S）。 */
  bNames: ["皮特薩拉羅"],
  /** 2026-12-05 使用者：其餘精靈依種族值＋機制密度評估（utils/elfStrength）；850 種族值不得留在 A。 */
  sScore: 65,
  aScore: 48,
} as const;

export type DisplayRankSource = "text-c" | "name-c" | "preset" | "name-s" | "name-b" | "score-s" | "score-a" | "score-b";

/** 回傳評級與判定來源（圖紙模式顯示用）；規則沒有第二份拷貝。 */
export function explainElfDisplayRank(elf: Elf): { rank: ElfDisplayRank; source: DisplayRankSource } {
  const R = DISPLAY_RANK_RULES;
  const name = elf.name || "";
  const text = [elf.description, elf.soulMark?.description, ...(elf.skills || []).map(s => s.description)].join("\n");
  // 文本明定的 C 級攔截優先於舊存檔中錯誤的 S 標籤。
  if (R.cTextPattern.test(text)) return { rank: "C", source: "text-c" };
  if (R.cNames.some(n => name.includes(n))) return { rank: "C", source: "name-c" };
  if (elf.destinyRank) return { rank: elf.destinyRank, source: "preset" };
  if (R.sNames.some(n => name.includes(n))) return { rank: "S", source: "name-s" };
  // 未經逐隻語意／強度驗證的精靈不因技能數量或第五技能而自動升 S。
  if (R.bNames.some(n => name.includes(n))) return { rank: "B", source: "name-b" };
  const score = evaluateElfStrength(elf).score;
  return score >= R.sScore ? { rank: "S", source: "score-s" } : score >= R.aScore ? { rank: "A", source: "score-a" } : { rank: "B", source: "score-b" };
}

/** 一般頁面的參考評級；不更動命運之輪卡池及兩個特殊模式流程。 */
export function getElfDisplayRank(elf: Elf): ElfDisplayRank {
  return explainElfDisplayRank(elf).rank;
}

export const DISPLAY_RANK_NOTE = "一般頁面參考評級，非實裝完成度；命運之輪特殊效果固定 C。其餘依種族值＋機制密度評分，不因技能數量升 S。特殊模式原卡池暫不改。";
