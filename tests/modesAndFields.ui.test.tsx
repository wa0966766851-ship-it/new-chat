/** 玩法中間頁、專家選禁、場地管理、環境卡（jsdom 真實渲染與操作）。 */
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost:3000/', pretendToBeVisual: true });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage, IS_REACT_ACT_ENVIRONMENT: true, HTMLElement: dom.window.HTMLElement, KeyboardEvent: dom.window.KeyboardEvent });
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
Object.defineProperty(dom.window, 'matchMedia', { configurable: true, value: (q: string) => ({ media: q, matches: false, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return true; } }) });
globalThis.fetch = (async () => { throw new Error('offline'); }) as any;
const { createRoot } = await import('react-dom/client');
const mk = (n: number): any => ({ id: `e${n}`, battleId: `e${n}_inst`, name: `精靈${n}`, type: '暗影', level: 100, maxHp: 1000, currentHp: 1000, baseStats: { hp: 100 + n, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 }, calculatedStats: { hp: 1000, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 }, skills: [], soulMark: { name: '測', description: '', effectType: 'custom', effectValue: 0 } });
const elves = Array.from({ length: 24 }, (_, i) => mk(i + 1));
async function render(node: React.ReactNode) { const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el); await act(async () => root.render(node)); return { el, root }; }
const btn = (text: string, scope: ParentNode = document) => [...scope.querySelectorAll('button')].find(b => b.textContent?.includes(text)) as HTMLButtonElement;
const click = async (b: Element) => act(async () => (b as HTMLElement).click());

// 1. 玩法中間頁：巔峰 6V6 有五種規則（含專家），3V3 沒有專家；選競技寫入規則組；進入編成導向背包
const { ModeSetupSheet } = await import('../src/shell/scenes/ModeSetupSheet');
const { readPeakRuleSet } = await import('../src/battle/peakRuleSet');
const { readSeriesPref, readMatchSession } = await import('../src/battle/matchSession');
const nav: string[] = [], fmt: string[] = [];
const bridge: any = { allElvesCombined: elves, battleMode: 'PVE', battleFormat: 'normal_6v6', setBattleMode() {}, setBattleFormat: (f: string) => fmt.push(f), setEditingElf() {}, setEditorTab() {}, setView: (v: string) => nav.push(v) };
let s = await render(<ModeSetupSheet kind="peak6" b={bridge} onClose={() => {}} />);
const opts = [...document.querySelectorAll('[data-mode-setup] .msetup-option')].map(o => o.querySelector('strong')!.textContent);
assert.deepEqual(opts, ['狂野', '競技', '專家', '大師', '自訂']);
await click(btn('競技')); assert.equal(readPeakRuleSet().preset, 'competitive');
await click(btn('BO3'));
await click(document.querySelector('[data-mode-setup] .lobby-launch')!);
assert.deepEqual(nav, ['bag']); assert.deepEqual(fmt, ['peak_6v6']); assert.equal(readSeriesPref().bestOf, 3);
s.root.unmount();
s = await render(<ModeSetupSheet kind="peak3" b={bridge} onClose={() => {}} />);
assert.ok(![...document.querySelectorAll('[data-mode-setup="peak3"] .msetup-option strong')].some(o => o.textContent === '專家'), '3V3 沒有專家');
s.root.unmount();
s = await render(<ModeSetupSheet kind="ranked" b={bridge} onClose={() => {}} />);
assert.ok(document.querySelector('[data-ranked-card]'), '天梯顯示段位卡');
assert.ok(document.body.textContent!.includes('學徒'));
await click(document.querySelector('[data-mode-setup="ranked"] .lobby-launch')!);
assert.equal(readSeriesPref().ranked, true); assert.equal(readPeakRuleSet().preset, 'competitive');
s.root.unmount();
assert.equal(readMatchSession(), undefined, '中間頁不直接建立場次（開戰時才建立）');

