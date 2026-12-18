/**
 * 舊版星際探索（v1）對戰返回流程（2026-12-04）。
 * 仿 v2 ECLIPSE_RETURN：對戰前設 LEGACY_BATTLE_RETURN 標記，返回時 Hub 初始化讀標記直接進 in_run，
 * 並由 settleStoredBattle 寫入的 lastBattleResult 顯示結算 modal；暫離（onLeave）回模式選擇。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import {
  LEGACY_BATTLE_RETURN_KEY, markLegacyBattleReturn, consumeLegacyBattleReturn,
} from '../../src/modes/interstellar/legacy/meta';

// 1. 標記讀寫：設一次、讀後清除（仿 v2 ECLIPSE_RETURN 的消費語意）。
const dom = new JSDOM('', { url: 'http://localhost/' });
const storage = dom.window.localStorage;
assert.equal(consumeLegacyBattleReturn(storage), false, '初始無標記');
markLegacyBattleReturn(storage);
assert.equal(storage.getItem(LEGACY_BATTLE_RETURN_KEY), '1');
assert.equal(consumeLegacyBattleReturn(storage), true, '讀到返回標記');
assert.equal(consumeLegacyBattleReturn(storage), false, '讀後清除，不重複進入');

// 2. Hub 初始化：有返回標記時強制 in_run（即使 pendingBattle 已清）。
const hub = await fs.promises.readFile('src/components/InterstellarExploration/legacy/LegacyInterstellarHub.tsx', 'utf8');
assert.ok(hub.includes('consumeLegacyBattleReturn(localStorage)'), 'Hub 初始化消費返回標記');
assert.ok(hub.includes('run&&(back || run.lastBattleResult || run.pendingBattle)'), '有有效存檔才進入局內');
const outer=fs.readFileSync('src/components/InterstellarExploration/InterstellarHub.tsx','utf8');
assert.ok(outer.includes('React.useState(()=>hasLegacyBattleReturn(localStorage))'), '外層也必須返回遠航，不停在星蝕首頁');
assert.ok(hub.includes('onLeave={() => setMenuState("mode_select")}'), 'Run 的 onLeave 回模式選擇');

// 3. Run：對戰前設標記、有暫離按鈕。
const run = await fs.promises.readFile('src/components/InterstellarExploration/legacy/LegacyInterstellarRun.tsx', 'utf8');
assert.ok(run.includes('markLegacyBattleReturn(localStorage);'), '對戰前設返回標記');
assert.ok(fs.readFileSync('src/components/InterstellarExploration/legacy/VoyageRunHeader.tsx','utf8').includes('data-testid="legacy-run-leave"'), '有暫離按鈕');
assert.ok(run.includes('onLeave?: () => void;'), 'Run props 有 onLeave');

console.log('舊版對戰返回：標記消費、Hub 進 in_run、暫離回模式選擇通過');
