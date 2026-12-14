/**
 * 對戰場次（2026-12-05）：BO1／BO3／BO5 系列賽、段位天梯、撤退規則。
 * - 場次資訊在開戰前寫入 sessionStorage（本次瀏覽有效），戰鬥結束時由 recordMatchResult 結算。
 * - 天梯積分存在 localStorage；段位依官方名稱：學徒→見習→精英→專家→大師→宗師→聖皇。
 * - 巔峰（含天梯）第 10 回合起才能撤退，撤退判負；其他賽制隨時可撤退、不計結果。
 */
export type BestOf = 1 | 3 | 5;
export type MatchKind = 'casual' | 'ranked';
export interface MatchSession { kind: MatchKind; bestOf: BestOf; wins: { p1: number; p2: number }; draws: number; games: number; format: string; preset?: string }
export const MATCH_SESSION_KEY = 'seer_match_session_v1';
export const LADDER_KEY = 'seer_ladder_v1';
export const RETREAT_TURN = 10;
export const TIERS = [
  { name: '學徒', min: 0 }, { name: '見習', min: 200 }, { name: '精英', min: 450 }, { name: '專家', min: 750 },
  { name: '大師', min: 1100 }, { name: '宗師', min: 1500 }, { name: '聖皇', min: 2000 },
] as const;
export const RANKED_WIN = 30, RANKED_LOSS = 20, RANKED_DRAW = 5;
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const ss = (): Store | undefined => { try { return sessionStorage; } catch { return undefined; } };
const ls = (): Store | undefined => { try { return localStorage; } catch { return undefined; } };

export function startMatchSession(opts: { kind?: MatchKind; bestOf?: BestOf; format: string; preset?: string }, store: Store | undefined = ss()): MatchSession {
  const s: MatchSession = { kind: opts.kind ?? 'casual', bestOf: opts.bestOf ?? 1, wins: { p1: 0, p2: 0 }, draws: 0, games: 0, format: opts.format, preset: opts.preset };
  try { store?.setItem(MATCH_SESSION_KEY, JSON.stringify(s)); } catch { /* 無法儲存時本場不計 */ }
  return s;
}
export function readMatchSession(store: Store | undefined = ss()): MatchSession | undefined {
  try {
    const r = JSON.parse(store?.getItem(MATCH_SESSION_KEY) || 'null');
    if (!r || ![1, 3, 5].includes(r.bestOf) || !['casual', 'ranked'].includes(r.kind)) return;
    return { kind: r.kind, bestOf: r.bestOf, wins: { p1: +r.wins?.p1 || 0, p2: +r.wins?.p2 || 0 }, draws: +r.draws || 0, games: +r.games || 0, format: String(r.format || ''), preset: r.preset };
  } catch { return; }
}
export function clearMatchSession(store: Store | undefined = ss()) { try { store?.removeItem(MATCH_SESSION_KEY); } catch { /* 忽略 */ } }
export const winsNeeded = (bestOf: BestOf) => Math.ceil(bestOf / 2);
export function seriesWinner(s: MatchSession): 'p1' | 'p2' | undefined {
  const need = winsNeeded(s.bestOf);
  return s.wins.p1 >= need ? 'p1' : s.wins.p2 >= need ? 'p2' : undefined;
}

export const canRetreat = (format: string | undefined, completedTurns: number) => !format?.startsWith('peak') || completedTurns >= RETREAT_TURN;
export const retreatCountsAsLoss = (format: string | undefined) => !!format?.startsWith('peak');

export interface Ladder { points: number; wins: number; losses: number; draws: number; best: number; history: { at: number; result: 'win' | 'loss' | 'draw'; delta: number }[] }
// 舊天梯只有 6V6 競技，沿用原鍵以保留歷史。
export function ladderKey(format = 'peak_6v6', preset = 'competitive') {
  return format === 'peak_6v6' && preset === 'competitive' ? LADDER_KEY : [LADDER_KEY,format,preset].join(':');
}
export function readLadder(store: Store | undefined = ls(), format?: string, preset?: string): Ladder {
  try {
    const r = JSON.parse(store?.getItem(ladderKey(format,preset)) || 'null');
    if (r && Number.isFinite(r.points)) return { points: Math.max(0, r.points), wins: +r.wins || 0, losses: +r.losses || 0, draws: +r.draws || 0, best: Math.max(+r.best || 0, r.points), history: Array.isArray(r.history) ? r.history.slice(-30) : [] };
  } catch { /* 壞掉的存檔從頭開始 */ }
  return { points: 0, wins: 0, losses: 0, draws: 0, best: 0, history: [] };
}
export function tierOf(points: number): { name: string; index: number; min: number; next?: number } {
  let i = 0; for (let k = 0; k < TIERS.length; k++) if (points >= TIERS[k].min) i = k;
  return { name: TIERS[i].name, index: i, min: TIERS[i].min, next: TIERS[i + 1]?.min };
}
export function applyLadderResult(l: Ladder, result: 'win' | 'loss' | 'draw', at = Date.now()): Ladder {
  const delta = result === 'win' ? RANKED_WIN : result === 'loss' ? -Math.min(RANKED_LOSS, l.points) : RANKED_DRAW;
  const points = l.points + delta;
  return { points, wins: l.wins + +(result === 'win'), losses: l.losses + +(result === 'loss'), draws: l.draws + +(result === 'draw'), best: Math.max(l.best, points), history: [...l.history, { at, result, delta }].slice(-30) };
}

