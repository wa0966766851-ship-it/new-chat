/**
 * 積木顯示名稱的輕量查詢（2026-12-04）。
 * 從 encyclopediaIndex 抽出：OpCodePanel／官方效果查詢只需要名稱，不必拉進整份百科索引
 * （StatusRegistry、EFFECT_CATALOG、機制與玩法文件），避免唯讀查詢頁超過初次載入預算。
 */
import { OP_DISPLAY_NAMES } from '../battle/opDisplayNames';
import { CONDITION_DISPLAY_NAMES } from './encyclopediaGuide';

export function opTitle(op: string): string | undefined {
  return OP_DISPLAY_NAMES[op] ?? CONDITION_DISPLAY_NAMES[op];
}
