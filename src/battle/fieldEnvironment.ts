/**
 * 場地環境（2026-12-05 第二版）：溫度＋空氣中的元素組成（週期表）決定場地效果。
 * 使用者規則：
 * - 數值要大膽；不做機率判定——所有效果每次必定觸發，強弱用「回合數／次數／倍率」放大。
 * - 次數放大時合併成一筆結算（k 次落雷＝一筆 k 倍傷害），不逐次跑管線（見 battle/repeatSettlement 的說明）。
 * - 雙屬性 A.B 同時吃 A 與 B 的親和。
 * - 環境改變異常：同一種異常在特定環境會變成更強的版本，回合數依濃度放大。
 * - 氫氣（H₂）與水氣（H₂O）分開：H 只代表氫氣，水氣記在 FieldEnvironment.vapor。
 * 設計說明：docs/design/場地環境系統_20261205.md
 */
import { resolveTypeQuery, SEER_TYPES } from '../utils/typeQuery';
import { getTypeMatchup } from '../utils/statCalculator';

export type ElementSymbol = 'H' | 'He' | 'Li' | 'C' | 'N' | 'O' | 'F' | 'Ne' | 'Na' | 'Mg' | 'Si' | 'P' | 'S' | 'Cl' | 'Ar' | 'Ca' | 'Ti' | 'Fe' | 'Cu'
  | 'Kr' | 'Ag' | 'I' | 'Xe' | 'Cs' | 'Pt' | 'Ir' | 'Au' | 'Hg' | 'Rn' | 'U';
export interface ElementDef { name: string; types: Record<string, number>; basis: string }
/** 元素 → 屬性親和（權重 0–1）。依據取自現實科學事實再抽象化。 */
export const ELEMENTS: Record<ElementSymbol, ElementDef> = {
  // 氫氣（H₂）與水氣（H₂O）分開：H 只代表氫氣，水氣記在 FieldEnvironment.vapor。
  H: { name: '氫', types: { 飛行: 1, 火: .6 }, basis: '最輕的氣體；可燃' },
  He: { name: '氦', types: { 飛行: 1, 虛空: .6 }, basis: '浮升氣體；幾乎不與任何物質反應' },
  Li: { name: '鋰', types: { 電: 1 }, basis: '鋰電池' },
  C: { name: '碳', types: { 草: .8, 遠古: 1, 輪迴: .6, 自然: .6, 蟲: .4 }, basis: '光合作用固碳、碳十四定年、碳循環、甲殼素' },
  N: { name: '氮', types: { 自然: .12, 輪迴: .06, 草: .06 }, basis: '大氣主成分但惰性（權重低）；固氮、氮循環' },
  O: { name: '氧', types: { 火: 1, 飛行: .4 }, basis: '助燃；呼吸' },
  F: { name: '氟', types: { 冰: 1 }, basis: '含氟冷媒' },
  Ne: { name: '氖', types: { 光: 1, 冰: .4 }, basis: '霓虹燈；液態氖低溫冷卻' },
  Na: { name: '鈉', types: { 電: .6, 水: .5 }, basis: '電解質離子；海鹽氣膠' },
  Mg: { name: '鎂', types: { 光: .8, 火: .6 }, basis: '鎂粉閃光燃燒' },
  Si: { name: '矽', types: { 地面: 1, 機械: .7 }, basis: '沙與岩石；半導體' },
  P: { name: '磷', types: { 暗影: 1, 輪迴: .5, 蟲: .4 }, basis: '磷光「鬼火」；DNA 骨架與磷循環' },
  S: { name: '硫', types: { 火: .6, 邪靈: .7, 龍: .5 }, basis: '火山硫磺；「硫磺與火」的地獄意象' },
  Cl: { name: '氯', types: { 邪靈: 1, 水: .3 }, basis: '化學武器毒氣；水消毒' },
  Ar: { name: '氬', types: { 機械: .6, 普通: .4 }, basis: '焊接保護氣' },
  Ca: { name: '鈣', types: { 地面: .6, 戰鬥: .8 }, basis: '石灰岩；骨骼' },
  Ti: { name: '鈦', types: { 機械: .8, 龍: .6 }, basis: '高強度合金' },
  Fe: { name: '鐵', types: { 機械: 1, 戰鬥: .7, 地面: .4 }, basis: '鋼鐵與兵器；地核' },
  Cu: { name: '銅', types: { 電: 1 }, basis: '導線' },
  Kr: { name: '氪', types: { 次元: 1, 光: .3 }, basis: '1960–1983 年以氪-86 譜線定義「公尺」' },
  Ag: { name: '銀', types: { 聖靈: 1, 光: .5 }, basis: '銀器驅邪傳說；反射率最高的金屬' },
  I: { name: '碘', types: { 神秘: 1, 超能: .4 }, basis: '固體直接昇華成紫色蒸氣' },
  Xe: { name: '氙', types: { 超能: 1, 神秘: .4 }, basis: '氙氣可作麻醉劑（作用於神經）；離子推進' },
  Cs: { name: '銫', types: { 次元: 1 }, basis: '銫原子鐘定義「秒」' },
  Pt: { name: '鉑', types: { 王: .8, 神靈: .6 }, basis: '貴金屬之首' },
  Ir: { name: '銥', types: { 遠古: .8, 神靈: .6 }, basis: '白堊紀末撞擊層的銥異常' },
  Au: { name: '金', types: { 王: 1, 神靈: .8, 聖靈: .4 }, basis: '王權與神像' },
  Hg: { name: '汞', types: { 暗影: .8, 邪靈: .6, 水: .3 }, basis: '劇毒液態金屬；「瘋帽匠」汞中毒' },
  Rn: { name: '氡', types: { 混沌: 1, 虛空: .5 }, basis: '放射性衰變氣體' },
  U: { name: '鈾', types: { 混沌: 1, 次元: .5 }, basis: '核分裂' },
};
/**
 * 水氣（H₂O）的屬性親和（權重 0–1）。水氣不走 ELEMENTS 迭代（它不是一種元素，是化合物），
 * 由 affinity() 依 FieldEnvironment.vapor 另行計入。
 * 權重取 { 水: 1, 飛行: .4 }：與原本「氫（水氣）」的權重相同，因此既有場地搬到 vapor 後平衡逐一不變。
 * 不給冰權重——試算 冰 .3 會讓永凍冰原／雷暴海域／歐羅巴多出「飛行、草、蟲」不利，屬不必要的走鐘；
 * 「水氣會結冰」由 STATUS_SHIFTS 的冰封直接吃 vapor 承擔。
 */
