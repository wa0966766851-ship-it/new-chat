import type { Elf } from "../types";
/**
 * 精靈強度評估（2026-12-05）：種族值＋機制密度。只看資料（魂印與技能文本、種族值），不看名字。
 * 機制以「類別」計：同一類別出現多次只算一次廣度，另以總命中數算密度（有上限），避免長文本灌分。
 */
export const MECHANISM_CATEGORIES: { id: string; label: string; weight: number; pattern: RegExp }[] = [
  { id: "deathGuard", label: "致死保留／復活", weight: 4, pattern: /致死|保留\s*1\s*點體力|復活|重生|不會死亡|死亡時.{0,12}(恢復|保留)/g },
  { id: "immunity", label: "免疫", weight: 3, pattern: /免疫(異常|能力下降|控制|傷害|固定|百分比|致死|秒殺|攻擊)?|不受.{0,6}(影響|傷害)/g },
  { id: "shield", label: "護盾／減傷", weight: 2, pattern: /護盾|護罩|減傷|受到(的)?(攻擊)?傷害(減少|降低|-)|抵擋|反彈/g },
  { id: "control", label: "控制", weight: 3, pattern: /害怕|睡眠|麻痺|石化|凍傷|冰封|疲憊|束縛|失明|混亂|無法(行動|使用)/g },
  { id: "seal", label: "封印／禁用", weight: 3, pattern: /封印|禁用|無法(使用)?(屬性|攻擊)技能|技能無效/g },
  { id: "dispel", label: "消除", weight: 3, pattern: /消除(對手)?.{0,10}(能力提升|強化|回合類|護盾|護罩|印記)|清除/g },
  { id: "priority", label: "先制", weight: 2, pattern: /先制[+＋]|先手|必定先出手/g },
  { id: "extraAction", label: "額外行動", weight: 4, pattern: /額外行動|再次行動|額外回合|連續行動|多次行動/g },
  { id: "fixedDamage", label: "固定／百分比／真實傷害", weight: 3, pattern: /固定傷害|百分比傷害|真實傷害|最大體力\s*\d+\s*[%％]|體力上限.{0,6}傷害/g },
  { id: "execute", label: "秒殺／斬殺", weight: 4, pattern: /秒殺|直接(擊敗|死亡)|斬殺|體力低於.{0,10}(擊敗|死亡)/g },
  { id: "pierce", label: "無視／必中", weight: 2, pattern: /無視|必中|穿透/g },
  { id: "drain", label: "吸取／削減上限", weight: 2, pattern: /吸取|體力上限.{0,4}(減少|降低)|扣除.{0,4}PP|PP.{0,4}(減少|歸零)/g },
  { id: "scaling", label: "成長／疊層", weight: 2, pattern: /每(次|回合).{0,12}(提升|增加|疊加)|層數|印記/g },
  { id: "statBoost", label: "能力強化", weight: 1, pattern: /全屬性\s*[+＋]|能力提升|攻擊\s*[+＋]\d|特攻\s*[+＋]\d|速度\s*[+＋]\d/g },
  { id: "heal", label: "恢復", weight: 1, pattern: /恢復.{0,8}體力|回復/g },
  { id: "teamWide", label: "全隊／場下", weight: 2, pattern: /全隊|全體|場下|下一隻出場|我方(隊伍|精靈全體)/g },
];
export interface ElfStrength { stats: number; statScore: number; categories: string[]; hits: number; mechScore: number; score: number }
export function evaluateElfStrength(elf: Pick<Elf, "baseStats" | "soulMark" | "skills">): ElfStrength {
  const stats = Object.values(elf.baseStats || {}).reduce((s, v) => s + (Number(v) || 0), 0);
  const text = [elf.soulMark?.description, ...(elf.skills || []).map(s => s.description)].filter(Boolean).join("\n");
  const categories: string[] = []; let hits = 0, breadth = 0;
  for (const c of MECHANISM_CATEGORIES) {
    const n = text.match(c.pattern)?.length ?? 0;
    if (n) { categories.push(c.id); breadth += c.weight; hits += n; }
  }
  const statScore = (stats - 700) / 5;
  const mechScore = breadth + Math.min(60, hits) / 3;
  return { stats, statScore, categories, hits, mechScore, score: statScore + mechScore };
}