/**
 * 戰鬥結束結算（P1＝本機玩家）。winner＝'exit' 表示撤退：巔峰且已達第 10 回合時判 P2 勝，否則本場不計。
 * 回傳本場結果與系列賽／天梯變化；沒有場次資訊時回傳 undefined。
 */
export function recordMatchResult(winner: 'p1' | 'p2' | 'draw' | 'exit', completedTurns: number, stores: { session?: Store; ladder?: Store } = {}):
  { session: MatchSession; result: 'p1' | 'p2' | 'draw'; seriesOver: boolean; ladder?: Ladder; delta?: number } | undefined {
  const sessionStore = stores.session ?? ss(), s = readMatchSession(sessionStore); if (!s) return;
  let result: 'p1' | 'p2' | 'draw';
  if (winner === 'exit') { if (!retreatCountsAsLoss(s.format) || completedTurns < RETREAT_TURN) return; result = 'p2'; } else result = winner;
  const next: MatchSession = { ...s, games: s.games + 1, wins: { p1: s.wins.p1 + +(result === 'p1'), p2: s.wins.p2 + +(result === 'p2') }, draws: s.draws + +(result === 'draw') };
  const seriesOver = !!seriesWinner(next) || next.games >= s.bestOf * 2; // 連續平手時以 2 倍場數封頂
  try { sessionStore?.setItem(MATCH_SESSION_KEY, JSON.stringify(next)); } catch { /* 忽略 */ }
  if (s.kind !== 'ranked' || !seriesOver) return { session: next, result, seriesOver };
  const ladderStore = stores.ladder ?? ls(), before = readLadder(ladderStore,s.format,s.preset), sw = seriesWinner(next);
  const ladder = applyLadderResult(before, sw === 'p1' ? 'win' : sw === 'p2' ? 'loss' : 'draw');
  try { ladderStore?.setItem(ladderKey(s.format,s.preset), JSON.stringify(ladder)); } catch { /* 忽略 */ }
  return { session: next, result, seriesOver, ladder, delta: ladder.points - before.points };
}

/** 系列賽偏好（中間頁與舊版首頁共用）：BO 數與是否計入天梯。 */
export const SERIES_PREF_KEY = 'seer_series_pref_v1';
export interface SeriesPref { bestOf: BestOf; ranked: boolean }
export function readSeriesPref(store: Store | undefined = ls()): SeriesPref {
  try { const r = JSON.parse(store?.getItem(SERIES_PREF_KEY) || 'null'); return { bestOf: [1, 3, 5].includes(r?.bestOf) ? r.bestOf : 1, ranked: r?.ranked === true }; } catch { return { bestOf: 1, ranked: false }; }
}
export function writeSeriesPref(p: SeriesPref, store: Store | undefined = ls()): void { try { store?.setItem(SERIES_PREF_KEY, JSON.stringify(p)); } catch { /* 忽略 */ } }
/** 進行中的系列賽（同賽制、同規則、尚未分出勝負）。 */
export function ongoingSeries(format: string, preset: string | undefined, store: Store | undefined = ss()): MatchSession | undefined {
  const s = readMatchSession(store);
  return s && s.games > 0 && s.format === format && s.preset === preset && !seriesWinner(s) && s.games < s.bestOf * 2 ? s : undefined;
}
/**
 * 開戰時呼叫：有同賽制同規則的進行中系列賽就沿用，否則依偏好開新場次。
 * 天梯只限巔峰對戰 AI；BO1 且不計天梯時不建立場次（不影響一般對戰）。
 */
export function ensureMatchSession(format: string, preset: string | undefined, mode: 'PVE' | 'PVP', pref: SeriesPref = readSeriesPref(), store: Store | undefined = ss()): MatchSession | undefined {
  const ranked = pref.ranked && mode === 'PVE' && format.startsWith('peak');
  const going = ongoingSeries(format, preset, store);
  if (going && going.bestOf === pref.bestOf && going.kind === (ranked ? 'ranked' : 'casual')) return going;
  if (!ranked && pref.bestOf === 1) { clearMatchSession(store); return; }
  return startMatchSession({ kind: ranked ? 'ranked' : 'casual', bestOf: pref.bestOf, format, preset }, store);
}
/** 結算畫面上的一行說明。 */
export function describeMatch(r: NonNullable<ReturnType<typeof recordMatchResult>>): string {
  const s = r.session, score = `${s.wins.p1}：${s.wins.p2}`;
  const head = s.kind === 'ranked' ? '天梯' : `BO${s.bestOf}`;
  if (!r.seriesOver) return `${head} · ${score} · 第 ${s.games + 1} 局請回到選禁`;
  const w = seriesWinner(s);
  const tail = r.ladder ? ` · 積分 ${r.delta! >= 0 ? '+' : ''}${r.delta} → ${r.ladder.points}（${tierOf(r.ladder.points).name}）` : '';
  return `${head} · ${score} · ${w === 'p1' ? 'P1 勝出' : w === 'p2' ? 'P2 勝出' : '平手'}${tail}`;
}
