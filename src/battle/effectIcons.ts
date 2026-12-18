// 異常狀態／效果圖標與說明（資料來源：SeerAPI battle_effect、buff；圖檔：seer-unity-assets battleeffect）
import data from "../data/seerEffects.json";
import {StatusRegistry} from '../effects/statusRegistry';
import { getStatMultiplier } from "../utils/statCalculator";
import { BOSS_TRAIT_BY_STATUS, bossTraitIcon, bossTraitText, BOSS_TRAIT_BADGE_DIR, bossEffectIconPath } from "../data/bossTraits";

type StatusRow = [number, string, string]; // [圖標ID, 類別, 官方說明]
const STATUS = (data as any).status as Record<string, StatusRow>;
const BUFF_TAGS = (data as any).buffTags as Record<string, number>;
// Seer battle-effect static assets: myth (yellow) and immunity (blue).
const BOSS_STATUS_ICON_IDS: Record<string, number> = { 神話: 17, 免疫: 18 };
// Locally supplied artwork for statuses without the intended in-game icon.
const CUSTOM_STATUS_ICONS: Record<string, string> = {
  驚醒: "/status-icons/驚醒.png",
  夢囈: "/status-icons/夢囈.png",
  沉睡: "/status-icons/沉睡.png",
  星佑: "/status-icons/星佑.png",
  星護: "/status-icons/星護.png",
  繳械: "/status-icons/繳械.png",
  // Approved artwork (2026-10-03); presentation only, no status-rule overrides.
  眩暈: "/status-icons/眩暈.png",
  神悔: "/status-icons/神悔.png",
  腐朽: "/status-icons/腐朽.png",
  失溫: "/status-icons/失溫.png",
  遲鈍: "/status-icons/遲鈍.png",
  窒息: "/status-icons/窒息.png",
  平靜: "/status-icons/平靜.png",
  入魔: "/status-icons/入魔.png",
  // 噩夢：使用既有裂鏡多手圖示，機制與衍化已於 StatusRegistry 登記。
  噩夢: "/status-icons/噩夢.webp",
};
// User-provided battle UI artwork; these are intentionally not SeerAPI buff ids.
const CUSTOM_BUFF_ICONS: Record<string, string> = {
  護盾: "/status-icons/精靈護盾.png",
  護罩: "/status-icons/精靈護罩.png",
};

const ALIAS: Record<string, string> = { 麻痹: "麻痺", 神游: "神遊", 魘味: "魘昧", 異常抵抗: "異常免疫", 免疫: "異常免疫" };

export interface EffectVisual { icon?: string; desc?: string; category?: string }

/** 官方異常狀態：名稱 → 圖標與說明 */
export function statusVisual(name?: string): EffectVisual | null {
  if (!name) return null;
  const n = ALIAS[name] || name;

  if (CUSTOM_STATUS_ICONS[n]) {
    return { icon: CUSTOM_STATUS_ICONS[n], category: STATUS[n]?.[1] || StatusRegistry[n]?.categories[0] || "",desc:StatusRegistry[n]?.description||STATUS[n]?.[2] };
  }
  // 原廠 BOSS 特性：有圖用 battleeffect/bosseffect，無圖用文字徽記（神話沿用既有 abnormal/17）
  const trait = BOSS_TRAIT_BY_STATUS[name];
  if (trait && trait.conf !== "existing") return { icon: bossTraitIcon(trait), category: 'BOSS_ONLY', desc: bossTraitText(trait) };
  if (name === "特性·力量") return { icon: `${BOSS_TRAIT_BADGE_DIR}power.svg`, category: 'AUXILIARY' };
  if (BOSS_STATUS_ICON_IDS[name] !== undefined) {
    return { icon: `/seer/abnormal/${BOSS_STATUS_ICON_IDS[name]}.png`, category: 'BOSS_ONLY' };
  }
  const row = STATUS[n];
  if (!row) return null;
  return { icon: `/seer/abnormal/${row[0]}.png`, category: row[1], desc: row[2] };
}

