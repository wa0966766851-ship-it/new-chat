/**
 * 舊版星際探索（v1）與星蝕迴廊（v2）存檔隔離（2026-12-04）。
 * 兩邊歷史上共用 INTERSTELLAR_META，取回 v1 時必須避免進度互相覆蓋。
 */
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { LEGACY_META_KEY, V2_META_KEY, LEGACY_RUN_KEY, loadLegacyMeta, saveLegacyMeta, clearLegacyProgress } from '../../src/modes/interstellar/legacy/meta';
import { RUN_KEY_V2 } from '../../src/modes/interstellar/v2/engine';

const dom = new JSDOM('', { url: 'http://localhost/' });
const storage = dom.window.localStorage;

const v2Meta = { exp: 5000, level: 6, bestAct: 4, wins: 2, runs: 9 };
storage.setItem(V2_META_KEY, JSON.stringify(v2Meta));

// 首次進入 v1：唯讀複製 v2 的舊進度，不寫回 v2。
const first = loadLegacyMeta(storage);
assert.equal(first.exp, 5000, '首次從 v2 META 複製 exp');
assert.equal(first.level, 6, '首次從 v2 META 複製 level');
assert.equal(first.lastLayerReached, 4, 'bestAct 轉為 lastLayerReached');
assert.deepEqual(JSON.parse(storage.getItem(V2_META_KEY)!), v2Meta, 'v2 META 未被改寫');
assert.equal(storage.getItem(LEGACY_META_KEY), null, '唯讀複製不主動寫 v1 key');

// v1 存自己的進度後，v2 完全不受影響。
saveLegacyMeta(storage, { ...first, exp: 7777, lastLayerReached: 6 });
assert.equal(JSON.parse(storage.getItem(LEGACY_META_KEY)!).exp, 7777, 'v1 META 已寫入');
assert.deepEqual(JSON.parse(storage.getItem(V2_META_KEY)!), v2Meta, 'v2 META 仍原樣');

// 兩邊的 RUN key 不同。
assert.notEqual(LEGACY_RUN_KEY, RUN_KEY_V2, 'v1/v2 .run key 必須不同');
storage.setItem(LEGACY_RUN_KEY, 'v1-run');
storage.setItem(RUN_KEY_V2, 'v2-run');

// 銷毀 v1 只清 v1 的 key，v2 全部保留。
clearLegacyProgress(storage);
assert.equal(storage.getItem(LEGACY_RUN_KEY), null, 'v1 run 已清');
assert.equal(storage.getItem(LEGACY_META_KEY), null, 'v1 meta 已清');
assert.equal(storage.getItem(RUN_KEY_V2), 'v2-run', 'v2 run 保留');
assert.deepEqual(JSON.parse(storage.getItem(V2_META_KEY)!), v2Meta, 'v2 meta 保留');

dom.window.close();
console.log('舊版星際探索存檔隔離：首次唯讀複製、v1/v2 key 分離、銷毀不影響 v2 通過');
