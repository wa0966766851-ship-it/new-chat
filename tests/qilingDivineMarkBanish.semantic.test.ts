/**
 * 神印圖示與放逐鎖住標示（2026-12-05）。
 * 一、神印使用 SeerAPI sign 8（神圣印记）圖示，取代原本的文字徽記「印」。
 * 二、被放逐的精靈在背包與切換列以既有鎖住表現（btg-lockcover／放逐標記）先標示，不必點下去才知道。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

// 一、神印圖示
const iconFile = 'public/seer/signbuff/8.png';
assert.ok(fs.existsSync(iconFile), '神印圖示檔存在');
assert.equal(fs.readFileSync(iconFile).subarray(0, 8).toString('hex'), '89504e470d0a1a0a', '神印圖示為 PNG');

const icons = fs.readFileSync('src/battle/effectIcons.ts', 'utf8');
assert.ok(/神印: 8/.test(icons), 'effectIcons 登記神印 → sign 8');
assert.ok(/神殤: 8/.test(icons), '神殤共用神印圖示');

// 實際解析
const { signIconFor, effectIcon } = await import('../src/battle/effectIcons.ts');
assert.equal(signIconFor('神印'), '/seer/signbuff/8.png', 'signIconFor(神印) 指向 sign 8');
assert.equal(effectIcon(undefined, '神印'), '/seer/signbuff/8.png', 'effectIcon 以印記名解析神印');

// 二、放逐鎖住標示
const ui = fs.readFileSync('src/components/BattleScreen.ui.tsx', 'utf8');
// 背包（btg-bench）：個體放逐也納入 lockedCandidate，顯示既有鎖罩
assert.ok(ui.includes('const banishedLock = !isExtra && !isActive && !isDead && !elf.isVanished ? switchTargetRestriction(battle, actSide, elf) : null;'), '背包先判斷個體放逐');
assert.ok(ui.includes('const lockedCandidate = (swLock.blocked || !!banishedLock)'), '個體放逐納入 lockedCandidate');
assert.ok(ui.includes('<span className="btg-lockcover" aria-hidden title={lockedReason'), '鎖罩帶原因提示');
assert.ok(ui.includes("data-switch-lock={lockedCandidate ? (banishedLock ? 'elf'"), '放逐標為個體鎖');
// 切換列：加上放逐標記
assert.ok(ui.includes('🚷 放逐'), '切換列有放逐標記');
assert.ok(ui.includes('被放逐：無法主動切換上場'), '放逐提示文字');

console.log('神印圖示（sign 8）與放逐鎖住標示通過');