export const VAPOR_AFFINITY: Record<string, number> = { 水: 1, 飛行: .4 };
export interface FieldEnvironment {
  name: string;
  /** 溫度 °C */ temperature: number;
  /** 元素體積百分比；未列部分視為氮。O 只算游離氧（可呼吸、助燃）；二氧化碳記在 C；H 只算氫氣（H₂）。 */ elements: Partial<Record<ElementSymbol, number>>;
  /** 水氣（H₂O）體積 %，0–100。與氫氣 H 分開：溫室、雷暴、冰封轉化、水系親和都吃這裡。 */
  vapor?: number;
  /** 地表氣壓（大氣壓），只影響溫度估算 */ pressure?: number;
  /** 依據（現實觀測或遊戲設定） */ source?: string;
  /**
   * 原生屬性：在此地生活的精靈屬性（依遊戲內野生精靈分布，不憑直覺）。
   * 原生屬性不受其他屬性壓制，另加 NATIVE_BONUS，保證為主導。
   */ natives?: string[];
}
export const NATIVE_BONUS = 12;
/**
 * 溫度預設：無溫室時的平衡溫度 255 K×日照^¼，加溫室增溫（以地球 33 K 校正：吸收量＝氣壓×(碳+2×水氣，水氣達 4% 即飽和凝結)，指數 0.32 以金星校正），再加地熱。
 * 水氣取 opts.vapor（FieldEnvironment.vapor），不吃 elements.H——H 只代表氫氣，氫氣不是溫室氣體。
 * 地球 ≈ 15 °C、金星 ≈ 460 °C、火星 ≈ −40 °C（實測 −63，稀薄大氣日夜溫差未計）。
 */
export function estimateTemperature(elements: FieldEnvironment['elements'], opts: { pressure?: number; insolation?: number; geothermal?: number; vapor?: number } = {}): number {
  const P = opts.pressure ?? 1, absorb = P * ((elements.C ?? 0) + 2 * Math.min(4, opts.vapor ?? 0));
  const greenhouse = absorb > 0 ? 33 * (absorb / 2.04) ** 0.32 : 0;
  return Math.round(255 * (opts.insolation ?? 1) ** 0.25 + greenhouse + (opts.geothermal ?? 0) - 273);
}
const est = (name: string, elements: FieldEnvironment['elements'], o: { pressure?: number; insolation?: number; geothermal?: number; vapor?: number }, source: string, natives?: string[]): FieldEnvironment =>
  ({ name, temperature: estimateTemperature(elements, o), elements, ...(o.vapor ? { vapor: o.vapor } : {}), pressure: o.pressure, source, ...(natives ? { natives } : {}) });
