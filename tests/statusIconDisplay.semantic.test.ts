/**
 * 狀態圖標顯示（2026-12-14）：
 * 1. 能力等級預設走「原廠文字方格」：正方形 44×44、中文全名＋數值、不加圖示（形狀不被改壞）。
 * 2. 「圖示模式」是選項，開啟後才加自繪圖示並加寬格子。
 * 3. 剩餘回合數必須在框內（不可負偏移溢出），詳情要帶回合數。
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

// 一、六項全名與原廠一致
assert.deepEqual(STAGE_SHORT, { atk: '攻擊', def: '防禦', spatk: '特攻', spdef: '特防', speed: '速度', accuracy: '命中' });

const chips = statusIconChips(mk());
const atk = chips.find(c => c.key === 'stage-atk');
const speed = chips.find(c => c.key === 'stage-speed');
assert.ok(atk && speed, '能力等級圖標存在');
assert.equal(atk!.stageLabel, '攻擊', '攻擊圖標帶中文全名');

// 二、預設（未指定 stageMode）＝無圖示：正方形、無 SVG、有全名與數值
const defHtml = renderToStaticMarkup(createElement(StatusIcon, { chip: atk! }));
assert.ok(defHtml.includes('h-[44px]') && defHtml.includes('w-[44px]'), '預設為 44×44 正方形');
assert.ok(!defHtml.includes('<svg'), '預設不含圖示');
assert.ok(defHtml.includes('攻擊'), '含中文全名');
assert.ok(defHtml.includes('+2'), '含等級數值');
assert.ok(defHtml.includes('text-[11px]') && defHtml.includes('text-[15px]'), '沿用原廠 11px 名稱＋15px 數值');

// 三、圖示模式：加圖示，但格子尺寸完全不變（形狀不被改動）
const iconHtml = renderToStaticMarkup(createElement(StatusIcon, { chip: atk!, stageMode: 'icon' }));
assert.ok(iconHtml.includes('<svg'), '圖示模式含自繪圖示');
assert.ok(iconHtml.includes('h-[44px]') && iconHtml.includes('w-[44px]'), '圖示模式仍是 44×44（不加寬、不變形）');
assert.ok(!iconHtml.includes('w-12') && !iconHtml.includes('w-11'), '圖示模式不得加寬');
assert.ok(iconHtml.includes('攻擊') && iconHtml.includes('+2'), '圖示模式仍保留全名與數值');
assert.ok(iconHtml.includes('M4 20l3-3'), '沿用既有劍形路徑，圖示形狀未被改動');

// 四、兩條效果列（實用風 StatusIcon／原廠風 btg-stage）都接上同一個偏好
{
  const screen = readFileSync('src/components/BattleScreen.ui.tsx', 'utf8');
  assert.match(screen, /stageMode=\{layoutPrefs\.effectIconMode\}/, '實用風接上偏好');
  assert.match(screen, /layoutPrefs\.effectIconMode === 'icon' && <StageGlyph/, '原廠風 btg-stage 接上偏好');
  // 原廠風方格尺寸由 CSS 固定，圖示開關不得改寬高
  const css = readFileSync('src/components/battle/battleGameSkin.css', 'utf8');
  assert.match(css, /\.btg-stage \{[^}]*width: 2\.6rem;[^}]*height: 2\.6rem;/, '原廠風方格固定 2.6rem 正方形');
}

// 四、預設偏好為 text（不會擅自改成圖示模式）：直接檢查來源，避免載入含 CSS 的模組
{
  const src = readFileSync('src/components/battle/gameHud.tsx', 'utf8');
  assert.match(src, /ICON_MODE_KEY,\s*'text'/, '未設定時預設文字方格');
  assert.match(src, /s === 'icon' \? 'icon' : 'text'/, '只有明確存 icon 才是圖示模式');
  assert.match(src, /const ICON_MODE_KEY = 'battleEffectIconMode'/, '偏好鍵名');
}

// 五、回合數在框內：不得出現負偏移
const burnChip = { key: 's-燒傷', name: '燒傷', cls: 'bg-rose-950/70', turns: 3, desc: '每回合損失體力。' };
const burnHtml = renderToStaticMarkup(createElement(StatusIcon, { chip: burnChip }));
assert.ok(burnHtml.includes('data-icon-turns'), '回合角標存在');
assert.ok(burnHtml.includes('>3<'), '回合數值 3 有渲染');
assert.ok(!/-(top|bottom|left|right)-/.test(burnHtml), '回合角標不得用負偏移溢出框外');
assert.ok(burnHtml.includes('overflow-hidden'), '圖標框裁切內容，確保不會漏出框外');

// 六、回合數與層數分居對角
const bothHtml = renderToStaticMarkup(createElement(StatusIcon, { chip: { ...burnChip, amount: '2/5' } }));
assert.ok(bothHtml.includes('data-icon-turns') && bothHtml.includes('data-icon-amount'), '回合與層數同時存在');

// 七、詳情文字帶回合數與數量
assert.ok(chipDetailText(burnChip).includes('剩餘 3 回合'), '詳情含剩餘回合');
assert.ok(chipDetailText({ ...burnChip, amount: '2/5' }).includes('數量 2/5'), '詳情含數量');
assert.ok(chipDetailText(atk!).includes('+2'), '能力等級詳情含等級');

// 八、不限次數（>= 999 哨兵）不顯示回合角標
const unlimited = renderToStaticMarkup(createElement(StatusIcon, { chip: { ...burnChip, turns: 999 } }));
assert.ok(!unlimited.includes('data-icon-turns'), '不限回合數不顯示角標');

console.log('狀態圖標：預設原廠方格、圖示模式為選項、回合數框內、詳情帶回合數 全部通過');
