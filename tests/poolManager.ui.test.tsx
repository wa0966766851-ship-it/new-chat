/** 玩法中間頁、專家選禁、場地管理、環境卡（jsdom 真實渲染與操作）。 */
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost:3000/', pretendToBeVisual: true });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage, IS_REACT_ACT_ENVIRONMENT: true, HTMLElement: dom.window.HTMLElement, KeyboardEvent: dom.window.KeyboardEvent });
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
Object.defineProperty(dom.window, 'matchMedia', { configurable: true, value: (q: string) => ({ media: q, matches: false, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return true; } }) });
/** 限制池管理介面與背包圖標（jsdom 真實渲染與操作，2026-12-05）。 */
const { createRoot } = await import('react-dom/client');
const R = await import('../src/battle/peakRuleSet');
const { PoolManager } = await import('../src/components/PoolManager');
const { PoolBadge, PoolUsageBar } = await import('../src/components/PoolBadges');
const mk = (n: number, rank: string): any => ({ id: `e${n}`, battleId: `e${n}_inst`, name: `精靈${n}`, type: '暗影', level: 100, maxHp: 1000, currentHp: 1000,
  baseStats: { hp: 100, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 }, calculatedStats: { hp: 1000, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 }, skills: [], _rank: rank });
const elves = Array.from({ length: 8 }, (_, i) => mk(i + 1, 'C'));
const click = async (b: Element) => act(async () => (b as HTMLElement).click());
const btn = (text: string, scope: ParentNode = document) => [...scope.querySelectorAll('button')].find(b => b.textContent?.includes(text)) as HTMLButtonElement;
let rules: any = R.withPreset(R.DEFAULT_RULESET, 'competitive');
const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el);
const draw = async () => act(async () => root.render(<PoolManager rules={rules} onChange={r => { rules = r; void draw(); }} elves={elves} team={elves.slice(0, 4)} />));
await draw();
const cols = () => [...el.querySelectorAll('[data-pool-column]')].map(c => c.getAttribute('data-pool-column'));
assert.deepEqual(cols(), ['banned', 'limit2', 'limit3', 'free']);
// 新增兩個限二池；禁止池已存在 → 沒有「＋禁止」
await click(btn('限二')); await click(btn('限二'));
assert.equal(R.poolGroups(rules).filter(g => g.kind === 'limit2').length, 3); assert.ok(!el.querySelector('button[title="禁止池只能有 1 個"]'));
// 點選精靈 → 點欄位移入
const second = R.poolGroups(rules).find(g => g.name === '限二 B')!;
await click(el.querySelector('[data-pool-elf="e1"]')!); await click(el.querySelector(`[data-pool-column="${second.id}"]`)!);
assert.equal(R.poolGroupOf(elves[0], rules)?.id, second.id);
await click(el.querySelector('[data-pool-elf="e2"]')!); await click(el.querySelector(`[data-pool-column="${second.id}"]`)!);
await click(el.querySelector('[data-pool-elf="e3"]')!); await click(el.querySelector(`[data-pool-column="${second.id}"]`)!);
const head = el.querySelector(`[data-pool-column="${second.id}"] header`)!.textContent!;
assert.ok(head.includes('3/2'), `背包使用量顯示超過：${head}`);
// 調整池子順序
await click(el.querySelector(`[aria-label="${second.name}往前"]`)!);
assert.equal(cols().indexOf(second.id), 2);
// 背包圖標與使用量
const b = document.createElement('div'); document.body.appendChild(b); const r2 = createRoot(b);
await act(async () => r2.render(<><PoolBadge elf={elves[0]} rules={rules} over /><PoolUsageBar team={elves.slice(0, 4)} rules={rules} label="限制池" /></>));
assert.equal(b.querySelector('[data-pool-badge]')!.textContent, '限2B');
assert.equal(b.querySelector('[data-pool-usage]')!.getAttribute('data-pool-usage'), 'over');
assert.ok(b.textContent!.includes('超過限制'));
// 刪除池子 → 成員回到不限
await click(el.querySelector(`[aria-label="刪除${second.name}"]`)!);
assert.equal(R.poolGroupOf(elves[0], rules), null);
root.unmount(); r2.unmount();
console.log('限制池管理介面與背包圖標通過');
process.exit(0);