/** 元素百分比；N 是「其餘」，扣掉水氣與其他元素。 */
const pct = (env: FieldEnvironment, e: ElementSymbol) => env.elements[e] ?? (e === 'N' ? Math.max(0, 100 - (env.vapor ?? 0) - Object.entries(env.elements).reduce((s, [k, v]) => k === 'N' ? s : s + (v || 0), 0)) : 0);

/** 屬性親和（百分點）：雙屬性 A.B 取兩者總和。 */
export function affinity(env: FieldEnvironment, type: string | undefined): number {
  const parts = type ? resolveTypeQuery(type) ?? [type] : [];
  let total = 0;
  for (const sym of Object.keys(ELEMENTS) as ElementSymbol[]) {
    // 氧以可呼吸的 15% 為基線，超過的部分才助燃（地球大氣不該讓火系獨大）。
    const c = sym === 'O' ? Math.max(0, pct(env, sym) - 15) : pct(env, sym); if (!c) continue;
    for (const t of parts) total += c * (ELEMENTS[sym].types[t] ?? 0);
  }
  // 水氣（H₂O）：不走 ELEMENTS 迭代，另依 vapor 計入。
  const vapor = env.vapor ?? 0;
  if (vapor > 0) for (const t of parts) total += vapor * (VAPOR_AFFINITY[t] ?? 0);
  return total;
}
/** 溫度對火／冰的親和（百分點）：高溫助火、低溫助冰。 */
function thermal(env: FieldEnvironment, t: string): number {
  if (t === '火') return Math.max(0, env.temperature - 40) / 2;
  if (t === '冰') return Math.max(0, -10 - env.temperature) / 2;
  return 0;
}
const singleRaw = (env: FieldEnvironment, t: string) => affinity(env, t) + thermal(env, t);
/**
 * 屬性傾向（單屬性）：親和 − 壓制。
 * 壓制＝場上每個屬性的親和 × 它對此屬性的克制幅度（2 倍克制記 0.5）；高溫另壓制冰、低溫壓制火。
 * 例：火山裡火親和高，被火克制的草、冰、蟲、機械就成為不利屬性。
 */
const leanCache = new WeakMap<FieldEnvironment, Map<string, number>>();
function singleLean(env: FieldEnvironment, t: string): number {
  let m = leanCache.get(env); if (!m) leanCache.set(env, m = new Map());
  const hit = m.get(t); if (hit !== undefined) return hit;
  if (env.natives?.includes(t)) { const v = singleRaw(env, t) + NATIVE_BONUS; m.set(t, v); return v; }
  let press = 0;
  for (const T of SEER_TYPES) { const r = singleRaw(env, T); if (r > 0 && T !== t) press += r * Math.max(0, getTypeMatchup(T, t) - 1) / 2; }
  if (t === '冰') press += Math.max(0, env.temperature - 40) / 2;
  if (t === '火') press += Math.max(0, -10 - env.temperature) / 2;
  const v = singleRaw(env, t) - press; m.set(t, v); return v;
}
/** 屬性傾向（雙屬性 A.B＝兩者相加）。正＝有利、負＝不利。 */
export function lean(env: FieldEnvironment, type: string | undefined): number {
  const parts = type ? resolveTypeQuery(type) ?? [type] : [];
  return parts.reduce((n, t) => n + singleLean(env, t), 0);
}
/** 有利／不利門檻：絕對值至少 6，且達到最強有利屬性的 35%。中間是中立（不加成也不削弱）。 */
function threshold(env: FieldEnvironment): number {
  const top = Math.max(0, ...SEER_TYPES.map(t => singleLean(env, t)));
  return Math.max(6, top * .35);
}
export type Leaning = 'favored' | 'unfavored' | 'neutral';
export function leaning(env: FieldEnvironment, type: string | undefined): Leaning {
  const v = lean(env, type), th = threshold(env), parts = type ? resolveTypeQuery(type) ?? [type] : [];
  if (parts.length && parts.every(t => env.natives?.includes(t))) return 'favored';
  return v >= th ? 'favored' : v <= -th ? 'unfavored' : 'neutral';
}
/** 主導屬性（可多個，由強到弱）。 */
export function favoredTypes(env: FieldEnvironment): { type: string; value: number }[] {
  const th = threshold(env);
  return SEER_TYPES.map(t => ({ type: t, value: singleLean(env, t) })).filter(x => x.value >= th || env.natives?.includes(x.type)).sort((a, b) => b.value - a.value);
}
/** 不利屬性（可多個，由弱到強）。 */
export function unfavoredTypes(env: FieldEnvironment): { type: string; value: number }[] {
  const th = threshold(env);
  return SEER_TYPES.map(t => ({ type: t, value: singleLean(env, t) })).filter(x => x.value <= -th).sort((a, b) => a.value - b.value);
}
/** 相容：最強的主導屬性。 */
export function dominance(env: FieldEnvironment): { type: string; value: number } {
  return favoredTypes(env)[0] ?? { type: '', value: 0 };
}
/** 技能威力：有利 ×(1＋傾向/8)；不利 ÷(1＋|傾向|/8)；中立 ×1。 */
export function powerMultiplier(env: FieldEnvironment, skillType: string | undefined): number {
  const v = lean(env, skillType), l = leaning(env, skillType);
  return l === 'favored' ? 1 + v / 8 : l === 'unfavored' ? 1 / (1 + -v / 8) : 1;
}
/** 受到傷害：有利精靈 ÷(1＋傾向/15)；不利精靈 ×(1＋|傾向|/15)；中立 ×1。 */
export function damageTakenMultiplier(env: FieldEnvironment, elfType: string | undefined): number {
  const v = lean(env, elfType), l = leaning(env, elfType);
  return l === 'favored' ? 1 / (1 + v / 15) : l === 'unfavored' ? 1 + -v / 15 : 1;
}

