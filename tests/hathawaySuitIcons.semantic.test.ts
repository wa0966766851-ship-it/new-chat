/**
 * 幻世套裝印記圖示與異常狀態呈現（2026-12-04）。
 * 一、四件套印記帶圖片（圓形外框），且圖片檔存在。
 * 二、每個印記只顯示「該件」的說明，不重複貼整段幻世套裝總則。
 * 三、異常狀態（mark）外框改方形，不再是圓形。
 * 四、對戰中點開詳細說明會帶異常小圖片。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

// 一、四個印記 SVG 存在且為 SVG
const pieces = ['幻世仙冠', '幻世仙衣', '幻世仙履', '幻世仙杖'];
for (const name of pieces) {
  const p = `public/seer/signbuff/custom/印記_${name}.svg`;
  assert.ok(fs.existsSync(p), `缺印記圖 ${name}`);
  const svg = fs.readFileSync(p, 'utf8');
  assert.ok(svg.startsWith('<svg') && svg.includes('viewBox="0 0 128 128"'), `${name} 為 128 向量圖`);
}

// 二、effectIcons 已登記四件套（含簡稱）
const icons = fs.readFileSync('src/battle/effectIcons.ts', 'utf8');
for (const name of pieces) assert.ok(icons.includes(`印記_${name}.svg`), `effectIcons 登記 ${name}`);
for (const short of ['仙冠', '仙衣', '仙履', '仙杖']) assert.ok(icons.includes(`${short}: '/seer/signbuff/custom/印記_幻世`), `effectIcons 登記簡稱 ${short}`);

// 三、hathawayRegistry：印記帶 icon、描述只用該件、不再貼整段 SUIT_TEXT
const reg = fs.readFileSync('src/effects/hathawayRegistry.ts', 'utf8');
assert.ok(reg.includes('icon:`/seer/signbuff/custom/印記_幻世${name}.svg`'), '印記帶圖片路徑');
assert.ok(reg.includes('PIECE_TEXT[name]'), '印記描述取自該件');
assert.ok(!reg.includes('\\n${SUIT_TEXT}`'), '不再把整段套裝總則塞進印記描述');
assert.ok(reg.includes('const PIECE_TEXT'), '有逐件說明表');
assert.ok(reg.includes('const SUIT_RULE'), '有套裝總則（供共用規則）');

// 四、SkillBadge 支援 icon
const types = fs.readFileSync('src/types.ts', 'utf8');
assert.ok(/interface SkillBadge \{[\s\S]*?icon\?: string;/.test(types), 'SkillBadge 支援 icon');

// 五、異常狀態外框改方形（不再是 50%）
const skin = fs.readFileSync('src/components/battle/battleGameSkin.css', 'utf8');
assert.ok(!/\.btg-fx\[data-kind="mark"\] > \.ico \{ border-radius: 50%; \}/.test(skin), 'mark 不再是圓形');
assert.ok(/\.btg-fx\[data-kind="mark"\] > \.ico \{ border-radius: 6px;/.test(skin), 'mark 改為方形圓角');

// 六、詳細說明彈窗帶圖
const ui = fs.readFileSync('src/components/BattleScreen.ui.tsx', 'utf8');
assert.ok(ui.includes('icon?: string } | null>'), 'modalContent 支援 icon');
assert.ok(ui.includes('icon: fx.icon'), '效果點擊帶 icon');
assert.ok(ui.includes('modalContent.icon &&'), '彈窗渲染異常小圖片');
assert.ok(ui.includes('icon: chip.icon'), '狀態 chip 點擊帶 icon');
assert.ok(ui.includes('icon: effect.icon'), '效果 chip 點擊帶 icon');
// 技能徽章圖片
assert.ok(ui.includes('skill.specialBadge.icon'), '技能徽章支援圖片');

console.log('幻世套裝印記與異常呈現：四圖存在、描述逐件、方形外框、詳情帶圖通過');