// 2. 專家選禁：AI 自動完成 P2 的步驟；P1 依序操作到首發
const { ExpertDraftView } = await import('../src/shell/scenes/ExpertDraft');
let launched: any;
const teams = { p1: elves.slice(0, 20), p2: elves.slice(4, 24).map(e => ({ ...e, battleId: `${e.id}_b` })) };
s = await render(<ExpertDraftView mode="PVE" teams={teams} onBack={() => {}} onLaunch={(d) => { launched = d; }} />);
const root = () => document.querySelector('[data-expert-draft]')!;
const p2Cards = () => [...root().querySelectorAll('[data-draft-side="p2"] .apd-select')] as HTMLButtonElement[];
const p1Cards = () => [...root().querySelectorAll('[data-draft-side="p1"] .apd-select')] as HTMLButtonElement[];
await click(p2Cards()[0]); await click(btn('確認', root()));
assert.equal(root().getAttribute('data-phase'), 'ban1');
assert.equal(root().querySelectorAll('[data-draft-side="p1"] [data-banned]').length, 2, 'AI 禁了 P1 兩隻');
await click(p2Cards().find(b => !b.closest('[data-banned]'))!); await click(p2Cards().filter(b => !b.closest('[data-banned]'))[1]); await click(btn('確認', root()));
assert.equal(root().getAttribute('data-phase'), 'pick', 'AI 完成最後一步禁用後進入選用');
for (const b of p1Cards().filter(b => !b.disabled).slice(0, 7)) await click(b);
await click(btn('確認', root())); assert.equal(root().getAttribute('data-phase'), 'ban2');
assert.ok(root().querySelector('[data-draft-side="p2"] .apd-select:disabled'), '三號位不可點');
await click(p2Cards().find(b => !b.disabled)!); await click(btn('確認', root()));
assert.equal(root().getAttribute('data-phase'), 'starter');
await click(btn('確認陣容', root()));
assert.equal(launched.picked.p1.length, 6); assert.equal(launched.picked.p2.length, 6); assert.ok(launched.starters.p1 && launched.starters.p2);
s.root.unmount();

// 2b. 專家（經 AegisPeakDraftView）：先開候選池；AI 自動補到 20；P1 加滿後進入專家選禁並顯示競技點
{
  const { writePeakRuleSet, withPreset, DEFAULT_RULESET } = await import('../src/battle/peakRuleSet');
  writePeakRuleSet(withPreset(DEFAULT_RULESET, 'expert'));
  localStorage.removeItem('seer_peak_pool_v1');
  const { AegisPeakDraftView } = await import('../src/shell/scenes/AegisPeakDraft');
  const lib = Array.from({ length: 40 }, (_, i) => mk(i + 1));
  s = await render(<AegisPeakDraftView format="peak_6v6" mode="PVE" teams={{ p1: lib.slice(0, 12), p2: lib.slice(0, 12).map(e => ({ ...e, battleId: `${e.id}_b` })) }} library={lib} rules={{ ban: 3, pick: 6 }} onBack={() => {}} onLaunch={() => {}} />);
  const pb = () => document.querySelector('[data-pool-builder]')!;
  assert.ok(pb(), '先顯示候選池');
  assert.ok(pb().querySelector('[data-pool-issues]')!.textContent!.includes('P1 候選 12 隻'), 'P1 不足 20');
  assert.ok(!pb().querySelector('[data-pool-issues]')!.textContent!.includes('P2'), 'AI 自動補到 20');
  for (let i = 0; i < 8; i++) await click(pb().querySelector('button[aria-label^="加入"]:not(:disabled)')!);
  assert.equal(pb().querySelector('[data-pool-issues]'), null);
  await click(btn('確認候選', pb()));
  assert.ok(document.querySelector('[data-expert-draft]'), '進入專家選禁');
  assert.equal(JSON.parse(localStorage.getItem('seer_peak_pool_v1')!).p1.length, 8, '記住額外加入的 8 隻');
  s.root.unmount();
}

// 3. 場地管理：調整預設會標記「已調整」並可還原；另存為新場地出現在自訂
const { FieldManager } = await import('../src/components/fields/FieldManager');
const { readCustomEnvironments } = await import('../src/battle/fieldEnvironment');
s = await render(<FieldManager onClose={() => {}} />);
const fm = () => document.querySelector('[data-field-manager]')!;
const temp = fm().querySelector('input[aria-label="溫度數值"]') as HTMLInputElement;
const setValue = async (input: HTMLInputElement, v: string) => act(async () => { const set = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!; set.call(input, v); input.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
await setValue(temp, '300');
await click(btn('儲存', fm()));
assert.equal(readCustomEnvironments().overrides.env_volcano.temperature, 300);
assert.ok(fm().textContent!.includes('已調整'));
await click(btn('還原預設', fm())); assert.equal(readCustomEnvironments().overrides.env_volcano, undefined);
await click(btn('另存為新場地', fm()));
assert.equal(Object.keys(readCustomEnvironments().custom).length, 1);
assert.ok(document.querySelector('[data-environment-card]'), '預覽環境卡');
assert.ok(fm().textContent!.includes('主導') && fm().textContent!.includes('不利'));
s.root.unmount();

// 4. 對戰環境條：顯示溫度與主導／不利
const { EnvironmentStrip } = await import('../src/components/fields/EnvironmentCard');
const { ENVIRONMENT_PRESETS } = await import('../src/battle/fieldEnvironment');
s = await render(<EnvironmentStrip env={ENVIRONMENT_PRESETS.env_volcano} onInspect={() => {}} />);
const strip = document.querySelector('[data-environment-strip]')!;
assert.ok(strip.textContent!.includes('140°C') && strip.textContent!.includes('火▲') && strip.textContent!.includes('冰▼'));
s.root.unmount();
console.log('玩法中間頁、專家選禁、場地管理、環境條通過');
process.exit(0);