/** 必定觸發的環境危害：濃度越高回合數越多；對該元素親和 ≥ 5 的精靈免疫。 */
export interface Hazard { element: ElementSymbol | 'heat' | 'cold'; status: string; turns: (env: FieldEnvironment) => number; immuneTypes: string[] }
const turnsOf = (c: number, per: number) => Math.floor(c / per);
export const HAZARDS: Hazard[] = [
  { element: 'Cl', status: '中毒', turns: e => turnsOf(pct(e, 'Cl'), 2), immuneTypes: ['邪靈'] },
  { element: 'Hg', status: '腐朽', turns: e => turnsOf(pct(e, 'Hg'), 1), immuneTypes: ['暗影', '邪靈'] },
  { element: 'S', status: '燒傷', turns: e => turnsOf(pct(e, 'S'), 3), immuneTypes: ['火', '龍'] },
  { element: 'F', status: '凍傷', turns: e => turnsOf(pct(e, 'F'), 2), immuneTypes: ['冰'] },
  { element: 'P', status: '害怕', turns: e => turnsOf(pct(e, 'P'), 2), immuneTypes: ['暗影'] },
  { element: 'Rn', status: '衰弱', turns: e => turnsOf(pct(e, 'Rn') + pct(e, 'U'), 1), immuneTypes: ['混沌'] },
  { element: 'Xe', status: '睡眠', turns: e => turnsOf(pct(e, 'Xe'), 3), immuneTypes: ['超能'] },
  { element: 'O', status: '易燃', turns: e => pct(e, 'O') >= 28 ? turnsOf(pct(e, 'O') - 21, 2) : 0, immuneTypes: ['火'] },
  // 窒息：完全無氧（0%）是「介質被置換」，來得快去得也快 → 1 回合；
  // 微量氧（1–10%）是「慢性缺氧」，拖得越久越糟 → 11−O，下限 2 回合。
  // 使用者 2026-12-05 指定：赫爾卡星（O=10）1→2 回合；金星等 0% 場地維持 1 回合。
  { element: 'O', status: '窒息', turns: e => { const o = pct(e, 'O'); return o === 0 ? 1 : o <= 10 ? Math.max(2, 11 - Math.floor(o)) : 0; }, immuneTypes: ['機械', '虛空', '混沌'] },
  { element: 'heat', status: '燒傷', turns: e => e.temperature >= 80 ? turnsOf(e.temperature - 60, 10) : 0, immuneTypes: ['火'] },
  { element: 'cold', status: '凍傷', turns: e => e.temperature <= -40 ? turnsOf(-e.temperature - 30, 10) : 0, immuneTypes: ['冰'] },
];
export function hazardsFor(env: FieldEnvironment, elfType: string | undefined): { status: string; turns: number }[] {
  const parts = elfType ? resolveTypeQuery(elfType) ?? [elfType] : [];
  return HAZARDS.flatMap(h => {
    const turns = h.turns(env);
    if (turns <= 0 || parts.some(t => h.immuneTypes.includes(t))) return [];
    return [{ status: h.status, turns }];
  });
}