// 關鍵字 → 官方 buff 標籤（取圖標）
const KEYWORDS: [RegExp, string][] = [
  [/免疫.*(異常)|異常.*免疫|異常抵抗/, "免疫異常"], [/免疫.*(弱化|能力下降)/, "免疫弱化"],
  [/免死|不死|存活|庇護|殘留1點/, "免死"], [/重生|復活/, "重生"],
  [/反彈|反傷|反擊/, "反傷"], [/吸血|汲取|吸取.*體力/, "吸血"],
  [/降療|恢復量下降|無法恢復/, "降療"],
  [/技能無效|失效|封印|封鎖|無法使用/, "技能無效"], [/閃避/, "閃避"],
  [/傷害限制|不超過/, "傷害限制"], [/減傷|傷害降低|傷害減少|減半/, "減傷"], [/免傷|抵擋|攻擊免疫/, "免傷"],
  [/先制-|先制降低/, "先制降低"], [/先制|先手/, "先制"],
  [/致命一擊|暴擊/, "致命一擊"], [/秒殺|瞬殺/, "秒殺"], // 秒殺＝瞬殺（同義）：體力歸0、不經傷害結算；BOSS「疾行」經 instantKillImmune 免疫
  [/切換/, "切換限制"],
  [/^強化$/, "強化"], [/^弱化$/, "弱化"],
];

/** 依效果名稱／說明推斷通用效果圖標（找不到回傳 undefined） */
export function buffIconFor(text?: string): string | undefined {
  if (!text) return undefined;
  // 2026-10-28：嫉妒是 BOSS 特性（官方 bossEffectIcon iconId 19），
  // 原本 seerEffects.json 的 buffTags.嫉妒→19 會指到 seer/buff/19.png（那是「恢復」圖）。
  if (/嫉妒/.test(text)) return bossEffectIconPath(19);
  // 2026-11-15：BOSS 特性衍生的計時效果（例：侵染令雙方恢復效果下降）沿用該特性圖示。
  if (/侵染/.test(text)) return bossEffectIconPath(24);
  if (/護盾/.test(text)) return CUSTOM_BUFF_ICONS.護盾;
  if (/護罩/.test(text)) return CUSTOM_BUFF_ICONS.護罩;
  for (const [re, tag] of KEYWORDS) {
    if (re.test(text) && BUFF_TAGS[tag] != null) return `/seer/buff/${BUFF_TAGS[tag]}.png`;
  }
  return undefined;
}

export const STAT_FULL: Record<string, string> = { atk: "攻擊", def: "防禦", spatk: "特攻", spdef: "特防", speed: "速度", accuracy: "命中" };

/** 能力等級說明（倍率） */
export function stageDesc(key: string, v: number): string {
  const mult = getStatMultiplier(v, key === "accuracy");
  return `${STAT_FULL[key] || key}等級 ${v > 0 ? "+" : ""}${v}：${STAT_FULL[key] || key}×${Number(mult.toFixed(2))}`;
}

