/**
 * 肉鴿主題模板（2026-12-05）：把星蝕迴廊（v2）與遠航航道（v1 舊版救回）共有的骨架抽成一份「主題描述」。
 * 新主題只填資料（章節、節點、貨幣、名冊規則、招募、藏品池、難度、戰鬥場地），流程沿用星蝕迴廊引擎。
 * 這一版只是描述層＋相容檢查，不改兩個既有模式的執行流程；遷移步驟見 docs/design/肉鴿模板化_20261205.md。
 */
import type { FieldEnvironment } from '../../battle/fieldEnvironment';

/** 地圖：random-route＝星蝕的隨機路網（只能往右走）；fixed-layer＝遠航的固定星圖（雙向、依距離耗燃料）。 */
export type MapModel = { kind: 'random-route'; acts: number; columns: number } | { kind: 'fixed-layer'; layers: number; travel: 'fuel-distance' };
/** 節點種類（兩模式的聯集；主題只挑自己用的）。 */
export type NodeKindId = 'combat' | 'elite' | 'boss' | 'event' | 'shop' | 'rest' | 'treasure' | 'altar' | 'mystery' | 'bank' | 'growth' | 'destiny' | 'environment';
export interface RosterRules {
  activeCap: number;
  /** 倉庫：招募滿員時可存入；戰前可互換；倉庫精靈保留 HP／PP。 */ warehouse: boolean;
  /** 補給（星爐／補給站）是否也恢復倉庫。 */ supplyHealsWarehouse: boolean;
  /** 結束條件：lives＝生命歸 0（星蝕）；all-owned-dead＝持有精靈全部陣亡（遠航）。 */ defeat: 'lives' | 'all-owned-dead';
}
export interface RecruitRules { kind: 'token' | 'voucher-tier'; /** S 級三選一候選固定到完成招募（防免費重抽）。 */ stickyOffer: boolean }
export interface Currency { id: string; name: string }
export interface RoguelikeTheme {
  id: string; name: string;
  /** 局內介面一律沿用對戰介面風格；skin 只決定戰鬥外觀主題色。 */ battleSkin: 'default' | 'eclipse';
  storage: { run: string; meta: string };
  map: MapModel;
  nodes: NodeKindId[];
  currencies: Currency[];
  roster: RosterRules;
  recruit: RecruitRules;
  /** 藏品池（relics.ts 的 id 或經典藏品）。 */ collectiblePool: 'eclipse-relics' | 'classic-collectibles';
  difficulty: { kind: 'n-level' | 'modifiers'; ids?: string[] };
  /** 戰鬥場地：固定場地 id 或環境（場地環境系統）。 */ battlefield: { fieldId: string; environment?: FieldEnvironment | 'per-node' };
}
/**
 * 部件歸屬（2026-12-05 使用者裁定）：common＝所有肉鴿主題共用的模板；eclipse／voyage＝該模式專屬，不搬進模板。
 * 星蝕迴廊的局內頁面（黑漆鎏金）維持原樣，屬星蝕專屬；對戰介面（含中線分隔）屬通用。
 */
export type PartScope = 'common' | 'eclipse' | 'voyage';
export const TEMPLATE_PARTS: { id: string; label: string; scope: PartScope; files: string[] }[] = [
  { id: 'battle-ui', label: '對戰介面（中線分隔、戰況、選招）', scope: 'common', files: ['src/components/BattleScreen.tsx'] },
  { id: 'battle-return', label: '戰鬥返回與局存檔修訂', scope: 'common', files: ['src/modes/interstellar/v2/engine.ts'] },
  { id: 'relic-effects', label: '藏品效果登錄（戰鬥內生效）', scope: 'common', files: ['src/effects/tacticalRelicRegistry.ts'] },
  { id: 'field-environment', label: '場地環境（逐節點環境）', scope: 'common', files: ['src/battle/fieldEnvironment.ts', 'src/effects/fieldEnvironmentEffects.ts'] },
  { id: 'roster', label: '出戰上限／倉庫／結束條件', scope: 'common', files: ['src/modes/roguelike/template.ts'] },
  { id: 'shared-dialogs', label: '共用對話框、精靈資料、配裝選擇', scope: 'common', files: ['src/components/InterstellarExploration/shared'] },
  { id: 'eclipse-pages', label: '星蝕局內頁面（地圖、背包、易物、招募、帳本；黑漆鎏金）', scope: 'eclipse', files: ['src/components/InterstellarExploration/eclipse'] },
  { id: 'eclipse-systems', label: '星爐、N 等級、首領特性抽選、招募令、套裝加成', scope: 'eclipse', files: ['src/modes/interstellar/v2/levels.ts', 'src/modes/interstellar/v2/bossTraitDraw.ts', 'src/modes/interstellar/v2/recruit.ts', 'src/modes/interstellar/v2/suitPerks.ts'] },
  { id: 'voyage-pages', label: '遠航局內頁面（航道頭、背包、招募、出發）', scope: 'voyage', files: ['src/components/InterstellarExploration/legacy'] },
  { id: 'voyage-systems', label: '燃料星圖、琪斯克銀行、基因成長艙、券級招募、難度詞綴、經典藏品', scope: 'voyage', files: ['src/modes/interstellar/legacy'] },
];
export function themeIssues(t: RoguelikeTheme): string[] {
  const out: string[] = [];
  if (!(t.roster.activeCap >= 1 && t.roster.activeCap <= 6)) out.push('出戰上限需 1–6');
  if (!t.nodes.includes('combat') || !t.nodes.includes('boss')) out.push('至少需要戰鬥與首領節點');
  if (!t.currencies.length) out.push('至少一種貨幣');
  if (t.map.kind === 'fixed-layer' && !t.currencies.some(c => c.id === 'fuel')) out.push('依距離移動的地圖需要燃料');
  if (t.roster.defeat === 'all-owned-dead' && !t.roster.warehouse) out.push('全滅判定需有倉庫概念');
  if (t.nodes.includes('environment') && t.battlefield.environment !== 'per-node') out.push('環境節點需逐節點環境');
  if (t.storage.run === t.storage.meta) out.push('局存檔與永久進度不可共用鍵');
  return out;
}