/** 環境把異常變成更強的版本（附加時轉化），回合數依濃度放大。 */
export interface StatusShift { from: string; to: string; when: (env: FieldEnvironment) => boolean; turnMult: (env: FieldEnvironment) => number; reason: string }
export const STATUS_SHIFTS: StatusShift[] = [
  { from: '燒傷', to: '焚燼', when: e => pct(e, 'O') >= 28 || e.temperature >= 100, turnMult: e => 1 + pct(e, 'O') / 20, reason: '富氧／高溫：燒傷化為焚燼' },
  // 冰封吃水氣（vapor），不是氫氣：極寒下水氣凝結成冰晶。
  { from: '凍傷', to: '冰封', when: e => e.temperature <= -40 && (e.vapor ?? 0) >= 15, turnMult: e => 1 + (e.vapor ?? 0) / 20, reason: '極寒水氣：凍傷結冰封' },
  { from: '麻痺', to: '癱瘓', when: e => pct(e, 'Cu') + pct(e, 'Li') + pct(e, 'Na') >= 8, turnMult: e => 1 + (pct(e, 'Cu') + pct(e, 'Li') + pct(e, 'Na')) / 10, reason: '導電離子：麻痺化為癱瘓' },
  { from: '中毒', to: '腐朽', when: e => pct(e, 'Hg') >= 3, turnMult: e => 1 + pct(e, 'Hg') / 3, reason: '汞蒸氣：中毒惡化為腐朽' },
  { from: '睡眠', to: '沉睡', when: e => pct(e, 'Xe') >= 5, turnMult: e => 1 + pct(e, 'Xe') / 5, reason: '氙氣麻醉：睡眠加深為沉睡' },
  { from: '害怕', to: '噩夢', when: e => pct(e, 'P') >= 4, turnMult: e => 1 + pct(e, 'P') / 4, reason: '磷火鬼影：害怕化為噩夢' },
];
export function shiftStatus(env: FieldEnvironment, status: string, turns: number): { status: string; turns: number; reason?: string } {
  const s = STATUS_SHIFTS.find(x => x.from === status && x.when(env));
  return s ? { status: s.to, turns: Math.max(1, Math.ceil(turns * s.turnMult(env))), reason: s.reason } : { status, turns };
}

/** 雷暴：導電離子＋水氣（vapor）→ 每回合結束落雷 k 次（合併為一筆 k 倍電系環境傷害）；電系改為恢復。 */
export function lightningStrikes(env: FieldEnvironment): number {
  const ions = pct(env, 'Cu') + pct(env, 'Li') + pct(env, 'Na');
  return ions >= 6 && (env.vapor ?? 0) >= 15 ? Math.floor(ions / 2) : 0;
}