/** 官方印記（sign）圖示：battleeffect/signbuff/<id>.png，id 取自 SeerAPI api-data sign。 */
const SIGN_ICON_IDS: Record<string, number> = {
  北冥之刃: 52, 北冥狂刃: 53, 強擊形態: 54, 無罔形態: 55, 威破形態: 56,
  // 2026-11-02：SeerAPI sign/1 = 「抗性」（減少固定／百分比／致命傷害，並機率免疫異常）。
  抗性: 1,
  // 2026-11-02：蓓麗安特星執系統（SeerAPI sign 94/95；95 的 num_des＝「剩餘能量」）。
  星執: 94, 星执: 94, 星執者: 95, 星执者: 95,
  精靈護盾: 2, 護盾: 2, 精靈護罩: 3, 護罩: 3,
  星芳之纏: 96, 星芳之缠: 96, 星海之浸: 97, 星火之灼: 98,
  // 無極聖武專屬印記（SeerAPI sign 133–137，圖檔 battleeffect/signbuff/<id>.png）
  英雄之耀: 133, 亮節: 134, 亮节: 134, 威怯: 135, 武誅: 136, 武诛: 136, 英雄之誡: 137, 英雄之诫: 137,
  // 其他精靈印記（名稱與 SeerAPI sign 完全一致才收錄）
  永恆之水: 108, 永恒之水: 108,
  // 啟靈元神「神印」（SeerAPI sign 8「神圣印记」：依層數 1/8、1/6、1/4 真實傷害）。
  神印: 8, 神殤: 8,
  寂殺之魄: 110, 寂杀之魄: 110,
  肅霜之禁: 111, 肃霜之禁: 111,
  魔王咒怨: 121,  // 薇爾詩黃金萬象：官方 sign 178（.tmp-testlogs/signs-merged.json；圖示 seer/signbuff/178.png）。
  黃金萬象: 178, 黄金万象: 178,
  // 聖光·莫妮卡的兩個印記：官方 sign 7「自然祝福」、156「琼华之庇」（.tmp-testlogs/signs-merged.json）。
  神耀能量: 4,
  自然祝福: 7, 瓊華之庇: 156, 琼华之庇: 156,
  歲月之痕: 148,
  九劫之痕: 174, 百煉之炎: 175, 百炼之炎: 175,
  嫉妒: 225,
  // 哈莫林 龍鱗（官方 sign 48–51）
  紅色龍鱗: 48, 红色龙鳞: 48, 黃色龍鱗: 49, 黄色龙鳞: 49,
  藍色龍鱗: 50, 蓝色龙鳞: 50, 白色龍鱗: 51, 白色龙鳞: 51,
  // 暴亂·格勞瑞（3994）官方印記：SeerAPI sign 234「狂怒之雷」/ 235「鸣銮之罚」，圖檔 /seer/signbuff/<id>.png。
  狂怒之雷: 234,
  鳴鑾之罰: 235, 鸣銮之罚: 235,
  神代禁忌元素: 236,
};

/**
 * 專案自製印記圖（不是官方 sign id，直接給路徑）。
 * - 無色龍鱗：以官方白色龍鱗為底，把彩色部分挖空成半透明。
 * - 綠色龍鱗：以官方藍色龍鱗為底，色相轉綠（官方沒有綠色龍鱗）。
 */
