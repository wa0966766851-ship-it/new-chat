/**
 * 狀態圖標顯示（2026-12-14）：
 * 1. 能力等級圖標要保留中文短名（攻／防／特攻／特防／速／命）＋等級數值，不能只剩圖形。
 * 2. 剩餘回合數必須顯示在圖標框內（不可用負偏移溢出框外被裁掉）。
 * 3. 點擊詳情的文字要帶回合數／數量，不能只有描述。
 */
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StatusIcon, statusIconChips, chipDetailText, STAGE_SHORT } from '../src/components/battle/StatusIconTray';
import type { Elf } from '../src/types';

const mk = (extra: Partial<Elf> = {}): Elf => ({
  id: 'probe', battleId: 'probe', name: '探針', type: '普通', currentHp: 900, maxHp: 1000,
  calculatedStats: { hp: 1000, atk: 300, def: 250, spatk: 200, spdef: 250, speed: 300 } as any,
  baseStats: { hp: 1000, atk: 300, def: 250, spatk: 200, spdef: 250, speed: 300 } as any,
  statStages: { atk: 2, speed: -1 }, skills: [], ...extra,
} as Elf);

// 一、能力等級：中文全名 + 數值都要出現
const chips = statusIconChips(mk());
const atk = chips.find(c => c.key === 'stage-atk');
const speed = chips.find(c => c.key === 'stage-speed');
assert.ok(atk && speed, '能力等級圖標存在');
assert.equal(atk!.stageLabel, '攻擊', '攻擊圖標帶中文全名');
assert.equal(speed!.stageLabel, '速度', '速度圖標帶中文全名');
// 六項全名與原廠一致，皆為兩個字
assert.deepEqual(STAGE_SHORT, { atk: '攻擊', def: '防禦', spatk: '特攻', spdef: '特防', speed: '速度', accuracy: '命中' });

const atkHtml = renderToStaticMarkup(createElement(StatusIcon, { chip: atk! }));
assert.ok(atkHtml.includes('攻擊'), '渲染結果含中文「攻擊」');
assert.ok(atkHtml.includes('+2'), '渲染結果含等級數值 +2');
const speedHtml = renderToStaticMarkup(createElement(StatusIcon, { chip: speed! }));
assert.ok(speedHtml.includes('速度'), '渲染結果含中文「速度」');
assert.ok(speedHtml.includes('-1'), '渲染結果含等級數值 -1');
// 圖示形狀不動：仍使用同一個 StageGlyph 路徑
assert.ok(atkHtml.includes('<svg'), '能力等級保留自繪圖示');

// 二、回合數在框內：不得出現負偏移（-top / -bottom / -left / -right）
const burnChip = { key: 's-燒傷', name: '燒傷', cls: 'bg-rose-950/70', turns: 3, desc: '每回合損失體力。' };
const burnHtml = renderToStaticMarkup(createElement(StatusIcon, { chip: burnChip }));
assert.ok(burnHtml.includes('data-icon-turns'), '回合角標存在');
assert.ok(burnHtml.includes('>3<'), '回合數值 3 有渲染');
assert.ok(!/-(top|bottom|left|right)-/.test(burnHtml), '回合角標不得用負偏移溢出框外');
assert.ok(burnHtml.includes('overflow-hidden'), '圖標框裁切內容，確保不會漏出框外');

// 三、回合數與層數分居對角，不互相覆蓋
const bothHtml = renderToStaticMarkup(createElement(StatusIcon, { chip: { ...burnChip, amount: '2/5' } }));
assert.ok(bothHtml.includes('data-icon-turns') && bothHtml.includes('data-icon-amount'), '回合與層數同時存在');

// 四、詳情文字要帶回合數與數量
assert.ok(chipDetailText(burnChip).includes('剩餘 3 回合'), '詳情含剩餘回合');
assert.ok(chipDetailText({ ...burnChip, amount: '2/5' }).includes('數量 2/5'), '詳情含數量');
assert.ok(chipDetailText(atk!).includes('+2'), '能力等級詳情含等級');

// 五、不限次數（>= 999 哨兵）不顯示回合角標
const unlimited = renderToStaticMarkup(createElement(StatusIcon, { chip: { ...burnChip, turns: 999 } }));
assert.ok(!unlimited.includes('data-icon-turns'), '不限回合數不顯示角標');

console.log('狀態圖標：能力等級中文、回合數框內顯示、詳情帶回合數 全部通過');
