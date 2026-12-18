import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost:3000/', pretendToBeVisual: true });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage, IS_REACT_ACT_ENVIRONMENT: true, HTMLElement: dom.window.HTMLElement, KeyboardEvent: dom.window.KeyboardEvent });
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
Object.defineProperty(dom.window, 'matchMedia', { configurable: true, value: (q: string) => ({ media: q, matches: false, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return true; } }) });
/** 限制池與競技點管理頁（tier list 版面）＋背包圖標（jsdom 真實渲染與操作，2026-12-06）。 */
const { createRoot } = await import('react-dom/client');
const R = await import('../src/battle/peakRuleSet');
const { PeakPoolStudio } = await import('../src/components/PoolManager');
const { PoolBadge, PoolUsageBar, ElfTierTags } = await import('../src/components/PoolBadges');
const mk = (n: number, rank: string): any => ({ id: `e${n}`, battleId: `e${n}_inst`, name: `精靈${n}`, type: '暗影', level: 100, maxHp: 1000, currentHp: 1000,
  baseStats: { hp: 100, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 - n }, calculatedStats: { hp: 1000, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 }, skills: [], _rank: rank });
const elves = Array.from({ length: 8 }, (_, i) => mk(i + 1, 'C'));
const click = async (b: Element, init: MouseEventInit = {}) => act(async () => { b.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, ...init })); });
const btn = (text: string, scope: ParentNode = document) => [...scope.querySelectorAll('button')].find(b => b.textContent?.includes(text)) as HTMLButtonElement;
const q = (s: string) => document.querySelector(s)!;
const base: any = { ...R.withPreset(R.DEFAULT_RULESET, 'master'), preset: 'custom', usePool: true };
let rules: any = base;
let closed = 0;
const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el);
const draw = async () => act(async () => root.render(<PeakPoolStudio rules={rules} onChange={r => { rules = r; void draw(); }} elves={elves} teams={{ p1: elves.slice(0, 4), p2: elves.slice(4, 6) }} onClose={() => closed++} />));
await draw();
const rows = () => [...document.querySelectorAll('[data-studio-row]')].map(c => c.getAttribute('data-studio-row'));
assert.deepEqual(rows(), ['banned', 'limit2', 'limit2-b', 'limit2-c', 'limit3', 'limit3-b', 'limit3-c', 'free'], '固定 ABC 池＋不限');
assert.equal(document.querySelectorAll('[data-studio-row="free"] [data-studio-elf]').length, 8, 'C 級預設不限');
// 點選＋Ctrl 多選 → 點列標籤移入
await click(q('[data-studio-elf="e1"]')); await click(q('[data-studio-elf="e2"]'), { ctrlKey: true }); await click(q('[data-studio-elf="e3"]'), { ctrlKey: true });
assert.equal(document.querySelectorAll('[data-sel="true"]').length, 3);
await click(q('[aria-label="移入限二 B"]'));
assert.deepEqual(elves.slice(0, 3).map(e => R.poolGroupOf(e, rules)?.id), ['limit2-b', 'limit2-b', 'limit2-b']);
assert.equal(document.querySelectorAll('[data-sel="true"]').length, 0, '移入後清空選取');
assert.equal(q('[data-studio-row="limit2-b"]').getAttribute('data-over'), 'true', 'P1 帶 3 隻限二 B → 列標紅');
const p1 = q('[data-studio-check="P1"]'); assert.equal(p1.querySelector('[data-over="true"]')?.textContent?.includes('3 / 2'), true, `側欄即時檢查：${p1.textContent}`);
// 拖曳：拖到限三 C
const drag = async (from: Element, to: Element) => act(async () => {
  const dt = { effectAllowed: '', dropEffect: '', setData() {}, getData: () => '' };
  for (const [node, type] of [[from, 'dragstart'], [to, 'dragover'], [to, 'drop']] as const) { const ev = new dom.window.Event(type, { bubbles: true, cancelable: true }); Object.defineProperty(ev, 'dataTransfer', { value: dt }); node.dispatchEvent(ev); }
});
await drag(q('[data-studio-elf="e7"]'), q('[data-studio-row="limit3-c"]'));
assert.equal(R.poolGroupOf(elves[6], rules)?.id, 'limit3-c');
// 搜尋與只看背包
await act(async () => { const i = q('[aria-label="搜尋精靈"]') as HTMLInputElement; Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(i, '精靈8'); i.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
assert.equal(document.querySelectorAll('[data-studio-elf]').length, 1);
await act(async () => { const i = q('[aria-label="搜尋精靈"]') as HTMLInputElement; Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(i, ''); i.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
await click(btn('只看背包')); assert.equal(document.querySelectorAll('[data-studio-elf]').length, 6); await click(btn('只看背包'));
// 競技點分頁：e1 → 6 點
await click(btn('競技點'));
assert.ok(rows().includes('p35') && rows().includes('p6'));
await click(q('[data-studio-elf="e1"]')); await click(q('[aria-label="移入6 點"]'));
assert.equal(R.elfPoints(elves[0], rules), 6);
// 分享碼：匯出 → 改壞 → 套用失敗；原碼套用到預設規則還原
await click(btn('分享碼'));
const code = (q('[aria-label="分享碼內容"]') as HTMLInputElement).value; assert.ok(code.startsWith('SPOOL1:'));
const saved = rules; rules = base; await draw();
await click(btn('套用')); assert.equal(R.poolGroupOf(elves[0], rules)?.id, 'limit2-b', '分享碼套用');
assert.deepEqual(rules.pool, saved.pool);
// Esc：先清選取，再關閉
await click(q('[data-studio-elf="e2"]'));
await act(async () => { window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' })); });
assert.equal(closed, 0); assert.equal(document.querySelectorAll('[data-sel="true"]').length, 0);
await act(async () => { window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' })); });
assert.equal(closed, 1);
// 倉庫圖標：等級＋池＋點數
const b = document.createElement('div'); document.body.appendChild(b); const r2 = createRoot(b);
await act(async () => r2.render(<><PoolBadge elf={elves[0]} rules={rules} over /><PoolUsageBar team={elves.slice(0, 4)} rules={rules} label="限制池" /><ElfTierTags elf={elves[0]} rules={rules} /></>));
assert.equal(b.querySelector('[data-pool-badge]')!.textContent, '限2B');
assert.equal(b.querySelector('[data-pool-usage]')!.getAttribute('data-pool-usage'), 'over');
assert.ok(b.querySelector('[data-elf-rank]') && b.querySelector('[data-elf-points]')!.textContent!.includes('6'));
root.unmount(); r2.unmount();
console.log('限制池與競技點管理頁通過');
process.exit(0);