export const ENVIRONMENT_PRESETS: Record<string, FieldEnvironment> = {
  // 以下場地原本把「水氣」記在 elements.H；水氣獨立成 vapor 後改記在 vapor，H 歸 0（沒有其他氫來源就省略）。
  env_volcano: { name: '熔岩火山口', temperature: 140, elements: { O: 32, S: 12, Mg: 3, Fe: 4 }, vapor: 4, source: '岩漿噴氣：CO₂、SO₂、水氣約 4%；大氣含氧 32%，氫氣無法游離存在' },
  env_glacier: { name: '永凍冰原', temperature: -70, elements: { F: 8, Ne: 6, O: 20 }, vapor: 20, source: '冰晶昇華：水氣約 20%；含氧 20%，氫氣無法游離存在' },
  env_stormsea: { name: '雷暴海域', temperature: 18, elements: { Na: 8, Cu: 4, Li: 3, Cl: 6, O: 20 }, vapor: 30, source: '海面蒸發：水氣約 30%、海鹽離子；含氧 20%，氫氣無法游離存在' },
  env_swamp: { name: '瘴氣沼澤', temperature: 32, elements: { Cl: 8, Hg: 4, P: 6, S: 4, O: 7, C: 10 }, vapor: 25, source: '沼澤腐植蒸氣：水氣約 25%、沼氣（碳）' },
  env_orbit: { name: '軌道殘骸帶', temperature: -20, elements: { O: 4, Fe: 15, Si: 12, Ti: 6, U: 3, Rn: 2, He: 10, Xe: 6, Ar: 20 } },
  env_sanctum: { name: '黃金聖殿', temperature: 26, elements: { Au: 10, Ag: 10, Pt: 4, Ne: 8, O: 21 } },
  env_fossil: { name: '遠古化石層', temperature: 12, elements: { C: 25, Ca: 15, Ir: 3, P: 5, Si: 10, O: 15 } },
  // 太陽系實測（大氣組成換算成元素；溫度為平均地表／1 bar 處實測值）
  env_earth: { name: '地球', temperature: 15, elements: { O: 21, Ar: 1, C: .04 }, pressure: 1, vapor: 1, source: 'N₂ 78%、O₂ 21%、Ar 0.9%、水氣約 1%' },
  env_venus: { name: '金星', temperature: 464, elements: { C: 96, S: 2 }, pressure: 92, source: 'CO₂ 96.5%、N₂ 3.5%、硫酸雲；92 atm、464 °C' },
  env_mars: { name: '火星', temperature: -63, elements: { C: 95, Ar: 2, Fe: 3, Si: 3 }, pressure: .006, source: 'CO₂ 95%、N₂ 2.8%、Ar 2%；氧化鐵沙塵' },
  // 泰坦的 H 是甲烷（CH₄）的氫，不是水氣 → 保留在 elements.H。
  env_titan: { name: '泰坦（土衛六）', temperature: -179, elements: { C: 5, H: 5 }, pressure: 1.45, source: 'N₂ 95%、CH₄ 5%（H 為甲烷的氫）；甲烷湖泊' },
  // 木星的 H 是氫氣（H₂）→ 保留在 elements.H，vapor 0。
  env_jupiter: { name: '木星雲頂', temperature: -108, elements: { H: 86, He: 13, P: .5, S: .5 }, pressure: 1, source: 'H₂ 90%、He 10%；氨與硫化氫雲、磷化氫' },
  env_io: { name: '埃歐（木衛一）', temperature: -130, elements: { S: 33, Na: 8, Cl: 4 }, pressure: 1e-9, source: 'SO₂ 稀薄大氣、鈉雲、氯化鈉；太陽系火山最活躍' },
  env_europa: { name: '歐羅巴（木衛二）', temperature: -160, elements: { O: 3, Na: 3, Cl: 3 }, pressure: 1e-12, vapor: 40, source: '冰殼下海洋、水氣 40%、O₂ 稀薄外氣層、海鹽' },
  // 賽爾號星球（依遊戲設定的地貌推定組成，溫度由組成估算）
  // 原生屬性依頁遊野生精靈分布（屬性取自 seerIndex）：
  // 克洛斯星：布布種子、仙人球、小豆芽、依依（草），皮皮（飛行），石晶晶（遠古.地面，地心）。
  // 火山星：吉爾、火炎貝、赤甲蟲、小火猴（火）。海洋星：貝爾、利牙魚、小鰭魚、伊優（水），毛毛（飛行）。
  // 雲霄星：幽浮、浮空苗、迅捷蛹、巨鐮鳥、毛毛（飛行），符婭、麗麗苗（草），莫比（地面）；甲烷礦區、雷雨。
  // 赫爾卡星：比比鼠、羅奇、利利、吉斯（電），雷娜（電.火），西塔、奇塔、卡塔、厄斯（機械）。
  env_cloth: est('克洛斯星', { O: 24, C: 3, Si: 2, He: 2 }, { insolation: 1.02, vapor: 2 }, '沼澤、林間、地心：草系、飛行系與地心的遠古地面系精靈；水氣 2%', ['草', '飛行', '地面', '遠古']),
  env_volcano_planet: est('火山星', { O: 26, S: 10, Mg: 3, Fe: 4, C: 4 }, { geothermal: 80, vapor: 2 }, '熔岩山洞：只有火系精靈棲息；火山噴氣水氣 2%', ['火']),
  env_ocean_planet: est('海洋星', { Na: 6, Cl: 5, O: 20, He: 2 }, { insolation: .97, vapor: 30 }, '深水區與海底：水系精靈，海面有飛行系；水氣 30%', ['水', '飛行']),
  env_cloud_planet: est('雲霄星', { O: 16, He: 12, C: 4, Cu: 2, Na: 2 }, { pressure: .4, insolation: 1.1, vapor: 12 }, '漂浮大陸、甲烷礦區、雷雨：飛行系為主，另有草系與地面系；水氣 12%（甲烷記在 C）', ['飛行', '草', '地面']),
  env_helka: est('赫爾卡星', { O: 10, Fe: 14, Si: 8, Ti: 4, Ar: 12, Cu: 6, Li: 3 }, { insolation: .9, geothermal: 10 }, '遺跡、荒地、機械王國：電系與機械系精靈', ['電', '機械', '火']),
};
/**
 * 玩家自訂（場地管理頁）：覆寫既有預設、或新增 env_custom_* 場地。存在 localStorage；
 * Worker／測試環境沒有 localStorage 時只用預設。戰鬥開始時把環境快照進戰況（state.fieldEnvironment），
 * 戰鬥中不再讀存檔，AI 推演與重播都用同一份資料。
 */
