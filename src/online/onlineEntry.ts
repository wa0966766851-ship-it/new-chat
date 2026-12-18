/**
 * 雙人連線入口（2026-11-29）：連線做在主程式的新版「背包／編成」頁，直接用單機同一個背包。
 * - 「雙人連線」捷徑開啟 `/?online=1`：進入新版殼的背包頁並自動打開連線視窗。
 * - 首頁的「雙人連線」也是先到背包頁再打開連線視窗。
 */
const fromUrl = typeof location !== 'undefined' && new URLSearchParams(location.search).get('online') === '1';
let pending = fromUrl;

/** 這次開啟是否由「雙人連線」捷徑進入（決定一開始用新版殼與背包頁）。 */
export const ONLINE_ENTRY_FROM_URL = fromUrl;
/** 請背包頁打開連線視窗（背包頁掛上時取用一次）。 */
export function requestOnlineRoom() { pending = true; }
export function consumeOnlineRequest(): boolean { const value = pending; pending = false; return value; }
