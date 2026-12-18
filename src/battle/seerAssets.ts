// 賽爾號資源對應：精靈頭像/全身圖、屬性圖標（資料來源：SeerAPI api-data / seer-unity-assets）
// 圖片一律經由本機伺服器 /seer/* 取得：public/seer → 使用者 pet/、系/ 資料夾 → 快取 → 遠端（自動快取）
import type { Elf } from "../types";
import { battleTypeParts } from '../utils/typeQuery';
import { appearanceElf } from './illusionPresentation';
import {selectedElfSkin} from '../data/elfSkins';

export interface SeerIndex {
  /** 正規化名稱 → [[寵物ID, 屬性組合ID, 圖片旗標(1=頭像,2=全身)]] */
  pets: Record<string, [number, number, number][]>;
  /** 單屬性名稱 → 屬性ID */
  types: Record<string, number>;
  /** "主ID|副ID" → 屬性組合ID（圖標檔名） */
  combos: Record<string, number>;
}

let indexCache: SeerIndex | null = null;
let indexPromise: Promise<SeerIndex> | null = null;
const listeners = new Set<() => void>();

export function getSeerIndex(): SeerIndex | null { return indexCache; }
export function loadSeerIndex(): Promise<SeerIndex> {
  if (indexCache) return Promise.resolve(indexCache);
  if (!indexPromise) {
    indexPromise = import("../data/seerIndex.json").then((m: any) => {
      indexCache = (m.default || m) as SeerIndex;
      listeners.forEach(fn => fn());
      return indexCache!;
    }).catch(error => { indexPromise = null; throw error; });
  }
  return indexPromise;
}
export function onSeerIndexLoaded(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

const VARIANTS: [string, string][] = [["祕", "秘"], ["裏", "裡"], ["爲", "為"], ["衆", "眾"], ["啓", "啟"], ["峯", "峰"], ["剋", "克"], ["咤", "吒"]];
export function normalizeName(n: string): string {
  let s = (n || "").replace(/[\s.·・•‧。．\-_]/g, "");
  for (const [a, b] of VARIANTS) s = s.split(a).join(b);
  return s;
}
function normalizeKeyed(idx: SeerIndex, key: string) {
  return idx.pets[key] || idx.pets[key.split("秘").join("祕")];
}

/** 依名稱找出可用的寵物ID（含同名前置型態），依優先序排列 */
/** 指定圖像（名稱 → 官方寵物 ID）：沒有官方圖或名稱對不上時使用 */
export const SEER_ID_OVERRIDES: Record<string, number> = {
 [normalizeName("魔化.瑞爾斯")]: 3094,
 [normalizeName("不滅.艾恩斯")]: 3467,
 [normalizeName("毀滅之神.莫迪西斯")]: 2205,
 [normalizeName("赫爾卡星魂")]: 2824,
 [normalizeName("滄桑移壤·納多雷")]: 88,
 [normalizeName("終焉戰神.蓋亞")]: 261,
 [normalizeName("炫彩山之神.迪符特")]: 3590,
 [normalizeName("月鈴極樂·奈尼芬多")]: 264,
 [normalizeName("聖光天馬.珀伽索斯")]: 999,
 [normalizeName("難違天律.天邪龍王")]: 2652,
 [normalizeName("趙雲")]: 4421, // 赤膽游龍·趙雲（SeerAPI）
 [normalizeName("晻藹夜靈.布萊克")]: 3539, // 使用者指定沿用混沌·布萊克立繪與動作
 [normalizeName("虯螭淵玄.索蘭特")]: 3536, // 借用暗之龍裔·索蘭特
 [normalizeName("暴亂·格勞瑞")]: 3994, // 暴亂·格勞瑞（SeerAPI）
 [normalizeName("聖靈奧斯卡")]: 1400599, // 皮膚599 創界衣缽·奧斯卡（使用者指定預設外觀；本體 3425）
 [normalizeName("啟靈元神")]: 1400396, // 2026-12-05 使用者指定：夏日风情·启灵元神（原皮 3986 不使用）
 [normalizeName("起始災厄.潘朵拉")]: 1400893, // 2026-11-30 使用者指定：最新皮膚夜宴餘杯·潘多拉（本體 3396 不使用）
 [normalizeName("無序·怒殛")]: 925, // 2026-11-30 使用者指定：古爾扎迪進化，使用相同立繪
  '御天龍神·哈莫': 3809, // 本機 SeerAPI 索引：龍神哈莫，不冒用其他型態。
  "天蓬元帥八戒": 1536,            // 使用者指定：菲爾蓬格
  "混濁海妖.布林克克": 359,        // 布林克克（原版）
  "治癒·龍魂再臨": 4586,    // 空元行者
  "恐懼的化身·咤克斯": 5010,       // 舊版吒克斯「恐懼的化身」外觀（Seer 靜態圖資）
  "湮滅之主・咤克斯": 4762,        // 湮滅之主吒克斯（官方）
  "變革·馬爾修斯": 3393,           // 馬爾修斯（最新型態）
  "帝皇之盾": 3404,                // 帝皇之鉞
  "六界神王": 3045,                // SeerAPI 正式名稱「六界神王」；4032 是另一隻「六界御神」
  "星核寰宇·艾斯菲亞": 79,          // SeerAPI 艾斯菲亞
  "星軌重構·艾斯菲格": 418,          // SeerAPI 艾斯菲格
  "邪靈主宰·摩哥斯": 3561,           // SeerAPI 邪靈主宰·摩哥斯
  // 幻域精靈競技場的自創型態：以索引中的最近名稱作暫用圖，缺圖仍走既有 fallback。
  "無為龍者": 4661,                // 無為覺者
  "龍錄天鋒": 4903,                // 帝錄天鋒
  "無極聖武": 4800,                // 無極聖武
  // 2026-10-31：岳峙淵渟.卡修斯 —— 靜態立繪沿用「聖地卡修斯」(3568)；
  // 原版卡修斯 (798) 作為第二皮膚，由 elfSkins 切換。
  "岳峙淵渟.卡修斯": 3568,
  "命運龍輪 莫伊萊": 4275,        // 命運之輪莫伊萊
};

/** 戰鬥場景專用立繪比例。大型首領立繪放在資訊卡下層，避免遮住戰鬥資料。 */
export type BattleSpriteProfile = {
  framing?: 'colossal';
  /** 首領多出來的高度往下沉的比例（1 = 全部往下，頭頂留在場地上緣）。 */
  sink?: number;
  heightRatio?:number;
  /** 巨型構圖向畫面外移動的距離，以完整不透明高度為單位；P1/P2 對稱。 */
  outward?:number;
  width?: string;
  height?: string;
  scale?: number;
};

export const BATTLE_SPRITE_PROFILES: Record<string, BattleSpriteProfile> = {
  // 2026-10-27 使用者確認湮滅之主的巨型構圖：靠外側、保留巨大體量，允許外圍裁切。
  // 4762 的煙霧範圍比本體大；三化身本體較飽滿，因此分開校準，不能照抄相同倍數。
  [normalizeName("恐懼的化身·咤克斯")]: { framing:'colossal',heightRatio:1.65,sink:.7,outward:.12 },
  [normalizeName("湮滅之主・咤克斯")]: { framing:'colossal',heightRatio:2.65,sink:.55,outward:.27 },
};

export function battleSpriteProfile(name: string, bodySrc?:string): BattleSpriteProfile | null {
  // 滅戰神決：以本體體量構圖，允許外圍星環裁切；不套用咤克斯的沉降與外移數值。
  if(bodySrc?.endsWith('/seer/body/4766.png'))return {framing:'colossal',heightRatio:1.65,sink:.35,outward:.04};
  if(bodySrc?.endsWith('/elf-art/zhakesi_fear_body.png'))return BATTLE_SPRITE_PROFILES[normalizeName('恐懼的化身·咤克斯')];
  return BATTLE_SPRITE_PROFILES[normalizeName(name || "")] || null;
}

/**
 * 依實際立繪方向標註。Seer 的戰鬥全身素材多數原生朝左；正面素材與
 * 專案自訂立繪另外標記，避免用單一方向盲目翻轉整個名冊。
 */
export type SpriteFacing = "left" | "right" | "front";
/**
 * 2026-10-26 朝向規則（使用者裁定）：
 * - facing 只描述「原始素材」朝哪邊；front 不是「未驗證」的預設值。
 * - front 的語意是「兩側都不鏡射」，所以 front 必須是真的正面／放射對稱，
 *   否則 P1/P2 會同向、直接違反面對面。每一筆 front 都要有視覺證據。
 * - 沒有視覺證據時不得記 front，也不得直接上場；補核對前先以 left 暫存並在 FRONT_EVIDENCE 留紀錄。
 */
export const STATIC_FRONT_EVIDENCE: Record<string, string> = {
  '/seer/body/88.png': '已查看 public/seer/body/88.png 與 .seer-cache/new-ten-animation-shots/static-contact.png：納多雷靜態為正面對稱造型，原生動作另以朝右核對。',
  '/seer/body/3536.png': '2026-11-21 已查看 SeerAPI 原圖 pet/body/3536.png：暗之龍裔·索蘭特雙翼左右對稱展開、頭部正面，無側向。',
  '/seer/body/3425.png': '2026-11-16 已查看 SeerAPI 原圖 pet/body/3425.png：聖靈守護奧斯卡正面站姿，左右三色光球對稱，無側向。',
  '/seer/body/1400334.png': '2026-11-30 已查看 SeerAPI 原圖 pet/body/1400334.png：災厄萌妃Q版正面站姿，雙翼與光環左右對稱，臉朝正前。',
  '/seer/body/925.png': '2026-11-30 已查看 SeerAPI 原圖 pet/body/925.png：古爾扎迪岩石身軀正面，雙肩與雙拳左右對稱。',
  '/seer/body/4000.png': '2026-12-05 已查看 SeerAPI 原圖 pet/body/4000.png：薇爾詩主體正面懸浮，四個分身與星環環繞，臉朝正前。',
  '/seer/body/1400837.png': '2026-12-05 已查看 SeerAPI 原圖 pet/body/1400837.png：於生命中得見·薇爾詩坐於樹前正面構圖，臉朝正前。',
  '/seer/body/1400427.png': '2026-12-05 已查看 SeerAPI 原圖 pet/body/1400427.png：冬雪感召·启灵元神正面站姿，禮服與冰晶左右對稱，臉朝正前略偏。',
  '/elf-art/unknown_myth_ghost_body.png': '已查看 public/elf-art/unknown_myth_ghost_body.png：正面鬼影，無左右側向；原圖與雙方截圖見 review-20261026/static-custom.txt。',
  '/elf-art/unknown_myth_ghost_body.webp': '2026-11-29 由 unknown_myth_ghost_body.png 無損比例轉 WebP（效能），畫面與朝向同原圖：正面鬼影。',
};
export const BATTLE_SPRITE_FACING: Record<string, SpriteFacing> = {
  [normalizeName("悲歌.索比拉特")]: "left",
  [normalizeName("帝皇之盾")]: "left",
  [normalizeName("天蓬元帥八戒")]: "left",
  [normalizeName("皮特薩拉羅")]: "left",
  [normalizeName("布萊克")]: "left",
  [normalizeName("譜尼")]: "left",
  [normalizeName("星光·魔焰猩猩")]: "left",
  [normalizeName("混濁海妖.布林克克")]: "left",
  // Seer body 177 的巴弗洛立繪為斜側朝左，不是正面；P1 需鏡射，P2 保留原向。
  [normalizeName("鎮魂.巴弗洛")]: "left",
  [normalizeName("誑獅魔軀.魔獅迪露")]: "left",
  [normalizeName("聖靈譜尼")]: "left",
  [normalizeName("星光·魯斯王")]: "left",
  [normalizeName("星光·雷納多")]: "left",
  [normalizeName("星光·麗莎布布")]: "left",
  [normalizeName("冰魄·柯爾德")]: "left",
  [normalizeName("柯爾霍德")]: "left",
  [normalizeName("聖光斯嘉麗")]: "left",
  [normalizeName("混沌·布萊克")]: "left",
  // 已重新查看3393原始全身圖：頭部鼻／眼／口朝畫面左，P1需鏡射。
  [normalizeName("變革·馬爾修斯")]: "left",
  [normalizeName("人皇·帝辛")]: "left",
  [normalizeName("蟲后·奧佩婭")]: "left",
  [normalizeName("眾神之父·奧丁")]: "left",
  [normalizeName("皮皮")]: "left",
  [normalizeName("治癒·龍魂再臨")]: "left",
  [normalizeName("無序.六刃")]: "right",
  [normalizeName("無序·蝕言")]: "left",
  [normalizeName("湮滅之主・咤克斯")]: "left",
  [normalizeName("恐懼的化身·咤克斯")]: "left",
  [normalizeName("無序.墜星")]: "left",
  [normalizeName("蓓麗安特")]: "left",
  [normalizeName("怒濤·滄嵐")]: "left",
  [normalizeName("異境神霆·雷伊")]: "left",
  // 逐圖核對 body 79／418／3809：三者皆斜側朝左，P1 鏡射、P2 原圖。
  [normalizeName("星核寰宇·艾斯菲亞")]: "left",
  [normalizeName("星軌重構·艾斯菲格")]: "left",
  [normalizeName("御天龍神·哈莫")]: "left",
  [normalizeName("邪靈主宰·摩哥斯")]: "left",
  [normalizeName("六界神王")]: "left",
  [normalizeName("聖靈邁爾斯")]: "left",
  [normalizeName("無為龍者")]: "left",
  [normalizeName("龍錄天鋒")]: "left",
  [normalizeName("無極聖武")]: "left",
  [normalizeName("命運龍輪 莫伊萊")]: "left",
  // 2026-11-01 重新核對（放大 3568／798 全身圖＋以正式播放器逐側渲染兩款原生動畫對照）：
  // 預設外觀聖地卡修斯 3568 近乎正面，但頭冠／面甲略轉向畫面左、前腳跨向左、尾巴垂在右後，
  // 且與原生動畫（明確朝右的弓步）互為鏡像 → 登記 left（微偏，非明確側面）。
  // 原版卡修斯 798 為左偏 3/4（見 BODY_SOURCE_FACING）。兩者都不是 front，不使用 front 證據。
  [normalizeName("岳峙淵渟.卡修斯")]: "left",
};

// 同名精靈的備用型態可能具有不同朝向，以實際載入的素材為準。
export const BODY_SOURCE_FACING: Record<string, SpriteFacing> = {
 // 神代三主寵：依 SeerAPI 透明 PNG 的口鼻、頭眼逐張核對為左；動畫另驗。
 '/seer/body/4976.png':'left','/seer/body/4977.png':'left','/seer/body/4978.png':'left',
 // 赫爾墨斯兩套原始 PNG 都朝左；原生動畫另經離線逐幀核對為朝右。
 '/seer/body/2102.png':'left','/seer/body/3420.png':'left',
 // 2026-12-03：逐張檢視 SeerAPI 原圖；人物頭眼朝畫面左側，萌皮亦獨立核對。
 '/seer/body/3529.png':'left','/seer/body/1400299.png':'left','/seer/body/1400239.png':'left',
 // 2026-11-26 source PNGs reviewed independently of the native animation facing.
 '/seer/body/4377.png':'left','/seer/body/1400473.png':'left','/seer/body/1400467.png':'left',
 // 2026-11-10 官方原始PNG逐圖核對；原生動畫另依播放器方向表。
 "/seer/body/88.png": "front",
 "/seer/body/261.png": "left",
 "/seer/body/264.png": "left",
 "/seer/body/999.png": "left",
 "/seer/body/2205.png": "left",
 "/seer/body/2652.png": "left",
 "/seer/body/4421.png": "right", // 2026-11-21 以正式預覽頁 P1／P2 靜態與 4421.pet 待機對照：姿勢與原生待機（朝右）一致，槍尖朝右下；P2 鏡射後面對面
 "/seer/body/1400748.png": "left", // 2026-11-21 逐圖核對：持槍朝畫面左（滄浪龍吟）
 "/seer/body/1400887.png": "left", // 2026-11-21 逐圖核對：龍首朝畫面左（聖貫宙合）
 "/seer/body/3536.png": "front", // 2026-11-21 逐圖核對：雙翼展開正面站姿
 "/seer/body/3994.png": "left", // 2026-12-11 逐圖核對：頭／眼朝畫面左；動畫 .pet 待機朝右，兩者分開登記
 "/seer/body/1400599.png": "left", // 2026-11-16 逐圖核對：頭部朝畫面左
 "/seer/body/1400396.png": "right", // 2026-12-05 逐圖核對：臉與視線朝畫面右（夏日风情·启灵元神）
 "/seer/body/1400427.png": "front", // 2026-12-05 逐圖核對：正面站姿（冬雪感召·启灵元神）
 "/seer/body/4000.png": "front", // 2026-12-05 逐圖核對：正面懸浮（薇爾詩）
 "/seer/body/1400837.png": "front", // 2026-12-05 逐圖核對：正面坐姿（於生命中得見·薇爾詩）
 // 2026-12-07 逐圖核對聖光·莫妮卡四款立繪：頭眼與腳尖皆偏畫面左、長髮衣擺向右飄，
 // 四張都是明確側面朝左（不是正面對稱），故一律 left：P1 翻、P2 不翻。
 "/seer/body/3711.png": "left", // 原皮 聖光莫妮卡
 "/seer/body/1400819.png": "left", // 皮膚 819 莫妮卡（官方 CDN 目前 404，先依 SeerAPI 圖鑑立繪登記）
 "/seer/body/1400286.png": "left", // 皮膚 286 云端少女·莫妮卡
 "/seer/body/1400813.png": "left", // 皮膚 813 燕归青野·莫妮卡
 "/seer/body/1400893.png": "left", // 2026-11-30 逐圖核對：身體與持杯手偏向畫面左（夜宴餘杯·潘多拉）
 "/seer/body/1400334.png": "front", // 2026-11-30 逐圖核對：Q版正面對稱（災厄萌妃）
 "/seer/body/925.png": "front", // 2026-11-30 逐圖核對：岩石身軀正面對稱（古爾扎迪）
 "/seer/body/3407.png": "left",
 "/seer/body/4125.png": "left",
 "/seer/body/4515.png": "left",
 "/seer/body/1400551.png": "left",
 "/seer/body/3425.png": "front", // 2026-11-16 逐圖核對：正面站姿（原版聖靈守護奧斯卡）
 "/seer/body/2824.png": "left",
 "/seer/body/3094.png": "left",
 "/seer/body/3467.png": "left",
 "/seer/body/3590.png": "left",
 "/seer/body/4766.png": "left",
  // 已核對 70.pet 待機／頭部：原生動畫朝右，與普通雷伊靜態圖分別登記。
  "/elf-skins/rey-thunder-dragon-v1.png": "right", // 已查看原圖：金色本體頭部朝右。
  "/seer/body/70.png": "left", // 已查看本機原圖：頭部朝左；兩隻自訂雷伊共用。
  "/elf-art/jiuqing_body.png": "left", // BWIKI留檔原圖：頭部、眼睛與伸手指向畫面左側。
  // 2026-10-12逐圖核對4937：三眼機械頭／口部朝畫面左；P1鏡射、P2保留。
  "/seer/body/4937.png": "left",
  "/elf-art/unknown_myth_ghost_body.png": "front",
  "/elf-art/unknown_myth_ghost_body.webp": "front", // 同一張圖的 WebP 版本
  "/elf-art/emperor_dixin_body.png": "left",
  "/elf-art/wuxu_liuren_body.png": "right", // 2026-11-05 使用者核對：原抱胸圖朝右；動作待機已另行正規化為朝左。
  "/elf-art/wuxu_shiyan_body.png": "left",
  // 已查看原始全身圖：墜星頭／槍口朝左，雷伊頭部斜朝左；直接path與幻化也共用此方向。
  "/elf-art/wuxu_zhuixing_body.png": "left",
  "/elf-art/otherworld_thunder_rey_body.png": "left",
  // 已查看本機body快取：2648咤克斯頭／口朝左；備用圖也不能因直接path失去方向。
  "/seer/body/2648.png": "left",
  "/seer/body/3809.png": "left", // 御天龍神·哈莫：頭角與吻部朝左。
  // 2026-11-01 逐張放大核對：3568 聖地卡修斯：頭冠與面甲略朝畫面左、前腳跨向左、尾巴在右後（近正面微偏左）；
  // 798 原版卡修斯：臉、眼睛、額頭寶石與雙腳爪偏向畫面左側、尾巴捲向右後方（左偏 3/4）。兩者原圖皆 left：P1 翻、P2 不翻。
  "/seer/body/3568.png": "left",
  "/seer/body/798.png": "left",
  // 3665：看原圖頭部，臉與雙肩朝畫面左（斜側），不是正面對稱。
  "/seer/body/3665.png": "left",
  "/elf-art/zhakesi_fear_body.png": "right", // 三化身共用這張官方立繪；差別在動作素材的顏色變體。
  ...Object.fromEntries([10,1204,177,187,2647,2844,303,306,309,3098,3404,343,3432,3456,359,3626,3740,3886,4647,4648,4649,4762,5000,875].map(id => [`/seer/body/${id}.png`, "left" as SpriteFacing])),
  // 2648 咤克斯：紫眼在臉左側、長背鰭在右 → 朝畫面左，原登記正確（2026-10-26 看全身圖複核）。
  // 2026-10-28 使用者實機裁定：次元龍「靜態圖」原本方向是正確的，只有原生動畫方向錯；
  // 因此靜態 4586 保持 left（不動），只有動畫 dimensionDragon 改成 right。
  ...Object.fromEntries([300,3539,4586,4643,1536].map(id => [`/seer/body/${id}.png`, "left" as SpriteFacing])),
  "/seer/body/3393.png": "left",
  // 2026-10-26 看原圖改：2882／3105／4032／3045 都是斜側朝左，不是正面圖。
  ...Object.fromEntries([3105,4032,2882,3045].map(id => [`/seer/body/${id}.png`, "left" as SpriteFacing])),
  ...Object.fromEntries([79,418,3809,3561].map(id => [`/seer/body/${id}.png`, "left" as SpriteFacing])),
  // 2026-10-26 補齊 .seer-cache 有、public 漏掉的立繪：逐張看原圖頭部特寫核對朝向後登記。
  // 其中 2648（咤克斯）頭口朝右、3809（御天龍神·哈莫）朝左，其餘皆朝左；未登記就等於「未核對」，
  // 依規範不能沿用同名精靈的舊方向，所以逐個 URL 寫明。
  "/seer/body/1000.png": "left",
  "/seer/body/2656.png": "left",
  "/seer/body/3005.png": "left",
  "/seer/body/3020.png": "left",
  "/seer/body/3580.png": "left",
  "/seer/body/3808.png": "left",
  "/seer/body/3870.png": "left",
  "/seer/body/4188.png": "left",
  "/seer/body/4249.png": "left",
  "/seer/body/4313.png": "left",
  "/seer/body/4432.png": "left",
  "/seer/body/4557.png": "left",
  "/seer/body/4590.png": "left",
  "/seer/body/4620.png": "left",
  "/seer/body/4621.png": "left",
  "/seer/body/4642.png": "left",
  "/seer/body/4891.png": "left",
  "/seer/body/4940.png": "left",
  // 幻域競技場四張立繪（2026-10-26 逐張看原圖重新核對）：
  // 4661 無為龍者、4800 無極聖武的鼻吻與下顎朝畫面右；4275 命運龍輪·莫伊萊、4903 龍錄天鋒朝畫面左。
  "/seer/body/4661.png": "left",
  "/seer/body/4800.png": "left",
  "/seer/body/4275.png": "left",
  "/seer/body/4903.png": "left",
};

/** 只有 ElfAvatar 會直接載入的 URL/資料網址才算自訂圖片；內建美術 key（如 otherworld_thunder_rey）仍使用方向表。 */
export function hasRenderableElfImagePath(path?: string): boolean {
  return !!path && /^(\/|https?:|data:)/.test(path);
}

/**
 * 未核對的素材用什麼方向？
 * 未核對與正面是不同狀態。未知來源回傳 undefined、不猜翻轉；
 * 不能用「官方多朝左」或名稱舊登記替陌生圖裁定，也不能宣稱已面對面。
 */
export const UNVERIFIED_FACING: undefined = undefined;

/** 唯一座標基準：P1在畫面左側→朝右；P2在右側→朝左。不得各畫面自行取反。 */
export function mirrorSourceFacing(facing: SpriteFacing | undefined, side: "p1" | "p2"): boolean {
  if (!facing) return false;
  if (facing === "front") return false;
  return facing !== (side === "p1" ? "right" : "left");
}

/**
 * 原生動畫素材的朝向登記在 petAnimationAssets（55 kB）；2026-12-12 改由該模組載入時自行登記，
 * 首頁不必為了這張表把整份動畫資產清單帶進初始 JS。用到動畫素材時該模組必定已載入。
 */
export function registerAnimationFacings(entries: Record<string, SpriteFacing>) {
  for (const [id, facing] of Object.entries(entries)) BODY_SOURCE_FACING[`/api/pet-animations/bundle/${id}`] = facing;
}
export function resolveSpriteFacing(name: string, hasCustomPath = false, source?: string): SpriteFacing | undefined {
  if (source) return BODY_SOURCE_FACING[source] ?? UNVERIFIED_FACING;
  if (hasCustomPath) return UNVERIFIED_FACING;
  const byName = BATTLE_SPRITE_FACING[normalizeName(name || "")];
  if (byName) return byName;
  // 自訂／使用者圖：沒有任何登記就無法核對，同樣不得用 front 交差。
  return UNVERIFIED_FACING;
}

/** 原圖方向只記一次；實際素材優先，未核對不猜鏡射，非戰鬥頭像不使用此函式。 */
export function shouldMirrorBattleSprite(name: string, side: "p1" | "p2", hasCustomPath = false, source?: string): boolean {
  // 咤克斯三化身共用官方立繪，原圖朝右；只在沒有指定素材時套用。
  if (!source && !hasCustomPath && normalizeName(name) === normalizeName("恐懼的化身·咤克斯")) {
    return mirrorSourceFacing("right", side);
  }
  return mirrorSourceFacing(resolveSpriteFacing(name, hasCustomPath, source), side);
}

/** 依精靈身高縮放立繪；極端哨兵值改由場景比例設定控制。 */
export function battleSpriteScale(name: string, rawHeight: number): number {
  const heightScale = !Number.isFinite(rawHeight) || rawHeight <= 0 || rawHeight >= 10000
    ? 1
    : Math.min(1.85, Math.max(0.68, Math.sqrt(rawHeight / 180)));
  return heightScale * (battleSpriteProfile(name)?.scale ?? 1);
}

/** 自訂美術（public/elf-art/{key}_head.png / _body.png），優先於官方圖 */
export const CUSTOM_ART: Record<string, string> = {
  "九青": "jiuqing",
  "無序墜星": "wuxu_zhuixing",
  "無序蝕言": "wuxu_shiyan",
  "無序六刃": "wuxu_liuren",
  "異境神霆雷伊": "otherworld_thunder_rey",
  // 2026-10-22：帝辛原本不在這裡，導致 petImageUrls 取不到 emperor_dixin_head.png，
  // 頭像位置只好退回「無圖」或全身圖。
  // 注意：這裡的 key 是 normalizeName 之後的名字（會去掉 · 與空白），
  // 所以寫「人皇帝辛」而不是「人皇·帝辛」。
  "人皇帝辛": "emperor_dixin",
};

/** 只替換戰鬥全身立繪；恐懼化身的頭像維持既有來源。 */
const CUSTOM_BODY_ART: Record<string, string> = {
  [normalizeName("人皇·帝辛")]: "emperor_dixin",
  [normalizeName("恐懼的化身·咤克斯")]: "zhakesi_fear",
 [normalizeName("憤怒的化身·咤克斯")]: "zhakesi_fear",
 [normalizeName("貪婪的化身·咤克斯")]: "zhakesi_fear",
};

export function resolvePetIds(elf: Pick<Elf, "name" | "id"> & { seerId?: number | string }, kind: "head" | "body" = "head"): number[] {
  const idx = indexCache;
  const out: number[] = [];
  const push = (n: number) => { if (Number.isFinite(n) && n > 0 && !out.includes(n)) out.push(n); };
  if (elf.seerId != null && elf.seerId !== "") push(Number(elf.seerId));
  const ov = SEER_ID_OVERRIDES[elf.name || ""] || SEER_ID_OVERRIDES[normalizeName(elf.name || "")];
  if (ov) push(ov);
  if (!idx) return out;
  const flag = kind === "head" ? 1 : 2;
  const full = normalizeName(elf.name || "");
  // 名稱候選：全名 → 以分隔符切開後的各段（後段優先，例：悲歌.索比拉特 → 索比拉特）
  const parts = (elf.name || "").split(/[.·・•‧]/).map(s => normalizeName(s)).filter(Boolean);
  const candidates = [full, ...parts.slice().reverse()];
  // 名稱含空白時（例：命運龍輪 莫伊萊）也試最後一個詞
  const lastWord = (elf.name || "").trim().split(/\s+/).pop();
  if (lastWord && lastWord !== elf.name) candidates.push(normalizeName(lastWord));
  for (const key of candidates) {
    const list = normalizeKeyed(idx, key);
    if (!list || !list.length) continue;
    // 若應用內 ID 剛好就是同名寵物 ID，優先
    const own = list.find(e => String(e[0]) === String(elf.id));
    if (own && (own[2] & flag)) push(own[0]);
    // 同名多型態：取最早（前置）型態
    list.filter(e => e[2] & flag).sort((a, b) => a[0] - b[0]).forEach(e => push(e[0]));
  }
  return out;
}

export function petImageUrls(elf: Pick<Elf, "name" | "id"> & { seerId?: number | string }, kind: "head" | "body" = "head"): string[] {
  elf = appearanceElf(elf);
  const name = normalizeName(elf.name || "");
  // 2026-10-22：帝辛已補上 _head.png，移除「頭像用全身圖」的特例。
  // 那個特例會讓頭像位置顯示整張立繪，看起來像破圖。
  const art = kind === "body" ? (CUSTOM_BODY_ART[name] || CUSTOM_ART[name]) : CUSTOM_ART[name];
  const skin=selectedElfSkin(elf);
  const skinUrl=skin&&(kind==='body'?skin.body:skin.head||skin.body);
  const urls = [...(skinUrl?[skinUrl]:[]),...(art ? [`/elf-art/${art}_${kind}.png`] : []), ...resolvePetIds(elf, kind).map(id => `/seer/${kind}/${id}.png`)];
  // 全身圖缺圖時退回頭像
  // 全身圖缺圖時不以方形頭像替代（會擋住背景），改由 ElfAvatar 顯示圓形頭像
  return urls;
}

// ── 屬性
export function splitTypes(type: string): string[] {
  if (isNoneType(type) || type === '未知') return [];
  return battleTypeParts(type);
}
const toIndexType = (t: string) => t === '神秘' ? '神祕' : t;

/** 回傳官方屬性組合圖標 ID（找不到回傳 null） */
export function typeComboId(type: string): number | null {
  const idx = indexCache;
  if (!idx) return null;
  const parts = splitTypes(type);
  if (!parts.length) return null;
  const ids = parts.map(p => idx.types[toIndexType(p)]);
  if (ids.some(v => v == null)) return null;
  if (ids.length === 1) return idx.combos[`${ids[0]}|`] ?? ids[0];
  const k1 = `${ids[0]}|${ids[1]}`, k2 = `${ids[1]}|${ids[0]}`;
  return idx.combos[k1] ?? idx.combos[k2] ?? null;
}

/** 屬性圖標網址候選：官方組合 → 使用者「系」資料夾 */
/** 無屬性（含屬性技能誤填「屬性」）→ 官方 pettype/prop.png */
export const isNoneType = (type?: string) => !type || ["無屬性", "无属性", "屬性", "--", "無"].includes(type.replace(/系$/, ""));
/** public/seer/xi 目前的檔案（新增圖檔時同步加入）。 */
export const XI_FILES = new Set(["機械.暗影", "混沌.水系", "混沌.電系", "神秘.電系", "邪靈.戰鬥系", "超能.遠古系", "遠古.超能系"]);

export function typeIconUrls(type: string): string[] {
  if (isNoneType(type)) return ["/seer/type/prop.png"];
  const parts = splitTypes(type);
  if (!parts.length) return [];
  const urls: string[] = [];
  // 使用者提供的遠古／超能雙系圖標，兩種書寫順序共用同一個來源。
  if(parts.length===2&&parts.includes('遠古')&&parts.includes('超能'))urls.push(`/seer/xi/${encodeURIComponent('超能.遠古系')}.png`);
  // 使用者提供的清晰混沌·電原圖優先；版本鍵避免沿用舊的低解析快取。
  if(parts.length===2&&parts.includes('混沌')&&parts.includes('電'))urls.push(`/seer/xi/${encodeURIComponent('混沌.電系')}.png?v=b0b02cf6`);
  const combo = typeComboId(type);
  if (combo != null) urls.push(`/seer/type/${combo}.png`);
  // 使用者「系」資料夾（public/seer/xi）：只引用實際存在的檔案，避免逐一試錯產生 404。
  const orders = parts.length > 1 ? [parts, [...parts].reverse()] : [parts];
  for (const o of orders) for (const name of [o.join(".") + "系", o.join("."), o.join("") + "系"]) {
    if (XI_FILES.has(name)) urls.push(`/seer/xi/${encodeURIComponent(name)}.png`);
  }
  return urls;
}