export const CUSTOM_ENVIRONMENTS_KEY = 'seer_custom_environments_v1';
export interface CustomEnvironmentStore { overrides: Record<string, FieldEnvironment>; custom: Record<string, FieldEnvironment> }
const SYMBOLS = new Set(Object.keys(ELEMENTS));
/** 清理一份環境資料（數值夾在合理範圍、只收週期表內的元素）；格式不符回傳 undefined。 */
export function sanitizeEnvironment(raw: unknown): FieldEnvironment | undefined {
  if (!raw || typeof raw !== 'object') return;
  const r = raw as Record<string, any>;
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 24) : '';
  const t = Number(r.temperature);
  if (!name || !Number.isFinite(t) || !r.elements || typeof r.elements !== 'object') return;
  const elements: FieldEnvironment['elements'] = {};
  let sum = 0;
  for (const [k, v] of Object.entries(r.elements)) { const n = Number(v); if (SYMBOLS.has(k) && Number.isFinite(n) && n > 0) { elements[k as ElementSymbol] = Math.min(100, Math.round(n * 100) / 100); sum += elements[k as ElementSymbol]!; } }
  // 水氣（vapor）與元素共用 100% 的額度：夾在 0–100，超出時元素等比縮放（水氣優先保留）。
  const vaporRaw = Number(r.vapor);
  const vapor = Number.isFinite(vaporRaw) ? Math.max(0, Math.min(100, Math.round(vaporRaw * 100) / 100)) : 0;
  if (vapor > 0 && sum + vapor > 100) {
    const room = Math.max(0, 100 - vapor);
    for (const k of Object.keys(elements) as ElementSymbol[]) elements[k] = Math.round(elements[k]! / sum * room * 100) / 100;
  } else if (vapor === 0 && sum > 100) for (const k of Object.keys(elements) as ElementSymbol[]) elements[k] = Math.round(elements[k]! / sum * 10000) / 100;
  const env: FieldEnvironment = { name, temperature: Math.max(-273, Math.min(2000, Math.round(t))), elements };
  if (vapor > 0) env.vapor = vapor;
  if (Number.isFinite(Number(r.pressure)) && Number(r.pressure) > 0) env.pressure = Math.min(1000, Number(r.pressure));
  if (typeof r.source === 'string' && r.source.trim()) env.source = r.source.trim().slice(0, 120);
  if (Array.isArray(r.natives)) { const n = [...new Set(r.natives.filter((t: unknown) => typeof t === 'string' && (SEER_TYPES as readonly string[]).includes(t as string)))] as string[]; if (n.length) env.natives = n.slice(0, 8); }
  return env;
}
export function readCustomEnvironments(storage?: Pick<Storage, 'getItem'>): CustomEnvironmentStore {
  const out: CustomEnvironmentStore = { overrides: {}, custom: {} };
  try {
    const st = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    const raw = JSON.parse(st?.getItem(CUSTOM_ENVIRONMENTS_KEY) || 'null');
    for (const part of ['overrides', 'custom'] as const) for (const [id, v] of Object.entries(raw?.[part] ?? {})) {
      const env = sanitizeEnvironment(v);
      if (!env) continue;
      if (part === 'overrides' ? Object.hasOwn(ENVIRONMENT_PRESETS, id) : /^env_custom_[a-z0-9]{1,16}$/.test(id)) out[part][id] = env;
    }
  } catch { /* 存檔壞掉時只用預設 */ }
  return out;
}
export function writeCustomEnvironments(store: CustomEnvironmentStore, storage?: Pick<Storage, 'setItem'>): boolean {
  try { (storage ?? localStorage).setItem(CUSTOM_ENVIRONMENTS_KEY, JSON.stringify(store)); return true; } catch { return false; }
}
/** 場地 id → 環境（玩家覆寫 > 預設；自訂場地）。 */
export function resolveEnvironment(id: string | undefined, store: CustomEnvironmentStore = readCustomEnvironments()): FieldEnvironment | undefined {
  if (!id) return;
  return store.custom[id] ?? store.overrides[id] ?? (Object.hasOwn(ENVIRONMENT_PRESETS, id) ? ENVIRONMENT_PRESETS[id] : undefined);
}
export const isEnvironmentField = (id?: string): boolean => !!id && (Object.hasOwn(ENVIRONMENT_PRESETS, id) || /^env_custom_[a-z0-9]{1,16}$/.test(id));
/** 介面用：目前生效的異常轉化與雷暴。 */
export function activeShifts(env: FieldEnvironment): StatusShift[] { return STATUS_SHIFTS.filter(s => s.when(env)); }
/** 依組成估算溫度（場地管理頁「依組成估算」按鈕）。溫室項吃 vapor，不吃 elements.H。 */
export function estimateFor(env: FieldEnvironment): number { return estimateTemperature(env.elements, { pressure: env.pressure, vapor: env.vapor }); }
/** 組成（元素＋水氣，最後補氮「其餘」）。元素與水氣共用 100% 額度。 */
export type CompositionRow = { sym: ElementSymbol | 'N' | 'vapor'; pct: number };
export function compositionOf(env: FieldEnvironment): CompositionRow[] {
  const rows: CompositionRow[] = Object.entries(env.elements).filter(([, v]) => (v || 0) > 0).map(([k, v]) => ({ sym: k as ElementSymbol, pct: v as number }));
  if ((env.vapor ?? 0) > 0) rows.push({ sym: 'vapor', pct: env.vapor! });
  rows.sort((a, b) => b.pct - a.pct);
  const rest = Math.max(0, 100 - rows.reduce((n, r) => n + r.pct, 0));
  return rest > 0 ? [...rows, { sym: 'N', pct: rest }] : rows;
}
/** 組成列顯示名稱（水氣與氮「其餘」不是元素，另外取名）。 */
export const compositionLabel = (s: CompositionRow['sym']): string => (s === 'N' ? '氮（其餘）' : s === 'vapor' ? '水氣' : ELEMENTS[s].name);
export function environmentSummary(env: FieldEnvironment): string {
  const top = compositionOf(env).filter(c => c.sym !== 'N').slice(0, 4).map(c => `${compositionLabel(c.sym)}${c.pct}%`).join('、');
  const fav = favoredTypes(env).slice(0, 4).map(x => x.type).join('、') || '無', bad = unfavoredTypes(env).slice(0, 4).map(x => x.type).join('、') || '無';
  return `${env.source ? env.source + '｜' : ''}${env.temperature}°C；${top}；主導：${fav}；不利：${bad}`;
}
/**
 * 一次推導出「填了氣體含量就會得到的效果」：估算溫度、組成、主導／不利、必定危害、
 * 生效的異常轉化、雷暴次數、摘要。純函式——不修改 env、不快取，每次都依當下數值重算，
 * 所以場地管理頁改一個元素百分比，預覽就會跟著變。
 */
