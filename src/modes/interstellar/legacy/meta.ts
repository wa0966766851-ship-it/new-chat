/**
 * 舊版星際探索（v1）永久進度：與星蝕迴廊（v2）隔離（2026-12-04）。
 *
 * 歷史上 v1 與 v2 共用 INTERSTELLAR_META，兩邊的等級／經驗／收藏會互相覆蓋。
 * v1 改用自己的 INTERSTELLAR_LEGACY_META；首次進入時從 v2 的 INTERSTELLAR_META
 * 唯讀複製一份初始值（不清除、不寫回 v2），避免既有玩家遺失舊進度。
 */
import type { Elf } from '../../../types';

export const LEGACY_META_KEY = 'INTERSTELLAR_LEGACY_META';
export const V2_META_KEY = 'INTERSTELLAR_META';
export const LEGACY_RUN_KEY = 'INTERSTELLAR_ACTIVE_RUN';
/** 對戰返回標記（仿 v2 ECLIPSE_RETURN）：從戰鬥回來時直接進 Run 並顯示結算。 */
export const LEGACY_BATTLE_RETURN_KEY = 'LEGACY_BATTLE_RETURN';

export function markLegacyBattleReturn(storage: Pick<Storage, 'setItem'>): void {
  try { storage.setItem(LEGACY_BATTLE_RETURN_KEY, '1'); } catch { /* 無 storage */ }
}
/** The outer multi-mode hub must inspect without consuming the inner hub's return marker. */
export function hasLegacyBattleReturn(storage:Pick<Storage,'getItem'>):boolean{
 try{return storage.getItem(LEGACY_BATTLE_RETURN_KEY)==='1';}catch{return false;}
}
export function consumeLegacyBattleReturn(storage: Pick<Storage, 'getItem' | 'removeItem'>): boolean {
  try {
    const back = storage.getItem(LEGACY_BATTLE_RETURN_KEY) === '1';
    if (back) storage.removeItem(LEGACY_BATTLE_RETURN_KEY);
    return back;
  } catch { return false; }
}

export interface LegacyMeta {
  exp: number;
  level: number;
  lastLayerReached: number;
  unlockedEquips: string[];
}

const DEFAULT_META: LegacyMeta = { exp: 0, level: 1, lastLayerReached: 0, unlockedEquips: ['morning_star', 'zhandou_aihaozhe'] };

/** 只讀取 v1 自己的 key，不碰 v2。 */
export function loadLegacyMeta(storage: Pick<Storage, 'getItem'>): LegacyMeta {
  const saved = storage.getItem(LEGACY_META_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') return { ...DEFAULT_META, ...parsed };
    } catch { /* 損壞時用預設值，不覆寫原始字串 */ }
  }
  // 首次進入：從 v2 META 唯讀複製數值（v1 早年的進度），不寫回 v2。
  const shared = storage.getItem(V2_META_KEY);
  if (shared) {
    try {
      const parsed = JSON.parse(shared);
      if (parsed && typeof parsed === 'object') return { ...DEFAULT_META,
        exp: Number(parsed.exp) || 0, level: Number(parsed.level) || 1,
        // v2 以 bestAct 記錄最深层數，v1 以 lastLayerReached；兩者皆視為舊進度。
        lastLayerReached: Number(parsed.lastLayerReached ?? parsed.bestAct) || 0,
        unlockedEquips: Array.isArray(parsed.unlockedEquips) ? parsed.unlockedEquips : DEFAULT_META.unlockedEquips };
    } catch { /* 忽略 v2 的損壞資料 */ }
  }
  return { ...DEFAULT_META };
}

export function saveLegacyMeta(storage: Pick<Storage, 'setItem'>, meta: LegacyMeta): void {
  storage.setItem(LEGACY_META_KEY, JSON.stringify(meta));
}
/** Old shared saves store remainder XP; legacy saves store cumulative XP. Never drop earned levels. */
export function awardLegacyExperience(meta:LegacyMeta,earned:number,layer:number):LegacyMeta{
 const exp=Math.max(Number(meta.exp)||0,(Math.max(1,Number(meta.level)||1)-1)*1000+(Number(meta.exp)||0)%1000)+Math.max(0,Number(earned)||0);
 return {...meta,exp,level:Math.floor(exp/1000)+1,lastLayerReached:Math.max(meta.lastLayerReached||0,layer)};
}

/** 銷毀 v1 進度時只清 v1 的 key，v2 完全不動。 */
export function clearLegacyProgress(storage: Pick<Storage, 'removeItem'>): void {
  storage.removeItem(LEGACY_RUN_KEY);
  storage.removeItem('interstellar_run_data');
  storage.removeItem(LEGACY_META_KEY);
}
