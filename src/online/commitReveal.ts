/**
 * 連線選招「先鎖定、後公開」（2026-11-28）。
 *
 * 同步回合制原本依序選招：P1 的選擇先送到 P2，改過的 P2 客戶端可以看完再選。現在：
 * 1. 雙方選定後先送「鎖定」：SHA-256(選擇＋隨機碼)，對方看不出選了什麼。
 * 2. 收到對手的鎖定（或對手已直接公開選擇）之後，才公開自己的選擇與隨機碼。
 * 3. 收到公開的選擇時重算雜湊，與先前的鎖定不同就判定作弊。
 * P2 的引擎在 P1 選擇階段就能「預先鎖定」（battleEngine 的 lockstep 預選），所以 P2 一定是在沒看到 P1 選擇時決定。
 *
 * 「配對輪」：同一回合的一般選招（S），以及雙方同時補位（F，同回合可能不只一次，以次數區分）。
 * 只有一方要決定的階段（單邊補位、預選被拒後重選）直接公開，不需要鎖定。
 */
import type { LockstepSelection } from '../engine/battleEngine';
import { canonical } from './lockstep';

// ── SHA-256（同步、無相依；瀏覽器與 Node 結果相同）──
const K = Uint32Array.from([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
export function sha256Hex(text: string): string {
  const data = new TextEncoder().encode(text);
  const len = data.length, total = ((len + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(total); buf.set(data); buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(total - 8, Math.floor(len / 0x20000000)); view.setUint32(total - 4, (len << 3) >>> 0);
  const h = Uint32Array.from([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = (w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10))) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  return Array.from(h, x => x.toString(16).padStart(8, '0')).join('');
}

export const commitHash = (selection: LockstepSelection, nonce: string) => sha256Hex(canonical(selection) + '|' + nonce);
export const COMMIT_KEY = /^\d{1,6}:[SF]:\d{1,3}$/;
export const NONCE = /^[0-9a-f]{32}$/;
const group = (phase: string) => (phase.startsWith('forced_switch') ? 'F' : 'S');
const baseOf = (s: { turn: number; phase: string }) => `${s.turn}:${group(s.phase)}`;
function randomNonce(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export type ExchangeMessage =
  | { kind: 'commit'; key: string; hash: string }
  | { kind: 'action'; sel: LockstepSelection; key?: string; nonce?: string };

/**
 * 一方的選擇交換器。send：送給對手；deliver：把對手（已驗證）的選擇交給引擎佇列；fail：對手作弊時結束對戰。
 * 收到的訊息應先經 validRoomMessage／validSelection 檢查格式。
 */
export function createSelectionExchange(opts: {
  send: (message: ExchangeMessage) => boolean;
  deliver: (selection: LockstepSelection) => void;
  fail: (reason: string) => void;
}) {
  const peerCommits = new Map<string, string>();
  /** 對手在每個配對輪已公開（或直接送出）的選擇數。 */
  const peerActs = new Map<string, number>();
  const localCount = new Map<string, number>();
  let waiting: { key: string; base: string; n: number; sel: LockstepSelection; nonce: string }[] = [];
  let latestTurn = 0;

  const prune = () => {
    // 只保留最近幾回合的紀錄（舊回合不會再用到；也避免對手灌鎖定訊息佔記憶體）。
    for (const map of [peerCommits, peerActs, localCount] as Map<string, unknown>[])
      for (const k of map.keys()) if (Number(k.split(':')[0]) < latestTurn - 4) map.delete(k);
  };
  const release = () => {
    waiting = waiting.filter(w => {
      if (!peerCommits.has(w.key) && (peerActs.get(w.base) ?? 0) < w.n) return true;
      if (!opts.send({ kind: 'action', sel: w.sel, key: w.key, nonce: w.nonce })) opts.fail('無法送出操作');
      return false;
    });
  };

  return {
    /** 本機選擇成功後呼叫；paired＝對手同一輪也要決定（需先鎖定）。 */
    local(selection: LockstepSelection, paired: boolean) {
      latestTurn = Math.max(latestTurn, selection.turn);
      if (!paired) { if (!opts.send({ kind: 'action', sel: selection })) opts.fail('無法送出操作'); return; }
      const base = baseOf(selection), n = (localCount.get(base) ?? 0) + 1;
      localCount.set(base, n);
      const key = `${base}:${n}`, nonce = randomNonce();
      if (!opts.send({ kind: 'commit', key, hash: commitHash(selection, nonce) })) { opts.fail('無法送出操作'); return; }
      waiting.push({ key, base, n, sel: selection, nonce });
      release();
    },
    /** 對手的 commit／action 訊息（格式已檢查）。 */
    receive(message: ExchangeMessage) {
      if (message.kind === 'commit') {
        if (!COMMIT_KEY.test(message.key) || !/^[0-9a-f]{64}$/.test(message.hash)) { opts.fail('對手送來不合法的鎖定'); return; }
        const turn = Number(message.key.split(':')[0]);
        if (turn < latestTurn - 4 || turn > latestTurn + 4) return; // 太舊或太超前的回合：忽略
        if (peerCommits.has(message.key) && peerCommits.get(message.key) !== message.hash) { opts.fail('對手改了已鎖定的選擇'); return; }
        peerCommits.set(message.key, message.hash);
        release();
        return;
      }
      const sel = message.sel;
      if (message.key !== undefined || message.nonce !== undefined) {
        if (typeof message.key !== 'string' || !COMMIT_KEY.test(message.key) || typeof message.nonce !== 'string' || !NONCE.test(message.nonce)
          || !message.key.startsWith(baseOf(sel) + ':')) { opts.fail('對手送來不合法的公開'); return; }
        const committed = peerCommits.get(message.key);
        // 沒有先鎖定就公開＝直接送出，等同鎖定＋公開；有鎖定就必須對得上。
        if (committed && committed !== commitHash(sel, message.nonce)) { opts.fail('對手公開的選擇與先前鎖定的不同'); return; }
      }
      latestTurn = Math.max(latestTurn, sel.turn);
      const base = baseOf(sel);
      peerActs.set(base, (peerActs.get(base) ?? 0) + 1);
      opts.deliver(sel);
      release();
      prune();
    },
    /** 測試／除錯用。 */
    get pendingReveals() { return waiting.length; },
  };
}
