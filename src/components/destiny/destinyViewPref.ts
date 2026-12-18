export type DestinyView = "A" | "B";
export const DESTINY_VIEW_KEY = "destinyWheelView";

/**
 * 讀取介面偏好：2026-12-03 起經典版（A）已從所有入口隱藏，一律回 B。
 * 舊玩家 localStorage 可能仍存著 'A'，這裡刻意忽略、不清除（避免副作用）；
 * writeDestinyView() 與 DESTINY_VIEW_KEY 保留，讓既有寫入端（大廳入口）仍能覆寫成'B'。
 */
export function readDestinyView(): DestinyView {
  return "B";
}
export function writeDestinyView(v: DestinyView) {
  try { localStorage.setItem(DESTINY_VIEW_KEY, v); } catch { /* 隱私模式等：只是不記住 */ }
}

/** jsdom 沒有 Canvas／scrollTo 實作且會在主控台報 Not implemented；這類裝飾性呼叫在 jsdom 直接略過。 */
export const isJsdom = () => typeof window !== "undefined" && /jsdom/i.test(window.navigator?.userAgent ?? "");
