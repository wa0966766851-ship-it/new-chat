/**
 * 大廳命運之輪入口（2026-12-03）：只能有一個入口，且點了一定到得了新版 B 頁。
 *
 * 背景：上一輪為了「保留經典命運之輪」在 MODES 加了第二顆按鈕，但兩顆都 nav 到 destiny_wheel，
 * 而 launch() 只在有 destinyView 時才寫偏好 —— 沒有 destinyView 的那顆會沿用 localStorage 既有的 A，
 * 結果兩個入口都落到經典頁，看起來像「新版介面被取代」。
 * 這裡直接掛載真實 LobbyScene 驗證：只有一個入口、標題不重複、偏好被強制寫成 B。
 */
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost:3000/', pretendToBeVisual: true });
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
Object.assign(globalThis, {
  window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
  Element: dom.window.Element, Node: dom.window.Node, localStorage: dom.window.localStorage,
  IS_REACT_ACT_ENVIRONMENT: true,
});

const React = (await import('react')).default;
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { LobbyScene } = await import('../src/shell/scenes/LobbyScene');
const { DEFAULT_ELVES } = await import('../src/data/defaultElves');
const { readDestinyView } = await import('../src/components/destiny/destinyViewPref');

const elf = DEFAULT_ELVES[0];
assert.ok(elf, '需要至少一隻精靈才能啟用主行動按鈕');

const makeBridge = (views: string[]) => ({
  view: 'start', setView: (v: string) => views.push(v), allElves: [elf], allElvesCombined: [elf],
  updateElf: () => {}, handleStartBattle: () => {}, battleMode: 'PVE', setBattleMode: () => {},
  battleFormat: 'normal_6v6', setBattleFormat: () => {}, battleKey: 0,
  restartedRef: { current: false }, handleRestartBattle: () => {}, isTransitioning: false,
  p1Team: [], p2Team: [], p1StarterId: '', p2StarterId: '', p1Suit: '', p1Eyewear: '', p2Suit: '', p2Eyewear: '',
  p1Title: '', p2Title: '', hostPlayer: 'p1', setHostPlayer: () => {}, specialMode: undefined,
  interstellarOptions: null, setInterstellarOptions: () => {}, editingElf: null, setEditingElf: () => {},
  editorTab: undefined, setEditorTab: () => {}, showEncyclopedia: false, setShowEncyclopedia: () => {},
  showPerformanceProbe: false, setShowPerformanceProbe: () => {},
}) as any;

const views: string[] = [];
const host = dom.window.document.getElementById('root')!;
const root = createRoot(host);

await act(async () => { root.render(React.createElement(LobbyScene, { b: makeBridge(views) })); });

const buttons = [...host.querySelectorAll('.lobby-mode')];
const titles = buttons.map(b => b.querySelector('strong')?.textContent?.trim() ?? '');
assert.equal(buttons.length, 6, '大廳玩法應為 6 項（命運之輪只留一個入口）');
const destinyButtons = buttons.filter(b => b.textContent!.includes('命運之輪'));
assert.equal(destinyButtons.length, 1, '命運之輪只能有一個入口，不能同時出現「命運之輪」與「命運之輪・經典」');
assert.equal(titles.filter(t => t.includes('經典')).length, 0, '沒有任何玩法標題叫「經典」——經典版已隱藏');
assert.ok(!/拾光行記|蝕光行記/.test(destinyButtons[0].textContent!), '唯一預設命運之輪不標示版本提示');
assert.ok(titles.includes('自由對戰') && titles.includes('星際探索'), '其餘玩法仍在');

// 舊玩家 localStorage 仍存 'A'：偏好讀取必須忽略它、一律回 B（但不清除 key）。
dom.window.localStorage.setItem('destinyWheelView', 'A');
assert.equal(readDestinyView(), 'B', '舊偏好 A 被忽略，一律新版 B');
assert.equal(dom.window.localStorage.getItem('destinyWheelView'), 'A', '刻意不清除舊值，避免副作用');

await act(async () => { destinyButtons[0].click(); });
await act(async () => { (host.querySelector('.lobby-launch') as HTMLElement).click(); });

assert.deepEqual(views, ['destiny_wheel'], '主行動必須導向命運之輪頁');
assert.equal(dom.window.localStorage.getItem('destinyWheelView'), 'B', '入口寫 B 覆寫舊的 A');
assert.equal(readDestinyView(), 'B', '偏好讀回也是新版 B');

await act(async () => { root.unmount(); });
dom.window.close();
console.log('大廳命運之輪入口：單一入口、標題不重複、舊 A 偏好被忽略、入口導向 B 通過');
