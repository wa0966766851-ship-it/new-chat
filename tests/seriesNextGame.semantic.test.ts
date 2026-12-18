/**
 * 系列賽 BO3／BO5 下一局流程（2026-12-05）。
 * 一、recordMatchResult 記錄比分且 seriesOver 正確；未結束時保留 session。
 * 二、ensureMatchSession 在同 format/preset 下沿用進行中場次（ allow next game）。
 * 三、結算畫面有「下一局」按鈕與回首頁確認。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  startMatchSession, recordMatchResult, readMatchSession, ensureMatchSession, seriesWinner, describeMatch,
  type Store,
} from '../src/battle/matchSession';

const mem = (): Store => { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); } }; };

// 一、BO3：第一局 P1 勝 → 未結束，session 保留；第二局 P1 勝 → seriesOver。
{
  const session = mem(), ladder = mem();
  startMatchSession({ kind: 'casual', bestOf: 3, format: 'peak_6v6', preset: 'std' }, session);
  const r1 = recordMatchResult('p1', 12, { session, ladder })!;
  assert.equal(r1.result, 'p1');
  assert.equal(r1.seriesOver, false, 'BO3 第一勝未結束');
  assert.equal(r1.session.wins.p1, 1);
  assert.equal(readMatchSession(session)?.wins.p1, 1, 'session 保留比分');

  // 下一局：ensureMatchSession 沿用
  const going = ensureMatchSession('peak_6v6', 'std', 'PVE', { bestOf: 3, ranked: false }, session);
  assert.ok(going, '進行中系列賽应被沿用');
  assert.equal(going!.wins.p1, 1, '沿用時保留比分');
  assert.equal(going!.games, 1);

  const r2 = recordMatchResult('p1', 11, { session, ladder })!;
  assert.equal(r2.seriesOver, true, 'BO3 二勝結束');
  assert.equal(seriesWinner(r2.session), 'p1');
  assert.ok(describeMatch(r2).includes('P1 勝出'));
}

// 二、BO1：不建立 session，recordMatchResult 回 undefined（不影響一般對戰）。
{
  const session = mem();
  const s = ensureMatchSession('normal_6v6', undefined, 'PVE', { bestOf: 1, ranked: false }, session);
  assert.equal(s, undefined, 'BO1 不計系列賽');
}

// 三、UI：結算畫面有下一局按鈕與回首頁確認；BattleScreen 傳入相關 props。
const result = fs.readFileSync('src/components/battle/BattleResult.tsx', 'utf8');
assert.ok(result.includes('data-testid="series-next-game"'), '有下一局按鈕');
assert.ok(result.includes('onNextGame && !seriesOver'), '僅系列賽未結束時顯示');
assert.ok(result.includes('role="alertdialog"'), '回首頁前有確認對話');
assert.ok(result.includes('confirmHome'), '確認提示由 props 帶入');

const screen = fs.readFileSync('src/components/BattleScreen.tsx', 'utf8');
assert.ok(screen.includes('onNextGame={matchResult && !matchResult.seriesOver ? props.onNextGame : undefined}'), '依結算結果決定是否顯示');
assert.ok(screen.includes('confirmHome={matchResult'), '帶入回首頁確認');

const scenes = fs.readFileSync('src/shell/scenes/LegacyScenes.tsx', 'utf8');
assert.ok(scenes.includes('onNextGame={() => b.setView("start")}'), '下一局回到選禁');

console.log('系列賽下一局流程：BO3 沿用／結算、BO1 不建立、UI 按鈕與確認通過');