export interface EnvironmentProfile {
  /** 依組成估算的溫度（estimateFor；溫室吃 vapor） */
  estimatedTemperature: number;
  /** 目前設定的溫度 °C */
  temperature: number;
  /** 組成（元素＋水氣＋氮「其餘」） */
  composition: CompositionRow[];
  /** 主導屬性（可多個，由強到弱） */
  favored: { type: string; value: number }[];
  /** 不利屬性（可多個，由弱到強） */
  unfavored: { type: string; value: number }[];
  /** 必定觸發的環境危害（以「普通」屬性推算，即沒有任何免疫） */
  hazards: { status: string; turns: number }[];
  /** 生效的異常轉化 */
  shifts: StatusShift[];
  /** 每回合落雷次數（合併一筆結算） */
  lightning: number;
  /** 一句摘要（與 environmentSummary 相同） */
  summary: string;
}
export function deriveEnvironmentProfile(env: FieldEnvironment): EnvironmentProfile {
  return {
    estimatedTemperature: estimateFor(env),
    temperature: env.temperature,
    composition: compositionOf(env),
    favored: favoredTypes(env),
    unfavored: unfavoredTypes(env),
    hazards: hazardsFor(env, '普通'),
    shifts: activeShifts(env),
    lightning: lightningStrikes(env),
    summary: environmentSummary(env),
  };
}

/** AI 產生場地的指示（伺服器端點與「複製提示詞」共用）。 */
export const ENVIRONMENT_AI_INSTRUCTIONS = `你是賽爾號對戰模擬器的場地設計師。依描述設計一個場地環境，只輸出 JSON：
{"name":"場地名（12 字內）","temperature":溫度°C,"pressure":氣壓atm,"vapor":水氣體積%,"elements":{"元素符號":體積百分比,...},"natives":["當地精靈屬性",...],"source":"組成依據（一句）"}
規則：elements 只能用 ${Object.keys(ELEMENTS).join('、')}；elements 與 vapor 合計不超過 100（其餘視為氮）；O 只算游離氧，二氧化碳記在 C；
水氣（H₂O）記在 vapor，氫氣（H₂）才記在 H；甲烷的氫記在 H、碳記在 C。
參考真實科學（大氣組成、地質、化學）推定，溫度要符合組成與地貌。
元素對應屬性：${Object.entries(ELEMENTS).map(([k, v]) => `${k}→${Object.keys(v.types).join('/')}`).join('；')}；水氣（vapor）→${Object.keys(VAPOR_AFFINITY).join('/')}。`;
