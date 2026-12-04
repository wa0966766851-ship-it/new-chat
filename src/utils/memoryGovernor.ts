/**
 * 記憶體管理（2026-11-30）：類似 iOS 回收背景 App 的做法，在三個時機釋放「可以重建」的快取。
 * - scene：離開戰鬥等大型畫面後（閒置的動畫圖集立刻釋放，不等 15 秒保溫）。
 * - background：視窗切到背景超過 20 秒。
 * - pressure：JS 記憶體用量超過上限的 70%（記憶體 ≤4GB 的裝置為 55%），每 20 秒檢查一次。
 * 只清快取（下次需要時重新載入／重算），不動戰況、存檔或正在顯示的畫面。
 */
export type PurgeLevel = 'scene' | 'background' | 'pressure';
type Purger = (level: PurgeLevel) => number | void;
const purgers = new Map<string, Purger>();
const stats = { purges: 0, lastLevel: '' as PurgeLevel | '', lastReason: '', lastAt: 0, freedBytes: 0 };

/** 註冊一個可回收的快取；回傳值為釋放的位元組（估計，未知可不回傳）。 */
export function registerPurger(name: string, purger: Purger): () => void {
  purgers.set(name, purger);
  return () => { if (purgers.get(name) === purger) purgers.delete(name); };
}
export function purgeMemory(level: PurgeLevel, reason = ''): number {
  let freed = 0;
  for (const [name, purger] of purgers) {
    try { freed += Number(purger(level)) || 0; } catch (error) { console.warn('[memory]', name, error); }
  }
  Object.assign(stats, { purges: stats.purges + 1, lastLevel: level, lastReason: reason, lastAt: Date.now(), freedBytes: stats.freedBytes + freed });
  return freed;
}
export const memoryGovernorStats = () => ({ ...stats, purgers: [...purgers.keys()] });

let started = false;
export function startMemoryGovernor(win: (Window & typeof globalThis) | undefined = typeof window === 'undefined' ? undefined : window) {
  if (started || !win) return;
  started = true;
  let hiddenTimer: ReturnType<typeof setTimeout> | undefined;
  win.document.addEventListener('visibilitychange', () => {
    if (hiddenTimer) { clearTimeout(hiddenTimer); hiddenTimer = undefined; }
    if (win.document.visibilityState === 'hidden') hiddenTimer = setTimeout(() => purgeMemory('background', '視窗在背景超過 20 秒'), 20_000);
  });
  const deviceMemory = Number((win.navigator as Navigator & { deviceMemory?: number }).deviceMemory) || 8;
  const threshold = deviceMemory <= 4 ? 0.55 : 0.7;
  setInterval(() => {
    const memory = (win.performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
    if (memory && memory.jsHeapSizeLimit > 0 && memory.usedJSHeapSize / memory.jsHeapSizeLimit > threshold)
      purgeMemory('pressure', `記憶體用量 ${Math.round(memory.usedJSHeapSize / 1048576)}MB`);
  }, 20_000);
}