const CUSTOM_MARK_ICONS: Record<string, string> = {
  幻滅: '/seer/signbuff/65.png',
  魂珠: '/seer/signbuff/custom/印記_魂珠.png',
   無色龍鱗: '/seer/signbuff/custom/無色龍鱗.png',
  无色龙鳞: '/seer/signbuff/custom/無色龍鱗.png',
  綠色龍鱗: '/seer/signbuff/custom/綠色龍鱗.png',
  绿色龙鳞: '/seer/signbuff/custom/綠色龍鱗.png',
  // 官方 sign 表無同名條目的專屬印記 → 文字徽記 SVG（2026-10-29）
  八荒: '/seer/signbuff/custom/印記_八荒.svg',
  四象待解除: '/seer/signbuff/custom/印記_四象待解除.svg',
  未暝之夜: '/seer/signbuff/custom/印記_未暝之夜.svg',
  伏魔印記: '/seer/signbuff/custom/印記_伏魔印記.svg',
  埒殘銜闕: '/seer/signbuff/custom/印記_埒殘銜闕.svg',
  '真龍・治癒': '/seer/signbuff/custom/印記_真龍治癒.svg',
  真龍治癒: '/seer/signbuff/custom/印記_真龍治癒.svg',
  能量: '/seer/signbuff/custom/印記_能量.svg',
  堅壁解析: '/seer/signbuff/custom/印記_堅壁解析.svg',
  萬相乖離: '/seer/signbuff/custom/印記_萬相乖離.svg',
  詩章: '/seer/signbuff/custom/印記_詩章.svg',
  墮魔印記: '/seer/signbuff/custom/印記_墮魔印記.svg',
  龍魂之力: '/seer/signbuff/custom/印記_龍魂之力.svg',
  龍魂之源: '/seer/signbuff/custom/印記_龍魂之源.svg',
  龍魂印記: '/seer/signbuff/custom/印記_龍魂印記.svg',
  燦界聖芒: '/seer/signbuff/custom/印記_燦界聖芒.svg',
  霜寒幽光: '/seer/signbuff/custom/印記_霜寒幽光.svg',
  魔軀枷鎖: '/seer/signbuff/custom/印記_魔軀枷鎖.svg',
  // 幻世套裝四件（2026-12-04）：官方關卡「幻能逆仙」素材只有約 30px 縮圖，
  // 放大會糊，故以向量 SVG 重繪成同風格印記（金環＋深底），任何解析度都清晰。
  幻世仙冠: '/seer/signbuff/custom/印記_幻世仙冠.svg',
  幻世仙衣: '/seer/signbuff/custom/印記_幻世仙衣.svg',
  幻世仙履: '/seer/signbuff/custom/印記_幻世仙履.svg',
  幻世仙杖: '/seer/signbuff/custom/印記_幻世仙杖.svg',
  仙冠: '/seer/signbuff/custom/印記_幻世仙冠.svg',
  仙衣: '/seer/signbuff/custom/印記_幻世仙衣.svg',
  仙履: '/seer/signbuff/custom/印記_幻世仙履.svg',
  仙杖: '/seer/signbuff/custom/印記_幻世仙杖.svg',
  'ᛏ 戰神符文': '/seer/signbuff/custom/印記_戰神符文.svg',
  戰神符文: '/seer/signbuff/custom/印記_戰神符文.svg',
};
export function signIconFor(name?: string): string | undefined {
  if (!name) return undefined;
  if (CUSTOM_MARK_ICONS[name]) return CUSTOM_MARK_ICONS[name];
  const id = SIGN_ICON_IDS[name];
  return id !== undefined ? `/seer/signbuff/${id}.png` : undefined;
}

export const UNKNOWN_EFFECT_ICON = '/status-icons/effect-placeholder.svg';
/**
 * 臨時圖示（2026-11-15）：效果沒有明確圖示時，實戰介面改用「效果相近」的原廠 buff 圖暫代，不再顯示空白或文字。
 * 依序：名稱關鍵字 → 說明關鍵字 → 依正負面給通用的強化／弱化圖。只用於顯示，不影響判定；有正式圖示時不會走到這裡。
 */
export function placeholderEffectIcon(label?: string, description?: string, polarity?: string): string {
  return buffIconFor(label) || buffIconFor(description) || buffIconFor(polarity === 'negative' ? '弱化' : '強化') || UNKNOWN_EFFECT_ICON;
}
/** Exact, explicitly selected tag only. A composite description must never pick its first keyword. */
export function effectIcon(iconTag?: string, markName?: string): string {
  if (iconTag && CUSTOM_BUFF_ICONS[iconTag]) return CUSTOM_BUFF_ICONS[iconTag];
  if (iconTag && SIGN_ICON_IDS[iconTag] !== undefined) return `/seer/signbuff/${SIGN_ICON_IDS[iconTag]}.png`;
  if (iconTag && BUFF_TAGS[iconTag] !== undefined) return `/seer/buff/${BUFF_TAGS[iconTag]}.png`;
  return signIconFor(markName) || UNKNOWN_EFFECT_ICON;
}

const CATALOG_ICON_TAGS: Record<string, string> = {
  immune_status_turns: '免疫異常', status_immune: '免疫異常', immune_drop_turns: '免疫弱化',
  seal_support_turns: '技能無效', prop_invalid_turns: '技能無效', attack_invalid_turns: '技能無效',
  negate_attack_turns: '免傷', dodge_turns: '閃避', vampire_turns: '吸血',
  shield_active: '護盾', barrier_active: '護罩', true_dmg_turns: '附加傷害',
};
export function catalogEffectIcon(id: string, label?: string): string {
  return effectIcon(CATALOG_ICON_TAGS[id], label);
}
export { STATE_SIGNS } from "./stateSigns";


